#!/usr/bin/env python3
"""项目元数据的唯一推断口径（S14-T1.1）。

无 project.json 的导演手工项目（M1/M2/M3/CRS 等）以前有两套推断：
工作台详情推断为口播驱动，首版流水线却硬写成 silent，同一项目在审片页和分镜页口径相反。
现在两边都从这里取：`load_cfg`、`find_script`、`readonly_reason`。
"""
from __future__ import annotations

import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

_REPO = Path(__file__).resolve().parents[1]
if str(_REPO) not in sys.path:
    sys.path.insert(0, str(_REPO))

from tools import workbench_ledger  # noqa: E402

SCRIPT_CANDIDATES = ("inputs/script.txt", "inputs/script.md", "script.txt")


def _read_json_safe(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def infer_director_meta(proj_dir: Path) -> dict[str, Any]:
    """为未建 project.json 的导演手工项目推断一致的项目元数据。"""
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

    has_script = find_script(proj_dir)[0] is not None
    return {
        "projectId": proj_dir.name,
        "title": title,
        "status": "awaiting_review" if list((proj_dir / "exports").glob("*.mp4")) else "created",
        "createdAt": datetime.fromtimestamp(proj_dir.stat().st_mtime).strftime("%Y-%m-%d"),
        "engine": "html-director",
        "timingDriver": "speech" if has_script else "visual",
        "directMode": False,
        "styleRef": style_ref,
        "delivery": {
            "width": width,
            "height": height,
            "fps": fps,
            "audio": "required" if has_script else "none",
            "format": "mp4",
            **({"frames": frames} if frames else {}),
        },
        "inferred": True,
        # S13-T1：工作台元数据（归档、标签、备注、标题）来自旁挂文件，覆盖推断值
        **workbench_ledger.read_sidecar_meta(proj_dir),
    }


def load_cfg(proj_dir: Path) -> dict[str, Any]:
    """读 project.json；没有就按同一口径推断。既无 project.json 也无导演入口时返回空字典。"""
    pj = _read_json_safe(proj_dir / "project.json")
    if isinstance(pj, dict):
        return pj
    if (proj_dir / "output_video.html").is_file():
        return infer_director_meta(proj_dir)
    return {}


def find_script(proj_dir: Path) -> tuple[Path | None, str]:
    """口播脚本：inputs/script.txt > inputs/script.md > 根目录 script.txt（老导演项目）。空文件视为没有。"""
    for rel in SCRIPT_CANDIDATES:
        cand = proj_dir / rel
        if cand.is_file():
            txt = cand.read_text(encoding="utf-8", errors="replace").strip()
            if txt:
                return cand, txt
    return None, ""


def scanned_exports(proj_dir: Path) -> list[dict[str, Any]]:
    """无导出记录时按 exports/*.mp4 文件扫描出的版本（只读，不含 sha256 / 渲染信息）。"""
    exp_dir = proj_dir / "exports"
    if not exp_dir.is_dir():
        return []
    out = []
    for p in sorted(exp_dir.glob("*.mp4"), key=lambda x: x.stat().st_mtime):
        m_ver = re.search(r"(v\d+)", p.stem, re.IGNORECASE)
        out.append({"version": m_ver.group(1).lower() if m_ver else p.stem,
                    "path": p.relative_to(proj_dir).as_posix(), "scanned": True})
    return out


def readonly_reason(proj_dir: Path) -> str | None:
    """工作台不应写入的项目返回原因（中文），可写返回 None。"""
    cfg = load_cfg(proj_dir)
    if not (proj_dir / "project.json").is_file():
        return "这是没有 project.json 的早期导演手工项目，工作台只读；要修改请交给 Agent 补建工程记录"
    if cfg.get("archived"):
        return "项目已归档，工作台只读；先在项目总览里恢复再修改"
    return None
