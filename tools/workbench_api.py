#!/usr/bin/env python3
"""本地创作工作台核心后端 API 与安全层（S4）。

纯 Python 3.11 标准库实现（复用仓内 tools.* 契约），零外部依赖：
- 严格路径隔离（safe_resolve + 敏感目录屏蔽）
- 兼容标准 project.json 工程与 html-director 导演工程
- 分镜与参数化配方（tools._recipe.validate_params）严格校验与落盘
- 结构化审片批注（review/feedback.json）与一键 Agent 修订指令拼装
- 受控任务白名单运行器（JobManager）与静态离线审核页生成器
- 拖拽上传素材并复用 tools.media_ingest.ingest 入库
"""
from __future__ import annotations

import html as html_lib
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _hf, _recipe, media_ingest, studio, sync_registry  # noqa: E402

VALID_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
FORBIDDEN_TOP_PARTS = frozenset({
    ".git",
    ".venv",
    ".venv-logs",
    ".venv-whisperx",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
})
ALLOWED_UPLOAD_EXTS = frozenset({
    ".mp4", ".mov", ".mkv", ".webm",
    ".png", ".jpg", ".jpeg", ".webp",
    ".wav", ".mp3", ".m4a", ".aac",
})
MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # 500 MB

ALLOWED_JOB_ACTIONS = frozenset({
    "doctor",
    "sync_registry",
    "plan",
    "assemble",
    "preview",
    "check",
    "render",
    "revise",
    "open_hf_studio",
    "export_static_review",
})


class WorkbenchError(Exception):
    """工作台可预期业务/校验/权限异常，附带 HTTP 状态码与错误码。"""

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


def validate_ident(value: str, label: str = "ID") -> str:
    if not isinstance(value, str) or not VALID_ID_RE.match(value):
        raise WorkbenchError("INVALID_ID", f"非法 {label}：{value!r}（仅允许字母数字与 . _ -）", 400)
    return value


def safe_resolve(root: Path, rel_path: str) -> Path:
    """将相对路径安全解析到 root 下，阻断目录穿越、符号链接逃逸与敏感内部目录。"""
    if not isinstance(rel_path, str) or not rel_path.strip():
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", "空路径不允许访问", 403)
    raw = rel_path.strip().replace("\\", "/")
    if raw.startswith("/") or raw.startswith("~"):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止绝对路径：{rel_path}", 403)
    rel_obj = Path(raw)
    if ".." in rel_obj.parts:
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止路径穿越：{rel_path}", 403)
    if any(part in FORBIDDEN_TOP_PARTS for part in rel_obj.parts):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止访问内部目录：{rel_path}", 403)

    root_resolved = root.resolve()
    target = (root_resolved / rel_obj).resolve()
    if target != root_resolved and not target.is_relative_to(root_resolved):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"路径越界：{rel_path}", 403)
    rel_resolved = target.relative_to(root_resolved)
    if any(part in FORBIDDEN_TOP_PARTS for part in rel_resolved.parts):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"符号链接指向禁止目录：{rel_path}", 403)
    return target


def _read_json_safe(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _rel_posix(root: Path, p: Path) -> str:
    return p.resolve().relative_to(root.resolve()).as_posix()


def _infer_director_meta(proj_dir: Path) -> dict[str, Any]:
    """为未建 project.json 的导演手工项目（如 M1/M2/M3/CRS）推断一致的项目元数据。"""
    timing = _read_json_safe(proj_dir / "timing.json") or {}
    fps = int(timing.get("fps") or 30)
    frames = int(timing.get("totalFrames") or 0)
    width, height = 1080, 1920
    title = proj_dir.name

    html_file = proj_dir / "output_video.html"
    if html_file.is_file():
        head = html_file.read_text(encoding="utf-8", errors="ignore")[:5000]
        m_title = re.search(r"<title>([^<]+)</title>", head)
        if m_title:
            title = m_title.group(1).strip()
        if "1920" in head and ("1080px" in head or "1920px" in head or "16:9" in proj_dir.name.upper()):
            if "1920" in proj_dir.name or "16X9" in proj_dir.name.upper() or re.search(r"--w\s*:\s*1920|width\s*:\s*1920px", head):
                width, height = 1920, 1080
    if "16X9" in proj_dir.name.upper():
        width, height = 1920, 1080

    style_pack = proj_dir / "STYLE_PACK.md"
    style_ref = None
    if style_pack.is_file():
        sp_text = style_pack.read_text(encoding="utf-8", errors="ignore")[:1500]
        m_style = re.search(r"STYLE-\d+@[0-9.]+", sp_text)
        if m_style:
            style_ref = m_style.group(0)

    return {
        "projectId": proj_dir.name,
        "title": title,
        "status": "awaiting_review" if list((proj_dir / "exports").glob("*.mp4")) else "created",
        "createdAt": datetime.fromtimestamp(proj_dir.stat().st_mtime).strftime("%Y-%m-%d"),
        "engine": "html-director",
        "timingDriver": "speech" if (proj_dir / "script.txt").is_file() else "visual",
        "directMode": False,
        "styleRef": style_ref,
        "delivery": {
            "width": width,
            "height": height,
            "fps": fps,
            "audio": "required",
            "format": "mp4",
            **({"frames": frames} if frames else {}),
        },
        "inferred": True,
    }


def _collect_exports(root: Path, proj_dir: Path, cfg: dict[str, Any]) -> list[dict[str, Any]]:
    by_rel: dict[str, dict[str, Any]] = {}
    for idx, exp in enumerate(cfg.get("exports") or []):
        rel_in_proj = str(exp.get("path") or "").strip()
        if not rel_in_proj:
            continue
        p = proj_dir / rel_in_proj
        if p.is_file():
            repo_rel = _rel_posix(root, p)
            st = p.stat()
            by_rel[repo_rel] = {
                "version": exp.get("version") or f"v{idx + 1:03d}",
                "path": rel_in_proj,
                "url": f"/files/{repo_rel}",
                "sizeBytes": st.st_size,
                "mtime": st.st_mtime,
                "sha256": exp.get("sha256"),
                "changes": exp.get("changes") or "",
                "reviewStatus": exp.get("reviewStatus") or "candidate-unreviewed",
                "render": exp.get("render"),
            }

    exp_dir = proj_dir / "exports"
    if exp_dir.is_dir():
        for p in sorted(exp_dir.glob("*.mp4"), key=lambda x: x.stat().st_mtime):
            repo_rel = _rel_posix(root, p)
            if repo_rel in by_rel:
                continue
            st = p.stat()
            m_ver = re.search(r"(v\d+)", p.stem, re.IGNORECASE)
            by_rel[repo_rel] = {
                "version": m_ver.group(1).lower() if m_ver else p.stem,
                "path": p.relative_to(proj_dir).as_posix(),
                "url": f"/files/{repo_rel}",
                "sizeBytes": st.st_size,
                "mtime": st.st_mtime,
                "sha256": None,
                "changes": "",
                "reviewStatus": "candidate-unreviewed",
                "render": None,
            }

    items = list(by_rel.values())
    items.sort(key=lambda x: (x.get("mtime") or 0.0, str(x.get("version") or "")))
    return items


def _collect_previews(root: Path, proj_dir: Path) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for sub in ("previews", "compare"):
        d = proj_dir / sub
        if not d.is_dir():
            continue
        for p in sorted(d.iterdir()):
            if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
                repo_rel = _rel_posix(root, p)
                out.append({
                    "name": p.name,
                    "group": sub,
                    "path": p.relative_to(proj_dir).as_posix(),
                    "url": f"/files/{repo_rel}",
                    "sizeBytes": p.stat().st_size,
                })
    return out


def _collect_checks(proj_dir: Path) -> list[dict[str, Any]]:
    checks_dir = proj_dir / "checks"
    if not checks_dir.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for p in sorted(checks_dir.glob("*.json")):
        # 跳过超大型原始 layout 追踪文件（保留结果摘要文件）
        if p.name in ("hf-check.json", "hf-check-steady.json"):
            continue
        data = _read_json_safe(p)
        if not isinstance(data, dict):
            continue
        out.append({
            "file": p.name,
            "tool": data.get("tool") or p.stem,
            "status": data.get("status") or "unknown",
            "runId": data.get("runId"),
            "checks": data.get("checks") or [],
            "issues": data.get("issues") or [],
            "metrics": data.get("metrics") or {},
            "nextAction": data.get("nextAction"),
        })
    return out


def list_projects(root: Path) -> list[dict[str, Any]]:
    proj_root = root / "projects"
    if not proj_root.is_dir():
        return []
    rows: list[dict[str, Any]] = []
    for d in sorted(proj_root.iterdir()):
        if not d.is_dir() or d.name.startswith("."):
            continue
        pj = _read_json_safe(d / "project.json")
        cfg = pj if isinstance(pj, dict) else _infer_director_meta(d)
        exports = _collect_exports(root, d, cfg)
        previews = _collect_previews(root, d)
        feedback = list_feedback(root, d.name)
        open_fb = sum(1 for f in feedback if f.get("status", "open") == "open")

        thumb_url = previews[-1]["url"] if previews else None
        latest_exp = exports[-1] if exports else None
        has_html = (d / "output_video.html").is_file()
        has_comp = (d / "composition" / "index.html").is_file()
        has_sb = (d / "plan" / "storyboard.json").is_file()

        rows.append({
            "projectId": cfg.get("projectId") or d.name,
            "title": cfg.get("title") or d.name,
            "status": cfg.get("status") or "created",
            "engine": cfg.get("engine") or "hyperframes",
            "timingDriver": cfg.get("timingDriver") or "speech",
            "styleRef": cfg.get("styleRef"),
            "delivery": cfg.get("delivery") or {"width": 1080, "height": 1920, "fps": 30},
            "createdAt": cfg.get("createdAt") or "",
            "directMode": bool(cfg.get("directMode")),
            "inferred": bool(cfg.get("inferred")),
            "exportCount": len(exports),
            "latestExport": latest_exp,
            "previewUrl": thumb_url,
            "hasHtmlPlayer": has_html,
            "hasComposition": has_comp,
            "hasStoryboard": has_sb,
            "openFeedbackCount": open_fb,
            "mtime": d.stat().st_mtime,
        })
    rows.sort(key=lambda r: (-float(r["mtime"]), r["projectId"]))
    return rows


def _find_script_path(proj_dir: Path) -> tuple[Path, str]:
    inp = proj_dir / "inputs" / "script.txt"
    if inp.is_file():
        return inp, inp.read_text(encoding="utf-8", errors="replace")
    top = proj_dir / "script.txt"
    if top.is_file():
        return top, top.read_text(encoding="utf-8", errors="replace")
    return inp, ""


def get_project_detail(root: Path, project_id: str) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

    pj = _read_json_safe(proj_dir / "project.json")
    cfg = pj if isinstance(pj, dict) else _infer_director_meta(proj_dir)
    exports = _collect_exports(root, proj_dir, cfg)
    previews = _collect_previews(root, proj_dir)
    checks = _collect_checks(proj_dir)
    script_path, script_text = _find_script_path(proj_dir)
    storyboard = _read_json_safe(proj_dir / "plan" / "storyboard.json")
    timing = _read_json_safe(proj_dir / "plan" / "timing.json") or _read_json_safe(proj_dir / "timing.json")
    budget = _read_json_safe(proj_dir / "runs" / "budget-ledger.json")
    feedback = list_feedback(root, pid)

    style_pack_path = proj_dir / "STYLE_PACK.md"
    style_pack_md = style_pack_path.read_text(encoding="utf-8", errors="replace") if style_pack_path.is_file() else None

    html_rel = f"projects/{pid}/output_video.html"
    comp_rel = f"projects/{pid}/composition/index.html"
    static_review_rel = f"projects/{pid}/review/index.html"

    return {
        "project": cfg,
        "exports": exports,
        "htmlPlayerUrl": f"/files/{html_rel}" if (root / html_rel).is_file() else None,
        "compositionUrl": f"/files/{comp_rel}" if (root / comp_rel).is_file() else None,
        "staticReviewUrl": f"/files/{static_review_rel}" if (root / static_review_rel).is_file() else None,
        "previews": previews,
        "scriptPath": _rel_posix(root, script_path),
        "script": script_text,
        "storyboard": storyboard,
        "timing": timing,
        "checks": checks,
        "budget": budget,
        "feedback": feedback,
        "agentPrompt": build_agent_prompt(pid, feedback),
        "stylePackMd": style_pack_md,
    }


def _resolve_style_tokens_rel(root: Path, style_ref: str | None) -> str | None:
    if not style_ref:
        return None
    for s in list_styles(root):
        if s["ref"] == style_ref:
            return f"{s['path']}/tokens.json"
    return None


def create_project(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    pid = validate_ident(str(payload.get("projectId") or "").strip(), "projectId")
    title = str(payload.get("title") or "").strip() or pid
    engine = str(payload.get("engine") or "hyperframes")
    if engine not in ("hyperframes", "html-director"):
        raise WorkbenchError("INVALID_ENGINE", f"不支持的渲染引擎：{engine}", 400)
    timing_driver = str(payload.get("timingDriver") or "speech")
    width = int(payload.get("width") or 1080)
    height = int(payload.get("height") or 1920)
    fps = int(payload.get("fps") or 30)
    audio = str(payload.get("audio") or "required")
    direct = bool(payload.get("directMode") or False)
    style_ref = str(payload.get("styleRef") or "").strip() or None
    tokens_rel = _resolve_style_tokens_rel(root, style_ref)

    proj_dir = safe_resolve(root, f"projects/{pid}")
    res = studio.init_project(
        proj_dir,
        title=title,
        style_ref=style_ref,
        tokens_rel=tokens_rel,
        engine=engine,
        timing_driver=timing_driver,
        width=width,
        height=height,
        fps=fps,
        audio=audio,
        direct=direct,
        force=False,
    )
    if res.issues:
        raise WorkbenchError("INIT_FAILED", res.issues[0]["message"], 409, res.issues)

    script_text = str(payload.get("script") or "")
    if script_text.strip():
        (proj_dir / "inputs" / "script.txt").write_text(script_text.rstrip() + "\n", encoding="utf-8")

    if payload.get("createStarterStoryboard", True):
        starter = {
            "fps": fps,
            "timingDriver": timing_driver,
            "scenes": [
                {
                    "sceneId": "SC01",
                    "title": "开场序列",
                    "intensity": "high",
                    "shots": [
                        {
                            "shotId": "S001",
                            "startFrame": 0,
                            "endFrameExclusive": fps * 4,
                            "displayMode": "motion-graphics",
                            "cues": [{"name": "open-title", "frame": 0}],
                        }
                    ],
                }
            ],
        }
        (proj_dir / "plan" / "storyboard.json").write_text(
            json.dumps(starter, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    return get_project_detail(root, pid)


def save_script(root: Path, project_id: str, text: str) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    if not isinstance(text, str):
        raise WorkbenchError("INVALID_SCRIPT", "script 必须为字符串", 400)

    target, _ = _find_script_path(proj_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")
    chars = len(re.sub(r"\s+", "", text))
    return {
        "ok": True,
        "path": _rel_posix(root, target),
        "chars": chars,
        "estimatedSec": round(chars / 4.5, 1) if chars else 0.0,
    }


def _strip_recipe_version(recipe_ref: str) -> str:
    return recipe_ref.split("@", 1)[0].strip()


def validate_storyboard_payload(root: Path, storyboard: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(storyboard, dict):
        return ["storyboard 必须为 JSON 对象"]

    fps = storyboard.get("fps")
    if isinstance(fps, bool) or not isinstance(fps, (int, float)) or fps <= 0:
        errors.append("fps 必须为正数")

    scenes = storyboard.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        errors.append("scenes 必须为非空数组")
        return errors

    seen_scenes: set[str] = set()
    seen_shots: set[str] = set()
    prev_end = 0

    for si, sc in enumerate(scenes):
        if not isinstance(sc, dict):
            errors.append(f"scenes[{si}] 必须为对象")
            continue
        sid = sc.get("sceneId")
        if not isinstance(sid, str) or not sid.strip():
            errors.append(f"scenes[{si}].sceneId 不能为空")
        elif sid in seen_scenes:
            errors.append(f"sceneId 重复：{sid}")
        else:
            seen_scenes.add(sid)

        shots = sc.get("shots")
        if not isinstance(shots, list) or not shots:
            errors.append(f"scenes[{si}] ({sid}) 至少需要 1 个 shot")
            continue

        for hi, sh in enumerate(shots):
            if not isinstance(sh, dict):
                errors.append(f"{sid}.shots[{hi}] 必须为对象")
                continue
            sh_id = sh.get("shotId")
            if not isinstance(sh_id, str) or not sh_id.strip():
                errors.append(f"{sid}.shots[{hi}].shotId 不能为空")
            elif sh_id in seen_shots:
                errors.append(f"shotId 重复：{sh_id}")
            else:
                seen_shots.add(sh_id)

            sf = sh.get("startFrame")
            ef = sh.get("endFrameExclusive")
            if isinstance(sf, bool) or not isinstance(sf, int) or sf < 0:
                errors.append(f"{sh_id}: startFrame 必须为 ≥ 0 的整数")
            if isinstance(ef, bool) or not isinstance(ef, int):
                errors.append(f"{sh_id}: endFrameExclusive 必须为整数")
            if isinstance(sf, int) and isinstance(ef, int):
                if ef <= sf:
                    errors.append(f"{sh_id}: endFrameExclusive ({ef}) 必须大于 startFrame ({sf})")
                if sf < prev_end:
                    errors.append(f"{sh_id}: startFrame ({sf}) 与前序镜头结束帧 ({prev_end}) 重叠或倒序")
                prev_end = max(prev_end, ef)

            recipe_ref = sh.get("recipeRef") or sc.get("recipeRef")
            if recipe_ref:
                rid = _strip_recipe_version(str(recipe_ref))
                manifest = _read_json_safe(root / "scenes" / rid / "manifest.json")
                if not manifest:
                    errors.append(f"{sh_id}: 未找到配方 {recipe_ref}")
                elif "params" in sh:
                    schema = manifest.get("paramsSchema") or {}
                    errors.extend(
                        _recipe.validate_params(sh.get("params"), schema, prefix=f"{sh_id}.params")
                    )
    return errors


def save_storyboard(root: Path, project_id: str, storyboard: Any) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

    errors = validate_storyboard_payload(root, storyboard)
    if errors:
        raise WorkbenchError("STORYBOARD_INVALID", f"分镜校验未通过（{len(errors)} 项）", 400, errors)

    sb_path = proj_dir / "plan" / "storyboard.json"
    sb_path.parent.mkdir(parents=True, exist_ok=True)
    sb_path.write_text(json.dumps(storyboard, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"ok": True, "path": _rel_posix(root, sb_path), "storyboard": storyboard}


def _feedback_path(root: Path, project_id: str) -> Path:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return proj_dir / "review" / "feedback.json"


def _write_feedback(fb_path: Path, items: list[dict[str, Any]]) -> None:
    fb_path.parent.mkdir(parents=True, exist_ok=True)
    fb_path.write_text(
        json.dumps({"items": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def list_feedback(root: Path, project_id: str) -> list[dict[str, Any]]:
    fb_path = _feedback_path(root, project_id)
    data = _read_json_safe(fb_path)
    if isinstance(data, dict) and isinstance(data.get("items"), list):
        items = data["items"]
    elif isinstance(data, list):
        items = data
    else:
        items = []
    items.sort(key=lambda x: (float(x.get("timeSec") or 0.0), str(x.get("id") or "")))
    return items


def add_feedback(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "批注内容须为 JSON 对象", 400)
    comment = str(payload.get("comment") or "").strip()
    if not comment:
        raise WorkbenchError("EMPTY_COMMENT", "批注内容不能为空", 400)

    fb_path = _feedback_path(root, project_id)
    items = list_feedback(root, project_id)
    max_num = 0
    for it in items:
        m = re.match(r"FB-(\d+)", str(it.get("id") or ""))
        if m:
            max_num = max(max_num, int(m.group(1)))

    time_sec = round(max(0.0, float(payload.get("timeSec") or 0.0)), 3)
    fps = int(payload.get("fps") or 30)
    frame = int(payload.get("frame") if payload.get("frame") is not None else round(time_sec * fps))

    entry = {
        "id": f"FB-{max_num + 1:03d}",
        "createdAt": datetime.now().isoformat(timespec="seconds"),
        "timeSec": time_sec,
        "frame": frame,
        "sceneId": str(payload.get("sceneId") or "").strip() or None,
        "shotId": str(payload.get("shotId") or "").strip() or None,
        "category": str(payload.get("category") or "质感"),
        "severity": "must" if payload.get("severity") == "must" else "suggest",
        "comment": comment,
        "status": "open",
        "exportVersion": str(payload.get("exportVersion") or "").strip() or None,
    }
    items.append(entry)
    _write_feedback(fb_path, items)
    return {"item": entry, "items": list_feedback(root, project_id), "agentPrompt": build_agent_prompt(project_id, items)}


def update_feedback(root: Path, project_id: str, fb_id: str, patch: dict[str, Any]) -> dict[str, Any]:
    fb_path = _feedback_path(root, project_id)
    items = list_feedback(root, project_id)
    found = None
    for it in items:
        if it.get("id") == fb_id:
            if "status" in patch and patch["status"] in ("open", "resolved", "ignored"):
                it["status"] = patch["status"]
            if "comment" in patch and str(patch["comment"]).strip():
                it["comment"] = str(patch["comment"]).strip()
            if "severity" in patch and patch["severity"] in ("must", "suggest"):
                it["severity"] = patch["severity"]
            it["updatedAt"] = datetime.now().isoformat(timespec="seconds")
            found = it
            break
    if not found:
        raise WorkbenchError("FEEDBACK_NOT_FOUND", f"未找到批注：{fb_id}", 404)
    _write_feedback(fb_path, items)
    return {"item": found, "items": list_feedback(root, project_id), "agentPrompt": build_agent_prompt(project_id, items)}


def delete_feedback(root: Path, project_id: str, fb_id: str) -> dict[str, Any]:
    fb_path = _feedback_path(root, project_id)
    items = list_feedback(root, project_id)
    new_items = [it for it in items if it.get("id") != fb_id]
    if len(new_items) == len(items):
        raise WorkbenchError("FEEDBACK_NOT_FOUND", f"未找到批注：{fb_id}", 404)
    _write_feedback(fb_path, new_items)
    return {"items": list_feedback(root, project_id), "agentPrompt": build_agent_prompt(project_id, new_items)}


def build_agent_prompt(project_id: str, items: list[dict[str, Any]]) -> str:
    open_items = [it for it in items if it.get("status", "open") == "open"]
    if not open_items:
        return f"项目 `{project_id}` 当前无未处理（open）批注。"
    lines = [
        f"请按工作台审片批注文件 `projects/{project_id}/review/feedback.json` 局部修订项目 `{project_id}`（严禁无关大改）：",
        "",
    ]
    for it in open_items:
        loc = f"@{it.get('timeSec', 0):.2f}s (F{it.get('frame', 0)})"
        scope = "/".join(x for x in (it.get("sceneId"), it.get("shotId")) if x) or "整片"
        sev = "必改" if it.get("severity") == "must" else "建议"
        lines.append(f"- [{it.get('id')}][{sev}][{it.get('category', '质感')}] {loc} · {scope}：{it.get('comment')}")
    lines.append("")
    lines.append("修订后请抽帧看图复验相关时间点并重导成片，再将对应批注标记为 resolved。")
    return "\n".join(lines)


def list_styles(root: Path) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    paths = sorted(root.glob("styles/*/versions/*/tokens.json")) + sorted(root.glob("styles/*/candidates/*/tokens.json"))
    for tp in paths:
        tok = _read_json_safe(tp)
        if not isinstance(tok, dict):
            continue
        style_dir = tp.parent
        design_p = style_dir / "design.md"
        ev_p = style_dir / "tokens.evidence.json"
        design_md = design_p.read_text(encoding="utf-8", errors="replace") if design_p.is_file() else ""
        ev = _read_json_safe(ev_p) or {}
        rules = tok.get("rules") or {}
        locked = tok.get("status") == "approved" or bool(rules.get("locked"))
        ref = f"{tok.get('id')}@{tok.get('version')}"
        out.append({
            "ref": ref,
            "id": tok.get("id"),
            "version": tok.get("version"),
            "status": tok.get("status") or ("candidate" if "candidates" in tp.parts else "draft"),
            "locked": locked,
            "candidate": "candidates" in tp.parts,
            "path": _rel_posix(root, style_dir),
            "note": tok.get("note") or "",
            "canvas": tok.get("canvas") or {},
            "palette": (tok.get("color") or {}).get("palette") or {},
            "typography": tok.get("typography") or {},
            "motion": tok.get("motion") or {},
            "rules": rules,
            "designSummary": "\n".join(design_md.splitlines()[:24]),
            "evidenceChecks": len(ev.get("checks")) if isinstance(ev, dict) and isinstance(ev.get("checks"), list) else (len(ev) if isinstance(ev, dict) else 0),
        })
    out.sort(key=lambda s: (not s["locked"], s["ref"]))
    return out


def list_recipes(root: Path) -> list[dict[str, Any]]:
    scenes_dir = root / "scenes"
    if not scenes_dir.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for d in sorted(scenes_dir.iterdir()):
        if not d.is_dir():
            continue
        mf = _read_json_safe(d / "manifest.json")
        if not isinstance(mf, dict):
            continue
        prev = mf.get("previewRef")
        prev_url = f"/files/{prev}" if prev and (root / str(prev)).exists() else None
        short_ex = _read_json_safe(d / "examples" / "short.json")
        long_ex = _read_json_safe(d / "examples" / "long.json")
        readme_p = d / "README.md"
        readme = readme_p.read_text(encoding="utf-8", errors="replace") if readme_p.is_file() else ""
        out.append({
            "id": mf.get("id") or d.name,
            "version": mf.get("version") or "0.1.0",
            "ref": f"{mf.get('id') or d.name}@{mf.get('version') or '0.1.0'}",
            "status": mf.get("status") or "draft",
            "motionLevel": mf.get("motionLevel") or "M2",
            "capabilityKind": mf.get("capabilityKind") or "scene",
            "semanticTags": mf.get("semanticTags") or [],
            "compatibleStyles": mf.get("compatibleStyles") or [],
            "aspectRatios": mf.get("aspectRatios") or [],
            "durationFrames": mf.get("durationFrames") or {},
            "paramsSchema": mf.get("paramsSchema") or {},
            "previewUrl": prev_url,
            "examples": {"short": short_ex, "long": long_ex},
            "readme": readme,
        })
    return out


def list_media(root: Path, *, query: str = "", media_type: str = "", license_filter: str = "") -> dict[str, Any]:
    cat_path = root / "media" / "catalog.json"
    data = _read_json_safe(cat_path) or {}
    assets = data.get("assets") or []
    q = query.strip().lower()
    out: list[dict[str, Any]] = []
    for a in assets:
        if media_type and a.get("type") != media_type:
            continue
        if license_filter and a.get("license") != license_filter:
            continue
        if q:
            hay = " ".join([
                str(a.get("id") or ""),
                str(a.get("notes") or ""),
                str(a.get("source") or ""),
                " ".join(str(t) for t in (a.get("tags") or [])),
            ]).lower()
            if q not in hay:
                continue
        rel_p = str(a.get("path") or "")
        thumb_p = str(a.get("previewKeyframe") or "")
        out.append({
            **a,
            "url": f"/files/{rel_p}" if rel_p and (root / rel_p).is_file() else None,
            "thumbUrl": f"/files/{thumb_p}" if thumb_p and (root / thumb_p).is_file() else None,
        })
    return {"count": len(out), "assets": out}


def upload_and_ingest_media(
    root: Path,
    *,
    filename: str,
    data: bytes,
    asset_id: str,
    license_str: str = "commercial-ok",
    source_label: str = "workbench-upload",
    tags: list[str] | tuple[str, ...] = (),
    notes: str | None = None,
    convert_cfr_fps: float | None = None,
) -> dict[str, Any]:
    aid = validate_ident(asset_id.strip(), "assetId")
    if not data:
        raise WorkbenchError("EMPTY_FILE", "上传文件为空", 400)
    if len(data) > MAX_UPLOAD_BYTES:
        raise WorkbenchError("FILE_TOO_LARGE", f"文件超过 {MAX_UPLOAD_BYTES // (1024 * 1024)} MB 上限", 413)

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise WorkbenchError("UNSUPPORTED_EXT", f"不支持的文件格式：{ext or '(无后缀)'}", 400)

    if license_str not in sync_registry.LICENSES:
        raise WorkbenchError("INVALID_LICENSE", f"非法授权枚举：{license_str}", 400)

    existing_meta = root / "media" / "footage" / f"{aid}.meta.json"
    if existing_meta.exists():
        raise WorkbenchError("ASSET_EXISTS", f"资产 ID 已存在：{aid}（请更换唯一 ID）", 409)

    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
            tf.write(data)
            tmp_path = Path(tf.name)
        res = media_ingest.ingest(
            root,
            source=tmp_path,
            asset_id=aid,
            license_str=license_str,
            source_label=source_label,
            tags=[t.strip() for t in tags if t and t.strip()],
            convert_cfr_fps=convert_cfr_fps,
            notes=notes,
            sync_index=True,
        )
    finally:
        if tmp_path and tmp_path.exists():
            tmp_path.unlink(missing_ok=True)

    payload = res.to_dict()
    if payload.get("status") in ("fail", "blocked"):
        raise WorkbenchError("INGEST_FAILED", "素材探针或入库校验失败", 400, payload)

    meta = _read_json_safe(root / "media" / "footage" / f"{aid}.meta.json")
    return {"ok": True, "ingest": payload, "asset": meta}


def list_references_and_examples(root: Path) -> dict[str, Any]:
    refs: list[dict[str, Any]] = []
    ref_root = root / "references"
    if ref_root.is_dir():
        for d in sorted(ref_root.iterdir()):
            if not d.is_dir():
                continue
            src = _read_json_safe(d / "source.json") or {}
            kf_dir = d / "keyframes"
            kfs = (
                [f"/files/{_rel_posix(root, p)}" for p in sorted(kf_dir.glob("*.png"))[:8]]
                if kf_dir.is_dir()
                else []
            )
            refs.append({
                "id": d.name,
                "source": src,
                "hasMotionMd": (d / "motion.md").is_file(),
                "keyframes": kfs,
            })

    gex = _read_json_safe(root / "golden-examples" / "index.json") or {}
    examples = []
    for ex in gex.get("examples") or []:
        prev = ex.get("previewRef")
        prev_url = None
        if prev and (root / str(prev)).is_file():
            prev_url = f"/files/{prev}"
        examples.append({**ex, "previewUrl": prev_url})

    return {"references": refs, "goldenPolicy": gex.get("policy"), "examples": examples}


def export_static_review_page(root: Path, project_id: str) -> Path:
    """按 PRD §16 生成可离线打开的单文件静态 HTML 审核页 `projects/<id>/review/index.html`。"""
    detail = get_project_detail(root, project_id)
    proj = detail["project"]
    pid = proj.get("projectId") or project_id
    out_path = safe_resolve(root, f"projects/{pid}/review/index.html")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    def rel_from_review(repo_url: str | None) -> str | None:
        if not repo_url or not repo_url.startswith("/files/"):
            return None
        target = root / repo_url[len("/files/"):]
        return os.path.relpath(target, out_path.parent).replace("\\", "/")

    exports_html = ""
    for ex in detail["exports"]:
        href = rel_from_review(ex["url"])
        exports_html += (
            f"<tr><td>{html_lib.escape(str(ex.get('version')))}</td>"
            f"<td><a href='{html_lib.escape(href or '')}'>{html_lib.escape(ex['path'])}</a></td>"
            f"<td>{round((ex.get('sizeBytes') or 0) / (1024 * 1024), 2)} MB</td>"
            f"<td>{html_lib.escape(str(ex.get('reviewStatus')))}</td></tr>"
        )
    if not exports_html:
        exports_html = "<tr><td colspan='4'>暂无导出成片</td></tr>"

    previews_html = ""
    for pv in detail["previews"]:
        src = rel_from_review(pv["url"])
        previews_html += (
            f"<figure style='margin:0 0 20px'><figcaption style='font-size:12px;color:#71717A;margin-bottom:6px'>"
            f"{html_lib.escape(pv['path'])}</figcaption>"
            f"<img src='{html_lib.escape(src or '')}' style='width:100%;border-radius:6px;border:1px solid #e4e4e7'></figure>"
        )

    checks_html = ""
    for chk in detail["checks"]:
        checks_html += (
            f"<div class='card'><strong>{html_lib.escape(chk['file'])}</strong> "
            f"<span class='badge'>{html_lib.escape(str(chk['status']))}</span>"
            f"<div style='font-size:12px;color:#52525B;margin-top:6px'>检查项 {len(chk['checks'])} · 问题 {len(chk['issues'])}</div></div>"
        )

    fb_html = ""
    for fb in detail["feedback"]:
        fb_html += (
            f"<li><strong>[{html_lib.escape(fb['id'])}]</strong> "
            f"{fb.get('timeSec', 0):.2f}s (F{fb.get('frame', 0)}) · "
            f"{html_lib.escape(str(fb.get('category')))} · "
            f"{html_lib.escape(str(fb.get('comment')))} "
            f"<em>({html_lib.escape(str(fb.get('status')))})</em></li>"
        )
    if not fb_html:
        fb_html = "<li>暂无审核批注</li>"

    delivery = proj.get("delivery") or {}
    html_doc = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>离线审片报告 · {html_lib.escape(str(proj.get('title') or pid))}</title>
<style>
  body {{ margin:0; padding:36px 48px; background:#F7F6F3; color:#18181B; font:14px/1.6 -apple-system,"PingFang SC",sans-serif; }}
  h1,h2 {{ margin:0 0 12px; font-weight:600; letter-spacing:-0.01em; }}
  .meta {{ color:#52525B; font-size:13px; margin-bottom:24px; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; margin-bottom:24px; }}
  .card {{ background:#FFF; border:1px solid rgba(24,24,27,0.08); border-radius:8px; padding:16px; }}
  table {{ width:100%; border-collapse:collapse; background:#FFF; border:1px solid rgba(24,24,27,0.08); margin-bottom:24px; }}
  th,td {{ text-align:left; padding:10px 12px; border-bottom:1px solid rgba(24,24,27,0.06); font-size:13px; }}
  pre {{ background:#FFF; border:1px solid rgba(24,24,27,0.08); border-radius:8px; padding:16px; white-space:pre-wrap; font-size:13px; }}
  .badge {{ display:inline-block; padding:2px 8px; border-radius:999px; background:#F1EFEA; font-size:12px; margin-left:6px; }}
</style>
</head>
<body>
  <h1>{html_lib.escape(str(proj.get('title') or pid))}</h1>
  <div class="meta">项目 ID：{html_lib.escape(pid)} · 引擎：{html_lib.escape(str(proj.get('engine')))} · 画幅：{delivery.get('width', '-')}×{delivery.get('height', '-')} @{delivery.get('fps', 30)}fps · 生成时间：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}</div>
  <h2>导出成片</h2>
  <table><thead><tr><th>版本</th><th>文件</th><th>大小</th><th>审核状态</th></tr></thead><tbody>{exports_html}</tbody></table>
  <h2>质检门禁汇总</h2>
  <div class="grid">{checks_html or '<div class="card">暂无质检报告</div>'}</div>
  <h2>结构化批注（review/feedback.json）</h2>
  <div class="card" style="margin-bottom:24px"><ul>{fb_html}</ul></div>
  <h2>脚本与 Agent 修订指令</h2>
  <pre>{html_lib.escape(detail['script'] or '（无脚本）')}</pre>
  <pre>{html_lib.escape(detail['agentPrompt'])}</pre>
  <h2>联系表与预览图</h2>
  {previews_html or '<div class="card">暂无联系表图</div>'}
</body>
</html>
"""
    out_path.write_text(html_doc, encoding="utf-8")
    return out_path


def _pick_free_port(start: int = 4321) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class JobManager:
    """受控白名单任务运行器：仅允许执行预定义视频工作室动作。"""

    def __init__(self, root: Path):
        self.root = root
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._hf_procs: dict[str, subprocess.Popen] = {}

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = list(self._jobs.values())
        rows.sort(key=lambda j: j["startedAt"], reverse=True)
        return rows[:30]

    def get_job(self, job_id: str) -> dict[str, Any]:
        with self._lock:
            j = self._jobs.get(job_id)
            if not j:
                raise WorkbenchError("JOB_NOT_FOUND", f"未找到任务：{job_id}", 404)
            return dict(j)

    def _build_cli(self, action: str, project_id: str | None, params: dict[str, Any]) -> list[str]:
        py = sys.executable
        if action == "doctor":
            return [py, str(self.root / "tools" / "studio.py"), "doctor"]
        if action == "sync_registry":
            return [py, str(self.root / "tools" / "sync_registry.py"), "--root", str(self.root)]

        if not project_id:
            raise WorkbenchError("PROJECT_REQUIRED", f"动作 {action} 必须提供 projectId", 400)
        pid = validate_ident(project_id, "projectId")
        proj_dir = safe_resolve(self.root, f"projects/{pid}")
        if not proj_dir.is_dir():
            raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

        if action in ("plan", "assemble", "preview", "check", "render"):
            cmd = [py, str(self.root / "tools" / "studio.py"), action, "--project", str(proj_dir)]
            if action == "plan" and params.get("force"):
                cmd.append("--force")
            if action == "render" and params.get("changes"):
                cmd.extend(["--changes", str(params["changes"])])
            return cmd

        if action == "revise":
            kind = str(params.get("kind") or "scene_text")
            if kind not in ("scene_text", "shot_asset", "duration_or_audio", "style_tokens"):
                raise WorkbenchError("INVALID_REVISE_KIND", f"非法修订类型：{kind}", 400)
            cmd = [
                py,
                str(self.root / "tools" / "studio.py"),
                "revise",
                "--project",
                str(proj_dir),
                "--kind",
                kind,
                "--reason",
                str(params.get("reason") or "工作台发起局部修订"),
            ]
            if params.get("sceneId"):
                cmd.extend(["--scene", str(params["sceneId"])])
            if params.get("shotId"):
                cmd.extend(["--shot", str(params["shotId"])])
            if params.get("execute"):
                cmd.append("--execute")
            return cmd

        raise WorkbenchError("ACTION_FORBIDDEN", f"未知动作：{action}", 400)

    def start_job(self, action: str, project_id: str | None = None, params: dict[str, Any] | None = None) -> dict[str, Any]:
        if action not in ALLOWED_JOB_ACTIONS:
            raise WorkbenchError("ACTION_FORBIDDEN", f"不在允许执行白名单内：{action}", 400)
        params = params or {}
        job_id = f"JOB-{datetime.now().strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        now = datetime.now().isoformat(timespec="seconds")

        if action == "export_static_review":
            if not project_id:
                raise WorkbenchError("PROJECT_REQUIRED", "export_static_review 需要 projectId", 400)
            out_path = export_static_review_page(self.root, project_id)
            rel = _rel_posix(self.root, out_path)
            job = {
                "id": job_id,
                "action": action,
                "projectId": project_id,
                "status": "done",
                "startedAt": now,
                "finishedAt": now,
                "exitCode": 0,
                "logs": f"已生成离线审核页：/files/{rel}\n路径：{out_path}",
                "artifactUrl": f"/files/{rel}",
            }
            with self._lock:
                self._jobs[job_id] = job
            return job

        if action == "open_hf_studio":
            if not project_id:
                raise WorkbenchError("PROJECT_REQUIRED", "open_hf_studio 需要 projectId", 400)
            pid = validate_ident(project_id, "projectId")
            proj_dir = safe_resolve(self.root, f"projects/{pid}")
            comp_dir = proj_dir / "composition"
            if not (comp_dir / "index.html").is_file():
                job = {
                    "id": job_id,
                    "action": action,
                    "projectId": pid,
                    "status": "done",
                    "startedAt": now,
                    "finishedAt": now,
                    "exitCode": 0,
                    "logs": "该项目为纯 HTML 导演工程（无 composition/ 目录），工作台审片区已直接内置实时 HTML 播放器，无需另启 HyperFrames Studio。",
                    "studioUrl": f"/files/projects/{pid}/output_video.html",
                }
                with self._lock:
                    self._jobs[job_id] = job
                return job

            port = _pick_free_port()
            cmd = _hf.build_cmd(["preview", "--port", str(port)])
            proc = subprocess.Popen(
                cmd,
                cwd=str(comp_dir),
                env=_hf.hf_env(),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            )
            self._hf_procs[pid] = proc
            studio_url = f"http://127.0.0.1:{port}"
            job = {
                "id": job_id,
                "action": action,
                "projectId": pid,
                "status": "done",
                "startedAt": now,
                "finishedAt": now,
                "exitCode": 0,
                "logs": f"已在隔离遥测关闭状态下启动 HyperFrames Studio：{studio_url}（PID {proc.pid}）",
                "studioUrl": studio_url,
            }
            with self._lock:
                self._jobs[job_id] = job
            return job

        cmd = self._build_cli(action, project_id, params)
        job = {
            "id": job_id,
            "action": action,
            "projectId": project_id,
            "status": "running",
            "startedAt": now,
            "finishedAt": None,
            "exitCode": None,
            "logs": f"$ {' '.join(cmd)}\n",
        }
        with self._lock:
            self._jobs[job_id] = job

        def _worker() -> None:
            try:
                proc = subprocess.Popen(
                    cmd,
                    cwd=str(self.root),
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                )
                assert proc.stdout is not None
                for line in proc.stdout:
                    with self._lock:
                        self._jobs[job_id]["logs"] += line
                rc = proc.wait()
                with self._lock:
                    self._jobs[job_id]["exitCode"] = rc
                    self._jobs[job_id]["status"] = "done" if rc == 0 else "failed"
                    self._jobs[job_id]["finishedAt"] = datetime.now().isoformat(timespec="seconds")
            except Exception as exc:
                with self._lock:
                    self._jobs[job_id]["logs"] += f"\n[异常] {exc}\n"
                    self._jobs[job_id]["exitCode"] = 1
                    self._jobs[job_id]["status"] = "failed"
                    self._jobs[job_id]["finishedAt"] = datetime.now().isoformat(timespec="seconds")

        threading.Thread(target=_worker, daemon=True).start()
        return job

    def shutdown(self) -> None:
        for proc in self._hf_procs.values():
            if proc.poll() is None:
                proc.terminate()
        self._hf_procs.clear()


def get_overview(root: Path, job_manager: JobManager) -> dict[str, Any]:
    projects = list_projects(root)
    styles = list_styles(root)
    recipes = list_recipes(root)
    media = list_media(root)
    refs = list_references_and_examples(root)
    return {
        "stats": {
            "projects": len(projects),
            "styles": len(styles),
            "approvedStyles": sum(1 for s in styles if s["locked"]),
            "recipes": len(recipes),
            "media": media["count"],
            "references": len(refs["references"]),
            "goldenExamples": len(refs["examples"]),
        },
        "recentJobs": job_manager.list_jobs()[:8],
    }
