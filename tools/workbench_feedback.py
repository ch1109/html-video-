#!/usr/bin/env python3
"""审片批注状态机（S6-W1 T2.3）。

状态：open（待处理）→ in_progress（修订中）→ fixed（已在 vNNN 修复，待用户确认）→ verified（用户确认）；
用户退回 → reopened（必须附说明）；另有 ignored（不改）。历史数据中的 resolved 视为 verified。

谁能做什么：
- agent：只能 → in_progress / fixed，或修不好时退回进入修订前的状态；**永远不能 → verified**；
- user：只能 → open / verified / reopened / ignored；批注处于 in_progress 时只能「收回」为 open
  （修订由用户自己的 Agent 会话完成，工作台不掌握其进程；Agent 中途放弃时靠这一步解锁，ADR-013）。

每次变化都追加到 item["history"]，记录 by / at / from / to / version / revisionId / note。
"""
from __future__ import annotations

import fcntl
import json
import math
import os
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

_LOCKS_GUARD = threading.Lock()
_PROJECT_LOCKS: dict[Path, threading.RLock] = {}
_FLOCK_STATE = threading.local()  # 每线程记录已持有的跨进程锁深度，保证 RLock 重入时不对同一文件二次 flock


def _xproc_lock_path(key: Path) -> Path | None:
    """仓库内项目（<root>/projects/<PID>）的跨进程锁文件；其他位置（测试临时目录等）只用进程内锁。"""
    if key.parent.name != "projects":
        return None
    return key.parent.parent / ".workbench" / "locks" / f"project-{key.name}.lock"


@contextmanager
def project_lock(proj_dir: Path) -> Iterator[None]:
    """按项目目录维度提供可重入互斥锁，防止并发修订 TOCTOU 与批注覆写丢失。

    S10-T3：外层再加 `<root>/.workbench/locks/project-<PID>.lock` 的 flock，使工作台与 MCP 服务
    两个进程之间同样互斥（同项目写任务的检查 + 登记、批注读写都在这把锁里完成）。
    """
    key = proj_dir.resolve()
    with _LOCKS_GUARD:
        lock = _PROJECT_LOCKS.get(key)
        if lock is None:
            lock = threading.RLock()
            _PROJECT_LOCKS[key] = lock
    with lock:
        depth: dict[Path, int] = getattr(_FLOCK_STATE, "depth", None) or {}
        _FLOCK_STATE.depth = depth
        fd: int | None = None
        lock_path = _xproc_lock_path(key)
        if lock_path is not None and depth.get(key, 0) == 0:
            lock_path.parent.mkdir(parents=True, exist_ok=True)
            fd = os.open(str(lock_path), os.O_RDWR | os.O_CREAT, 0o600)
            fcntl.flock(fd, fcntl.LOCK_EX)
        depth[key] = depth.get(key, 0) + 1
        try:
            yield
        finally:
            depth[key] -= 1
            if fd is not None:
                fcntl.flock(fd, fcntl.LOCK_UN)
                os.close(fd)

STATUSES = ("open", "in_progress", "fixed", "verified", "reopened", "ignored")
LEGACY_STATUS = {"resolved": "verified"}
PENDING = frozenset({"open", "reopened"})  # 可以交给 Agent 的状态
USER_TARGETS = frozenset({"open", "verified", "reopened", "ignored"})
AGENT_TARGETS = frozenset({"in_progress", "fixed", "open", "reopened"})


class FeedbackError(ValueError):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.status = status


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def feedback_path(proj_dir: Path) -> Path:
    return proj_dir / "review" / "feedback.json"


def normalize(item: dict[str, Any]) -> dict[str, Any]:
    st = str(item.get("status") or "open")
    st = LEGACY_STATUS.get(st, st)
    item["status"] = st if st in STATUSES else "open"
    if not isinstance(item.get("history"), list):
        item["history"] = []
    return item


def load(proj_dir: Path) -> list[dict[str, Any]]:
    p = feedback_path(proj_dir)
    with project_lock(proj_dir):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            data = None
    if isinstance(data, dict) and isinstance(data.get("items"), list):
        items = data["items"]
    elif isinstance(data, list):
        items = data
    else:
        items = []
    items = [normalize(it) for it in items if isinstance(it, dict)]
    items.sort(key=lambda x: (float(x.get("timeSec") or 0.0), str(x.get("id") or "")))
    return items


def save(proj_dir: Path, items: list[dict[str, Any]]) -> None:
    p = feedback_path(proj_dir)
    with project_lock(proj_dir):
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".json.tmp")
        tmp.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, p)


def find(items: list[dict[str, Any]], fb_id: str) -> dict[str, Any]:
    for it in items:
        if it.get("id") == fb_id:
            return it
    raise FeedbackError("FEEDBACK_NOT_FOUND", f"未找到批注：{fb_id}", 404)


def status_before_in_progress(item: dict[str, Any]) -> str:
    for h in reversed(item.get("history") or []):
        if h.get("to") == "in_progress":
            prev = h.get("from")
            return prev if prev in PENDING else "open"
    return "open"


def clean_change(change: Any, duration: float | None = None) -> dict[str, Any] | None:
    """制作端申报的改动区间：{startSec, endSec, viewSec?, kept?}。用户确认时先停在 viewSec，没有就停在 startSec。"""
    if change is None:
        return None
    bad = lambda text: FeedbackError("INVALID_CHANGE", text)
    if not isinstance(change, dict):
        raise bad("改动区间须写成 startSec、endSec")
    out: dict[str, Any] = {}
    for key in ("startSec", "endSec", "viewSec"):
        value = change.get(key)
        if value is None and key == "viewSec":
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise bad(f"改动区间的 {key} 须是秒数")
        out[key] = round(float(value), 3)
    if not 0 <= out["startSec"] < out["endSec"]:
        raise bad("改动区间须从 0 秒或之后开始，并且结束晚于开始")
    if duration is not None and out["endSec"] > duration + 0.05:
        raise bad(f"改动区间超出片长（{duration:.2f} 秒）")
    if not out["startSec"] <= out.get("viewSec", out["startSec"]) <= out["endSec"]:
        raise bad("viewSec 须在改动区间内")
    kept = str(change.get("kept") or "").strip()
    return {**out, **({"kept": kept} if kept else {})}


def add_plan(item: dict[str, Any], note: str) -> None:
    """修改中补一句「准备怎么改、哪里不动」。不带 to，不影响状态推断与收回。"""
    item["history"].append({"at": _now(), "by": "agent", "kind": "plan", "note": note.strip()})
    item["updatedAt"] = item["history"][-1]["at"]


def transition(
    item: dict[str, Any],
    to: str,
    *,
    by: str,
    note: str | None = None,
    version: str | None = None,
    revision_id: str | None = None,
    change: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """校验并执行一次状态变化；不合法时抛 FeedbackError。"""
    to = LEGACY_STATUS.get(to, to)
    cur = normalize(item)["status"]
    if to not in STATUSES:
        raise FeedbackError("INVALID_STATUS", f"未知批注状态：{to}")
    if by == "user":
        if to not in USER_TARGETS:
            raise FeedbackError("STATUS_AGENT_ONLY", f"状态 {to} 只能由修订任务设置")
        if cur == "in_progress" and to != "open":
            raise FeedbackError("FEEDBACK_LOCKED", f"{item.get('id')} 正在修订中；Agent 已放弃的话先「收回」为待处理", 409)
        if to == "reopened" and not (note or "").strip():
            raise FeedbackError("NOTE_REQUIRED", "退回重修必须写明还有什么问题")
    elif by == "agent":
        if to not in AGENT_TARGETS:
            raise FeedbackError("STATUS_USER_ONLY", f"状态 {to} 只能由用户在工作台确认")
        if to == "in_progress" and cur not in PENDING:
            raise FeedbackError("FEEDBACK_NOT_PENDING", f"{item.get('id')} 当前为 {cur}，不能交给修订", 409)
        if to in ("fixed", "open", "reopened") and cur != "in_progress":
            raise FeedbackError("FEEDBACK_NOT_IN_PROGRESS", f"{item.get('id')} 不在修订中")
    else:
        raise FeedbackError("INVALID_ACTOR", f"未知操作者：{by}")

    if cur == to and to != "reopened":
        return item
    entry: dict[str, Any] = {"at": _now(), "by": by, "from": cur, "to": to}
    if version:
        entry["version"] = version
    if revision_id:
        entry["revisionId"] = revision_id
    if note and note.strip():
        entry["note"] = note.strip()
    item["history"].append(entry)
    item["status"] = to
    item["updatedAt"] = entry["at"]
    if to == "fixed":
        item["fixedIn"] = version
        item.pop("change", None)  # 上一轮申报的区间不能带到新版本
        if change:
            entry["change"] = change
            item["change"] = {**change, "version": version}
        item["revisionId"] = revision_id
    if to == "in_progress":
        item["revisionId"] = revision_id
    return item
