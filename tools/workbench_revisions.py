#!/usr/bin/env python3
"""审片修订轮次（ADR-013）：系统主要给 Agent 用，浏览器工作台供用户审片验收，平台不拉起 Agent。

修订由用户自己的 Codex / Claude Code 会话完成，交接点是批注文件：
- Agent 经 `feedback.mark` 把批注改为 in_progress → fixed（带新导出版本号与说明）；
- 本模块把这些 fixed 记录按版本归并成「修订轮次」（FIX-vNNN），供审片页逐条对照确认；
- 历史内置 Agent 留下的 REV-*.json 只读保留，与 FIX 轮次按时间合并展示。
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from tools import workbench_feedback as fb

REV_RE = re.compile(r"^REV-(\d{3,})$")
FIX_RE = re.compile(r"^FIX-(v\d{3,})$")


class RevisionError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _read_json(p: Path) -> Any:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def recorded_revisions(proj_dir: Path) -> list[dict[str, Any]]:
    """历史内置 Agent 写下的 REV-*.json（只读）。"""
    rev_dir = proj_dir / "review" / "revisions"
    if not rev_dir.is_dir():
        return []
    out = []
    for p in sorted(rev_dir.glob("REV-*.json")):
        if p.name.endswith(".agent.json"):
            continue
        data = _read_json(p)
        if isinstance(data, dict):
            out.append(data)
    return out


def _export_versions(proj_dir: Path) -> list[str]:
    cfg = _read_json(proj_dir / "project.json") or {}
    return [str(e.get("version")) for e in cfg.get("exports") or [] if isinstance(e, dict) and e.get("version")]


def fix_rounds(proj_dir: Path, items: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """把 Agent 经接口标记的 fixed（不属于任何 REV）按修复版本归并为 FIX-vNNN 轮次。"""
    items = fb.load(proj_dir) if items is None else items
    versions = _export_versions(proj_dir)
    rounds: dict[str, dict[str, Any]] = {}
    for it in items:
        for h in it.get("history") or []:
            if h.get("to") != "fixed" or h.get("by") != "agent" or h.get("revisionId") or not h.get("version"):
                continue
            ver = str(h["version"])
            r = rounds.setdefault(ver, {
                "id": f"FIX-{ver}", "source": "feedback", "status": "done", "toVersion": ver,
                "fromVersion": None, "startedAt": h.get("at"), "finishedAt": h.get("at"),
                "feedbackIds": [], "results": [],
            })
            if it["id"] not in r["feedbackIds"]:
                r["feedbackIds"].append(it["id"])
            else:  # 同一版本内被重复标记，只保留最新说明
                r["results"] = [x for x in r["results"] if x["feedbackId"] != it["id"]]
            r["results"].append({"feedbackId": it["id"], "outcome": "fixed", "summary": h.get("note") or ""})
            r["startedAt"] = min(filter(None, (r["startedAt"], h.get("at"))), default=None)
            r["finishedAt"] = max(filter(None, (r["finishedAt"], h.get("at"))), default=None)
    for ver, r in rounds.items():
        if ver in versions:
            idx = versions.index(ver)
            r["fromVersion"] = versions[idx - 1] if idx > 0 else None
        else:
            r["toVersion"] = None  # 标记的版本没有登记导出：不能对照，审片页会如实提示
            r["status"] = "needs-attention"
            r["warnings"] = [f"批注标记修复于 {ver}，但项目导出记录里没有这个版本"]
    return list(rounds.values())


def list_revisions(proj_dir: Path, items: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """审片页的修订轮次：历史 REV 记录 + 外部 Agent 的 FIX 轮次，按开始时间排序。"""
    rows = recorded_revisions(proj_dir) + fix_rounds(proj_dir, items)
    return sorted(rows, key=lambda r: str(r.get("startedAt") or ""))


def read_revision(proj_dir: Path, revision_id: str) -> dict[str, Any]:
    if REV_RE.match(revision_id):
        data = _read_json(proj_dir / "review" / "revisions" / f"{revision_id}.json")
        if isinstance(data, dict):
            return data
    elif FIX_RE.match(revision_id):
        hit = next((r for r in fix_rounds(proj_dir) if r["id"] == revision_id), None)
        if hit:
            return hit
    else:
        raise RevisionError("INVALID_REVISION_ID", f"非法修订编号：{revision_id}")
    raise RevisionError("REVISION_NOT_FOUND", f"未找到修订：{revision_id}", 404)


def inbox(root: Path) -> list[dict[str, Any]]:
    """跨项目汇总待用户确认（fixed）的批注。"""
    out = []
    pdir = root / "projects"
    if not pdir.is_dir():
        return out
    for proj in sorted(pdir.iterdir()):
        if not proj.is_dir():
            continue
        fixed = [it for it in fb.load(proj) if it["status"] == "fixed"]
        if fixed:
            out.append({"projectId": proj.name, "count": len(fixed),
                        "items": [{"id": it["id"], "timeSec": it.get("timeSec"), "comment": it.get("comment"),
                                   "fixedIn": it.get("fixedIn"),
                                   "revisionId": it.get("revisionId") or (f"FIX-{it['fixedIn']}" if it.get("fixedIn") else None)}
                                  for it in fixed]})
    return out
