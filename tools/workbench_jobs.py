#!/usr/bin/env python3
"""工作台任务存储与子进程运行器（S6-W1 T1.2 / T1.3）。

职责单一：任务元数据持久化、日志落盘、子进程生命周期（启动 / 流式读取 / 取消）。
不关心任务的业务含义；业务动作由 `workbench_api.JobManager` 决定。

落盘布局（`<root>/.workbench/jobs/`，已在 .gitignore 中忽略）：
- `<jobId>.json`：任务元数据（不含日志），每次状态变化整体原子重写；
- `<jobId>.log`：人能读懂的日志，逐行追加。

跨进程共享（S10-T3）：工作台与 MCP 服务（tools/mcp_server.py）可能同时打开同一个任务目录。
- 每个 JobStore 实例持有 `<jobs_dir>/../owners/<token>.lock` 的排他 flock 作为「存活凭证」；
  由本实例 spawn 的任务记录 `owner`（token / pid）。重新加载时只把**属主已不存活**的 running 任务
  标为 interrupted；没有 owner 的 running 任务（旧数据、或从未 spawn）沿用原行为直接标 interrupted。
- list / get / find_running 会合并其他实例写入磁盘的任务（只读跟随），并把属主已死的 running 任务补标中断。
- 取消他人任务，或子进程还没登记的任务：写 `<任务号>.cancel` 标记，再向子进程组发信号（如已登记）；属主登记子进程后
  和收尾时都会查看标记。标记单独成文件，属主改写任务状态时不会把它覆盖掉。
"""
from __future__ import annotations

import fcntl
import json
import os
import secrets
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


def summarize_failure(log_text: str) -> dict[str, Any] | None:
    """从任务日志里找最后一个工具结果 JSON（Result.emit 的输出），取第一条阻断问题作为失败原因。

    返回 {code, message, nextAction}；找不到结构化结果时返回 None（前端退回「看日志」）。
    """
    dec = json.JSONDecoder()
    starts = [i for i in range(len(log_text)) if log_text[i] == "{" and (i == 0 or log_text[i - 1] == "\n")]
    for i in reversed(starts):
        try:
            obj, _ = dec.raw_decode(log_text[i:])
        except ValueError:
            continue
        if not isinstance(obj, dict) or not isinstance(obj.get("issues"), list):
            continue
        issues = [x for x in obj["issues"] if isinstance(x, dict)]
        top = next((x for x in issues if x.get("severity") == "blocking"), None) or (issues[0] if issues else None)
        if not top and not obj.get("nextAction"):
            continue
        return {
            "code": str((top or {}).get("code") or ""),
            "message": str((top or {}).get("message") or ""),
            "nextAction": str(obj.get("nextAction") or ""),
            "count": sum(1 for x in issues if x.get("severity") == "blocking"),
        }
    return None


def owner_alive(owners_dir: Path, token: str | None) -> bool:
    """属主凭证锁仍被持有 → 属主存活。拿得到锁（或凭证文件不存在）→ 属主已不存在。"""
    if not token or not isinstance(token, str) or "/" in token:
        return False
    path = owners_dir / f"{token}.lock"
    if not path.is_file():
        return False
    try:
        fd = os.open(str(path), os.O_RDWR)
    except OSError:
        return False
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return True  # 被别的打开描述持有 → 存活
    else:
        fcntl.flock(fd, fcntl.LOCK_UN)
        return False
    finally:
        os.close(fd)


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
        self._shutdown_reason: str | None = None   # 已关停：之后才登记上的子进程立即终止
        self._seen_mtime: dict[str, float] = {}
        self.owners_dir = self.dir.parent / "owners"
        self.owners_dir.mkdir(parents=True, exist_ok=True)
        for stale in self.owners_dir.glob("*.lock"):  # 已退出进程留下的凭证文件（未被持有）顺手清掉
            if not owner_alive(self.owners_dir, stale.stem):
                try:
                    stale.unlink()
                except OSError:
                    pass
        self.owner_token = f"{os.getpid()}-{secrets.token_hex(4)}"
        self._owner_fd: int | None = os.open(str(self.owners_dir / f"{self.owner_token}.lock"), os.O_RDWR | os.O_CREAT, 0o600)
        fcntl.flock(self._owner_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self._load(max_loaded)

    def close(self) -> None:
        """释放存活凭证（测试与进程退出用）；之后本实例 spawn 的 running 任务会被其他实例视为属主已死。"""
        if self._owner_fd is not None:
            try:
                fcntl.flock(self._owner_fd, fcntl.LOCK_UN)
                os.close(self._owner_fd)
            finally:
                self._owner_fd = None
            try:
                (self.owners_dir / f"{self.owner_token}.lock").unlink()
            except OSError:
                pass

    def _is_mine(self, job: dict[str, Any]) -> bool:
        return (job.get("owner") or {}).get("token") == self.owner_token

    def _owner_dead(self, job: dict[str, Any]) -> bool:
        owner = job.get("owner") or {}
        if not owner.get("token"):
            return True
        return not owner_alive(self.owners_dir, owner.get("token"))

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
        try:
            self._seen_mtime[job["id"]] = self._meta_path(job["id"]).stat().st_mtime
        except OSError:
            pass

    def _load(self, max_loaded: int) -> None:
        metas = sorted(self.dir.glob("*.json"), key=lambda p: p.stat().st_mtime)[-max_loaded:]
        for p in metas:
            try:
                job = json.loads(p.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(job, dict) or not job.get("id"):
                continue
            if job.get("status") == "running" and self._owner_dead(job):
                job["status"] = "interrupted"
                job["finishedAt"] = job.get("finishedAt") or _now()
                job["note"] = "工作台在任务运行期间重启，任务已中断；已产生的文件保留不动。"
                self._persist(job)
            job["logs"] = self._read_log_tail(job["id"])
            self._jobs[job["id"]] = job
            try:
                self._seen_mtime[job["id"]] = p.stat().st_mtime
            except OSError:
                pass

    def _refresh_foreign(self) -> None:
        """合并其他实例写到磁盘的任务（新任务或状态变化）；属主已死的 running 任务补标 interrupted。

        调用方须持有 self._lock。本实例 spawn 的任务以内存为准，不被磁盘覆盖。
        """
        for p in self.dir.glob("*.json"):
            jid = p.stem
            mine = self._jobs.get(jid)
            if mine is not None and self._is_mine(mine):
                continue
            try:
                mtime = p.stat().st_mtime
            except OSError:
                continue
            if self._seen_mtime.get(jid) == mtime and mine is not None:
                if mine.get("status") == "running" and mine.get("owner") and self._owner_dead(mine):
                    self._mark_orphan(mine)
                continue
            try:
                job = json.loads(p.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(job, dict) or not job.get("id"):
                continue
            if job.get("status") == "running" and job.get("owner") and self._owner_dead(job):
                self._mark_orphan(job)
            job["logs"] = self._read_log_tail(jid)
            self._jobs[jid] = job
            self._seen_mtime[jid] = mtime

    def _mark_orphan(self, job: dict[str, Any]) -> None:
        job["status"] = "interrupted"
        job["finishedAt"] = job.get("finishedAt") or _now()
        job["note"] = "发起该任务的进程（工作台或 MCP 服务）已退出，任务已中断；已产生的文件保留不动。"
        self._persist({k: v for k, v in job.items()})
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
            if job is None or not self._is_mine(job):
                self._refresh_foreign()
                job = self._jobs.get(job_id)
            return dict(job) if job else None

    def list(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._lock:
            self._refresh_foreign()
            rows = [dict(j) for j in self._jobs.values()]
        rows.sort(key=lambda j: str(j.get("startedAt") or ""), reverse=True)
        return rows[:limit]

    def find_running(self, predicate: Callable[[dict[str, Any]], bool]) -> dict[str, Any] | None:
        with self._lock:
            self._refresh_foreign()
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
                with self._lock:
                    if job_id in self._jobs:
                        self._jobs[job_id]["owner"] = {"token": self.owner_token, "pid": os.getpid()}
                        self._persist(self._jobs[job_id])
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
                    self._jobs[job_id]["owner"] = {"token": self.owner_token, "pid": os.getpid()}
                    self._persist(self._jobs[job_id])
                    late_reason = self._shutdown_reason
                    late_cancel = self._cancel_mark(job_id).exists()
                    if late_cancel:
                        self._cancel_requested.add(job_id)
                if late_cancel:
                    # 取消发生在子进程登记之前：对方没有 pid 可发信号，由这里终止
                    self._terminate(proc.pid, 5.0)
                if late_reason is not None and _kill_process_group(proc, signal.SIGTERM):
                    # 关停发生在子进程登记之前：shutdown 看不到它，由这里补杀
                    self.append_log(job_id, f"\n[{late_reason}] 任务被终止。\n")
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

            mark = self._cancel_mark(job_id)
            cancelled = cancelled or mark.exists()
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
            if fields.get("status") == "failed" and "failure" not in fields:
                fail = summarize_failure(self._read_log_tail(job_id))
                if fail:
                    fields["failure"] = fail
            self.update(job_id, **fields)
            mark.unlink(missing_ok=True)

        threading.Thread(target=_worker, daemon=True, name=f"job-{job_id}").start()

    def cancel(self, job_id: str, *, grace_sec: float = 5.0) -> dict[str, Any] | None:
        """终止任务的整个进程组：先 SIGTERM，宽限期后仍存活则 SIGKILL。"""
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None or not self._is_mine(job):
                self._refresh_foreign()
                job = self._jobs.get(job_id)
            if not job:
                return None
            proc = self._procs.get(job_id)
            if job.get("status") != "running":
                return dict(job)
            if proc is None:
                return self._cancel_foreign(job, grace_sec)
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

    def _cancel_mark(self, job_id: str) -> Path:
        return self.dir / f"{job_id}.cancel"

    def _terminate(self, child: int, grace_sec: float) -> None:
        """向子进程组发 SIGTERM，宽限后 SIGKILL。"""
        try:
            os.killpg(child, signal.SIGTERM)
        except OSError:
            return

        def _reaper() -> None:
            deadline = time.monotonic() + grace_sec
            while time.monotonic() < deadline:
                try:
                    os.killpg(child, 0)
                except OSError:
                    return
                time.sleep(0.1)
            try:
                os.killpg(child, signal.SIGKILL)
            except OSError:
                pass

        threading.Thread(target=_reaper, daemon=True).start()

    def _cancel_foreign(self, job: dict[str, Any], grace_sec: float) -> dict[str, Any]:
        """取消其他实例的任务，或子进程尚未登记的任务（调用方持有 self._lock）。

        先写标记再读 pid，属主则先登记 pid 再查标记，两边无论谁先都不会漏掉。
        """
        if job.get("owner") and self._owner_dead(job):
            return dict(job)
        self._cancel_mark(job["id"]).touch()
        try:
            child = json.loads(self._meta_path(job["id"]).read_text(encoding="utf-8")).get("pid")
        except (OSError, json.JSONDecodeError):
            child = job.get("pid")
        if isinstance(child, int):
            self._terminate(child, grace_sec)
        return {**job, "cancelRequested": True}

    def shutdown(self, *, grace_sec: float = 2.0, reason: str = "工作台关闭") -> None:
        """终止本实例发起的任务；reason 写进日志，说明是谁退出导致任务终止。"""
        with self._lock:
            self._shutdown_reason = reason
            procs = list(self._procs.items())
        for job_id, proc in procs:
            if _kill_process_group(proc, signal.SIGTERM):
                self.append_log(job_id, f"\n[{reason}] 任务被终止。\n")
        deadline = time.monotonic() + grace_sec
        while time.monotonic() < deadline:
            if all(p.poll() is not None for _, p in procs):
                return
            time.sleep(0.05)
        for _, proc in procs:
            _kill_process_group(proc, signal.SIGKILL)
