#!/usr/bin/env python3
"""审片批注状态机（S6-W1 T2.3）。

状态：open（待处理）→ in_progress（修订中）→ fixed（已在 vNNN 修复，待用户确认）→ verified（用户确认）；
用户退回 → reopened（必须附说明）；另有 ignored（不改）。历史数据中的 resolved 视为 verified。

谁能做什么：
- agent：只能 → in_progress / fixed，或修不好时退回进入修订前的状态；**永远不能 → verified**；
- user：只能 → open / verified / reopened / ignored；批注处于 in_progress 时被锁定。

每次变化都追加到 item["history"]，记录 by / at / from / to / version / revisionId / note。
"""
from __future__ import annotations

import json
import os
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

_LOCKS_GUARD = threading.Lock()
_PROJECT_LOCKS: dict[Path, threading.RLock] = {}


@contextmanager
def project_lock(proj_dir: Path) -> Iterator[None]:
    """按项目目录维度提供可重入互斥锁，防止并发修订 TOCTOU 与批注覆写丢失。"""
    key = proj_dir.resolve()
    with _LOCKS_GUARD:
        lock = _PROJECT_LOCKS.get(key)
        if lock is None:
            lock = threading.RLock()
            _PROJECT_LOCKS[key] = lock
    with lock:
        yield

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


def transition(
    item: dict[str, Any],
    to: str,
    *,
    by: str,
    note: str | None = None,
    version: str | None = None,
    revision_id: str | None = None,
) -> dict[str, Any]:
    """校验并执行一次状态变化；不合法时抛 FeedbackError。"""
    to = LEGACY_STATUS.get(to, to)
    cur = normalize(item)["status"]
    if to not in STATUSES:
        raise FeedbackError("INVALID_STATUS", f"未知批注状态：{to}")
    if by == "user":
        if to not in USER_TARGETS:
            raise FeedbackError("STATUS_AGENT_ONLY", f"状态 {to} 只能由修订任务设置")
        if cur == "in_progress":
            raise FeedbackError("FEEDBACK_LOCKED", f"{item.get('id')} 正在修订中，任务结束后再操作", 409)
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
        item["revisionId"] = revision_id
    if to == "in_progress":
        item["revisionId"] = revision_id
    return item
