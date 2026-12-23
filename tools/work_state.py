#!/usr/bin/env python3
"""S29-T3：一部作品现在怎样、轮到谁、下一步是什么。全站只在这里算一次，页面只读不推导。

`decide()` 是纯函数，按顺序匹配、命中即止（规格见 specs/S29-work-centric/PRODUCT_SPEC.md 第 4 节）。
`Reader` 负责从已有记录里取事实：任务单、项目、意见、后台任务、检查结论、操作日志。只读，不新增存储。
工作台无从得知 Agent 是否还在，所以只说「多久没有新动作」，不说在线或离线。
"""
from __future__ import annotations

import json
import re
import time
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote

from tools import qc_explain, task_progress

QUIET_SEC = 30 * 60
_LOG_TAIL = 512 * 1024
_QC_TTL = 15.0
_DIRECTION_STAGE = {"created", "preflight", "timing_ready", "planned"}
_WAITING = {"open", "reopened", "in_progress"}
JOB_TEXT = {"render": "生成视频", "check": "自动检查", "plan": "重新排时间", "assemble": "按模板生成画面", "revise": "修改画面",
            "first_cut": "做首版", "snapshot": "截关键画面", "align": "对齐口播", "html_package": "生成网页版",
            "edit_variant": "另存无字幕或无配音版", "export_static_review": "导出离线看片页", "draft_render": "生成单镜草稿"}
OP_TEXT = {"project.create": "新建了作品", "project.save_script": "写了脚本", "project.save_storyboard": "写了分镜",
           "project.plan": "排好了时间", "project.assemble": "做了画面", "project.check": "做了自动检查",
           "project.render": "生成了视频", "project.first_cut": "做了首版", "project.revise": "改了画面",
           "project.frames": "抽帧自查", "project.set_cover": "换了封面", "project.align_audio": "对齐了口播",
           "project.animatic": "做了无声草图", "project.update_meta": "改了作品信息", "review.record": "写了独立评审"}


def _ver(v: Any) -> str:
    m = re.fullmatch(r"v0*(\d+)", str(v or ""))
    return f"第 {m[1]} 版" if m else "新版本"


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts).isoformat(timespec="seconds")


# ---------------------------------------------------------------- 纯函数

def decide(f: dict[str, Any]) -> dict[str, Any]:
    """事实 → {key, label, actor, reason}。缺的字段按「没有」处理。"""
    task = f.get("task")  # 任务单状态
    pst = f.get("project")  # 项目状态
    ver = f.get("version")
    seen = _ver(ver)
    out = lambda key, label, actor, reason="": {"key": key, "label": label, "actor": actor, "reason": reason}
    if task == "cancelled":
        return out("cancelled", "已取消", None)
    if f.get("job"):
        return out("running", f"正在{f['job']}", "machine")
    if f.get("stuck") and task != "accepted":
        return out("stuck", "卡住了", "user", f["stuck"])
    if n := f.get("fixed"):
        return out("confirm", f"改好了 {n} 处，等你确认", "user", f"{seen}已交回")
    if n := f.get("claimed"):
        return out("revising", "AI 修改中", "agent", f"正在改 {n} 条意见")
    if n := f.get("sent"):
        return out("sent", "已提交，等待接手", "agent", f"{n} 条意见还没人接手")
    if task == "rejected":
        return out("rejected", "已退回，等待重做", "agent")
    if n := f.get("drafts"):
        return out("draft", f"还有 {n} 条意见没提交", "user")
    # 待看：任务已交付；没有任务单（或任务早已结束）的作品看项目状态
    ready = bool(ver) and (task == "delivered" or (task in (None, "accepted") and pst == "awaiting_review"))
    approved = pst == "approved" and f.get("approvedVersion") in (None, ver)
    if ready and not approved and f.get("blockers"):
        return out("blocked", "有问题要先处理", "agent", f"{seen}的自动检查没通过，暂时不能验收")
    if approved or (task == "accepted" and not ready):
        return out("approved", "已验收", None)
    if ready and not f.get("sample"):
        return out("review", "做好了，等你看", "user", seen)
    if task == "queued":
        return out("queued", "等待接手", "agent")
    if ready:
        return out("direction", "小样做好了，先看方向", "user", seen)
    if f.get("boards") and task == "in_progress" and pst in _DIRECTION_STAGE and not ver:
        return out("direction", "分镜做好了，先看方向", "user")
    return out("making", "制作中", "agent")


def primary(key: str, pid: str | None, task_id: str | None, has_video: bool, say: str) -> dict[str, Any] | None:
    """唯一的主操作：href 是跳转，say 是一句可复制给 Agent 的话。"""
    p, t = quote(pid or ""), quote(task_id or "")
    work = f"#{'watch' if has_video else 'storyboard'}/{p}" if pid else None
    progress = f"#tasks?focus={t}" if t else work
    if key in ("queued", "sent", "rejected"):
        return {"label": "复制续接话", "say": say}
    if key == "stuck":
        return {"label": "问问 Agent", "say": say}
    label, href = {
        "cancelled": ("打开作品", work), "running": ("看进度", progress), "revising": ("看进度", work), "making": ("看进度", progress),
        "confirm": ("去确认", f"#watch/{p}?mode=confirm"), "draft": ("去提交", work), "blocked": ("看问题", work),
        "approved": ("去交付", f"#watch/{p}?step=delivery"), "review": ("去看片", work),
        "direction": ("看小样" if has_video else "看分镜", work),
    }[key]
    return {"label": label, "href": href} if href and (pid or href == progress) else None


def say_line(key: str, title: str, pid: str | None, task_id: str | None) -> str:
    ref = "，".join(x for x in (f"作品 {pid}" if pid else "", f"任务 {task_id}" if task_id else "") if x)
    if key == "queued":
        return (f"请制作任务 {task_id}《{title}》，先读取任务单里的需求、风格和素材，按指定的首版要求制作。"
                "关联项目后将每张实际分镜图及时保存到项目的 previews/storyboard/，按镜头编号命名并同步进度。")
    if key == "stuck":
        return f"《{title}》卡住了，说说卡在哪、需要我做什么（{ref}）。"
    if key == "rejected":
        return f"《{title}》我退回了，请按任务单里的退回说明重做（{ref}）。"
    if key in ("sent", "revising"):
        return f"接着改《{title}》（{ref}）。先读我提交的意见和上次的进度，改完交回给我确认。"
    if key == "blocked":
        return f"《{title}》的自动检查没通过，请先处理再交给我看（{ref}）。"
    return f"接着做《{title}》（{ref}）。先读任务单和现在的进度，再从断开的地方继续。"


# ---------------------------------------------------------------- 取事实

_tail_cache: dict[str, tuple[tuple[int, int], dict[str, dict[str, Any]]]] = {}
_job_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_qc_cache: dict[str, tuple[tuple, float, int]] = {}


def _last_ops(root: Path) -> dict[str, dict[str, Any]]:
    """操作日志尾部里，每部作品（和任务）最近一次写操作。只读操作、任务与意见操作不算：后两者有自己的记录。"""
    log = root / ".workbench" / "ops-log.jsonl"
    try:
        st = log.stat()
    except OSError:
        return {}
    stamp = (st.st_mtime_ns, st.st_size)
    hit = _tail_cache.get(str(log))
    if hit and hit[0] == stamp:
        return hit[1]
    from tools.ops_registry import OPS  # 延迟导入：注册表也引用工作台接口

    out: dict[str, dict[str, Any]] = {}
    for line in task_progress._tail(log, _LOG_TAIL).splitlines():
        try:
            row = json.loads(line)
            op = str(row["op"])
        except (json.JSONDecodeError, KeyError, TypeError):
            continue  # 截断的首行或损坏行
        spec = OPS.get(op)
        if spec is None or spec.level in ("read", "human") or op.startswith(("task.", "feedback.", "job.")):
            continue
        text = "改了剪辑" if op.startswith("edit.") else OP_TEXT.get(op, "更新了作品")
        item = {"at": row.get("ts"), "text": text if row.get("ok") else f"{text}，没有成功"}
        for ref in (row.get("projectId"), row.get("taskId")):
            if ref:
                out[str(ref)] = item
    _tail_cache[str(log)] = (stamp, out)
    return out


def _recent_jobs(root: Path) -> dict[str, dict[str, Any]]:
    """每部作品最近一个后台任务（只看近 3 小时动过的记录，按文件修改时间缓存）。"""
    cutoff = time.time() - task_progress._RECENT_SEC
    out: dict[str, dict[str, Any]] = {}
    try:
        files = list((root / ".workbench" / "jobs").glob("*.json"))
    except OSError:
        return out
    for p in files:
        try:
            mtime = p.stat().st_mtime
        except OSError:
            continue
        if mtime < cutoff:
            _job_cache.pop(str(p), None)
            continue
        hit = _job_cache.get(str(p))
        if not hit or hit[0] != mtime:
            j = task_progress._read_json(p) or {}
            hit = (mtime, {k: j.get(k) for k in ("projectId", "action", "status", "startedAt", "finishedAt")})
            _job_cache[str(p)] = hit
        j = hit[1]
        pid = j.get("projectId")
        if pid and str(j.get("startedAt") or "") >= str((out.get(pid) or {}).get("startedAt") or ""):
            out[pid] = j
    return out


def _blockers(proj_dir: Path) -> int:
    """最新版有几项「必须处理」。检查结论要读多份文件，按修改时间缓存，最多留 15 秒。"""
    def mt(p: Path) -> int:
        try:
            return p.stat().st_mtime_ns
        except OSError:
            return 0
    checks = proj_dir / "checks"
    stamp = tuple(mt(p) for p in (proj_dir / "project.json", proj_dir / "output_video.html", checks, checks / "output.json"))
    hit = _qc_cache.get(str(proj_dir))
    if hit and hit[0] == stamp and time.time() - hit[1] < _QC_TTL:
        return hit[2]
    try:
        n = int(qc_explain.explain(proj_dir)["verdict"] == "blocked")
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        n = 0  # 读不到就跳过；验收时服务端会再核对一次
    _qc_cache[str(proj_dir)] = (stamp, time.time(), n)
    return n


def feedback_facts(items: list[dict[str, Any]], approved_at: str | None = None) -> dict[str, Any]:
    """意见计数。验收之前留下的意见已随验收了结，不再算待办。"""
    out: dict[str, Any] = {"fixed": 0, "claimed": 0, "sent": 0, "drafts": 0, "last": None}
    since = task_progress._ts(approved_at)
    for f in items:
        hist = [h for h in f.get("history") or [] if isinstance(h, dict)]
        at = max([task_progress._ts(x) for x in (f.get("createdAt"), f.get("submittedAt"), *(h.get("at") for h in hist))])
        if since and at <= since:
            continue
        st = f.get("status") or "open"
        if f.get("draft"):
            out["drafts"] += 1
            continue
        if st == "fixed":
            out["fixed"] += 1
        elif st in _WAITING and f.get("author") != "agent":
            out["claimed" if st == "in_progress" else "sent"] += 1
        if at and at > (out["last"] or {"ts": 0})["ts"]:
            text = {"in_progress": "开始改你的意见", "fixed": f"改好了意见，交回{_ver(f.get('fixedIn'))}", "verified": "你确认了改动",
                    "reopened": "你退回了一处改动"}.get(st, "提交了意见")
            if hist and hist[-1].get("kind") == "plan":
                text = "写了修改打算"
            out["last"] = {"ts": at, "text": text}
    return out


class Reader:
    """一次请求建一个：日志、后台任务、任务单各读一遍，供所有作品共用。"""

    def __init__(self, root: Path | str, tasks: list[dict[str, Any]] | None = None):
        self.root = Path(root)
        self.ops = _last_ops(self.root)
        self.jobs = _recent_jobs(self.root)
        self.tasks: dict[str, dict[str, Any]] = {}
        if tasks is None:
            from tools import tasks as tasks_tool
            tasks = tasks_tool.list_tasks(self.root)
        for t in sorted(tasks, key=lambda t: str(t.get("createdAt") or "")):
            if t.get("projectId"):
                self.tasks[t["projectId"]] = t  # 同一部作品有多张任务单时以最新的为准

    def state(self, row: dict[str, Any] | None, cfg: dict[str, Any] | None = None, feedback: list[dict[str, Any]] | None = None,
              task: dict[str, Any] | None = None) -> dict[str, Any]:
        """row 是 /api/projects 的一项；没有关联作品的任务传 None。"""
        cfg, row = cfg or {}, row or {}
        pid = row.get("projectId")
        task = task or self.tasks.get(pid) or {}
        tid, latest = task.get("id"), row.get("latestExport") or {}
        ver, st = latest.get("version"), task.get("status")
        proj_dir = self.root / "projects" / str(pid)
        approval = cfg.get("approval") if isinstance(cfg.get("approval"), dict) else {}
        fb = feedback_facts(feedback or [], (approval.get("approvedAt") or approval.get("at")) if cfg.get("status") == "approved" else None)
        last_job = self.jobs.get(pid) or {}
        running = task_progress.running_jobs(self.root, pid) if pid and last_job.get("status") == "running" else []
        job = next((j for j in running if j.get("action") == "render"), running[0] if running else None)
        waiting = bool(ver) and (st == "delivered" or cfg.get("status") == "awaiting_review")
        boards = row.get("boardImages") or []
        sample = (task.get("firstDeliverable") == "sample" and st == "delivered"
                  and int((task.get("metrics") or {}).get("rounds") or 0) == 1 and task.get("deliveredVersion") == ver)
        facts = {
            "task": st, "project": cfg.get("status"), "version": ver,
            "job": JOB_TEXT.get(str(job.get("action")), "后台处理") if job else None,
            "stuck": task_progress._blocked_reason(cfg) if cfg.get("status") in ("blocked", "failed") else None,
            **{k: fb[k] for k in ("fixed", "claimed", "sent", "drafts")},
            "blockers": _blockers(proj_dir) if waiting else 0, "approvedVersion": approval.get("version"), "sample": sample,
            "boards": task.get("firstDeliverable") == "storyboard" and bool(boards or row.get("hasStoryboard")),
        }
        s = decide(facts)
        title = row.get("title") or task.get("title") or pid or tid or ""
        line = say_line(s["key"], title, pid, tid)
        s["primary"] = primary(s["key"], pid, tid, bool(ver), line)
        s["latest"] = {"kind": ("sample" if sample else "video") if ver else "draft" if row.get("previewUrl") and not boards
                       else "frames" if boards else "none", "version": ver}
        s["activity"] = self._activity(s, pid, tid, task, fb["last"], last_job, line)
        return s

    def _activity(self, s, pid, tid, task, fb_last, job, line) -> dict[str, Any] | None:
        rows: list[tuple[float, int, str]] = []
        for i, item in enumerate((self.ops.get(pid), self.ops.get(tid))):
            if item:
                rows.append((task_progress._ts(item["at"]), i, item["text"]))
        for h in task_progress.timeline(task)[:1]:
            # 状态变化只取前半句（「交付第 3 版」），说明全文在时间线里
            text = h["text"] if h["kind"] == "note" else h["text"].split("：")[0].replace("，等你看", "")
            rows.append((task_progress._ts(h["at"]), 3, text))
        if fb_last:
            rows.append((fb_last["ts"], 4, fb_last["text"]))
        failed = False
        if job:
            text = JOB_TEXT.get(str(job.get("action")), "后台处理")
            if job.get("status") == "running":
                rows.append((task_progress._ts(job.get("startedAt")), 2, f"开始{text}"))
            else:
                failed = job.get("status") not in ("done", "done-with-warnings")
                rows.append((task_progress._ts(job.get("finishedAt") or job.get("startedAt")), 2, f"{text}{'没有成功' if failed else '完成'}"))
        rows = [r for r in rows if r[0]]
        if not rows:
            return None
        ts, src, text = max(rows)
        out: dict[str, Any] = {"at": _iso(ts), "text": text, "quiet": s["actor"] == "agent" and time.time() - ts > QUIET_SEC}
        if out["quiet"]:
            out["hint"] = ("还没有人接手，把续接话发给 Agent 就会开始。" if s["key"] in ("queued", "sent", "rejected")
                           else "超过 30 分钟没有新动作，可能中断了。")
            if failed and src == 2:
                out["hint"] = f"{text}，之后没有新动作。"
            out["say"] = line
        return out
