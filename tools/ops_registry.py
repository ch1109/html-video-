#!/usr/bin/env python3
"""S10 操作注册表：人在工作台能做的事，Agent 都有对应接口（单一事实来源）。

- 每个操作登记 id、中文说明、参数 JSON Schema、权限级别、是否长任务、实现、对照的工作台路由；
- 实现一律是对现有函数的薄封装（workbench_api / studio / qc_explain / workbench_frames …），不重写业务逻辑；
- 驱动 `tools/ops.py`（通用 CLI）与 `tools/mcp_server.py`（MCP）；工作台 REST 原样不动，由
  `tests/test_ops_parity.py` 对照「每条业务路由都有对应操作或显式豁免」。

权限级别（落实 PRD §2 决策权，见 specs/S10-agent-interface/requirements.md R4）：
- read：只读；project：只写 projects/<id>/；library-add：向共享库新增候选条目（不覆盖已有）；
- external：联网/付费，须项目 permissions 允许；human：人的决策权，不暴露给 Agent。
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Literal

import jsonschema

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import workbench_api as api  # noqa: E402
from tools import brief as brief_tool  # noqa: E402
from tools import workbench_feedback as fb  # noqa: E402
from tools import tasks as task_tool  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
Level = Literal["read", "project", "library-add", "external", "human"]
LEVELS: tuple[str, ...] = ("read", "project", "library-add", "external", "human")
AGENT_LEVELS: tuple[str, ...] = ("read", "project", "library-add", "external")
CALLERS = ("mcp", "cli", "test")
# 外部 Agent 可从这些位置把文件交给工作台（与浏览器上传等价）：用户投放区与项目目录
IMPORT_ROOTS = ("inbox", "projects")


class OpError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code, self.message, self.status, self.details = code, message, status, details

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"ok": False, "code": self.code, "error": self.message}
        if self.details is not None:
            out["details"] = self.details
        return out


@dataclass
class Ctx:
    root: Path = ROOT
    caller: str = "cli"
    scope_project: str | None = None
    levels: tuple[str, ...] = AGENT_LEVELS
    _jobs: Any = field(default=None, repr=False)

    def jobs(self) -> api.JobManager:
        if self._jobs is None:
            self._jobs = api.JobManager(self.root)
        return self._jobs


@dataclass(frozen=True)
class Op:
    id: str
    summary: str
    params: dict[str, Any]
    level: str
    handler: Callable[[Ctx, dict[str, Any]], Any] | None
    long: bool = False
    rest: tuple[tuple[str, str], ...] = ()
    cli: str | None = None
    human_reason: str | None = None
    job_actions: tuple[str, ...] = ()  # 对照工作台 /api/jobs 白名单里的动作


# ---------------------------------------------------------------- Schema 小工具
def _obj(props: dict[str, Any] | None = None, required: tuple[str, ...] = (), extra: bool = False) -> dict[str, Any]:
    return {"type": "object", "properties": props or {}, "required": list(required), "additionalProperties": extra}


S_PID = {"type": "string", "pattern": r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$", "description": "项目 ID（projects/ 下的目录名）"}
S_STR = {"type": "string"}
S_BOOL = {"type": "boolean"}
S_INT = {"type": "integer"}
S_NUM = {"type": "number"}
S_VER = {"type": "string", "pattern": r"^v\d{3,}$", "description": "成片版本，如 v002"}
P_ONLY = _obj({"projectId": S_PID}, ("projectId",))
NONE = _obj()


# ---------------------------------------------------------------- 通用校验
def _project(ctx: Ctx, args: dict[str, Any], key: str = "projectId", must_exist: bool = True) -> tuple[str, Path]:
    pid = str(args.get(key) or "")
    try:
        api.validate_ident(pid, key)
    except api.WorkbenchError as exc:
        raise OpError(exc.code, exc.message, exc.status) from exc
    if ctx.scope_project and pid != ctx.scope_project:
        raise OpError("SCOPE_DENIED", f"本会话只允许操作项目 {ctx.scope_project}，不能操作 {pid}", 403)
    proj = ctx.root / "projects" / pid
    if must_exist and not proj.is_dir():
        raise OpError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return pid, proj


def _import_source(ctx: Ctx, rel: str) -> Path:
    """外部 Agent 提交的本机文件：必须是仓库 inbox/ 或 projects/ 下的已有文件（不得穿越、不得是隐藏目录）。"""
    try:
        target = api.safe_resolve(ctx.root, str(rel or ""))
    except api.WorkbenchError as exc:
        raise OpError(exc.code, exc.message, exc.status) from exc
    rel_parts = target.relative_to(ctx.root.resolve()).parts
    if not rel_parts or rel_parts[0] not in IMPORT_ROOTS:
        raise OpError("PATH_FORBIDDEN", f"只能导入 {'/、'.join(IMPORT_ROOTS)}/ 下的文件：{rel}", 403)
    if ctx.scope_project and rel_parts[0] == "projects" and (len(rel_parts) < 2 or rel_parts[1] != ctx.scope_project):
        raise OpError("SCOPE_DENIED", f"本会话只允许读取项目 {ctx.scope_project} 的文件", 403)
    if not target.is_file():
        raise OpError("FILE_NOT_FOUND", f"文件不存在：{rel}", 404)
    return target


def _result(res: Any) -> Any:
    """_contract.Result → dict；其余原样返回。"""
    return res.to_dict() if hasattr(res, "to_dict") and hasattr(res, "runId") else res


def _job_start(action: str, *, pid_required: bool = True, extra_params: tuple[str, ...] = ()) -> Callable[[Ctx, dict], Any]:
    def run(ctx: Ctx, args: dict[str, Any]) -> Any:
        pid = None
        if pid_required:
            pid, _ = _project(ctx, args)
        params = {k: args[k] for k in extra_params if k in args}
        job = ctx.jobs().start_job(action, project_id=pid, params=params)
        return _tag_job(ctx, job)
    return run


def _tag_job(ctx: Ctx, job: dict[str, Any]) -> dict[str, Any]:
    """记下发起方，供 job.cancel 判断「只能取消自己发起的任务」与工作台展示来源。"""
    if job.get("status") == "running":
        try:
            job = ctx.jobs().store.update(job["id"], requestedBy=ctx.caller)
        except KeyError:
            pass
    return _public_job(job) | {"next": "job.get（可带 waitSec 阻塞等待）" if job.get("status") == "running" else None}


_JOB_INTERNAL = frozenset({"logs", "pid", "owner", "write", "cancelRequested"})


def _public_job(job: dict[str, Any]) -> dict[str, Any]:
    """对 Agent 隐去进程号与属主凭证等内部字段（A7 冒烟中 Agent 曾拿子进程 pid 去用 Bash 等待）。"""
    return {k: v for k, v in job.items() if k not in _JOB_INTERNAL}


# ---------------------------------------------------------------- 各操作实现（薄封装）
def h_overview(ctx, a): return api.get_overview(ctx.root, ctx.jobs())
def h_toolbox(ctx, a): return api.get_toolbox(ctx.root)


def h_brief(ctx, a):
    pid = _project(ctx, a)[0] if a.get("projectId") else None
    return brief_tool.build(ctx.root, focus=a.get("focus", "full"), query=a.get("query"), project_id=pid,
                            max_chars=int(a.get("maxChars") or brief_tool.DEFAULT_MAX_CHARS))
def h_engines(ctx, a): return api.list_engines()
def h_benchmark(ctx, a): return api.benchmark_s4.collect_benchmark(ctx.root)
def h_inbox(ctx, a): return api.inbox_api(ctx.root)
def h_ledger(ctx, a): return api.studio_ledger_api(ctx.root, ctx.jobs())


def h_project_list(ctx, a):
    rows = api.list_projects(ctx.root)
    if ctx.scope_project:
        rows = [r for r in rows if r.get("projectId") == ctx.scope_project or r.get("id") == ctx.scope_project]
    return {"projects": rows}


def h_project_get(ctx, a):
    pid, _ = _project(ctx, a)
    detail = api.get_project_detail(ctx.root, pid)
    detail["feedback"] = [f for f in detail["feedback"] if not f.get("draft")]
    return detail


def h_pipeline(ctx, a):
    pid, _ = _project(ctx, a)
    return api.get_project_pipeline(ctx.root, pid)


def h_timeline(ctx, a):
    pid, _ = _project(ctx, a)
    return api.get_project_timeline(ctx.root, pid, a.get("version"))


def h_preferences(ctx, a):
    if a.get("projectId"):
        pid, _ = _project(ctx, a)
        return {"items": api.taste.applicable(ctx.root, pid)}
    if ctx.scope_project:
        return {"items": api.taste.applicable(ctx.root, ctx.scope_project)}
    return {"items": [r for r in api.preferences_api(ctx.root)["items"] if r["active"]]}


def h_art_frames(ctx, a):
    _, proj = _project(ctx, a)
    try:
        return api.animatic.art_frames(proj, a["frame"], a["revision"], a.get("focus"), a.get("landing"),
                                       route=a.get("route"),prop=a.get("prop"),light=a.get("light"),view=a.get("view"),lens=a.get("lens"),world=a.get("world"),space=a.get("space"))
    except (ValueError, OSError, RuntimeError, KeyError, subprocess.TimeoutExpired) as exc:
        raise OpError("ART_FRAMES_FAILED", str(exc)) from exc


def h_visual_review(ctx, a):
    pid, _ = _project(ctx, a)
    return api.visual_review_api(ctx.root, pid, a["version"])


def h_animatic(ctx, a):
    pid, _ = _project(ctx, a)
    return api.animatic_api(ctx.root, pid)


def h_voice_book(ctx, a):
    pid, _ = _project(ctx, a)
    return api.voice_book_api(ctx.root, pid)


def h_evidence(ctx, a):
    pid, _ = _project(ctx, a)
    return api.evidence_api(ctx.root, pid)


def h_cite(ctx, a):
    pid, _ = _project(ctx, a)
    return api.evidence_api(ctx.root, pid, a, write=True)


def h_review_map(ctx, a):
    pid, _ = _project(ctx, a)
    return api.review_map_api(ctx.root, pid)


def h_work_state(ctx, a):
    pid, _ = _project(ctx, a)
    return api.work_state_api(ctx.root, pid)


def h_version_diff(ctx, a):
    pid, _ = _project(ctx, a)
    return api.version_diff_api(ctx.root, pid, a.get("a"), a.get("b"))


def h_cues_get(ctx, a):
    pid, _ = _project(ctx, a)
    return api.get_cues_api(ctx.root, pid)


def h_media_still(ctx, a):
    pid, _ = _project(ctx, a)
    return api.media_still_api(ctx.root, pid, {k: a[k] for k in ("path", "t") if k in a})


def h_media_use(ctx, a):
    pid, _ = _project(ctx, a)
    return api.use_media_api(ctx.root, pid, {k: a[k] for k in ("assetId", "sceneId") if k in a})


def h_cues_set(ctx, a):
    pid, _ = _project(ctx, a)
    return api.save_cues_api(ctx.root, pid, {k: a[k] for k in ("cues", "text", "note") if k in a})


def h_status(ctx, a):
    _, proj = _project(ctx, a)
    return _result(api.studio.status_project(proj))


def h_qc(ctx, a):
    _, proj = _project(ctx, a)
    if not (proj / "project.json").is_file():
        raise OpError("PROJECT_NOT_FOUND", f"项目没有 project.json：{proj.name}", 404)
    q = api.qc_explain.explain(proj)
    return q | {"text": "\n".join(api.qc_explain.summary_lines(q))}


def h_frames(ctx, a):
    pid, _ = _project(ctx, a)
    times = a.get("times") or []
    try:
        res = api.workbench_frames.grab(ctx.root, f"projects/{pid}", [float(t) for t in times],
                                        version=a.get("version"), compare=a.get("compare"),
                                        around=int(a.get("around") or 0), tag=str(a.get("tag") or "agent"))
    except api.workbench_frames.FramesError as exc:
        raise OpError(exc.code, str(exc)) from exc
    return _result(res)


def h_alpha_sheet(ctx, a):
    _, proj = _project(ctx, a)
    from tools import alpha
    cfg = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    exp = next((e for e in cfg.get("exports") or [] if isinstance(e, dict) and e.get("version") == a["version"]), None)
    master = (exp or {}).get("alphaMaster") or {}
    if not master.get("path") or not (proj / master["path"]).is_file():
        raise OpError("ALPHA_MASTER_MISSING", f"版本 {a['version']} 没有透明母版", 404)
    out = proj / "checks" / f"alpha-sheet-{a['version']}.png"
    try:
        frames = alpha.alpha_sheet(proj / master["path"], out)
    except RuntimeError as exc:
        raise OpError("ALPHA_SHEET_FAILED", str(exc), 500) from exc
    return {"sheet": out.relative_to(proj).as_posix(), "frames": frames,
            "next": "看图：棋盘格 / 纯白 / 纯黑三行里半透明边缘不能有黑边或白边"}


def h_export_srt(ctx, a):
    _, proj = _project(ctx, a)
    from tools import export_srt
    exp = None
    if a.get("version"):
        cfg = json.loads((proj / "project.json").read_text(encoding="utf-8"))
        exp = next((e for e in reversed(cfg.get("exports") or []) if isinstance(e, dict) and e.get("version") == a["version"]), None)
        if exp is None:
            raise OpError("EXPORT_NOT_FOUND", f"找不到导出版本 {a['version']}", 404)
    return _result(export_srt.build_srt(proj, exp))


def h_create(ctx, a):
    if ctx.scope_project:
        raise OpError("SCOPE_DENIED", "本会话限定单个项目，不能新建项目", 403)
    _project(ctx, a, must_exist=False)
    return api.create_project(ctx.root, dict(a))


def h_clone(ctx, a):
    if ctx.scope_project:
        raise OpError("SCOPE_DENIED", "本会话限定单个项目，不能克隆出新项目", 403)
    pid, _ = _project(ctx, a)
    _project(ctx, {"newProjectId": a.get("newProjectId")}, key="newProjectId", must_exist=False)
    return api.clone_project_api(ctx.root, pid, {k: v for k, v in a.items() if k != "projectId"})


# ---------------------------------------------------------------- 任务单（S11-R1）
S_TASK = {"type": "string", "pattern": r"^TASK-\d{8}-\d{2,}$", "description": "任务号，如 TASK-20261209-01"}
S_CHANGE = {"type": "object", "additionalProperties": False, "required": ["startSec", "endSec"],
            "description": "新版里这处改动的起止秒。viewSec 是最能看清改动的一刻，kept 用一句话写哪里没动",
            "properties": {"startSec": {"type": "number", "minimum": 0}, "endSec": {"type": "number", "minimum": 0},
                           "viewSec": {"type": "number", "minimum": 0}, "kept": {"type": "string", "maxLength": 200}}}
TASK_FIELDS = {
    "title": {"type": "string", "maxLength": 120}, "brief": {"type": "string", "maxLength": 20000},
    "purpose": {"type": "string", "maxLength": 200}, "aspect": {"enum": list(task_tool.ASPECTS)},
    "targetSec": {"type": "number", "minimum": 1, "maximum": 3600}, "styleRef": S_STR, "reference": S_STR,
    "materials": {"type": "array", "items": S_STR, "maxItems": 200}, "voice": {"enum": list(task_tool.VOICES)},
    "dueAt": S_STR, "notes": {"type": "string", "maxLength": 4000},
    "firstDeliverable": {"enum": list(task_tool.FIRST_DELIVERABLES),
                         "description": "第一步交付：storyboard 先看分镜 / sample 先做小样 / full 完整初稿（默认）"},
    "sampleRange": {"type": "string", "maxLength": 20, "description": "小样时长范围（秒），如 20-30；只用于 sample"},
    "look": {"type": "object", "description": "风格选择，结构同 look.apply 的 selection；建单时只能作用于整部作品，认领后写进作品"},
}


def _task_scope(ctx: Ctx) -> None:
    if ctx.scope_project:
        raise OpError("SCOPE_DENIED", "本会话限定单个项目，不能操作任务单", 403)


def _with_progress(ctx, t):
    from tools import task_progress  # S15：七步进度与时间线，与工作台「任务进度」页同源
    return {**t, "progress": task_progress.progress(ctx.root, t)}


def h_task_list(ctx, a):
    return {"tasks": [_with_progress(ctx, t) for t in task_tool.list_tasks(ctx.root, a.get("status"))]}


def h_task_get(ctx, a):
    return _with_progress(ctx, task_tool.get(ctx.root, a["taskId"]))


def h_task_note(ctx, a):
    _task_scope(ctx)
    return task_tool.note(ctx.root, a["taskId"], a["text"], by="agent", plan=a.get("plan"))


def h_task_next(ctx, a):
    _task_scope(ctx)
    t = task_tool.next_task(ctx.root)
    return {"task": t, "hint": "没有待办任务" if t is None else
            f"先 studio.brief（query 用任务 brief），再 task.claim 开工；{task_tool.first_step_text(t)}；导出后用 project.review_map 核对并完整看片，再 task.deliver"}


def h_task_create(ctx, a):
    _task_scope(ctx)
    fields = {k: v for k, v in a.items() if k != "claim"}
    t = task_tool.create(ctx.root, fields, by="agent", source="chat")  # 工作台建单走 REST，记为 user/workbench
    return task_tool.claim(ctx.root, t["id"]) if a.get("claim") else t


def h_task_claim(ctx, a):
    _task_scope(ctx)
    if a.get("projectId"):
        _project(ctx, a, must_exist=False)
    return task_tool.claim(ctx.root, a["taskId"], project_id=a.get("projectId"), note=a.get("note") or "")


def h_task_deliver(ctx, a):
    _task_scope(ctx)
    return task_tool.deliver(ctx.root, a["taskId"], version=a["version"], note=a["note"])


def h_task_release(ctx, a):
    _task_scope(ctx)
    return task_tool.transition(ctx.root, a["taskId"], "queued", by="agent", note=a["note"])


def h_task_attach(ctx, a):
    _task_scope(ctx)
    src = _import_source(ctx, a["path"])
    return {"path": task_tool.save_upload(ctx.root, a["taskId"], src.name, src.read_bytes()),
            "task": task_tool.get(ctx.root, a["taskId"])}


def _payload_call(fn: Callable[..., Any]) -> Callable[[Ctx, dict], Any]:
    def run(ctx: Ctx, a: dict[str, Any]) -> Any:
        pid, _ = _project(ctx, a)
        return fn(ctx.root, pid, {k: v for k, v in a.items() if k != "projectId"})
    return run


def h_save_script(ctx, a):
    pid, _ = _project(ctx, a)
    return api.save_script(ctx.root, pid, str(a.get("script") or ""))


def h_save_storyboard(ctx, a):
    pid, _ = _project(ctx, a)
    return api.save_storyboard(ctx.root, pid, a.get("storyboard"))


def h_import_audio(ctx, a):
    pid, _ = _project(ctx, a)
    src = _import_source(ctx, str(a.get("path") or ""))
    return api.upload_project_audio(ctx.root, pid, filename=src.name, data=src.read_bytes())


def h_fb_list(ctx, a):
    pid, _ = _project(ctx, a)
    return {"items": [f for f in api.list_feedback(ctx.root, pid) if not f.get("draft")]}


def h_fb_add(ctx, a):
    pid, proj = _project(ctx, a)
    # Creation and authorship tagging must be invisible to a waiting producer until both are done.
    with fb.project_lock(proj):
        out = api.add_feedback(ctx.root, pid, {k: v for k, v in a.items() if k != "projectId"})
        fid = out["item"]["id"]
        items = fb.load(proj)
        for it in items:
            if it.get("id") == fid:
                it["author"] = "agent"
                if it.get("history"):
                    it["history"][0]["by"] = "agent"
                out["item"] = it
        fb.save(proj, items)
    return {"item": out["item"]}


def _video_seconds(path) -> float:
    from tools import _media
    try:
        info = _media.probe(path)
        return _media.frame_count(info) / _media.fps_of(_media.video_stream(info))
    except (RuntimeError, OSError, ValueError, TypeError, ZeroDivisionError) as exc:
        raise OpError("EXPORT_NOT_READY", "读不到成片时长，无法核对改动区间", 409) from exc


def _clean_change(raw, duration=None):
    try:
        return fb.clean_change(raw, duration)
    except fb.FeedbackError as exc:
        raise OpError(exc.code, str(exc), 400) from exc


def h_fb_mark(ctx, a):
    pid, proj = _project(ctx, a)
    fid, to = str(a.get("feedbackId") or ""), str(a.get("status") or "")
    if to == "fixed":
        ver, known = str(a.get("version") or ""), api.export_versions(proj)
        if ver not in known:
            raise OpError("VERSION_REQUIRED",
                          f"标记 fixed 须给出修复所在的已导出版本（当前导出：{'、'.join(known) or '无'}），"
                          "用户要在工作台对照这个版本确认", 409)
    elif a.get("change"):
        raise OpError("INVALID_CHANGE", "改动区间只在标记 fixed 时填写", 400)
    change = _clean_change(a.get("change"))
    if change:
        rec = next((e for e in reversed(api.project_meta.load_cfg(proj).get("exports") or []) if e.get("version") == a["version"]), {})
        change = _clean_change(change, _video_seconds(proj / str(rec.get("path") or "")))
    with fb.project_lock(proj):
        items = fb.load(proj)
        it = next((x for x in items if x.get("id") == fid), None)
        if it is None:
            raise OpError("FEEDBACK_NOT_FOUND", f"未找到批注 {fid}", 404)
        if it.get("draft"):
            raise OpError("FEEDBACK_DRAFT", f"{fid} 是用户还没提交的草稿，等用户点「交给 Agent 改」后再处理", 409)
        if (a.get('claimId') or (it.get('releasedFromVersion') and it.get('revisionId'))) and to in ('fixed', 'open', 'reopened'):
            if a.get('claimId') != it.get('revisionId'):
                raise OpError('CLAIM_CHANGED', '这条意见已重新接手，请使用当前 claimId', 409)
        if to == "in_progress" and it.get("status") == "in_progress" and str(a.get("note") or "").strip():
            # feedback.claim 接手后意见已在修改中，用同一个操作补一句打算
            if it.get("revisionId") and a.get("claimId") != it["revisionId"]:
                raise OpError('CLAIM_CHANGED', '这条意见已由另一次接手处理，请使用当前 claimId', 409)
            fb.add_plan(it, a["note"])
            fb.save(proj, items)
            return {"item": it}
        if to == "fixed" and it.get("preserve"):
            from tools.protected_area import compare
            it["areaReview"] = compare(proj, it, a["version"])
        try:
            fb.transition(it, to, by="agent", note=a.get("note"), version=a.get("version"), change=change)
        except fb.FeedbackError as exc:
            raise OpError(exc.code, str(exc), 409) from exc
        fb.save(proj, items)
    return {"item": it}


def h_review_record(ctx, a):
    from tools import review_packet
    _, proj = _project(ctx, a)
    return review_packet.record_review(proj, a["version"], a["videoSha256"], a["reviewer"], a["status"],
                                       a["conclusion"], a.get("issues"))


def h_fb_resume(ctx, a):
    from tools import revision_inbox
    _, proj = _project(ctx, a)
    return revision_inbox.resume(proj)


def h_fb_complete(ctx, a):
    """Validate before sampling and again before a single atomic write. Never hold the lock during FFmpeg."""
    from tools import revision_inbox
    from tools.protected_area import compare
    _, proj = _project(ctx, a)
    version, claim = a['version'], a['claimId']
    notes = {x['feedbackId']: x['note'].strip() for x in a['fixes']}
    if not notes or len(notes) != len(a['fixes']) or not all(notes.values()):
        raise OpError('INVALID_FIXES', '请为每条意见填写一次具体的改动说明', 400)
    changes = {x['feedbackId']: _clean_change(x.get('change')) for x in a['fixes']}

    def validate():
        versions = api.export_versions(proj)
        if not versions or version != versions[-1]:
            raise OpError('STALE_VERSION', '请先核对最新成片版本', 409)
        items = fb.load(proj)
        matches = {f['id']: f for f in items if f['id'] in notes and not f.get('draft') and f.get('author') != 'agent'}
        if set(matches) != set(notes):
            raise OpError('CLAIM_CHANGED', '意见已变化，请用 feedback.resume 重新核对', 409)
        done = []
        for key, item in matches.items():
            last = (item.get('history') or [{}])[-1]
            if (item['status'] == 'fixed' and last.get('claimId') == claim and last.get('note') == notes[key]
                    and last.get('change') == changes[key] and item.get('fixedIn') == version):
                done.append(key)
                continue
            if item['status'] != 'in_progress' or item.get('revisionId') != claim:
                raise OpError('CLAIM_CHANGED', '意见已收回或重新接手，请用 feedback.resume 重新核对', 409)
            if revision_inbox._base(item) not in versions[:-1]:
                raise OpError('NEW_CUT_REQUIRED', '需要在接手时的版本之后导出新片', 409)
        return items, matches, done

    def latest_media():
        cfg = api.project_meta.load_cfg(proj)
        last = (cfg.get('exports') or [{}])[-1]
        if last.get('version') != version or not last.get('path') or not last.get('sha256'):
            raise OpError('EXPORT_NOT_READY', '请先核对最新导出文件和校验摘要', 409)
        media = (proj / last['path']).resolve()
        if not media.is_relative_to(proj.resolve()) or not media.is_file():
            raise OpError('EXPORT_NOT_READY', '找不到本项目的成片，请核对导出记录', 409)
        stat = media.stat()
        return media, last['sha256'], stat.st_ino, stat.st_size, stat.st_mtime_ns

    with fb.project_lock(proj):
        _, initial, previous = validate()
        stamp = latest_media()
    if api.file_sha256(stamp[0]) != stamp[1]:
        raise OpError('EXPORT_CHANGED', '成片文件与导出记录不一致，已保留全部意见', 409)
    if any(changes.values()):
        seconds = _video_seconds(stamp[0])
        for change in changes.values():
            _clean_change(change, seconds)
    areas = {k: compare(proj, r, version) for k, r in initial.items() if k not in previous and r.get('preserve')}
    with fb.project_lock(proj):
        items, selected, done = validate()
        if latest_media() != stamp:
            raise OpError('EXPORT_CHANGED', '对照期间成片变动，请重新核对', 409)
        for key, row in selected.items():
            if key in done:
                continue
            if row != initial[key]:
                raise OpError('CLAIM_CHANGED', '比对过程中意见有更新，请重新核对', 409)
            if key in areas:
                row['areaReview'] = areas[key]
            fb.transition(row, 'fixed', by='agent', note=notes[key], version=version, change=changes[key])
            row['history'][-1]['claimId'] = claim
        if len(done) != len(selected):
            fb.save(proj, items)
    return dict(projectId=proj.name, version=version, fixed=list(selected), alreadyFixed=done,
                areaReviews={key: it['areaReview'] for key, it in selected.items() if it.get('areaReview')})


def h_fb_claim(ctx, a):
    from tools import revision_inbox
    pid, _ = _project(ctx, a)
    return revision_inbox.claim(ctx.root, pid, a.get("waitSec", 0), ids=a.get("ids"))


def h_fb_inbox(ctx, a):
    from tools import revision_inbox
    pid = a.get("projectId") or ctx.scope_project
    if pid:
        _project(ctx, {"projectId": pid})
    return revision_inbox.read(ctx.root, pid, int(a.get("waitSec", 0)))


def h_fb_handoff(ctx, a):
    pid, _ = _project(ctx, a)
    ids = [x.strip() for x in str(a.get("ids") or "").split(",") if x.strip()]
    return api.handoff_api(ctx.root, pid, ids or None)


def h_rev_list(ctx, a):
    pid, _ = _project(ctx, a)
    return {"revisions": api.list_revisions_api(ctx.root, pid)}


def h_rev_get(ctx, a):
    pid, _ = _project(ctx, a)
    return {"revision": api.get_revision_api(ctx.root, pid, str(a.get("revisionId") or ""))}


def h_styles(ctx, a): return {"styles": api.list_styles(ctx.root), "showcases": api.style_showcases(ctx.root)}
def h_recipes(ctx, a): return {"recipes": api.list_recipes(ctx.root)}
def h_refs(ctx, a): return api.list_references_and_examples(ctx.root)


def h_media(ctx, a):
    return api.list_media(ctx.root, query=str(a.get("query") or ""), media_type=str(a.get("type") or ""),
                          license_filter=str(a.get("license") or ""))


def h_compat(ctx, a): return api.check_compat_api(ctx.root, a["recipeId"], a["targetStyle"])
def h_mix(ctx, a): return api.check_mix_api(ctx.root, a["primaryStyle"], a["borrowStyle"], a.get("aspect") or "motion")


def h_triage(ctx, a):
    pid = _project(ctx, a)[0] if a.get("projectId") else ctx.scope_project
    return api.triage_feedback_api(ctx.root, pid)


def h_providers(ctx, a):
    pid = _project(ctx, a)[0] if a.get("projectId") else None
    return api.get_acquire_providers(ctx.root, project_id=pid)


def h_acquire(ctx, a):
    provider = str(a.get("provider") or "local")
    if provider != "local":
        if not a.get("projectId"):
            raise OpError("PERMISSION_DENIED", f"{provider} 会联网或产生费用，须指定项目并在其 project.json permissions 中授权", 403)
        _, proj = _project(ctx, a)
        perms = (json.loads((proj / "project.json").read_text(encoding="utf-8")).get("permissions") or {})
        need = ("paidGeneration",) if provider in ("image-generation", "video-generation") else ("network", "publicAssetSearch")
        missing = [k for k in need if not perms.get(k)]
        if missing:
            raise OpError("PERMISSION_DENIED", f"项目未授权 {'、'.join(missing)}，不能调用 {provider}", 403)
    elif a.get("projectId"):
        _project(ctx, a)
    return api.acquire_search_api(ctx.root, dict(a))


def h_style_candidate(ctx, a): return api.create_style_candidate(ctx.root, dict(a))


def h_media_ingest(ctx, a):
    src = _import_source(ctx, str(a.get("path") or ""))
    aid = str(a.get("assetId") or src.stem)
    if any((ctx.root / "media").rglob(f"{aid}.meta.json")):
        raise OpError("ALREADY_EXISTS", f"素材 {aid} 已在库中，不能覆盖；请换一个 assetId", 409)
    return api.upload_and_ingest_media(
        ctx.root, filename=src.name, data=src.read_bytes(), asset_id=aid,
        license_str=str(a.get("license") or "unverified"), source_label=str(a.get("sourceLabel") or "agent-import"),
        tags=[str(t) for t in a.get("tags") or []], notes=a.get("notes"), convert_cfr_fps=a.get("cfrFps"))


def _ref_dir(ctx: Ctx, ref_id: str) -> Path:
    try:
        api.validate_ident(ref_id, "refId")
    except api.WorkbenchError as exc:
        raise OpError(exc.code, exc.message, exc.status) from exc
    return ctx.root / "references" / ref_id


def h_ref_import(ctx, a):
    ref = _ref_dir(ctx, str(a.get("refId") or ""))
    if ref.exists():
        raise OpError("ALREADY_EXISTS", f"参考档案 {ref.name} 已存在，不能覆盖；请换一个 refId", 409)
    src = _import_source(ctx, str(a.get("path") or ""))
    if src.parts[len(ctx.root.resolve().parts)] != "inbox":
        raise OpError("PATH_FORBIDDEN", "参考原片只能从 inbox/ 导入（导入后原文件会移入档案）", 403)
    from tools import ref_import
    return _result(ref_import.import_ref(src, ref, a.get("note"), str(a.get("usage") or "参考学习")))


def h_ref_analyze(ctx, a):
    ref = _ref_dir(ctx, str(a.get("refId") or ""))
    if not (ref / "source").is_dir():
        raise OpError("REF_NOT_FOUND", f"参考档案不存在或没有原片：{ref.name}", 404)
    cmd = [sys.executable, str(ctx.root / "tools" / "ref_analyze.py"), "--ref", str(ref)]
    if a.get("steps"):
        cmd += ["--steps", ",".join(a["steps"])]
    if a.get("force"):
        cmd.append("--force")
    job = ctx.jobs().start_command("reference_analyze", None, cmd, timeout_sec=3600.0, write=False,
                                   extra={"refId": ref.name})
    return _tag_job(ctx, job)


def h_libs(ctx, a):
    pid, proj = _project(ctx, a)
    cmd = [sys.executable, str(ctx.root / "tools" / "studio.py"), "libs", "--project", str(proj)]
    return _tag_job(ctx, ctx.jobs().start_command("libs", pid, cmd, timeout_sec=300.0))


def h_toolbox_run(ctx, a):
    pid, _ = _project(ctx, a)
    params = {k: v for k, v in a.items() if k != "projectId"}
    return _tag_job(ctx, ctx.jobs().start_job("toolbox_run", project_id=pid, params=params))


def h_job_list(ctx, a):
    rows = ctx.jobs().list_jobs()
    if ctx.scope_project:
        rows = [j for j in rows if j.get("projectId") == ctx.scope_project]
    return {"jobs": [_public_job(j) for j in rows]}


def _job_visible(ctx: Ctx, job_id: str) -> dict[str, Any]:
    try:
        job = ctx.jobs().get_job(str(job_id))
    except api.WorkbenchError as exc:
        raise OpError(exc.code, exc.message, exc.status) from exc
    if ctx.scope_project and job.get("projectId") != ctx.scope_project:
        raise OpError("SCOPE_DENIED", "不能查看其他项目的任务", 403)
    return job


def h_job_get(ctx, a):
    job = _job_visible(ctx, a["jobId"])
    wait = float(a.get("waitSec") or 0)
    if wait > 0 and job.get("status") == "running":
        job = wait_job(ctx, job["id"], timeout=wait, poll=0.5)
    tail = int(a.get("logTail") or 4000)
    return _public_job(job) | {"logs": (job.get("logs") or "")[-tail:]}


def h_job_cancel(ctx, a):
    job = _job_visible(ctx, a["jobId"])
    if job.get("requestedBy") not in (ctx.caller,) and ctx.caller != "test":
        raise OpError("NOT_YOUR_JOB", f"只能取消由 {ctx.caller} 发起的任务；该任务由 {job.get('requestedBy') or '工作台用户'} 发起", 403)
    return _public_job(ctx.jobs().cancel_job(job["id"]))


# ---------------------------------------------------------------- 登记表
J = "/api/jobs"
PP = r"/api/projects/([^/]+)"
_JOB_PROJECT_OPS: list[tuple[str, str, str, dict[str, Any], tuple[str, ...]]] = [
    # (op id, 工作台 job action, 说明, 额外参数 schema, 透传参数名)
    ("project.plan", "plan", "时间轴规划与 emit_timing（含缓存命中）", {"force": S_BOOL}, ("force",)),
    ("project.assemble", "assemble", "按分镜装配配方参数，生成可渲染工程", {}, ()),
    ("project.preview", "preview", "生成预览快照", {}, ()),
    ("project.check", "check", "渲染前检查（引擎检查 + 安全区 + 对比度等门禁）", {}, ()),
    ("project.render", "render", "门禁渲染并自动成片终检，产出新版本", {"changes": S_STR}, ("changes",)),
    ("project.revise", "revise", "局部修订并传播缓存失效（回到 revising）",
     {"kind": {"enum": ["scene_text", "shot_asset", "duration_or_audio", "style_tokens"]}, "sceneId": S_STR,
      "shotId": S_STR, "reason": S_STR, "execute": S_BOOL}, ("kind", "sceneId", "shotId", "reason", "execute")),
    ("project.tts_preview", "tts_preview", "用本机语音生成占位配音（仅预览，非正式配音）",
     {"voice": S_STR, "rate": S_INT}, ("voice", "rate")),
    ("project.tts_local", "tts_local",
     "本机中文 AI 配音（默认 CosyVoice3，带语气指令或换音色时用 Qwen3-TTS，离线、可商用授权、不克隆真人）：按句合成、语速调到目标字/秒、"
     "读音词表 inputs/pronounce.json、逐句回听字错率；产出 inputs/voice-tts.wav + voice-tts.json，之后再 align_audio",
     {"engine": {"enum": ["qwen3-tts", "cosyvoice3"]}, "voice": S_STR, "rate": {"type": "number", "minimum": 3.0, "maximum": 6.5},
      "instruct": S_STR}, ("engine", "voice", "rate", "instruct")),
    ("project.voice_prepare", "voice_prepare",
     "用户上传配音一步到位：派生响度归一版 inputs/voice-norm.wav（原件不改）并与脚本回听核对，对不上报 SCRIPT_MISMATCH",
     {}, ()),
    ("project.align_audio", "align_audio", "配音与脚本强制对齐，输出词级时间戳",
     {"engine": {"enum": ["funasr", "whisperx", "hf-transcribe"]}}, ("engine",)),
    ("project.audio_mix", "audio_mix", "按 sfxCues 混音并响度归一", {}, ()),
    ("project.first_cut", "first_cut", "从脚本一键到首版（可指定截止阶段）",
     {"autoTts": S_BOOL, "autoDraft": S_BOOL, "overwriteStoryboard": S_BOOL,
      "alignEngine": {"enum": ["funasr", "whisperx", "hf-transcribe"]},
      "stopAfter": {"enum": ["plan", "assemble", "preview", "check", "render"]}, "changes": S_STR},
     ("autoTts", "autoDraft", "overwriteStoryboard", "alignEngine", "stopAfter", "changes")),
    ("project.compare_variants", "compare_variants", "与另一个项目做并排/盲序对照",
     {"otherProjectId": S_PID, "blind": S_BOOL, "seed": S_INT}, ("otherProjectId", "blind", "seed")),
    ("project.export_animatic", "export_animatic", "导出动态分镜 MP4，按镜头复用预演缓存。可传 project.animatic 的 revision 防止错版。route=cinema 试拍三维副本，可附 revision 和 studio 光位、机位、逐镜 lenses、完整道具清单（props 键为从 0 起的镜头下标），quality=hd 长边 1920",
     {"aspect": {"enum": ["original", *api.animatic.FORMATS]}, "revision": S_STR, "route":{"enum":["cinema"]},
      "studio":_obj({"lenses":{"type":"object","additionalProperties":{"type":"object"}}, "scenes":{"type":"object","additionalProperties":{"type":"object"}}, "light":{"enum":list(api.animatic.cinema.LIGHTS)}, "view":{"enum":list(api.animatic.cinema.VIEWS)},
                     "props":{"type":"object","additionalProperties":{"enum":list(api.animatic.cinema.SETS)}}}),
      "quality":{"enum":["preview","hd"]}}, ("aspect", "revision","route","quality","studio")),
    ("project.draft_scene_preview", "draft_scene_preview", "对选中 Scene/Shot 抽 3 帧拼草稿预览图",
     {"sceneId": S_STR, "shotId": S_STR}, ("sceneId", "shotId")),
    ("project.export_static_review", "export_static_review", "生成离线静态审核页", {}, ()),
    ("project.export_html_package", "html_package",
     "把某个版本导出为双击即播的单文件 HTML 作品包（字体子集化、音频内嵌、离线；验证与源工程逐幕一致、零外部请求），"
     "登记到该版本的 packages；仅 html-director / hyperframes；工程改过须先渲新版本（VARIANT_STALE）",
     {"version": S_VER, "fullFonts": S_BOOL}, ("version", "fullFonts")),
]


def _edit_ops():
    from tools import edit, edit_locate
    rest = (("POST", r"/api/projects/([^/]+)/edit/([a-z]+)"),)
    rev = {"revision": S_INT}
    batch = {**rev, "note": S_STR, "scope": _obj({"start": S_INT, "end": S_INT}, ("start", "end")), "operations": {"type":"array", "minItems":1,"items":_obj({"op":{"enum":["add","move","trim","split","update","delete","rippleDelete","track","rangeGain","rangeVisual","detachAudio","linkAudio","unlinkAudio","moveLinked","splitCaption","mergeCaption","captions","upgradeCanvas"]}},("op",),True)}}
    def handle(action):
        def run(ctx, args):
            pid, _ = _project(ctx, args)
            if action == 'usage' and ctx.scope_project:
                args = {**args, 'currentOnly': True}
            if action == "upload":
                f = _import_source(ctx, args["path"])
                if f.stat().st_size > api.MAX_UPLOAD_BYTES:
                    raise OpError("UPLOAD_SIZE", "超出上传限制")
                return edit.upload(ctx.root, pid, f.name, f.read_bytes(),
                                   **{k: args[k] for k in ("source", "purpose", "license", "tags") if k in args})
            jobs = ctx.jobs() if action in ("render", "preview", "separate", "variant") else None
            result = edit.dispatch(ctx.root, pid, action, args, jobs=jobs)
            return _tag_job(ctx, result) if jobs else result
        return run
    for action, label, params, required in [
        ("get", "读取剪辑工程，可按修订号查询", {"since": S_INT, "target": S_INT}, ()),
        ("open", "建立共享剪辑工程", {}, ()),
        ("selection", "读取剪辑选区 [start, end) 的片段、关键帧、锁定和相邻转场，可核对修订号",
         {**rev, "start": S_INT, "end": S_INT}, ("start", "end")),
        ("inspect", "检查指定帧的图层", {"frame": S_INT}, ("frame",)),
        ("locate", "把某版成片的质检问题对应到当前剪辑片段，已移动或删除时说明。不带 kind 时换算播放位置，back 为 true 表示从剪辑台换回成片",
         {"version": S_STR, "frame": S_INT, "back": {"type": "boolean"}, "kind": {"enum": sorted(edit_locate.SOUND | edit_locate.PICTURE)}}, ("frame",)),
        ("issues", "列出当前修订上次导出时拦下的文字越界和遮挡", {}, ()),
        ("effects", "查看内置效果和共享预设", {}, ()),
        ("publish", "新增可复用的共享剪辑效果组合", {"name":S_STR,"patch":_obj({},(),True)}, ("name","patch")),
        ("assets", "列出项目和共享素材", {}, ()),
        ("usage", "按素材 ID 核对项目、当前片段与已校验的导出版本", {"assetId": S_STR, "currentOnly":{"type":"boolean"}}, ("assetId",)),
        ("storage", "统计原件、代理与剪辑缓存占用", {}, ()),
        ("relinkcheck", "按登记摘要查找 inputs 内可恢复的缺失素材", rev, ("revision",)),
        ("relink", "按预检结果批量补回缺失导入件，保留原授权", {**rev, "items": {"type": "array", "minItems": 1,
            "items": _obj({k: S_STR for k in ("src", "candidate", "sha256", "status")}, ("src", "candidate", "sha256", "status"))}}, ("revision", "items")),
        ("media", "读取素材信息，生成缩略图、波形或代理", {"src": S_STR, "mode": {"enum": ["info", "strip", "wave", "proxy", "thumbnail"]}}, ("src", "mode")),
        ("upload", "导入剪辑素材，登记来源、用途和许可。默认待确认，不代填批准记录",
         {"path": S_STR, "source": S_STR, "purpose": S_STR, "tags": S_STR, "license": {"enum": list(edit.media.UPLOAD_LICENSES)}}, ("path",)),
        ("plan", "只读预演 AI 剪辑，列出受影响片段、高影响改动与回退修订", batch, ("revision", "operations")),
        ("apply", "原子提交一批整数帧剪辑操作，格式见 specs/edit.md", batch, ("revision", "operations")),
        ("diff", "对比指定剪辑修订与上一版的字段", {"target": S_INT}, ("target",)),
        ("history", "查看剪辑修订和受影响区间", {}, ()),
        ("markers", "增改或删除时间线标记，随工程保存，不增加修订，不影响成片。现有标记见 edit.get 的 markers",
         {"set": {"type": "array", "items": _obj({"frame": S_INT, "name": S_STR}, ("frame", "name"))},
          "remove": {"type": "array", "items": S_INT}}, ()),
        ("restore", "将历史剪辑恢复为新修订", {**rev, "target": S_INT}, ("revision", "target")),
        ("undo", "撤销一批操作", rev, ("revision",)),
        ("redo", "重做一批操作", rev, ("revision",)),
        ("preview", "试渲染帧区间，含起始帧，不含结束帧", {**rev, "start": S_INT, "end": S_INT}, ("revision",)),
        ("separate", "分离 Remotion 场景和已声明字幕", rev, ("revision",)),
        ("render", "从当前剪辑修订生成待审新版本", rev, ("revision",)),
        ("variant", "从剪辑台导出的某一版另存无字幕版或无配音版，登记在该版本下，不占新版本号；字幕或配音无法干净去除时拒绝",
         {"version": S_STR, "kind": {"enum": ["no-subtitle", "no-voice"]}}, ("version", "kind")),
        ("clone", "复制剪辑工程继续制作", {"newProjectId": S_PID, "title": S_STR}, ("newProjectId",)),
    ]:
        yield Op("edit." + action, label, _obj({"projectId": S_PID, **params}, ("projectId", *required)),
                 "read" if action in ("get", "inspect", "locate", "issues", "selection", "plan", "diff", "assets", "usage", "storage", "relinkcheck", "history", "effects") else "library-add" if action=="publish" else "project", handle(action),
                 long=action in ("preview", "render", "separate", "variant"), rest=rest)


def _research_ops() -> list[Op]:
    """S34 我的研究室。Agent 能领取、交回和取用；核对、归档、删除、停止授权只属于用户。"""
    from tools import look_front, look_trials, research, research_compile, research_review, research_tasks as rt
    R, L = (("POST", "/api/research/([a-z]+)"),), (("POST", "/api/looks/([a-z]+)"),)
    fid = {"type": "string", "pattern": f"^({look_front.FID.pattern})$", "description": "专题 FT-… 或批次 FB-…"}
    sid = {"type": "string", "pattern": r"^RS-\d{8}-\d{2,4}$", "description": "收录编号"}
    tid = {"type": "string", "pattern": r"^RT-\d{8}-\d{2,4}$", "description": "任务编号"}
    lease = {"type": "string", "maxLength": 100, "description": "领取时拿到的凭证"}
    key = {"type": "string", "pattern": r"^[A-Za-z0-9_-]{8,80}$", "description": "自己起一个；重试时用同一个，不会重复"}

    def h_capture(ctx, a):
        rows = []
        for f in a.get("files") or []:
            p = _import_source(ctx, f)
            with p.open("rb") as fp:
                rows.append({"uploadId": research.upload(ctx.root, fp, p.stat().st_size, p.name)["uploadId"]})
        rows += [{"url": u} for u in a.get("links") or []] + [{"text": t} for t in a.get("texts") or []]
        return research.capture(ctx.root, {k: a[k] for k in ("requestKey", "title", "intent", "exclude", "targets", "focus", "duplicate", "sourceId") if k in a} | {"inputs": rows}, by="agent")

    def h_trial(ctx, a):
        ids = []
        for f in a["files"]:
            p = _import_source(ctx, f)
            with p.open("rb") as fp:
                ids.append(research.upload(ctx.root, fp, p.stat().st_size, p.name)["uploadId"])
        row = look_trials.add(ctx.root, {**{k: a[k] for k in ("requestKey", "ref", "rules", "target", "kind", "topic", "text", "tool", "retryOf", "hard", "note", "source", "prompt") if k in a}, "files": ids}, by="agent")
        if a.get("check"):
            row = look_trials.review(ctx.root, row["id"], a["check"], by="agent")
        return {"trialId": row["id"], "checks": row["checks"], "aiReview": row["aiReview"], "states": look_trials.brief(ctx.root, row["base"], row["sha"]), "next": "等用户在工作台看过、逐条核对"}

    def h_get(ctx, a):
        d = research_review.detail(ctx.root, a["sourceId"])
        out = {k: d[k] for k in ("id", "title", "intent", "exclude", "next", "usable", "names", "note", "cards")} | {"trials": look_trials.brief(ctx.root, a["sourceId"])}
        return out | ({"output": research_compile.output(ctx.root, a["sourceId"], a["target"], a.get("rules"), a.get("subject", ""))} if a.get("target") else {})

    return [
        Op("research.inbox", "用户收录后等着分析的灵感：多少条可领、哪些缺材料或没成", NONE, "read", lambda ctx, a: rt.inbox(ctx.root) | {"front": look_front.waiting(ctx.root)}, rest=(("GET", "/api/research"),)),
        Op("research.claim", "领取待分析的灵感，一次最多 5 条。返回用户原话、选区、素材位置和写法要求。领取后素材会进入你所用的模型，只在用户说「处理灵感待办」时用",
           _obj({"limit": {"type": "integer", "minimum": 1, "maximum": rt.MAX_CLAIM}, "ids": {"type": "array", "items": S_STR, "description": "只领这几条，写收录编号或任务编号"}, "agent": {"type": "string", "maxLength": 40, "description": "你是谁，如 Claude Code"}}),
           "library-add", lambda ctx, a: rt.claim(ctx.root, a.get("agent", "agent"), a.get("limit", rt.MAX_CLAIM), a.get("ids"))),
        Op("research.renew", "还在分析就续期，每 5 分钟一次。15 分钟没有回音会被收回", _obj({"taskId": tid, "lease": lease}, ("taskId", "lease")), "library-add", lambda ctx, a: rt.renew(ctx.root, a["taskId"], a["lease"])),
        Op("research.submit", "交回分析结果（research/1），逐条校验、逐条出结果。材料不够就交 needs_input。交回后等用户核对，你不能代为确认",
           _obj({"items": {"type": "array", "minItems": 1, "maxItems": rt.MAX_CLAIM, "items": _obj({"taskId": tid, "lease": lease, "requestKey": key, "result": {"type": "object"}}, ("taskId", "lease", "requestKey", "result"))}}, ("items",)),
           "library-add", lambda ctx, a: {"results": rt.submit_many(ctx.root, a["items"])}),
        Op("research.fail", "做不了时说明原因：临时出错会自动重排，其他情况等用户处理",
           _obj({"taskId": tid, "lease": lease, "code": {"enum": list(rt.CODES)}, "reason": {"type": "string", "minLength": 1, "maxLength": 300}}, ("taskId", "lease", "code", "reason")), "library-add",
           lambda ctx, a: rt.fail(ctx.root, a["taskId"], a["lease"], a["code"], a["reason"])),
        Op("research.search", "找用户确认过、能直接借用的个人规则。可以用用户自己的话搜", _obj({"query": S_STR}), "read", lambda ctx, a: {"items": research_review.find(ctx.root, a.get("query", ""))}, rest=(("GET", "/api/research"),)),
        Op("research.get", "一条收录的原话、已确认的规则和证据；带 target 时同时给出可直接用的要求",
           _obj({"sourceId": sid, "target": {"enum": [*research.TARGETS, "terms"]}, "rules": {"type": "array", "items": S_STR}, "subject": {"type": "string", "maxLength": 2000}}, ("sourceId",)), "read", h_get,
           rest=(("GET", "/api/research/(RS-[0-9]{8}-[0-9]{2,4})"), ("GET", "/research/media/(RS-[0-9]{8}-[0-9]{2,4})/r([0-9]{1,4})/(i[0-9]{1,3})/(file|poster|play)"), ("GET", "/research/run/(RS-[0-9]{8}-[0-9]{2,4})/r([0-9]{1,4})/(i[0-9]{1,3})\\.html"))),
        Op("research.capture", "用户在对话里说「把这个存进研究室」时用：收录 inbox/ 或作品目录里的文件、链接或一段话，原话照抄进 intent",
           _obj({"requestKey": key, "files": {"type": "array", "maxItems": 20, "items": S_STR}, "links": {"type": "array", "maxItems": 20, "items": S_STR}, "texts": {"type": "array", "maxItems": 20, "items": S_STR}, "title": S_STR,
                 "intent": {"type": "string", "maxLength": 4000}, "exclude": {"type": "array", "items": S_STR}, "targets": {"type": "array", "items": {"enum": list(research.TARGETS)}}, "focus": {"type": "array", "items": {"type": "object"}},
                 "duplicate": {"enum": ["link", "version", "separate"]}, "sourceId": sid}, ("requestKey",)), "library-add", h_capture, rest=(*R, ("PUT", "/api/research/upload"))),
        Op("research.trial", "照用户的规则或目录里的做法做出东西后，把成品交回来核对。写清工具和版本、用的是原题材还是换了题材；重做另交一次并带 retryOf。可以附你自己的逐条核对，但只有用户看过才算已验证",
           _obj({"requestKey": key, "ref": {"type": "string", "maxLength": 60, "description": "规则编号，如 RS-20261225-01@2 或 V01-02"}, "rules": {"type": "array", "items": S_STR}, "target": {"enum": [t for t in research.TARGETS if t != "general"]},
                 "kind": {"enum": list(look_trials.KINDS), "description": "same 用原来的题材，swap 换了题材"}, "topic": {"type": "string", "minLength": 1, "maxLength": 200}, "text": {"type": "string", "maxLength": 1000, "description": "画面里的文字"},
                 "tool": _obj({"name": S_STR, "version": S_STR, "params": S_STR, "seed": S_STR}, ("name",)), "files": {"type": "array", "minItems": 1, "maxItems": look_trials.MAX_FILES, "items": S_STR, "description": "inbox/ 或作品目录里的成品"},
                 "retryOf": {"type": "string", "pattern": look_trials.TID.pattern}, "hard": {"type": "array", "items": S_STR, "description": "这次还必须守住的条件"}, "note": S_STR, "source": S_STR, "prompt": {"type": "string", "maxLength": 8000},
                 "check": _obj({"results": {"type": "object", "description": "逐条结果，键是 checks 的 id（c1、x1、h1…），值为 pass、fail 或 unsure"}, "fails": {"type": "array", "items": _obj({"kind": {"enum": list(look_trials.FAILS)}, "where": S_STR}, ("kind",))}, "note": S_STR}, ("results",))},
                ("requestKey", "ref", "target", "kind", "topic", "tool", "files")), "library-add", h_trial, rest=(*R, ("GET", "/research/trials/(TR-[0-9]{8}-[0-9]{2,4})/(i[0-9]{1,3})/(file|poster|play)"))),
        Op("front.get", "前沿研究：不带 id 列出全部专题和用户的批次；带 id 看一个的作品、每步进度、共性判断和还缺什么；view 写 heat 看可比的热度",
           _obj({"id": fid, "view": {"enum": ["heat", "picks"]}, "group": S_STR}), "read", lambda ctx, a: look_front.act(ctx.root, {**a, "do": a.get("view") or ("get" if a.get("id") else "list")}), rest=L),
        Op("front.add", "新建一个研究批次，或给已有批次加链接。一行一件：链接 | 标题 | 作者 | 发布日期 | 原作链接。同一件作品的转载会自动合并，不确定的留给用户认定",
           _obj({"id": fid, "title": S_STR, "text": {"type": "string", "maxLength": 40000}, "range": S_STR, "from": S_STR, "to": S_STR, "target": {"type": "integer", "minimum": 1, "maximum": look_front.MAX_WORKS}, "access": {"enum": list(look_front.ACCESS)}}, ("text",)),
           "library-add", lambda ctx, a: look_front.act(ctx.root, {**a, "do": "paste" if a.get("id") else "create"}, by="agent"), rest=L),
        Op("front.fill", "把核对和拆解写回用户的批次。看不到的数字写 null，不写 0；没看过画面写 seen: text；趋势和精选由系统按证据判，填不了",
           _obj({"id": fid, "works": {"type": "array", "maxItems": look_front.MAX_WORKS, "items": _obj({
                     "id": {"type": "string", "pattern": r"^w\d{1,3}$"}, "title": S_STR, "author": S_STR, "published": {"type": "string", "description": "2026-12-25，只知道年月就写到年月"}, "dateOf": {"type": "string", "description": "这个日期是哪天，如“作者发帖那天”"},
                     "access": {"enum": ["ok", "blocked", "gone"]}, "block": {"type": "string", "description": "打不开的原因"}, "picked": {"type": "boolean"}, "seen": {"enum": list(look_front.SEEN)}, "say": {"type": "string", "description": "一两句：看到了什么"},
                     "take": {"type": "string", "description": "一句：借哪一点"}, "limits": S_STR, "like": {"type": "string", "description": "本库里近似的样例编号，当配图"}, "likeSay": S_STR,
                     "heat": {"type": "array", "items": _obj({"url": S_STR, "metric": {"enum": list(look_front.METRICS)}, "value": {"type": ["integer", "null"]}, "at": S_STR, "window": S_STR, "basis": S_STR}, ("metric", "value", "basis"))},
                     "review": {"type": "object", "description": f"scores 和 why 各五项：{'、'.join(f'{k} {n}' for k, n in look_front.SCORES.items())}，每项 0 到 2 分"}}, ("id",))},
                 "claims": {"type": "array", "items": _obj({"text": S_STR, "points": {"type": "object", "description": "作品编号 → 在它里面具体看到什么"}, "against": {"type": "array", "items": _obj({"work": S_STR, "why": S_STR}, ("work", "why"))}, "note": S_STR}, ("text", "points"))},
                 "answers": {"type": "object", "description": f"四问：{'、'.join(f'{k} {n}' for k, n in look_front.ASKS.items())}。每问一组 {{text, works, refs, ask}}，ask 是可以直接复制给 AI 的要求"}}, ("id",)),
           "library-add", lambda ctx, a: look_front.act(ctx.root, {**a, "do": "fill"}, by="agent"), rest=L),
        Op("research.review", "核对分析、保存为可复用、退回、改原话和选区、重试、归档、删除、停止授权，导出离线包和导入结果", NONE, "human", None, rest=(*R, ("GET", "/research/packs/(PK-[0-9]{8}-[0-9]{2,4})\\.zip")),
           human_reason="哪些算学对了、哪些素材能给谁看，由用户决定；Agent 用 research.submit 交回待核对的结果"),
    ]


def _look_ops() -> list[Op]:
    """S30 风格与动效库。收藏、编辑、采纳建议和看片判断只属于用户；Agent 能查、能推荐、能提建议、能读和应用。"""
    from tools import look_api, look_atlas, look_audit, look_catalog, look_library, look_like, look_prompts, look_recommend, look_resolve, look_rules, look_taste, look_taxonomy, look_works, open_source
    L, P = (("POST", "/api/looks/([a-z]+)"),), (("POST", PP + "/look/([a-z]+)"),)
    aid = {"type": "string", "pattern": r"^[SENT]\d{3,5}$", "description": "资产编号，如 S203、E024"}
    ref = {"type": "string", "pattern": r"^[SEN]\d{3,5}(@\d+)?$"}
    dims = {"enum": list(look_library.DIMS)}
    wid, oid = {"type": "string", "pattern": f"^{look_works.WID.pattern}$"}, {"type": "string", "pattern": f"^{open_source.OID.pattern}$"}
    scope = {**_obj({"level": {"enum": list(look_resolve.LEVELS)}, "sceneId": S_STR, "shotId": S_STR, "start": S_INT, "end": S_INT}, ("level",)),
             "description": "整部 project / 一幕 scene / 镜头 shot / 时间段 range（整数帧，不含末帧）"}
    selection = {**_obj({
        "entries": {"type": "array", "maxItems": 40, "items": _obj({
            "scope": scope, "style": ref, "effect": ref, "params": {"type": "object"},
            "borrow": {"type": "array", "items": _obj({"asset": ref, "dims": {"type": "array", "items": dims, "minItems": 1}, "notes": {"type": "object", "description": "维度 → 具体要借的那句话，写了就以它为准"}}, ("asset", "dims"))},
            "rules": {"type": "array", "maxItems": 20, "description": "单独借用的做法：目录条目（V01-02）用户在研究室确认过的规则（RS-…@2，rules 写规则编号）、用户看图选出的特征（SEE-…）或专业词条（W0001）。不同维度的词条可以一起用",
                      "items": _obj({"ref": {"type": "string", "pattern": "^(" + re.sub(r"\?P<\w+>", "?:", look_rules.REF.pattern) + ")$"}, "rules": {"type": "array", "items": S_STR}}, ("ref",))}}, extra=True)},
        "exclude": {"type": "array", "maxItems": 20, "items": {"type": "string", "maxLength": 80}, "description": "这次不要什么，如 翻页、黑底"},
        "locks": {"type": "array", "items": _obj({"dim": {"enum": list(look_resolve.LOCKS)}, "asset": ref, "note": S_STR}, ("dim",))},
        "note": {"type": "string", "maxLength": 400}}, ("entries",)),
        "description": "主风格 + 借用维度 + 动效 + 锁定。优先级：锁定 > 时间段 > 镜头 > 幕 > 整部"}
    intent = {**_obj({k: {"type": "array", "items": {"enum": list(v)}} for k, v in (
        ("contents", look_recommend.CONTENTS), ("moods", look_recommend.MOODS), ("subjects", look_recommend.SUBJECTS), ("avoidSubjects", look_recommend.SUBJECTS), ("keep", look_recommend.KEEP), ("avoid", look_recommend.CONCEPTS))}
        | {"avoidFeel": {"type": "array", "items": S_STR}, "aspect": S_STR}),
        "description": "你对用户意图的理解；不填则用本地规则从 text 里识别"}

    def lib_op(action):
        return lambda ctx, a: look_api.act(ctx.root, action, a, by="agent")

    def proj_op(action):
        def run(ctx, a):
            pid, _ = _project(ctx, a)
            return look_api.project_act(ctx.root, pid, action, a, by="agent")
        return run

    def h_search(ctx, a):
        note: dict[str, Any] = {}
        rows = look_recommend.search(ctx.root, a.get("query", ""), **{k: a.get(k, "") for k in ("kind", "category", "mood", "content", "tech", "library")}, report=note)
        return {"total": len(rows), "items": rows[:a.get("limit", 20)], "unmarked": note["unknown"], "entries": look_catalog.find(ctx.root, a.get("query", "")), "terms": look_atlas.find(ctx.root, a.get("query", "")), "oldNames": look_catalog.history(ctx.root, a.get("query", ""))}

    def h_entry(ctx, a):
        e = look_catalog.entry(ctx.root, a["entryId"])
        from tools import look_trials
        return {**e, "trials": look_trials.brief(ctx.root, a["entryId"]), "prompt": look_catalog.prompt(ctx.root, a["entryId"], a.get("task", ""), a.get("target", "general"))["text"]}

    pid = {"projectId": S_PID}
    return [
        Op("library.search", "检索创作灵感库：编号直达，或按名称、日常说法、专业库、气质、内容、技术查。写“不翻页”会排除翻页",
           _obj({"query": S_STR, "kind": {"enum": list(look_library.KINDS)}, "category": S_STR, "mood": {"enum": list(look_recommend.MOODS)},
                 "content": {"enum": list(look_recommend.CONTENTS)}, "tech": S_STR, "library": {"enum": [x["code"] for x in look_taxonomy.load(look_library.ROOT)["libs"]], "description": "专业库代码，如 M03 转场、C02 运镜"}, "limit": {"type": "integer", "minimum": 1, "maximum": 100}}),
           "read", h_search, rest=(("GET", "/api/looks"),)),
        Op("library.get", "一条资产的完整规格、样片参数、完成状态、相关资产与历史", _obj({"id": aid, "revision": S_INT}, ("id",)), "read",
           lambda ctx, a: look_api.detail(ctx.root, a["id"], a.get("revision")), rest=(("GET", "/api/looks/([SENT][0-9]{3,5})"),
           ("GET", "/looks/(stage|code)/([SENT][0-9]{3,5}(?:-[2-9])?)\\.html"))),
        Op("library.entry", "目录里一个条目的方法、怎么认、对应的样例和可复制要求。编号如 M01-02；没有样例会写明",
           _obj({"entryId": {"type": "string", "pattern": f"^(?:{look_catalog.ENTRY_RE.pattern})$"}, "task": {"type": "string", "maxLength": 2000}, "target": {"enum": list(look_catalog.TARGETS), "description": "要求写给谁用：通用、生图、视频、网页或代码、剪辑"}}, ("entryId",)), "read", h_entry, rest=L),
        Op("library.atlas", "专业词条图谱：支持全部 18 域（field，如 01–18）。按名称、别名、特征查（query），或看一个词条（id，如 W0075）。带 combos 列出组合案例。state 是 raw 的只有名称，没有考据，不要说成确定的特征",
           _obj({"query": {"type": "string", "maxLength": 120}, "id": {"type": "string", "pattern": f"^{look_atlas.WID.pattern}$"}, "field": {"type": "string", "pattern": "^(0[1-9]|1[0-8])$"}, "combos": {"type": "boolean"}}), "read",
           lambda ctx, a: look_atlas.one(ctx.root, a["id"]) if a.get("id") else {**({"combos": look_atlas.view(ctx.root, a.get("field") or "01")["combos"]} if a.get("combos") else {}), "terms": look_atlas.find(ctx.root, a.get("query", ""), field=a.get("field", "")), "status": look_atlas.status(ctx.root, a.get("field", "")), **({"axes": look_atlas.view(ctx.root, a["field"])["axes"]} if a.get("field") else {})}, rest=L),
        Op("library.coverage", "34 个库各有多少条目、多少有样例、多少只有文字", NONE, "read", lambda ctx, a: {"libraries": look_catalog.coverage(ctx.root)}, rest=L),
        Op("library.taste", "用户记下的喜好里现在生效的几条，和被范围更小的说法盖过的几条。只供建议时参考，本次需求和硬要求优先",
           _obj({"projectId": S_PID, "contents": {"type": "array", "items": {"enum": list(look_recommend.CONTENTS)}}}), "read", lambda ctx, a: look_taste.active(ctx.root, a.get("projectId", ""), a.get("contents")), rest=L),
        Op("library.like", "用户明确说了以后都喜欢或都不要什么时，替用户记一条喜好。why 照抄原话；没有明说的不能记，也不能从收藏或使用次数推断。改范围、去掉、清空由用户来做",
           _obj({"items": {"type": "array", "minItems": 1, "maxItems": 20, "items": _obj({"key": {"enum": [d["key"] for d in look_taste.dims(look_library.ROOT)], "description": "哪一处"}, "value": {"type": "string", "description": "；".join(f"{d['key']} {d['name']}：" + "、".join(f"{v['id']}={v['name']}" if v["id"] != v["name"] else v["id"] for v in d["values"]) for d in look_taste.dims(look_library.ROOT))},
                 "sign": {"enum": [1, -1], "description": "1 喜欢，-1 不要"}, "scope": {"enum": list(look_taste.SCOPES), "description": "project 这部作品，scene 这类内容，global 所有作品"}, "target": {"type": "string", "description": "scope 是 project 时写作品编号，是 scene 时写内容类别"}, "why": {"type": "string", "maxLength": 200}}, ("key", "value", "sign", "scope", "why"))}}, ("items",)),
           "library-add", lambda ctx, a: {"items": look_taste.act(ctx.root, {"do": "add", "items": a["items"]}, by="agent")["items"][:len(a["items"])]}, rest=L),
        Op("work.search", "找真实作品：按片名、作者、看点搜，或带 ref（资产或做法编号）看哪些片段用到了它。只能参考，不能放进作品",
           _obj({"query": S_STR, "kind": {"enum": list(look_works.KINDS)}, "ref": S_STR}), "read", lambda ctx, a: {"items": look_works.search(ctx.root, a.get("query", ""), a.get("kind", ""), a.get("ref", ""))}, rest=L),
        Op("work.get", "一件真实作品：片源、热度、值得看的片段（起止秒、看什么、为什么好、对应哪个资产）", _obj({"id": wid}, ("id",)), "read", lambda ctx, a: look_works.view(ctx.root, look_works.get(ctx.root, a["id"])), rest=L),
        Op("work.add", "登记或更新一件真实作品。没看过画面写 seen: text，这时不能写片段和评分；看不到的数字写 null。同一件作品会自动合并",
           _obj({"work": {"type": "object", "description": "title、links[{url}] 必填；author、published、dateOf、seconds、kinds（ai/faceless/edit）、say、take、limits、seen、access、block、heat、clips[{from,to,title,see,why,refs,dims}]"}}, ("work",)),
           "library-add", lambda ctx, a: look_works.save(ctx.root, a["work"]), rest=L),
        Op("library.makers", "喜欢某条资产或某件作品的某一段（WK-0001#c1）时，看库里哪些样片能做出来，附理由。返回空就是现在做不出来",
           _obj({"ref": {"type": "string", "maxLength": 40}, "dims": {"type": "array", "items": dims}, "note": {"type": "string", "maxLength": 400}}, ("ref",)), "read",
           lambda ctx, a: look_like.makers(ctx.root, a["ref"], a.get("dims"), a.get("note", "")), rest=L),
        Op("library.want", "用户说喜欢某处、库里又没有能做出来的样片时，记成缺口，下一批任务先补。note 照抄用户原话",
           _obj({"ref": {"type": "string", "maxLength": 40}, "dims": {"type": "array", "items": dims}, "note": {"type": "string", "maxLength": 400}, "at": {"type": "array", "items": S_NUM, "minItems": 2, "maxItems": 2, "description": "从第几秒到第几秒"}}, ("ref",)),
           "library-add", lambda ctx, a: look_like.want(ctx.root, a), rest=L),
        Op("library.audit", "分类够不够用：用多少件真实作品检验过、完全表达成功几件、哪些缺证据、哪些库只有文字。带 version 时改为重放：发布新目录前看旧引用和旧查询有没有丢",
           _obj({"version": {"type": "string", "maxLength": 12}}), "read",
           lambda ctx, a: look_audit.act(ctx.root, {"do": "replay", **a} if a.get("version") else {}), rest=L),
        Op("library.audit_sample", "记一件检验样本：作品里最多三个可借用的点，各自对应哪些做法条目。看不到原作时写 unjudged 原因",
           _obj({"ref": {"type": "string", "maxLength": 12}, "group": {"enum": list(look_audit.GROUPS)}, "unjudged": S_STR, "points": {"type": "array", "maxItems": 3, "items": {"type": "object"},
                 "description": "每项写 text、evidence（第几秒看到什么）、match（direct 直接对上、combine 几条合起来、forced 勉强、missing 没有）、entries；combine 还要写 how"}}, ("ref", "group")),
           "library-add", lambda ctx, a: look_audit.sample(ctx.root, a), rest=L),
        Op("library.term", "登记新名词：别名 alias、变体 variant、组合 recipe 登记后就能搜到；独立的新做法 entry 要有区别、反例、换题规则、失败条件和两位作者的作品，进提案等用户决定",
           _obj({"name": {"type": "string", "maxLength": 40}, "kind": {"enum": list(look_audit.KINDS)}, "to": {"type": "array", "items": S_STR}, "why": S_STR, "proof": {"type": "object"}, "sources": {"type": "array", "items": S_STR}}, ("name", "kind", "why")),
           "library-add", lambda ctx, a: look_audit.term(ctx.root, a), rest=L),
        Op("work.check", "检查作品库：编号、重复链接、时间码、热度来源", NONE, "read", lambda ctx, a: {"problems": look_works.check(ctx.root)}, rest=L),
        Op("resource.search", "找开源创作资源：按名称、用途搜，可只看授权能用的。等级 0 到 5 由证据算出，4 以上才有能直接用的样片",
           _obj({"query": S_STR, "type": {"enum": list(open_source.TYPES)}, "usable": {"type": "boolean"}, "minLevel": {"type": "integer", "minimum": 0, "maximum": 5}}), "read",
           lambda ctx, a: {"items": open_source.search(ctx.root, a.get("query", ""), a.get("type", ""), bool(a.get("usable")), a.get("minLevel", 0))}, rest=L),
        Op("resource.get", "一条开源资源的授权依据、证据、每个部分到了哪一级和还差什么", _obj({"id": oid}, ("id",)), "read", lambda ctx, a: open_source.view(ctx.root, open_source.load(ctx.root, a["id"])), rest=L),
        Op("resource.add", "登记或更新一条开源资源的来源、用途和授权。授权要写依据的文件和原文；运行和改造的等级要有证据，填不了",
           _obj({"resource": {"type": "object", "description": "url、name、types（A 到 I）必填；commit、use、value、rights[{part,state,what,from}]、safety、deps、limits"}}, ("resource",)), "library-add",
           lambda ctx, a: open_source.save(ctx.root, a["resource"]), rest=L),
        Op("resource.check", "检查开源台账：授权写法、证据文件有没有丢或被改", NONE, "read", lambda ctx, a: {"problems": open_source.check(ctx.root)}, rest=L),
        Op("library.recommend", "按内容、气质和要避开的手法给出三个差异明确的方向，附理由、条件、风险和成本",
           _obj({"text": {"type": "string", "maxLength": 500}, "intent": intent, "projectId": S_PID}), "read", lib_op("recommend"), rest=L),
        Op("library.add", "把用户说的一句灵感收录成新资产（编号自动续编，标为尚未验证）",
           _obj({"text": {"type": "string", "minLength": 1, "maxLength": 4000}, "kind": {"enum": ["style", "effect", "craft"]}}, ("text",)),
           "library-add", lib_op("add"), rest=L),
        Op("library.prompt", "取一条资产的完整提示词：复刻、通用、网页代码、模板、只借维度、变体、避免清单。带上参数和时长会同步写进去",
           _obj({"id": aid, "kind": {"enum": list(look_prompts.KINDS)}, "lang": {"enum": ["zh", "en"]}, "params": {"type": "object"}, "duration": {"type": "number"}, "aspect": {"enum": ["16:9", "9:16", "1:1"]},
                 "dims": {"type": "array", "items": dims}, "variant": S_INT, "demo": S_STR}, ("id",)), "read", lib_op("prompt"), rest=L),
        Op("library.suit", "判断一段内容适不适合某条资产、放在哪一句。本机规则匹配，只作初筛",
           _obj({"id": aid, "text": {"type": "string", "minLength": 4, "maxLength": 4000}}, ("id", "text")), "read", lib_op("suit"), rest=L),
        Op("library.gaps", "风格库的完整度清单：每条有哪种画面、缺哪些内容、哪些要重新分析",
           _obj({"kind": {"enum": list(look_library.KINDS)}}), "read", lib_op("gaps"), rest=L),
        Op("look.clone", "把一条资产的原始模板连同参数复制进作品 assets/look/，得到可离线播放、可逐帧导出的网页。要一模一样时用它，不要凭提示词重做",
           _obj({**pid, "id": aid, "params": {"type": "object"}, "duration": {"type": "number"}, "aspect": {"enum": ["16:9", "9:16", "1:1"]}}, ("projectId", "id")), "project", proj_op("clone"), rest=P),
        Op("library.propose", "对某条资产提修改建议（例如拆解出的规格）。只进待确认，用户采纳后才生效",
           _obj({"id": aid, "patch": {"type": "object"}, "reason": {"type": "string", "minLength": 1, "maxLength": 800}, "evidence": {}}, ("id", "patch", "reason")),
           "library-add", lib_op("propose"), rest=L),
        Op("library.edit", "编辑、恢复、收藏资产，采纳或拒绝建议，批量导入，另存配方和个人变体，改提示词", NONE, "human", None, rest=L,
           human_reason="库里的内容代表用户的审美判断；Agent 用 library.propose 提建议"),
        Op("look.get", "作品当前的风格选择、解析结果、历史与读取回执", _obj(pid, ("projectId",)), "read", proj_op("state"), rest=P),
        Op("look.preview", "试算一份选择：会改什么、保留什么、有何冲突，以及最终指令全文。不写文件",
           _obj({**pid, "selection": selection, "external": S_BOOL}, ("projectId", "selection")), "read", proj_op("preview"), rest=P),
        Op("look.apply", "按用户的明确要求为作品应用风格选择（保存为新一版，可撤销）；有冲突会拒绝",
           _obj({**pid, "selection": selection, "baseRevision": S_INT, "requestKey": {"type": "string", "maxLength": 80, "description": "断网重试时用同一个键，不会重复保存"}}, ("projectId", "selection", "baseRevision")), "project", proj_op("apply"), rest=P),
        Op("look.undo", "撤销最近一次风格选择", _obj({**pid, "baseRevision": S_INT}, ("projectId", "baseRevision")), "project", proj_op("undo"), rest=P),
        Op("look.redo", "恢复刚撤销的风格选择", _obj({**pid, "baseRevision": S_INT}, ("projectId", "baseRevision")), "project", proj_op("redo"), rest=P),
        Op("look.context", "作品的视觉创作指令全文（studio.brief 带 projectId 时已包含）。external=true 给别的工具用：展开编号、附动效源码",
           _obj({**pid, "external": S_BOOL}, ("projectId",)), "read", proj_op("context"), rest=P),
        Op("look.ack", "读完视觉创作指令后的回执：带上 contextSha 和一句准备怎么用。选择变过会拒收",
           _obj({**pid, "contextSha": S_STR, "note": {"type": "string", "minLength": 1, "maxLength": 400}}, ("projectId", "contextSha", "note")), "project", proj_op("ack"), rest=P),
        Op("look.install", "把动效模块复制进作品 assets/look/，返回引用方式",
           _obj({**pid, "effectId": {"type": "string", "pattern": r"^E\d{3,5}$"}}, ("projectId", "effectId")), "project", proj_op("install"), rest=P),
        Op("look.evaluate", "核对成片是否符合选择：客观项给出通过、偏差或无法判断；审美项只列问题等用户看片",
           _obj({**pid, "version": S_VER}, ("projectId",)), "read", proj_op("evaluate"), rest=P),
        Op("look.answer", "看片后填写审美判断", NONE, "human", None, rest=P, human_reason="审美是否达标由看过片子的用户判断，Agent 不得代填"),
    ]


def _build() -> dict[str, Op]:
    ops: list[Op] = [
        # 总览与维护
        Op("studio.brief", "开工上下文包：用户审美红线、风格、素材、引擎与工具、阅读索引、范例、配方的摘要（附原文路径）；"
           "接到视频任务先调它，query 写任务描述可把相关条目排前，projectId 附项目现状",
           _obj({"query": {"type": "string", "maxLength": 2000}, "projectId": S_PID,
                 "focus": {"enum": ["sketch", "revise", "full"]}, "maxChars": {"type": "integer", "minimum": 2000, "maximum": 30000}}),
           "read", h_brief, cli="brief.py"),
        Op("studio.overview", "工作台总览（项目数、待办、近期任务）", NONE, "read", h_overview, rest=(("GET", "/api/overview"),)),
        Op("studio.engines", "可用渲染引擎及其能力", NONE, "read", h_engines, rest=(("GET", "/api/engines"),)),
        Op("studio.benchmark", "S4 效率基准汇总", NONE, "read", h_benchmark, rest=(("GET", "/api/benchmark"),)),
        Op("studio.inbox", "待用户确认的修订与批注", NONE, "read", h_inbox, rest=(("GET", "/api/inbox"),)),
        Op("studio.ledger", "跨项目成本与运行账本", NONE, "read", h_ledger, rest=(("GET", "/api/ledger"),)),
        Op("studio.doctor", "环境与工具链自检（长任务）", NONE, "read", _job_start("doctor", pid_required=False),
           long=True, rest=(("POST", J),), cli="studio.py doctor", job_actions=("doctor",)),
        Op("studio.sync_registry", "重建资产索引（派生文件 index.json / catalog.json）并检查失效路径/重复 ID（长任务）", NONE, "library-add",
           _job_start("sync_registry", pid_required=False), long=True, rest=(("POST", J),), job_actions=("sync_registry",)),
        Op("studio.min_regression", "最小核心回归（长任务）", NONE, "read",
           _job_start("min_regression", pid_required=False), long=True, rest=(("POST", J),), job_actions=("min_regression",)),
        # 项目
        Op("project.list", "列出项目", NONE, "read", h_project_list, rest=(("GET", "/api/projects"),)),
        Op("project.get", "项目详情（配置、导出版本、状态）", P_ONLY, "read", h_project_get, rest=(("GET", PP),)),
        Op("project.pipeline", "项目流水线各步骤状态", P_ONLY, "read", h_pipeline, rest=(("GET", PP + "/pipeline"),)),
        Op("studio.preferences", "读取用户主动保存且启用的审美偏好。传项目编号仅返回适用的偏好。",
           _obj({"projectId": S_PID}), "read", h_preferences, rest=(("GET", "/api/preferences"),)),
        Op("studio.edit_preferences", "保存、暂停、恢复或删除偏好", NONE, "human", None,
           rest=(("POST", "/api/preferences"),), human_reason="只有用户能决定哪些做法可以作为后续创作偏好"),
        Op("project.director_trials","按 project.animatic 的 revision 试拍三种摄影方案，逐镜选择并复核。job.get 返回三版对比、组合稿与选稿报告，不改用户选择",
           _obj({"projectId":S_PID,"revision":S_STR},("projectId","revision")), "project",
           _job_start("director_trials",extra_params=("revision",)),long=True,
           rest=(("POST",J),),job_actions=("director_trials",)),
        Op("project.repair_preview", "用当前工程的美术方向在副本中试修转场，比较解码帧并复核全片。传入分界 frame 只做局部并排试片。不会替用户保存选择",
           _obj({"projectId":S_PID,"revision":S_STR,"route":{"enum":list(api.animatic.art_direction.RENDER_ROUTES)},"frame":S_INT},
                ("projectId","revision","route")), "project",
           _job_start("repair_preview",extra_params=("revision","route","frame")),long=True,
           rest=(("POST",J),),job_actions=("repair_preview",)),
        Op("project.art_frames", "按 project.animatic 的 revision 和绝对帧生成三种美术方向的同帧对照 PNG。可试排主词 focus 和重音绝对帧 landing。route=cinema 单独试拍空间 space、美术 world、道具 prop、光位 light、机位 view 和镜头 lens，不保存选择",
           _obj({"projectId": S_PID, "revision": S_STR, "frame": S_INT, "focus": S_STR, "landing": S_INT,
                 "route":{"enum":["cinema"]}, "prop":{"enum":list(api.animatic.cinema.SETS)},
                 "space":{"enum":list(api.animatic.cinema.scenography.SPACES)},
                 "world":{"enum":list(api.animatic.cinema.WORLDS)}, "lens":{"type":"object"}, "light":{"enum":list(api.animatic.cinema.LIGHTS)},
                 "view":{"enum":list(api.animatic.cinema.VIEWS)}},
                ("projectId", "revision", "frame")), "project", h_art_frames),
        Op("project.choose_art", "记录用户为当前项目选择的美术方向、主词和动作点", NONE, "human", None,
           rest=(("PUT", PP + "/art-direction"),), human_reason="仅用户决定本项目的美术选稿"),
        Op("project.visual_review", "核对成片转场、重复构图、镜头结构与动效位置，定位字幕密度、停留与图层堆叠。只读回看提示",
           _obj({"projectId": S_PID, "version": S_VER}, ("projectId", "version")), "read", h_visual_review,
           rest=(("GET", PP + "/visual-review"),)),
        Op("project.animatic", "读取导演预演时间线、逐镜动作点、衔接建议、用户选稿与声音信息。只有脚本时自动估时，不写入分镜",
           P_ONLY, "read", h_animatic, rest=(("GET", PP + "/animatic"),)),
        Op("project.reframe", "将已登记视频完整保留在指定画幅内，模糊填充留白，生成独立 MP4 副本（长任务）",
           _obj({"projectId": S_PID, "version": S_VER, "aspect": {"enum": list(api.animatic.FORMATS)}},
                ("projectId", "version", "aspect")), "project",
           _job_start("reframe", extra_params=("version", "aspect")), long=True,
           rest=(("POST", J),), job_actions=("reframe",)),
        Op("project.voice_book", "配音历史、逐句回听区间、识别差异和同句相对旧版的时间偏移（毫秒）", P_ONLY,
           "read", h_voice_book, rest=(("GET", PP + "/voice-book"),)),
        Op("project.evidence", "核对当前脚本数字与事实措辞、已登记来源和分镜素材授权缺口，非自动事实核实", P_ONLY,
           "read", h_evidence, rest=(("GET", PP + "/evidence"),)),
        Op("project.cite", "登记或修正一句脚本的来源，先查 project.evidence 取 revision、scriptSha256 和原句 id。仅填写实际依据",
           _obj({"projectId": S_PID, "revision": S_STR, "scriptSha256": S_STR, "lineId": S_STR, "source": S_STR},
                ("projectId", "revision", "scriptSha256", "lineId", "source")), "project", h_cite,
           rest=(("PUT", PP + "/evidence"),)),
        Op("project.review_map", "导演审片清单：核对最新成片、工程和终检，汇总任务、镜头、台词、待复核项、已提交意见和下一步。"
           "frameBatches 各项可直接传给 project.frames，抽帧后仍需完整观看", P_ONLY, "read", h_review_map,
           rest=(("GET", PP + "/review-map"),)),
        Op("feedback.submit_drafts", "一次交出用户核对过的草稿", NONE, "human", None,
           rest=(("POST", PP + "/submit-drafts"),), human_reason="只有用户能决定何时交出草稿"),
        Op("project.timeline", "项目时间线：镜头、旁白短句（逐字对齐按标点切句并归属镜头）、导出版本、批注，"
           "以及版本绑定状态 binding。指定 version 时，snapshot 是校验通过的该版分镜和台词，顶层时间线仍为当前工程",
           _obj({"projectId": S_PID, "version": S_VER}, ("projectId",)), "read", h_timeline,
           rest=(("GET", PP + "/timeline"),), cli="project_timeline.py"),
        Op("project.work_state", "这部作品现在怎样、轮到谁、下一步是什么、最近一次活动（与工作台各页显示的状态相同）",
           P_ONLY, "read", h_work_state, rest=(("GET", PP + "/work-state"),)),
        Op("project.version_diff", "两个版本画面、音轨、台词与时间变化，按后版镜头列出影响范围。台词比对需要两版的导出记录，unknown 代表无法验证",
           _obj({"projectId": S_PID, "a": S_VER, "b": S_VER}, ("projectId", "a", "b")), "read", h_version_diff,
           rest=(("GET", PP + "/version-diff"),), cli="version_diff.py"),
        Op("project.cues_get", "导演直写工程的可调块：时间点（AVS:CUES）与文字（AVS:TEXT）的当前值和允许范围",
           P_ONLY, "read", h_cues_get, rest=(("GET", PP + "/cues"),), cli="director_cues.py"),
        Op("project.media_still", "从项目里的一段视频取一帧 PNG（保留透明通道，缓存在 previews/stills/）；t 省略取中点。"
           "用来看去背景后的 ProRes 透明母版",
           _obj({"projectId": S_PID, "path": S_STR, "t": {"type": "number", "minimum": 0}}, ("projectId", "path")),
           "project", h_media_still, rest=(("POST", PP + "/media-still"),)),
        Op("project.media_use", "把素材库里的一项（图片或视频，须 commercial-ok）导入项目并登记 assets.json；"
           "给 sceneId 且该幕配方有素材位（mediaSrc / mediaAsset）时只改这一幕的素材位，否则只导入",
           _obj({"projectId": S_PID, "assetId": S_STR, "sceneId": S_STR}, ("projectId", "assetId")),
           "project", h_media_use, rest=(("POST", PP + "/media-use"),)),
        Op("project.cues_set", "改导演可调块：cues 为 {key: 秒}，text 为 {key: 文字}；时间点限所属幕内、文字限长，"
           "块外字节不变；改动记入 review/local-edits.json。写完工程与成片不再一致，要出新版本请走 project.revise",
           _obj({"projectId": S_PID, "cues": {"type": "object", "additionalProperties": {"type": "number"}},
                 "text": {"type": "object", "additionalProperties": {"type": "string", "maxLength": 200}},
                 "note": {"type": "string", "maxLength": 500}}, ("projectId",)),
           "project", h_cues_set, rest=(("PUT", PP + "/cues"),), cli="director_cues.py"),
        Op("project.status", "项目状态机与断点（studio.py status）", P_ONLY, "read", h_status, cli="studio.py status"),
        Op("project.qc_explain", "质检结论：一句话结论 + 逐项中文解释 + 跳帧时间", P_ONLY, "read", h_qc, cli="qc_explain.py"),
        Op("project.create", "新建项目（等同 studio.py init）",
           _obj({"projectId": S_PID, "title": S_STR, "engine": S_STR, "timingDriver": S_STR, "width": S_INT,
                 "height": S_INT, "fps": S_INT, "audioPolicy": {"enum": ["required", "optional", "none"]},
                 "directMode": S_BOOL, "styleRef": S_STR, "createStarterStoryboard": S_BOOL,
                 "alpha": S_BOOL}, ("projectId",)),
           "project", h_create, rest=(("POST", "/api/projects"),), cli="studio.py init"),
        Op("project.clone", "从现有项目克隆干净副本（剥离导出、批注、交付与审批）",
           _obj({"projectId": S_PID, "newProjectId": S_PID, "title": S_STR, "tags": {"type": "array", "items": S_STR},
                 "notes": S_STR}, ("projectId", "newProjectId")),
           "project", h_clone, rest=(("POST", PP + "/clone"),)),
        Op("project.update_meta", "修改项目标题、标签、备注、归档、渲染引擎、透明背景（alpha：渲染出 ProRes 4444 透明母版 + "
           "预览底色上的审片 MP4；不能改状态与审批；已批准项目不能改引擎和透明设置）",
           _obj({"projectId": S_PID, "title": S_STR, "archived": S_BOOL, "tags": {"type": "array", "items": S_STR},
                 "notes": S_STR, "engine": {"enum": ["hyperframes", "html-director", "remotion"]},
                 "alpha": S_BOOL, "previewBackground": {"type": "string", "pattern": "^#[0-9A-Fa-f]{6}$"}}, ("projectId",)),
           "project", _payload_call(api.update_project_meta_api), rest=(("PATCH", PP + "/meta"),)),
        Op("project.set_cover", "按帧抽取封面（同版本才进交付包）",
           _obj({"projectId": S_PID, "version": S_VER, "frame": S_INT}, ("projectId", "version", "frame")),
           "project", _payload_call(api.set_project_cover), rest=(("POST", PP + "/cover"),)),
        Op("project.deliver", "导出五类交付包与 ZIP（正式交付须项目已被用户批准；草案用 allowDraft）",
           _obj({"projectId": S_PID, "version": S_VER, "allowDraft": S_BOOL, "fullBackup": S_BOOL}, ("projectId",)),
           "project", _payload_call(api.deliver_project_api), rest=(("POST", PP + "/deliver"),), cli="studio.py deliver"),
        Op("project.save_script", "保存项目脚本", _obj({"projectId": S_PID, "script": S_STR}, ("projectId", "script")),
           "project", h_save_script, rest=(("PUT", PP + "/script"),)),
        Op("project.save_storyboard", "保存分镜（plan/storyboard.json，保存前校验）",
           _obj({"projectId": S_PID, "storyboard": {"type": "object"}}, ("projectId", "storyboard")),
           "project", h_save_storyboard, rest=(("PUT", PP + "/storyboard"),)),
        Op("project.draft_storyboard", "由脚本与时间戳草拟分镜",
           _obj({"projectId": S_PID, "maxScenes": S_INT, "overwrite": S_BOOL, "write": S_BOOL,
                 "preferRecipes": {"type": "array", "items": S_STR}}, ("projectId",)),
           "project", _payload_call(api.draft_storyboard_api), rest=(("POST", PP + "/draft-storyboard"),),
           cli="studio.py draft-storyboard"),
        Op("project.import_audio", "导入真实配音（文件须在仓库 inbox/ 或本项目内，等同浏览器上传）",
           _obj({"projectId": S_PID, "path": S_STR}, ("projectId", "path")),
           "project", h_import_audio, rest=(("POST", PP + "/audio"),)),
        Op("project.frames", "从成片按时间抽帧（可新旧版本对照、前后各 N 帧），用于看画面",
           _obj({"projectId": S_PID, "times": {"type": "array", "items": S_NUM, "minItems": 1, "maxItems": 24},
                 "version": S_VER, "compare": S_VER, "around": {"type": "integer", "minimum": 0, "maximum": 60},
                 "tag": S_STR}, ("projectId", "times")),
           "project", h_frames, cli="workbench_frames.py"),
        Op("project.alpha_sheet", "重新生成透明母版的三底联系表（同几帧叠在棋盘格、纯白、纯黑上，看边缘）",
           _obj({"projectId": S_PID, "version": S_VER}, ("projectId", "version")), "project", h_alpha_sheet,
           cli="alpha.py sheet"),
        Op("project.export_srt", "导出 SRT 字幕（取渲染所用 timing）",
           _obj({"projectId": S_PID, "version": S_VER}, ("projectId",)), "project", h_export_srt, cli="export_srt.py"),
        Op("project.libs", "复制锁版本动效库到项目（长任务）", P_ONLY, "project", h_libs, long=True, cli="studio.py libs"),
        # 批注与修订记录
        Op("feedback.resume", "只读恢复一部片的返修现场，列出可接手、待核版、修改中和待用户确认的意见，附剪辑修订、框选候选片段、授权交集、保留项和退回说明。",
           P_ONLY, "read", h_fb_resume),
        Op("feedback.complete", "按 claimId 将本轮改好的意见一起交给用户对比。需要最新导出版本和逐条说明，change 写新版里改动的起止秒，用户确认时会先停在那里。冲突时整批保持原状。",
           _obj({"projectId": S_PID, "claimId": {"type": "string", "pattern": "^[a-f0-9]{32}$"}, "version": S_VER,
                 "fixes": {"type": "array", "minItems": 1, "items": _obj({"feedbackId": S_STR, "note": S_STR, "change": S_CHANGE}, ("feedbackId", "note"))}},
                ("projectId", "claimId", "version", "fixes")), "project", h_fb_complete),
        Op("feedback.claim", "等待并接手本项目最新成片的已提交意见，附框选定位与剪辑范围。旧版和来源不明意见留给制作人核对。",
           _obj({"projectId": S_PID, "waitSec": {"type": "integer", "minimum": 0, "maximum": 30},
                 "ids": {"type": "array", "items": S_STR, "uniqueItems": True, "minItems": 1}}, ("projectId",)),
           "project", h_fb_claim),
        Op("feedback.inbox", "按项目查待接手的用户意见，排除草稿和自查。可等待提交，handoff 参数用于接手前复核。",
           _obj({"projectId": S_PID, "waitSec": {"type": "integer", "minimum": 0, "maximum": 30}}), "read", h_fb_inbox),
        Op("feedback.list", "列出审片批注", P_ONLY, "read", h_fb_list, rest=(("GET", PP + "/feedback"),)),
        Op("feedback.add", "新增批注（记为 Agent 自查，不冒充用户）",
           _obj({"projectId": S_PID, "comment": S_STR, "timeSec": S_NUM, "frame": S_INT, "fps": S_INT,
                 "sceneId": S_STR, "shotId": S_STR, "category": S_STR, "attribution": S_STR,
                 "severity": {"enum": ["must", "suggest"]}, "exportVersion": S_VER}, ("projectId", "comment")),
           "project", h_fb_add, rest=(("POST", PP + "/feedback"),)),
        Op("feedback.mark", "Agent 更新批注进度：in_progress（开始改，note 写准备怎么改、哪里不动；已接手的可再补一句）→ fixed（已在某版本修复，待用户确认，change 写改动起止秒）",
           _obj({"projectId": S_PID, "feedbackId": S_STR, "claimId": S_STR, "status": {"enum": ["in_progress", "fixed", "open", "reopened"]},
                 "version": S_VER, "note": S_STR, "change": S_CHANGE}, ("projectId", "feedbackId", "status")),
           "project", h_fb_mark, rest=(("PATCH", PP + "/feedback/([^/]+)"),)),
        Op("review.record", "独立评审者提交对最新一版的结论。制作者不得自评，也不得代用户填写人工复核。videoSha256 由评审者对所看文件计算，不符即拒收；是否批准仍由用户决定",
           _obj({"projectId": S_PID, "version": S_VER, "videoSha256": S_STR, "reviewer": S_STR,
                 "status": {"enum": ["pass", "needs-changes"]}, "conclusion": S_STR,
                 "issues": {"type": "array", "items": _obj({"frame": S_INT, "note": S_STR}, ("note",))}},
                ("projectId", "version", "videoSha256", "reviewer", "status", "conclusion")),
           "project", h_review_record),
        Op("feedback.handoff", "修订交接指令：把待处理批注整理成一段给 Agent 会话的话（ids 缺省为全部待处理）",
           _obj({"projectId": S_PID, "ids": {"type": "string", "description": "逗号分隔的批注编号，如 FB-001,FB-003"}},
                ("projectId",)),
           "read", h_fb_handoff, rest=(("GET", PP + "/handoff"),)),
        Op("revision.list", "修订轮次：按修复版本归并的 fixed 批注（FIX-vNNN）与历史内置 Agent 记录（REV-NNN）", P_ONLY, "read", h_rev_list, rest=(("GET", PP + "/revisions"),)),
        Op("revision.get", "单条修订记录",
           _obj({"projectId": S_PID, "revisionId": S_STR}, ("projectId", "revisionId")), "read", h_rev_get,
           rest=(("GET", PP + "/revisions/([^/]+)"),)),
        # 工具箱
        Op("toolbox.list", "开源工具目录与本机工具就绪状态", NONE, "read", h_toolbox, rest=(("GET", "/api/toolbox"),)),
        Op("toolbox.run", "对项目素材运行本机工具（抠像/超分/Blender/Manim/EffectCraft，断网沙箱，长任务）",
           _obj({"projectId": S_PID, "tool": {"enum": sorted(api.TOOLBOX_RUNNERS)}, "input": S_STR, "name": S_STR,
                 "model": S_STR, "scale": S_INT, "encode": S_STR, "quality": S_STR, "format": S_STR, "scene": S_STR},
                ("projectId", "tool", "input", "name")),
           "project", h_toolbox_run, long=True, rest=(("POST", J),), job_actions=("toolbox_run",)),
        # 资产库
        Op("style.list", "风格库（正式版与候选）", NONE, "read", h_styles, rest=(("GET", "/api/styles"),)),
        Op("recipe.list", "Scene 配方库", NONE, "read", h_recipes, rest=(("GET", "/api/recipes"),)),
        Op("reference.list", "参考片与审美范例", NONE, "read", h_refs, rest=(("GET", "/api/references"),)),
        Op("media.search", "检索私有素材库",
           _obj({"query": S_STR, "type": S_STR, "license": S_STR}), "read", h_media, rest=(("GET", "/api/media"),)),
        Op("promote.compat", "校验配方对目标风格的兼容性（AT-11）",
           _obj({"recipeId": S_STR, "targetStyle": S_STR}, ("recipeId", "targetStyle")), "read", h_compat,
           rest=(("POST", "/api/promote/compat"),), cli="studio.py compat"),
        Op("promote.mix", "评估多参考借用的规则冲突（AT-30）",
           _obj({"primaryStyle": S_STR, "borrowStyle": S_STR, "aspect": S_STR}, ("primaryStyle", "borrowStyle")),
           "read", h_mix, rest=(("POST", "/api/promote/mix"),), cli="studio.py mix"),
        Op("promote.triage", "按六类归因汇总批注", _obj({"projectId": S_PID}), "read", h_triage,
           rest=(("GET", "/api/promote/triage"),), cli="studio.py triage"),
        Op("style.create_candidate", "新建候选风格包（不影响已批准版本）",
           _obj({"styleId": S_STR, "version": S_STR, "name": S_STR, "palette": {"type": "object"},
                 "eases": {"type": "object"}}, ("styleId",), extra=True),
           "library-add", h_style_candidate, rest=(("POST", "/api/styles/candidate"),)),
        Op("media.ingest", "把 inbox/ 或项目内的文件入私有素材库（等同浏览器上传；不覆盖已有素材，授权默认 unverified）",
           _obj({"path": S_STR, "assetId": S_STR, "license": {"enum": ["commercial-ok", "restricted", "reference-only", "unverified"]},
                 "sourceLabel": S_STR, "tags": {"type": "array", "items": S_STR}, "notes": S_STR, "cfrFps": S_NUM}, ("path",)),
           "library-add", h_media_ingest, rest=(("POST", "/api/media/upload"),), cli="media_ingest.py ingest"),
        Op("reference.import", "从 inbox/ 导入参考原片，建立新参考档案（不覆盖已有档案）",
           _obj({"refId": S_STR, "path": S_STR, "note": S_STR, "usage": S_STR}, ("refId", "path")),
           "library-add", h_ref_import, cli="ref_import.py"),
        Op("reference.analyze", "参考片本地解析：镜头、关键帧、取色、事件、转写、声音（断网沙箱，长任务）",
           _obj({"refId": S_STR, "steps": {"type": "array", "items": {"enum": ["shots", "keyframes", "palette", "events",
                                                                                   "transcript", "audio", "table"]}},
                 "force": S_BOOL}, ("refId",)),
           "library-add", h_ref_analyze, long=True, cli="ref_analyze.py"),
        # 外部
        Op("acquire.providers", "素材供应商及其可用状态", _obj({"projectId": S_PID}), "read", h_providers,
           rest=(("GET", "/api/acquire/providers"),)),
        Op("acquire.search", "素材检索：local 为本地库；pexels / 生成类会联网或付费，须项目授权",
           _obj({"provider": S_STR, "projectId": S_PID, "keywords": {"type": ["array", "string"]}, "mediaType": S_STR,
                 "commercialOnly": S_BOOL, "prompt": S_STR}), "external", h_acquire,
           rest=(("POST", "/api/acquire/search"),), cli="asset_acquire.py"),
        # 任务
        Op("job.list", "最近任务（含工作台与其他 Agent 发起的）", NONE, "read", h_job_list, rest=(("GET", "/api/jobs"),)),
        Op("job.get", "任务状态与日志尾部；waitSec>0 时最多阻塞等待这么久，任务结束立即返回（省去反复轮询）",
           _obj({"jobId": S_STR, "logTail": {"type": "integer", "minimum": 0, "maximum": 64000},
                 "waitSec": {"type": "number", "minimum": 0, "maximum": 120}}, ("jobId",)),
           "read", h_job_get, rest=(("GET", "/api/jobs/([^/]+)"),)),
        Op("job.cancel", "取消自己发起的任务", _obj({"jobId": S_STR}, ("jobId",)), "project", h_job_cancel,
           rest=(("POST", "/api/jobs/([^/]+)/cancel"),)),
        # 任务单（S11-R1；平台不拉起 Agent，用户说「做下一个任务」时 Agent 自己 task.next）
        Op("task.list", "列出任务单（可按状态过滤）",
           _obj({"status": {"enum": list(task_tool.STATUSES)}}), "read", h_task_list, rest=(("GET", "/api/tasks"),)),
        Op("task.get", "任务单详情（含 inbox/<任务号>/ 下的素材）", _obj({"taskId": S_TASK}, ("taskId",)), "read",
           h_task_get, rest=(("GET", "/api/tasks/([^/]+)"),)),
        Op("task.next", "下一个待办任务（最早的 queued，其次被退回的 rejected）", NONE, "read", h_task_next),
        Op("task.create", "记一张任务单：用户在对话里下达任务时由 Agent 记单，claim=true 一步认领并建项目",
           _obj({**TASK_FIELDS, "claim": S_BOOL}), "project", h_task_create, rest=(("POST", "/api/tasks"),)),
        Op("task.claim", "认领任务开工：建立或关联项目（默认 P-<任务号>，脚本取任务 brief），状态 → in_progress",
           _obj({"taskId": S_TASK, "projectId": S_PID, "note": S_STR}, ("taskId",)), "project", h_task_claim),
        Op("task.deliver", "交付任务待用户验收：须带已导出版本与一句说明，项目须处于 awaiting_review",
           _obj({"taskId": S_TASK, "version": S_VER, "note": {"type": "string", "minLength": 1}}, ("taskId", "version", "note")),
           "project", h_task_deliver),
        Op("task.note", "给任务写一句进展（不改状态），用户在工作台「任务进度」里看到；大白话、不带代号，"
           "在分镜写好、画面做好、开始生成视频、遇到卡点时各写一句。接手时可以带 plan 写回创作方案，"
           "用户在作品的「需求与脚本」里看到，再写会覆盖上一次",
           _obj({"taskId": S_TASK, "text": {"type": "string", "minLength": 1, "maxLength": 300},
                 "plan": {**_obj({k: {"type": "string", "maxLength": task_tool.PLAN_MAX, "description": d} for k, d in (
                     ("understanding", "怎么理解这条片：给谁看、要让人记住什么"), ("approach", "准备怎么做：结构、画面、声音"),
                     ("open", "还没定、想请用户拿主意的"))}, ("understanding", "approach")),
                     "description": "创作方案，可不填"}}, ("taskId", "text")),
           "project", h_task_note, rest=(("POST", "/api/tasks/([^/]+)/notes"),)),
        Op("task.release", "放弃已认领的任务（退回待办，须写原因）",
           _obj({"taskId": S_TASK, "note": {"type": "string", "minLength": 1}}, ("taskId", "note")), "project", h_task_release),
        Op("task.attach", "把 inbox/ 或 projects/ 下的文件登记为任务素材（复制到 inbox/<任务号>/）",
           _obj({"taskId": S_TASK, "path": S_STR}, ("taskId", "path")), "project", h_task_attach,
           rest=(("POST", "/api/tasks/([^/]+)/materials"),)),
        # 仅人工（PRD §2：人的决策权）
        Op("task.review", "用户验收 / 退回 / 取消任务", NONE, "human", None, rest=(("POST", "/api/tasks/([^/]+)/review"),),
           human_reason="任务是否完成由用户判断；审片页批准成片时会同时验收关联任务"),
        Op("project.approve", "批准某一版为正式成片", P_ONLY, "human", None, rest=(("POST", PP + "/approve"),),
           human_reason="成片验收是用户的决策权（PRD §2、AT-15）；Agent 渲染后项目进入 awaiting_review，会出现在工作台「待你确认」"),
        Op("style.promote", "把候选风格晋升为不可变 L5 正式版", NONE, "human", None, rest=(("POST", "/api/styles/promote"),),
           cli="studio.py promote-style", human_reason="风格批准与锁定是用户的决策权（PRD §5.5 L5、AT-12）"),
        Op("recipe.promote", "把配方候选晋升为当前批准版本，旧批准版本归档到 versions/ 并封存 sha256", NONE, "human", None,
           cli="promote.py promote-recipe", human_reason="配方批准是用户的决策权：须用户本人看过用到它的成片（ADR-014 §4）"),
        Op("feedback.review", "用户确认/退回/忽略/重开批注", NONE, "human", None, rest=(("PATCH", PP + "/feedback/([^/]+)"),),
           human_reason="批注是否真的修好由用户判断（workbench_feedback：agent 永远不能 → verified）"),
        Op("qc.ack", "对需复核的检查项确认「没问题」（绑定版本）", NONE, "human", None, rest=(("POST", PP + "/qc-ack"),),
           human_reason="检查结果是否可以接受由用户判断；Agent 看到的 project.qc_explain 会带上用户的确认"),
        Op("feedback.delete", "删除批注", NONE, "human", None, rest=(("DELETE", PP + "/feedback/([^/]+)"),),
           human_reason="批注是用户的审片记录，Agent 不得删除"),
        Op("studio.open_engine", "打开 HyperFrames / Remotion 图形界面 Studio", NONE, "human", None, rest=(("POST", J),),
           job_actions=("open_hf_studio", "open_engine_studio"),
           human_reason="图形界面给人用；Agent 看画面用 project.frames / project.qc_explain"),
    ]
    for oid, action, summary, extra, passthrough in _JOB_PROJECT_OPS:
        ops.append(Op(oid, summary + "（长任务）", _obj({"projectId": S_PID, **extra}, ("projectId",)), "project",
                      _job_start(action, extra_params=passthrough), long=True, rest=(("POST", J),),
                      cli=f"studio.py {action}" if action in ("plan", "assemble", "preview", "check", "render", "revise") else None,
                      job_actions=(action,)))
    ops.extend(_edit_ops())
    ops.extend(_look_ops())
    ops.extend(_research_ops())
    table = {o.id: o for o in ops}
    assert len(table) == len(ops), "操作 id 重复"
    return table


OPS: dict[str, Op] = _build()
EXEMPT_ROUTES: tuple[tuple[str, str], ...] = (
    ("GET", "/"),          # 工作台前端页面
    ("GET", "/assets/*"),  # 前端静态资源
    ("GET", "/files/*"),   # 仓库文件只读服务：Agent 直接读文件系统，或用 project.frames 看画面
)


# ---------------------------------------------------------------- 调用入口
# 限定单项目的会话（--scope-project）不提供的全局操作：跨项目总览、新建/克隆项目、全仓维护
SCOPED_EXCLUDE = frozenset({"edit.clone", "studio.overview", "studio.ledger", "studio.benchmark", "studio.inbox", "project.list",
                            "project.create", "project.clone", "studio.doctor", "studio.sync_registry",
                            "studio.min_regression", "reference.import", "reference.analyze", "media.ingest",
                            "style.create_candidate", "task.list", "task.get", "task.next", "task.create", "task.claim",
                            "task.deliver", "task.release", "task.attach", "task.note", "library.add", "library.propose",
                            "research.inbox", "research.claim", "research.renew", "research.submit", "research.fail", "research.search", "research.get", "research.capture", "research.trial", "front.get", "front.add", "front.fill", "library.taste", "library.like", "work.search", "work.get", "work.add", "work.check", "resource.search", "resource.get", "resource.add", "resource.check"})


def visible_ops(levels: tuple[str, ...] = AGENT_LEVELS, *, scoped: bool = False) -> list[Op]:
    return [o for o in OPS.values() if o.level in levels and o.level != "human"
            and not (scoped and o.id in SCOPED_EXCLUDE)]


def describe(op: Op) -> dict[str, Any]:
    out = {"id": op.id, "summary": op.summary, "level": op.level, "long": op.long, "params": op.params}
    if op.human_reason:
        out["humanReason"] = op.human_reason
    return out


def manifest() -> dict[str, Any]:
    return {"version": 1, "ops": [describe(o) for o in sorted(OPS.values(), key=lambda o: o.id)]}


def _audit(ctx: Ctx, op_id: str, args: dict[str, Any], ok: bool, code: str | None, ms: int) -> None:
    try:
        log = ctx.root / ".workbench" / "ops-log.jsonl"
        log.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256(json.dumps(args, ensure_ascii=False, sort_keys=True, default=str).encode()).hexdigest()[:16]
        row = {"ts": datetime.now().isoformat(timespec="seconds"), "caller": ctx.caller, "op": op_id,
               "projectId": args.get("projectId"), **({"taskId": args["taskId"]} if args.get("taskId") else {}), "paramKeys": sorted(args), "paramsDigest": digest,
               "ok": ok, "code": code, "ms": ms}
        with log.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    except OSError:
        pass


def call(op_id: str, args: dict[str, Any] | None, ctx: Ctx) -> dict[str, Any]:
    """执行一个操作。成功返回 {ok: True, result}；失败抛 OpError（调用方负责转成 CLI / MCP 的错误形态）。"""
    t0 = time.perf_counter()
    args = dict(args or {})
    code: str | None = None
    try:
        op = OPS.get(op_id)
        if op is None:
            raise OpError("UNKNOWN_OP", f"没有这个操作：{op_id}（用 ops.py list 查看）", 404)
        if op.level == "human":
            raise OpError("HUMAN_ONLY", f"{op_id} 是用户的决策权，请在工作台由用户操作。原因：{op.human_reason}", 403)
        if op.level not in ctx.levels:
            raise OpError("LEVEL_DENIED", f"本会话只开放 {','.join(ctx.levels)} 级操作，{op_id} 属于 {op.level}", 403)
        try:
            jsonschema.validate(args, op.params)
        except jsonschema.ValidationError as exc:
            where = "/".join(str(p) for p in exc.absolute_path) or "(参数整体)"
            raise OpError("INVALID_PARAM", f"参数 {where} 不合法：{exc.message}", 400) from exc
        try:
            result = op.handler(ctx, args)  # type: ignore[misc]
        except OpError:
            raise
        except api.WorkbenchError as exc:
            raise OpError(exc.code, exc.message, exc.status, exc.details) from exc
        except (api.first_cut.FirstCutError, api.workbench_ledger.LedgerError) as exc:
            raise OpError(exc.code, exc.message, exc.status, getattr(exc, "details", None)) from exc
        except fb.FeedbackError as exc:
            raise OpError(getattr(exc, "code", "FEEDBACK_ERROR"), str(exc), 409) from exc
        except task_tool.TaskError as exc:
            raise OpError(exc.code, exc.message, exc.status) from exc
        return {"ok": True, "op": op_id, "result": result}
    except OpError as exc:
        code = exc.code
        raise
    finally:
        _audit(ctx, op_id, args, code is None, code, round((time.perf_counter() - t0) * 1000))


def wait_job(ctx: Ctx, job_id: str, *, timeout: float = 3600.0, poll: float = 0.5) -> dict[str, Any]:
    deadline = time.monotonic() + timeout
    while True:
        job = ctx.jobs().get_job(job_id)
        if job.get("status") != "running" or time.monotonic() > deadline:
            return job
        time.sleep(poll)
