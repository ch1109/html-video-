import glob
import json
from pathlib import Path

from tests.w3b_fixture import make_review_project
from tools import qc_explain as qe

REPO = Path(__file__).resolve().parent.parent


def test_verdict_pass_review_blocked(tmp_path):
    ok = qe.explain(make_review_project(tmp_path, "P-OK"))
    assert (ok["verdict"], ok["headline"]) == ("pass", "可以交付")
    assert ok["version"] == "v001" and ok["untestedCount"] == 1   # 不适用的项单独计，不算通过

    rv = qe.explain(make_review_project(tmp_path, "P-RV", first_frame="needs-review",
                                        blank=[{"startFrame": 0, "endFrame": 18, "sec": 0.6},
                                               {"startFrame": 106, "endFrame": 142, "sec": 1.2}]))
    assert (rv["verdict"], rv["headline"]) == ("review", "需要你看 2 处")
    assert rv["needsReview"] == ["output.json:first-frame", "output.json:blank-run"]
    assert [it["state"] for it in rv["items"][:2]] == ["needs-review", "needs-review"]   # 待处理项排在前

    bad = qe.explain(make_review_project(tmp_path, "P-BAD", fail="spec"))
    assert bad["verdict"] == "blocked" and bad["headline"] == "有 1 项阻断"


def test_blank_run_text_and_jumps(tmp_path):
    q = qe.explain(make_review_project(tmp_path, blank=[{"startFrame": 0, "endFrame": 18, "sec": 0.633},
                                                       {"startFrame": 106, "endFrame": 142, "sec": 1.233}]))
    it = next(i for i in q["items"] if i["name"] == "blank-run")
    assert it["title"] == "空帧"
    assert it["text"] == "画面几乎为空：片头 00:00.00–00:00.60、00:03.53–00:04.73"
    # 旧报告没有 minFrame：跳到段中点
    assert it["jumps"] == [{"frame": 9, "startFrame": 0, "endFrame": 18}, {"frame": 124, "startFrame": 106, "endFrame": 142}]
    assert "startFrame" not in it["text"]   # 不再显示原始 JSON


def test_jump_conversions():
    ctx = {"fps": 30.0, "frames": 300}
    assert qe.DICT["output.json"]["silence"][2]([[3.2, 5.1]], ctx)[1] == [{"frame": 96, "endFrame": 153}]
    text, jumps = qe.DICT["output.json"]["edge-silence"][2]({"headSec": 1.5, "tailSec": 2.0}, ctx)
    assert jumps == [{"frame": 0, "endFrame": 45}, {"frame": 240, "endFrame": 300}]
    assert qe.DICT["output.json"]["first-frame"][2](0.0, ctx)[1] == [{"frame": 0}]
    assert qe.DICT["output.json"]["static-run"][2]({"startFrame": 30, "endFrame": 117, "sec": 2.9}, ctx)[1] == \
        [{"frame": 30, "endFrame": 117}]
    assert qe.tc(73.37) == "01:13.37"


def test_stale_reports_block(tmp_path):
    # 成片在终检后被重新导出（sha 变化）
    p = make_review_project(tmp_path, "P-SHA")
    pj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    pj["exports"][0]["sha256"] = "0" * 64
    (p / "project.json").write_text(json.dumps(pj), encoding="utf-8")
    q = qe.explain(p)
    assert q["verdict"] == "blocked" and [s["code"] for s in q["stale"]] == ["STALE_OUTPUT_CHECK"]

    # 工程在检查后被改动（指纹变化）
    p2 = make_review_project(tmp_path, "P-FP")
    (p2 / "composition" / "index.html").write_text("<html>改过</html>", encoding="utf-8")
    q2 = qe.explain(p2)
    assert q2["verdict"] == "blocked"
    assert {s["code"] for s in q2["stale"]} == {"STALE_CHECK"} and len(q2["stale"]) == 2


def test_missing_output_check_blocks(tmp_path):
    p = make_review_project(tmp_path)
    (p / "checks" / "output.json").unlink()
    q = qe.explain(p)
    assert q["verdict"] == "blocked" and q["missing"][0]["code"] == "OUTPUT_CHECK_MISSING"


def test_unknown_check_name_is_still_shown(tmp_path):
    p = make_review_project(tmp_path)
    rep = json.loads((p / "checks" / "output.json").read_text(encoding="utf-8"))
    rep["checks"].append({"name": "future-check", "state": "needs-review", "value": {"x": 1}, "detail": "新检查"})
    (p / "checks" / "output.json").write_text(json.dumps(rep), encoding="utf-8")
    q = qe.explain(p)
    it = next(i for i in q["items"] if i["name"] == "future-check")
    assert (it["title"], it["known"], it["text"]) == ("future-check", False, '{"x": 1}')
    assert q["verdict"] == "review"


def test_report_level_failure_without_failed_check(tmp_path):
    p = make_review_project(tmp_path)
    (p / "checks" / "remotion-check.json").write_text(json.dumps({
        "status": "fail", "checks": [], "issues": [{"code": "REMOTION_BUNDLE_FAILED", "message": "打包失败"}]}))
    q = qe.explain(p)
    assert q["verdict"] == "blocked" and q["items"][0]["text"] == "打包失败"


def test_first_frame_hint_mentions_cover(tmp_path):
    p = make_review_project(tmp_path, first_frame="needs-review")
    it = next(i for i in qe.explain(p)["items"] if i["name"] == "first-frame")
    assert "设置封面" in it["hint"]
    (p / "review").mkdir(exist_ok=True)
    (p / "review" / "cover.json").write_text(json.dumps({"current": {"version": "v001", "frame": 12}}))
    it = next(i for i in qe.explain(p)["items"] if i["name"] == "first-frame")
    assert "已为 v001 设置封面" in it["hint"]


def test_dictionary_covers_every_existing_check_name():
    """扫描仓库里所有真实报告：任何检查名都必须有中文词典条目（防止以后新增检查漏词）。"""
    seen = set()
    for f in glob.glob(str(REPO / "projects" / "*" / "checks" / "*.json")):
        name = Path(f).name
        if name not in qe.REPORTS:
            continue
        rep = json.loads(Path(f).read_text(encoding="utf-8"))
        seen |= {(name, c.get("name")) for c in rep.get("checks") or []}
    assert seen, "仓库里应有真实报告"
    missing = sorted(f"{r}:{n}" for r, n in seen if n not in qe.DICT.get(r, {}))
    assert missing == []


def test_cli_text(tmp_path, capsys):
    p = make_review_project(tmp_path, first_frame="needs-review")
    assert qe.main(["--project", str(p), "--text"]) == 0
    out = capsys.readouterr().out
    assert out.splitlines()[0] == "质检结论：需要你看 1 处（成片 v001）"
    assert "需复核：成片终检 · 首帧" in out


def test_blank_run_jumps_to_emptiest_frame(tmp_path):
    q = qe.explain(make_review_project(tmp_path, blank=[{"startFrame": 106, "endFrame": 142, "sec": 1.233, "minFrame": 112}]))
    it = next(i for i in q["items"] if i["name"] == "blank-run")
    assert it["jumps"] == [{"frame": 112, "startFrame": 106, "endFrame": 142}]


def test_loudness_hint_points_to_audio_mix(tmp_path):
    """响度不达标时提示可用 project.audio_mix 归一（不自动改用户配音）。"""
    p = make_review_project(tmp_path, loudness="needs-review")
    it = next(i for i in qe.explain(p)["items"] if i["name"] == "loudness")
    assert it["hint"] and "project.audio_mix" in it["hint"]
    p2 = make_review_project(tmp_path / "ok", loudness="pass")
    assert next(i for i in qe.explain(p2)["items"] if i["name"] == "loudness")["hint"] is None


def test_s15_qc_ack_binds_version_and_sha(tmp_path):
    p = make_review_project(tmp_path, "P-ACK", first_frame="needs-review")
    q = qe.explain(p)
    assert q["needsReview"] == ["output.json:first-frame"] and not any(it["acked"] for it in q["items"])
    out = qe.ack(p, "v001", "output.json:first-frame")
    assert next(it for it in out["items"] if it["key"] == "output.json:first-frame")["acked"] is True
    for ver, key, code in (("v009", "output.json:first-frame", "QC_ACK_VERSION"), ("v001", "output.json:spec", "QC_ACK_KEY")):
        try:
            qe.ack(p, ver, key)
            raise AssertionError("应拒绝")
        except qe.AckError as exc:
            assert exc.code == code
    # 成片换了（sha 变化）→ 之前的确认作废
    acks = json.loads((p / qe.ACKS_REL).read_text(encoding="utf-8"))
    acks["videoSha256"] = "0" * 64
    (p / qe.ACKS_REL).write_text(json.dumps(acks), encoding="utf-8")
    assert not any(it["acked"] for it in qe.explain(p)["items"])


def test_omitted_edit_must_be_acknowledged_before_approval(tmp_path):
    from tools import workbench_api as api
    p = make_review_project(tmp_path, "P-OMIT")
    cfg = json.loads((p / "project.json").read_text(encoding="utf-8"))
    cfg["exports"][-1]["omitsEdit"] = {"revision": 3}
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    q = qe.explain(p)
    assert q["verdict"] == "review" and q["needsReview"] == ["export:omits-edit"]
    assert "第 3 次修订" in q["items"][0]["text"]
    assert api.get_project_detail(tmp_path, "P-OMIT")["exports"][-1]["omitsEdit"] == {"revision": 3}
    try:
        api.approve_project(tmp_path, "P-OMIT", human_review=True, version="v001")
        raise AssertionError("未确认时应拒绝")
    except api.WorkbenchError as exc:
        assert exc.code == "APPROVE_NOT_ACKNOWLEDGED" and exc.details == ["export:omits-edit"]
    out = api.approve_project(tmp_path, "P-OMIT", human_review=True, version="v001", acknowledged=["export:omits-edit"])
    assert out["project"]["status"] == "approved"


def _add(p, *checks):
    path = p / "checks" / "output.json"
    rep = json.loads(path.read_text(encoding="utf-8"))
    names = {c["name"] for c in checks}
    rep["checks"] = [c for c in rep["checks"] if c["name"] not in names] + list(checks)
    path.write_text(json.dumps(rep), encoding="utf-8")
    return {i["name"]: i for i in qe.explain(p)["items"]}


def test_sound_tiers_group_and_legacy_stays_judged(tmp_path):
    events = [{"kind": "level", "frame": f, "end": f + 1, "tier": t, "db": db}
              for f, t, db in ((30, "info", 2), (90, "judge", -7), (110, "judge", -9), (200, "judge", 8))]
    p = make_review_project(tmp_path, "P-TIER")
    it = _add(p, {"name": "audio-events", "state": "needs-review", "value": events})["audio-events"]
    assert it["tier"] == "judge" and len(it["raw"]) == 4
    assert [(j["frame"], j["label"]) for j in it["jumps"]] == [(90, "声音突然变小"), (200, "声音突然变大")]
    assert [j["frame"] for j in it["infoJumps"]] == [30]
    # 只剩参考项时算通过，但仍能展开看
    it = _add(p, {"name": "audio-events", "state": "pass", "value": events[:1]})["audio-events"]
    assert it["tier"] == "ok" and not it["jumps"] and len(it["infoJumps"]) == 1
    # 旧报告没有分档：照样要人判断
    it = _add(p, {"name": "audio-events", "state": "needs-review", "value": [{"kind": "level", "frame": 9, "end": 10}]})["audio-events"]
    assert it["tier"] == "judge" and len(it["jumps"]) == 1 and not it["infoJumps"]


def test_unrun_required_check_blocks(tmp_path):
    p = make_review_project(tmp_path, "P-UNRUN")
    items = _add(p, {"name": "audio-events", "state": "not-tested", "value": None})
    q = qe.explain(p)
    assert items["audio-events"]["tier"] == "untested" and q["verdict"] == "blocked"
    assert q["missing"][0]["code"] == "CHECK_NOT_RUN"
    _add(p, {"name": "audio-events", "state": "pass", "value": []}, {"name": "blank-run", "state": "not-tested", "value": None})
    assert qe.explain(p)["verdict"] == "pass"   # 空帧检查缺底色信息，不阻断，但仍标未检查


def test_static_run_is_not_asked_twice(tmp_path):
    p = make_review_project(tmp_path, "P-STILL")
    still = {"name": "static-run", "state": "needs-review", "value": {"startFrame": 61, "endFrame": 142, "sec": 2.7}}
    freeze = {"name": "frame-events", "state": "needs-review", "value": [{"kind": "freeze", "frame": 60, "end": 143}]}
    assert "static-run" in _add(p, still)
    items = _add(p, still, freeze)
    assert "static-run" not in items and items["frame-events"]["tier"] == "judge"
