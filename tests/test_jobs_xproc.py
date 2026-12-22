#!/usr/bin/env python3
"""S10-T3：任务库跨进程共享（工作台 + MCP 服务同时打开 .workbench/jobs/）。"""
from __future__ import annotations

import multiprocessing as mp
import sys
import time
from pathlib import Path

import pytest

from tools import workbench_api as api
from tools import workbench_feedback as fb
from tools.workbench_jobs import JobStore


def _job(job_id: str, **extra) -> dict:
    base = {"id": job_id, "action": "test", "projectId": "P1", "status": "running",
            "startedAt": "2026-12-08T10:00:00", "finishedAt": None, "exitCode": None}
    base.update(extra)
    return base


def _wait(fn, timeout: float = 10.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        v = fn()
        if v:
            return v
        time.sleep(0.05)
    raise AssertionError("等待超时")


def _sleeper(store: JobStore, jid: str, sec: float = 30) -> None:
    store.add(_job(jid))
    store.spawn(jid, [sys.executable, "-c", f"import time; time.sleep({sec})"], cwd=Path("."))
    _wait(lambda: (store.get(jid) or {}).get("pid"))


def test_live_owner_job_not_marked_interrupted_and_visible(tmp_path: Path):
    jobs = tmp_path / "jobs"
    a = JobStore(jobs)
    _sleeper(a, "JA")
    b = JobStore(jobs)  # 模拟 MCP 服务在工作台运行期间启动
    assert b.get("JA")["status"] == "running"
    assert any(j["id"] == "JA" for j in b.list())
    assert b.find_running(lambda j: j.get("projectId") == "P1")["id"] == "JA"
    a.cancel("JA", grace_sec=0.5)
    assert _wait(lambda: b.get("JA")["status"] in ("cancelled",))
    a.close()
    b.close()


def test_dead_owner_job_marked_interrupted(tmp_path: Path):
    jobs = tmp_path / "jobs"
    a = JobStore(jobs)
    _sleeper(a, "JD")
    child = a.get("JD")["pid"]
    a.close()  # 属主「退出」：释放存活凭证
    b = JobStore(jobs)
    j = b.get("JD")
    assert j["status"] == "interrupted"
    import os, signal
    os.killpg(child, signal.SIGKILL)
    b.close()


def test_foreign_cancel_marks_cancelled_by_owner(tmp_path: Path):
    jobs = tmp_path / "jobs"
    a = JobStore(jobs)
    _sleeper(a, "JC")
    b = JobStore(jobs)
    out = b.cancel("JC", grace_sec=0.5)
    assert out["cancelRequested"] is True
    j = _wait(lambda: (a.get("JC") if a.get("JC")["status"] != "running" else None))
    assert j["status"] == "cancelled"
    a.close()
    b.close()


def test_project_lock_reentrant_same_thread(tmp_path: Path):
    proj = tmp_path / "projects" / "P1"
    proj.mkdir(parents=True)
    with fb.project_lock(proj):
        with fb.project_lock(proj):
            pass
    assert (tmp_path / ".workbench" / "locks" / "project-P1.lock").is_file()


def _hold_lock(proj: str, hold: float, ready) -> None:
    from tools import workbench_feedback as fb2
    with fb2.project_lock(Path(proj)):
        ready.set()
        time.sleep(hold)


def test_project_lock_excludes_across_processes(tmp_path: Path):
    proj = tmp_path / "projects" / "P1"
    proj.mkdir(parents=True)
    ctx = mp.get_context("spawn")
    ready = ctx.Event()
    p = ctx.Process(target=_hold_lock, args=(str(proj), 1.0, ready))
    p.start()
    assert ready.wait(20)
    t0 = time.monotonic()
    with fb.project_lock(proj):
        waited = time.monotonic() - t0
    p.join(10)
    assert waited > 0.5, f"跨进程锁未生效，只等了 {waited:.2f}s"


def test_job_manager_mutex_across_instances(tmp_path: Path):
    root = tmp_path / "ws"
    (root / "projects" / "P1").mkdir(parents=True)
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "studio.py").write_text("import time; time.sleep(5)", encoding="utf-8")
    jm1 = api.JobManager(root)  # 工作台
    jm2 = api.JobManager(root)  # MCP 服务
    j1 = jm1.start_job("plan", project_id="P1")
    with pytest.raises(api.WorkbenchError) as ei:
        jm2.start_job("render", project_id="P1")
    assert ei.value.status == 409 and ei.value.code == "PROJECT_JOB_RUNNING"
    # 工作台任务控制台能看到另一实例的任务，并能取消它
    j2 = jm2.start_job("doctor")
    assert any(j["id"] == j2["id"] for j in jm1.list_jobs())
    jm2.cancel_job(j1["id"])
    _wait(lambda: jm1.get_job(j1["id"])["status"] != "running")
    assert jm1.get_job(j1["id"])["status"] == "cancelled"
    jm1.shutdown()
    jm2.shutdown()


def test_shutdown_log_names_who_stopped_the_job(tmp_path: Path):
    """MCP 服务退出时终止的任务，日志要写明是 MCP 服务退出，而不是「工作台关闭」。"""
    root = tmp_path / "ws"
    (root / "projects" / "P1").mkdir(parents=True)
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "studio.py").write_text("import time; time.sleep(5)", encoding="utf-8")
    jm = api.JobManager(root)
    j = jm.start_job("plan", project_id="P1")
    time.sleep(0.5)   # 等子进程真正跑起来（与真实场景一致：退出时任务早已在运行）
    jm.shutdown(reason="MCP 服务退出（发起任务的 Agent 会话已结束）")
    _wait(lambda: jm.get_job(j["id"])["status"] != "running")
    logs = jm.get_job(j["id"])["logs"]
    assert "MCP 服务退出" in logs and "工作台关闭" not in logs


def test_shutdown_right_after_start_still_terminates_job(tmp_path: Path):
    """子进程尚未登记时就关停，也不能放任它跑完（否则留下无人收尾的进程）。"""
    root = tmp_path / "ws"
    (root / "projects" / "P1").mkdir(parents=True)
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "studio.py").write_text("import time; time.sleep(5)", encoding="utf-8")
    jm = api.JobManager(root)
    j = jm.start_job("plan", project_id="P1")
    t0 = time.monotonic()
    jm.shutdown(reason="MCP 服务退出")
    _wait(lambda: jm.get_job(j["id"])["status"] != "running")
    g = jm.get_job(j["id"])
    assert time.monotonic() - t0 < 4, "任务没有被终止，跑完了全程"
    assert g["status"] != "done" and "MCP 服务退出" in g["logs"]


@pytest.mark.parametrize("own", [True, False])
def test_cancel_before_child_is_registered(tmp_path: Path, monkeypatch, own):
    """取消早于子进程登记时不能丢：本实例和其他实例发起的取消都算数。"""
    from tools import workbench_jobs
    root = tmp_path / "ws"
    (root / "projects" / "P1").mkdir(parents=True)
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "studio.py").write_text("import time; time.sleep(3)", encoding="utf-8")
    real = workbench_jobs.subprocess.Popen

    def slow(*a, **k):
        time.sleep(0.6)
        return real(*a, **k)

    jm1, jm2 = api.JobManager(root), api.JobManager(root)
    monkeypatch.setattr(workbench_jobs.subprocess, "Popen", slow)
    job = jm1.start_job("plan", project_id="P1")
    time.sleep(0.2)
    t0 = time.monotonic()
    (jm1 if own else jm2).cancel_job(job["id"])
    _wait(lambda: jm1.get_job(job["id"])["status"] != "running")
    assert jm1.get_job(job["id"])["status"] == "cancelled" and time.monotonic() - t0 < 2.5
    assert not list(root.rglob("*.cancel"))
    jm1.shutdown()
    jm2.shutdown()
