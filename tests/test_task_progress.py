#!/usr/bin/env python3
"""S15-T2.1/T2.2：任务七步进度推断、帧进度、时间线与 task.note。"""
from __future__ import annotations

import fcntl
import json
import os
import time
from datetime import datetime
from pathlib import Path

import pytest

from tools import ops_registry as reg
from tools import task_progress as tp
from tools import tasks


@pytest.fixture()
def root(tmp_path: Path) -> Path:
    r = tmp_path / "ws"
    (r / "projects").mkdir(parents=True)
    (r / ".workbench" / "jobs").mkdir(parents=True)
    (r / ".workbench" / "owners").mkdir(parents=True)
    return r


def _task(root: Path, **kw) -> dict:
    t = tasks.create(root, {"title": "个税三个误区", "brief": "做个 40 秒竖屏。", "aspect": "9:16"}, by="agent", source="chat")
    if kw.get("claimed", True):
        t = tasks.transition(root, t["id"], "in_progress", by="agent", projectId="P-X")
    return t


def _project(root: Path, status: str, history: list | None = None) -> Path:
    p = root / "projects" / "P-X"
    (p / "checks").mkdir(parents=True, exist_ok=True)
    (p / "project.json").write_text(json.dumps({"projectId": "P-X", "status": status,
                                                "statusHistory": history or [{"status": status, "at": "2026-12-10T10:00:00"}]}),
                                    encoding="utf-8")
    return p


def _job(root: Path, action: str, *, pid: str = "P-X", alive: bool = True) -> int | None:
    """写一条 running 任务记录；alive=True 时持有属主凭证锁（模拟属主进程存活），返回需关闭的 fd。"""
    token = f"t-{action}-{pid}"
    fd = None
    if alive:
        fd = os.open(str(root / ".workbench" / "owners" / f"{token}.lock"), os.O_RDWR | os.O_CREAT, 0o600)
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    (root / ".workbench" / "jobs" / f"JOB-{action}-{pid}.json").write_text(json.dumps({
        "id": f"JOB-{action}-{pid}", "action": action, "projectId": pid, "status": "running",
        "startedAt": datetime.now().isoformat(timespec="seconds"), "owner": {"token": token}}), encoding="utf-8")
    return fd


def test_stage_mapping_by_project_state(root: Path):
    t = _task(root)
    for pst, stage in (("created", 1), ("timing_ready", 1), ("planned", 2), ("implemented", 2), ("previewed", 2),
                       ("checked", 3), ("rendered", 4), ("awaiting_review", 4)):
        _project(root, pst)
        out = tp.progress(root, tasks.get(root, t["id"]))
        assert out["stage"] == stage, (pst, out)
    _project(root, "revising")
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 2 and out["label"] == "按意见修改"
    _project(root, "awaiting_review")
    assert tp.progress(root, tasks.get(root, t["id"]))["waitingFor"] == "agent"


def test_task_status_wins(root: Path):
    t = _task(root, claimed=False)
    out = tp.progress(root, t)
    assert out["stage"] == 0 and out["label"] == "等 Agent 开工" and out["waitingFor"] == "agent"
    tasks.transition(root, t["id"], "in_progress", by="agent", projectId="P-X")
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 0  # 认领了但项目还没建
    p = _project(root, "awaiting_review")
    (p / "exports").mkdir()
    tasks.transition(root, t["id"], "delivered", by="agent", deliveredVersion="v001", note="第一版")
    assert tp.progress(root, tasks.get(root, t["id"]))["stage"] == 5
    tasks.transition(root, t["id"], "rejected", by="user", note="节奏太慢")
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 0 and "退回" in out["label"]
    tasks.transition(root, t["id"], "in_progress", by="agent")
    tasks.transition(root, t["id"], "delivered", by="agent", deliveredVersion="v002", note="改了节奏")
    tasks.transition(root, t["id"], "accepted", by="user")
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 6 and out["waitingFor"] is None


def test_cancelled(root: Path):
    t = _task(root, claimed=False)
    tasks.transition(root, t["id"], "cancelled", by="user", note="不做了")
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["cancelled"] and out["waitingFor"] is None


@pytest.mark.parametrize("action", ["render", "revise", "first_cut"])
def test_running_render_with_frames(root: Path, action):
    t = _task(root)
    p = _project(root, "checked")
    fd = _job(root, action)
    try:
        (p / "checks" / "render-v001.log").write_text(
            "--- stderr（实时） ---\n[export] 150/780 frames (60.0s)\n[export] 300/780 frames (124.0s)\n", encoding="utf-8")
        out = tp.progress(root, tasks.get(root, t["id"]))
        assert out["stage"] == 4 and out["job"]["label"] == "生成视频"
        assert out["job"]["frames"] == {"done": 300, "total": 780, "etaSec": 198}  # S16：带大约还要
        assert reg.Ctx(root=root).jobs().list_jobs()[0]["frames"] == out["job"]["frames"]
    finally:
        os.close(fd)


def test_old_render_log_not_used_and_no_frames_is_none(root: Path):
    t = _task(root)
    p = _project(root, "checked")
    old = p / "checks" / "render-v001.log"
    old.write_text("[export] 780/780 frames\n", encoding="utf-8")
    past = time.time() - 3600
    os.utime(old, (past, past))
    fd = _job(root, "render")
    try:
        out = tp.progress(root, tasks.get(root, t["id"]))
        assert out["stage"] == 4 and out["job"]["frames"] is None  # 上一次渲染的日志不算
    finally:
        os.close(fd)


def test_dead_owner_and_test_projects_ignored(root: Path):
    t = _task(root)
    _project(root, "checked")
    _job(root, "render", alive=False)  # 属主已退出：不算运行中
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["job"] is None and out["stage"] == 3
    assert tp.running_jobs(root, "ZZ-PYTEST-OPS-1") == []


def test_running_check_job(root: Path):
    t = _task(root)
    _project(root, "previewed")
    fd = _job(root, "check")
    try:
        out = tp.progress(root, tasks.get(root, t["id"]))
        assert out["stage"] == 3 and out["job"]["label"] == "自动检查" and out["job"]["frames"] is None
    finally:
        os.close(fd)


def test_blocked_reason(root: Path):
    t = _task(root)
    _project(root, "blocked", [{"status": "planned", "at": "x"}, {"status": "blocked", "at": "y", "note": "缺口播音频"}])
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["blocked"] == {"reason": "缺口播音频"}
    _project(root, "failed")
    assert "问它" in tp.progress(root, tasks.get(root, t["id"]))["blocked"]["reason"]


def test_note_and_timeline(root: Path):
    t = _task(root)
    out = tasks.note(root, t["id"], "  分镜写好了：6 幕，约 42 秒  ")
    assert out["status"] == "in_progress" and out["history"][-1] == {**out["history"][-1], "kind": "note", "by": "agent",
                                                                       "note": "分镜写好了：6 幕，约 42 秒"}
    tl = tp.timeline(tasks.get(root, t["id"]))
    assert [x["text"] for x in tl] == ["分镜写好了：6 幕，约 42 秒", "开工", "从对话里记下任务"]
    for bad, code in (("", "NOTE_REQUIRED"), ("字" * 301, "NOTE_TOO_LONG")):
        with pytest.raises(tasks.TaskError) as e:
            tasks.note(root, t["id"], bad)
        assert e.value.code == code
    _project(root, "awaiting_review")
    tasks.transition(root, t["id"], "delivered", by="agent", deliveredVersion="v002", note="修了结尾")
    assert tp.timeline(tasks.get(root, t["id"]))[0]["text"] == "交付第 2 版，等你看：修了结尾"
    tasks.transition(root, t["id"], "accepted", by="user")
    with pytest.raises(tasks.TaskError) as e:
        tasks.note(root, t["id"], "补一句")
    assert e.value.code == "TASK_CLOSED"


def test_timeline_legacy_history_without_kind():
    task = {"source": "chat", "history": [
        {"at": "1", "by": "agent", "to": "queued", "note": "对话建单"},
        {"at": "2", "by": "agent", "from": "queued", "to": "in_progress", "note": "认领并新建项目 P-1"},
        {"at": "3", "by": "agent", "from": "in_progress", "to": "delivered", "note": "第一版", "version": "v001"}]}
    assert [x["text"] for x in tp.timeline(task)] == ["交付第 1 版，等你看：第一版", "开工", "从对话里记下任务"]


def test_task_note_op_and_progress_in_list(root: Path):
    t = _task(root)
    _project(root, "planned")
    ctx = reg.Ctx(root=root, caller="test")
    out = reg.call("task.note", {"taskId": t["id"], "text": "画面做好了"}, ctx)
    assert out["ok"], out
    listed = reg.call("task.list", {}, ctx)["result"]["tasks"][0]
    assert listed["progress"]["stage"] == 2 and listed["progress"]["timeline"][0]["text"] == "画面做好了"
    assert reg.call("task.get", {"taskId": t["id"]}, ctx)["result"]["progress"]["stage"] == 2
    scoped = reg.Ctx(root=root, caller="test", scope_project="P-X")
    with pytest.raises(reg.OpError):
        reg.call("task.note", {"taskId": t["id"], "text": "x"}, scoped)


def test_feedback_draft_not_in_handoff_until_submitted(tmp_path: Path):
    from tests.w3b_fixture import make_review_project
    from tools import workbench_api as api
    root = tmp_path / "ws2"
    make_review_project(root, "P-FB")
    d = api.add_feedback(root, "P-FB", {"timeSec": 1.0, "comment": "数字太小", "draft": True})
    fid = d["item"]["id"]
    assert d["item"]["draft"] is True
    assert api.handoff_api(root, "P-FB")["feedbackIds"] == []
    ctx = reg.Ctx(root=root, caller="test")
    with pytest.raises(reg.OpError) as e:
        reg.call("feedback.mark", {"projectId": "P-FB", "feedbackId": fid, "status": "in_progress"}, ctx)
    assert e.value.code == "FEEDBACK_DRAFT"
    out = api.update_feedback(root, "P-FB", fid, {"submit": True})
    assert "draft" not in out["item"] and out["item"]["submittedAt"]
    assert api.handoff_api(root, "P-FB")["feedbackIds"] == [fid]


def test_delivered_then_feedback_sent_is_agent_turn(root: Path):
    """交付后你把意见交给了 Agent：轮到 Agent 改（第 2 步），草稿意见不算；意见改好后回到等你看。"""
    t = _task(root)
    p = _project(root, "awaiting_review")
    tasks.transition(root, t["id"], "delivered", by="agent", deliveredVersion="v001", note="第一版")
    (p / "review").mkdir()
    fb = p / "review" / "feedback.json"

    def write(items):
        fb.write_text(json.dumps({"items": items}), encoding="utf-8")

    write([{"id": "FB-001", "status": "open", "draft": True}])
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 5 and out["waitingFor"] == "user"  # 只有草稿：仍是等你看
    write([{"id": "FB-001", "status": "open"}])
    out = tp.progress(root, tasks.get(root, t["id"]))
    assert out["stage"] == 2 and out["waitingFor"] == "agent" and out["label"] == "已提交，等待返修"
    assert out["inProgressFeedbackCount"] == 0
    write([{"id": "FB-001", "status": "in_progress"}])
    active = tp.progress(root, tasks.get(root, t["id"]))
    assert active["inProgressFeedbackCount"] == 1 and active["label"] == "按你的意见修改"
    assert tp.progress(root, tasks.get(root, t["id"]))["stage"] == 2
    write([{"id": "FB-001", "status": "fixed"}])
    assert tp.progress(root, tasks.get(root, t["id"]))["waitingFor"] == "user"


# ---- S16：大约还要、用时 ----

def test_render_eta_after_30_frames(root: Path):
    p = _project(root, "checked")
    log = p / "checks" / "render-v001.log"
    log.write_text("[export] 0/780 frames (0.0s) workers=6\n[export] 20/780 frames (1.0s)\n", encoding="utf-8")
    assert tp.render_frames(p, time.time() - 5) == {"done": 20, "total": 780}
    log.write_text("[export] 0/780 frames (0.0s) workers=6\n[export] 156/780 frames (6.0s)\n", encoding="utf-8")
    assert tp.render_frames(p, time.time() - 5) == {"done": 156, "total": 780, "etaSec": 24}
    log.write_text("[export] 780/780 frames (30.0s)\n", encoding="utf-8")
    assert tp.render_frames(p, time.time() - 5) == {"done": 780, "total": 780}


def _hist(task_id: str, root: Path, entries: list[dict]) -> dict:
    """直接改写任务 history，构造指定时刻的交付 / 退回记录。"""
    path = root / "tasks" / f"{task_id}.json"
    t = json.loads(path.read_text(encoding="utf-8"))
    t["createdAt"] = "2026-12-10T10:00:00"
    t["history"] = [{"at": "2026-12-10T10:00:00", "by": "agent", "to": "queued"}] + entries
    path.write_text(json.dumps(t, ensure_ascii=False), encoding="utf-8")
    return t


def _exports(p: Path, renders: list[tuple[str, float]]) -> None:
    cfg = json.loads((p / "project.json").read_text(encoding="utf-8"))
    cfg["exports"] = [{"version": f"v{i + 1:03d}", "renderedAt": at, "render": {"wallSec": sec}}
                      for i, (at, sec) in enumerate(renders)]
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")


def _feedback(p: Path, items: list[dict]) -> None:
    (p / "review").mkdir(exist_ok=True)
    (p / "review" / "feedback.json").write_text(json.dumps({"items": items}), encoding="utf-8")


def test_timing_first_cut_only(root: Path):
    t = _task(root)
    p = _project(root, "awaiting_review")
    _exports(p, [("2026-12-10T10:11:00", 40.0)])
    t = _hist(t["id"], root, [{"at": "2026-12-10T10:12:00", "by": "agent", "to": "delivered", "version": "v001"}])
    assert tp.timing(root, t) == {"firstCut": {"sec": 720, "renderSec": 40, "version": "v001"}, "rounds": []}
    assert tp.progress(root, t)["timing"]["firstCut"]["sec"] == 720


def test_timing_two_rounds_with_feedback_reject_and_reopen(root: Path):
    t = _task(root)
    p = _project(root, "awaiting_review")
    _exports(p, [("2026-12-10T10:11:00", 40.0), ("2026-12-10T10:31:00", 30.0), ("2026-12-10T11:05:00", 35.0),
                 ("2026-12-10T11:06:00", 33.0)])
    _feedback(p, [
        # 草稿 10:15 记下、10:20 才交出：按交出时间算
        {"id": "FB-001", "createdAt": "2026-12-10T10:15:00", "submittedAt": "2026-12-10T10:20:00", "status": "fixed",
         "history": [{"at": "2026-12-10T10:15:00", "by": "user", "to": "open"},
                     # 第 2 版对照时退回（reopened）
                     {"at": "2026-12-10T10:50:00", "by": "user", "from": "fixed", "to": "reopened"}]},
        {"id": "FB-002", "createdAt": "2026-12-10T10:25:00", "draft": True, "status": "open"},  # 草稿不算
    ])
    t = _hist(t["id"], root, [
        {"at": "2026-12-10T10:12:00", "by": "agent", "to": "delivered", "version": "v001"},
        {"at": "2026-12-10T10:32:00", "by": "agent", "to": "delivered", "version": "v002"},
        {"at": "2026-12-10T10:40:00", "by": "agent", "kind": "note", "note": "顺手记一句"},
        {"at": "2026-12-10T10:45:00", "by": "user", "to": "rejected", "note": "整体太暗"},
        {"at": "2026-12-10T11:07:00", "by": "agent", "to": "delivered", "version": "v003"},
    ])
    got = tp.timing(root, t)
    assert got["firstCut"] == {"sec": 720, "renderSec": 40, "version": "v001"}
    # 第 1 轮：10:20 交出意见 → 10:32 交付第 2 版
    # 第 2 轮：10:45 退回（早于 10:50 的 reopened）→ 11:07 交付第 3 版，其间渲染两次
    assert got["rounds"] == [{"version": "v002", "sec": 720, "renderSec": 30},
                             {"version": "v003", "sec": 1320, "renderSec": 68}]


def test_timing_round_without_handoff_starts_at_previous_delivery(root: Path):
    t = _task(root)
    _project(root, "awaiting_review")
    t = _hist(t["id"], root, [
        {"at": "2026-12-10T10:12:00", "by": "agent", "to": "delivered", "version": "v001"},
        {"at": "2026-12-10T10:20:00", "by": "agent", "to": "delivered", "version": "v002"},
    ])
    assert tp.timing(root, t)["rounds"] == [{"version": "v002", "sec": 480, "renderSec": 0}]


def test_timing_missing_records_are_none(root: Path):
    t = _task(root, claimed=False)
    assert tp.timing(root, t) == {"firstCut": None, "rounds": []}
    t2 = dict(t, createdAt=None, history=[{"at": "2026-12-10T10:12:00", "to": "delivered", "version": "v001"}])
    assert tp.timing(root, t2)["firstCut"] is None
