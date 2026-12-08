#!/usr/bin/env python3
"""工作台 Agent 修订闭环（S6-W1 T2.5）：全部用假 claude 驱动，不产生 API 调用。"""
from __future__ import annotations

import hashlib
import json
import os
import stat
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import pytest

from tools import workbench, workbench_agent as wa, workbench_api as api, workbench_feedback as fb

FAKE = Path(__file__).resolve().parent / "fixtures" / "fake_claude.py"
PID = "PROJECT-W1-T"


# ---------------------------------------------------------------- 夹具
def _git(root: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(root), "-c", "user.email=t@example.invalid", "-c", "user.name=t", *args],
                   check=True, capture_output=True)


@pytest.fixture
def ws(tmp_path: Path, monkeypatch) -> dict:
    root = tmp_path / "ws"
    proj = root / "projects" / PID
    for d in ("composition", "plan", "exports", "review"):
        (proj / d).mkdir(parents=True)
    (proj / "composition" / "index.html").write_text("<html></html>", encoding="utf-8")
    (proj / "plan" / "storyboard.json").write_text("{}", encoding="utf-8")
    (proj / "exports" / "v001.mp4").write_bytes(b"old")
    (proj / "project.json").write_text(json.dumps({
        "projectId": PID, "status": "awaiting_review", "engine": "hyperframes",
        "exports": [{"version": "v001", "path": "exports/v001.mp4"}],
        "statusHistory": [{"status": "awaiting_review", "at": "2026-12-06T00:00:00"}],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    (root / ".gitignore").write_text(".workbench/\n*.mp4\n", encoding="utf-8")
    _git(root, "init", "-q")
    _git(root, "add", "-A")
    _git(root, "commit", "-qm", "init")

    for sec, text in ((1.0, "标题入场太生硬"), (3.0, "数字卡片偏暗")):
        api.add_feedback(root, PID, {"timeSec": sec, "comment": text, "severity": "must", "category": "动效"})

    wrapper = tmp_path / "claude"
    wrapper.write_text(f"#!/bin/sh\nexec '{sys.executable}' '{FAKE}' \"$@\"\n", encoding="utf-8")
    wrapper.chmod(wrapper.stat().st_mode | stat.S_IEXEC)
    argv_log = tmp_path / "argv.json"
    monkeypatch.setenv("FAKE_CLAUDE_ARGV_LOG", str(argv_log))
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "fix")

    jm = api.JobManager(root)
    jm.claude_bin = str(wrapper)
    return {"root": root, "proj": proj, "jm": jm, "argv": argv_log, "wrapper": str(wrapper)}


def _wait(jm: api.JobManager, job_id: str, timeout: float = 20.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        job = jm.get_job(job_id)
        if job["status"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError(f"任务超时：{jm.get_job(job_id)}")


def _items(ws: dict) -> dict[str, dict]:
    return {it["id"]: it for it in fb.load(ws["proj"])}


def _rev(ws: dict, rev_id: str = "REV-001") -> dict:
    return json.loads((ws["proj"] / "review" / "revisions" / f"{rev_id}.json").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- 纯函数
def test_command_whitelist_and_no_dangerous_flags():
    cmd = wa.build_command("/bin/claude", "提示", PID, session_id="sid", model="sonnet", budget_usd=3)
    joined = " ".join(cmd)
    assert "dangerously" not in joined and "bypassPermissions" not in joined
    assert cmd[cmd.index("--permission-mode") + 1] == "dontAsk"
    assert "--strict-mcp-config" in cmd and cmd[cmd.index("--setting-sources") + 1] == "project"
    assert cmd[cmd.index("--max-budget-usd") + 1] == "3.00"
    assert cmd[cmd.index("--session-id") + 1] == "sid" and "--resume" not in cmd
    tools = cmd[cmd.index("--allowedTools") + 1:]
    assert f"Edit(./projects/{PID}/**)" in tools and f"Write(./projects/{PID}/**)" in tools
    assert all(not t.startswith("Bash(ffmpeg") for t in tools)
    assert not any("promote-style" in t or " init" in t for t in tools)
    assert f"Bash(.venv/bin/python tools/studio.py render --project projects/{PID}:*)" in tools
    assert f"Bash(.venv/bin/python tools/studio.py revise --project projects/{PID}:*)" in tools  # 二次渲染迭代
    assert not any("project_state.py" in t for t in tools)
    resumed = wa.build_command("/bin/claude", "p", PID, session_id="sid", resume=True)
    assert resumed[resumed.index("--resume") + 1] == "sid" and "--session-id" not in resumed


def test_user_default_model(tmp_path: Path):
    assert wa.user_default_model(tmp_path) is None
    (tmp_path / ".claude").mkdir()
    (tmp_path / ".claude" / "settings.json").write_text(json.dumps({"model": "opus", "hooks": {"x": 1}}), encoding="utf-8")
    assert wa.user_default_model(tmp_path) == "opus"
    (tmp_path / ".claude" / "settings.json").write_text(json.dumps({"model": "a b; rm"}), encoding="utf-8")
    assert wa.user_default_model(tmp_path) is None


def test_default_model_is_passed_when_unspecified(ws, monkeypatch, tmp_path):
    home = tmp_path / "home"
    (home / ".claude").mkdir(parents=True)
    (home / ".claude" / "settings.json").write_text(json.dumps({"model": "sonnet"}), encoding="utf-8")
    monkeypatch.setattr(wa.Path, "home", classmethod(lambda cls: home))
    _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    argv = json.loads(ws["argv"].read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == "sonnet"


def test_prompt_explains_tool_rules_and_iteration():
    p = wa.build_prompt(PID, [{"id": "FB-001", "timeSec": 1, "comment": "x"}], "REV-001", from_version="v001", auto_render=True)
    assert "只用 Read / Glob / Grep" in p and "不代表 Bash 不可用" in p
    assert f"tools/studio.py revise --project projects/{PID}" in p and "不要带着自己已发现的缺陷交付" in p


def test_prompt_lists_items_bounds_and_report_path():
    items = [{"id": "FB-001", "timeSec": 1.5, "frame": 45, "comment": "太暗", "severity": "must", "category": "质感",
              "history": [{"to": "reopened", "note": "还是暗"}]}]
    p = wa.build_prompt(PID, items, "REV-002", from_version="v003", auto_render=True)
    assert "[FB-001][必改][质感] @1.50s (F45)" in p and "用户退回说明（最新）：还是暗" in p
    assert f"projects/{PID}/review/revisions/REV-002.agent.json" in p
    assert "--compare v003" in p and "--times 1.50" in p and "studio.py render" in p
    p2 = wa.build_prompt(PID, items, "REV-002", from_version=None, auto_render=False)
    assert "不要**运行 render" in p2 and "--compare" not in p2


def test_stream_translator_readable_and_collects_result(tmp_path: Path):
    tr = wa.StreamTranslator(tmp_path, tmp_path / "raw.jsonl")
    assert "模型 m1" in tr(json.dumps({"type": "system", "subtype": "init", "session_id": "s", "model": "m1"}))
    line = tr(json.dumps({"type": "assistant", "message": {"content": [
        {"type": "tool_use", "name": "Edit", "input": {"file_path": str(tmp_path.resolve() / "projects/a.html")}}]}}))
    assert line.strip() == "· 编辑 projects/a.html"
    assert "拒绝" in tr(json.dumps({"type": "system", "subtype": "permission_denied"}))
    assert tr("not json\n") == "not json\n"
    out = tr(json.dumps({"type": "result", "subtype": "success", "is_error": False, "total_cost_usd": 1.234,
                         "duration_ms": 61000, "num_turns": 9, "session_id": "s2", "result": "好了"}))
    assert "$1.23" in out and "61s" in out
    assert (tr.cost_usd, tr.session_id, tr.denials, tr.final_text) == (1.234, "s2", 1, "好了")
    assert len((tmp_path / "raw.jsonl").read_text(encoding="utf-8").splitlines()) == 5


def test_feedback_state_machine_rules():
    it = fb.normalize({"id": "FB-1", "status": "resolved"})
    assert it["status"] == "verified"
    it = fb.normalize({"id": "FB-2", "status": "open"})
    with pytest.raises(fb.FeedbackError):
        fb.transition(it, "fixed", by="user")
    fb.transition(it, "in_progress", by="agent", revision_id="REV-001")
    with pytest.raises(fb.FeedbackError) as ei:
        fb.transition(it, "verified", by="user")
    assert ei.value.code == "FEEDBACK_LOCKED"
    fb.transition(it, "fixed", by="agent", version="v002", revision_id="REV-001")
    with pytest.raises(fb.FeedbackError):
        fb.transition(it, "verified", by="agent")
    with pytest.raises(fb.FeedbackError) as ei:
        fb.transition(it, "reopened", by="user")
    assert ei.value.code == "NOTE_REQUIRED"
    fb.transition(it, "reopened", by="user", note="还不够")
    fb.transition(it, "in_progress", by="agent", revision_id="REV-002")
    assert fb.status_before_in_progress(it) == "reopened"
    assert [h["to"] for h in it["history"]] == ["in_progress", "fixed", "reopened", "in_progress"]


# ---------------------------------------------------------------- 完整闭环
def test_full_loop_fixes_and_records_everything(ws):
    job = ws["jm"].start_revision(PID, {"budgetUsd": 2})
    assert job["status"] == "running" and job["revisionId"] == "REV-001"
    assert all(it["status"] == "in_progress" for it in _items(ws).values())
    job = _wait(ws["jm"], job["id"])
    assert job["status"] == "done", job["logs"]
    assert job["toVersion"] == "v002" and job["costUsd"] == 0.42

    items = _items(ws)
    assert all(it["status"] == "fixed" and it["fixedIn"] == "v002" for it in items.values())
    assert items["FB-001"]["history"][-1]["by"] == "agent"

    rev = _rev(ws)
    assert rev["status"] == "done" and rev["fromVersion"] == "v001" and rev["toVersion"] == "v002"
    assert rev["reportSource"] == "agent" and rev["outsideChanges"] == []
    assert f"projects/{PID}/composition/index.html" in rev["changedFiles"]
    assert [r["outcome"] for r in rev["results"]] == ["fixed", "fixed"]
    assert rev["sessionId"] and rev["costUsd"] == 0.42

    cfg = json.loads((ws["proj"] / "project.json").read_text(encoding="utf-8"))
    assert cfg["status"] == "revising" and "REV-001" in cfg["statusHistory"][-1]["note"]
    ledger = json.loads((ws["proj"] / "runs" / "effort-ledger.json").read_text(encoding="utf-8"))
    assert ledger["agentRevisions"][0]["revisionId"] == "REV-001"

    assert "· 读取 projects/" in job["logs"] and "· 编辑 projects/" in job["logs"]
    assert "修订 REV-001 结束：done" in job["logs"]
    argv = json.loads(ws["argv"].read_text(encoding="utf-8"))
    assert argv[argv.index("--max-budget-usd") + 1] == "2.00"

    assert api.inbox_api(ws["root"])["total"] == 2


def test_output_check_summary(tmp_path: Path):
    proj = tmp_path / "p"
    (proj / "exports").mkdir(parents=True)
    (proj / "checks").mkdir()
    (proj / "exports" / "v002.mp4").write_bytes(b"new")
    assert wa.output_check_summary(proj, "v002") is None  # 没有终检报告：不臆断
    sha = hashlib.sha256(b"new").hexdigest()
    (proj / "checks" / "output.json").write_text(json.dumps({"status": "needs-review", "metrics": {"sha256": sha}, "checks": [
        {"name": "spec", "state": "pass", "value": None},
        {"name": "blank-run", "state": "needs-review", "value": [{"startFrame": 110, "endFrame": 135, "sec": 0.867}]},
        {"name": "loudness", "state": "fail", "value": {"I": -30.0}},
    ]}), encoding="utf-8")
    oc = wa.output_check_summary(proj, "v002")
    assert oc["status"] == "needs-review" and oc["matched"] is True
    assert [i["name"] for i in oc["issues"]] == ["blank-run", "loudness"]
    assert "F110–135" in oc["issues"][0]["text"]
    (proj / "exports" / "v002.mp4").write_bytes(b"other")
    oc = wa.output_check_summary(proj, "v002")
    assert oc["matched"] is False and oc["issues"] == []


def test_output_check_issues_surface_as_warnings(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_OUTPUT_CHECK", "needs-review")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    rev = _rev(ws)
    assert job["status"] == "done-with-warnings" and rev["status"] == "done-with-warnings"
    assert rev["outputCheck"]["status"] == "needs-review"
    assert any("成片终检" in w and "blank-run" in w for w in rev["warnings"])
    assert all(it["status"] == "fixed" for it in _items(ws).values())  # 终检提醒不改变 Agent 的逐条结论，交由人判断


def test_output_check_pass_and_stale(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_OUTPUT_CHECK", "pass")
    _wait(ws["jm"], ws["jm"].start_revision(PID, {"feedbackIds": ["FB-001"]})["id"])
    rev = _rev(ws)
    assert rev["status"] == "done" and rev["outputCheck"]["status"] == "pass" and not rev["warnings"]
    monkeypatch.setenv("FAKE_CLAUDE_OUTPUT_CHECK", "stale")
    _wait(ws["jm"], ws["jm"].start_revision(PID, {"feedbackIds": ["FB-002"]})["id"])
    rev = _rev(ws, "REV-002")
    assert rev["status"] == "done-with-warnings"
    assert any("不对应" in w for w in rev["warnings"])


def test_feedback_scene_inferred_from_storyboard(ws):
    (ws["proj"] / "plan" / "storyboard.json").write_text(json.dumps({"scenes": [
        {"sceneId": "SC01", "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 120}]},
        {"sceneId": "SC02", "shots": [{"shotId": "S002", "startFrame": 120, "endFrameExclusive": 220}]},
    ]}), encoding="utf-8")
    a = api.add_feedback(ws["root"], PID, {"timeSec": 0.8, "comment": "开头平"})["item"]
    b = api.add_feedback(ws["root"], PID, {"timeSec": 4.0, "comment": "切幕"})["item"]
    c = api.add_feedback(ws["root"], PID, {"timeSec": 4.0, "comment": "手选", "sceneId": "SC01"})["item"]
    d = api.add_feedback(ws["root"], PID, {"timeSec": 99, "comment": "越界"})["item"]
    assert (a["sceneId"], a["shotId"]) == ("SC01", "S001")
    assert (b["sceneId"], b["shotId"]) == ("SC02", "S002")
    assert c["sceneId"] == "SC01" and c["shotId"] is None
    assert d["sceneId"] is None


def test_noop_run_is_flagged(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "noop")
    # 让 awaiting_review 门禁可通过：未改工程时应恢复到发起前状态，而不是停在 revising
    (ws["proj"] / "checks").mkdir(exist_ok=True)
    (ws["proj"] / "checks" / "output.json").write_text(json.dumps({"status": "needs-review"}), encoding="utf-8")
    (ws["proj"] / "previews").mkdir(exist_ok=True)
    (ws["proj"] / "previews" / "contact-sheet.png").write_bytes(b"png")
    _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    rev = _rev(ws)
    assert rev["status"] == "done-with-warnings" and rev["toVersion"] is None
    assert any("没有改动任何工程文件" in w for w in rev["warnings"])
    assert all(it["status"] == "open" for it in _items(ws).values())
    pj = json.loads((ws["proj"] / "project.json").read_text(encoding="utf-8"))
    assert pj["status"] == "awaiting_review"
    assert [h["status"] for h in pj["statusHistory"]][-2:] == ["revising", "awaiting_review"]


def test_noop_keeps_revising_when_gate_fails(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "noop")
    _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    pj = json.loads((ws["proj"] / "project.json").read_text(encoding="utf-8"))
    assert pj["status"] == "revising"  # 缺终检产物，不强行恢复


def test_partial_results_revert_unfixed(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "partial")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "done"
    items = _items(ws)
    assert items["FB-001"]["status"] == "fixed"
    assert items["FB-002"]["status"] == "open"
    assert "需要换素材" in items["FB-002"]["history"][-1]["note"]


def test_missing_report_falls_back(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "no_report")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "done-with-warnings"
    rev = _rev(ws)
    assert rev["reportSource"] == "workbench-fallback" and rev["toVersion"] == "v002"
    assert all(it["status"] == "open" for it in _items(ws).values())


def test_outside_change_marks_needs_attention_without_rollback(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "outside")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "needs-attention"
    assert _rev(ws)["outsideChanges"] == ["stray.txt"]
    assert (ws["root"] / "stray.txt").is_file()  # 不自动回滚
    assert "项目目录之外出现了改动" in job["logs"]


def test_pre_existing_dirty_files_are_not_blamed(ws):
    (ws["root"] / "concurrent.txt").write_text("另一个会话的改动", encoding="utf-8")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "done" and _rev(ws)["outsideChanges"] == []


def test_error_marks_failed_and_reverts(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "error")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "failed"
    assert all(it["status"] == "open" for it in _items(ws).values())
    assert "error_max_budget_usd" in _items(ws)["FB-001"]["history"][-1]["note"]
    assert _rev(ws)["costUsd"] == 5.01


def test_denied_operations_are_reported(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "denied")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "done-with-warnings"
    assert _rev(ws)["permissionDenials"] == 1 and "被权限规则拒绝" in job["logs"]


def test_concurrency_lock_and_cancel(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "sleep")
    job = ws["jm"].start_revision(PID, {"feedbackIds": ["FB-001"]})
    with pytest.raises(api.WorkbenchError) as ei:
        ws["jm"].start_revision(PID, {"feedbackIds": ["FB-002"]})
    assert ei.value.status == 409 and ei.value.code == "REVISION_RUNNING"
    with pytest.raises(api.WorkbenchError) as ei:
        api.update_feedback(ws["root"], PID, "FB-001", {"status": "verified"})
    assert ei.value.status == 409
    with pytest.raises(api.WorkbenchError):
        api.delete_feedback(ws["root"], PID, "FB-001")

    time.sleep(0.5)
    ws["jm"].cancel_job(job["id"])
    job = _wait(ws["jm"], job["id"])
    assert job["status"] == "cancelled"
    items = _items(ws)
    assert items["FB-001"]["status"] == "open" and items["FB-001"]["history"][-1]["note"] == "任务被取消"
    assert items["FB-002"]["status"] == "open" and len(items["FB-002"]["history"]) == 1


def test_validation_errors(ws):
    jm = ws["jm"]
    for payload, code in (({"budgetUsd": 0}, "INVALID_BUDGET"), ({"budgetUsd": 999}, "INVALID_BUDGET"),
                          ({"model": "a b"}, "INVALID_MODEL"), ({"feedbackIds": ["FB-404"]}, "FEEDBACK_NOT_FOUND"),
                          ({"resumeRevisionId": "REV-009"}, "REVISION_NOT_FOUND")):
        with pytest.raises(api.WorkbenchError) as ei:
            jm.start_revision(PID, payload)
        assert ei.value.code == code
    assert all(it["status"] == "open" for it in _items(ws).values())

    cfg = json.loads((ws["proj"] / "project.json").read_text(encoding="utf-8"))
    cfg["status"] = "approved"
    (ws["proj"] / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    with pytest.raises(api.WorkbenchError) as ei:
        jm.start_revision(PID, {})
    assert ei.value.code == "PROJECT_APPROVED" and ei.value.status == 409


def test_no_pending_feedback(ws):
    for fid in ("FB-001", "FB-002"):
        api.update_feedback(ws["root"], PID, fid, {"status": "ignored"})
    with pytest.raises(api.WorkbenchError) as ei:
        ws["jm"].start_revision(PID, {})
    assert ei.value.code == "NO_PENDING_FEEDBACK"


def test_reopen_then_resume_same_session(ws):
    jm = ws["jm"]
    _wait(jm, jm.start_revision(PID, {})["id"])
    sid = _rev(ws)["sessionId"]
    api.update_feedback(ws["root"], PID, "FB-001", {"status": "verified"})
    api.update_feedback(ws["root"], PID, "FB-002", {"status": "reopened", "note": "还是偏暗，再提亮一档"})
    job = _wait(jm, jm.start_revision(PID, {"resumeRevisionId": "REV-001", "note": "再提亮一档"})["id"])
    assert job["revisionId"] == "REV-002" and job["status"] == "done"
    argv = json.loads(ws["argv"].read_text(encoding="utf-8"))
    assert argv[argv.index("--resume") + 1] == sid
    prompt = argv[argv.index("-p") + 1]
    assert "补充说明：再提亮一档" in prompt and "还是偏暗" in prompt and "[FB-001]" not in prompt
    items = _items(ws)
    assert items["FB-001"]["status"] == "verified"
    assert items["FB-002"]["status"] == "fixed" and items["FB-002"]["fixedIn"] == "v003"
    assert _rev(ws, "REV-002")["resumedFrom"] == "REV-001"


def test_restart_recovers_interrupted_revision(ws, monkeypatch):
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "sleep")
    job = ws["jm"].start_revision(PID, {})
    time.sleep(0.3)
    # 模拟工作台进程崩溃：任务记录仍是 running，随后由新进程加载
    meta = ws["root"] / ".workbench" / "jobs" / f"{job['id']}.json"
    assert json.loads(meta.read_text(encoding="utf-8"))["status"] == "running"
    ws["jm"].store.close()  # S10-T3：释放存活凭证 = 模拟原进程真正退出（同进程另一实例不再被误判为崩溃）
    jm2 = api.JobManager(ws["root"])
    j2 = jm2.get_job(job["id"])
    assert j2["status"] == "interrupted" and j2["recovered"] is True
    assert all(it["status"] == "open" for it in _items(ws).values())
    assert _rev(ws)["status"] == "interrupted"
    ws["jm"].cancel_job(job["id"])
    _wait(ws["jm"], job["id"])


def test_http_revisions_and_inbox(ws):
    server = workbench.WorkbenchServer(("127.0.0.1", 0), ws["root"], Path(workbench.__file__).resolve().parent.parent / "workbench")
    server.job_manager.claude_bin = ws["wrapper"]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        req = urllib.request.Request(f"{base}/api/projects/{PID}/revisions", method="POST",
                                     data=json.dumps({"feedbackIds": ["FB-002"]}).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert resp.status == 202
            job = json.loads(resp.read())["job"]
        _wait(server.job_manager, job["id"])
        with urllib.request.urlopen(f"{base}/api/projects/{PID}/revisions", timeout=10) as resp:
            revs = json.loads(resp.read())["revisions"]
        assert [r["id"] for r in revs] == ["REV-001"]
        with urllib.request.urlopen(f"{base}/api/projects/{PID}/revisions/REV-001", timeout=10) as resp:
            assert json.loads(resp.read())["revision"]["toVersion"] == "v002"
        with urllib.request.urlopen(f"{base}/api/inbox", timeout=10) as resp:
            inbox = json.loads(resp.read())
        assert inbox["total"] == 1 and inbox["projects"][0]["items"][0]["id"] == "FB-002"
        req = urllib.request.Request(
            f"{base}/api/jobs/{job['id']}/cancel",
            method="POST",
            data=b"{}",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert json.loads(resp.read())["job"]["status"] == "done"
    finally:
        server.shutdown()
        server.server_close()


def test_concurrent_revisions_and_feedback_lock(ws):
    """多线程并发发起修订严格只放行 1 个（其余 409），且启动异常时回滚 project.json。"""
    server = workbench.WorkbenchServer(("127.0.0.1", 0), ws["root"], Path(workbench.__file__).resolve().parent.parent / "workbench")
    server.job_manager.claude_bin = ws["wrapper"]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        statuses: list[int] = []
        job_ids: list[str] = []
        lock = threading.Lock()
        barrier = threading.Barrier(8)

        def _worker():
            barrier.wait()
            req = urllib.request.Request(
                f"{base}/api/projects/{PID}/revisions",
                method="POST",
                data=json.dumps({}).encode(),
                headers={"Content-Type": "application/json"},
            )
            try:
                with urllib.request.urlopen(req, timeout=10) as resp:
                    data = json.loads(resp.read())
                    with lock:
                        statuses.append(resp.status)
                        job_ids.append(data["job"]["id"])
            except urllib.error.HTTPError as exc:
                with lock:
                    statuses.append(exc.code)

        threads = [threading.Thread(target=_worker) for _ in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        assert statuses.count(202) == 1
        assert statuses.count(409) == 7
        _wait(server.job_manager, job_ids[0])
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()


def test_launch_failure_rolls_back_project_status(ws, monkeypatch):
    def _boom(*args, **kwargs):
        raise RuntimeError("模拟启动子进程失败")

    monkeypatch.setattr(ws["jm"].store, "spawn", _boom)
    with pytest.raises(RuntimeError):
        ws["jm"].start_revision(PID, {})
    cfg = json.loads((ws["proj"] / "project.json").read_text(encoding="utf-8"))
    assert cfg["status"] == "awaiting_review"
    assert all(it["status"] == "open" for it in _items(ws).values())


def test_revise_after_render_is_whitelisted_and_completes(ws, monkeypatch):
    """验证 ADR-007 §6 遗留路径：允许调用白名单 studio.py revise 并在渲染后完成闭环。"""
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "revise_twice")
    job = _wait(ws["jm"], ws["jm"].start_revision(PID, {})["id"])
    assert job["status"] == "done"
    rev = _rev(ws)
    assert rev["toVersion"] == "v002"
    assert rev["permissionDenials"] == 0
    assert "studio.py revise" in job["logs"]


# ---------------------------------------------------------------- S6-W2 FirstCutAgentRun
def _create_first_cut_project(ws: dict, pid: str = "PROJECT-FC-T", status: str = "created") -> Path:
    proj = ws["root"] / "projects" / pid
    (proj / "inputs").mkdir(parents=True, exist_ok=True)
    (proj / "plan").mkdir(parents=True, exist_ok=True)
    (proj / "runs").mkdir(parents=True, exist_ok=True)
    (proj / "inputs" / "script.txt").write_text("第一句开场。\n第二句正文。", encoding="utf-8")
    (proj / "project.json").write_text(json.dumps({
        "projectId": pid,
        "title": "首版 Agent 导演测试",
        "status": status,
        "engine": "hyperframes",
        "timingDriver": "speech",
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "required"},
        "exports": [],
        "statusHistory": [{"status": status, "at": "2026-12-06T00:00:00"}],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    _git(ws["root"], "add", "-A")
    _git(ws["root"], "commit", "-qm", f"add {pid}")
    return proj


def test_first_cut_prompt_and_allowed_tools():
    tools = wa.allowed_tools(PID)
    assert f"Bash(.venv/bin/python tools/studio.py draft-storyboard --project projects/{PID}:*)" in tools
    assert f"Bash(.venv/bin/python tools/studio.py first-cut --project projects/{PID}:*)" in tools
    assert f"Write(./projects/{PID}/**)" in tools

    cfg = {"title": "合规分析", "engine": "hyperframes", "timingDriver": "speech", "delivery": {"width": 1080, "height": 1920, "fps": 30}}
    p_render = wa.build_first_cut_prompt(PID, cfg, "正文脚本文案", note="保留留白", auto_render=True)
    assert "AGENTS.md" in p_render
    assert f"projects/{PID}/**" in p_render
    assert "正文脚本文案" in p_render
    assert "保留留白" in p_render
    assert "studio.py render" in p_render

    p_norender = wa.build_first_cut_prompt(PID, cfg, "正文", auto_render=False)
    assert "不要**运行 render" in p_norender


def test_first_cut_agent_full_loop_and_ledger(ws):
    pid = "PROJECT-FC-OK"
    proj = _create_first_cut_project(ws, pid)

    job = ws["jm"].start_first_cut_agent(pid, {"budgetUsd": 3.5, "note": "首版突出数据"})
    assert job["action"] == "agent_first_cut"
    assert job["status"] == "running"
    job = _wait(ws["jm"], job["id"])
    assert job["status"] == "done", job["logs"]
    assert job["toVersion"] == "v001"
    assert job["costUsd"] == 0.68
    assert isinstance(job["wallSec"], float) and job["wallSec"] >= 0

    sb = json.loads((proj / "plan" / "storyboard.json").read_text(encoding="utf-8"))
    assert len(sb["scenes"]) >= 2
    assert (proj / "exports" / "v001.mp4").is_file()

    ledger = json.loads((proj / "runs" / "effort-ledger.json").read_text(encoding="utf-8"))
    entry = ledger["agentRevisions"][-1]
    assert entry["action"] == "agent_first_cut"
    assert entry["costUsd"] == 0.68
    assert entry["toVersion"] == "v001"
    assert entry["outsideChanges"] == []
    assert isinstance(entry["wallSec"], float)


def test_first_cut_agent_outside_change_needs_attention(ws, monkeypatch):
    pid = "PROJECT-FC-OUT"
    proj = _create_first_cut_project(ws, pid)
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "outside")

    job = _wait(ws["jm"], ws["jm"].start_first_cut_agent(pid, {})["id"])
    assert job["status"] == "needs-attention"
    assert job["outsideChanges"] == ["stray.txt"]
    assert (ws["root"] / "stray.txt").is_file()  # 不自动回滚

    ledger = json.loads((proj / "runs" / "effort-ledger.json").read_text(encoding="utf-8"))
    assert ledger["agentRevisions"][-1]["outsideChanges"] == ["stray.txt"]


def test_first_cut_agent_approved_and_concurrency_409(ws, monkeypatch):
    pid_app = "PROJECT-FC-APP"
    _create_first_cut_project(ws, pid_app, status="approved")
    with pytest.raises(api.WorkbenchError) as ei:
        ws["jm"].start_first_cut_agent(pid_app, {})
    assert ei.value.status == 409 and ei.value.code == "PROJECT_APPROVED"

    pid = "PROJECT-FC-LOCK"
    _create_first_cut_project(ws, pid, status="created")
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "sleep")
    job = ws["jm"].start_first_cut_agent(pid, {})
    try:
        with pytest.raises(api.WorkbenchError) as ei2:
            ws["jm"].start_first_cut_agent(pid, {})
        assert ei2.value.status == 409 and ei2.value.code == "PROJECT_JOB_RUNNING"

        with pytest.raises(api.WorkbenchError) as ei3:
            ws["jm"].start_job("first_cut", pid, {})
        assert ei3.value.status == 409 and ei3.value.code == "PROJECT_JOB_RUNNING"

        with pytest.raises(api.WorkbenchError) as ei4:
            ws["jm"].start_job("plan", pid, {})
        assert ei4.value.status == 409 and ei4.value.code == "PROJECT_JOB_RUNNING"
    finally:
        time.sleep(0.3)
        ws["jm"].cancel_job(job["id"])
        _wait(ws["jm"], job["id"])


def test_first_cut_agent_restart_recovers_interrupted(ws, monkeypatch):
    pid = "PROJECT-FC-REC"
    proj = _create_first_cut_project(ws, pid, status="created")
    monkeypatch.setenv("FAKE_CLAUDE_SCENARIO", "sleep")
    job = ws["jm"].start_first_cut_agent(pid, {})
    time.sleep(0.3)
    cfg_mid = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    assert cfg_mid["status"] == "revising"

    ws["jm"].store.close()  # S10-T3：释放存活凭证 = 模拟原进程真正退出（同进程另一实例不再被误判为崩溃）
    jm2 = api.JobManager(ws["root"])
    j2 = jm2.get_job(job["id"])
    assert j2["status"] == "interrupted" and j2["recovered"] is True
    cfg_rec = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    assert cfg_rec["status"] == "created"

    ws["jm"].cancel_job(job["id"])
    _wait(ws["jm"], job["id"])


def test_engine_brief_skill_and_preview_whitelist():
    """S7-G：remotion 项目的提示带引擎说明与 skill 指引；hyperframes 提示不变；Agent 可 preview、可调用项目 skill。"""
    tools = wa.allowed_tools(PID)
    assert f"Bash(.venv/bin/python tools/studio.py preview --project projects/{PID}:*)" in tools
    assert "Skill(remotion-avs)" in tools
    rm_cfg = {"title": "t", "engine": "remotion"}
    p = wa.build_first_cut_prompt(PID, rm_cfg, "脚本")
    assert "## 渲染引擎说明" in p and "remotion-avs" in p and "studio.py assemble" in p
    hf = wa.build_first_cut_prompt(PID, {"title": "t", "engine": "hyperframes"}, "脚本")
    assert "## 渲染引擎说明" not in hf and "studio.py assemble" in hf
    hd = wa.build_first_cut_prompt(PID, {"title": "t", "engine": "html-director"}, "脚本")
    assert "studio.py assemble" not in hd
    items = [{"id": "FB-001", "timeSec": 1, "comment": "x"}]
    assert "remotion-avs" in wa.build_prompt(PID, items, "REV-001", from_version="v001", auto_render=True, cfg=rm_cfg)
    assert "## 渲染引擎说明" not in wa.build_prompt(PID, items, "REV-001", from_version="v001", auto_render=True)


def test_project_skill_vendor_integrity():
    import hashlib
    import re as _re
    root = Path(__file__).resolve().parent.parent
    skill = root / ".claude" / "skills" / "remotion-avs"
    head = (skill / "SKILL.md").read_text(encoding="utf-8").split("---")[1]
    assert "name: remotion-avs" in head
    rows = _re.findall(r"^\| (\S+) \| ([0-9a-f]{64}) \|$", (skill / "SOURCE.md").read_text(encoding="utf-8"), _re.M)
    assert len(rows) == 8
    for rel, digest in rows:
        assert hashlib.sha256((skill / "vendor" / rel).read_bytes()).hexdigest() == digest, rel
    listed = {r for r, _ in rows}
    actual = {p.relative_to(skill / "vendor").as_posix() for p in (skill / "vendor").rglob("*") if p.is_file()}
    assert actual == listed


def test_s10_agent_mounts_scoped_mcp():
    """S10-T5：内置 Agent 经 --mcp-config 挂载限定本项目的 MCP 服务，只放行补能力/看结果的工具。"""
    cmd = wa.build_command("/bin/claude", "p", PID, session_id="sid")
    assert "--strict-mcp-config" in cmd
    cfg = json.loads(cmd[cmd.index("--mcp-config") + 1])
    args = cfg["mcpServers"]["avs"]["args"]
    assert args[args.index("--scope-project") + 1] == PID and args[args.index("--levels") + 1] == "read,project"
    assert cmd.index("--mcp-config") < cmd.index("--allowedTools")
    tools = cmd[cmd.index("--allowedTools") + 1:]
    assert "mcp__avs__toolbox_run" in tools and "mcp__avs__project_qc_explain" in tools
    for banned in ("mcp__avs__feedback_mark", "mcp__avs__project_deliver", "mcp__avs__project_approve",
                   "mcp__avs__project_create", "mcp__avs__project_set_cover"):
        assert banned not in tools
    p = wa.build_first_cut_prompt(PID, {"title": "t", "engine": "hyperframes"}, "脚本")
    assert "mcp__avs__" in p and "toolbox_run" in p
