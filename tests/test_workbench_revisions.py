"""ADR-013：工作台不再拉起 Agent。修订由用户自己的 Agent 会话完成，交接点是批注文件。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import ops_registry as reg, workbench_api as api, workbench_feedback as fb, workbench_revisions as wr

PID = "PROJECT-HANDOFF"


@pytest.fixture()
def ws(tmp_path: Path) -> Path:
    proj = tmp_path / "projects" / PID
    (proj / "review").mkdir(parents=True)
    (proj / "project.json").write_text(json.dumps({
        "projectId": PID, "status": "awaiting_review",
        "exports": [{"version": "v001", "path": "exports/v001.mp4"}, {"version": "v002", "path": "exports/v002.mp4"}],
    }), encoding="utf-8")
    return tmp_path


def _call(root: Path, op: str, args: dict) -> dict:
    return reg.call(op, args, reg.Ctx(root=root, caller="test"))


def _add(root: Path, comment: str, t: float) -> str:
    out = _call(root, "feedback.add", {"projectId": PID, "comment": comment, "timeSec": t})
    assert out["ok"], out
    return out["result"]["item"]["id"]


def test_feedback_state_machine_rules():
    it = fb.normalize({"id": "FB-1", "status": "resolved"})
    assert it["status"] == "verified"
    it = fb.normalize({"id": "FB-2", "status": "open"})
    with pytest.raises(fb.FeedbackError):
        fb.transition(it, "fixed", by="user")
    fb.transition(it, "in_progress", by="agent")
    with pytest.raises(fb.FeedbackError) as ei:
        fb.transition(it, "verified", by="user")
    assert ei.value.code == "FEEDBACK_LOCKED"
    fb.transition(it, "fixed", by="agent", version="v002")
    with pytest.raises(fb.FeedbackError):
        fb.transition(it, "verified", by="agent")
    with pytest.raises(fb.FeedbackError) as ei:
        fb.transition(it, "reopened", by="user")
    assert ei.value.code == "NOTE_REQUIRED"
    fb.transition(it, "reopened", by="user", note="还不够")
    fb.transition(it, "in_progress", by="agent")
    assert fb.status_before_in_progress(it) == "reopened"
    assert [h["to"] for h in it["history"]] == ["in_progress", "fixed", "reopened", "in_progress"]


def test_user_can_take_back_abandoned_in_progress():
    it = fb.normalize({"id": "FB-3", "status": "open"})
    fb.transition(it, "in_progress", by="agent")
    for to in ("verified", "ignored"):
        with pytest.raises(fb.FeedbackError) as ei:
            fb.transition(it, to, by="user")
        assert ei.value.code == "FEEDBACK_LOCKED"
    fb.transition(it, "open", by="user")  # 外部 Agent 中途放弃：用户收回
    assert it["status"] == "open" and it["history"][-1]["by"] == "user"


def test_handoff_text_selection_and_loop_instructions(ws: Path):
    a = _add(ws, "标题停留偏短", 1.0)
    b = _add(ws, "结尾数字太小", 5.5)
    full = api.handoff_api(ws, PID)
    assert full["feedbackIds"] == [a, b]
    for must in ("feedback.mark", "in_progress", "status=fixed，version=<新版本>", "project.frames", "tag=FIX-<新版本>",
                 "不要把批注标为 verified", "标题停留偏短", "结尾数字太小"):
        assert must in full["text"], must
    one = _call(ws, "feedback.handoff", {"projectId": PID, "ids": b})["result"]
    assert one["feedbackIds"] == [b] and "标题停留偏短" not in one["text"] and "times=[5.5]" in one["text"]
    with pytest.raises(api.WorkbenchError) as ei:
        api.handoff_api(ws, PID, ["FB-999"])
    assert ei.value.code == "FEEDBACK_NOT_FOUND"


def test_mark_fixed_requires_exported_version(ws: Path):
    fid = _add(ws, "配色偏灰", 2.0)
    assert _call(ws, "feedback.mark", {"projectId": PID, "feedbackId": fid, "status": "in_progress"})["ok"]
    for args in ({}, {"version": "v009"}):
        with pytest.raises(reg.OpError) as ei:
            _call(ws, "feedback.mark", {"projectId": PID, "feedbackId": fid, "status": "fixed", **args})
        assert ei.value.code == "VERSION_REQUIRED"
    out = _call(ws, "feedback.mark", {"projectId": PID, "feedbackId": fid, "status": "fixed",
                                      "version": "v002", "note": "提高饱和度"})
    assert out["ok"] and out["result"]["item"]["fixedIn"] == "v002"


def test_fix_rounds_feed_compare_and_inbox(ws: Path):
    proj = ws / "projects" / PID
    (proj / "review" / "revisions").mkdir()
    (proj / "review" / "revisions" / "REV-001.json").write_text(json.dumps(
        {"id": "REV-001", "status": "done", "startedAt": "2026-01-01T00:00:00", "feedbackIds": []}), encoding="utf-8")
    ids = [_add(ws, f"问题{i}", float(i)) for i in range(3)]
    for fid in ids[:2]:
        _call(ws, "feedback.mark", {"projectId": PID, "feedbackId": fid, "status": "in_progress"})
        _call(ws, "feedback.mark", {"projectId": PID, "feedbackId": fid, "status": "fixed", "version": "v002",
                                    "note": f"{fid} 已改"})
    revs = _call(ws, "revision.list", {"projectId": PID})["result"]["revisions"]
    assert [r["id"] for r in revs] == ["REV-001", "FIX-v002"]
    fix = revs[1]
    assert (fix["fromVersion"], fix["toVersion"], fix["feedbackIds"]) == ("v001", "v002", ids[:2])
    assert fix["results"][0] == {"feedbackId": ids[0], "outcome": "fixed", "summary": f"{ids[0]} 已改"}
    assert _call(ws, "revision.get", {"projectId": PID, "revisionId": "FIX-v002"})["result"]["revision"] == fix
    assert api.get_project_detail(ws, PID)["revisions"][-1]["id"] == "FIX-v002"
    row = wr.inbox(ws)[0]
    assert row["count"] == 2 and {it["revisionId"] for it in row["items"]} == {"FIX-v002"}
    with pytest.raises(wr.RevisionError) as ei:
        wr.read_revision(proj, "../x")
    assert ei.value.code == "INVALID_REVISION_ID"


def test_fix_round_with_unexported_version_is_flagged(ws: Path):
    proj = ws / "projects" / PID
    it = fb.normalize({"id": "FB-001", "status": "open", "comment": "x", "timeSec": 0})
    fb.transition(it, "in_progress", by="agent")
    fb.transition(it, "fixed", by="agent", version="v007")  # 绕过接口直接写：导出记录里没有 v007
    rounds = wr.fix_rounds(proj, [it])
    assert rounds[0]["status"] == "needs-attention" and rounds[0]["toVersion"] is None
