#!/usr/bin/env python3
"""S15-T2.1 任务进度：由任务单、项目状态与正在跑的后台任务推出「七步进度」，只读。

七步：记下任务 → 写分镜 → 做画面 → 自动检查 → 生成视频 → 等你看 → 验收（下标 0–6）。
不靠 Agent 手动汇报——Agent 用 task.note 写的进展只进时间线，不影响步数。

数据来源全部是磁盘上已有的记录：
- `tasks/<任务号>.json`（状态与 history）；
- `projects/<项目>/project.json` 的 status / statusHistory；
- `.workbench/jobs/*.json`（工作台与 MCP 共用的跨进程任务库）里属于该项目、仍在运行的任务；
- 生成视频时 html-director 实时写入的 `checks/render-vNNN.log`（`[export] n/m frames (t s)`）；
- S16 用时：任务 history 的交付时间、意见交出时间（feedback 的 submittedAt / createdAt）、`project.json` exports[] 的渲染时间。
"""
from __future__ import annotations

import json
import re
import time
from datetime import datetime
from pathlib import Path
from typing import Any

from tools.workbench_jobs import owner_alive

STAGES = ("记下任务", "写分镜", "做画面", "自动检查", "生成视频", "等你看", "验收")
STAGE_KEYS = ("queued", "storyboard", "visuals", "check", "render", "review", "accepted")
_WRITE_STORYBOARD = {"created", "preflight", "timing_ready"}
_VISUALS = {"planned", "assets_ready", "implemented", "previewed", "revising", "needs_review"}
_JOB_LABEL = {"render": "生成视频", "check": "自动检查", "plan": "重新排时间", "assemble": "按模板生成画面",
              "revise": "开始修改", "first_cut": "做首版", "snapshot": "截关键画面", "align": "对齐口播"}
_FRAMES_RE = re.compile(r"\[export\] (\d+)/(\d+) frames(?: \(([\d.]+)s\))?")
_ETA_MIN_FRAMES = 30  # 少于 30 帧时速度还不稳，不给「大约还要」
TEST_PREFIX = "ZZ-PYTEST-"
_RECENT_SEC = 3 * 3600  # 只看最近 3 小时内动过的任务记录（渲染超时上限 30 分钟）


def _read_json(p: Path) -> dict[str, Any] | None:
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else None
    except (OSError, json.JSONDecodeError):
        return None


def _tail(p: Path, size: int = 4096) -> str:
    try:
        with p.open("rb") as fh:
            fh.seek(0, 2)
            n = fh.tell()
            fh.seek(max(0, n - size))
            return fh.read().decode("utf-8", errors="replace")
    except OSError:
        return ""


def _ts(s: str | None) -> float:
    try:
        return datetime.fromisoformat(str(s)).timestamp()
    except (TypeError, ValueError):
        return 0.0


def running_jobs(root: Path, project_id: str) -> list[dict[str, Any]]:
    """该项目仍在运行的后台任务（属主进程已退出的不算）。按开始时间新→旧。"""
    jobs_dir = Path(root) / ".workbench" / "jobs"
    if not project_id or project_id.startswith(TEST_PREFIX) or not jobs_dir.is_dir():
        return []
    owners = jobs_dir.parent / "owners"
    cutoff = time.time() - _RECENT_SEC
    out = []
    for p in jobs_dir.glob("*.json"):
        try:
            if p.stat().st_mtime < cutoff:
                continue
        except OSError:
            continue
        j = _read_json(p)
        if not j or j.get("projectId") != project_id or j.get("status") != "running":
            continue
        token = (j.get("owner") or {}).get("token")
        if token and not owner_alive(owners, token):
            continue
        out.append(j)
    out.sort(key=lambda j: str(j.get("startedAt") or ""), reverse=True)
    return out


def render_frames(proj_dir: Path, since: float) -> dict[str, Any] | None:
    """读生成视频时实时写入的日志，取最后一条帧进度；拿不到返回 None（非 html-director 引擎）。
    S16：日志带已用秒数时按当前速度估「大约还要」etaSec（≥30 帧后才给）。"""
    logs = [p for p in (proj_dir / "checks").glob("render-*.log") if p.is_file()]
    logs = [p for p in logs if p.stat().st_mtime >= since - 1]
    if not logs:
        return None
    hits = _FRAMES_RE.findall(_tail(max(logs, key=lambda p: p.stat().st_mtime)))
    if not hits:
        return None
    d, t, el = hits[-1]
    done, total = int(d), int(t)
    if total <= 0:
        return None
    out: dict[str, Any] = {"done": done, "total": total}
    if el and _ETA_MIN_FRAMES <= done < total:
        out["etaSec"] = round(float(el) / done * (total - done))
    return out


def job_view(root: Path, pid: str, job: dict[str, Any]) -> dict[str, Any]:
    started = _ts(job.get("startedAt"))
    action = str(job.get("action") or "")
    frames = render_frames(Path(root) / "projects" / pid, started) if action in ("render", "revise", "first_cut") else None
    return {"action": action, "label": "生成视频" if frames else _JOB_LABEL.get(action, "处理中"), "startedAt": job.get("startedAt"),
            "elapsedSec": int(max(0, time.time() - started)) if started else None, "frames": frames}


def _blocked_reason(proj: dict[str, Any]) -> str:
    hist = proj.get("statusHistory") or []
    last = hist[-1] if hist else {}
    note = str(last.get("note") or "").strip() if last.get("status") in ("blocked", "failed") else ""
    return note or "Agent 报告卡住了，请在对话里问它"


def timeline(task: dict[str, Any]) -> list[dict[str, Any]]:
    """任务时间线（新→旧）：状态变化写成大白话，Agent 的 task.note 原样显示。旧记录没有 kind 一律按状态处理。"""
    out = []
    for h in task.get("history") or []:
        kind = h.get("kind") or "status"
        note = str(h.get("note") or "").strip()
        if kind == "note":
            text = note
        else:
            to = h.get("to")
            if to == "queued" and not h.get("from"):
                text = "从对话里记下任务" if task.get("source") == "chat" else "记下任务"
            elif to == "in_progress":
                text = "重新开工" if h.get("from") == "rejected" else "开工"
            elif to == "queued":
                text = f"Agent 放下了这个任务：{note}" if note else "Agent 放下了这个任务"
            elif to == "delivered":
                v = str(h.get("version") or "")
                n = int(v[1:]) if re.fullmatch(r"v\d+", v) else None
                text = (f"交付第 {n} 版，等你看" if n else "交付，等你看") + (f"：{note}" if note else "")
            elif to == "accepted":
                text = "你验收了"
            elif to == "rejected":
                text = f"你退回重做：{note}" if note else "你退回重做"
            elif to == "cancelled":
                text = f"已取消：{note}" if note else "已取消"
            else:
                text = note or str(to)
        if text:
            item = {"at": h.get("at"), "by": h.get("by"), "kind": kind, "text": text}
            if kind == "status" and h.get("to") == "delivered" and h.get("version"):
                item["version"] = h["version"]  # S16：界面按版本号对上这一轮的用时
            out.append(item)
    out.reverse()
    return out


# ---- S16-M3 用时：只从已有记录推算，缺记录的项为 None，不估算 ----

def _render_runs(proj_dir: Path) -> list[tuple[float, float]]:
    """项目里每次成功生成视频的（完成时刻, 墙钟秒数），取自 project.json 的 exports[]。
    不读 runs/：修改（studio.revise）与续跑里的渲染只记在外层运行记录里，没有单独的 render 记录。"""
    proj = _read_json(proj_dir / "project.json") or {}
    out = []
    for e in proj.get("exports") or []:
        if not isinstance(e, dict):
            continue
        at = _ts(e.get("renderedAt"))
        sec = (e.get("render") or {}).get("wallSec")
        if at and isinstance(sec, (int, float)) and sec > 0:
            out.append((at, float(sec)))
    return out


def _handoff_times(proj_dir: Path) -> list[float]:
    """用户把意见交给 Agent 的时刻：提交草稿（submittedAt），非草稿意见按新建时间；对照确认时退回（reopened）。"""
    data = _read_json(proj_dir / "review" / "feedback.json")
    items = data.get("items") if isinstance(data, dict) else data
    out = []
    for f in items if isinstance(items, list) else []:
        if not isinstance(f, dict) or f.get("draft"):
            continue
        out.append(_ts(f.get("submittedAt") or f.get("createdAt")))
        out += [_ts(h.get("at")) for h in f.get("history") or []
                if isinstance(h, dict) and h.get("to") == "reopened" and h.get("by") == "user"]
    return [t for t in out if t]


def timing(root: Path, task: dict[str, Any]) -> dict[str, Any]:
    """第一版用时、每轮修改用时，以及各段里生成视频花的时间（秒）。"""
    hist = task.get("history") or []
    deliveries = [(_ts(h.get("at")), h.get("version")) for h in hist
                  if h.get("to") == "delivered" and (h.get("kind") or "status") == "status" and _ts(h.get("at"))]
    created = _ts(task.get("createdAt"))
    pid = task.get("projectId")
    proj_dir = Path(root) / "projects" / str(pid) if pid else None
    renders = _render_runs(proj_dir) if proj_dir and proj_dir.is_dir() else []

    def render_sec(a: float, b: float) -> int:
        return round(sum(sec for done, sec in renders if a <= done <= b))

    out: dict[str, Any] = {"firstCut": None, "rounds": []}
    if not deliveries:
        return out
    t1, v1 = deliveries[0]
    if created and t1 >= created:
        out["firstCut"] = {"sec": round(t1 - created), "renderSec": render_sec(created, t1), "version": v1}
    rejects = [_ts(h.get("at")) for h in hist if h.get("to") == "rejected"]
    handoffs = (_handoff_times(proj_dir) if proj_dir else []) + [t for t in rejects if t]
    for (prev, _), (cur, ver) in zip(deliveries, deliveries[1:]):
        starts = [t for t in handoffs if prev <= t <= cur]
        if not starts:  # 要求是在对话里提的，没有记录起点：不拿上次交付充数，间隔可能有好几天
            out["rounds"].append({"version": ver, "sec": None, "renderSec": render_sec(prev, cur)})
            continue
        a = min(starts)
        out["rounds"].append({"version": ver, "sec": round(cur - a), "renderSec": render_sec(a, cur)})
    return out


_SENT = {"open", "reopened", "in_progress"}


def _revision_counts(proj_dir: Path) -> tuple[int, int]:
    """Count user submissions and actual claims separately."""
    data = _read_json(proj_dir / "review" / "feedback.json")
    items = data.get("items") if isinstance(data, dict) else data
    if not isinstance(items, list):
        return 0, 0
    pending = [f for f in items if isinstance(f, dict) and not f.get("draft")
               and f.get("author") != "agent" and f.get("status", "open") in _SENT]
    return len(pending), sum(f.get("status") == "in_progress" for f in pending)


def sent_feedback(proj_dir: Path) -> int:
    return _revision_counts(proj_dir)[0]


def progress(root: Path, task: dict[str, Any]) -> dict[str, Any]:
    """七步进度（规格 design.md §4.1，按顺序匹配，命中即停）。"""
    root = Path(root)
    st = task.get("status")
    pid = task.get("projectId")
    proj = _read_json(root / "projects" / str(pid) / "project.json") if pid else None
    pst = (proj or {}).get("status")
    jobs = running_jobs(root, pid) if pid else []
    job = next((j for j in jobs if j.get("action") == "render"), None) or (jobs[0] if jobs else None)
    out: dict[str, Any] = {"waitingFor": "agent", "job": job_view(root, pid, job) if job else None,
                           "blocked": None, "cancelled": False, "timeline": timeline(task),
                           "timing": timing(root, task)}

    def stage(i: int, label: str | None = None) -> dict[str, Any]:
        out.update(stage=i, stageKey=STAGE_KEYS[i], label=label or STAGES[i])
        return out

    if st == "accepted":
        out["waitingFor"] = None
        return stage(6, "已验收")
    if st == "cancelled":
        out.update(waitingFor=None, cancelled=True)
        return stage(0, "已取消")
    if pst in ("blocked", "failed"):
        out["blocked"] = {"reason": _blocked_reason(proj or {})}
    if out["job"] and out["job"]["frames"]:
        return stage(4)
    # 看片后把意见交给了 Agent：轮到 Agent 按意见修改，而不是继续等你看
    if st in ("delivered", "in_progress") and proj is not None:
        pending, claimed = _revision_counts(root / "projects" / str(pid))
    else:
        pending, claimed = 0, 0
    if pending:
        out["inProgressFeedbackCount"] = claimed
        if job and job.get("action") == "render":
            return stage(4)
        if job and job.get("action") == "check":
            return stage(3)
        return stage(2, "按你的意见修改" if claimed else "已提交，等待返修")
    if st == "in_progress" and pst == "awaiting_review" and not job:
        return stage(4, "已生成，等 Agent 交付")
    if st == "delivered" and not out["blocked"]:
        out["waitingFor"] = "user"
        return stage(5, "做好了，等你看")
    if st in ("queued", "rejected") or not pid or proj is None:
        return stage(0, "已退回，等 Agent 重做" if st == "rejected" else "等 Agent 开工")
    if (job and job.get("action") == "render") or pst == "rendered":
        return stage(4)
    if (job and job.get("action") == "check") or pst == "checked":
        return stage(3)
    if pst in _VISUALS:
        return stage(2, "按意见修改" if pst == "revising" else None)
    if pst in _WRITE_STORYBOARD:
        return stage(1)
    return stage(2)
