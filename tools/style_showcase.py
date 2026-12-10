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


def _style_of(cfg: dict[str, Any], proj: Path) -> str:
    ref = str(cfg.get("styleRef") or "")
    if not ref:
        pack = proj / "STYLE_PACK.md"
        if pack.is_file():
            m = re.search(r"STYLE-\d{3}", pack.read_text(encoding="utf-8", errors="replace")[:2000])
            ref = m.group(0) if m else ""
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
