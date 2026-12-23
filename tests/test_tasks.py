#!/usr/bin/env python3
"""S11-T4.1：任务单状态机、task.* 操作、批准成片即验收任务。"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from tools import ops_registry as reg
from tools import tasks, workbench_api as api

REPO = Path(__file__).resolve().parent.parent


@pytest.fixture()
def root(tmp_path: Path) -> Path:
    r = tmp_path / "ws"
    (r / "projects").mkdir(parents=True)
    shutil.copytree(REPO / "styles", r / "styles")
    return r


def test_state_machine_roles(root: Path):
    t = tasks.create(root, {"title": "税率对比短片", "brief": "同样一笔钱。", "aspect": "9:16"}, by="user", source="workbench")
    assert t["id"].startswith("TASK-") and t["status"] == "queued" and (root / "inbox" / t["id"]).is_dir()
    tid = t["id"]
    # Agent 不能验收或取消；用户不能替 Agent 认领
    for by, to in (("agent", "accepted"), ("agent", "cancelled"), ("user", "in_progress"), ("user", "accepted")):
        with pytest.raises(tasks.TaskError) as e:
            tasks.transition(root, tid, to, by=by, note="x")
        assert e.value.code == "TASK_TRANSITION_DENIED"
    tasks.transition(root, tid, "in_progress", by="agent")
    with pytest.raises(tasks.TaskError) as e:
        tasks.transition(root, tid, "queued", by="agent")
    assert e.value.code == "NOTE_REQUIRED"
    tasks.transition(root, tid, "delivered", by="agent", deliveredVersion="v001")
    with pytest.raises(tasks.TaskError) as e:
        tasks.transition(root, tid, "rejected", by="user")
    assert e.value.code == "NOTE_REQUIRED"
    tasks.transition(root, tid, "rejected", by="user", note="节奏太慢")
    assert tasks.next_task(root)["id"] == tid  # 被退回的任务回到待办队列
    tasks.transition(root, tid, "in_progress", by="agent")
    out = tasks.transition(root, tid, "delivered", by="agent", deliveredVersion="v002")
    assert out["metrics"]["rounds"] == 2 and out["deliveredVersion"] == "v002"
    out = tasks.transition(root, tid, "accepted", by="user")
    assert out["metrics"]["closedAt"] and [h["to"] for h in out["history"]][-1] == "accepted"
    with pytest.raises(tasks.TaskError):
        tasks.transition(root, tid, "cancelled", by="user", note="晚了")  # 已结束


def test_ids_order_and_next(root: Path):
    a = tasks.create(root, {"title": "一"}, by="user", source="workbench")
    b = tasks.create(root, {"title": "二"}, by="agent", source="chat")
    assert int(b["id"][-2:]) == int(a["id"][-2:]) + 1
    assert tasks.next_task(root)["id"] == a["id"]
    with pytest.raises(tasks.TaskError):
        tasks.create(root, {"title": "", "brief": ""}, by="user", source="workbench")
    with pytest.raises(tasks.TaskError):
        tasks.get(root, "../etc")
    (root / "inbox" / a["id"] / "ref.png").write_bytes(b"x")
    assert f"inbox/{a['id']}/ref.png" in tasks.get(root, a["id"])["materials"]
    assert tasks.save_upload(root, a["id"], "ref.png", b"y").endswith("ref-2.png")
    with pytest.raises(tasks.TaskError):
        tasks.save_upload(root, a["id"], ".env", b"z")


def test_ops_claim_deliver_and_approve_accepts(root: Path):
    ctx = reg.Ctx(root=root, caller="test")
    t = reg.call("task.create", {"title": "对话下达", "brief": "第一句。第二句。", "styleRef": "STYLE-002@1.0.0",
                                 "aspect": "16:9", "claim": True}, ctx)["result"]
    assert t["createdBy"] == "agent" and t["source"] == "chat" and t["status"] == "in_progress" and t["projectCreated"]
    pid = t["projectId"]
    cfg = json.loads((root / "projects" / pid / "project.json").read_text(encoding="utf-8"))
    assert cfg["styleRef"] == "STYLE-002@1.0.0" and (cfg["delivery"]["width"], cfg["delivery"]["height"]) == (1920, 1080)
    assert (root / "projects" / pid / "inputs" / "script.txt").read_text(encoding="utf-8").startswith("第一句")
    assert reg.call("task.next", {}, ctx)["result"]["task"] is None

    with pytest.raises(reg.OpError) as e:
        reg.call("task.deliver", {"taskId": t["id"], "version": "v001", "note": "首版"}, ctx)
    assert e.value.code == "VERSION_REQUIRED"
    with pytest.raises(reg.OpError) as e:
        reg.call("task.review", {}, ctx)
    assert e.value.code == "HUMAN_ONLY"

    # 模拟渲染导出完成：登记一个导出版本并进入 awaiting_review
    from tests.w3b_fixture import make_review_project
    proj = make_review_project(root, pid)
    cfg["exports"] = json.loads((proj / "project.json").read_text())["exports"]
    cfg["status"] = "awaiting_review"
    (root / "projects" / pid / "project.json").write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
    d = reg.call("task.deliver", {"taskId": t["id"], "version": "v001", "note": "首版，缺真实数据"}, ctx)["result"]
    assert d["status"] == "delivered" and d["deliveryNote"] == "首版，缺真实数据"

    assert tasks.accept_for_project(root, pid, "v001") == [t["id"]]
    assert tasks.get(root, t["id"])["status"] == "accepted"


def test_review_api_and_scope(root: Path):
    t = api.create_task_api(root, {"title": "工作台建单"})
    assert t["createdBy"] == "user" and t["source"] == "workbench"
    with pytest.raises(api.WorkbenchError):
        api.review_task_api(root, t["id"], {"to": "accepted"})  # 还没交付
    out = api.review_task_api(root, t["id"], {"to": "cancelled", "note": "不做了"})
    assert out["status"] == "cancelled"
    scoped = reg.Ctx(root=root, caller="test", scope_project="P-X")
    with pytest.raises(reg.OpError) as e:
        reg.call("task.next", {}, scoped)
    assert e.value.code == "SCOPE_DENIED"


def test_plan_written_back(root: Path):
    """S29：接手时写回创作方案，可不填；再写覆盖；缺项拒绝。"""
    t = tasks.create(root, {"title": "方案"}, by="agent", source="chat")
    ctx = reg.Ctx(root=root, caller="test")
    call = lambda **a: reg.call("task.note", {"taskId": t["id"], "text": "想好了", **a}, ctx)["result"]
    assert "plan" not in call()
    call(plan={"understanding": "给店主看", "approach": "一张账单讲完", "open": "要不要真人配音"})
    call()
    saved = tasks.get(root, t["id"])["plan"]
    assert saved["understanding"] == "给店主看" and saved["open"] and saved["at"]
    with pytest.raises(tasks.TaskError):
        tasks.note(root, t["id"], "x", plan={"understanding": "只有一半"})
