#!/usr/bin/env python3
"""工作台任务存储与子进程运行器（S6-W1 T1.2 / T1.3）。

职责单一：任务元数据持久化、日志落盘、子进程生命周期（启动 / 流式读取 / 取消）。
不关心任务的业务含义；业务动作由 `workbench_api.JobManager` 与 `workbench_agent` 决定。

落盘布局（`<root>/.workbench/jobs/`，已在 .gitignore 中忽略）：
- `<jobId>.json`：任务元数据（不含日志），每次状态变化整体原子重写；
- `<jobId>.log`：人能读懂的日志，逐行追加。
"""
from __future__ import annotations

import json
import os
import signal
import subprocess
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

TERMINAL_STATUSES = frozenset({"done", "done-with-warnings", "needs-attention", "failed", "cancelled", "interrupted"})

LineHook = Callable[[str], "str | None"]
ExitHook = Callable[[int, bool], "dict[str, Any]"]


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _atomic_write_json(path: Path, data: dict[str, Any]) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _kill_process_group(proc: subprocess.Popen[Any], sig: int) -> bool:
    """安全向子进程组发送信号，兼容 macOS 进程已退出但未 wait 时的 EPERM/ESRCH 竞态。"""
    if proc.poll() is not None:
        return False
    try:
        os.killpg(proc.pid, sig)
        return True
    except (ProcessLookupError, PermissionError, OSError):
        if proc.poll() is None:
            try:
                proc.kill() if sig == signal.SIGKILL else proc.terminate()
                return True
            except OSError:
                return False
        return False


class JobStore:
    """线程安全的任务表；所有对外返回值均为副本。"""

    def __init__(self, jobs_dir: Path, *, max_loaded: int = 200, log_tail_bytes: int = 64 * 1024):
        self.dir = jobs_dir
        self.dir.mkdir(parents=True, exist_ok=True)
        self.log_tail_bytes = log_tail_bytes
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._procs: dict[str, subprocess.Popen] = {}
        self._cancel_requested: set[str] = set()
        self._load(max_loaded)

    # ---------- 持久化 ----------
    def _meta_path(self, job_id: str) -> Path:
        return self.dir / f"{job_id}.json"

    def log_path(self, job_id: str) -> Path:
        return self.dir / f"{job_id}.log"

    def _read_log_tail(self, job_id: str) -> str:
        p = self.log_path(job_id)
        if not p.is_file():
            return ""
        size = p.stat().st_size
        with p.open("rb") as fh:
            if size > self.log_tail_bytes:
                fh.seek(size - self.log_tail_bytes)
                data = fh.read()
                return "…（更早的日志见 " + p.name + "）\n" + data.decode("utf-8", errors="replace")
            return fh.read().decode("utf-8", errors="replace")

    def _persist(self, job: dict[str, Any]) -> None:
        meta = {k: v for k, v in job.items() if k != "logs"}
        _atomic_write_json(self._meta_path(job["id"]), meta)

    def _load(self, max_loaded: int) -> None:
        metas = sorted(self.dir.glob("*.json"), key=lambda p: p.stat().st_mtime)[-max_loaded:]
        for p in metas:
            try:
                job = json.loads(p.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(job, dict) or not job.get("id"):
                continue
            if job.get("status") == "running":
                job["status"] = "interrupted"
                job["finishedAt"] = job.get("finishedAt") or _now()
                job["note"] = "工作台在任务运行期间重启，任务已中断；已产生的文件保留不动。"
                self._persist(job)
            job["logs"] = self._read_log_tail(job["id"])
            self._jobs[job["id"]] = job

    # ---------- 读写 ----------
    def add(self, job: dict[str, Any]) -> dict[str, Any]:
        job = dict(job)
        logs = job.pop("logs", "") or ""
        job["logs"] = ""
        with self._lock:
            self._jobs[job["id"]] = job
            self._persist(job)
        if logs:
            self.append_log(job["id"], logs)
        return self.get(job["id"])

    def update(self, job_id: str, **fields: Any) -> dict[str, Any]:
        with self._lock:
            job = self._jobs[job_id]
            job.update(fields)
            self._persist(job)
            return dict(job)

    def append_log(self, job_id: str, text: str) -> None:
        if not text:
            return
        with self._lock:
            job = self._jobs[job_id]
            job["logs"] = (job.get("logs") or "") + text
            if len(job["logs"]) > self.log_tail_bytes * 2:
                job["logs"] = job["logs"][-self.log_tail_bytes:]
            with self.log_path(job_id).open("a", encoding="utf-8") as fh:
                fh.write(text)

    def get(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def list(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._lock:
            rows = [dict(j) for j in self._jobs.values()]
        rows.sort(key=lambda j: str(j.get("startedAt") or ""), reverse=True)
        return rows[:limit]

    def find_running(self, predicate: Callable[[dict[str, Any]], bool]) -> dict[str, Any] | None:
        with self._lock:
            for j in self._jobs.values():
                if j.get("status") == "running" and predicate(j):
                    return dict(j)
        return None

    # ---------- 子进程 ----------
    def spawn(
        self,
        job_id: str,
        cmd: list[str],
        *,
        cwd: Path,
        env: dict[str, str] | None = None,
        on_line: LineHook | None = None,
        on_exit: ExitHook | None = None,
        timeout_sec: float | None = None,
    ) -> None:
        """在后台线程中运行命令。

        - `on_line(raw)` 返回要写入日志的文本（`None` 表示不写）；缺省原样写入；
        - `on_exit(returncode, cancelled)` 返回要合并进任务的字段（可覆盖 status）；
        - `timeout_sec` 到期仍未结束时，自动终止整个进程组并标记失败。
        """

        def _worker() -> None:
            rc = 1
            cancelled = False
            timed_out = False
            proc: subprocess.Popen[str] | None = None
            timer: threading.Timer | None = None

            def _on_timeout() -> None:
                nonlocal timed_out
                if proc is None or proc.poll() is not None:
                    return
                timed_out = True
                self.append_log(job_id, f"\n[任务超时] 超过 {timeout_sec:.0f}s，正在终止进程组…\n")
                if not _kill_process_group(proc, signal.SIGTERM):
                    return
                time.sleep(0.8)
                if proc.poll() is None:
                    _kill_process_group(proc, signal.SIGKILL)

            try:
                proc = subprocess.Popen(
                    cmd,
                    cwd=str(cwd),
                    env=env,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    start_new_session=True,
                )
                with self._lock:
                    self._procs[job_id] = proc
                    self._jobs[job_id]["pid"] = proc.pid
                if timeout_sec and timeout_sec > 0:
                    timer = threading.Timer(timeout_sec, _on_timeout)
                    timer.daemon = True
                    timer.start()
                assert proc.stdout is not None
                for raw in proc.stdout:
                    shown = on_line(raw) if on_line else raw
                    if shown:
                        self.append_log(job_id, shown)
                rc = proc.wait()
            except Exception as exc:  # noqa: BLE001 - 任何启动/读取异常都如实记录为失败
                self.append_log(job_id, f"\n[异常] {exc}\n")
            finally:
                if timer is not None:
                    timer.cancel()
                with self._lock:
                    self._procs.pop(job_id, None)
                    cancelled = job_id in self._cancel_requested
                    self._cancel_requested.discard(job_id)

            if timed_out and not cancelled:
                rc = -15
            fields: dict[str, Any] = {
                "exitCode": rc,
                "status": "cancelled" if cancelled else ("failed" if timed_out else ("done" if rc == 0 else "failed")),
                **({"timedOut": True} if timed_out else {}),
            }
            if on_exit:
                try:
                    fields.update(on_exit(rc, cancelled) or {})
                except Exception as exc:  # noqa: BLE001
                    self.append_log(job_id, f"\n[收尾异常] {exc}\n")
                    fields["status"] = "failed"
            fields["finishedAt"] = _now()
            self.update(job_id, **fields)

        threading.Thread(target=_worker, daemon=True, name=f"job-{job_id}").start()

    def cancel(self, job_id: str, *, grace_sec: float = 5.0) -> dict[str, Any] | None:
        """终止任务的整个进程组：先 SIGTERM，宽限期后仍存活则 SIGKILL。"""
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return None
            proc = self._procs.get(job_id)
            if job.get("status") != "running" or proc is None:
                return dict(job)
            self._cancel_requested.add(job_id)
        self.append_log(job_id, "\n[用户取消] 正在终止任务进程组…\n")
        _kill_process_group(proc, signal.SIGTERM)

        def _reaper() -> None:
            deadline = time.monotonic() + grace_sec
            while time.monotonic() < deadline:
                if proc.poll() is not None:
                    return
                time.sleep(0.1)
            _kill_process_group(proc, signal.SIGKILL)

        threading.Thread(target=_reaper, daemon=True).start()
        return self.get(job_id)

    def shutdown(self, *, grace_sec: float = 2.0) -> None:
        with self._lock:
            procs = list(self._procs.items())
        for job_id, proc in procs:
            if _kill_process_group(proc, signal.SIGTERM):
                self.append_log(job_id, "\n[工作台关闭] 任务被终止。\n")
        deadline = time.monotonic() + grace_sec
        while time.monotonic() < deadline:
            if all(p.poll() is not None for _, p in procs):
                return
            time.sleep(0.05)
        for _, proc in procs:
            _kill_process_group(proc, signal.SIGKILL)
