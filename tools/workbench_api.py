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

import hashlib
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
from typing import Any, Callable

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.engines import registry as engine_registry  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools import _hf, _remotion, _recipe, assemble, asset_acquire, benchmark_s4, compile_tokens, deliver as deliver_tool, first_cut, media_ingest, promote, project_state, qc_explain, studio, sync_registry, workbench_frames, workbench_feedback, workbench_jobs, workbench_ledger, workbench_revisions  # noqa: E402
from tools import tasks as tasks_tool  # noqa: E402
from tools import tts_local, voice_book, voice_prepare, task_progress, animatic, taste  # noqa: E402
from tools import director_cues, project_meta, project_timeline, recipe_cards, style_showcase, version_diff  # noqa: E402
from tools import style_plates  # noqa: E402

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
ALLOWED_AUDIO_EXTS = frozenset({".wav", ".mp3", ".m4a", ".aac", ".aiff"})
MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # 500 MB

MEDIA_SYNONYM_MAP: dict[str, tuple[str, ...]] = {
    "暗房": ("darkroom", "obsidian", "macro", "lightbox"),
    "桌面": ("desk", "broll", "audit"),
    "合规": ("compliance", "audit", "legal", "desk"),
    "法务": ("compliance", "audit", "legal", "desk"),
    "审计": ("audit", "compliance", "desk"),
    "空镜": ("broll", "desk", "video"),
    "实拍": ("broll", "footage", "video"),
    "音效": ("sfx", "hit", "whip", "reveal", "draw"),
    "转场": ("transition", "whip", "sfx"),
    "冲击": ("impact", "hit", "sfx"),
    "揭示": ("reveal", "label", "sfx"),
    "字体": ("font", "noto"),
}

ALLOWED_JOB_ACTIONS = frozenset({
    "doctor",
    "sync_registry",
    "min_regression",
    "plan",
    "assemble",
    "preview",
    "check",
    "render",
    "revise",
    "tts_preview",
    "tts_local",
    "voice_prepare",
    "align_audio",
    "audio_mix",
    "first_cut",
    "compare_variants",
    "draft_scene_preview",
    "open_hf_studio",
    "open_engine_studio",
    "export_static_review",
    "toolbox_run",
    "html_package",
    "export_animatic", "reframe", "repair_preview", "director_trials",
})
PROJECT_WRITE_ACTIONS = frozenset({
    "plan",
    "assemble",
    "preview",
    "check",
    "render",
    "revise",
    "tts_preview",
    "tts_local",
    "voice_prepare",
    "align_audio",
    "audio_mix",
    "first_cut",
    "toolbox_run",
    "html_package",
    "export_animatic", "reframe", "repair_preview", "director_trials",
})
ACTION_TIMEOUT_SEC: dict[str, float] = {
    "html_package": 900.0,
    "director_trials": 7200.0, "repair_preview": 3600.0, "export_animatic": 1800.0, "reframe": 900.0,
    "render": 1200.0,
    "first_cut": 1800.0,
    "assemble": 300.0,
    "check": 300.0,
    "plan": 300.0,
    "preview": 300.0,
    "revise": 600.0,
    "audio_mix": 300.0,
    "align_audio": 300.0,
    "tts_preview": 180.0,
    "tts_local": 1800.0,  # 本机 TTS 首次加载模型较慢（S13-P2 实测见 ADR-016）
    "voice_prepare": 300.0,
    "compare_variants": 300.0,
    "doctor": 180.0,
    "sync_registry": 180.0,
    "min_regression": 300.0,
    "toolbox_run": 3600.0,
}

# S8-J5：工具箱页可对项目素材运行的本机工具（参数逐项白名单；全部在断网沙箱内执行，见 tools/_local_tools.py）
TOOLBOX_RUNNERS: dict[str, dict[str, Any]] = {
    "matte": {"label": "抠像（rembg）", "script": "tools/matte.py", "tool": "rembg", "input": "media",
              "options": {"model": ["general", "human"]}},
    "upscale": {"label": "超分（Real-ESRGAN）", "script": "tools/upscale.py", "tool": "realesrgan", "input": "media",
                "options": {"model": ["photo", "anime", "animevideo"], "scale": [2, 3, 4]}},
    "blender": {"label": "Blender 渲染", "script": "tools/blender_render.py", "tool": "blender", "input": "script",
                "options": {"encode": ["mov", "webm", "none"]}},
    "manim": {"label": "Manim 公式镜头", "script": "tools/manim_clip.py", "tool": "manim", "input": "script",
              "options": {"quality": ["l", "m", "h", "k"]}, "needsScene": True},
    "effectcraft": {"label": "EffectCraft 合成", "script": "tools/effectcraft_render.py", "tool": "effectcraft",
                    "input": "script", "exts": [".jsx"], "options": {"format": ["prores", "webm"]}},
}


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


def _wrap_domain_error(exc: first_cut.FirstCutError | workbench_ledger.LedgerError) -> WorkbenchError:
    return WorkbenchError(exc.code, exc.message, exc.status, exc.details)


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
    if any(
        part in FORBIDDEN_TOP_PARTS or (part.startswith(".") and part not in (".", ""))
        for part in rel_obj.parts
    ):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止访问内部或隐藏路径：{rel_path}", 403)

    root_resolved = root.resolve()
    target = (root_resolved / rel_obj).resolve()
    if target != root_resolved and not target.is_relative_to(root_resolved):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"路径越界：{rel_path}", 403)
    rel_resolved = target.relative_to(root_resolved)
    if any(
        part in FORBIDDEN_TOP_PARTS or (part.startswith(".") and part not in (".", ""))
        for part in rel_resolved.parts
    ):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"符号链接指向禁止路径：{rel_path}", 403)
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
    """为未建 project.json 的导演手工项目推断元数据；口径统一在 tools/project_meta.py（S14-T1.1）。"""
    return project_meta.infer_director_meta(proj_dir)


def _export_variants(root: Path, proj_dir: Path, exp: dict[str, Any]) -> list[dict[str, Any]]:
    """S12：版本的派生文件（透明母版、HTML 作品包、三底联系表），只读展示与下载。"""
    items: list[tuple[str, str, str | None]] = []
    am = exp.get("alphaMaster")
    if isinstance(am, dict) and am.get("path"):
        items.append(("alpha", str(am["path"]), "透明母版 MOV"))
        items.append(("alpha-sheet", f"checks/alpha-sheet-{exp.get('version')}.png", "三底联系表"))
    for pk in exp.get("packages") or []:
        if isinstance(pk, dict) and pk.get("kind") == "html" and pk.get("path"):
            ok = (pk.get("verify") or {}).get("status") == "pass"
            items.append(("html", str(pk["path"]), "HTML 作品" if ok else "HTML 作品（验证未通过）"))
    for item in exp.get("variants") or []:
        if isinstance(item, dict) and item.get("path") and item.get("sourceSha256") == exp.get("sha256"):
            items.append((str(item.get("kind")), str(item["path"]),
                          {"no-subtitle": "无字幕版", "no-voice": "无配音版"}.get(str(item.get("kind")))))
    out: list[dict[str, Any]] = []
    for kind, rel, label in items:
        try:
            f = safe_resolve(proj_dir, rel)
        except WorkbenchError:
            continue
        if f.is_file():
            out.append({"kind": kind, "label": label, "path": rel, "name": f.name,
                        "url": f"/files/{_rel_posix(root, f)}", "sizeBytes": f.stat().st_size})
    return out


def _collect_exports(root: Path, proj_dir: Path, cfg: dict[str, Any]) -> list[dict[str, Any]]:
    by_rel: dict[str, dict[str, Any]] = {}
    for idx, exp in enumerate(cfg.get("exports") or []):
        rel_in_proj = str(exp.get("path") or "").strip()
        if not rel_in_proj:
            continue
        try:
            p = safe_resolve(proj_dir, rel_in_proj)
        except WorkbenchError:
            continue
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
                "hasReviewTimeline": bool(exp.get("reviewTimelineSha256")),
                "reviewFormat": exp.get("reviewFormat"),
                "changes": exp.get("changes") or "",
                "reviewStatus": exp.get("reviewStatus") or "candidate-unreviewed",
                "render": exp.get("render"),
                "omitsEdit": exp.get("omitsEdit"),
                "renderedAt": exp.get("renderedAt"),
                "variants": _export_variants(root, proj_dir, exp),
            }

    registered = {e.get("version") for e in cfg.get("exports") or []}
    exp_dir = proj_dir / "exports"
    if exp_dir.is_dir():
        for p in sorted(exp_dir.glob("*.mp4"), key=lambda x: x.stat().st_mtime):
            repo_rel = _rel_posix(root, p)
            if repo_rel in by_rel:
                continue
            st = p.stat()
            m_ver = re.search(r"(v\d+)", p.stem, re.IGNORECASE)
            if m_ver and m_ver.group(1).lower() in registered:
                continue  # 同号散片不能代替已登记的成片，即使原文件丢失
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

    # 登记顺序与批准门禁、终检一致。复制旧文件或新放入的散片不能抢占最新版。
    versions = {e.get("path"): i for i, e in enumerate(cfg.get("exports") or [])}
    items = list(by_rel.values())
    items.sort(key=lambda x: (versions.get(x["path"], -1), x.get("mtime") or 0.0, str(x.get("version") or "")))
    return items


def _collect_revision_frames(root: Path, proj_dir: Path) -> dict[str, list[dict[str, Any]]]:
    frames_root = proj_dir / "review" / "frames"
    out: dict[str, list[dict[str, Any]]] = {}
    if not frames_root.is_dir():
        return out
    for sub in sorted(frames_root.iterdir()):
        if not sub.is_dir() or sub.name.startswith("."):
            continue
        items: list[dict[str, Any]] = []
        for p in sorted(sub.iterdir()):
            if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
                repo_rel = _rel_posix(root, p)
                items.append({
                    "name": p.name,
                    "path": p.relative_to(proj_dir).as_posix(),
                    "url": f"/files/{repo_rel}",
                    "sizeBytes": p.stat().st_size,
                })
        if items:
            out[sub.name] = items
    return out


def _collect_deliverables(root: Path, proj_dir: Path) -> list[dict[str, Any]]:
    """扫描 projects/<id>/deliverables/<ver>/ 下的正式/草案交付包并按创建时间倒序排列。"""
    deliv_root = proj_dir / "deliverables"
    if not deliv_root.is_dir():
        return []
    rows: list[dict[str, Any]] = []
    for sub in sorted(deliv_root.iterdir()):
        if not sub.is_dir() or sub.name.startswith("."):
            continue
        ver = sub.name
        man_path = sub / "delivery-manifest.json"
        md_path = sub / "DELIVERY.md"
        man = _read_json_safe(man_path) if man_path.is_file() else {}
        if not isinstance(man, dict):
            man = {}
        zip_name = str(man.get("zipFile") or f"{proj_dir.name}-{ver}-delivery.zip")
        zip_path = sub / zip_name
        if not zip_path.is_file():
            zips = sorted(sub.glob("*-delivery.zip"))
            zip_path = zips[0] if zips else zip_path
        cats = man.get("categories") or {}
        cat_counts = {
            k: (len(v) if isinstance(v, list) else int(v or 0))
            for k, v in cats.items()
        } if isinstance(cats, dict) else {}
        mtime = sub.stat().st_mtime
        # 包名可带 -d2 后缀。只公开交付时为来源成片生成的字幕，用户自带的字幕仍留在包内。
        source = man.get("sourceExport") if isinstance(man.get("sourceExport"), dict) else {}
        stem = Path(source.get("path") or ver).stem
        srt = sub / "01-video" / f"{stem}.srt"
        srt_url = None
        if man.get("subtitles") == "written" and srt.is_file():
            files = cats.get("video") if isinstance(cats, dict) else None
            entry = next((item for item in (files if isinstance(files, list) else []) if isinstance(item, dict)
                          and item.get("path") == srt.relative_to(sub).as_posix()), None)
            if not source or (entry and entry.get("sha256") == file_sha256(srt)):
                srt_url = f"/files/{_rel_posix(root, srt)}"
        rows.append({
            "version": man.get("version") or ver,
            "sourceExport": source or None,
            "srtUrl": srt_url,
            "subtitles": man.get("subtitles"),
            "draft": bool(man.get("draft", False)),
            "approved": bool(man.get("approved", False)),
            "status": man.get("status") or "",
            "createdAt": man.get("createdAt") or "",
            "zipName": zip_path.name if zip_path.is_file() else None,
            "zipUrl": f"/files/{_rel_posix(root, zip_path)}" if zip_path.is_file() else None,
            "zipBytes": zip_path.stat().st_size if zip_path.is_file() else 0,
            "manifestUrl": f"/files/{_rel_posix(root, man_path)}" if man_path.is_file() else None,
            "deliveryMdUrl": f"/files/{_rel_posix(root, md_path)}" if md_path.is_file() else None,
            "categoryCounts": cat_counts,
            "limitations": man.get("limitations") or [],
            "licenseCheck": man.get("licenseCheck"),
            "_mtime": mtime,
        })
    rows.sort(key=lambda r: (str(r.get("createdAt") or ""), float(r.pop("_mtime", 0.0))), reverse=True)
    return rows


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


from tools.board_images import collect as _board_images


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
        open_fb = sum(1 for f in feedback if f.get("status", "open") in workbench_feedback.PENDING)
        fixed_fb = sum(1 for f in feedback if f.get("status") == "fixed")
        # S15：已交给 Agent、还没改好的意见（草稿不算），首页据此判断「轮到 Agent」
        submitted = [f for f in feedback if not f.get("draft") and f.get("author") != "agent"
                     and f.get("status", "open") in (workbench_feedback.PENDING | {"in_progress"})]
        sent_fb = len(submitted)

        thumb_url = previews[-1]["url"] if previews else None
        latest_exp = exports[-1] if exports else None
        cover = _cover_info(root, d) or {}
        duration = None
        if latest_exp and cover.get("version") == latest_exp["version"]:
            duration = _probe_duration(d / latest_exp["path"])
        has_html = (d / "output_video.html").is_file()
        has_comp = (d / "composition" / "index.html").is_file()
        has_sb = (d / "plan" / "storyboard.json").is_file()

        rows.append({
            "projectId": d.name,  # 目录名是接口寻址的唯一依据（复制项目时 project.json 里的旧 ID 不可信）
            "title": cfg.get("title") or d.name,
            "status": cfg.get("status") or "created",
            "engine": cfg.get("engine") or "hyperframes",
            "timingDriver": cfg.get("timingDriver") or "speech",
            "styleRef": cfg.get("styleRef"),
            "styleId": style_showcase._style_of(cfg, d) or None,  # 没有 styleRef 时从 STYLE_PACK.md 推断，供「参考它的风格」
            "delivery": cfg.get("delivery") or {"width": 1080, "height": 1920, "fps": 30},
            "createdAt": cfg.get("createdAt") or "",
            "updatedAt": cfg.get("updatedAt") or cfg.get("createdAt") or "",
            "archived": bool(cfg.get("archived", False)),
            "tags": cfg.get("tags") if isinstance(cfg.get("tags"), list) else [],
            "notes": str(cfg.get("notes") or ""),
            "directMode": bool(cfg.get("directMode")),
            "inferred": bool(cfg.get("inferred")),
            "exportCount": len(exports),
            "latestExport": latest_exp,
            "boardImages": _board_images(root, d),
            "previewUrl": thumb_url,
            "durationSec": duration,
            "coverUrl": cover.get("url") if latest_exp and cover.get("version") == latest_exp["version"] else None,
            "draftFeedbackCount": sum(1 for f in feedback if f.get("draft")),
            "hasHtmlPlayer": has_html,
            "hasComposition": has_comp,
            "hasStoryboard": has_sb,
            "openFeedbackCount": open_fb,
            "fixedFeedbackCount": fixed_fb,
            "sentFeedbackCount": sent_fb,
            "inProgressFeedbackCount": sum(f.get("status") == "in_progress" for f in submitted),
            # S15：首页「最近完成」写验收的是第几版（任务单只记得第一次交付的版本）
            "approvedVersion": (cfg.get("approval") or {}).get("version") if isinstance(cfg.get("approval"), dict) else None,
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


def resolve_project_audio(root: Path, proj_dir: Path, cfg: dict[str, Any] | None = None) -> dict[str, Any] | None:
    """按优先级解析项目配音：真实上传 voice.*（有新鲜的 voice-norm 派生版则用它）> project.audio.voice > voice-tts.*。

    source：uploaded（真人）/ tts-local（本机 AI 合成，S13-P2）/ tts-preview（macOS say 占位）。
    """
    inputs_dir = proj_dir / "inputs"
    candidates: list[tuple[Path, str]] = []
    if inputs_dir.is_dir():
        up_path, _ = voice_prepare.pick_uploaded(proj_dir)
        if up_path is not None:
            candidates.append((up_path, "uploaded"))
        tts_kind = voice_prepare.tts_kind(proj_dir)
        audio_cfg = (cfg or {}).get("audio") or {}
        if isinstance(audio_cfg.get("voice"), str) and audio_cfg["voice"].strip():
            try:
                vp = safe_resolve(proj_dir, audio_cfg["voice"].strip())
                if vp.is_file() and vp.suffix.lower() in ALLOWED_AUDIO_EXTS:
                    src_kind = tts_kind if vp.stem.startswith("voice-tts") else "uploaded"
                    candidates.append((vp, src_kind))
            except WorkbenchError:
                pass
        _, tts_voices = voice_prepare.classify(proj_dir)
        candidates += [(p, tts_kind) for p in tts_voices]
    for cand, src_kind in candidates:
        info = {
            "path": _rel_posix(root, cand),
            "url": f"/files/{_rel_posix(root, cand)}",
            "name": cand.name,
            "sizeBytes": cand.stat().st_size,
            "source": src_kind,
            "normalized": cand.name == voice_prepare.NORM_NAME,
        }
        if src_kind == "tts-local":
            meta = tts_local.read_meta(proj_dir) or {}
            info["tts"] = {k: meta.get(k) for k in ("engine", "voice", "model", "license")}
        return info
    return None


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

    review_reports: list[dict[str, str]] = []
    for rp_rel in ("checks/review-report.md", "compare/compare.md", "compare/blind-compare.md"):
        rp = proj_dir / rp_rel
        if rp.is_file():
            review_reports.append({
                "name": rp_rel,
                "path": _rel_posix(root, rp),
                "content": rp.read_text(encoding="utf-8", errors="replace"),
            })

    run_summary = benchmark_s4.summarize_project_runs(proj_dir)

    audio_info = resolve_project_audio(root, proj_dir, cfg)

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
        "qc": qc_explain.explain(proj_dir) if (proj_dir / "project.json").is_file() else None,
        "cover": _cover_info(root, proj_dir),
        "reviewReports": review_reports,
        "runSummary": run_summary,
        "audioInput": audio_info,
        "budget": budget,
        "feedback": feedback,
        "revisions": workbench_revisions.list_revisions(proj_dir, feedback),
        "revisionFrames": _collect_revision_frames(root, proj_dir),
        "deliverables": _collect_deliverables(root, proj_dir),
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


def get_toolbox(root: Path) -> dict[str, Any]:
    """S8-J5 工具箱：catalog.json 全部条目 + 本机重依赖工具就绪状态 + 可运行工具的参数白名单。"""
    from tools import _local_tools
    cat = json.loads((root / "system" / "toolbox" / "catalog.json").read_text(encoding="utf-8"))
    local = _local_tools.status()
    runners = []
    for rid, spec in TOOLBOX_RUNNERS.items():
        st = local[spec["tool"]]
        runners.append({"id": rid, "label": spec["label"], "input": spec["input"], "options": spec["options"],
                        "exts": spec.get("exts", [".py"]) if spec["input"] == "script" else None,
                        "needsScene": bool(spec.get("needsScene")), "installed": st["installed"],
                        "version": st["version"], "installer": st["installer"]})
    return {"items": cat.get("items", []), "ratings": cat.get("ratings"), "checkedAt": cat.get("checkedAt"),
            "localTools": {k: {"version": v["version"], "installed": v["installed"], "installer": v["installer"]}
                           for k, v in local.items()},
            "runners": runners}


def _toolbox_cli(root: Path, proj_dir: Path, params: dict[str, Any]) -> list[str]:
    from tools import _local_tools
    rid = str(params.get("tool") or "")
    spec = TOOLBOX_RUNNERS.get(rid)
    if spec is None:
        raise WorkbenchError("INVALID_PARAM", f"未知工具：{rid!r}", 400)
    name = str(params.get("name") or "")
    if not _local_tools.NAME_RE.match(name):
        raise WorkbenchError("INVALID_PARAM", "产物名只能含字母、数字、-、_（≤64）", 400)
    rel = str(params.get("input") or "")
    if not rel or rel.startswith("-"):
        raise WorkbenchError("INVALID_PARAM", "缺少输入文件", 400)
    try:
        target = _local_tools.inside(proj_dir, rel)
    except _local_tools.ToolError as exc:
        raise WorkbenchError("PATH_FORBIDDEN", str(exc), 400) from exc
    exts = (_local_tools.IMAGE_EXT | _local_tools.VIDEO_EXT) if spec["input"] == "media" else set(spec.get("exts", [".py"]))
    if not target.is_file() or target.suffix.lower() not in exts:
        kind = "图片/视频" if spec["input"] == "media" else f" {'/'.join(sorted(exts))} 脚本"
        raise WorkbenchError("INVALID_PARAM", f"输入须为项目内已存在的{kind}：{rel}", 400)
    flag = "--input" if spec["input"] == "media" else "--script"
    cmd = [sys.executable, str(root / spec["script"]), "--project", str(proj_dir), flag,
           target.relative_to(proj_dir.resolve()).as_posix(), "--name", name]
    for key, allowed in spec["options"].items():
        if params.get(key) in (None, ""):
            continue
        val = params[key]
        if val not in allowed and str(val) not in [str(a) for a in allowed]:
            raise WorkbenchError("INVALID_PARAM", f"{key} 只能是 {allowed}", 400)
        cmd += [f"--{key}", str(val)]
    if spec.get("needsScene"):
        scene = str(params.get("scene") or "")
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,63}", scene):
            raise WorkbenchError("INVALID_PARAM", "需要合法的场景类名 scene", 400)
        cmd += ["--scene", scene]
    return cmd


def list_engines() -> dict[str, Any]:
    """渲染引擎清单（S7）：前端引擎筛选、新建项目与 Studio 按钮都从这里读取，不在前端写死。"""
    return {"engines": engine_registry.public_list(), "default": engine_registry.DEFAULT}


def create_project(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    pid = validate_ident(str(payload.get("projectId") or "").strip(), "projectId")
    title = str(payload.get("title") or "").strip() or pid
    engine = str(payload.get("engine") or engine_registry.DEFAULT)
    if engine not in engine_registry.ids():
        raise WorkbenchError("INVALID_ENGINE", f"不支持的渲染引擎：{engine}", 400)
    timing_driver = str(payload.get("timingDriver") or "speech")
    try:
        width = int(payload.get("width") or 1080)
        height = int(payload.get("height") or 1920)
        fps = int(payload.get("fps") or 30)
    except (TypeError, ValueError) as exc:
        raise WorkbenchError("INVALID_PARAM", f"画幅或帧率参数须为整数：{exc}", 400) from exc
    default_audio = "required" if timing_driver == "speech" else "none"
    audio = str(payload.get("audioPolicy") or payload.get("audio") or default_audio).strip()
    if audio not in ("required", "optional", "none"):
        raise WorkbenchError("INVALID_PARAM", f"不支持的音频策略：{audio!r}", 400)
    direct = bool(payload.get("directMode") or False)
    style_ref = str(payload.get("styleRef") or "").strip() or None
    plate = style_plates.resolve(root, style_ref) if style_ref else None
    if plate:
        style_ref, folder = plate
        tokens_rel = _rel_posix(root, folder / "tokens.json")
    else:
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
    if payload.get("alpha") is True:  # S12-R1：透明项目
        pj = proj_dir / "project.json"
        cfg = json.loads(pj.read_text(encoding="utf-8"))
        cfg.setdefault("delivery", {}).update({"alpha": True, "previewBackground": "#808080"})
        pj.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 若选择无预设风格且引擎需要装配（hyperframes / remotion），自动初始化项目本地可编辑 style/tokens.json 以免装配/检查断链
    if not tokens_rel and engine_registry.get(engine).supports.get("assemble") and not (proj_dir / "style" / "tokens.json").is_file():
        fallback_tok = next(
            (p for p in (
                *sorted(root.glob("styles/*/versions/*/tokens.json")),
                *sorted(root.glob("styles/*/candidates/*/tokens.json")),
            ) if p.is_file()),
            None,
        )
        if fallback_tok is not None:
            tok_data = _read_json_safe(fallback_tok)
            if isinstance(tok_data, dict):
                tok_data["id"] = f"{pid}-STYLE"
                tok_data["version"] = "0.1.0"
                tok_data["status"] = "draft"
                tok_data["rules"] = {**(tok_data.get("rules") or {}), "locked": False}
                tok_data["canvas"] = {**(tok_data.get("canvas") or {}), "width": width, "height": height, "fps": fps}
                (proj_dir / "style").mkdir(parents=True, exist_ok=True)
                (proj_dir / "style" / "tokens.json").write_text(
                    json.dumps(tok_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
                )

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
                            "displayMode": "motion",
                            "cues": [{"name": "open-title", "frame": 0}],
                        }
                    ],
                }
            ],
        }
        if (plate and engine == "hyperframes" and (width, height) == (1080, 1920) and not payload.get("alpha")
                and (root / "scenes/SCN-style-plate/manifest.json").is_file()):
            starter["scenes"][0].update(recipeRef="SCN-style-plate@0.1.0",
                                        params=style_plates.params(script_text or title))
        (proj_dir / "plan" / "storyboard.json").write_text(
            json.dumps(starter, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    return get_project_detail(root, pid)


def _ensure_writable(proj_dir: Path) -> None:
    """S14-T1.2：归档项目与无 project.json 的导演手工项目，工作台一律只读。"""
    reason = project_meta.readonly_reason(proj_dir)
    if reason:
        raise WorkbenchError("PROJECT_READONLY", reason, 409)


def save_script(root: Path, project_id: str, text: str) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    _ensure_writable(proj_dir)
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

        sc_recipe_ref = sc.get("recipeRef")
        if sc_recipe_ref:
            rdir = _recipe.resolve_recipe_dir(root, str(sc_recipe_ref))  # S11-T2.4：按版本解析（主目录/归档/候选）
            manifest = _read_json_safe(rdir / "manifest.json") if rdir else None
            if not manifest:
                errors.append(f"{sid}: 未找到配方 {sc_recipe_ref}")
            elif "params" in sc:
                schema = manifest.get("paramsSchema") or {}
                errors.extend(
                    _recipe.validate_params(sc.get("params"), schema, prefix=f"{sid}.params")
                )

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

            sh_recipe_ref = sh.get("recipeRef")
            if sh_recipe_ref:
                rdir = _recipe.resolve_recipe_dir(root, str(sh_recipe_ref))
                manifest = _read_json_safe(rdir / "manifest.json") if rdir else None
                if not manifest:
                    errors.append(f"{sh_id}: 未找到配方 {sh_recipe_ref}")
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
    _ensure_writable(proj_dir)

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


def _feedback_proj_dir(root: Path, project_id: str) -> Path:
    return _feedback_path(root, project_id).parent.parent


def _fb_error(exc: workbench_feedback.FeedbackError) -> WorkbenchError:
    return WorkbenchError(exc.code, str(exc), exc.status)


def list_feedback(root: Path, project_id: str) -> list[dict[str, Any]]:
    return workbench_feedback.load(_feedback_proj_dir(root, project_id))


def _locate_shot(proj_dir: Path, frame: int) -> tuple[str | None, str | None]:
    """按分镜帧区间找出批注所在的 Scene / Shot；分镜缺失或越界时返回 (None, None)。"""
    try:
        sb = json.loads((proj_dir / "plan" / "storyboard.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None, None
    for sc in (sb.get("scenes") or []) if isinstance(sb, dict) else []:
        for sh in sc.get("shots") or []:
            try:
                if int(sh["startFrame"]) <= frame < int(sh["endFrameExclusive"]):
                    return sc.get("sceneId"), sh.get("shotId")
            except (KeyError, TypeError, ValueError):
                continue
    return None, None


def _feedback_context(root: Path, project_id: str, proj_dir: Path, entry: dict[str, Any], point: Any) -> dict[str, Any]:
    """S14-T1.6：批注自动带上画面位置、所在旁白句与截图（截图失败不影响记批注）。"""
    extra: dict[str, Any] = {}
    if isinstance(point, dict):
        try:
            x, y = float(point.get("x")), float(point.get("y"))
        except (TypeError, ValueError):
            x = y = -1.0
        if 0.0 <= x <= 1.0 and 0.0 <= y <= 1.0:
            extra["point"] = {"x": round(x, 4), "y": round(y, 4)}
            box = point.get("box")
            if isinstance(box, dict):
                try:
                    left, top, width, height = [float(box[k]) for k in ("left", "top", "width", "height")]
                except (ValueError, TypeError, KeyError):
                    raise WorkbenchError("INVALID_PARAM", "请重新框选画面。", 400)
                if not (0 <= left < left + width <= 1.000001 and 0 <= top < top + height <= 1.000001):
                    raise WorkbenchError("INVALID_PARAM", "框选范围超出画面。", 400)
                extra["point"]["box"] = dict(left=left, top=top, width=width, height=height)
    try:
        version = entry.get("exportVersion")
        tl = project_timeline.build(root, project_id, version)
        snapshot = tl.get("snapshot")
        if snapshot or (not tl.get("snapshotExpected") and (not version or tl["binding"]["state"] == "in-sync")):
            t = float(entry["timeSec"])
            line = next((s for s in (snapshot or tl)["sentences"] if s["startSec"] <= t < s["endSec"]), None)
            if line:
                extra["line"] = line["text"]
            if snapshot:
                extra["frame"] = round(t * snapshot["fps"])
                shot = next((sh for sh in snapshot["shots"] if sh["startFrame"] <= extra["frame"] < sh["endFrameExclusive"]), None)
                if shot and not entry.get("sceneId"):
                    extra.update(sceneId=shot["sceneId"], shotId=shot["shotId"])
            elif not entry.get("sceneId"):
                extra["sceneId"], extra["shotId"] = _locate_shot(proj_dir, entry["frame"])
    except (project_timeline.TimelineError, OSError, KeyError, ValueError):
        pass
    ver = entry.get("exportVersion")
    if ver and re.fullmatch(r"v\d{3,}", str(ver)):
        try:
            res = workbench_frames.grab(root.resolve(), f"projects/{project_id}", [float(entry["timeSec"])], version=str(ver), tag=entry["id"])
            if res.artifacts:
                extra["screenshot"] = (root.resolve() / res.artifacts[0]).resolve().relative_to(proj_dir.resolve()).as_posix()
        except Exception:  # noqa: BLE001 — 截图是锦上添花，任何失败都只是不带图
            pass
    return extra


def add_feedback(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "批注内容须为 JSON 对象", 400)
    comment = str(payload.get("comment") or "").strip()
    if not comment:
        raise WorkbenchError("EMPTY_COMMENT", "批注内容不能为空", 400)

    proj_dir = _feedback_proj_dir(root, project_id)
    with workbench_feedback.project_lock(proj_dir):
        items = workbench_feedback.load(proj_dir)
        max_num = 0
        for it in items:
            m = re.match(r"FB-(\d+)", str(it.get("id") or ""))
            if m:
                max_num = max(max_num, int(m.group(1)))

        try:
            time_sec = round(max(0.0, float(payload.get("timeSec") or 0.0)), 3)
            fps = int(payload.get("fps") or 30)
            frame = int(payload.get("frame") if payload.get("frame") is not None else round(time_sec * fps))
        except (TypeError, ValueError) as exc:
            raise WorkbenchError("INVALID_PARAM", f"时间或帧号参数非法：{exc}", 400) from exc

        attr = str(payload.get("attribution") or "local-project").strip()
        if attr not in promote.ATTRIBUTION_CATEGORIES:
            attr = "local-project"

        scene_id = str(payload.get("sceneId") or "").strip() or None
        shot_id = str(payload.get("shotId") or "").strip() or None

        now = datetime.now().isoformat(timespec="seconds")
        entry = {
            "id": f"FB-{max_num + 1:03d}",
            "createdAt": now,
            "timeSec": time_sec,
            "frame": frame,
            "sceneId": scene_id,
            "shotId": shot_id,
            "category": str(payload.get("category") or "质感"),
            "attribution": attr,
            "severity": "must" if payload.get("severity") == "must" else "suggest",
            "comment": comment,
            "status": "open",
            "exportVersion": str(payload.get("exportVersion") or "").strip() or None,
            "history": [{"at": now, "by": "user", "from": None, "to": "open"}],
        }
        if payload.get("preserve") is True:
            entry["preserve"] = True
        if payload.get("range") == "range":
            try:
                end = float(payload.get("endSec"))
            except (TypeError, ValueError):
                end = -1
            if not time_sec < end < float('inf'):
                raise WorkbenchError("INVALID_PARAM", "请选择有效的结束时间。", 400)
            entry.update(range="range", endSec=end)
        elif payload.get("range") == "all":
            entry["range"] = "all"
        if payload.get("draft") is True:  # S15：看片页先记下，点「交给 Agent 改」才提交；草稿不进修订指令
            entry["draft"] = True
        entry.update(_feedback_context(root, project_id, proj_dir, entry, payload.get("point")))
        items.append(entry)
        workbench_feedback.save(proj_dir, items)
        items = workbench_feedback.load(proj_dir)
    return {"item": entry, "items": items, "agentPrompt": build_agent_prompt(project_id, items)}


def submit_drafts(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """只交出用户看到的那批草稿。另一窗口修改、删除或提交过任一条，整批保留。"""
    expected = payload.get("drafts") if isinstance(payload, dict) else None
    if not isinstance(expected, list) or not expected or not all(isinstance(f, dict) for f in expected):
        raise WorkbenchError("INVALID_PARAM", "请选择要提交的意见。", 400)
    proj_dir = _feedback_proj_dir(root, project_id)
    with workbench_feedback.project_lock(proj_dir):
        items = workbench_feedback.load(proj_dir)
        drafts = {it["id"]: it for it in items if it.get("draft") and it["status"] == "open"}
        now = datetime.now().isoformat(timespec="seconds")
        for snapshot in expected:
            item = drafts.pop(str(snapshot.get("id")), None)
            if item is None or item != snapshot:
                raise WorkbenchError("DRAFT_CHANGED", "意见已在其他窗口变动，本次没有提交。请刷新后核对。", 409)
            item.pop("draft")
            item.update(submittedAt=now, updatedAt=now)
        workbench_feedback.save(proj_dir, items)
    return {"items": items}


def update_feedback(root: Path, project_id: str, fb_id: str, patch: dict[str, Any]) -> dict[str, Any]:
    """工作台界面发起的修改，一律视为用户操作（Agent 运行时没有 HTTP 权限）。"""
    if not isinstance(patch, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "修改内容须为 JSON 对象", 400)
    proj_dir = _feedback_proj_dir(root, project_id)
    with workbench_feedback.project_lock(proj_dir):
        items = workbench_feedback.load(proj_dir)
        try:
            found = workbench_feedback.find(items, fb_id)
            if "expected" in patch and found != patch["expected"]:
                raise WorkbenchError("FEEDBACK_CHANGED", "这条意见已在其他窗口变动。请刷新后核对。", 409)
            if patch.get("discardDraft") is True:
                if (set(patch) != {"discardDraft", "expected"} or not found.get("draft") or found["status"] != "open"):
                    raise WorkbenchError("DRAFT_CHANGED", "草稿已变化，请刷新后核对。", 409)
                items.remove(found)
                workbench_feedback.save(proj_dir, items)
                return {"items": items}
            if patch.get("editDraft") is True:
                if (not found.get("draft") or set(patch) != {"expected", "editDraft", "comment"}
                        or found["status"] != "open"):
                    raise WorkbenchError("DRAFT_CHANGED", "草稿已变化，请刷新后核对。", 409)
                if not str(patch.get("comment") or "").strip():
                    raise WorkbenchError("EMPTY_COMMENT", "请写下要改的内容。", 400)
            if patch.get("takeBack") is True:
                if (set(patch) != {"takeBack", "expected"} or found["status"] != "in_progress"
                        or found.get("draft") or found.get("author") == "agent"):
                    raise WorkbenchError("FEEDBACK_CHANGED", "只能收回正在处理的本人意见，请刷新后核对。", 409)
                from tools.revision_inbox import _base
                found["releasedFromVersion"] = _base(found)
                workbench_feedback.transition(found, "open", by="user", note="已收回，等待重新接手。")
                found.pop("revisionId", None)
            if found["status"] == "in_progress" and any(k in patch for k in ("status", "comment", "severity")):
                raise workbench_feedback.FeedbackError("FEEDBACK_LOCKED", f"{fb_id} 正在修订中，任务结束后再操作", 409)
            if "status" in patch and patch["status"]:
                workbench_feedback.transition(found, str(patch["status"]), by="user", note=patch.get("note"))
        except workbench_feedback.FeedbackError as exc:
            raise _fb_error(exc) from exc
        if "comment" in patch and str(patch["comment"]).strip():
            found["comment"] = str(patch["comment"]).strip()
        if "severity" in patch and patch["severity"] in ("must", "suggest"):
            found["severity"] = patch["severity"]
        if patch.get("submit") is True and found.get("draft"):
            found.pop("draft", None)
            found["submittedAt"] = datetime.now().isoformat(timespec="seconds")
        found["updatedAt"] = datetime.now().isoformat(timespec="seconds")
        workbench_feedback.save(proj_dir, items)
        items = workbench_feedback.load(proj_dir)
    return {"item": found, "items": items, "agentPrompt": build_agent_prompt(project_id, items)}


def delete_feedback(root: Path, project_id: str, fb_id: str) -> dict[str, Any]:
    proj_dir = _feedback_proj_dir(root, project_id)
    with workbench_feedback.project_lock(proj_dir):
        items = workbench_feedback.load(proj_dir)
        try:
            target = workbench_feedback.find(items, fb_id)
        except workbench_feedback.FeedbackError as exc:
            raise _fb_error(exc) from exc
        if target["status"] == "in_progress":
            raise WorkbenchError("FEEDBACK_LOCKED", f"{fb_id} 正在修订中，不能删除", 409)
        new_items = [it for it in items if it.get("id") != fb_id]
        workbench_feedback.save(proj_dir, new_items)
    return {"items": new_items, "agentPrompt": build_agent_prompt(project_id, new_items)}


def build_agent_prompt(project_id: str, items: list[dict[str, Any]], ids: list[str] | None = None) -> str:
    """生成「修订交接指令」：用户复制到自己的 Codex / Claude Code 会话（ADR-013，工作台不拉起 Agent）。"""
    chosen = [it for it in items if it.get("status", "open") in workbench_feedback.PENDING and not it.get("draft")
              and (not ids or it.get("id") in ids)]
    if not chosen:
        return f"项目 `{project_id}` 当前没有待处理的批注。"
    proj = f"projects/{project_id}"
    times = [round(float(it.get("timeSec") or 0), 2) for it in chosen]
    mark = (".venv/bin/python tools/ops.py call feedback.mark --json "
            f"'{{\"projectId\":\"{project_id}\",\"feedbackId\":\"FB-xxx\",\"status\":\"…\"}}'")
    lines = [
        f"在 AI Video Studio 仓库里局部修订项目 `{project_id}`。遵守 AGENTS.md 与 system/workflows/revise-video.md："
        f"只改 `{proj}/` 内的文件，严禁无关大改，不改已批准的风格、配方与其他项目。",
        "",
        f"## 待处理批注（`{proj}/review/feedback.json`）",
    ]
    for it in chosen:
        loc = f"@{float(it.get('timeSec') or 0):.2f}s (F{it.get('frame', 0)})"
        scope = "/".join(x for x in (it.get("sceneId"), it.get("shotId")) if x) or "整片"
        sev = "必改" if it.get("severity") == "must" else "建议"
        attr_tag = it.get("attribution") or "local-project"
        lines.append(f"- [{it.get('id')}][{sev}][{it.get('category', '质感')} · {attr_tag}] {loc} · {scope}：{it.get('comment')}")
        ctx_bits = []
        if it.get("exportVersion"):
            ctx_bits.append(f"看的是 {it['exportVersion']}")
        if it.get("line"):
            ctx_bits.append(f"旁白「{it['line']}」")
        pt = it.get("point")
        if isinstance(pt, dict) and "x" in pt and "y" in pt:
            ctx_bits.append(f"用户点在画面横 {round(float(pt['x']) * 100)}%、纵 {round(float(pt['y']) * 100)}% 处")
        if it.get("range") == "range" and it.get("endSec") is not None:
            ctx_bits.append(f"区间结束于 {it['endSec']} 秒")
        elif it.get("range") == "all":
            ctx_bits.append("适用于全片")
        if it.get("preserve"):
            ctx_bits.append("请保留所选内容，交付前对照原版")
        if isinstance(pt, dict) and isinstance(pt.get("box"), dict):
            rect = pt["box"]
            if all(k in rect for k in ("left", "top", "width", "height")):
                ctx_bits.append("框选区域（左、上、宽、高）" + "、".join(f"{rect[k]:.1%}" for k in ("left", "top", "width", "height")))
        if it.get("screenshot"):
            ctx_bits.append(f"截图 `{proj}/{it['screenshot']}`")
        if ctx_bits:
            lines.append("  - " + "；".join(ctx_bits))
        reopen_notes = [h.get("note") for h in it.get("history") or [] if h.get("to") == "reopened" and h.get("note")]
        if reopen_notes:
            lines.append(f"  - 用户退回说明：{reopen_notes[-1]}")
    lines += [
        "",
        "## 做法（工具用 MCP 服务 avs 或 tools/ops.py，二者等价）",
        f"1. 开工前把上面每条批注标为修订中：feedback.mark status=in_progress（命令行：{mark}）。",
        "2. 修改工程 → project.check 通过 → project.render 导出新版本；读 render 写出的 checks/output.json，"
        "与批注相关的 needs-review / fail 要继续修，无关的也要如实告诉用户。",
        f"3. 抽帧自查：project.frames，times={times}，compare=<旧版本>，around=6，tag=FIX-<新版本>，逐张看图，"
        "确认问题解决且没有引入新问题。",
        "4. 修好的批注：feedback.mark status=fixed，version=<新版本>，note=一句话说明做了什么；"
        "修不好的：status=open，note 写明原因。不要带着自己已发现的缺陷标 fixed。",
        "5. 不要把批注标为 verified，也不要批准项目：用户会在工作台审片页逐条对照确认。",
    ]
    return "\n".join(lines)


def style_showcases(root: Path) -> dict[str, Any]:
    """S14-T3.2：每个风格 ID 一部代表成片与三个值得看的时刻（同 ID 的各版本合成一张卡时用）。"""
    ids = sorted({p.parts[-4] for p in root.glob("styles/*/*/*/tokens.json")
                  if not (p.parent / "plate.json").is_file()})
    out: dict[str, Any] = {}
    for sid in ids:
        try:
            sc = style_showcase.pick(root, sid)
        except (OSError, ValueError):
            sc = None
        if sc:
            out[sid] = sc
    return out


style_display_name = style_showcase.style_display_name  # S14：实现移到 style_showcase，这里保留旧名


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
        plate = style_plates.metadata(style_dir)
        out.append({
            **({"plate": plate} if plate else {}),
            "ref": ref,
            "id": tok.get("id"),
            "version": tok.get("version"),
            "status": tok.get("status") or ("candidate" if "candidates" in tp.parts else "draft"),
            "locked": locked,
            "candidate": "candidates" in tp.parts,
            "path": _rel_posix(root, style_dir),
            "note": tok.get("note") or "",
            "displayName": "暗房审片台（票据）" if plate and plate["index"] == 30 else style_display_name(design_md),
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
            **recipe_cards.card_for(root, str(mf.get("id") or d.name)),
        })
    return out


def _expand_query_terms(query: str) -> list[str]:
    tokens = [t.strip().lower() for t in re.split(r"[\s,，/]+", query) if t.strip()]
    expanded: list[str] = []
    for tok in tokens:
        if tok not in expanded:
            expanded.append(tok)
        for zh_kw, aliases in MEDIA_SYNONYM_MAP.items():
            if zh_kw in tok or tok in zh_kw:
                for al in aliases:
                    if al not in expanded:
                        expanded.append(al)
    return expanded


MEDIA_SLOTS = ("mediaSrc", "mediaAsset")
STILL_EXTS = {".mov", ".mp4", ".webm", ".m4v", ".mkv"}


def media_still_api(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """S14-T3.5：从项目里的一段视频取一帧 PNG（保留透明通道），给去背景 / 放大的前后对照看。

    只读源文件；结果缓存在 previews/stills/，同一文件同一时刻不重复取。
    """
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"项目不存在：{pid}", 404)
    rel = str((payload or {}).get("path") or "").strip()
    src = (proj_dir / rel).resolve()
    try:
        src.relative_to(proj_dir.resolve())
    except ValueError as exc:
        raise WorkbenchError("PATH_OUTSIDE_PROJECT", "只能取项目目录里的视频", 400) from exc
    if not src.is_file() or src.suffix.lower() not in STILL_EXTS:
        raise WorkbenchError("FILE_NOT_FOUND", f"项目里没有这段视频：{rel}", 404)
    try:
        t = max(0.0, float((payload or {}).get("t", 0) or 0))
    except (TypeError, ValueError) as exc:
        raise WorkbenchError("INVALID_PARAM", "t 须为秒数", 400) from exc
    if t == 0:
        t = (_probe_duration(src) or 0) / 2
    st = src.stat()
    key = hashlib.sha1(f"{rel}|{st.st_size}|{st.st_mtime_ns}|{t:.2f}".encode()).hexdigest()[:16]
    out = proj_dir / "previews" / "stills" / f"{key}.png"
    if not out.is_file():
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = out.with_suffix(".tmp.png")
        proc = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", f"{t:.3f}", "-i", str(src), "-frames:v", "1",
                               "-vf", "scale='min(720,iw)':-2", "-pix_fmt", "rgba", str(tmp)],
                              capture_output=True, text=True, timeout=60, check=False)
        if proc.returncode != 0 or not tmp.is_file():
            tmp.unlink(missing_ok=True)
            raise WorkbenchError("FRAME_GRAB_FAILED", f"取帧失败：{proc.stderr.strip()[-200:]}", 500)
        os.replace(tmp, out)
    out_rel = _rel_posix(proj_dir, out)
    return {"path": out_rel, "url": f"/files/projects/{pid}/{out_rel}", "timeSec": round(t, 2)}


def use_media_api(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """S14-T3.4：把素材库里的一项用到项目里。

    先复制进项目并登记 assets.json（沿用 asset_acquire：授权不是 commercial-ok 的拒绝）；
    给了 sceneId 且该幕配方有素材位（mediaSrc / mediaAsset）时，再把素材位指向它——只改这一幕。
    没有素材位（或导演直写项目）时只导入，由前端记一条批注交给 Agent。
    """
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    _ensure_writable(proj_dir)
    cfg = _read_json_safe(proj_dir / "project.json") or {}
    if cfg.get("status") == "approved":
        raise WorkbenchError("PROJECT_APPROVED", "项目已批准，不能再换素材；要改请先克隆一份", 409)
    asset_id = validate_ident(str(payload.get("assetId") or ""), "assetId")
    cat = (_read_json_safe(root / "media" / "catalog.json") or {}).get("assets") or []
    asset = next((a for a in cat if isinstance(a, dict) and a.get("id") == asset_id), None)
    if asset is None:
        raise WorkbenchError("ASSET_NOT_FOUND", f"素材库里没有 {asset_id}", 404)
    if asset.get("type") not in ("image", "video"):
        raise WorkbenchError("ASSET_TYPE_UNSUPPORTED", "只有图片和视频能放进镜头；音效、字体请在批注里告诉 Agent", 400)
    res = asset_acquire.acquire({"provider": "local", "path": asset.get("path"), "license": asset.get("license"),
                                 "tags": asset.get("tags") or [], "remoteId": asset_id},
                                project=proj_dir, root=root, asset_id=asset_id, purpose="工作台「加入本镜」")
    if res.status in ("blocked", "fail") or not res.artifacts:
        msg = "；".join(str(i.get("message") or "") for i in res.issues) or "导入失败"
        raise WorkbenchError(str(res.issues[0].get("code")) if res.issues else "ASSET_IMPORT_FAILED", msg, 400)
    rel = res.artifacts[0]
    out: dict[str, Any] = {"assetId": asset_id, "path": rel, "url": f"/files/projects/{pid}/{rel}",
                           "license": asset.get("license"), "bound": None}
    scene_id = str(payload.get("sceneId") or "").strip()
    if not scene_id:
        return out
    scene_id = validate_ident(scene_id, "sceneId")
    sb = _read_json_safe(proj_dir / "plan" / "storyboard.json")
    scene = next((sc for sc in (sb or {}).get("scenes") or [] if sc.get("sceneId") == scene_id), None)
    if scene is None:
        raise WorkbenchError("SCENE_NOT_FOUND", f"分镜里没有 {scene_id}", 404)
    ref = scene.get("recipeRef")
    recipe_dir = _recipe.resolve_recipe_dir(root, str(ref)) if ref else None
    props = ((_read_json_safe(recipe_dir / "manifest.json") or {}).get("paramsSchema") or {}).get("properties") if recipe_dir else None
    slot = next((k for k in MEDIA_SLOTS if isinstance(props, dict) and k in props), None)
    if slot is None:
        out["reason"] = "这一幕的配方没有素材位" if ref else "这一幕没有绑定配方（导演直写），画面由 Agent 写"
        return out
    params = scene.setdefault("params", {})
    out["bound"] = {"sceneId": scene_id, "slot": slot, "from": params.get(slot) or None, "to": rel}
    params[slot] = rel
    save_storyboard(root, pid, sb)
    return out


def list_media(root: Path, *, query: str = "", media_type: str = "", license_filter: str = "") -> dict[str, Any]:
    cat_path = root / "media" / "catalog.json"
    data = _read_json_safe(cat_path) or {}
    assets = data.get("assets") or []
    terms = _expand_query_terms(query) if query.strip() else []
    scored: list[tuple[int, dict[str, Any]]] = []
    for a in assets:
        if media_type and a.get("type") != media_type:
            continue
        if license_filter and a.get("license") != license_filter:
            continue
        hits = 0
        if terms:
            hay = " ".join([
                str(a.get("id") or ""),
                str(a.get("notes") or ""),
                str(a.get("source") or ""),
                str(a.get("type") or ""),
                " ".join(str(t) for t in (a.get("tags") or [])),
            ]).lower()
            hits = sum(1 for t in terms if t in hay)
            if hits == 0:
                continue
        rel_p = str(a.get("path") or "")
        thumb_p = str(a.get("previewKeyframe") or "")
        item = {
            **a,
            "url": f"/files/{rel_p}" if rel_p and (root / rel_p).is_file() else None,
            "thumbUrl": f"/files/{thumb_p}" if thumb_p and (root / thumb_p).is_file() else None,
        }
        scored.append((hits, item))
    if terms:
        scored.sort(key=lambda x: (-x[0], str(x[1].get("id") or "")))
    out = [x[1] for x in scored]
    return {"count": len(out), "assets": out, "expandedTerms": terms}


def preferences_api(root: Path, body=None, *, write=False) -> dict:
    try:
        return taste.change(root, body) if write else taste.load(root)
    except FileExistsError as exc:
        raise WorkbenchError("PREFERENCES_CHANGED", str(exc), 409) from exc
    except (ValueError, OSError, KeyError, RuntimeError) as exc:
        raise WorkbenchError("INVALID_PREFERENCE", str(exc), 400) from exc


def choose_art_api(root: Path, project_id: str, body):
    from tools import art_direction
    project = safe_resolve(root, "projects/" + validate_ident(project_id, "projectId"))
    try:
        with workbench_feedback.project_lock(project):
            current = animatic_api(root, project_id)
            art_direction.save(project, current, body)
            return animatic_api(root, project_id)
    except FileExistsError as exc:
        raise WorkbenchError("ART_CHANGED", str(exc), 409) from exc
    except PermissionError as exc:
        raise WorkbenchError("PROJECT_READONLY", str(exc), 403) from exc
    except (ValueError, OSError) as exc:
        raise WorkbenchError("INVALID_ART", str(exc), 400) from exc


def visual_review_api(root: Path, project_id: str, version: str):
    from tools import visual_review
    project = safe_resolve(root, "projects/" + validate_ident(project_id, "projectId"))
    try:
        return visual_review.inspect(project, version)
    except (ValueError, OSError, RuntimeError, KeyError, ArithmeticError, TypeError, subprocess.TimeoutExpired) as exc:
        raise WorkbenchError("VISUAL_REVIEW_FAILED", str(exc), 400) from exc


def animatic_api(root: Path, project_id: str) -> dict:
    project = safe_resolve(root, "projects/" + validate_ident(project_id, "projectId"))
    try:
        return animatic.plan(project)
    except (ValueError, OSError, RuntimeError, KeyError, ArithmeticError, TypeError) as exc:
        raise WorkbenchError("INVALID_ANIMATIC", str(exc), 400) from exc


def evidence_api(root: Path, project_id: str, body: Any = None, *, write: bool = False) -> dict:
    from tools import evidence
    project = safe_resolve(root, "projects/" + validate_ident(project_id, "projectId"))
    if not project.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", "找不到项目", 404)
    try:
        if not write:
            return evidence.inspect(project)
        if not isinstance(body, dict):
            raise ValueError("需要逐句来源记录")
        with workbench_feedback.project_lock(project):
            return evidence.update(project, body)
    except FileExistsError as exc:
        raise WorkbenchError("EVIDENCE_CHANGED", str(exc), 409) from exc
    except PermissionError as exc:
        raise WorkbenchError("PROJECT_READONLY", str(exc), 409) from exc
    except (ValueError, OSError) as exc:
        raise WorkbenchError("INVALID_EVIDENCE", str(exc), 400) from exc


def voice_book_api(root: Path, project_id: str) -> dict:
    project = safe_resolve(root, "projects/" + validate_ident(project_id, "projectId"))
    if not project.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", "找不到项目", 404)
    current = resolve_project_audio(root, project, project_meta.load_cfg(project))
    try:
        return voice_book.describe(project, safe_resolve(root, current["path"]) if current else None)
    except (ValueError, OSError) as exc:
        raise WorkbenchError("VOICE_READ_FAILED", "无法读取配音历史，请检查录音目录", 409) from exc


def upload_project_audio(
    root: Path,
    project_id: str,
    *,
    filename: str,
    data: bytes,
) -> dict[str, Any]:
    """为项目导入真实口播/配音文件至 inputs/voice<ext> 并返回 ffprobe 元数据。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    if not data:
        raise WorkbenchError("EMPTY_FILE", "音频文件为空", 400)
    if len(data) > MAX_UPLOAD_BYTES:
        raise WorkbenchError("FILE_TOO_LARGE", "音频文件超过大小限制", 413)

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTS:
        raise WorkbenchError("UNSUPPORTED_AUDIO_EXT", f"不支持的音频格式：{ext or '(无后缀)'}", 400)

    if (proj_dir / "project.json").exists():
        _ensure_writable(proj_dir)
    inputs_dir = safe_resolve(proj_dir, "inputs")
    inputs_dir.mkdir(parents=True, exist_ok=True)
    dst = inputs_dir / f"voice{ext}"
    with tempfile.TemporaryDirectory(dir=inputs_dir, prefix=".audio-") as stage:
        incoming = Path(stage) / dst.name
        incoming.write_bytes(data)
        try:
            meta = media_ingest.probe_media_meta(incoming)
            if meta.get("mediaType") != "audio" or not meta.get("durationSec"):
                raise ValueError("缺少有效音轨")
            subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-i", str(incoming),
                            "-map", "0:a:0", "-f", "null", "-"], check=True, timeout=120, capture_output=True)
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
            raise WorkbenchError("INVALID_AUDIO", "录音无法完整解码，已保留原配音", 400) from exc
        with workbench_feedback.project_lock(proj_dir):
            if (proj_dir / "project.json").exists():
                _ensure_writable(proj_dir)
            if project_meta.load_cfg(proj_dir).get("status") == "approved":
                raise WorkbenchError("PROJECT_APPROVED", "已验收，请复制项目后再换配音", 409)
            if task_progress.running_jobs(root, pid):
                raise WorkbenchError("PROJECT_BUSY", "项目有任务正在执行，请完成后再换配音", 409)
            previous = [p for p in voice_prepare.classify(proj_dir)[0] if p.stem == "voice"]
            if dst.is_symlink() or any(p.is_symlink() for p in previous):
                raise WorkbenchError("INVALID_AUDIO", "配音路径不能是符号链接", 409)
            alignment = _read_json_safe(safe_resolve(proj_dir, "plan/audio-timestamps.json"))
            try:
                for old in previous:
                    voice_book.archive(proj_dir, old, alignment if isinstance(alignment, dict) else None)
                if previous:
                    norm = voice_prepare.fresh_norm(proj_dir, previous[0])
                    if norm:
                        voice_book.archive(proj_dir, norm, alignment if isinstance(alignment, dict) else None)
            except (OSError, ValueError) as exc:
                raise WorkbenchError("ARCHIVE_FAILED", "旧录音备份失败，未替换配音", 409) from exc
            # 跨格式导入时移走旧的标准文件名，避免音轨选择器继续使用它。
            moved = []
            try:
                for old in previous:
                    if old != dst:
                        moved.append((old.rename(Path(stage) / old.name), old))
                incoming.replace(dst)
            except OSError:
                for backup, original in moved:
                    backup.replace(original)
                raise

    rel = _rel_posix(root, dst)
    return {
        "ok": True,
        "path": rel,
        "url": f"/files/{rel}",
        "name": dst.name,
        "source": "uploaded",
        "meta": meta,
    }


def approve_project(root: Path, project_id: str, **kwargs) -> dict[str, Any]:
    with workbench_feedback.project_lock(safe_resolve(root, f"projects/{validate_ident(project_id)}")):
        return _approve_project(root, project_id, **kwargs)


def _approve_project(root: Path, project_id: str, *, human_review: bool = False, approved_by: str = "user", note: str = "",
                    version: str | None = None, acknowledged: list[str] | None = None) -> dict[str, Any]:
    """经项目状态机门禁校验后，在工作台正式签收批准成片（S6-W3b R2：批准绑定到具体版本）。

    version：用户在弹窗里看到并批准的版本；acknowledged：用户勾选「已看过」的需复核项（qc_explain 的 key）。
    """
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    pj_path = proj_dir / "project.json"
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    pj = _read_json_safe(pj_path)
    if not isinstance(pj, dict):
        raise WorkbenchError("UNSUPPORTED_PROJECT", "该项目没有 project.json，暂不支持工作台签收", 400)
    if pj.get("status") == "approved":
        return {"ok": True, "project": pj, "alreadyApproved": True}
    if pj.get("status") != "awaiting_review":
        raise WorkbenchError("APPROVE_INVALID_STATUS", f"当前状态为 {pj.get('status')}，须进入 awaiting_review 后才可批准", 409)

    exports = [e for e in (pj.get("exports") or []) if isinstance(e, dict)]
    latest = exports[-1] if exports else {}
    ver = str(version or "").strip()
    if not ver:
        raise WorkbenchError("APPROVE_VERSION_REQUIRED", "批准必须写明批准的是哪一版成片", 400)
    if ver != latest.get("version"):
        raise WorkbenchError("APPROVE_NOT_LATEST",
                             f"你批准的是 {ver}，但当前最新版本是 {latest.get('version') or '（无）'}；请刷新后重新查看再批准", 409)
    vfile = (proj_dir / str(latest.get("path") or "")).resolve()
    if not latest.get("path") or not vfile.is_relative_to(proj_dir.resolve()) or not vfile.is_file():
        raise WorkbenchError("APPROVE_VIDEO_MISSING", f"{ver} 的成片文件不存在：{latest.get('path')}", 409)
    sha = file_sha256(vfile)
    if not latest.get("sha256") or sha != latest["sha256"]:
        raise WorkbenchError("APPROVE_VIDEO_MISMATCH",
                             f"{ver} 的成片文件与导出记录的 sha256 不一致（或导出记录没有 sha256），无法确认批的是哪一版", 409)
    q = qc_explain.explain(proj_dir)
    co_sha = ((_read_json_safe(proj_dir / "checks" / "output.json") or {}).get("metrics") or {}).get("sha256")
    if q["stale"] or co_sha != sha:
        why = q["stale"][0]["text"] if q["stale"] else "成片终检报告对应的不是这一版"
        raise WorkbenchError("APPROVE_STALE_CHECK", f"{why}；请先重新检查再批准", 409, q["stale"])
    if q["verdict"] == "blocked":
        raise WorkbenchError("APPROVE_BLOCKED", f"质检{q['headline']}，处理后才能批准", 409, q["missing"])
    ack = {str(x) for x in (acknowledged or [])} | {it["key"] for it in q["items"] if it.get("acked")}
    not_ack = [k for k in q["needsReview"] if k not in ack]
    if not_ack:
        titles = [it["title"] for it in q["items"] if it["key"] in not_ack]
        raise WorkbenchError("APPROVE_NOT_ACKNOWLEDGED", f"还有需复核项未确认已看过：{'、'.join(titles)}", 409, not_ack)

    from tools.export_manifest import review_evidence
    evidence = review_evidence(proj_dir, latest) or review_evidence(proj_dir, latest, human_review)
    if not evidence:
        raise WorkbenchError("APPROVE_REVIEW_REQUIRED", "没有本版独立评审，请先完成人工复核并勾选确认", 409)
    who = str(approved_by or "user").strip() or "user"
    backup = json.loads(json.dumps(pj, ensure_ascii=False))
    pj["approval"] = {
        "reviewEvidence": evidence,
        "approvedBy": who,
        "approvedAt": datetime.now().isoformat(timespec="seconds"),
        "version": ver,
        "sha256": sha,
        "outputCheck": q["verdict"],
        "acknowledged": list(q["needsReview"]),
        "via": "workbench",
        **({"note": note.strip()} if note and note.strip() else {}),
    }
    latest["reviewStatus"] = "approved"
    from tools._atomic import write_json
    write_json(pj_path, pj)

    adv = project_state.advance(proj_dir, "approved", note=note.strip() or f"工作台人工批准 {ver}")
    if adv.issues:
        write_json(pj_path, backup)
        raise WorkbenchError("APPROVE_GATE_FAILED", adv.issues[0]["message"], 409, adv.issues)

    accepted = tasks_tool.accept_for_project(root, pid, ver)  # S11-R1：批准成片即验收关联任务
    return {"ok": True, "project": _read_json_safe(pj_path), "detail": get_project_detail(root, pid),
            "acceptedTasks": accepted}


def set_project_cover(root: Path, project_id: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    """设为封面（S6-W3b R5）：从用户正在看的那一版抽取当前帧原尺寸 PNG。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    body = payload if isinstance(payload, dict) else {}
    frame = body.get("frame")
    if isinstance(frame, float) and frame.is_integer():
        frame = int(frame)
    try:
        rec = workbench_frames.grab_cover(root, f"projects/{pid}", str(body.get("version") or ""), frame)
    except workbench_frames.FramesError as exc:
        raise WorkbenchError(exc.code, str(exc), 404 if exc.code == "EXPORT_NOT_FOUND" else 400) from exc
    except subprocess.CalledProcessError as exc:
        raise WorkbenchError("COVER_FAILED", f"ffmpeg 抽帧失败：{exc}", 500) from exc
    return {"ok": True, "cover": _cover_info(root, proj_dir)}


def _cover_info(root: Path, proj_dir: Path) -> dict[str, Any] | None:
    cur = (_read_json_safe(proj_dir / "review" / "cover.json") or {}).get("current")
    if not isinstance(cur, dict) or not cur.get("path"):
        return None
    f = proj_dir / str(cur["path"])
    return {**cur, "url": f"/files/{_rel_posix(root, f)}" if f.is_file() else None}


def deliver_project_api(root: Path, project_id: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    """导出五类正式/草案交付包（PRD §12.3 / W3）。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    body = payload if isinstance(payload, dict) else {}
    version_raw = str(body.get("version") or "").strip() or None
    allow_draft = bool(body.get("allowDraft") or False)

    res = deliver_tool.build_delivery_bundle(
        proj_dir,
        root=root,
        version=version_raw,
        allow_draft=allow_draft,
        full_backup=body.get("fullBackup") is True,
        auto_increment=not bool(version_raw),
    )
    if res.issues:
        first = res.issues[0]
        code = str(first.get("code") or "DELIVERY_FAILED")
        status = 400 if code == "INVALID_VERSION" else 409
        raise WorkbenchError(code, str(first.get("message") or "交付导出失败"), status, res.issues)

    return {
        "ok": True,
        "result": res.to_dict(),
        "deliverables": _collect_deliverables(root, proj_dir),
        "detail": get_project_detail(root, pid),
    }


def promote_style_api(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    """将候选风格晋升为不可变 L5 正式版，需显式 confirmLock 确认并刷新全局注册表。"""
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    if payload.get("confirmLock") is not True:
        raise WorkbenchError("CONFIRM_LOCK_REQUIRED", "晋升为不可变 L5 正式版必须勾选并确认不可变锁定（confirmLock=true）", 400)

    sid = validate_ident(str(payload.get("styleId") or "").strip(), "styleId")
    from_cand = validate_ident(str(payload.get("fromCandidate") or "").strip(), "fromCandidate")
    to_ver = str(payload.get("toVersion") or "").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", to_ver):
        raise WorkbenchError("INVALID_VERSION", f"正式版本号须为 semver（如 1.0.0）：{to_ver}", 400)
    approver = str(payload.get("approver") or "").strip()
    if not approver:
        raise WorkbenchError("APPROVER_REQUIRED", "请填写审批人姓名", 400)
    reason = str(payload.get("reason") or "").strip()
    ev_raw = str(payload.get("evidenceBase") or "").strip()
    ev_base = safe_resolve(root, ev_raw) if ev_raw else None

    res = promote.promote_style_version(
        root,
        sid,
        from_candidate=from_cand,
        to_version=to_ver,
        approver=approver,
        reason=reason,
        evidence_base=ev_base,
    )
    if res.issues:
        first = res.issues[0]
        code = str(first.get("code") or "PROMOTE_STYLE_FAILED")
        status = 409 if code in ("IMMUTABLE_VERSION_EXISTS", "CANDIDATE_MISSING", "HISTORY_MUTATED") else 400
        raise WorkbenchError(code, str(first.get("message") or "候选风格晋升失败"), status, res.issues)

    return {
        "ok": True,
        "result": res.to_dict(),
        "styles": list_styles(root),
    }


def create_style_candidate(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    """为 S5 多风格扩展创建全新候选风格包（styles/<ID>/candidates/<VER>/），严格保护已批准 L5 版本。"""
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    sid = validate_ident(str(payload.get("styleId") or "").strip(), "styleId")
    ver = str(payload.get("version") or "0.1.0").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", ver):
        raise WorkbenchError("INVALID_VERSION", f"版本号须为 semver（如 0.1.0）：{ver}", 400)

    approved_dir = safe_resolve(root, f"styles/{sid}/versions")
    if approved_dir.is_dir() and any(approved_dir.iterdir()):
        raise WorkbenchError("STYLE_ID_HAS_APPROVED", f"风格 {sid} 已有正式锁定版本，请使用新风格 ID 创建差异化候选", 409)

    cand_dir = safe_resolve(root, f"styles/{sid}/candidates/{ver}")
    if cand_dir.exists():
        raise WorkbenchError("STYLE_EXISTS", f"候选风格已存在：{sid}@{ver}", 409)

    note = str(payload.get("note") or "").strip() or "S5 多风格扩展候选"
    width = int(payload.get("width") or 1920)
    height = int(payload.get("height") or 1080)
    fps = int(payload.get("fps") or 30)
    palette = payload.get("palette") or {
        "ground": str(payload.get("bgColor") or "#F2F0EB"),
        "surface": str(payload.get("surfaceColor") or "#FFFFFF"),
        "ink": str(payload.get("inkColor") or "#141619"),
        "muted": "#6B7280",
        "accent": str(payload.get("accentColor") or "#1D4ED8"),
        "hairline": "#D4D4D8",
    }
    eases = payload.get("eases") or {
        "enter": str(payload.get("enterEase") or "power3.out"),
        "reveal": "power2.out",
        "exit": "power2.in",
    }
    bg_key = "ground" if "ground" in palette else next(iter(palette.keys()))
    surface_key = "surface" if "surface" in palette else bg_key
    ink_key = "ink" if "ink" in palette else bg_key
    accent_key = "accent" if "accent" in palette else ink_key

    tokens = {
        "id": sid,
        "version": ver,
        "status": "candidate",
        "note": note,
        "canvas": {"width": width, "height": height, "fps": fps},
        "safeArea": {
            "top": 96 if height <= 1080 else 156,
            "bottom": 120 if height <= 1080 else 235,
            "left": 88 if width >= 1920 else 76,
            "right": 88 if width >= 1920 else 76,
            "captionBand": {
                "top": int(height * 0.78),
                "bottom": int(height * 0.90),
                "left": 88 if width >= 1920 else 76,
                "right": 88 if width >= 1920 else 76,
            },
        },
        "typography": {
            "families": {
                "sans": {
                    "name": "Noto Sans SC",
                    "license": "OFL-1.1",
                    "fallback": [],
                    "files": [
                        {
                            "weight": 400,
                            "path": "media/fonts/NotoSansSC-Regular.otf",
                            "sha256": "faa6c9df652116dde789d351359f3d7e5d2285a2b2a1f04a2d7244df706d5ea9",
                        },
                        {
                            "weight": 900,
                            "path": "media/fonts/NotoSansSC-Black.otf",
                            "sha256": "ccb496022356b7dd14d117538a472ae40feff8f6e8f3fe8bffc5616785d2f3f9",
                        },
                    ],
                }
            },
            "scale": {"node": 40, "tag": 48, "caption": 42, "label": 68, "labelXL": 120},
            "minSize": 40,
            "lineHeight": {"tight": 1.12, "normal": 1.48},
        },
        "color": {"palette": palette, "scope": {"accent": f"{accent_key} 仅用于主焦点与关键信号"}},
        "spacing": [12, 20, 32, 48, 72, 112],
        "motion": {"durations": {"swap": 0.55, "reveal": 0.6, "exit": 0.45, "overlap": 0.12, "block": 0.3}, "eases": eases},
        "background": {"color": bg_key, "texture": {"kind": "grain", "strength": 0.025}},
        "elements": {
            "label": {"fill": surface_key, "text": ink_key, "fontSize": "label", "padding": [24, 32], "radius": 4},
            "tag": {"fill": surface_key, "text": accent_key, "fontSize": "tag", "padding": [12, 20], "radius": 2},
            "caption": {"text": ink_key, "stroke": bg_key, "strokeWidth": 0, "fontSize": "caption"},
            "flowLine": {"stroke": accent_key, "strokeWidth": 3},
        },
        "layout": {"regions": {"main": {"x": 88, "y": 96, "w": max(400, width - 176), "h": max(400, height - 280)}}},
        "rules": {"locked": False, "notes": ["工作台 S5 候选风格，须经参考复刻与 3 条异构短片迁移实测后方可晋升 L5"]},
        "audio": {"loudnessLufs": -16.0, "voice": {"charsPerSec": 4.6, "maxPauseSec": 0.3}, "music": {"presence": "optional"}, "sfx": {"presence": "subtle"}},
    }

    cand_dir.mkdir(parents=True, exist_ok=True)
    tok_p = cand_dir / "tokens.json"
    tok_p.write_text(json.dumps(tokens, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (cand_dir / "design.md").write_text(
        f"# {sid}@{ver} 风格规范（S5 候选）\n\n> {note}\n\n"
        f"- 默认画幅：{width}×{height} @{fps}fps\n"
        f"- 核心色板：`{json.dumps(palette, ensure_ascii=False)}`\n"
        f"- 缓动特征：`{json.dumps(eases, ensure_ascii=False)}`\n",
        encoding="utf-8",
    )
    compile_tokens.build(tok_p, cand_dir)
    sync_registry.run(root)
    created = next((s for s in list_styles(root) if s["ref"] == f"{sid}@{ver}"), None)
    return {"ok": True, "style": created}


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


_HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def _example_video_url(root: Path, ex: dict[str, Any]) -> str | None:
    """S14-T3.3：范例 timeRange 对应的视频——参考片原片，或项目的最新成片。"""
    ref = str(ex.get("referenceRef") or "")
    m = re.fullmatch(r"references/([A-Za-z0-9_-]+)/source\.json", ref)
    if m:
        src = _read_json_safe(root / ref) or {}
        p = root / "references" / m.group(1) / str(src.get("path") or "")
        return f"/files/{_rel_posix(root, p)}" if src.get("path") and p.is_file() else None
    m = re.fullmatch(r"projects/([A-Za-z0-9_-]+)/project\.json", ref)
    if m:
        proj = root / "projects" / m.group(1)
        recs = [e for e in (project_meta.load_cfg(proj).get("exports") or []) if isinstance(e, dict) and e.get("path")]
        for rec in reversed(recs):
            p = proj / str(rec["path"])
            if p.is_file():
                return f"/files/{_rel_posix(root, p)}"
    return None


def list_references_and_examples(root: Path) -> dict[str, Any]:
    refs: list[dict[str, Any]] = []
    ref_root = root / "references"
    if ref_root.is_dir():
        for d in sorted(ref_root.iterdir()):
            if not d.is_dir():
                continue
            src = _read_json_safe(d / "source.json") or {}
            kf_dir = d / "keyframes"
            # ref_analyze 产出 shot-*.jpg；overview.* 是总览拼图，不作缩略图
            kfs = (
                [f"/files/{_rel_posix(root, p)}" for p in sorted(kf_dir.iterdir())
                 if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")
                 and p.stem != "overview"][:8]
                if kf_dir.is_dir()
                else []
            )
            pal = _read_json_safe(d / "analysis" / "palette.json") or {}
            # S14-T3.3：原片与镜头表（只在本机播放；授权仅学习）
            src_rel = src.get("path")
            video_url = f"/files/{_rel_posix(root, d / str(src_rel))}" if src_rel and (d / str(src_rel)).is_file() else None
            table = _read_json_safe(d / "analysis" / "shot-table.json") or {}
            shots = []
            for sh in table.get("shots") or []:
                if not isinstance(sh, dict):
                    continue
                kf = sh.get("keyframe")
                shots.append({
                    "i": sh.get("i"), "startSec": sh.get("start"), "endSec": sh.get("end"),
                    "keyframeUrl": f"/files/{_rel_posix(root, d / str(kf))}" if kf and (d / str(kf)).is_file() else None,
                    "text": "".join(sh.get("lines") or [])[:80],
                })
            refs.append({
                "id": d.name,
                "source": src,
                "hasMotionMd": (d / "motion.md").is_file(),
                "keyframes": kfs,
                "videoUrl": video_url,
                "shots": shots,
                # S8-E4：关键帧主色候选（ref_analyze palette 步骤产出；仅为证据，需人工筛选）
                "palette": [{"hex": c["hex"], "share": c.get("share")} for c in pal.get("colors") or []
                            if isinstance(c, dict) and _HEX_RE.match(str(c.get("hex", "")))],
            })

    gex = _read_json_safe(root / "golden-examples" / "index.json") or {}
    examples = []
    for ex in gex.get("examples") or []:
        prev = ex.get("previewRef")
        prev_url = None
        if prev and (root / str(prev)).is_file():
            prev_url = f"/files/{prev}"
        examples.append({**ex, "previewUrl": prev_url, "videoUrl": _example_video_url(root, ex)})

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
        if fb.get("draft"):
            continue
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


def _wait_port(port: int, proc: subprocess.Popen, timeout: float) -> bool:
    """等待本机端口可连接；进程提前退出则返回 False。"""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            return False
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                return True
        except OSError:
            time.sleep(0.3)
    return False


def _pick_free_port(start: int = 4321) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class JobManager:
    """受控白名单任务运行器：仅允许执行预定义视频工作室动作。"""

    def __init__(self, root: Path, *, jobs_dir: Path | None = None):
        self.root = root
        self.store = workbench_jobs.JobStore(jobs_dir or (root / ".workbench" / "jobs"))
        self._lock = threading.Lock()
        # 每个项目至多一个引擎 Studio 进程（HyperFrames preview / Remotion Studio），按进程组回收
        self._studio_procs: dict[str, subprocess.Popen] = {}

    @property
    def _hf_procs(self) -> dict[str, subprocess.Popen]:  # 旧名兼容
        return self._studio_procs

    def _stop_studio(self, pid: str) -> None:
        old_proc = self._studio_procs.pop(pid, None)
        if old_proc and old_proc.poll() is None:
            try:
                os.killpg(old_proc.pid, 15)
            except OSError:
                old_proc.terminate()

    def _open_engine_studio(self, job_id: str, action: str, pid: str, now: str) -> dict[str, Any]:
        """按项目引擎打开对应的 Studio：hyperframes → HyperFrames preview；remotion → Remotion Studio；
        html-director → 直接给导演 HTML。所有进程只监听 127.0.0.1，且遥测关闭 / 断网。"""
        proj_dir = safe_resolve(self.root, f"projects/{pid}")
        cfg = _read_json_safe(proj_dir / "project.json") or {}
        spec = engine_registry.for_project(cfg)

        def done(logs: str, url: str | None = None) -> dict[str, Any]:
            job = {"id": job_id, "action": action, "projectId": pid, "status": "done", "startedAt": now,
                   "finishedAt": datetime.now().isoformat(timespec="seconds"), "exitCode": 0, "logs": logs,
                   "engine": spec.id}
            if url:
                job["studioUrl"] = url
            return self.store.add(job)

        if spec.id == "remotion":
            rdir = proj_dir / "remotion"
            missing = [rel for rel in ("src/index.ts", "src/generated/timing.ts", "src/generated/project.ts",
                                       "src/generated/scenes.ts", "src/generated/tokens.ts")
                       if not (rdir / rel).is_file()]
            if missing:
                return done("Remotion 工程尚未装配（缺少 " + "、".join(missing) + "），请先执行 plan 与 assemble。")
            self._stop_studio(pid)
            port = _pick_free_port()
            args, cwd = spec.studio(proj_dir, port)
            log_path = proj_dir / "runs" / "remotion-studio.log"
            log_path.parent.mkdir(parents=True, exist_ok=True)
            with open(log_path, "wb") as log_f:
                proc = _remotion.popen(args, cwd, stdin=subprocess.DEVNULL, stdout=log_f, stderr=subprocess.STDOUT)
            self._studio_procs[pid] = proc
            ready = _wait_port(port, proc, timeout=30.0)
            url = f"http://127.0.0.1:{port}"
            if not ready:
                return done(f"Remotion Studio 未能在 30 秒内就绪（PID {proc.pid}），日志：projects/{pid}/runs/remotion-studio.log")
            from tools.engines.remotion import STUDIO_BROWSER_EGRESS
            return done(f"已启动 Remotion Studio：{url}（PID {proc.pid}；服务端断网、只监听本机，已关闭 Ask AI）。"
                        "注意：在 Studio 里点 Render 导出的文件不进入导出登记，正式成片请用工作台的 render。"
                        "Studio 页面本身的外连：" + "；".join(STUDIO_BROWSER_EGRESS) + "。", url)

        comp_dir = proj_dir / "composition"
        if spec.id == "html-director" or not (comp_dir / "index.html").is_file():
            return done("该项目为纯 HTML 导演工程（无 composition/ 目录），工作台审片区已直接内置实时 HTML 播放器，无需另启 HyperFrames Studio。",
                        f"/files/projects/{pid}/output_video.html")
        self._stop_studio(pid)
        port = _pick_free_port()
        proc = subprocess.Popen(_hf.build_cmd(["preview", "--port", str(port)]), cwd=str(comp_dir), env=_hf.hf_env(),
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                start_new_session=True)
        self._studio_procs[pid] = proc
        studio_url = f"http://127.0.0.1:{port}"
        return done(f"已在隔离遥测关闭状态下启动 HyperFrames Studio：{studio_url}（PID {proc.pid}）", studio_url)

    def list_jobs(self) -> list[dict[str, Any]]:
        from tools import task_progress

        jobs = self.store.list(30)
        for job in jobs:
            if job.get("status") == "running" and job.get("projectId"):
                job["frames"] = task_progress.job_view(self.root, job["projectId"], job)["frames"]
        return jobs

    def get_job(self, job_id: str) -> dict[str, Any]:
        j = self.store.get(job_id)
        if not j:
            raise WorkbenchError("JOB_NOT_FOUND", f"未找到任务：{job_id}", 404)
        return j

    def cancel_job(self, job_id: str) -> dict[str, Any]:
        job = self.get_job(job_id)
        if job.get('action') == 'edit_render' and job['status'] == 'running':
            gate = self.store.dir / (validate_ident(job_id)+'.publish')
            try:
                with gate.open('x') as out:
                    out.write('cancelled')
            except FileExistsError:
                if gate.read_text() != 'cancelled':
                    raise WorkbenchError('EDIT_PUBLISHING','正在登记版本和终检，已停止接受取消请求',409)
        j = self.store.cancel(job_id)
        if not j:
            raise WorkbenchError("JOB_NOT_FOUND", f"未找到任务：{job_id}", 404)
        return j

    def _build_cli(self, action: str, project_id: str | None, params: dict[str, Any]) -> list[str]:
        py = sys.executable
        if action == "doctor":
            return [py, str(self.root / "tools" / "studio.py"), "doctor"]
        if action == "sync_registry":
            return [py, str(self.root / "tools" / "sync_registry.py"), "--root", str(self.root)]
        if action == "min_regression":
            return [py, str(self.root / "scripts" / "min_regression.py"), "--root", str(self.root)]

        if not project_id:
            raise WorkbenchError("PROJECT_REQUIRED", f"动作 {action} 必须提供 projectId", 400)
        pid = validate_ident(project_id, "projectId")
        proj_dir = safe_resolve(self.root, f"projects/{pid}")
        if not proj_dir.is_dir():
            raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

        if action in ("export_animatic", "reframe", "repair_preview", "director_trials"):
            _ensure_writable(proj_dir)
            aspect = str(params.get("aspect", "original"))
            if action == "director_trials":
                revision=params.get("revision")
                if not isinstance(revision,str) or not re.fullmatch(r"sha256:[0-9a-f]{64}",revision):
                    raise WorkbenchError("INVALID_REVISION","请核对分镜版本",400)
                return [py,str(self.root/"tools/animatic.py"),"--project",str(proj_dir),
                        "--director-trials","--revision",revision]
            if action == "repair_preview":
                route = params.get("route")
                revision = params.get("revision")
                if not isinstance(route,str) or route not in animatic.art_direction.RENDER_ROUTES or not isinstance(revision,str) or not re.fullmatch(r"sha256:[0-9a-f]{64}",revision):
                    raise WorkbenchError("INVALID_TRIAL", "请核对美术方向与预演版本", 400)
                cmd = [py, str(self.root/"tools/animatic.py"), "--project", str(proj_dir),
                       "--repair", route, "--revision", revision]
                if "frame" in params:
                    if type(params["frame"]) is not int or params["frame"] < 1:
                        raise WorkbenchError("INVALID_CUT", "请选择有效的镜头分界", 400)
                    cmd += ["--cut",str(params["frame"])]
                return cmd
            if aspect not in animatic.FORMATS and not (aspect == "original" and action == "export_animatic"):
                raise WorkbenchError("INVALID_ASPECT", "请选择有效画幅", 400)
            cmd = [py, str(self.root / "tools/animatic.py"), "--project", str(proj_dir), "--aspect", aspect]
            if action == "reframe":
                version = str(params.get("version", ""))
                if not re.fullmatch(r"v[0-9]{3,}", version):
                    raise WorkbenchError("INVALID_VERSION", "请选择已登记的成片版本", 400)
                cmd += ["--version", version]
            elif "revision" in params:
                revision = str(params["revision"])
                if not re.fullmatch(r"sha256:[0-9a-f]{64}", revision):
                    raise WorkbenchError("INVALID_REVISION", "预演记录无效，请刷新", 400)
                cmd += ["--revision", revision]
            if action == "export_animatic":
                quality=params.get("quality","preview")
                if quality not in ("preview","hd") or params.get("route") not in (None,"cinema"):
                    raise WorkbenchError("INVALID_PREVIEW", "预演画质或方向无效", 400)
                if quality=="hd":
                    cmd += ["--quality","hd"]
                if params.get("route")=="cinema":
                    cmd.append("--cinema")
                if "studio" in params:
                    config = params["studio"]
                    if not isinstance(config,dict) or not params.get("revision") or params.get("route")!="cinema":
                        raise WorkbenchError("INVALID_PREVIEW", "试拍设置需要三维方向和当前预演版本", 400)
                    encoded = json.dumps(config,ensure_ascii=True,separators=(",",":"))
                    if len(encoded)>64000:
                        raise WorkbenchError("INVALID_PREVIEW", "试拍设置过长", 400)
                    try:
                        plan = animatic.plan(proj_dir)
                        animatic.cinema.settings(config,plan["shots"])
                    except (ValueError,OSError) as exc:
                        raise WorkbenchError("INVALID_PREVIEW", str(exc), 400) from exc
                    if plan["revision"]!=params["revision"]:
                        raise WorkbenchError("INVALID_REVISION","预演内容已变更，请重新打开再试拍",409)
                    cmd += ["--studio",encoded]
            return cmd

        if action == "toolbox_run":
            return _toolbox_cli(self.root, proj_dir, params)

        if action == "html_package":  # S12-R3：独立 HTML 作品包（构建 + 验证 + 登记）
            cmd = [py, str(self.root / "tools" / "html_package.py"), "export", "--project", str(proj_dir)]
            if params.get("version"):
                cmd += ["--version", validate_ident(str(params["version"]), "version")]
            if params.get("fullFonts"):
                cmd.append("--full-fonts")
            return cmd

        if action == "render" and params.get("auto"):
            # 工作台「生成视频」：按当前状态补齐装配 / 检查后再渲染（studio rebuild），不要求用户先手动走到 checked
            return [py, str(self.root / "tools" / "studio.py"), "rebuild", "--project", str(proj_dir),
                    "--reason", str(params.get("changes") or "工作台重新生成视频")]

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

        if action == "tts_preview":
            sp, _ = _find_script_path(proj_dir)
            if not sp.is_file():
                raise WorkbenchError("SCRIPT_MISSING", "请先保存项目脚本再生成占位配音", 400)
            voice = str(params.get("voice") or "Tingting").strip()
            if not voice or voice.startswith("-") or not re.fullmatch(r"[A-Za-z0-9\u4e00-\u9fff _.-]{1,64}", voice):
                raise WorkbenchError("INVALID_PARAM", f"非法音色参数：{voice!r}", 400)
            try:
                rate = int(params.get("rate") or 265)
            except (TypeError, ValueError) as exc:
                raise WorkbenchError("INVALID_PARAM", "语速 rate 须为整数", 400) from exc
            if not 80 <= rate <= 500:
                raise WorkbenchError("INVALID_PARAM", "语速 rate 须在 80–500 之间", 400)
            out_wav = proj_dir / "inputs" / "voice-tts.wav"
            return [
                py,
                str(self.root / "tools" / "tts_preview.py"),
                "--text",
                str(sp),
                "--out",
                str(out_wav),
                "--voice",
                voice,
                "--rate",
                str(rate),
                "--project",
                str(proj_dir),
            ]

        if action == "tts_local":  # S13-P2：本机中文 TTS（断网沙箱），产出 AI 配音 voice-tts.wav + voice-tts.json
            sp, _ = _find_script_path(proj_dir)
            if not sp.is_file():
                raise WorkbenchError("SCRIPT_MISSING", "请先保存项目脚本再生成配音", 400)
            engine = str(params.get("engine") or tts_local.DEFAULT_ENGINE)
            if engine not in tts_local.ENGINES:
                raise WorkbenchError("INVALID_PARAM", f"engine 须为 {'/'.join(tts_local.ENGINES)} 之一", 400)
            voice = str(params.get("voice") or tts_local.DEFAULT_VOICE).strip()
            if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", voice):
                raise WorkbenchError("INVALID_PARAM", f"非法音色参数：{voice!r}", 400)
            try:
                rate = float(params.get("rate") or tts_local.DEFAULT_RATE)
            except (TypeError, ValueError) as exc:
                raise WorkbenchError("INVALID_PARAM", "语速 rate 须为数字（字/秒）", 400) from exc
            if not 3.0 <= rate <= 6.5:
                raise WorkbenchError("INVALID_PARAM", "语速 rate 须在 3.0–6.5 字/秒", 400)
            instruct = str(params.get("instruct") or "")
            if len(instruct) > 200 or "\n" in instruct:
                raise WorkbenchError("INVALID_PARAM", "语气指令须为 200 字以内的单行文字", 400)
            cmd = [py, str(self.root / "tools" / "tts_local.py"), "--project", str(proj_dir),
                   "--engine", engine, "--voice", voice, "--rate", str(rate)]
            return cmd + (["--instruct", instruct] if instruct else [])

        if action == "voice_prepare":  # S13-P2：上传配音派生响度归一版并与脚本核对，原件不改
            return [py, str(self.root / "tools" / "voice_prepare.py"), "--project", str(proj_dir)]

        if action == "align_audio":
            sp, _ = _find_script_path(proj_dir)
            if not sp.is_file():
                raise WorkbenchError("SCRIPT_MISSING", "缺少脚本文件，无法对齐", 400)
            pj = _read_json_safe(proj_dir / "project.json") or {}
            audio_info = resolve_project_audio(self.root, proj_dir, pj)
            if not audio_info:
                raise WorkbenchError("AUDIO_MISSING", "inputs/ 下无配音文件，请先上传真实音频或生成占位配音", 400)
            audio_cand = self.root / audio_info["path"]
            engine = str(params.get("engine") or "funasr").strip()
            if engine not in ("funasr", "whisperx", "hf-transcribe"):
                raise WorkbenchError("INVALID_PARAM", f"不支持的对齐引擎：{engine!r}", 400)
            fps = int((pj.get("delivery") or {}).get("fps") or 30)
            return [
                py,
                str(self.root / "tools" / "align_audio.py"),
                "--audio",
                str(audio_cand),
                "--script",
                str(sp),
                "--fps",
                str(fps),
                "--engine",
                engine,
                "--out",
                str(proj_dir / "plan" / "audio-timestamps.json"),
                "--project",
                str(proj_dir),
            ]

        if action == "audio_mix":
            return [py, str(self.root / "tools" / "audio_mix.py"), "--project", str(proj_dir)]

        if action == "first_cut":
            cmd = [py, str(self.root / "tools" / "studio.py"), "first-cut", "--project", str(proj_dir)]
            for key, flag in (
                ("autoTts", "--auto-tts"),
                ("autoDraft", "--auto-draft"),
                ("overwriteStoryboard", "--overwrite-storyboard"),
            ):
                if key in params and params[key] is not None:
                    if not isinstance(params[key], bool):
                        raise WorkbenchError("INVALID_PARAM", f"{key} 必须为布尔值", 400)
                    if params[key]:
                        cmd.append(flag)
            if params.get("alignEngine") not in (None, ""):
                align_engine = str(params["alignEngine"]).strip()
                if align_engine not in ("funasr", "whisperx", "hf-transcribe"):
                    raise WorkbenchError("INVALID_PARAM", f"不支持的对齐引擎：{align_engine!r}", 400)
                cmd.extend(["--align-engine", align_engine])
            if params.get("stopAfter") not in (None, ""):
                stop_after = str(params["stopAfter"]).strip()
                if stop_after not in ("plan", "assemble", "preview", "check", "render"):
                    raise WorkbenchError("INVALID_PARAM", f"不支持的截止阶段：{stop_after!r}", 400)
                cmd.extend(["--stop-after", stop_after])
            if params.get("changes") not in (None, ""):
                changes_val = params["changes"]
                if not isinstance(changes_val, str):
                    raise WorkbenchError("INVALID_PARAM", "changes 必须为字符串", 400)
                changes_str = changes_val.strip()
                if len(changes_str) > 200:
                    raise WorkbenchError("INVALID_PARAM", "changes 长度不能超过 200 个字符", 400)
                if changes_str:
                    cmd.extend(["--changes", changes_str])
            return cmd

        if action == "compare_variants":
            other = validate_ident(str(params.get("otherProjectId") or "").strip(), "otherProjectId")
            other_dir = safe_resolve(self.root, f"projects/{other}")
            if not other_dir.is_dir():
                raise WorkbenchError("PROJECT_NOT_FOUND", f"对照项目不存在：{other}", 404)
            cmd = [
                py,
                str(self.root / "tools" / "compare_variants.py"),
                "--a",
                str(other_dir),
                "--b",
                str(proj_dir),
                "--out",
                str(proj_dir / "compare"),
            ]
            if params.get("blind"):
                try:
                    seed = int(params.get("seed") or 42)
                except (TypeError, ValueError) as exc:
                    raise WorkbenchError("INVALID_PARAM", "seed 须为整数", 400) from exc
                cmd.extend(["--blind", "--seed", str(seed)])
            return cmd

        raise WorkbenchError("ACTION_FORBIDDEN", f"未知动作：{action}", 400)

    def _run_draft_preview(self, project_id: str, params: dict[str, Any]) -> tuple[str, str]:
        """对单个选中 Scene/Shot 秒级抽帧并拼合 3 连格草稿预览图。"""
        pid = validate_ident(project_id, "projectId")
        proj_dir = safe_resolve(self.root, f"projects/{pid}")
        if not proj_dir.is_dir():
            raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)

        pj = _read_json_safe(proj_dir / "project.json") or _infer_director_meta(proj_dir)
        deliv = pj.get("delivery") or {}
        width = int(deliv.get("width") or 1080)
        height = int(deliv.get("height") or 1920)
        fps = int(deliv.get("fps") or 30)

        sb = _read_json_safe(proj_dir / "plan" / "storyboard.json") or {}
        scene_id_raw = str(params.get("sceneId") or "").strip()
        shot_id_raw = str(params.get("shotId") or "").strip()
        scene_id = validate_ident(scene_id_raw, "sceneId") if scene_id_raw else ""
        shot_id = validate_ident(shot_id_raw, "shotId") if shot_id_raw else ""
        _ensure_writable(proj_dir)  # S14-T1.2：草稿图会写进项目 previews/，只读项目不写
        target_scene = None
        target_shot = None
        for sc in sb.get("scenes") or []:
            if scene_id and sc.get("sceneId") != scene_id:
                continue
            for sh in sc.get("shots") or []:
                if not shot_id or sh.get("shotId") == shot_id:
                    target_scene, target_shot = sc, sh
                    break
            if target_shot:
                break

        if not target_shot and not (proj_dir / "output_video.html").is_file():
            raise WorkbenchError("DRAFT_TARGET_MISSING", "既未找到目标镜头又无 output_video.html，无法生成草稿图", 400)

        sf = int(target_shot.get("startFrame", 0)) if target_shot else 0
        ef = int(target_shot.get("endFrameExclusive", fps * 3)) if target_shot else fps * 9
        recipe_ref = (target_scene or {}).get("recipeRef") or (target_shot or {}).get("recipeRef")
        # S14-T3.1：「套到这一镜试试」——临时换配方和参数出草稿图，不改分镜
        try_ref = str(params.get("tryRecipeRef") or "").strip()
        try_params = params.get("tryParams")
        if try_ref:
            if not re.fullmatch(r"SCN-[A-Za-z0-9-]+@\d+\.\d+\.\d+", try_ref):
                raise WorkbenchError("INVALID_PARAM", f"tryRecipeRef 格式不对：{try_ref}", 400)
            if try_params is not None and not isinstance(try_params, dict):
                raise WorkbenchError("INVALID_PARAM", "tryParams 必须是对象", 400)
            if not target_shot:
                raise WorkbenchError("DRAFT_TARGET_MISSING", "试用配方需要指定分镜里的一幕", 400)
            recipe_ref = try_ref
        out_name = (f"draft-{scene_id or 'SC'}-{shot_id or 'S00'}"
                    + (f"-try-{_strip_recipe_version(try_ref)}" if try_ref else "") + ".png")
        out_png = safe_resolve(proj_dir / "previews", out_name)
        out_png.parent.mkdir(parents=True, exist_ok=True)
        exporter = self.root / "tools" / "export_html_video.mjs"

        with tempfile.TemporaryDirectory(prefix="wb-draft-") as tmp:
            tmp_p = Path(tmp)
            snap_dir = tmp_p / "snaps"
            html_to_shoot: Path | None = None

            if recipe_ref:
                rid = _strip_recipe_version(str(recipe_ref))
                recipe_dir = _recipe.resolve_recipe_dir(self.root, str(recipe_ref))
                if recipe_dir is None:
                    raise WorkbenchError("RECIPE_MISSING", f"找不到配方版本：{recipe_ref}", 404)
                manifest = _read_json_safe(recipe_dir / "manifest.json")
                if not manifest or not (recipe_dir / str(manifest.get("entry", "scene.html"))).is_file():
                    raise WorkbenchError("RECIPE_MISSING", f"配方文件缺失：{recipe_ref}", 404)
                comp = tmp_p / "composition"
                (comp / "compositions").mkdir(parents=True)
                (comp / "assets/vendor").mkdir(parents=True)
                tok_rel = pj.get("tokensPath")
                tok_candidates = [
                    proj_dir / "style" / "tokens.json",
                    (self.root / tok_rel) if tok_rel else None,
                    *sorted(self.root.glob("styles/*/versions/*/tokens.json")),
                    *sorted(self.root.glob("styles/*/candidates/*/tokens.json")),
                ]
                tok_path = next((p for p in tok_candidates if isinstance(p, Path) and p.is_file()), None)
                if not tok_path:
                    raise WorkbenchError("TOKENS_MISSING", "未找到可用的风格 tokens.json", 500)
                compile_tokens.build(tok_path, comp)
                gsap_src = assemble._find_gsap_js(self.root)
                if not gsap_src or not gsap_src.is_file():
                    raise WorkbenchError("GSAP_MISSING", "缺少本地 gsap 依赖文件", 500)
                shutil_path = comp / "assets/vendor/gsap-3.15.0.min.js"
                shutil_path.write_bytes(gsap_src.read_bytes())

                dur_frames = max(30, ef - sf)
                dur_sec = f"{dur_frames / fps:.2f}"
                shot_params = (try_params if try_ref and try_params is not None
                               else (target_scene or {}).get("params") or (target_shot or {}).get("params") or {})
                (comp / "timing.js").write_text(
                    f"window.TIMING = {json.dumps({'fps': fps, 'totalFrames': dur_frames, 'cues': {}, 'shots': {shot_id or 'S001': [0, dur_frames]}}, ensure_ascii=False)};\n",
                    encoding="utf-8",
                )
                (comp / "params.js").write_text(
                    f"window.RECIPE_PARAMS = {json.dumps(shot_params, ensure_ascii=False)};\n",
                    encoding="utf-8",
                )
                entry_src = (recipe_dir / str(manifest["entry"])).read_text(encoding="utf-8")
                (comp / "compositions/sc01.html").write_text(entry_src, encoding="utf-8")
                inner_html = re.sub(r"</?template[^>]*>", "", entry_src, flags=re.IGNORECASE)
                # 单页面离线抽帧包装，支持 window.seekTo(sec) 与 window.__ready = true
                html_to_shoot = comp / "draft_preview.html"
                html_to_shoot.write_text(
                    f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<link rel="stylesheet" href="tokens.css" />
<script src="assets/vendor/gsap-3.15.0.min.js"></script>
<script src="tokens.js"></script><script src="timing.js"></script><script src="params.js"></script>
<style>*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{width}px;height:{height}px;overflow:hidden;background:var(--bg-color,#0A0D12);position:relative}}</style>
</head><body>
{inner_html}
<script>
const __tl = window.__timelines?.sc01 || gsap.globalTimeline;
window.seekTo = (sec) => {{ if (__tl && __tl.seek) __tl.pause(sec); }};
window.__ready = true;
</script></body></html>""",
                    encoding="utf-8",
                )
                t_pts = [0.15, max(0.3, (dur_frames / fps) * 0.45), max(0.5, (dur_frames / fps) * 0.85)]
            elif (proj_dir / "output_video.html").is_file():
                html_to_shoot = proj_dir / "output_video.html"
                s0 = sf / fps
                s1 = max(s0 + 0.1, (ef - 1) / fps)
                t_pts = [s0 + 0.1, (s0 + s1) / 2.0, max(s0 + 0.2, s1 - 0.1)]
            else:
                raise WorkbenchError("DRAFT_UNSUPPORTED", "该镜头既未绑定配方且项目尚无 output_video.html", 400)

            times_arg = ",".join(f"{t:.2f}" for t in t_pts)
            cp = subprocess.run(
                [
                    "node",
                    str(exporter),
                    "--html",
                    str(html_to_shoot),
                    "--snapshots",
                    str(snap_dir),
                    "--times",
                    times_arg,
                    "--width",
                    str(width),
                    "--height",
                    str(height),
                ],
                cwd=str(self.root),
                capture_output=True,
                text=True,
                timeout=90,
            )
            if cp.returncode != 0:
                raise WorkbenchError("DRAFT_RENDER_FAIL", f"草稿抽帧失败：{cp.stderr[-400:]}", 500)
            snaps = sorted(snap_dir.glob("snap-*.png"))
            if len(snaps) < 3:
                raise WorkbenchError("DRAFT_RENDER_FAIL", "抽帧数量不足 3 张", 500)
            ff = subprocess.run(
                [
                    "ffmpeg", "-v", "error", "-y", "-nostdin",
                    "-i", str(snaps[0]), "-i", str(snaps[1]), "-i", str(snaps[2]),
                    "-filter_complex", "hstack=inputs=3,scale=1440:-2",
                    str(out_png),
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if ff.returncode != 0:
                raise WorkbenchError("DRAFT_STACK_FAIL", f"草稿图拼接失败：{ff.stderr}", 500)

        rel = _rel_posix(self.root, out_png)
        return f"/files/{rel}", f"已生成 3 帧草稿预览图（采样 {times_arg}s）：{rel}"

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
            return self.store.add(job)

        if action == "draft_scene_preview":
            if not project_id:
                raise WorkbenchError("PROJECT_REQUIRED", "draft_scene_preview 需要 projectId", 400)
            art_url, log_msg = self._run_draft_preview(project_id, params)
            job = {
                "id": job_id,
                "action": action,
                "projectId": project_id,
                "status": "done",
                "startedAt": now,
                "finishedAt": datetime.now().isoformat(timespec="seconds"),
                "exitCode": 0,
                "logs": log_msg,
                "artifactUrl": art_url,
            }
            return self.store.add(job)

        if action in ("open_hf_studio", "open_engine_studio"):
            if not project_id:
                raise WorkbenchError("PROJECT_REQUIRED", f"{action} 需要 projectId", 400)
            return self._open_engine_studio(job_id, action, validate_ident(project_id, "projectId"), now)

        cmd = self._build_cli(action, project_id, params)
        return self._launch_cmd(job_id, action, project_id, cmd, now,
                                timeout_sec=ACTION_TIMEOUT_SEC.get(action, 300.0),
                                write=bool(project_id and action in PROJECT_WRITE_ACTIONS))

    def start_command(self, action: str, project_id: str | None, cmd: list[str], *,
                      timeout_sec: float = 300.0, write: bool = True, extra: dict[str, Any] | None = None) -> dict[str, Any]:
        """S10：由操作注册表（tools/ops_registry.py）发起、命令已在注册表侧校验好的任务。

        与 start_job 共用同项目写任务互斥（含跨进程锁）与任务库；不经 ALLOWED_JOB_ACTIONS（那是 REST 的白名单）。
        """
        job_id = f"JOB-{datetime.now().strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        now = datetime.now().isoformat(timespec="seconds")
        if project_id:
            pid = validate_ident(project_id, "projectId")
            if not safe_resolve(self.root, f"projects/{pid}").is_dir():
                raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
        return self._launch_cmd(job_id, action, project_id, cmd, now, timeout_sec=timeout_sec,
                                write=bool(project_id and write), extra=extra)

    def _launch_cmd(self, job_id: str, action: str, project_id: str | None, cmd: list[str], now: str, *,
                    timeout_sec: float, write: bool, extra: dict[str, Any] | None = None) -> dict[str, Any]:
        job = {
            "id": job_id,
            "action": action,
            "projectId": project_id,
            "status": "running",
            "startedAt": now,
            "finishedAt": None,
            "exitCode": None,
            **(extra or {}),
            "logs": f"$ {' '.join(cmd)}\n",
        }
        if write:
            # S10-T3：project_lock 含跨进程 flock，工作台与 MCP 服务对同项目写任务的「检查 + 登记」互斥
            with self._lock, workbench_feedback.project_lock(self.root / "projects" / str(project_id)):
                running = self.store.find_running(
                    lambda j: j.get("projectId") == project_id and (j.get("action") in PROJECT_WRITE_ACTIONS or j.get("write"))
                )
                if running:
                    raise WorkbenchError(
                        "PROJECT_JOB_RUNNING",
                        f"项目 {project_id} 已有运行中的 {running.get('action')} 任务 ({running.get('id')})，请等待其完成或取消后再发起",
                        409,
                    )
                job["write"] = True
                job = self.store.add(job)
        else:
            job = self.store.add(job)
        if action in ("export_animatic", "reframe", "repair_preview", "director_trials", "edit_render", "edit_preview", "edit_separate", "edit_variant"):
            output = {}
            if action == 'edit_render':
                gate = self.store.dir / (job_id+'.publish')
                cmd = [*cmd, str(gate.absolute())]

            def finish_command(code, cancelled):
                if action == 'edit_render' and gate.is_file() and gate.read_text() == 'cancelled':
                    return {'status':'cancelled'}
                return output if code == 0 and not cancelled else {}

            def collect(line):
                if line.startswith("AVS_OUTPUT "):
                    data = json.loads(line[len("AVS_OUTPUT "):])
                    output.update(artifactUrl=data["url"], metrics=data)
                    return None
                return line

            self.store.spawn(job_id, cmd, cwd=self.root, timeout_sec=timeout_sec, on_line=collect,
                             on_exit=finish_command)
        else:
            self.store.spawn(job_id, cmd, cwd=self.root, timeout_sec=timeout_sec)
        return job

    def shutdown(self, *, reason: str = "工作台关闭") -> None:
        self.store.shutdown(reason=reason)
        for pid in list(self._studio_procs):
            self._stop_studio(pid)


def export_versions(proj_dir: Path) -> list[str]:
    cfg = _read_json_safe(proj_dir / "project.json")
    return [str(e.get("version")) for e in (cfg or {}).get("exports") or [] if isinstance(e, dict) and e.get("version")]


def handoff_api(root: Path, project_id: str, ids: list[str] | None = None) -> dict[str, Any]:
    """修订交接指令（只读）：选中的待处理批注 → 给用户自己的 Agent 会话的一段话。"""
    items = list_feedback(root, project_id)
    if ids:
        known = {it.get("id") for it in items}
        missing = [x for x in ids if x not in known]
        if missing:
            raise WorkbenchError("FEEDBACK_NOT_FOUND", f"未找到批注：{'、'.join(missing)}", 404)
    text = build_agent_prompt(project_id, items, ids)
    picked = [it["id"] for it in items if it.get("status", "open") in workbench_feedback.PENDING and not it.get("draft")
              and (not ids or it["id"] in ids)]
    return {"text": text, "feedbackIds": picked}


def list_revisions_api(root: Path, project_id: str) -> list[dict[str, Any]]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return workbench_revisions.list_revisions(proj_dir)


def get_revision_api(root: Path, project_id: str, revision_id: str) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    try:
        return workbench_revisions.read_revision(proj_dir, revision_id)
    except workbench_revisions.RevisionError as exc:
        raise WorkbenchError(exc.code, exc.message, exc.status) from exc


def qc_ack_api(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """S15：用户对需复核的检查项点「没问题」（绑定版本与成片 sha256）。返回更新后的质检结论。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not (proj_dir / "project.json").is_file():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    body = payload if isinstance(payload, dict) else {}
    try:
        return qc_explain.ack(proj_dir, str(body.get("version") or ""), str(body.get("key") or ""))
    except qc_explain.AckError as exc:
        raise WorkbenchError(exc.code, exc.message, exc.status) from exc


def inbox_api(root: Path) -> dict[str, Any]:
    rows = workbench_revisions.inbox(root)
    return {"projects": rows, "total": sum(r["count"] for r in rows)}


def check_compat_api(root: Path, recipe_id: str, target_style: str) -> dict[str, Any]:
    res = promote.check_recipe_compatibility(root, recipe_id, target_style)
    return res.to_dict()


def check_mix_api(root: Path, primary_style: str, borrow_style: str, aspect: str) -> dict[str, Any]:
    res = promote.check_multi_reference_mix(root, primary_style, borrow_style, aspect)
    return res.to_dict()


def triage_feedback_api(root: Path, project_id: str | None = None) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId") if project_id else None
    return promote.triage_feedback(root, pid)


def get_acquire_providers(root: Path, project_id: str | None = None) -> dict[str, Any]:
    """探测各素材供应链路由真实就绪/阻塞状态（不掩盖缺密钥或未授权）。"""
    proj_p = None
    perms: dict[str, Any] = {}
    if project_id:
        pid = validate_ident(project_id, "projectId")
        proj_p = safe_resolve(root, f"projects/{pid}")
        pj = _read_json_safe(proj_p / "project.json") or {}
        perms = pj.get("permissions") or {}

    local_cnt = len((_read_json_safe(root / "media" / "catalog.json") or {}).get("assets") or [])
    sfx_cnt = len(list((root / "media" / "sfx").glob("*.meta.json"))) if (root / "media" / "sfx").is_dir() else 0
    has_pexels_key = bool(os.environ.get("PEXELS_API_KEY", "").strip())

    providers = [
        {"provider": "local", "label": "私有素材库", "state": "ready", "detail": f"catalog {local_cnt} 项已索引"},
        {"provider": "procedural", "label": "程序化音效", "state": "ready", "detail": f"{sfx_cnt} 组 SFX 就绪"},
        {
            "provider": "pexels",
            "label": "Pexels 公共库",
            "state": "ready" if (has_pexels_key and (not proj_p or perms.get("publicAssetSearch"))) else "blocked",
            "detail": (
                "环境变量 PEXELS_API_KEY 已配置"
                if has_pexels_key
                else "未设置 PEXELS_API_KEY（遵循安全边界保持阻塞）"
            ),
        },
        {
            "provider": "image-generation",
            "label": "外部 AI 生图",
            "state": "blocked",
            "detail": "默认需 paidGeneration=true 且依外部模型容量而定",
        },
        {
            "provider": "video-generation",
            "label": "外部 AI 生视频",
            "state": "blocked",
            "detail": "离线模式：需 paidGeneration=true 及已授权外部回调（未启用真实外网付费调用）",
        },
    ]
    return {"providers": providers}


def acquire_search_api(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    provider = str(payload.get("provider") or "local")
    project_id = str(payload.get("projectId") or "").strip() or None
    proj_p = safe_resolve(root, f"projects/{validate_ident(project_id, 'projectId')}") if project_id else None
    keywords = payload.get("keywords")
    if isinstance(keywords, str):
        keywords = [k.strip() for k in re.split(r"[\s,，]+", keywords) if k.strip()]
    req = {
        "provider": provider,
        "keywords": keywords or [],
        "mediaType": payload.get("mediaType") or None,
        "commercialOnly": bool(payload.get("commercialOnly", True)),
        "prompt": str(payload.get("prompt") or ""),
    }
    res = asset_acquire.search(req, root=root, project=proj_p)
    return res.to_dict()


def get_project_timeline(root: Path, project_id: str, version: str | None = None) -> dict[str, Any]:
    """S14-T1.3：版本、镜头、旁白短句、批注的统一只读视图（tools/project_timeline.py）。"""
    pid = validate_ident(project_id, "projectId")
    safe_resolve(root, f"projects/{pid}")
    if version is not None and not re.fullmatch(r"v\d{3,}", version):
        raise WorkbenchError("INVALID_PARAM", "version 须形如 v002", 400)
    try:
        return project_timeline.build(root, pid, version)
    except project_timeline.TimelineError as exc:
        raise WorkbenchError(exc.code, exc.message, exc.status) from exc


def review_map_api(root: Path, project_id: str) -> dict[str, Any]:
    from tools import review_map

    timeline = get_project_timeline(root, project_id)
    proj = safe_resolve(root, f"projects/{project_id}")
    cfg = project_meta.load_cfg(proj)
    return review_map.build(proj, cfg, timeline, qc_explain.explain(proj), resolve_project_audio(root, proj, cfg))


def version_diff_api(root: Path, project_id: str, va: str | None, vb: str | None) -> dict[str, Any]:
    """S14-T1.7：两个版本逐帧画面差异按镜头汇总。"""
    pid = validate_ident(project_id, "projectId")
    safe_resolve(root, f"projects/{pid}")
    for v in (va, vb):
        if not v or not re.fullmatch(r"v\d{3,}", v):
            raise WorkbenchError("INVALID_PARAM", "a、b 须为版本号，如 v002", 400)
    try:
        return version_diff.diff_versions(root, pid, va, vb)
    except (version_diff.DiffError, project_timeline.TimelineError) as exc:
        raise WorkbenchError(exc.code, exc.message, exc.status) from exc


def _cue_error(exc: director_cues.CueError) -> WorkbenchError:
    return WorkbenchError(exc.code, exc.message, exc.status, exc.details)


def get_cues_api(root: Path, project_id: str) -> dict[str, Any]:
    """S14-T2.5：导演可调块（时间点与文字）当前值与允许范围。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    try:
        out = director_cues.describe(proj_dir)
    except director_cues.CueError as exc:
        raise _cue_error(exc) from exc
    out["readonly"] = project_meta.readonly_reason(proj_dir)
    return out


def _cue_changes(body: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    cues, text = body.get("cues") or {}, body.get("text") or {}
    if not isinstance(cues, dict) or not isinstance(text, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "cues 与 text 须为对象（key → 新值）", 400)
    if len(cues) + len(text) > 200:
        raise WorkbenchError("INVALID_PAYLOAD", "一次改动不能超过 200 项", 400)
    return cues, text


def save_cues_api(root: Path, project_id: str, body: Any) -> dict[str, Any]:
    """写回可调块：只读项目 409；已批准项目 409（先克隆）；写入后成片与工程不再一致，等用户点「出新版本」。"""
    if not isinstance(body, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not proj_dir.is_dir():
        raise WorkbenchError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    _ensure_writable(proj_dir)
    cfg = project_meta.load_cfg(proj_dir)
    if cfg.get("status") == "approved":
        raise WorkbenchError("PROJECT_APPROVED", "已批准的项目不能再改；要改请先克隆一份", 409)
    cues, text = _cue_changes(body)
    note = str(body.get("note") or "").strip()[:500]
    exports = [e for e in cfg.get("exports") or [] if isinstance(e, dict)]
    base = exports[-1].get("version") if exports else None
    with workbench_feedback.project_lock(proj_dir):
        try:
            res = director_cues.write(proj_dir, cues, text, note=note, base_version=base, author="workbench")
        except director_cues.CueError as exc:
            raise _cue_error(exc) from exc
    if res.get("changed") and cfg.get("status") != "revising":
        # 工程已改、成片还是旧版：走状态机旁路进入 revising（记录改了什么），出新版本后再回到审片
        what = "、".join(str(d.get("label") or d.get("key")) for d in res.get("diff") or [])[:200]
        st = project_state.advance(proj_dir, "revising", f"工作台精修：{what or '可调块'}（基于 {base or '无导出'}）")
        res["status"] = "revising" if st.status not in ("blocked", "fail") else cfg.get("status")
    res["binding"] = project_timeline.build(root, pid)["binding"]
    return res


_STAGE_BRIDGE = """<script>
/* S14 实时舞台桥：父页面用 postMessage 驱动 seek；沙箱 iframe 里只接受父窗口的消息 */
(function () {
  function engine() {
    if (window.__player && window.__playerReady === true && typeof window.__player.seek === "function") return "hf";
    if (window.__ready === true && typeof window.seekTo === "function") return "dir";
    return null;
  }
  window.addEventListener("message", function (e) {
    if (e.source !== window.parent) return;
    var d = e.data || {};
    if (d.avs !== "seek") return;
    var en = engine();
    if (!en) return;
    var t = Number(d.t) || 0;
    if (en === "hf") window.__player.seek(t); else window.seekTo(t);
  });
  var n = 0;
  (function poll() {
    if (engine()) { window.parent.postMessage({ avs: "ready" }, "*"); return; }
    if (++n < 600) setTimeout(poll, 50);
  })();
})();
</script>"""


def stage_html(root: Path, project_id: str, cues_raw: str | None, text_raw: str | None) -> str:
    """S14-T2.3：实时舞台。读 output_video.html，在内存里套用未保存的可调块改动（不写盘），
    注入 <base> 让相对资源从 /files/projects/<pid>/ 取，再注入 postMessage 桥。"""
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    if not (proj_dir / "output_video.html").is_file():
        raise WorkbenchError("NOT_DIRECTOR_PROJECT", "实时舞台目前只支持导演直写工程（output_video.html）", 404)
    try:
        cues = json.loads(cues_raw) if cues_raw else {}
        text = json.loads(text_raw) if text_raw else {}
    except json.JSONDecodeError as exc:
        raise WorkbenchError("INVALID_PARAM", f"cues / text 不是合法 JSON：{exc}", 400) from exc
    cues, text = _cue_changes({"cues": cues, "text": text})
    try:
        html = director_cues.preview_html(proj_dir, cues, text)
    except director_cues.CueError as exc:
        raise _cue_error(exc) from exc
    base = f'<base href="/files/projects/{pid}/">'
    m = re.search(r"<head[^>]*>", html, re.I)
    if m:
        return html[:m.end()] + base + _STAGE_BRIDGE + html[m.end():]
    return base + _STAGE_BRIDGE + html


def get_project_pipeline(root: Path, project_id: str) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    safe_resolve(root, f"projects/{pid}")
    try:
        return first_cut.get_project_pipeline_status(root, pid)
    except first_cut.FirstCutError as exc:
        raise _wrap_domain_error(exc) from exc


def draft_storyboard_api(root: Path, project_id: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    pid = validate_ident(project_id, "projectId")
    proj_dir = safe_resolve(root, f"projects/{pid}")
    body = {} if payload is None else payload
    if not isinstance(body, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)

    raw_max = body.get("maxScenes", 6)
    if isinstance(raw_max, bool) or not isinstance(raw_max, int) or not (1 <= raw_max <= 24):
        raise WorkbenchError("INVALID_PARAM", "maxScenes 须为 1..24 之间的整数", 400)

    raw_overwrite = body.get("overwrite", False)
    if not isinstance(raw_overwrite, bool):
        raise WorkbenchError("INVALID_PARAM", "overwrite 必须为布尔值", 400)

    raw_write = body.get("write", True)
    if not isinstance(raw_write, bool):
        raise WorkbenchError("INVALID_PARAM", "write 必须为布尔值", 400)

    raw_prefer = body.get("preferRecipes")
    prefer_recipes: list[str] | None = None
    if raw_prefer is not None:
        if not isinstance(raw_prefer, list) or not all(isinstance(x, str) and x.strip() for x in raw_prefer):
            raise WorkbenchError("INVALID_PARAM", "preferRecipes 必须为非空字符串数组", 400)
        prefer_recipes = [x.strip() for x in raw_prefer]
    if raw_write:
        _ensure_writable(proj_dir)

    try:
        return first_cut.draft_storyboard_from_script(
            root,
            pid,
            max_scenes=raw_max,
            overwrite=raw_overwrite,
            prefer_recipes=prefer_recipes,
            write=raw_write,
        )
    except first_cut.FirstCutError as exc:
        raise _wrap_domain_error(exc) from exc


def clone_project_api(root: Path, source_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    try:
        return workbench_ledger.clone_project(root, source_id, payload)
    except workbench_ledger.LedgerError as exc:
        raise _wrap_domain_error(exc) from exc


def update_project_meta_api(root: Path, project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    try:
        return workbench_ledger.update_project_meta(root, project_id, payload)
    except workbench_ledger.LedgerError as exc:
        raise _wrap_domain_error(exc) from exc


def studio_ledger_api(root: Path, job_manager: JobManager) -> dict[str, Any]:
    try:
        return workbench_ledger.collect_studio_ledger(root, job_manager=job_manager)
    except workbench_ledger.LedgerError as exc:
        raise _wrap_domain_error(exc) from exc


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


# ---------------------------------------------------------------- 任务单（S11-R1，工作台侧）
def _task_call(fn: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
    try:
        return fn(*args, **kwargs)
    except tasks_tool.TaskError as exc:
        raise WorkbenchError(exc.code, exc.message, exc.status) from exc


def list_tasks_api(root: Path, status: str | None = None) -> dict[str, Any]:
    if status and status not in tasks_tool.STATUSES:
        raise WorkbenchError("INVALID_STATUS", f"未知任务状态：{status}", 400)
    return {"tasks": [_task_view(root, t) for t in _task_call(tasks_tool.list_tasks, root, status)]}


def _task_view(root: Path, task: dict[str, Any]) -> dict[str, Any]:
    """S14-T4.1：任务卡要的项目现状——封面、当前版本、时长、占位配音、流水线走到哪一步。只读。"""
    from tools import task_progress  # S15：七步进度、正在跑的后台任务与时间线

    task = {**task, "progress": task_progress.progress(root, task)}
    pid = task.get("projectId")
    proj_dir = root / "projects" / str(pid or "")
    if not pid or not (proj_dir / "project.json").is_file():
        return task
    view: dict[str, Any] = {}
    try:
        detail = get_project_detail(root, pid)
        exports = detail.get("exports") or []
        latest = exports[-1] if exports else None
        cover = detail.get("cover") or {}
        view["previewUrl"] = cover.get("url") if latest and cover.get("version") == latest["version"] else None
        view["reviewCount"] = sum(1 for it in (detail.get("qc") or {}).get("items", [])
                                  if it["state"] == "needs-review" and not it.get("acked"))
        if latest:
            view["latestVersion"] = latest.get("version")
            dur = _probe_duration(proj_dir / latest["path"]) if latest.get("path") else None
            view["durationSec"] = round(float(dur), 1) if dur else None
        pl = get_project_pipeline(root, pid)
        cur = next((s for s in pl.get("steps") or [] if s.get("state") != "done"), None)
        view["step"] = {"label": cur.get("label"), "detail": cur.get("detail")} if cur else {"label": "已导出", "detail": pl.get("nextLabel")}
        source = (detail.get("audioInput") or {}).get("source")
        view["placeholderVoice"] = source == "tts-preview" if source else task.get("voice") == "placeholder"
    except WorkbenchError:
        return task
    return {**task, "projectView": view}


_DURATION_CACHE: dict[tuple[str, float, int], float | None] = {}


def _probe_duration(path: Path) -> float | None:
    """成片时长；按 (路径, mtime, 大小) 缓存——任务进度页每 5 秒刷新，不能每次都起 ffprobe。"""
    if not path.is_file():
        return None
    st = path.stat()
    key = (str(path), st.st_mtime, st.st_size)
    if key not in _DURATION_CACHE:
        _DURATION_CACHE[key] = _probe_duration_raw(path)
    return _DURATION_CACHE[key]


def _probe_duration_raw(path: Path) -> float | None:
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                             capture_output=True, text=True, timeout=15, check=False).stdout.strip()
        return float(out) if out else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def get_task_api(root: Path, task_id: str) -> dict[str, Any]:
    return _task_view(root, _task_call(tasks_tool.get, root, task_id))


def create_task_api(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WorkbenchError("INVALID_PAYLOAD", "请求体须为 JSON 对象", 400)
    return _task_call(tasks_tool.create, root, payload, by="user", source="workbench")


def upload_task_material_api(root: Path, task_id: str, *, filename: str, data: bytes) -> dict[str, Any]:
    if len(data) > MAX_UPLOAD_BYTES:
        raise WorkbenchError("FILE_TOO_LARGE", "文件超过上传上限", 413)
    path = _task_call(tasks_tool.save_upload, root, task_id, filename, data)
    return {"path": path, "task": _task_call(tasks_tool.get, root, task_id)}


def note_task_api(root: Path, task_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """S15：从工作台给任务写一句备注（记为用户）。Agent 走操作 task.note（记为 Agent）。"""
    body = payload if isinstance(payload, dict) else {}
    return _task_view(root, _task_call(tasks_tool.note, root, task_id, str(body.get("text") or ""), by="user"))


def review_task_api(root: Path, task_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """用户验收 / 退回（须说明）/ 取消（须说明）。"""
    body = payload if isinstance(payload, dict) else {}
    to = str(body.get("to") or "")
    if to not in ("accepted", "rejected", "cancelled"):
        raise WorkbenchError("INVALID_STATUS", "to 只能是 accepted / rejected / cancelled", 400)
    return _task_call(tasks_tool.transition, root, task_id, to, by="user", note=str(body.get("note") or ""))
