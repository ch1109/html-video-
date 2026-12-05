import json

import pytest

from tools import project_state as ps


def _proj(tmp_path, status="created"):
    (tmp_path / "inputs").mkdir()
    (tmp_path / "inputs/script.txt").write_text("x")
    (tmp_path / "project.json").write_text(json.dumps({"projectId": "P", "status": status,
                                                       "timingDriver": "speech", "statusHistory": []}))
    return tmp_path


def test_advance_requires_artifacts(tmp_path):
    p = _proj(tmp_path)
    assert ps.advance(p, "preflight").final_status() == "pass"
    res = ps.advance(p, "timing_ready")
    assert res.final_status() == "fail"
    assert res.issues[0]["code"] == "ARTIFACT_MISSING"
    assert json.loads((p / "project.json").read_text())["status"] == "preflight"


def test_cannot_skip_ungated_states(tmp_path):
    p = _proj(tmp_path)
    (p / "plan").mkdir()
    (p / "plan/storyboard.json").write_text("{}")
    res = ps.advance(p, "planned")  # 跳过 preflight/timing_ready，其门禁不满足
    assert res.final_status() == "fail"


def test_side_states_always_allowed_and_history(tmp_path):
    p = _proj(tmp_path)
    assert ps.advance(p, "blocked", note="缺素材").final_status() == "pass"
    d = json.loads((p / "project.json").read_text())
    assert d["status"] == "blocked" and d["statusHistory"][-1]["note"] == "缺素材"


def test_unknown_state(tmp_path):
    with pytest.raises(ValueError):
        ps.advance(_proj(tmp_path), "done")


def test_check_gate_reads_reports(tmp_path):
    p = _proj(tmp_path, status="previewed")
    (p / "checks").mkdir()
    (p / "checks/hf-check.result.json").write_text(json.dumps({"status": "fail"}))
    (p / "checks/tokens-lint.json").write_text(json.dumps({"status": "pass"}))
    res = ps.advance(p, "checked")
    assert res.final_status() == "fail" and res.issues[0]["code"] == "GATE_NOT_PASSED"


def test_backward_jump_on_main_line_requires_side_state(tmp_path):
    p = _proj(tmp_path)
    assert ps.advance(p, "preflight").final_status() == "pass"
    res = ps.advance(p, "created")
    assert res.final_status() == "fail" and res.issues[0]["code"] == "STATE_BACKWARD"
    assert json.loads((p / "project.json").read_text())["status"] == "preflight"
    assert ps.advance(p, "revising", note="改脚本").final_status() == "pass"
    assert ps.advance(p, "created").final_status() == "pass"


def test_side_state_requires_note(tmp_path):
    p = _proj(tmp_path)
    res = ps.advance(p, "revising")
    assert res.final_status() == "fail" and res.issues[0]["code"] == "NOTE_REQUIRED"


def _checked_ready(p, fp_hf, fp_tl):
    for d in ("composition", "checks/snapshots"):
        (p / d).mkdir(parents=True, exist_ok=True)
    (p / "composition/index.html").write_text("x")
    (p / "checks/hf-check.result.json").write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp_hf}}))
    (p / "checks/tokens-lint.json").write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp_tl}}))


def test_checked_gate_rejects_stale_reports(tmp_path):
    from tools._fingerprint import composition_fingerprint
    p = _proj(tmp_path)
    _checked_ready(p, "sha256:old", "sha256:old")
    probs = ps._gate(p, "checked", {})
    assert any(x.startswith("STALE_CHECK") for x in probs)
    fp = composition_fingerprint(p / "composition")
    _checked_ready(p, fp, fp)
    assert ps._gate(p, "checked", {}) == []


def test_unknown_current_status_reported_not_crash(tmp_path):
    # S1 实测：project.json 初始写成 draft（不在状态机内），advance 直接抛 ValueError
    p = _proj(tmp_path, status="draft")
    res = ps.advance(p, "preflight")
    assert [i["code"] for i in res.issues] == ["UNKNOWN_STATUS"]
    assert json.loads((p / "project.json").read_text())["status"] == "draft"
