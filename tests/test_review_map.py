"""导演审片清单、草稿隔离、版本核对。临时项目，不碰用户数据。"""
import json
import os

import pytest

from tests.w3b_fixture import make_review_project
from tools import brief, ops_registry as reg, tasks, workbench_api as api

PID = "P-MAP"


def setup_project(root):
    p = make_review_project(root, PID, first_frame="needs-review")
    (p / "plan").mkdir()
    shots = [{"shotId": f"S{i}", "startFrame": i * 30, "endFrameExclusive": (i + 1) * 30,
              "cues": [{"name": "beat", "frame": i * 30 + 5}]} for i in range(10)]
    (p / "plan/storyboard.json").write_text(json.dumps({"fps": 30, "scenes": [{"sceneId": "SC01", "shots": shots}]}))
    return p


def test_map_frame_batches_and_scope(tmp_path):
    p = setup_project(tmp_path)
    ctx = reg.Ctx(root=tmp_path, scope_project=PID)
    out = reg.call("project.review_map", {"projectId": PID}, ctx)["result"]
    assert out["timelineMatched"] and not out["errors"] and len(out["shots"]) == 10
    assert out["attention"][0]["key"] == "output.json:first-frame"
    batches = out["frameBatches"]
    assert all(b["version"] == "v001" and b["projectId"] == PID and 1 <= len(b["times"]) <= 24 for b in batches)
    frames = [round(t * 30) for b in batches for t in b["times"]]
    assert frames == sorted(set(frames))
    assert {0, 5, 29, 30, 35, 299} <= set(frames)
    assert len(batches) > 1
    with pytest.raises(reg.OpError, match="只允许操作"):
        reg.call("project.review_map", {"projectId": "P-OTHER"}, ctx)
    (p / "composition/index.html").write_text("changed")
    changed = api.review_map_api(tmp_path, PID)
    assert changed["binding"] == "edited-since" and not changed["shots"] and not changed["sentences"]
    assert not changed["timelineMatched"]


def test_hidden_drafts_and_batch_conflict(tmp_path):
    setup_project(tmp_path)
    ctx = reg.Ctx(root=tmp_path)
    for comment in ["尚未交出甲", "尚未交出乙"]:
        api.add_feedback(tmp_path, PID, {"comment": comment, "draft": True, "attribution": "style-spec"})
    old = api.list_feedback(tmp_path, PID)
    assert len(old) == 2
    for op in ["project.get", "project.review_map", "project.timeline", "feedback.handoff", "feedback.list", "promote.triage"]:
        result = reg.call(op, {"projectId": PID}, ctx)
        assert "尚未交出" not in json.dumps(result, ensure_ascii=False), op
    assert "尚未交出" not in str(brief.sec_taste(tmp_path, []))
    assert "尚未交出" not in str(brief.sec_project(tmp_path, PID))
    with pytest.raises(reg.OpError) as err:
        reg.call("feedback.submit_drafts", {"projectId": PID}, ctx)
    assert err.value.code == "HUMAN_ONLY"
    api.update_feedback(tmp_path, PID, old[1]["id"], {"comment": "另一个窗口改过"})
    with pytest.raises(api.WorkbenchError) as exc:
        api.submit_drafts(tmp_path, PID, {"drafts": old})
    assert exc.value.code == "DRAFT_CHANGED"
    updated = api.list_feedback(tmp_path, PID)
    assert all(f["draft"] for f in updated)
    api.add_feedback(tmp_path, PID, {"comment": "稍后再交", "draft": True})
    api.submit_drafts(tmp_path, PID, {"drafts": updated})
    sent = api.review_map_api(tmp_path, PID)["feedback"]
    assert [f["comment"] for f in sent] == ["尚未交出甲", "另一个窗口改过"]
    assert api.list_feedback(tmp_path, PID)[2]["draft"]
    # Submitted notes reach this production inbox. They cannot become approved taste examples by submission alone.
    group = reg.call("feedback.inbox", {"projectId": PID}, ctx)["result"]["projects"][0]
    assert [i["comment"] for i in group["items"]] == ["尚未交出甲", "另一个窗口改过"]
    assert "另一个窗口改过" not in str(brief.sec_taste(tmp_path, []))
    assert "另一个窗口改过" not in str(brief.sec_taste(tmp_path, [], PID))


@pytest.mark.parametrize("problem,code", [
    ("missing", "VIDEO_MISSING"), ("replaced", "VIDEO_MISMATCH"),
    ("report", "REPORT_MISMATCH"), ("blocked", "CHECK_BLOCKED"),
])
def test_delivery_requires_verified_export(tmp_path, problem, code):
    p = setup_project(tmp_path)
    t = tasks.create(tmp_path, {"title": "验收"}, by="agent", source="chat")
    tasks.claim(tmp_path, t["id"], project_id=PID)
    video, report = p / "exports/v001.mp4", p / "checks/output.json"
    if problem == "missing":
        video.unlink()
    elif problem == "replaced":
        video.write_bytes(b"different")
    elif problem == "report":
        report.write_text("{}")
    else:
        report.write_text(json.dumps({**json.loads(report.read_text()), "status": "fail"}))
    out = api.review_map_api(tmp_path, PID)
    assert out["errors"][0]["code"] == code and not out["frameBatches"]
    with pytest.raises(tasks.TaskError) as exc:
        tasks.deliver(tmp_path, t["id"], version="v001", note="初稿")
    assert exc.value.code == code
    assert tasks.get(tmp_path, t["id"])["status"] == "in_progress"


def test_latest_export_uses_registration_not_mtime(tmp_path):
    p = setup_project(tmp_path)
    cfg = json.loads((p / "project.json").read_text())
    cfg["exports"].append({**cfg["exports"][0], "version": "v002", "path": "exports/v002.mp4"})
    (p / "project.json").write_text(json.dumps(cfg))
    (p / "exports/v002.mp4").write_bytes((p / "exports/v001.mp4").read_bytes())
    os.utime(p / "exports/v002.mp4", (10, 10))
    (p / "exports/extra.mp4").write_bytes(b"unregistered")
    assert api.list_projects(tmp_path)[0]["latestExport"]["version"] == "v002"
    assert api.get_project_detail(tmp_path, PID)["exports"][-1]["version"] == "v002"
    t = tasks.create(tmp_path, {"title": "测试"}, by="agent", source="chat")
    tasks.claim(tmp_path, t["id"], project_id=PID)
    with pytest.raises(tasks.TaskError) as exc:
        tasks.deliver(tmp_path, t["id"], version="v001", note="旧版")
    assert exc.value.code == "VERSION_NOT_LATEST"
    out = tasks.deliver(tmp_path, t["id"], version="v002", note="新版")
    assert out["status"] == "delivered"
    assert out["preDeliveryReview"]["version"] == "v002"
    assert out["preDeliveryReview"]["attention"][0]["key"] == "output.json:first-frame"
    assert "preDeliveryReview" not in tasks.get(tmp_path, t["id"])


def test_snapshot_follows_video_across_rewrites(tmp_path):
    from tools import project_timeline as timeline
    p = setup_project(tmp_path)
    plan = p / "plan"
    (plan / "audio-timestamps.json").write_text(json.dumps({"tokens": [{"text": "第一版", "start": 0, "end": 1}]}))
    cfg = json.loads((p / "project.json").read_text())
    record = cfg["exports"][0]
    rel = timeline.save_snapshot(p, record, timeline.timeline_content(p, cfg))
    (p / "project.json").write_text(json.dumps(cfg))
    (plan / "audio-timestamps.json").unlink()
    (plan / "storyboard.json").write_text("{}")
    tl = api.get_project_timeline(tmp_path, PID, "v001")
    assert not tl["shots"] and tl["snapshot"]["shots"][0]["shotId"] == "S0"
    assert tl["snapshot"]["sentences"][0]["text"] == "第一版"
    assert "feedback" not in tl["snapshot"]
    result = api.review_map_api(tmp_path, PID)
    assert result["timelineSource"] == "snapshot" and len(result["shots"]) == 10
    fb = api.add_feedback(tmp_path, PID, {"comment": "旧版", "exportVersion": "v001", "timeSec": 0.5, "fps": 60})["item"]
    assert (fb["line"], fb["shotId"], fb["frame"]) == ("第一版", "S0", 15)
    raw = (p / rel).read_bytes()
    (p / rel).write_bytes(raw + b" ")
    assert api.get_project_timeline(tmp_path, PID, "v001")["snapshot"] is None
    assert not api.review_map_api(tmp_path, PID)["timelineMatched"]
    (p / rel).write_bytes(raw)
    (p / "exports/v001.mp4").write_bytes(b"another video")
    assert api.get_project_timeline(tmp_path, PID, "v001")["snapshot"] is None
    assert not api.review_map_api(tmp_path, PID)["timelineMatched"]
