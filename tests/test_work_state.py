"""S29 阶段 3：作品状态只算一次（tools/work_state.py）。"""
import json


from datetime import datetime, timedelta

import pytest

from tools import ops_registry as reg, tasks, work_state as ws, workbench_api as api, workbench_feedback as fb

V = {"version": "v002"}
ROWS = [
    ({"task": "cancelled", **V}, "cancelled", None),
    ({"task": "in_progress", "job": "生成视频"}, "running", "machine"),
    ({"task": "in_progress", "stuck": "缺录音"}, "stuck", "user"),
    ({"task": "delivered", "fixed": 2, **V}, "confirm", "user"),
    ({"task": "delivered", "claimed": 1, **V}, "revising", "agent"),
    ({"task": "delivered", "sent": 1, **V}, "sent", "agent"),
    ({"task": "rejected", **V}, "rejected", "agent"),
    ({"task": "delivered", "drafts": 3, **V}, "draft", "user"),
    ({"task": "delivered", "blockers": 1, **V}, "blocked", "agent"),
    ({"task": "accepted", "project": "approved", "approvedVersion": "v002", **V}, "approved", None),
    ({"task": "delivered", "project": "awaiting_review", **V}, "review", "user"),
    ({"task": "queued"}, "queued", "agent"),
    ({"task": "in_progress", "project": "created", "boards": True}, "direction", "user"),
    ({"task": "in_progress", "project": "implemented"}, "making", "agent"),
]


@pytest.mark.parametrize("facts,key,actor", ROWS)
def test_each_row(facts, key, actor):
    s = ws.decide(facts)
    assert (s["key"], s["actor"]) == (key, actor) and s["label"]


def test_first_match_wins():
    facts = {"task": "delivered", "project": "awaiting_review", **V, "job": "自动检查", "stuck": "缺录音", "fixed": 1, "claimed": 1,
             "sent": 1, "drafts": 1, "blockers": 1}
    seen = []
    for drop in ("job", "stuck", "fixed", "claimed", "sent", "drafts", "blockers", None):
        seen.append(ws.decide(facts)["key"])
        facts.pop(drop, None)
    assert seen == ["running", "stuck", "confirm", "revising", "sent", "draft", "blocked", "review"]


def test_special_combinations():
    key = lambda **f: ws.decide(f)["key"]
    assert key() == "making"
    assert key(project="awaiting_review", **V) == "review"                      # 没有任务单的旧作品
    assert key(project="approved", **V) == "approved"                           # 旧批准记录没写版本
    assert key(task="delivered", project="approved", approvedVersion="v001", **V) == "review"  # 批准的不是最新版
    assert key(task="in_progress", project="awaiting_review", blockers=1, **V) == "making"      # 生成了但还没交付
    assert key(task="delivered", sample=True, **V) == "direction"
    assert key(task="in_progress", project="implemented", boards=True) == "making"  # 方向已定，正在做画面


@pytest.fixture
def box(tmp_path):
    ctx = reg.Ctx(root=tmp_path, caller="test")
    call = lambda op, **a: reg.call(op, a, ctx)["result"]
    t = call("task.create", title="月食", brief="讲清月食", claim=True)
    return tmp_path, t, call


def _state(root):
    row, = api.list_projects(root)
    task, = api.list_tasks_api(root)["tasks"]
    assert row["workState"] == task["workState"] == api.work_state_api(root, row["projectId"])
    return row["workState"]


def _age(root, tid, minutes):
    """把记录整体往前拨，模拟很久没动静。"""
    old = (datetime.now() - timedelta(minutes=minutes)).isoformat(timespec="seconds")
    p = root / "tasks" / f"{tid}.json"
    t = json.loads(p.read_text())
    for h in t["history"]:
        h["at"] = old
    p.write_text(json.dumps(t))
    log = root / ".workbench" / "ops-log.jsonl"
    rows = [json.loads(x) for x in log.read_text().splitlines() if x.startswith("{")]
    log.write_text("".join(json.dumps({**r, "ts": old}) + "\n" for r in rows))


def test_activity_counts_writes_only_and_survives_bad_log(box):
    root, t, call = box
    pid, log = t["projectId"], root / ".workbench" / "ops-log.jsonl"
    _age(root, t["id"], 60)
    call("project.update_meta", projectId=pid, notes="改一下")
    assert _state(root)["activity"]["text"] == "改了作品信息"
    assert json.loads(log.read_text().splitlines()[0]).get("taskId") is None
    call("task.note", taskId=t["id"], text="分镜写好了")
    assert json.loads(log.read_text().splitlines()[-1])["taskId"] == t["id"]
    _age(root, t["id"], 60)
    before = _state(root)["activity"]
    call("project.get", projectId=pid)
    assert _state(root)["activity"] == before  # 只读操作不算
    log.write_text("坏的一行\n{\"op\": 3}\n[1]\n")
    assert _state(root)["activity"]["text"] == "分镜写好了"
    log.unlink()
    assert _state(root)["activity"]["text"] == "分镜写好了"


def test_quiet_only_when_agent_turn(box):
    root, t, call = box
    assert _state(root)["activity"]["quiet"] is False
    _age(root, t["id"], 20)
    assert _state(root)["activity"]["quiet"] is False
    _age(root, t["id"], 45)
    s = _state(root)
    assert s["key"] == "making" and s["activity"]["quiet"] and "可能中断" in s["activity"]["hint"]
    assert t["projectId"] in s["activity"]["say"]
    assert "在线" not in json.dumps(s, ensure_ascii=False) and "离线" not in json.dumps(s, ensure_ascii=False)
    # 上次后台任务没成功：写原因
    jobs = root / ".workbench" / "jobs"
    jobs.mkdir(parents=True, exist_ok=True)
    at = (datetime.now() - timedelta(minutes=40)).isoformat(timespec="seconds")
    (jobs / "J1.json").write_text(json.dumps(dict(id="J1", projectId=t["projectId"], action="render", status="failed", startedAt=at, finishedAt=at)))
    assert "生成视频没有成功" in _state(root)["activity"]["hint"]
    # 轮到用户就不提示
    p = root / "projects" / t["projectId"] / "project.json"
    cfg = json.loads(p.read_text())
    cfg["status"] = "blocked"
    p.write_text(json.dumps(cfg))
    s = _state(root)
    assert s["actor"] == "user" and not s["activity"]["quiet"] and "say" not in s["activity"]


def test_unclaimed_task_and_leftover_feedback(tmp_path):
    t = tasks.create(tmp_path, {"title": "咖啡", "brief": "咖啡短片"}, by="user", source="workbench")
    view = api.get_task_api(tmp_path, t["id"])["workState"]
    assert view["key"] == "queued" and view["primary"]["say"].startswith(f"请制作任务 {t['id']}《咖啡》") and view["latest"]["kind"] == "none"
    item = dict(status="open", createdAt="2026-12-01T10:00:00")
    assert ws.feedback_facts([item])["sent"] == 1
    assert ws.feedback_facts([item], "2026-12-02T10:00:00")["sent"] == 0  # 验收前留下的，已随验收了结


def test_retry_keeps_one_task_and_one_file(tmp_path):
    fields = {"title": "咖啡", "requestId": "r1"}
    a, b = (api.create_task_api(tmp_path, fields) for _ in range(2))
    assert a["id"] == b["id"] and len(tasks.list_tasks(tmp_path)) == 1
    assert api.create_task_api(tmp_path, {"title": "咖啡"})["id"] != a["id"]
    save = lambda data: tasks.save_upload(tmp_path, a["id"], "图.png", data)
    assert save(b"1") == save(b"1") and save(b"2").endswith("图-2.png") and save(b"2").endswith("图-2.png")
    assert len(tasks.get(tmp_path, a["id"])["materials"]) == 2
