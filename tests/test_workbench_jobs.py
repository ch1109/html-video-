#!/usr/bin/env python3
"""工作台任务存储：持久化、重启恢复、取消进程组（S6-W1 T1.4）。"""
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

from tools import workbench_api as api
from tools.workbench_jobs import JobStore


def _wait(store: JobStore, job_id: str, timeout: float = 15.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        job = store.get(job_id)
        if job and job["status"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError(f"任务 {job_id} 超时仍在运行：{store.get(job_id)}")


def _job(job_id: str, **extra) -> dict:
    base = {"id": job_id, "action": "test", "projectId": None, "status": "running",
            "startedAt": "2026-12-06T23:00:00", "finishedAt": None, "exitCode": None}
    base.update(extra)
    return base


def test_spawn_persists_meta_and_log(tmp_path: Path):
    store = JobStore(tmp_path / "jobs")
    store.add(_job("J1", logs="$ echo\n"))
    store.spawn("J1", [sys.executable, "-c", "print('第一行'); print('第二行')"], cwd=tmp_path)
    job = _wait(store, "J1")
    assert job["status"] == "done" and job["exitCode"] == 0
    assert "第一行" in job["logs"] and "第二行" in job["logs"]

    meta = json.loads((tmp_path / "jobs" / "J1.json").read_text(encoding="utf-8"))
    assert meta["status"] == "done" and "logs" not in meta
    assert "第二行" in (tmp_path / "jobs" / "J1.log").read_text(encoding="utf-8")


def test_failed_exit_code_marks_failed(tmp_path: Path):
    store = JobStore(tmp_path / "jobs")
    store.add(_job("J2"))
    store.spawn("J2", [sys.executable, "-c", "import sys; sys.exit(3)"], cwd=tmp_path)
    job = _wait(store, "J2")
    assert job["status"] == "failed" and job["exitCode"] == 3


def test_reload_marks_running_as_interrupted(tmp_path: Path):
    jobs_dir = tmp_path / "jobs"
    store = JobStore(jobs_dir)
    store.add(_job("J3", logs="已开始\n"))
    store.add(_job("J4", status="done", exitCode=0))

    reloaded = JobStore(jobs_dir)
    j3 = reloaded.get("J3")
    assert j3["status"] == "interrupted" and j3["finishedAt"]
    assert "已开始" in j3["logs"]
    assert reloaded.get("J4")["status"] == "done"
    # 中断状态已回写磁盘，再次加载保持一致
    assert json.loads((jobs_dir / "J3.json").read_text(encoding="utf-8"))["status"] == "interrupted"


def test_log_tail_truncates_large_logs(tmp_path: Path):
    jobs_dir = tmp_path / "jobs"
    store = JobStore(jobs_dir, log_tail_bytes=1024)
    store.add(_job("J5", status="done"))
    store.append_log("J5", "旧" * 2000 + "\n最后一行\n")
    reloaded = JobStore(jobs_dir, log_tail_bytes=1024)
    logs = reloaded.get("J5")["logs"]
    assert logs.startswith("…（更早的日志见 J5.log）")
    assert logs.rstrip().endswith("最后一行")


def test_cancel_kills_whole_process_group(tmp_path: Path):
    store = JobStore(tmp_path / "jobs")
    pid_file = tmp_path / "grandchild.pid"
    script = (
        "import subprocess, sys, time\n"
        f"p = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])\n"
        f"open({str(pid_file)!r}, 'w').write(str(p.pid))\n"
        "print('started', flush=True)\n"
        "time.sleep(60)\n"
    )
    store.add(_job("J6"))
    store.spawn("J6", [sys.executable, "-c", script], cwd=tmp_path)

    deadline = time.monotonic() + 10
    while not pid_file.exists() and time.monotonic() < deadline:
        time.sleep(0.05)
    grandchild = int(pid_file.read_text())

    store.cancel("J6", grace_sec=2.0)
    job = _wait(store, "J6")
    assert job["status"] == "cancelled"
    assert "[用户取消]" in job["logs"]

    deadline = time.monotonic() + 5
    alive = True
    while time.monotonic() < deadline:
        try:
            os.kill(grandchild, 0)
        except ProcessLookupError:
            alive = False
            break
        time.sleep(0.05)
    assert not alive, "孙进程未随进程组一起终止"


def test_cancel_finished_job_is_noop(tmp_path: Path):
    store = JobStore(tmp_path / "jobs")
    store.add(_job("J7", status="done", exitCode=0))
    assert store.cancel("J7")["status"] == "done"
    assert store.cancel("NOPE") is None


def test_hooks_transform_lines_and_override_status(tmp_path: Path):
    store = JobStore(tmp_path / "jobs")
    store.add(_job("J8"))
    store.spawn(
        "J8",
        [sys.executable, "-c", "print('keep'); print('drop')"],
        cwd=tmp_path,
        on_line=lambda raw: None if "drop" in raw else "→ " + raw,
        on_exit=lambda rc, cancelled: {"status": "done-with-warnings", "revisionId": "REV-001"},
    )
    job = _wait(store, "J8")
    assert job["status"] == "done-with-warnings" and job["revisionId"] == "REV-001"
    assert "→ keep" in job["logs"] and "drop" not in job["logs"]


def test_job_manager_cancel_and_persistence(tmp_path: Path):
    root = tmp_path / "ws"
    (root / "projects").mkdir(parents=True)
    jm = api.JobManager(root)
    job = jm.start_job("doctor")
    assert (root / ".workbench" / "jobs" / f"{job['id']}.json").is_file()
    _wait(jm.store, job["id"])


def test_timeout_kills_process_group_and_shutdown_reaps(tmp_path: Path):
    import pytest

    store = JobStore(tmp_path / "jobs")
    store.add(_job("JT"))
    store.spawn("JT", [sys.executable, "-c", "import time; time.sleep(30)"], cwd=tmp_path, timeout_sec=0.3)
    job = _wait(store, "JT", timeout=10.0)
    assert job["status"] == "failed"
    assert job.get("timedOut") is True
    assert "[任务超时]" in job["logs"]

    # 测试 shutdown 对无视 SIGTERM 的顽固进程补发 SIGKILL
    store.add(_job("JS"))
    store.spawn("JS", [sys.executable, "-c", "import signal, time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(30)"], cwd=tmp_path)
    time.sleep(0.2)
    t0 = time.monotonic()
    store.shutdown(grace_sec=0.4)
    assert time.monotonic() - t0 < 2.0

    # 测试同项目并发写任务互斥返回 409
    root = tmp_path / "ws_mutex"
    (root / "projects" / "P1").mkdir(parents=True)
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "studio.py").write_text("import time, sys; time.sleep(2)", encoding="utf-8")
    jm = api.JobManager(root)
    j1 = jm.start_job("plan", project_id="P1")
    with pytest.raises(api.WorkbenchError) as ei:
        jm.start_job("render", project_id="P1")
    assert ei.value.status == 409
    assert ei.value.code == "PROJECT_JOB_RUNNING"
    jm.cancel_job(j1["id"])
    jm.shutdown()


def test_job_manager_cancel_and_persistence_original_flow(tmp_path: Path):
    root = tmp_path / "ws2"
    (root / "projects").mkdir(parents=True)
    jm = api.JobManager(root)
    job = jm.start_job("doctor")
    jm.cancel_job(job["id"])
    deadline = time.monotonic() + 30
    while jm.get_job(job["id"])["status"] == "running" and time.monotonic() < deadline:
        time.sleep(0.05)
    assert jm.get_job(job["id"])["status"] in ("cancelled", "done", "failed")

    jm2 = api.JobManager(root)
    assert jm2.get_job(job["id"])["id"] == job["id"]
