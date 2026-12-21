#!/usr/bin/env python3
"""私有素材入库与目录检索（S3-T2，R3.1 / AT-16）。

- 使用 ffprobe 探针读取真实规格，检测可变帧率（VFR），可选按需转 CFR；
- 提取代表帧关键帧并按片段裁切（源文件保持只读）；
- 写入 `media/footage/<ID>.meta.json` 侧车文件并同步更新 `media/catalog.json`。
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from fractions import Fraction
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import sync_registry  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._media import audio_stream, fps_of, frame_count, probe, video_stream  # noqa: E402

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".aiff"}

# S5 轻量化离线语义同义词词典（不启用神经网络 CLIP 权重，诚实标注 clipEnabled=false）
SEMANTIC_SYNONYMS: dict[str, tuple[str, ...]] = {
    "暗房": ("darkroom", "lightbox", "obsidian", "审片"),
    "桌面": ("desk", "broll", "table", "audit", "workspace"),
    "实拍": ("broll", "footage", "real", "desk", "video"),
    "空镜": ("broll", "footage", "ambient"),
    "合规": ("compliance", "audit", "legal", "review"),
    "审计": ("audit", "compliance", "desk", "dossier"),
    "光学": ("optics", "laser", "telemetry", "lens", "interferometry"),
    "激光": ("laser", "optics", "532nm", "1064nm"),
    "示波": ("waveform", "oscilloscope", "signal", "phase"),
    "波形": ("waveform", "wave", "oscilloscope", "signal"),
    "游标": ("vernier", "caliper", "scale", "ruler"),
    "音效": ("sfx", "audio", "hit", "whip", "reveal", "draw"),
    # S11-T1：常用叙事概念（中文任务描述 ↔ 配方/素材英文标签），上下文包与素材检索共用
    "对比": ("comparison", "balance", "versus", "contrast", "scale"),
    "数据": ("number", "metrics", "data", "telemetry"),
    "数字": ("number", "metrics"),
    "流程": ("steps", "workflow", "checklist", "process"),
    "步骤": ("steps", "workflow", "checklist"),
    "证据": ("evidence", "dossier", "document"),
    "条款": ("evidence", "dossier", "clause"),
    "人物": ("person", "identity", "role"),
    "关键词": ("keyword", "label", "callout"),
    "关系": ("graph", "anchor", "network"),
    "横屏": ("16x9", "16:9", "cross-aspect"),
    "竖屏": ("9:16", "cross-aspect"),
}


def _expand_semantic_terms(keywords: list[str]) -> list[str]:
    expanded: list[str] = []
    seen: set[str] = set()
    for kw in keywords:
        for group_key, syns in SEMANTIC_SYNONYMS.items():
            candidates = (group_key, *syns)
            if any(kw == c.lower() or kw in c.lower() or c.lower() in kw for c in candidates):
                for c in candidates:
                    cl = c.lower()
                    if cl != kw and cl not in seen:
                        seen.add(cl)
                        expanded.append(cl)
    return expanded


def _parse_rate(rate_str: str | None) -> float:
    if not rate_str or rate_str == "0/0":
        return 0.0
    try:
        return float(Fraction(rate_str))
    except (ValueError, ZeroDivisionError):
        return 0.0


def probe_media_meta(path: str | Path) -> dict[str, Any]:
    """探测视频、图片或音频的规范元数据，并判定是否存在可变帧率（VFR）。"""
    p = Path(path)
    info = probe(p)
    v = video_stream(info)
    a = audio_stream(info)
    fmt = info.get("format") or {}
    ext = p.suffix.lower()

    if v is not None:
        if ext in IMAGE_EXTS or (v.get("codec_name") in ("png", "mjpeg", "webp", "bmp") and fmt.get("format_name") in ("image2", "png_pipe", "jpeg_pipe", "webp_pipe")):
            return {
                "mediaType": "image",
                "width": int(v["width"]),
                "height": int(v["height"]),
                "fps": 0.0,
                "avgFps": 0.0,
                "isVfr": False,
                "frames": 1,
                "durationSec": 0.0,
                "hasAudio": False,
                "codec": v.get("codec_name"),
            }
        r_fps = fps_of(v)
        avg_fps = _parse_rate(v.get("avg_frame_rate"))
        rel_diff = abs(avg_fps - r_fps) / r_fps if r_fps > 0 and avg_fps > 0 else 0.0
        dur = float(v.get("duration") or fmt.get("duration") or 0.0)
        return {
            "mediaType": "video",
            "width": int(v["width"]),
            "height": int(v["height"]),
            "fps": round(r_fps, 3),
            "avgFps": round(avg_fps, 3),
            "isVfr": rel_diff > 0.01,
            "frames": frame_count(info),
            "durationSec": round(dur, 3),
            "hasAudio": a is not None,
            "codec": v.get("codec_name"),
        }

    if a is not None or ext in AUDIO_EXTS:
        dur = float((a or {}).get("duration") or fmt.get("duration") or 0.0)
        return {
            "mediaType": "audio",
            "width": 0,
            "height": 0,
            "fps": 0.0,
            "avgFps": 0.0,
            "isVfr": False,
            "frames": 0,
            "durationSec": round(dur, 3),
            "hasAudio": True,
            "codec": (a or {}).get("codec_name"),
        }

    raise RuntimeError(f"无法识别的媒体流类型: {p}")


def convert_to_cfr(src: str | Path, dst: str | Path, fps: float) -> dict[str, Any]:
    """将 VFR 视频安全转换为固定帧率 CFR 副本（源文件保持只读），返回映射元信息。"""
    src_p, dst_p = Path(src), Path(dst)
    dst_p.parent.mkdir(parents=True, exist_ok=True)
    src_meta = probe_media_meta(src_p)
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-nostdin",
        "-i", str(src_p),
        "-vf", f"fps={fps}",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-c:a", "copy",
        str(dst_p),
    ]
    subprocess.run(cmd, check=True)
    cfr_meta = probe_media_meta(dst_p)
    return {
        "sourcePath": str(src_p),
        "cfrPath": str(dst_p),
        "sourceAvgFps": src_meta.get("avgFps"),
        "targetFps": fps,
        "actualFps": cfr_meta.get("fps"),
        "frames": cfr_meta.get("frames"),
        "isVfr": False,
    }


def trim_segment(src: str | Path, dst: str | Path, start_sec: float, end_sec: float) -> Path:
    """按起止秒区间精准裁切媒体片段（源文件保持只读）。"""
    if end_sec <= start_sec or start_sec < 0:
        raise ValueError(f"非法裁切区间: [{start_sec}, {end_sec})")
    src_p, dst_p = Path(src), Path(dst)
    dst_p.parent.mkdir(parents=True, exist_ok=True)
    dur = round(end_sec - start_sec, 4)
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-nostdin",
        "-ss", f"{start_sec:.4f}",
        "-i", str(src_p),
        "-t", f"{dur:.4f}",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        str(dst_p),
    ]
    subprocess.run(cmd, check=True)
    return dst_p


def extract_keyframe(src: str | Path, out_png: str | Path, *, at_sec: float = 0.0, width: int = 360) -> Path:
    """从视频或图片提取代表帧 PNG 缩略图。"""
    src_p, out_p = Path(src), Path(out_png)
    out_p.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-nostdin",
        "-ss", f"{max(0.0, at_sec):.3f}",
        "-i", str(src_p),
        "-frames:v", "1",
        "-vf", f"scale={width}:-2",
        str(out_p),
    ]
    subprocess.run(cmd, check=True)
    return out_p


def ingest(
    root: str | Path,
    *,
    source: str | Path,
    asset_id: str,
    license_str: str,
    source_label: str = "private",
    tags: list[str] | tuple[str, ...] = (),
    segment: tuple[float, float] | None = None,
    convert_cfr_fps: float | None = None,
    safe_zones: dict[str, Any] | None = None,
    notes: str | None = None,
    sync_index: bool = True,
) -> Result:
    """将私有素材安全探针校验后入库至 media/footage/，并写侧车与同步 catalog。"""
    root_p = Path(root)
    src_p = Path(source)
    res = Result(tool="media_ingest.ingest")

    if not src_p.is_file():
        res.add_issue("SOURCE_MISSING", f"源文件不存在: {src_p}", location=str(src_p))
        return res
    if license_str not in sync_registry.LICENSES:
        res.add_issue("INVALID_LICENSE", f"非法授权枚举: {license_str}", location=str(src_p))
        return res

    footage_dir = root_p / "media" / "footage"
    thumbs_dir = footage_dir / "thumbs"
    footage_dir.mkdir(parents=True, exist_ok=True)
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    ext = src_p.suffix.lower() or ".mp4"
    dst_media = footage_dir / f"{asset_id}{ext}"

    work_src = src_p
    cfr_info: dict[str, Any] | None = None
    if segment is not None:
        trim_segment(work_src, dst_media, segment[0], segment[1])
        work_src = dst_media
    if convert_cfr_fps is not None:
        cfr_tmp = footage_dir / f".{asset_id}.cfr{ext}"
        cfr_info = convert_to_cfr(work_src, cfr_tmp, convert_cfr_fps)
        cfr_tmp.replace(dst_media)
    elif segment is None:
        shutil.copy2(src_p, dst_media)

    meta = probe_media_meta(dst_media)
    if cfr_info is not None:
        meta["cfrMapping"] = cfr_info

    thumb_rel = None
    if meta["mediaType"] in ("video", "image"):
        thumb_path = thumbs_dir / f"{asset_id}.png"
        at = min(0.5, meta["durationSec"] / 2) if meta["mediaType"] == "video" and meta["durationSec"] > 0 else 0.0
        extract_keyframe(dst_media, thumb_path, at_sec=at)
        thumb_rel = thumb_path.relative_to(root_p).as_posix()

    media_rel = dst_media.relative_to(root_p).as_posix()
    sidecar = {
        "id": asset_id,
        "type": meta["mediaType"],
        "path": media_rel,
        "license": license_str,
        "source": source_label,
        "sha256": file_sha256(dst_media),
        "tags": list(tags),
        "meta": meta,
        **({"previewKeyframe": thumb_rel} if thumb_rel else {}),
        **({"safeZones": safe_zones} if safe_zones else {}),
        **({"notes": notes} if notes else {}),
    }
    meta_path = footage_dir / f"{asset_id}.meta.json"
    meta_path.write_text(json.dumps(sidecar, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    res.artifacts.extend([media_rel, meta_path.relative_to(root_p).as_posix()])
    if thumb_rel:
        res.artifacts.append(thumb_rel)

    if sync_index:
        sync_res = sync_registry.run(root_p)
        res.issues.extend(sync_res.issues)

    res.metrics.update(assetId=asset_id, mediaType=meta["mediaType"], frames=meta["frames"], fps=meta["fps"])
    res.nextAction = "已入库并更新 media/catalog.json"
    return res


def search_local_catalog(
    catalog_path: str | Path,
    *,
    keywords: list[str] | tuple[str, ...] = (),
    tags: list[str] | tuple[str, ...] = (),
    media_type: str | None = None,
    commercial_only: bool = True,
    min_width: int = 0,
    min_height: int = 0,
    semantic: bool = True,
) -> list[dict[str, Any]]:
    """按许可、分辨率、标签与关键词/离线同义词过滤检索本地目录，并按命中度降序排序。"""
    p = Path(catalog_path)
    if not p.is_file():
        return []
    assets = json.loads(p.read_text(encoding="utf-8")).get("assets", [])
    kw_lower = [k.strip().lower() for k in keywords if k and k.strip()]
    syn_lower = _expand_semantic_terms(kw_lower) if (semantic and kw_lower) else []
    req_tags = {t.strip().lower() for t in tags if t and t.strip()}

    # Discover existing material described in a sentence without weakening license or tag filters.
    def fragments(t):
        return set(re.findall(r'[a-z0-9]{3,}|(?=([\u4e00-\u9fff]{2}))',t)) - {''} | set(re.findall(r'[a-z0-9]{3,}',t))
    fuzzy = fragments(' '.join(kw_lower)) if semantic else set()
    scored: list[tuple[int, dict[str, Any]]] = []
    for a in assets:
        if commercial_only and a.get("license") != "commercial-ok":
            continue
        if media_type and a.get("type") != media_type:
            continue
        m = a.get("meta") or {}
        if min_width and int(m.get("width", 0) or 0) < min_width:
            continue
        if min_height and int(m.get("height", 0) or 0) < min_height:
            continue
        a_tags = {str(t).lower() for t in (a.get("tags") or [])}
        if req_tags and not req_tags.issubset(a_tags):
            continue

        hay = " ".join([
            str(a.get("id", "")),
            str(a.get("source", "")),
            str(a.get("notes", "")),
            " ".join(a_tags),
        ]).lower()
        exact_hits = sum(2 for kw in kw_lower if kw in hay)
        syn_hits = sum(1 for sk in syn_lower if sk in hay)
        tokens = fuzzy.intersection(fragments(hay + ' ' + str(a.get('path', '')).lower())) if fuzzy else set()
        hits = 10 * exact_hits + 4 * syn_hits + min(3, len(tokens))
        if kw_lower and hits == 0:
            continue
        scored.append((hits, a))

    scored.sort(key=lambda item: (-item[0], str(item[1].get("id", ""))))
    return [item[1] for item in scored]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_in = sub.add_parser("ingest", help="入库私有视频/图片并同步 catalog")
    p_in.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    p_in.add_argument("--source", required=True)
    p_in.add_argument("--id", required=True, dest="asset_id")
    p_in.add_argument("--license", required=True, dest="license_str")
    p_in.add_argument("--source-label", default="private")
    p_in.add_argument("--tags", default="")
    p_in.add_argument("--segment", nargs=2, type=float, metavar=("START", "END"))
    p_in.add_argument("--cfr-fps", type=float)
    p_in.add_argument("--notes")

    p_q = sub.add_parser("search", help="过滤检索本地 media/catalog.json")
    p_q.add_argument("--catalog", default="media/catalog.json")
    p_q.add_argument("--keywords", default="")
    p_q.add_argument("--tags", default="")
    p_q.add_argument("--type", dest="media_type")
    p_q.add_argument("--include-noncommercial", action="store_true")
    p_q.add_argument("--min-width", type=int, default=0)
    p_q.add_argument("--min-height", type=int, default=0)
    p_q.add_argument("--no-semantic", action="store_true", help="禁用离线同义词扩展")

    args = ap.parse_args(argv)
    if args.cmd == "ingest":
        tags = [t.strip() for t in args.tags.split(",") if t.strip()]
        seg = tuple(args.segment) if args.segment else None
        return ingest(
            args.root,
            source=args.source,
            asset_id=args.asset_id,
            license_str=args.license_str,
            source_label=args.source_label,
            tags=tags,
            segment=seg,
            convert_cfr_fps=args.cfr_fps,
            notes=args.notes,
        ).emit()

    kws = [k.strip() for k in args.keywords.split(",") if k.strip()]
    tags = [t.strip() for t in args.tags.split(",") if t.strip()]
    rows = search_local_catalog(
        args.catalog,
        keywords=kws,
        tags=tags,
        media_type=args.media_type,
        commercial_only=not args.include_noncommercial,
        min_width=args.min_width,
        min_height=args.min_height,
        semantic=not args.no_semantic,
    )
    print(json.dumps({
        "searchMode": "offline-literal" if args.no_semantic else "offline-synonym-index",
        "clipEnabled": False,
        "count": len(rows),
        "assets": rows,
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
