#!/usr/bin/env python3
"""S6-W4 日常管理与跨项目可观测性账本（独立后端模块）。

职责：
- clone_project：基于白名单目录安全克隆项目并清洗生命周期字段；
- update_project_meta：受控更新项目元数据（title / archived / tags / notes），拦截核心字段篡改；
- collect_studio_ledger：跨项目聚合修订成本、耗时、交付物、审片批注与任务成功率。

模块独立性：不直接导入 workbench_api.py，避免循环依赖。
"""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import workbench_feedback  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

PROJECT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$")
CLONE_REQUIRED_DIRS = ("inputs", "plan")
CLONE_OPTIONAL_DIRS = ("style",)
CLONE_EMPTY_DIRS = ("checks", "exports", "previews", "runs")
ALLOWED_META_FIELDS = frozenset({"title", "archived", "tags", "notes", "engine", "alpha", "previewBackground"})

JOB_SUCCEEDED_STATUSES = frozenset({"done", "done-with-warnings"})
JOB_FAILED_STATUSES = frozenset({"failed", "needs-attention", "cancelled", "interrupted"})


class LedgerError(Exception):
    """日常管理与账本模块可预期业务/校验异常，附带 HTTP 状态码与错误码。"""

    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"ok": False, "code": self.code, "error": self.message}
        if self.details is not None:
            out["details"] = self.details
        return out


def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _is_non_negative_number(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and val >= 0


def _read_json_safe(path: Path) -> Any:
    if not path.is_file() or path.is_symlink():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _atomic_write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _validate_project_id(value: Any, label: str = "projectId") -> str:
    """严格校验项目 ID（仅字母/数字/-/_，且禁止 ..、/、. 开头）。"""
    if not isinstance(value, str) or not PROJECT_ID_RE.match(value):
        raise LedgerError(
            "INVALID_ID",
            f"非法 {label}：{value!r}（仅允许字母、数字、-、_，且须以字母或数字开头）",
            400,
        )
    return value


def _resolve_project_dir(root: Path, pid: str) -> tuple[Path, Path]:
    """解析 projects/<pid> 绝对路径与未解引用路径，阻断符号链接逃逸。"""
    projects_base = root / "projects"
    raw_dir = projects_base / pid
    if projects_base.is_symlink() or raw_dir.is_symlink():
        raise LedgerError("INVALID_ID", f"禁止使用符号链接项目路径：{pid}", 400)
    projects_resolved = projects_base.resolve()
    target = (projects_resolved / pid).resolve()
    if target == projects_resolved or not target.is_relative_to(projects_resolved):
        raise LedgerError("INVALID_ID", f"项目路径越界：{pid}", 400)
    return raw_dir, target


def _copy_tree_safe(src: Path, dst: Path, src_root_resolved: Path, skip: frozenset[str] = frozenset()) -> None:
    """递归拷贝白名单目录，过滤以 . 开头的隐藏条目、全部符号链接及 skip 中的目录名。"""
    if src.name.startswith(".") or src.name in skip or src.is_symlink() or not src.is_dir():
        return
    src_resolved = src.resolve()
    if src_resolved != src_root_resolved and not src_resolved.is_relative_to(src_root_resolved):
        return
    dst.mkdir(parents=True, exist_ok=True)
    for entry in sorted(src.iterdir()):
        if entry.name.startswith(".") or entry.is_symlink():
            continue
        if entry.is_dir():
            _copy_tree_safe(entry, dst / entry.name, src_root_resolved, skip)
        elif entry.is_file():
            entry_resolved = entry.resolve()
            if entry_resolved.is_relative_to(src_root_resolved):
                shutil.copy2(entry, dst / entry.name)


# S15：带这些字样的标签表示「系统样片 / 开发测试片」，工作台把它们收进「样片与测试」（见 workbench/js/ui.js isBench）
BENCH_TAG_RE = re.compile(r"标杆|测试|样例")


def _normalize_tags(val: Any) -> list[str]:
    if not isinstance(val, list) or not all(isinstance(t, str) for t in val):
        raise LedgerError("INVALID_PARAM", "tags 必须为字符串数组", 400)
    normalized_tags: list[str] = []
    for item in val:
        tag = item.strip()
        if not (1 <= len(tag) <= 32):
            raise LedgerError("INVALID_PARAM", "tags 每项去空白后长度须在 1..32 之间", 400)
        normalized_tags.append(tag)
    deduped = list(dict.fromkeys(normalized_tags))
    if len(deduped) > 12:
        raise LedgerError("INVALID_PARAM", "tags 去重后最多允许 12 项", 400)
    return deduped


def clone_project(root: Path, source_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """从现有项目克隆干净副本，保留前置设计资产并剥离运行/审片/交付/审批状态。"""
    src_pid = _validate_project_id(source_id, "sourceId")
    if not isinstance(payload, dict):
        raise LedgerError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    new_pid = _validate_project_id(payload.get("newProjectId"), "newProjectId")

    raw_title = payload.get("title")
    if raw_title is not None and not isinstance(raw_title, str):
        raise LedgerError("INVALID_PARAM", "title 须为字符串", 400)
    custom_title = raw_title.strip() if isinstance(raw_title, str) else ""
    if len(custom_title) > 120:
        raise LedgerError("INVALID_PARAM", "title 长度不能超过 120 个字符", 400)

    raw_inc = payload.get("includeAssets")
    if raw_inc is not None and not isinstance(raw_inc, bool):
        raise LedgerError("INVALID_PARAM", "includeAssets 须为布尔值", 400)
    include_assets = True if raw_inc is None else raw_inc

    src_raw, src_dir = _resolve_project_dir(root, src_pid)
    if not src_raw.exists() or not src_dir.is_dir():
        raise LedgerError("PROJECT_NOT_FOUND", f"未找到源项目：{src_pid}", 404)
    src_cfg = _read_json_safe(src_dir / "project.json")
    if not isinstance(src_cfg, dict):
        raise LedgerError("UNSUPPORTED_PROJECT", f"源项目 {src_pid} 缺少有效的 project.json", 400)

    dst_raw, dst_dir = _resolve_project_dir(root, new_pid)
    if dst_raw.exists() or dst_raw.is_symlink() or dst_dir.exists():
        raise LedgerError("PROJECT_EXISTS", f"目标项目已存在：{new_pid}", 409)

    created = False
    try:
        dst_dir.mkdir(parents=True, exist_ok=False)
        created = True
        src_root_resolved = src_dir.resolve()

        for sub in CLONE_REQUIRED_DIRS:
            _copy_tree_safe(src_dir / sub, dst_dir / sub, src_root_resolved)
            (dst_dir / sub).mkdir(parents=True, exist_ok=True)

        for sub in CLONE_OPTIONAL_DIRS:
            if (src_dir / sub).is_dir() and not (src_dir / sub).is_symlink():
                _copy_tree_safe(src_dir / sub, dst_dir / sub, src_root_resolved)

        if include_assets:
            _copy_tree_safe(src_dir / "assets", dst_dir / "assets", src_root_resolved)
        (dst_dir / "assets").mkdir(parents=True, exist_ok=True)
        if not include_assets or not (dst_dir / "assets" / "assets.json").is_file():
            _atomic_write_json(dst_dir / "assets" / "assets.json", {"assets": []})

        for empty_sub in CLONE_EMPTY_DIRS:
            (dst_dir / empty_sub).mkdir(parents=True, exist_ok=True)

        # 引擎作品源文件（composition/、output_video.html、remotion/ 等）：不带走就克隆出空壳或另一部片
        try:
            engine = engine_registry.for_project(src_cfg)
        except ValueError:
            engine = None
        for rel in engine.clone_sources if engine else ():
            src_path = src_dir / rel
            if src_path.is_symlink():
                continue
            if src_path.is_dir():
                _copy_tree_safe(src_path, dst_dir / rel, src_root_resolved, engine.clone_skip)
            elif src_path.is_file() and src_path.resolve().is_relative_to(src_root_resolved):
                shutil.copy2(src_path, dst_dir / rel)

        now_iso = _now_iso()
        src_title = str(src_cfg.get("title") or src_pid).strip() or src_pid
        new_cfg = dict(src_cfg)
        for stale_key in ("approval", "archived", "archivedAt", "statusHistory"):
            new_cfg.pop(stale_key, None)
        new_cfg["projectId"] = new_pid
        new_cfg["title"] = custom_title or f"{src_title}（副本）"
        new_cfg["status"] = "planned" if (dst_dir / "plan" / "storyboard.json").is_file() else "created"
        new_cfg["exports"] = []
        new_cfg["clonedFrom"] = src_pid
        # 副本是用户自己的新视频：不继承来源的「标杆 / 测试」身份（否则副本被收进「样片与测试」）；调用方给了 tags 就用调用方的
        if "tags" in payload:
            new_cfg["tags"] = _normalize_tags(payload["tags"])
        elif isinstance(src_cfg.get("tags"), list):
            new_cfg["tags"] = [t for t in src_cfg["tags"] if isinstance(t, str) and not BENCH_TAG_RE.search(t)]
        new_cfg["createdAt"] = now_iso
        new_cfg["updatedAt"] = now_iso

        _atomic_write_json(dst_dir / "project.json", new_cfg)
    except Exception:
        if created and dst_dir.exists():
            shutil.rmtree(dst_dir, ignore_errors=True)
        raise

    return {
        "ok": True,
        "projectId": new_pid,
        "clonedFrom": src_pid,
        "project": new_cfg,
    }


def _validate_meta_patch(patch: dict[str, Any]) -> dict[str, Any]:
    """校验元数据更新补丁的白名单字段及约束，返回清洗后的字段字典。"""
    forbidden = sorted(k for k in patch if k not in ALLOWED_META_FIELDS)
    if forbidden:
        raise LedgerError(
            "FIELD_FORBIDDEN",
            f"禁止通过元数据接口修改字段：{', '.join(forbidden)}",
            400,
            {"forbiddenFields": forbidden},
        )

    cleaned: dict[str, Any] = {}
    if "title" in patch:
        val = patch["title"]
        if not isinstance(val, str):
            raise LedgerError("INVALID_PARAM", "title 必须为字符串", 400)
        title_str = val.strip()
        if not (1 <= len(title_str) <= 120):
            raise LedgerError("INVALID_PARAM", "title 去除空白后长度须在 1..120 之间", 400)
        cleaned["title"] = title_str

    if "archived" in patch:
        val = patch["archived"]
        if not isinstance(val, bool):
            raise LedgerError("INVALID_PARAM", "archived 必须为严格布尔值（true/false）", 400)
        cleaned["archived"] = val

    if "tags" in patch:
        cleaned["tags"] = _normalize_tags(patch["tags"])

    if "notes" in patch:
        val = patch["notes"]
        if not isinstance(val, str) or len(val) > 500:
            raise LedgerError("INVALID_PARAM", "notes 须为不超过 500 字的字符串", 400)
        cleaned["notes"] = val

    if "alpha" in patch:  # S12-R1：透明背景是项目属性
        if not isinstance(patch["alpha"], bool):
            raise LedgerError("INVALID_PARAM", "alpha 必须为严格布尔值（true/false）", 400)
        cleaned["alpha"] = patch["alpha"]

    if "previewBackground" in patch:
        val = patch["previewBackground"]
        if not isinstance(val, str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", val):
            raise LedgerError("INVALID_PARAM", "previewBackground 须为 #RRGGBB 颜色", 400)
        cleaned["previewBackground"] = val.upper()

    if "engine" in patch:  # S11-T3：切引擎走接口，不再手改 project.json
        from tools.engines import registry as engine_registry
        val = patch["engine"]
        if val not in engine_registry.ids():
            raise LedgerError("INVALID_PARAM", f"engine 须为 {'/'.join(engine_registry.ids())} 之一", 400)
        cleaned["engine"] = val

    return cleaned


# S13-T1：早期导演手工项目（如 M1/M2/M3/CRS）没有 project.json，元数据由工作台推断。
# 归档、标签等工作台元数据写进旁挂文件，不补写 project.json（会改变引擎识别与推断逻辑）；
# 旁挂文件在项目根目录，不在导演指纹覆盖范围内（_fingerprint._director_fingerprint）。
SIDECAR_META_NAME = "workbench-meta.json"
SIDECAR_META_KEYS = frozenset({"title", "archived", "archivedAt", "tags", "notes", "updatedAt"})


def is_legacy_director(proj_dir: Path) -> bool:
    """无 project.json、靠 output_video.html 推断的导演手工项目。"""
    return not (proj_dir / "project.json").exists() and (proj_dir / "output_video.html").is_file()


def read_sidecar_meta(proj_dir: Path) -> dict[str, Any]:
    """读旁挂元数据，只保留白名单键；有 project.json 的项目一律返回空（以 project.json 为准）。"""
    if not is_legacy_director(proj_dir):
        return {}
    data = _read_json_safe(proj_dir / SIDECAR_META_NAME)
    if not isinstance(data, dict):
        return {}
    return {k: v for k, v in data.items() if k in SIDECAR_META_KEYS}


def _update_sidecar_meta(proj_dir: Path, pid: str, cleaned: dict[str, Any]) -> dict[str, Any]:
    unsupported = sorted(k for k in cleaned if k not in {"title", "archived", "tags", "notes"})
    if unsupported:
        raise LedgerError("UNSUPPORTED_PROJECT",
                          f"项目 {pid} 是没有 project.json 的导演手工项目，只能改 title/archived/tags/notes，不能改 {', '.join(unsupported)}", 400)
    with workbench_feedback.project_lock(proj_dir):
        meta = read_sidecar_meta(proj_dir)
        now_iso = _now_iso()
        for key in ("title", "tags", "notes"):
            if key in cleaned:
                meta[key] = cleaned[key]
        if "archived" in cleaned:
            meta["archived"] = cleaned["archived"]
            if cleaned["archived"]:
                meta["archivedAt"] = now_iso
            else:
                meta.pop("archivedAt", None)
        meta["updatedAt"] = now_iso
        _atomic_write_json(proj_dir / SIDECAR_META_NAME, meta)
    return {"ok": True, "projectId": pid, "project": {"projectId": pid, "inferred": True, **meta}}


def update_project_meta(root: Path, project_id: str, patch: dict[str, Any]) -> dict[str, Any]:
    """按白名单原子更新项目元数据，禁止触碰 status / exports / approval 等核心状态。"""
    pid = _validate_project_id(project_id, "projectId")
    if not isinstance(patch, dict):
        raise LedgerError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)

    raw_dir, proj_dir = _resolve_project_dir(root, pid)
    if not raw_dir.exists() or not proj_dir.is_dir():
        raise LedgerError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

    cleaned = _validate_meta_patch(patch)

    if is_legacy_director(proj_dir):
        return _update_sidecar_meta(proj_dir, pid, cleaned)

    with workbench_feedback.project_lock(proj_dir):
        pj_path = proj_dir / "project.json"
        cfg = _read_json_safe(pj_path)
        if not isinstance(cfg, dict):
            raise LedgerError("UNSUPPORTED_PROJECT", f"项目 {pid} 缺少有效的 project.json", 400)

        now_iso = _now_iso()
        if "title" in cleaned:
            cfg["title"] = cleaned["title"]
        if "archived" in cleaned:
            cfg["archived"] = cleaned["archived"]
            if cleaned["archived"]:
                cfg["archivedAt"] = now_iso
            else:
                cfg.pop("archivedAt", None)
        if "tags" in cleaned:
            cfg["tags"] = cleaned["tags"]
        if "notes" in cleaned:
            cfg["notes"] = cleaned["notes"]
        if "engine" in cleaned and cleaned["engine"] != cfg.get("engine"):
            if cfg.get("status") == "approved":
                raise LedgerError("ENGINE_LOCKED", f"项目 {pid} 已批准，不能改引擎；用 project.clone 另起", 409)
            cfg["engine"] = cleaned["engine"]  # 各引擎门禁按自身指纹判定，旧检查结果自然失效
        delivery_patch = {k: cleaned[k] for k in ("alpha", "previewBackground") if k in cleaned}
        if delivery_patch:
            delivery = cfg.setdefault("delivery", {})
            if any(delivery.get(k) != v for k, v in delivery_patch.items()):
                if cfg.get("status") == "approved":
                    raise LedgerError("ALPHA_LOCKED", f"项目 {pid} 已批准，不能改透明设置；用 project.clone 另起", 409)
                delivery.update(delivery_patch)  # 指纹含 alpha（_fingerprint.alpha_salt），旧检查自然失效
        cfg["updatedAt"] = now_iso

        _atomic_write_json(pj_path, cfg)

    return {"ok": True, "projectId": pid, "project": cfg}


def _count_valid_deliverables(proj_dir: Path) -> int:
    deliv_root = proj_dir / "deliverables"
    if not deliv_root.is_dir() or deliv_root.is_symlink():
        return 0
    count = 0
    for sub in sorted(deliv_root.iterdir()):
        if sub.name.startswith(".") or sub.is_symlink() or not sub.is_dir():
            continue
        manifest = _read_json_safe(sub / "delivery-manifest.json")
        if isinstance(manifest, dict) and bool(manifest):
            count += 1
    return count


def _collect_project_revisions(
    proj_dir: Path,
    project_id: str,
    project_title: str,
    effort_ledger: dict[str, Any] | None,
) -> tuple[list[dict[str, Any]], float, int, float]:
    """读取 REV-*.json 并去重补充 effort-ledger.json 中的 agentRevisions。"""
    records_by_id: dict[str, dict[str, Any]] = {}
    rev_dir = proj_dir / "review" / "revisions"
    if rev_dir.is_dir() and not rev_dir.is_symlink():
        for p in sorted(rev_dir.glob("REV-*.json")):
            if p.name.endswith(".agent.json") or p.is_symlink():
                continue
            data = _read_json_safe(p)
            if not isinstance(data, dict):
                continue
            rev_id = str(data.get("id") or p.stem)
            records_by_id[rev_id] = data

    if isinstance(effort_ledger, dict):
        for entry in effort_ledger.get("agentRevisions") or []:
            if not isinstance(entry, dict):
                continue
            rev_id = str(entry.get("revisionId") or "").strip()
            if not rev_id or rev_id in records_by_id:
                continue
            records_by_id[rev_id] = {
                "id": rev_id,
                "status": entry.get("status") or "unknown",
                "model": entry.get("model"),
                "startedAt": entry.get("startedAt") or entry.get("at") or "",
                "finishedAt": entry.get("finishedAt") or entry.get("at"),
                "fromVersion": entry.get("fromVersion"),
                "toVersion": entry.get("toVersion"),
                "costUsd": entry.get("costUsd"),
                "wallSec": entry.get("wallSec"),
                "feedbackIds": entry.get("feedbackIds") or [],
            }

    cost_sum = 0.0
    unknown_cost = 0
    wall_sum = 0.0
    rows: list[dict[str, Any]] = []

    for rev_id, rev in records_by_id.items():
        raw_cost = rev.get("costUsd")
        known_cost = _is_non_negative_number(raw_cost)
        if known_cost:
            cost_sum += float(raw_cost)
        else:
            unknown_cost += 1

        raw_wall = rev.get("wallSec")
        known_wall = _is_non_negative_number(raw_wall)
        if known_wall:
            wall_sum += float(raw_wall)

        fb_ids = rev.get("feedbackIds")
        rows.append({
            "projectId": project_id,
            "projectTitle": project_title,
            "revisionId": rev_id,
            "status": str(rev.get("status") or "unknown"),
            "model": rev.get("model"),
            "startedAt": str(rev.get("startedAt") or ""),
            "finishedAt": rev.get("finishedAt"),
            "fromVersion": rev.get("fromVersion"),
            "toVersion": rev.get("toVersion"),
            "costUsd": round(float(raw_cost), 6) if known_cost else "unknown",
            "wallSec": round(float(raw_wall), 1) if known_wall else None,
            "feedbackCount": len(fb_ids) if isinstance(fb_ids, list) else 0,
        })

    return rows, cost_sum, unknown_cost, wall_sum


def _collect_job_stats(job_manager: Any | None) -> dict[str, Any]:
    if job_manager is None or not hasattr(job_manager, "list_jobs"):
        return {
            "jobsTotal": 0,
            "jobsSucceeded": 0,
            "jobsFailed": 0,
            "jobsRunning": 0,
            "jobSuccessRate": None,
        }
    raw_jobs = job_manager.list_jobs()
    jobs = [j for j in raw_jobs if isinstance(j, dict)] if isinstance(raw_jobs, list) else []
    total = len(jobs)
    succeeded = sum(1 for j in jobs if j.get("status") in JOB_SUCCEEDED_STATUSES)
    failed = sum(1 for j in jobs if j.get("status") in JOB_FAILED_STATUSES)
    running = sum(1 for j in jobs if j.get("status") == "running")
    rate = round(succeeded / total * 100, 1) if total > 0 else None
    return {
        "jobsTotal": total,
        "jobsSucceeded": succeeded,
        "jobsFailed": failed,
        "jobsRunning": running,
        "jobSuccessRate": rate,
    }


def collect_studio_ledger(root: Path, job_manager: Any | None = None) -> dict[str, Any]:
    """跨项目聚合交付、批注、Agent 修订成本/耗时与后台任务成功率。"""
    proj_root = root / "projects"
    project_rows: list[dict[str, Any]] = []
    all_revisions: list[dict[str, Any]] = []
    by_status: dict[str, int] = {}

    total_exports = 0
    total_deliverables = 0
    total_revisions = 0
    total_cost = 0.0
    total_unknown_cost = 0
    total_wall = 0.0
    total_open_fb = 0
    total_fixed_fb = 0
    archived_projects = 0
    approved_projects = 0

    if proj_root.is_dir() and not proj_root.is_symlink():
        for d in sorted(proj_root.iterdir()):
            if d.name.startswith(".") or d.is_symlink() or not d.is_dir():
                continue
            cfg = _read_json_safe(d / "project.json")
            if not isinstance(cfg, dict):
                continue

            pid = d.name
            title = str(cfg.get("title") or pid)
            status = str(cfg.get("status") or "created")
            archived = bool(cfg.get("archived", False))
            tags = [t for t in (cfg.get("tags") or []) if isinstance(t, str)] if isinstance(cfg.get("tags"), list) else []
            exports_list = cfg.get("exports") if isinstance(cfg.get("exports"), list) else []
            export_count = len(exports_list)

            deliverable_count = _count_valid_deliverables(d)
            feedback_items = workbench_feedback.load(d)
            open_fb = sum(1 for it in feedback_items if it.get("status") in workbench_feedback.PENDING)
            fixed_fb = sum(1 for it in feedback_items if it.get("status") == "fixed")
            verified_fb = sum(1 for it in feedback_items if it.get("status") == "verified")

            effort = _read_json_safe(d / "runs" / "effort-ledger.json")
            effort_dict = effort if isinstance(effort, dict) else None
            revs, cost_sum, unknown_cost, wall_sum = _collect_project_revisions(d, pid, title, effort_dict)

            rev_score = effort_dict.get("reviewerScore") if effort_dict else None
            weighted_score = (
                float(rev_score["weighted"])
                if isinstance(rev_score, dict) and _is_non_negative_number(rev_score.get("weighted"))
                else None
            )
            min_dim_score = (
                float(rev_score["minDim"])
                if isinstance(rev_score, dict) and _is_non_negative_number(rev_score.get("minDim"))
                else None
            )
            user_approved = (
                effort_dict.get("userApproved")
                if effort_dict and isinstance(effort_dict.get("userApproved"), bool)
                else None
            )

            by_status[status] = by_status.get(status, 0) + 1
            if archived:
                archived_projects += 1
            if status == "approved":
                approved_projects += 1

            total_exports += export_count
            total_deliverables += deliverable_count
            total_revisions += len(revs)
            total_cost += cost_sum
            total_unknown_cost += unknown_cost
            total_wall += wall_sum
            total_open_fb += open_fb
            total_fixed_fb += fixed_fb
            all_revisions.extend(revs)

            project_rows.append({
                "projectId": pid,
                "title": title,
                "status": status,
                "engine": str(cfg.get("engine") or "hyperframes"),
                "archived": archived,
                "archivedAt": cfg.get("archivedAt") if archived else None,
                "tags": tags,
                "notes": str(cfg.get("notes") or ""),
                "clonedFrom": cfg.get("clonedFrom"),
                "createdAt": str(cfg.get("createdAt") or ""),
                "updatedAt": str(cfg.get("updatedAt") or ""),
                "exportCount": export_count,
                "deliverableCount": deliverable_count,
                "revisionCount": len(revs),
                "costUsd": round(cost_sum, 6),
                "unknownCostRevisions": unknown_cost,
                "wallSec": round(wall_sum, 1),
                "openFeedbackCount": open_fb,
                "fixedFeedbackCount": fixed_fb,
                "verifiedFeedbackCount": verified_fb,
                "hasEffortLedger": effort_dict is not None,
                "cohort": effort_dict.get("cohort") if effort_dict else None,
                "reviewerScoreWeighted": weighted_score,
                "reviewerScoreMinDim": min_dim_score,
                "userApproved": user_approved,
            })

    # 活跃项目排前，按更新时间倒序；同时间按 projectId 升序
    project_rows.sort(
        key=lambda r: (
            0 if not r["archived"] else 1,
            -_iso_sort_key(r["updatedAt"] or r["createdAt"]),
            r["projectId"],
        )
    )

    all_revisions.sort(
        key=lambda r: (str(r.get("startedAt") or ""), r["projectId"], r["revisionId"]),
        reverse=True,
    )

    total_projects = len(project_rows)
    job_stats = _collect_job_stats(job_manager)
    summary = {
        "totalProjects": total_projects,
        "activeProjects": total_projects - archived_projects,
        "archivedProjects": archived_projects,
        "approvedProjects": approved_projects,
        "byStatus": by_status,
        "totalExports": total_exports,
        "totalDeliverables": total_deliverables,
        "totalRevisions": total_revisions,
        "totalCostUsd": round(total_cost, 6),
        "unknownCostRevisions": total_unknown_cost,
        "totalWallSec": round(total_wall, 1),
        "openFeedbackCount": total_open_fb,
        "fixedFeedbackCount": total_fixed_fb,
        **job_stats,
    }

    return {
        "summary": summary,
        "projects": project_rows,
        "recentRevisions": all_revisions[:20],
    }


def _iso_sort_key(ts: str) -> float:
    if not ts:
        return 0.0
    try:
        return datetime.fromisoformat(ts).timestamp()
    except ValueError:
        return 0.0
