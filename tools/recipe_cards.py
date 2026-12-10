#!/usr/bin/env python3
"""S14-T3.1：配方卡片——中文名与意图、成片里的使用位置、循环预览片段。

预览片段直接从「用过这个配方的成片」里按镜头时间裁出来（不另行渲染）：
这是配方在真实作品里的样子，也最省事。没用过的配方只显示静帧，并如实说明。

预览片段写到 system/registry/recipe-previews/<id>.mp4（mp4 不入库，可随时重建），
来源记录写到同目录 index.json（入库）。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import project_meta  # noqa: E402

CARDS_REL = "system/registry/recipe-cards.json"
PREVIEW_DIR_REL = "system/registry/recipe-previews"
MAX_CLIP_SEC = 6.0


def load_cards(root: Path) -> dict[str, dict[str, str]]:
    p = root / CARDS_REL
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    cards = data.get("cards") if isinstance(data, dict) else None
    return cards if isinstance(cards, dict) else {}


def load_index(root: Path) -> dict[str, Any]:
    try:
        data = json.loads((root / PREVIEW_DIR_REL / "index.json").read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _scene_ref(scene: dict[str, Any]) -> str | None:
    ref = scene.get("recipeRef")
    if ref:
        return str(ref)
    for sh in scene.get("shots") or []:
        if isinstance(sh, dict) and sh.get("recipeRef"):
            return str(sh["recipeRef"])
    return None


def _latest_export(proj: Path) -> Path | None:
    cfg = project_meta.load_cfg(proj)
    recs = [e for e in (cfg.get("exports") or []) if isinstance(e, dict) and e.get("path")]
    for rec in reversed(recs):
        p = proj / str(rec["path"])
        if p.is_file() and p.suffix == ".mp4":
            return p
    scanned = project_meta.scanned_exports(proj)
    for rec in reversed(scanned):
        p = proj / str(rec.get("path") or "")
        if p.is_file() and p.suffix == ".mp4":
            return p
    return None


def find_uses(root: Path) -> dict[str, list[dict[str, Any]]]:
    """每个配方在哪些项目的哪一幕用过、对应成片的哪一段（秒）。"""
    uses: dict[str, list[dict[str, Any]]] = {}
    for sb_p in sorted((root / "projects").glob("*/plan/storyboard.json")):
        proj = sb_p.parents[1]
        try:
            sb = json.loads(sb_p.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        fps = float(sb.get("fps") or 30)
        video = None
        for sc in sb.get("scenes") or []:
            if not isinstance(sc, dict):
                continue
            ref = _scene_ref(sc)
            shots = [sh for sh in sc.get("shots") or [] if isinstance(sh, dict)]
            if not ref or not shots:
                continue
            video = video or _latest_export(proj)
            if video is None:
                break
            start = min(int(sh.get("startFrame") or 0) for sh in shots) / fps
            end = max(int(sh.get("endFrameExclusive") or 0) for sh in shots) / fps
            if end <= start:
                continue
            uses.setdefault(ref.split("@")[0], []).append({
                "projectId": proj.name, "sceneId": sc.get("sceneId"), "recipeRef": ref,
                "video": video.relative_to(root).as_posix(), "startSec": round(start, 3), "endSec": round(end, 3),
                "archived": bool(project_meta.readonly_reason(proj)),
                "engine": project_meta.load_cfg(proj).get("engine") or "",
            })
    return uses


def _pick(cands: list[dict[str, Any]]) -> dict[str, Any]:
    # remotion 项目是同脚本的另一套实现（不是这个 HTML 配方本身），排最后；再优先未归档、片段较长的
    return sorted(cands, key=lambda u: (u["engine"] == "remotion", u["archived"],
                                        -(min(u["endSec"] - u["startSec"], MAX_CLIP_SEC))))[0]


def build_previews(root: Path, ids: list[str] | None = None, force: bool = False) -> dict[str, Any]:
    out_dir = root / PREVIEW_DIR_REL
    out_dir.mkdir(parents=True, exist_ok=True)
    index = load_index(root)
    uses = find_uses(root)
    built, skipped = [], []
    for rid, cands in sorted(uses.items()):
        if ids and rid not in ids:
            continue
        use = _pick(cands)
        clip = out_dir / f"{rid}.mp4"
        prev = index.get(rid) or {}
        same = prev.get("source") == {k: use[k] for k in ("projectId", "sceneId", "video", "startSec", "endSec")}
        if clip.is_file() and same and not force:
            skipped.append(rid)
            continue
        dur = min(use["endSec"] - use["startSec"], MAX_CLIP_SEC)
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", f"{use['startSec']:.3f}", "-t", f"{dur:.3f}",
                        "-i", str(root / use["video"]), "-an", "-vf", "scale=360:-2,fps=30",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-movflags", "+faststart", str(clip)],
                       check=True)
        index[rid] = {"clip": clip.relative_to(root).as_posix(), "durationSec": round(dur, 3),
                      "source": {k: use[k] for k in ("projectId", "sceneId", "video", "startSec", "endSec")},
                      "usedIn": len(cands)}
        built.append(rid)
    (out_dir / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"built": built, "skipped": skipped, "withoutUse": sorted(set(load_cards(root)) - set(uses))}


def card_for(root: Path, rid: str) -> dict[str, Any]:
    """给 list_recipes 用：中文名、意图、预览片段地址与出处。"""
    card = load_cards(root).get(rid) or {}
    idx = load_index(root).get(rid) or {}
    clip = idx.get("clip")
    return {
        "title": card.get("title") or "",
        "intent": card.get("intent") or "",
        "previewClipUrl": f"/files/{clip}" if clip and (root / clip).is_file() else None,
        "previewSource": idx.get("source"),
        "usedIn": idx.get("usedIn", 0),
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="生成配方循环预览片段（从用过该配方的成片里裁出）")
    ap.add_argument("--id", action="append", help="只处理这些配方 ID，可重复")
    ap.add_argument("--force", action="store_true", help="来源没变也重新裁")
    args = ap.parse_args(argv)
    print(json.dumps(build_previews(ROOT, args.id, args.force), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
