#!/usr/bin/env python3
"""S11-R1 任务单：用户下发视频任务的统一记录（工作台填单与对话下达两种入口共用一张表）。

文件：`tasks/TASK-YYYYMMDD-NN.json`；任务素材放 `inbox/<任务号>/`。

状态：queued（待办）→ in_progress（Agent 在做）→ delivered（已交付待验收）→ accepted（用户验收）；
用户退回 → rejected（必须附说明），Agent 再次认领回到 in_progress；用户可随时 cancelled。

谁能做什么（写法同 workbench_feedback.transition）：
- agent：queued / rejected → in_progress（认领）；in_progress → delivered（交付，须带已导出版本）；
  in_progress → queued（放弃，须附原因）；**永远不能 → accepted / cancelled**；
- user：delivered → accepted / rejected；未结束的任务 → cancelled。

平台不拉起 Agent（ADR-013）：用户在会话里说「做下一个任务」，Agent 用 task.next 取单。
"""
from __future__ import annotations

import fcntl
import json
import os
import re
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

STATUSES = ("queued", "in_progress", "delivered", "accepted", "rejected", "cancelled")
OPEN = frozenset({"queued", "in_progress", "delivered", "rejected"})
TASK_ID_RE = re.compile(r"^TASK-\d{8}-\d{2,}$")
ASPECTS = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080), "4:5": (1080, 1350)}
VOICES = ("user-audio", "placeholder", "none")
# S14-T4.1：第一步交付什么。storyboard 先看分镜；sample 先做一段小样（默认 20–30 秒）；full 直接做完整初稿
FIRST_DELIVERABLES = {"storyboard": "先看分镜", "sample": "先做小样", "full": "做完整初稿"}
DEFAULT_SAMPLE = (20.0, 30.0)


def _sample_range(raw: Any) -> dict[str, float]:
    """小样时长范围：接受 "20-30"、[20, 30] 或 {minSec, maxSec}；校验 1 ≤ min ≤ max ≤ 120。"""
    if raw in (None, ""):
        lo, hi = DEFAULT_SAMPLE
    else:
        try:
            if isinstance(raw, dict):
                lo, hi = float(raw.get("minSec")), float(raw.get("maxSec"))
            elif isinstance(raw, (list, tuple)) and len(raw) == 2:
                lo, hi = float(raw[0]), float(raw[1])
            else:
                parts = re.split(r"\s*[-–~至到]\s*", str(raw).replace("秒", "").strip())
                lo, hi = (float(parts[0]), float(parts[-1])) if len(parts) in (1, 2) else (None, None)
        except (TypeError, ValueError):
            lo = hi = None
        if lo is None or hi is None:
            raise TaskError("INVALID_PARAM", f"小样时长写成「20-30」这样的秒数范围：{raw!r}", 400)
    if not (1 <= lo <= hi <= 120):
        raise TaskError("INVALID_PARAM", f"小样时长须在 1–120 秒之间且前小后大：{lo}–{hi}", 400)
    return {"minSec": lo, "maxSec": hi}


def first_step_text(task: dict[str, Any]) -> str:
    """给 Agent 看的一句话：第一步交付什么。"""
    fd = task.get("firstDeliverable") or "full"
    if fd == "storyboard":
        return "第一步只交分镜（plan/storyboard.json + 关键帧草图），等用户在工作台看过再装配渲染"
    if fd == "sample":
        r = task.get("sampleRange") or {"minSec": DEFAULT_SAMPLE[0], "maxSec": DEFAULT_SAMPLE[1]}
        return (f"第一步先做 {r['minSec']:g}–{r['maxSec']:g} 秒小样（挑最难判断的片段，例如信息最密、动态最复杂的那段，不默认取开头，完整走到导出），"
                "用 task.deliver 交付，用户看过再做全片")
    return "直接做完整初稿并交付"

# (谁, 从, 到)
_RULES: frozenset[tuple[str, str, str]] = frozenset({
    ("agent", "queued", "in_progress"), ("agent", "rejected", "in_progress"),
    ("agent", "in_progress", "delivered"), ("agent", "in_progress", "queued"),
    ("user", "delivered", "accepted"), ("user", "delivered", "rejected"),
    *{("user", s, "cancelled") for s in OPEN},
})
_NOTE_REQUIRED = {("user", "rejected"), ("agent", "queued"), ("user", "cancelled")}

_GUARD = threading.Lock()


class TaskError(ValueError):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def tasks_dir(root: Path) -> Path:
    return Path(root) / "tasks"


@contextmanager
def _lock(root: Path) -> Iterator[None]:
    """进程内互斥 + `.workbench/locks/tasks.lock` 跨进程互斥（工作台与 MCP 服务可能同时写）。"""
    lock_path = Path(root) / ".workbench" / "locks" / "tasks.lock"
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with _GUARD:
        fd = os.open(str(lock_path), os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            yield
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
            os.close(fd)


def _path(root: Path, task_id: str) -> Path:
    if not isinstance(task_id, str) or not TASK_ID_RE.match(task_id):
        raise TaskError("INVALID_TASK_ID", f"非法任务号：{task_id!r}（应形如 TASK-20261209-01）", 400)
    return tasks_dir(root) / f"{task_id}.json"


def _read(root: Path, task_id: str) -> dict[str, Any]:
    p = _path(root, task_id)
    if not p.is_file():
        raise TaskError("TASK_NOT_FOUND", f"没有这个任务：{task_id}", 404)
    return json.loads(p.read_text(encoding="utf-8"))


def _write(root: Path, task: dict[str, Any]) -> None:
    p = _path(root, task["id"])
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(task, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(p)


def _next_id(root: Path) -> str:
    day = datetime.now().strftime("%Y%m%d")
    nums = [int(p.stem.rsplit("-", 1)[1]) for p in tasks_dir(root).glob(f"TASK-{day}-*.json")
            if TASK_ID_RE.match(p.stem)]
    return f"TASK-{day}-{(max(nums) + 1 if nums else 1):02d}"


def _materials(root: Path, task_id: str, given: list[str]) -> list[str]:
    """登记的素材 + `inbox/<任务号>/` 下实际存在的文件（去重，保持顺序）。"""
    out = [str(x) for x in given if str(x).strip()]
    box = Path(root) / "inbox" / task_id
    if box.is_dir():
        for f in sorted(box.iterdir()):
            if f.is_file() and not f.name.startswith("."):
                rel = f"inbox/{task_id}/{f.name}"
                if rel not in out:
                    out.append(rel)
    return out


def _clean(fields: dict[str, Any]) -> dict[str, Any]:
    title = str(fields.get("title") or "").strip()
    brief = str(fields.get("brief") or "").strip()
    if not title and not brief:
        raise TaskError("TASK_EMPTY", "任务至少要有标题或需求描述", 400)
    aspect = str(fields.get("aspect") or (fields.get("delivery") or {}).get("aspect") or "9:16")
    if aspect not in ASPECTS:
        raise TaskError("INVALID_ASPECT", f"不支持的画幅：{aspect}（可选 {'、'.join(ASPECTS)}）", 400)
    target = fields.get("targetSec", (fields.get("delivery") or {}).get("targetSec"))
    try:
        target_sec = float(target) if target not in (None, "") else None
    except (TypeError, ValueError) as exc:
        raise TaskError("INVALID_PARAM", f"目标时长须为数字：{target!r}", 400) from exc
    voice = str(fields.get("voice") or "placeholder")
    if voice not in VOICES:
        raise TaskError("INVALID_PARAM", f"配音只能是 {'/'.join(VOICES)}", 400)
    style_ref = str(fields.get("styleRef") or "").strip()
    reference = str(fields.get("reference") or "").strip()
    style = {"styleRef": style_ref} if style_ref else ({"reference": reference} if reference else None)
    return {
        "title": title or brief[:24], "brief": brief, "purpose": str(fields.get("purpose") or "").strip(),
        "delivery": {"aspect": aspect, "targetSec": target_sec}, "style": style,
        "materials": [str(x) for x in fields.get("materials") or []], "voice": voice,
        "dueAt": (str(fields.get("dueAt")).strip() or None) if fields.get("dueAt") else None,
        "notes": str(fields.get("notes") or "").strip(),
        **({"look": fields["look"]} if fields.get("look") else {}),
        **_first_deliverable(fields),
    }


def _first_deliverable(fields: dict[str, Any]) -> dict[str, Any]:
    fd = str(fields.get("firstDeliverable") or "full")
    if fd not in FIRST_DELIVERABLES:
        raise TaskError("INVALID_PARAM", f"第一步交付只能是 {'/'.join(FIRST_DELIVERABLES)}", 400)
    out: dict[str, Any] = {"firstDeliverable": fd}
    if fd == "sample":
        out["sampleRange"] = _sample_range(fields.get("sampleRange"))
    elif fields.get("sampleRange") not in (None, ""):
        raise TaskError("INVALID_PARAM", "只有「先做小样」才能填小样时长", 400)
    return out


def create(root: Path, fields: dict[str, Any], *, by: str, source: str) -> dict[str, Any]:
    if by not in ("user", "agent") or source not in ("workbench", "chat"):
        raise TaskError("INVALID_PARAM", "by 须为 user/agent，source 须为 workbench/chat", 400)
    body = _clean(fields)
    if ref := (body["style"] or {}).get("styleRef"):
        from tools import style_plates
        if plate := style_plates.resolve(Path(root), ref):
            body["style"]["styleRef"] = plate[0]
    if body.get("look"):  # 建单时就校验并固定版本；此时还没有分镜，只能整片应用
        from tools import look_library, look_resolve
        try:
            res = look_resolve.resolve(Path(root), None, body["look"])
        except look_library.LookError as exc:
            raise TaskError(exc.code, exc.message, exc.status) from exc
        if res["blocked"]:
            raise TaskError("LOOK_CONFLICT", "；".join(c["message"] for c in res["conflicts"] if c["block"]), 409)
        body["look"] = res["selection"]
    request_id = str(fields.get("requestId") or "")[:64]
    with _lock(root):
        # 网页没收到回应会带同一个编号重试：已经建好就返回那一条
        if request_id and (same := next((t for t in list_tasks(root) if t.get("requestId") == request_id), None)):
            return same
        tid = _next_id(root)
        (Path(root) / "inbox" / tid).mkdir(parents=True, exist_ok=True)
        task = {"id": tid, "createdBy": by, "source": source, "createdAt": _now(), **body, **({"requestId": request_id} if request_id else {}),
                "status": "queued", "projectId": None, "deliveredVersion": None, "deliveryNote": None,
                "history": [{"at": _now(), "by": by, "to": "queued", "note": f"{'工作台' if source == 'workbench' else '对话'}建单"}],
                "metrics": {"claimedAt": None, "deliveredAt": None, "closedAt": None, "rounds": 0}}
        _write(root, task)
    return get(root, tid)


def get(root: Path, task_id: str) -> dict[str, Any]:
    task = _read(root, task_id)
    task["materials"] = _materials(root, task_id, task.get("materials") or [])
    return task


def list_tasks(root: Path, status: str | None = None) -> list[dict[str, Any]]:
    out = []
    for p in sorted(tasks_dir(root).glob("TASK-*.json")):
        if not TASK_ID_RE.match(p.stem):
            continue
        try:
            t = get(root, p.stem)
        except (TaskError, json.JSONDecodeError):
            continue
        if status is None or t.get("status") == status:
            out.append(t)
    return out


def next_task(root: Path) -> dict[str, Any] | None:
    """最早的 queued；其次是被退回待重做的 rejected（按建单时间）。"""
    pending = [t for t in list_tasks(root) if t.get("status") in ("queued", "rejected")]
    pending.sort(key=lambda t: (t["status"] != "queued", t.get("createdAt") or "", t["id"]))
    return pending[0] if pending else None


def transition(root: Path, task_id: str, to: str, *, by: str, note: str = "", **extra: Any) -> dict[str, Any]:
    if to not in STATUSES:
        raise TaskError("INVALID_STATUS", f"未知任务状态：{to}", 400)
    note = (note or "").strip()
    with _lock(root):
        task = _read(root, task_id)
        cur = task.get("status")
        if (by, cur, to) not in _RULES:
            who = "Agent" if by == "agent" else "用户"
            raise TaskError("TASK_TRANSITION_DENIED", f"{who}不能把任务从 {cur} 改为 {to}", 409)
        if (by, to) in _NOTE_REQUIRED and not note:
            raise TaskError("NOTE_REQUIRED", f"改为 {to} 须写明原因", 400)
        now = _now()
        m = task.setdefault("metrics", {})
        if to == "in_progress":
            m["claimedAt"] = m.get("claimedAt") or now
        if to == "delivered":
            m["deliveredAt"] = now
            m["rounds"] = int(m.get("rounds") or 0) + 1
        if to in ("accepted", "cancelled"):
            m["closedAt"] = now
        task.update({k: v for k, v in extra.items() if v is not None})
        task["status"] = to
        task.setdefault("history", []).append(
            {"at": now, "by": by, "from": cur, "to": to, "note": note or None,
             **({"version": extra["deliveredVersion"]} if extra.get("deliveredVersion") else {})})
        _write(root, task)
    return get(root, task_id)


NOTE_MAX = 300
PLAN_MAX = 600


def _plan(raw: Any) -> dict[str, Any]:
    """S29：Agent 写回的创作方案。怎么理解、准备怎么做必填，还没定的可以没有。"""
    raw = raw if isinstance(raw, dict) else {}
    out = {k: str(raw.get(k) or "").strip() for k in ("understanding", "approach", "open")}
    if not out["understanding"] or not out["approach"]:
        raise TaskError("INVALID_PARAM", "创作方案要写明怎么理解这条片、准备怎么做", 400)
    if max(map(len, out.values())) > PLAN_MAX:
        raise TaskError("NOTE_TOO_LONG", f"创作方案每一项最多 {PLAN_MAX} 字", 400)
    return {**out, "at": _now()}


def note(root: Path, task_id: str, text: str, *, by: str = "agent", plan: Any = None) -> dict[str, Any]:
    """S15：给任务时间线追加一句进展（不改状态）。Agent 在分镜写好、画面做好、开始生成、遇到卡点时写给用户看。"""
    if by not in ("user", "agent"):
        raise TaskError("INVALID_PARAM", "by 须为 user/agent", 400)
    text = (text or "").strip()
    if not text:
        raise TaskError("NOTE_REQUIRED", "进展不能为空", 400)
    if len(text) > NOTE_MAX:
        raise TaskError("NOTE_TOO_LONG", f"进展最多 {NOTE_MAX} 字（现在 {len(text)} 字）", 400)
    plan = _plan(plan) if plan is not None else None
    with _lock(root):
        task = _read(root, task_id)
        if task.get("status") in ("accepted", "cancelled"):
            raise TaskError("TASK_CLOSED", f"任务已{'验收' if task['status'] == 'accepted' else '取消'}，不能再写进展", 409)
        task.setdefault("history", []).append({"at": _now(), "by": by, "kind": "note", "note": text})
        if plan:
            task["plan"] = plan
        _write(root, task)
    return get(root, task_id)


def _project_id_for(task_id: str) -> str:
    return f"P-{task_id}"


def claim(root: Path, task_id: str, *, project_id: str | None = None, note: str = "") -> dict[str, Any]:
    """Agent 认领：建立或关联项目（复用工作台 create_project），然后 → in_progress。"""
    from tools import workbench_api as api  # 延迟导入：workbench_api 也引用本模块

    task = get(root, task_id)
    pid = project_id or task.get("projectId") or _project_id_for(task_id)
    created = False
    if not (Path(root) / "projects" / pid / "project.json").is_file():
        w, h = ASPECTS[task["delivery"]["aspect"]]
        style_ref = (task.get("style") or {}).get("styleRef")
        voice = task.get("voice")
        api.create_project(Path(root), {
            "projectId": pid, "title": task.get("title") or task_id, "width": w, "height": h,
            "styleRef": style_ref, "audioPolicy": "none" if voice == "none" else "required",
            "timingDriver": "visual" if voice == "none" else "speech",
        })
        created = True
        if task.get("brief"):
            api.save_script(Path(root), pid, task["brief"])
    if task.get("look"):
        from tools import look_resolve
        proj = Path(root) / "projects" / pid
        if not look_resolve.history(proj):  # 作品里已经选过就以作品为准
            look_resolve.apply(Path(root), proj, task["look"], base_revision=0)
    out = transition(root, task_id, "in_progress", by="agent",
                     note=note or (f"认领并新建项目 {pid}" if created else f"认领，关联项目 {pid}"), projectId=pid)
    return {**out, "projectCreated": created}


def deliver(root: Path, task_id: str, *, version: str, note: str) -> dict[str, Any]:
    from tools import workbench_api as api

    if not (note or "").strip():
        raise TaskError("NOTE_REQUIRED", "交付须写一句说明（做了什么、还差什么）", 400)
    task = get(root, task_id)
    pid = task.get("projectId")
    if not pid:
        raise TaskError("TASK_NO_PROJECT", "任务还没有关联项目，先 task.claim", 409)
    proj_dir = Path(root) / "projects" / pid
    if version not in api.export_versions(proj_dir):
        raise TaskError("VERSION_REQUIRED", f"项目 {pid} 没有导出版本 {version}，先 render 导出", 409)
    cfg = json.loads((proj_dir / "project.json").read_text(encoding="utf-8"))
    status = cfg.get("status")
    if status != "awaiting_review":
        raise TaskError("PROJECT_NOT_READY", f"项目 {pid} 处于 {status}，须为 awaiting_review 才能交付验收", 409)
    latest = cfg["exports"][-1]
    if version != latest.get("version"):
        raise TaskError("VERSION_NOT_LATEST", "交付版本必须是已登记的最新一版，请重新核对。", 409)
    review = api.review_map_api(root, pid)
    if review["version"] != version or review["projectStatus"] != status:
        raise TaskError("PROJECT_NOT_READY", "审片期间项目有变化，请重新核对。", 409)
    errors = review["errors"]
    if errors:
        raise TaskError(errors[0]["code"], errors[0]["text"], 409)
    if task.get('status') == 'delivered':
        # A new cut can supersede one awaiting user review. Preserve the previous
        # delivery and never turn an accepted/cancelled task back into a draft.
        with _lock(root):
            delivered = _read(root, task_id)
            if delivered.get('status') != 'delivered' or delivered.get('projectId') != pid:
                raise TaskError('TASK_CHANGED', '任务已变化，请重新核对。', 409)
            now_cfg = json.loads((proj_dir / 'project.json').read_text(encoding='utf-8'))
            if now_cfg.get('status') != 'awaiting_review' or (now_cfg.get('exports') or [None])[-1] != latest:
                raise TaskError('PROJECT_NOT_READY', '版本已变，请重新核对。', 409)
            if delivered.get('deliveredVersion') == version:
                raise TaskError('TASK_ALREADY_DELIVERED', '这个版本已在等待审片。', 409)
            at = _now()
            delivered.setdefault('history', []).append({'at': at, 'by': 'agent', 'from': 'delivered',
                'to': 'delivered', 'note': note.strip(), 'version': version})
            delivered.update(deliveredVersion=version, deliveryNote=note.strip(), updatedAt=at)
            metrics = delivered.setdefault('metrics', {})
            metrics.update(deliveredAt=at, rounds=int(metrics.get('rounds', 0)) + 1)
            _write(root, delivered)
    else:
        delivered = transition(root, task_id, "delivered", by="agent", note=note,
                               deliveredVersion=version, deliveryNote=note.strip())
    # 复核提示只随本次操作返回，不把会过期的检查结果写入任务单。
    return {**delivered, "preDeliveryReview": {k: review[k] for k in (
        "version", "verdict", "timelineMatched", "warnings", "attention")}}


def accept_for_project(root: Path, project_id: str, version: str | None) -> list[str]:
    """用户在审片页批准成片时，同时验收关联的已交付任务（S11-R1）。返回被验收的任务号。"""
    done = []
    for t in list_tasks(root, "delivered"):
        if t.get("projectId") == project_id:
            transition(root, t["id"], "accepted", by="user", note=f"审片页批准 {version or ''}".strip())
            done.append(t["id"])
    return done


def save_upload(root: Path, task_id: str, filename: str, data: bytes) -> str:
    """工作台上传的任务素材落到 `inbox/<任务号>/`（同名不覆盖，自动加序号）。
    断网重试会把同一个文件再传一次：同名且内容相同就用已有的那份。"""
    get(root, task_id)
    name = Path(str(filename or "")).name
    if not name or name.startswith(".") or not re.match(r"^[^/\\\x00]{1,160}$", name):
        raise TaskError("INVALID_FILENAME", f"非法文件名：{filename!r}", 400)
    box = Path(root) / "inbox" / task_id
    box.mkdir(parents=True, exist_ok=True)
    dest = box / name
    stem, suf, n = dest.stem, dest.suffix, 2
    with _lock(root):
        while dest.exists():
            if dest.stat().st_size == len(data) and dest.read_bytes() == data:
                return f"inbox/{task_id}/{dest.name}"
            dest = box / f"{stem}-{n}{suf}"
            n += 1
        tmp = box / f".{dest.name}.part"  # 写完再改名，中途断掉不留半个文件
        tmp.write_bytes(data)
        tmp.replace(dest)
    return f"inbox/{task_id}/{dest.name}"
