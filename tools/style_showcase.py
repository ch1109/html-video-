#!/usr/bin/env python3
"""S14-T3.2：风格的「主视觉」——找一部用这个风格做的成片，标出三个值得看的时刻。

三个时刻按镜头位置估计（不是人工标注，界面上照实说明）：
- 标题怎么进：第一镜开头
- 证据怎么呈现：标题或配方里带「证据 / 数字 / 对比 / 卷宗」的那一镜，找不到就取中间一镜
- 两镜怎么接：第一、二镜交界前 0.8 秒
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import project_meta, project_timeline

_EVIDENCE = re.compile(r"证据|数字|对比|卷宗|账|evidence|dossier|number|balance|compar", re.I)


_STYLE_NAME_RE = re.compile(r"《([^》]+)》|「([^」]+)」|·\s*([^（(\n·]+)")


def style_display_name(design_md: str) -> str:
    """design.md 第一行标题里的中文名：《暗房审片台 · Obsidian Lightbox》→「暗房审片台」。取不到返回空串。"""
    first = next((ln for ln in design_md.splitlines() if ln.startswith("#")), "")
    m = _STYLE_NAME_RE.search(first)
    if not m:
        return ""
    name = next(g for g in m.groups() if g).strip()
    return re.split(r"\s*[·（(—]\s*", name)[0].strip() or name


def style_names(root: Path) -> dict[str, str]:
    """风格中文名 → 风格 ID（取各版本 design.md 标题；同名取编号小的）。"""
    out: dict[str, str] = {}
    for dm in sorted(Path(root).glob("styles/STYLE-*/*/*/design.md")):
        name = style_display_name(dm.read_text(encoding="utf-8", errors="replace")[:400])
        sid = dm.parts[-4]
        if len(name) >= 3 and name not in out:
            out[name] = sid
    return out


def _style_of(cfg: dict[str, Any], proj: Path) -> str:
    """项目用的风格 ID：styleRef → STYLE_PACK.md 里的编号 → STYLE_PACK.md 开头出现的风格中文名。"""
    ref = str(cfg.get("styleRef") or "")
    if not ref:
        pack = proj / "STYLE_PACK.md"
        if pack.is_file():
            head = pack.read_text(encoding="utf-8", errors="replace")[:2000]
            m = re.search(r"STYLE-\d{3}", head)
            if m:
                ref = m.group(0)
            else:
                ref = next((sid for name, sid in style_names(proj.parent.parent).items() if name in head), "")
    m = re.match(r"(STYLE-\d{3})", ref)
    return m.group(1) if m else ""


def _score(cfg: dict[str, Any], proj: Path) -> tuple:
    tags = cfg.get("tags") or []
    return (
        "标杆" in tags,
        cfg.get("status") == "approved",
        not project_meta.readonly_reason(proj),
        cfg.get("engine") != "remotion",
        len(cfg.get("exports") or []),
    )


def pick(root: Path, style_id: str) -> dict[str, Any] | None:
    best: tuple | None = None
    chosen: Path | None = None
    for proj in sorted((root / "projects").iterdir()) if (root / "projects").is_dir() else []:
        if not proj.is_dir():
            continue
        cfg = project_meta.load_cfg(proj)
        if _style_of(cfg, proj) != style_id:
            continue
        if not (cfg.get("exports") or project_meta.scanned_exports(proj)):
            continue
        sc = _score(cfg, proj)
        if best is None or sc > best:
            best, chosen = sc, proj
    if chosen is None:
        return None
    try:
        tl = project_timeline.build(root, chosen.name)
    except project_timeline.TimelineError:
        return None
    exps = tl.get("exports") or []
    if not exps:
        return None
    video = exps[-1]
    shots = tl.get("shots") or []
    moments: list[dict[str, Any]] = []
    if shots:
        moments.append({"label": "标题怎么进", "sec": round(float(shots[0]["startSec"]), 2)})
        mid = next((s for s in shots[1:] if _EVIDENCE.search(f"{s.get('title', '')} {s.get('recipeRef', '')}")), None)
        mid = mid or shots[len(shots) // 2]
        moments.append({"label": "证据怎么呈现", "sec": round(float(mid["startSec"]), 2)})
        if len(shots) > 1:
            moments.append({"label": "两镜怎么接", "sec": round(max(0.0, float(shots[0]["endSec"]) - 0.8), 2)})
    cfg = project_meta.load_cfg(chosen)
    return {
        "projectId": chosen.name,
        "title": cfg.get("title") or chosen.name,
        "version": video.get("version"),
        "videoUrl": f"/files/projects/{chosen.name}/{video['path']}",
        "moments": moments,
        "momentsNote": "按镜头位置估计",
    }
