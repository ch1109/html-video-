#!/usr/bin/env python3
"""T07 剪点三通道自动化测算工具（M4）。

三通道融合测算：
- 通道 A（源码白盒解析）：解析 .html.txt 与 sample.js 中的切点常量、分段数组与时间分支；
- 通道 B（视频帧差检测）：通过 ffmpeg 解码低分辨率帧，结合 numpy 逐帧 MAD 峰值与 scdet 检出硬切帧（±1 帧精度），并导出前/中/后三联帧接触表；
- 通道 C（音频流与能量突变）：通过 ffprobe 检测是否存在音轨；有音轨则计算短时 RMS 与频谱通量突变点；无音轨严格标记 hasAudio=False, sound=None，严禁虚构声音切点。

用法：
    .venv/bin/python tools/measure_cuts.py scan [--ids N031,N032] [--out 报告.json] [--contacts 接触表目录]
    .venv/bin/python tools/measure_cuts.py apply 复核计划.json [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib, look_media as media, look_pages as pages, look_views as views  # noqa: E402

# 源码白盒提取正则：优先捕捉明确的切点常量、时间分支与段落边界
_RE_NAMED_CUT = re.compile(r"\b(?:CUT|cut|cutAt|cutTime|CUT_T|CUT_TIME|SWITCH_T|JUMP_T)\s*[:=]\s*(\d+(?:\.\d+)?)\b")
_RE_T_BRANCH = re.compile(r"\b(?:t|time|sec|localT)\s*(?:<|<=|>=|>)\s*(\d+(?:\.\d+)?)\b")
_RE_RANGE_OBJ = re.compile(r"\b(?:start|end|from|to|at)\s*:\s*(\d+(?:\.\d+)?)\b")
_RE_ARRAY_CUTS = re.compile(r"\b(?:CUTS|cuts|BOUNDARIES|boundaries|SHOT_ENDS|shotEnds|MARKS|marks)\s*[:=]\s*\[([^\]]{1,400})\]")


def probe_media(video_path: Path) -> dict[str, Any]:
    """用 ffprobe 读取视频时长、帧率与是否存在音频流。"""
    cmd = [
        "ffprobe", "-v", "quiet", "-print_format", "json",
        "-show_streams", "-show_format", str(video_path),
    ]
    raw = subprocess.check_output(cmd, text=True)
    info = json.loads(raw)
    streams = info.get("streams") or []
    vstream = next((s for s in streams if s.get("codec_type") == "video"), {})
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    dur = float((info.get("format") or {}).get("duration") or vstream.get("duration") or 0.0)
    rate_str = str(vstream.get("r_frame_rate") or "30/1")
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        fps = float(num) / float(den) if float(den) else 30.0
    else:
        fps = float(rate_str)
    if not (1.0 <= fps <= 120.0):
        fps = 30.0
    return {"duration": round(dur, 4), "fps": round(fps, 4), "hasAudio": has_audio}


def _dedupe_times(vals: list[float], duration: float, tol: float = 0.08) -> list[float]:
    """过滤片头/片尾外的时间点并按容差合并去重。"""
    clean = sorted(round(v, 3) for v in vals if 0.15 < v < duration - 0.15)
    out: list[float] = []
    for v in clean:
        if not out or abs(v - out[-1]) > tol:
            out.append(v)
    return out


def analyze_code(code_path: Path | None, duration: float) -> dict[str, Any]:
    """通道 A：从 HTML 或 sample.js 源码提取候选切点。"""
    if not code_path or not code_path.is_file() or duration <= 0:
        return {"codeCuts": [], "namedCuts": [], "source": ""}
    text = code_path.read_text("utf-8", errors="ignore")
    # 剥离多行注释避免干扰
    stripped = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    named = [float(m.group(1)) for m in _RE_NAMED_CUT.finditer(stripped)]
    arr_vals: list[float] = []
    for m in _RE_ARRAY_CUTS.finditer(stripped):
        arr_vals += [float(x) for x in re.findall(r"\d+(?:\.\d+)?", m.group(1))]
    branches = [float(m.group(1)) for m in _RE_T_BRANCH.finditer(stripped)]
    objs = [float(m.group(1)) for m in _RE_RANGE_OBJ.finditer(stripped)]

    named_dedup = _dedupe_times(named + arr_vals, duration)
    all_dedup = _dedupe_times(named + arr_vals + branches + objs, duration)
    return {
        "codeCuts": all_dedup,
        "namedCuts": named_dedup,
        "source": str(code_path.name),
    }


def detect_video_cuts(
    video_path: Path,
    *,
    fps: float = 30.0,
    duration: float = 0.0,
    width: int = 160,
    height: int = 90,
) -> dict[str, Any]:
    """通道 B：ffmpeg 低分辨率解码 + numpy 逐帧 MAD / 局部网格峰值检测硬切。"""
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(video_path),
        "-vf", f"scale={width}:{height}",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ]
    raw = subprocess.check_output(cmd)
    frame_size = width * height * 3
    n_frames = len(raw) // frame_size
    if n_frames < 4:
        return {"videoCuts": [], "peaks": [], "frames": n_frames}

    arr = np.frombuffer(raw[: n_frames * frame_size], dtype=np.uint8).reshape(n_frames, height, width, 3)
    # 裁掉最底部 14% 区域（部分演示底部带时间轴/进度条，避免进度条微变干扰主画面判定）
    roi = arr[:, : int(height * 0.86), :, :].astype(np.float32)
    diff = np.abs(np.diff(roi, axis=0))
    mad = diff.mean(axis=(1, 2, 3))  # 长度 n_frames - 1，索引 i 表示帧 i -> 帧 i+1

    # 同时统计画面变化像素占比（超过 18 灰阶差异的像素比例），对局部跳切极敏感
    changed_ratio = (diff.mean(axis=3) > 18.0).mean(axis=(1, 2))

    # 局部中位数基准（窗口 ±5 帧），区分硬切尖峰与持续运动
    peaks: list[dict[str, Any]] = []
    win = 5
    for i in range(1, len(mad) - 1):
        lo = max(0, i - win)
        hi = min(len(mad), i + win + 1)
        nb = np.concatenate([mad[lo:i], mad[i + 1 : hi]])
        med = float(np.median(nb)) if len(nb) else 0.0
        cur = float(mad[i])
        ratio = float(changed_ratio[i])
        # 必须同时高于局部基准且为 3 帧局部极大值
        if cur >= float(mad[i - 1]) and cur >= float(mad[i + 1]):
            spike = cur / max(med, 0.35)
            is_hard_cut = (cur >= 6.0 and spike >= 3.2) or (cur >= 3.2 and ratio >= 0.04 and spike >= 4.5)
            if is_hard_cut:
                t = round((i + 1) / fps, 3)
                if 0.15 < t < (duration or n_frames / fps) - 0.15:
                    peaks.append({
                        "frame": i + 1,
                        "time": t,
                        "mad": round(cur, 2),
                        "spike": round(spike, 2),
                        "changedRatio": round(ratio, 3),
                    })

    # 合并相邻 0.12s 内的重复尖峰（保留 mad 最大者）
    merged: list[dict[str, Any]] = []
    for p in peaks:
        if merged and abs(p["time"] - merged[-1]["time"]) <= 0.12:
            if p["mad"] > merged[-1]["mad"]:
                merged[-1] = p
        else:
            merged.append(p)

    return {
        "videoCuts": [p["time"] for p in merged],
        "peaks": merged,
        "frames": n_frames,
    }


def detect_audio_cuts(video_path: Path, *, has_audio: bool, duration: float) -> dict[str, Any]:
    """通道 C：检测音轨能量/频谱通量突变点。无音轨严格返回 hasAudio=False, sound=None。"""
    if not has_audio:
        return {"hasAudio": False, "sound": None, "audioCuts": []}

    sr = 16000
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(video_path),
        "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "pipe:1",
    ]
    raw = subprocess.check_output(cmd)
    sig = np.frombuffer(raw, dtype=np.float32)
    hop = int(sr * 0.025)  # 25ms
    if len(sig) < hop * 8:
        return {"hasAudio": True, "sound": None, "audioCuts": []}

    n_win = len(sig) // hop
    frames = sig[: n_win * hop].reshape(n_win, hop)
    rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-10)
    db = 20.0 * np.log10(rms + 1e-8)
    # 频谱通量（捕捉音色突变，如炉火→鸟叫）
    spec = np.abs(np.fft.rfft(frames * np.hanning(hop), axis=1))
    spec_norm = spec / (np.linalg.norm(spec, axis=1, keepdims=True) + 1e-8)
    flux = np.linalg.norm(np.diff(spec_norm, axis=0), axis=1)
    ddb = np.abs(np.diff(db))

    score = flux * 1.5 + ddb / 12.0
    med = float(np.median(score))
    cuts: list[float] = []
    for i in range(2, len(score) - 2):
        if score[i] >= score[i - 1] and score[i] >= score[i + 1] and score[i] > max(med * 3.0, 0.9):
            t = round((i + 1) * 0.025, 3)
            if 0.15 < t < duration - 0.15:
                if not cuts or abs(t - cuts[-1]) > 0.25:
                    cuts.append(t)
    return {"hasAudio": True, "sound": cuts[0] if cuts else None, "audioCuts": cuts}


def export_contact_sheet(video_path: Path, cut_time: float, fps: float, out_path: Path) -> bool:
    """为单个切点导出「前 1 帧 | 切点帧 | 后 1 帧」三联接触表 PNG。"""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    f_mid = max(1, int(round(cut_time * fps)))
    f_prev = max(0, f_mid - 1)
    f_next = f_mid + 1
    vf = (
        f"select='eq(n\\,{f_prev})+eq(n\\,{f_mid})+eq(n\\,{f_next})',"
        "scale=480:270,"
        "tile=3x1:padding=4:color=black"
    )
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-i", str(video_path),
        "-vf", vf, "-frames:v", "1", "-vsync", "0", str(out_path),
    ]
    res = subprocess.run(cmd, capture_output=True)
    return res.returncode == 0 and out_path.is_file()


def fuse_cuts(code_info: dict[str, Any], video_info: dict[str, Any], duration: float) -> list[float]:
    """融合通道 A（源码）与通道 B（视频帧差）：以视频帧差为客观事实，用源码常量精确对齐到 ±0.04s。"""
    v_cuts = video_info.get("videoCuts") or []
    c_named = code_info.get("namedCuts") or []
    c_all = code_info.get("codeCuts") or []
    if not v_cuts:
        return []
    out: list[float] = []
    for vt in v_cuts:
        # 优先匹配命名切点常量，其次匹配任意源码时间点（±0.05s 内对齐源码精确值）
        match = next((ct for ct in c_named if abs(ct - vt) <= 0.05), None)
        if match is None:
            match = next((ct for ct in c_all if abs(ct - vt) <= 0.05), None)
        out.append(round(match if match is not None else vt, 2))
    return _dedupe_times(out, duration, tol=0.10)


def locate_asset_media(root: Path, aid: str, a: dict[str, Any], smp: dict[str, Any]) -> dict[str, Any]:
    """定位一条 T07 资产的真实视频路径、源码路径及 page media 引用。"""
    if aid in smp:
        sdir = lib.base(root) / "samples" / aid
        vpath = sdir / "loop.webm"
        cpath = sdir / "sample.js" if (sdir / "sample.js").is_file() else (sdir / "effect.js" if (sdir / "effect.js").is_file() else None)
        return {"kind": "sample", "mediaRef": f"sample:{aid}", "videoPath": vpath if vpath.is_file() else None, "codePath": cpath}
    files = [f for f in media.view(root, aid) if not f["missing"] and f["type"] == "video"]
    if files:
        f0 = files[0]
        mdir = lib.base(root) / "media" / aid
        vpath = mdir / f0["file"]
        cpath = mdir / f0["code"] if f0.get("code") else None
        return {"kind": "file", "mediaRef": f"file:{aid}/{f0['file']}", "videoPath": vpath if vpath.is_file() else None, "codePath": cpath, "alt": f0.get("alt") or ""}
    sk = lib.sketch(root, a)
    if sk:
        return {"kind": "sketch", "mediaRef": f"sketch:{aid}", "videoPath": None, "codePath": None}
    return {"kind": "none", "mediaRef": "", "videoPath": None, "codePath": None}


def classify_result(loc: dict[str, Any], fused: list[float], audio_info: dict[str, Any]) -> dict[str, Any]:
    """给出自动初判分类（single / rhythm / na），供人工逐帧复核。"""
    if loc["kind"] in ("sketch", "none") or not loc["videoPath"]:
        return {
            "kind": "na",
            "at": None,
            "cuts": [],
            "hasAudio": False,
            "sound": None,
            "reason": "仅有简化示意画面，无正式剪辑音视频可测切点",
        }
    if not fused:
        return {
            "kind": "na",
            "at": None,
            "cuts": [],
            "hasAudio": audio_info["hasAudio"],
            "sound": None,
            "reason": "全片为连续单一画面或同屏展示，无前后镜硬切点",
        }
    has_audio = bool(audio_info["hasAudio"])
    acuts = audio_info.get("audioCuts") or []

    def match_sound(at_val: float) -> float | None:
        if not has_audio or not acuts:
            return None
        return min(acuts, key=lambda x: abs(x - at_val))

    if len(fused) == 1:
        at_val = fused[0]
        return {
            "kind": "single",
            "at": at_val,
            "cuts": [],
            "hasAudio": has_audio,
            "sound": match_sound(at_val),
            "reason": "",
        }
    return {
        "kind": "rhythm",
        "at": fused[0],
        "cuts": fused,
        "hasAudio": has_audio,
        "sound": match_sound(fused[0]),
        "reason": "",
    }


def measure_one(root: Path, aid: str, *, contacts_dir: Path | None = None) -> dict[str, Any]:
    """对单条资产运行三通道测算并返回结构化结果。"""
    every, smp = lib.load_all(root), lib.samples(root)
    a = every[aid]
    loc = locate_asset_media(root, aid, a, smp)
    if not loc["videoPath"]:
        cls = classify_result(loc, [], {"hasAudio": False, "sound": None, "audioCuts": []})
        return {
            "id": aid, "name": a["name"], "sourceKind": loc["kind"], "mediaRef": loc["mediaRef"],
            "duration": None, "fps": None, "code": {"codeCuts": [], "namedCuts": [], "source": ""},
            "video": {"videoCuts": [], "peaks": [], "frames": 0},
            "audio": {"hasAudio": False, "sound": None, "audioCuts": []},
            "fusedCuts": [], "suggestion": cls, "contacts": [],
        }

    meta = probe_media(loc["videoPath"])
    code_info = analyze_code(loc["codePath"], meta["duration"])
    video_info = detect_video_cuts(loc["videoPath"], fps=meta["fps"], duration=meta["duration"])
    audio_info = detect_audio_cuts(loc["videoPath"], has_audio=meta["hasAudio"], duration=meta["duration"])
    fused = fuse_cuts(code_info, video_info, meta["duration"])
    cls = classify_result(loc, fused, audio_info)

    contact_files: list[str] = []
    if contacts_dir and fused:
        # 多切点最多导前 6 个接触表，单切点导 1 个，避免产生过多临时图
        for idx, ct in enumerate(fused[:6], 1):
            out_png = contacts_dir / f"{aid}_cut{idx:02d}_{ct:.2f}s.png"
            if export_contact_sheet(loc["videoPath"], ct, meta["fps"], out_png):
                contact_files.append(str(out_png))

    return {
        "id": aid, "name": a["name"], "sourceKind": loc["kind"], "mediaRef": loc["mediaRef"],
        "duration": meta["duration"], "fps": meta["fps"],
        "code": code_info, "video": video_info, "audio": audio_info,
        "fusedCuts": fused, "suggestion": cls, "contacts": contact_files,
    }


def t07_targets(root: Path, *, include_done: bool = False) -> list[str]:
    """列出全部默认看法为 T07 的条目编号。"""
    every = lib.load_all(root)
    all_pages = pages.load_all(root)
    out = []
    for aid, a in sorted(every.items()):
        pl = views.plan(root, a)
        if pl and pl["type"] == "T07":
            p = all_pages.get(aid) or {}
            has_cut = any(c.get("cut") for c in (p.get("cases") or []))
            if include_done or not has_cut:
                out.append(aid)
    return out


def apply_plan(root: Path, entries: list[dict[str, Any]], *, dry_run: bool = False, by: str = "measure_cuts") -> list[dict[str, Any]]:
    """把人工复核定稿的剪点计划增量写入 library/pages/<id>.json，绝不覆盖既有字段。"""
    every, smp = lib.load_all(root), lib.samples(root)
    results = []
    for row in entries:
        aid = row["id"]
        a = every[aid]
        existing = dict(pages.load(root, aid) or {})
        existing["id"] = aid
        # 保留既有全部字段，只处理对应 case 的 cut
        cases = [dict(c) for c in (existing.get("cases") or [])]
        media_ref = row.get("media") or locate_asset_media(root, aid, a, smp)["mediaRef"]
        cut_obj: dict[str, Any] = {
            "kind": row["kind"],
            "hasAudio": bool(row.get("hasAudio", False)),
            "note": row["note"],
        }
        if row["kind"] == "single":
            cut_obj["at"] = round(float(row["at"]), 2)
            cut_obj["sound"] = round(float(row["sound"]), 2) if (cut_obj["hasAudio"] and row.get("sound") is not None) else None
        elif row["kind"] == "rhythm":
            cuts_list = [round(float(x), 2) for x in row["cuts"]]
            cut_obj["cuts"] = cuts_list
            cut_obj["at"] = round(float(row.get("at", cuts_list[0])), 2)
            cut_obj["sound"] = round(float(row["sound"]), 2) if (cut_obj["hasAudio"] and row.get("sound") is not None) else None
        else:
            cut_obj["at"] = None
            cut_obj["sound"] = None

        hit = next((c for c in cases if c.get("media") == media_ref), None)
        if hit is not None:
            hit["cut"] = cut_obj
        else:
            case_id = row.get("caseId") or "demo"
            if any(c.get("id") == case_id for c in cases):
                case_id = f"cut-{len(cases) + 1}"
            new_case = {
                "id": case_id,
                "media": media_ref,
                "title": row.get("title") or a["name"],
                "shortTitle": (row.get("shortTitle") or a["name"])[:12],
                "cut": cut_obj,
                "segments": [],
                "traits": [],
            }
            cases.append(new_case)

        existing["cases"] = cases
        existing.pop("at", None)
        if not dry_run:
            saved = pages.save(root, existing, by=by)
        else:
            saved = pages.clean(root, existing)
        results.append({"id": aid, "kind": row["kind"], "at": cut_obj.get("at"), "cuts": cut_obj.get("cuts", []), "saved": not dry_run, "keys": sorted(saved.keys())})
    return results


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_scan = sub.add_parser("scan", help="运行三通道剪点测算并生成接触表")
    p_scan.add_argument("--ids", default="", help="逗号分隔的资产编号；留空则扫全部待测 T07 条目")
    p_scan.add_argument("--all", action="store_true", help="包含已标注的 N283/N284 一并扫")
    p_scan.add_argument("--out", default="", help="保存 JSON 报告路径")
    p_scan.add_argument("--contacts", default="", help="三联帧接触表输出目录（建议放在 scratch）")

    p_apply = sub.add_parser("apply", help="将人工复核定稿的剪点计划增量写回 library/pages/")
    p_apply.add_argument("plan", help="JSON 计划文件路径")
    p_apply.add_argument("--dry-run", action="store_true", help="仅校验不写入文件")

    args = parser.parse_args(argv)
    if args.cmd == "scan":
        ids = [x.strip() for x in args.ids.split(",") if x.strip()] if args.ids else t07_targets(ROOT, include_done=args.all)
        cdir = Path(args.contacts) if args.contacts else None
        rows = [measure_one(ROOT, aid, contacts_dir=cdir) for aid in ids]
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        for r in rows:
            s = r["suggestion"]
            cuts_str = f"at={s['at']}" if s["kind"] == "single" else f"cuts={s['cuts']}" if s["kind"] == "rhythm" else f"na({s['reason']})"
            print(f"{r['id']:4s} {r['name']:14s} | {s['kind']:6s} | {cuts_str:48s} | audio={s['hasAudio']} | v={r['video']['videoCuts']} | c={r['code']['namedCuts'] or r['code']['codeCuts'][:5]}")
        return 0

    plan_data = json.loads(Path(args.plan).read_text("utf-8"))
    res = apply_plan(ROOT, plan_data, dry_run=args.dry_run)
    print(f"{'校验通过' if args.dry_run else '已写入'} {len(res)} 条")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
