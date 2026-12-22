import json
import subprocess

from tools import render as r


def test_next_version():
    assert r.next_version([]) == "v001"
    assert r.next_version([{"version": "v002"}, {"version": "v010"}, {"version": "x"}]) == "v011"


def _proj(tmp_path, status):
    (tmp_path / "composition").mkdir()
    (tmp_path / "composition/index.html").write_text("x")
    (tmp_path / "checks").mkdir()
    (tmp_path / "project.json").write_text(json.dumps({"status": status, "exports": [], "statusHistory": []}))
    return tmp_path


def test_render_blocked_unless_checked_and_never_calls_engine(tmp_path, monkeypatch):
    called = []
    monkeypatch.setattr(r._hf, "run", lambda *a, **k: called.append(a))
    res = r.render(_proj(tmp_path, "implemented"))
    assert res.final_status() == "blocked" and res.issues[0]["code"] == "STATE_NOT_CHECKED"
    assert called == []


def test_render_blocked_when_reports_stale(tmp_path, monkeypatch):
    called = []
    monkeypatch.setattr(r._hf, "run", lambda *a, **k: called.append(a))
    p = _proj(tmp_path, "checked")
    (p / "checks/snapshots").mkdir()
    (p / "checks/snapshots/a.png").write_text("x")
    for f in ("hf-check.result.json", "tokens-lint.json"):
        (p / "checks" / f).write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": "sha256:old"}}))
    res = r.render(p)
    assert res.final_status() == "blocked"
    assert {i["code"] for i in res.issues} == {"STALE_CHECK"} and called == []


def test_render_registers_export(tmp_path, monkeypatch):
    from tools._fingerprint import composition_fingerprint
    p = _proj(tmp_path, "checked")
    (p / "checks/snapshots").mkdir()
    (p / "checks/snapshots/a.png").write_text("x")
    fp = composition_fingerprint(p / "composition")
    for f in ("hf-check.result.json", "tokens-lint.json"):
        (p / "checks" / f).write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp}}))

    def fake_run(args, cwd, timeout):
        (p / "exports/v001.mp4").write_bytes(b"mp4")
        return subprocess.CompletedProcess(args, 0, "rendered in 7.3s", "")
    monkeypatch.setattr(r._hf, "run", fake_run)
    res = r.render(p, changes="首版")
    assert res.final_status() == "pass"
    d = json.loads((p / "project.json").read_text())
    assert d["status"] == "rendered"
    e = d["exports"][0]
    assert e["version"] == "v001" and e["render"]["reportedRenderSec"] == 7.3 and e["compositionFingerprint"] == fp
    assert res.artifacts[0] == "exports/v001.mp4"
    assert "exports/v001.review.json" in res.artifacts
    assert r.project_timeline.read_snapshot(p, e)["version"] == "v001"


def test_changed_timeline_is_not_silently_bound(tmp_path, monkeypatch):
    from tests.w3b_fixture import make_review_project
    from tools import workbench_api
    p = make_review_project(tmp_path, "P-EDIT", status="checked")
    (p / "checks/snapshots").mkdir()
    (p / "checks/snapshots/a.png").write_bytes(b"png")
    (p / "plan").mkdir()

    def fake_run(args, cwd, timeout):
        (p / "exports/v002.mp4").write_bytes(b"fake-mp4-v001")
        (p / "plan/storyboard.json").write_text(json.dumps({"scenes": [
            {"sceneId": "new", "shots": [{"shotId": "new", "startFrame": 0, "endFrameExclusive": 30}]}]}))
        return subprocess.CompletedProcess(args, 0, "rendered in 2.0s", "")

    monkeypatch.setattr(r._hf, "run", fake_run)
    res = r.render(p)
    assert res.final_status() == "pass" and "snapshotWarning" in res.metrics
    assert not (p / "exports/v002.review.json").exists()
    assert not workbench_api.review_map_api(tmp_path, "P-EDIT")["timelineMatched"]


def test_engine_export_marks_omitted_edit(tmp_path, monkeypatch):
    """剪辑台有修订时引擎照常出片，但导出记录要写明不含人工剪辑；没剪过则不写。"""
    from tests.w3b_fixture import make_review_project
    for name, revision, expected in (("P-CUT", 1, {"revision": 1}), ("P-SEED", 0, None)):
        p = make_review_project(tmp_path, name, status="checked")
        (p / "checks/snapshots").mkdir()
        (p / "checks/snapshots/a.png").write_bytes(b"png")
        (p / "edit").mkdir()
        (p / "edit/timeline.json").write_text(json.dumps({"revision": revision}))

        def fake_run(args, cwd, timeout, p=p):
            (p / "exports/v002.mp4").write_bytes(b"engine")
            return subprocess.CompletedProcess(args, 0, "rendered in 2.0s", "")

        monkeypatch.setattr(r._hf, "run", fake_run)
        assert r.render(p).final_status() == "pass"
        exports = json.loads((p / "project.json").read_text())["exports"]
        assert exports[-1]["version"] == "v002" and exports[-1].get("omitsEdit") == expected
        assert "omitsEdit" not in exports[0]


def test_unreadable_timeline_is_not_treated_as_unedited(tmp_path):
    (tmp_path / "edit").mkdir()
    assert r.omitted_edit(tmp_path) is None
    (tmp_path / "edit/timeline.json").write_text("{")
    assert r.omitted_edit(tmp_path) == {"revision": None}
