#!/usr/bin/env python3
"""成片媒体终检（三件套 L3）：规格、时长、音轨、完整解码、响度/真峰值、削波、静音、首帧、画面静止。

期望值来自 project.json 的 delivery 与 plan/storyboard.json 的总帧数。
S0 暂定响度目标 −16±2 LUFS、TP ≤ −1 dBTP（无批准音频规范，超出记 needs-review）；TP ≥ 0 dBFS 判削波 fail。
用法：check_output.py --video exports/v001.mp4 --project projects/PROJECT-xxx
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import output_events
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools._media import audio_stream, decode_errors, fps_of, frame_count, probe, video_stream  # noqa: E402

TARGET_I, TOL_I, MAX_TP = -16.0, 2.0, -1.0
SILENCE = "silencedetect=n=-45dB:d=1.0"
EDGE_TOL = 0.5
HEAD_SILENCE_MAX, TAIL_SILENCE_MAX = 1.0, 1.5   # 首/尾静音上限（秒）；S0 Reviewer 发现尾部 2.5 s 空白未被拦
BRIGHT_LUMA, BLANK_FRACTION = 64, 0.005          # 首帧亮像素占比 < 0.5% 视为空白（封面/首帧预览会黑屏）
# 画面静止：缩到 270×480 后相邻帧灰度差 > 16 才算变化（颗粒/噪点被滤掉；freezedetect 会被背景颗粒骗过，LC-S0-17）
STATIC_DIFF_LUMA, STATIC_EPS, STATIC_MAX_SEC = 16, 0.0005, 2.5   # 上限与 motion keepsMoving 一致
# 空帧（S1 Reviewer 发现转场中只剩底色的帧）：去掉字幕带后，与底色亮度差 > 24 的像素占比 < 2.5% 且连续 ≥ 3 帧。
# 阈值用 S1 三段标定：A 段 17.53 s 真空帧为 0%，B 段只剩底座的帧 1.9–2.6%，正常画面最低约 2.7%
CONTENT_DIFF_LUMA, BLANK_CONTENT, BLANK_MIN_FRAMES = 24, 0.025, 3


def bright_fraction(gray: bytes, threshold: int = BRIGHT_LUMA) -> float:
    return sum(b > threshold for b in gray) / len(gray) if gray else 0.0


def edge_silences(video: str | Path, duration: float) -> tuple[float, float]:
    """首尾静音单独以 50 ms 精度测量（S0 复核：d=1.0 的检测把 0.5 s 前导静音报成 0）。"""
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-i", str(video), "-af",
                        "silencedetect=n=-45dB:d=0.05", "-f", "null", "-"], capture_output=True, text=True)
    sil = parse_silence(p.stderr, duration)
    head = next((b - a for a, b in sil if a <= 0.02), 0.0)
    tail = next((b - a for a, b in sil if b >= duration - 0.02), 0.0)
    return head, tail


def first_frame_gray(video: str | Path) -> bytes:
    p = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-frames:v", "1",
                        "-vf", "scale=108:192,format=gray", "-f", "rawvideo", "-"], capture_output=True)
    return p.stdout


def _band_mask(band: tuple[float, float] | None, luma: int = 0) -> str:
    """把字幕带（占画高的比例 top,bottom）涂成固定灰度，使字幕换句不计入画面变化或内容。"""
    if not band:
        return ""
    top, bot = band
    c = f"0x{luma:02x}{luma:02x}{luma:02x}"
    return f"drawbox=x=0:y=ih*{top:.4f}:w=iw:h=ih*{bot - top:.4f}+1:color={c}:t=fill,"


def _yavg_series(video: str | Path, vf_tail: str, pre: str = "", scale: str = "270:480") -> list[float]:
    """逐帧（或逐帧差）的白像素占比。metadata=print 不支持写 pipe，经临时文件读回。"""
    with tempfile.TemporaryDirectory() as d:
        stats = Path(d) / "s.txt"
        vf = f"scale={scale},format=gray,{pre}{vf_tail},signalstats,metadata=print:file={stats}"
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-vf", vf, "-f", "null", "-"],
                       capture_output=True, text=True)
        text = stats.read_text(encoding="utf-8") if stats.exists() else ""
    return [float(m) / 255 for m in re.findall(r"lavfi\.signalstats\.YAVG=([\d.]+)", text)]


def frame_diffs(video: str | Path, band: tuple[float, float] | None = None, scale: str = "270:480") -> list[float]:
    """相邻帧变化像素占比（长度 = 帧数 − 1）；给出字幕带时先遮掉。"""
    return _yavg_series(video, f"tblend=all_mode=difference,lutyuv=y='if(gt(val\\,{STATIC_DIFF_LUMA})\\,255\\,0)'",
                        _band_mask(band), scale=scale)


def content_fractions(video: str | Path, bg_luma: int, band: tuple[float, float] | None = None,
                      scale: str = "270:480") -> list[float]:
    """每帧与底色亮度差 > CONTENT_DIFF_LUMA 的像素占比（字幕带按底色遮掉）。"""
    return _yavg_series(video, f"lutyuv=y='if(gt(abs(val-{bg_luma})\\,{CONTENT_DIFF_LUMA})\\,255\\,0)'",
                        _band_mask(band, bg_luma), scale=scale)


def blank_runs(vals: list[float], fps: float, thr: float = BLANK_CONTENT, min_frames: int = BLANK_MIN_FRAMES) -> list[dict]:
    runs, start = [], None
    for i, v in enumerate(vals + [1.0]):
        if v < thr and i < len(vals):
            start = i if start is None else start
        elif start is not None:
            if i - start >= min_frames:
                seg = vals[start:i]
                # minFrame：段内内容最少的一帧（段首常是上一镜头正在退场，看段首会误以为不空）
                runs.append({"startFrame": start, "endFrame": i - 1, "sec": round((i - start) / fps, 3),
                             "minFrame": start + seg.index(min(seg))})
            start = None
    return runs


def longest_static(diffs: list[float], fps: float, eps: float = STATIC_EPS) -> dict:
    best, start = (0, 0), 0
    for i, d in enumerate(diffs, start=1):  # diffs[i-1] = 帧 i 相对帧 i-1
        if d > eps:
            start = i
        elif i - start > best[1] - best[0]:
            best = (start, i)
    return {"startFrame": best[0], "endFrame": best[1], "sec": round((best[1] - best[0] + 1) / fps, 3)}


def parse_ebur128(stderr: str) -> dict:
    summary = stderr.split("Summary:")[-1]
    get = lambda pat: float(re.search(pat, summary).group(1))  # noqa: E731
    return {"I": get(r"I:\s*(-?[\d.]+|-inf) LUFS"), "LRA": get(r"LRA:\s*(-?[\d.]+) LU"),
            "TP": get(r"Peak:\s*(-?[\d.]+|-inf) dBFS")}


def parse_silence(stderr: str, duration: float) -> list[list[float]]:
    out, start = [], None
    for m in re.finditer(r"silence_(start|end): (-?[\d.]+)", stderr):
        if m.group(1) == "start":
            start = float(m.group(2))
        elif start is not None:
            out.append([start, float(m.group(2))])
            start = None
    if start is not None:
        out.append([start, duration])
    return out


def loudness_state(m: dict) -> str:
    if m["TP"] >= 0:
        return "fail"
    if abs(m["I"] - TARGET_I) <= TOL_I and m["TP"] <= MAX_TP:
        return "pass"
    return "needs-review"


def expect_from_project(project: str | Path) -> dict:
    project = Path(project)
    proj = json.loads((project / "project.json").read_text(encoding="utf-8"))
    d = proj["delivery"]
    sb_path = project / "plan" / "storyboard.json"
    if sb_path.exists():
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        frames = max(sh["endFrameExclusive"] for sc in sb["scenes"] for sh in sc["shots"])
    elif "frames" in d:
        frames = int(d["frames"])
    elif "durationSec" in d:
        frames = round(float(d["durationSec"]) * float(d["fps"]))
    else:
        raise FileNotFoundError(f"缺少 {sb_path} 且 delivery 未提供 frames/durationSec")
    out = {"width": d["width"], "height": d["height"], "fps": d["fps"], "frames": frames, "audio": d.get("audio", "required")}
    ce = proj.get("checksExpect") or {}
    try:
        tk = json.loads(tokens_path(project).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        tk = {}
    band = (tk.get("safeArea") or {}).get("captionBand")
    if band:
        out["captionBand"] = [band["top"] / d["height"], band["bottom"] / d["height"]]
    elif ce.get("captionBand"):
        out["captionBand"] = ce["captionBand"]
    bg = ((tk.get("color") or {}).get("palette") or {}).get((tk.get("background") or {}).get("color", ""))
    if d.get("alpha") is True:  # S12：透明项目的审片版底色是 previewBackground，不是 tokens 背景
        bg = d.get("previewBackground") or "#808080"
        out["alpha"] = True
    if bg:
        r, g, b = (int(bg[i:i + 2], 16) for i in (1, 3, 5))
        out["bgLuma"] = round(0.299 * r + 0.587 * g + 0.114 * b)
    elif "bgLuma" in ce:
        out["bgLuma"] = ce["bgLuma"]
    return out


def edit_expectation(delivery, timeline):
    bg = timeline["background"]
    if bg == "transparent":
        bg = delivery.get("previewBackground") or "#808080"
    r, g, b = (int(bg[i:i+2], 16) for i in (1, 3, 5))
    return {**delivery, **output_events.boundaries(timeline), "frames": timeline["duration"], "audio": delivery.get("audio", "required"),
            "bgLuma": round(0.299*r + 0.587*g + 0.114*b)}


def inspect(video: str | Path, expect: dict) -> Result:
    res = Result(tool="check_output")
    video = Path(video)
    try:
        info = probe(video)
    except RuntimeError as e:
        res.add_issue("PROBE_FAILED", str(e), location=str(video))
        return res
    v, a = video_stream(info), audio_stream(info)
    if v is None:
        res.add_issue("NO_VIDEO_STREAM", "成片没有视频流", location=str(video))
        return res
    got = {"width": v["width"], "height": v["height"], "fps": round(fps_of(v), 3), "codec": v.get("codec_name"),
           "pixFmt": v.get("pix_fmt")}
    spec_ok = (got["width"], got["height"]) == (expect["width"], expect["height"]) and \
        abs(got["fps"] - expect["fps"]) < 1e-3
    res.add_check(Check("spec", "pass" if spec_ok else "fail", got,
                        f"期望 {expect['width']}x{expect['height']}@{expect['fps']}"))
    frames = frame_count(info)
    dur_ok = abs(frames - expect["frames"]) <= 1
    res.add_check(Check("duration", "pass" if dur_ok else "fail", {"frames": frames},
                        f"期望 {expect['frames']} 帧（容差 1 帧）"))

    want = expect.get("audio", "required")
    if want == "none":
        res.add_check(Check("audio-present", "not-applicable", a is not None, "无声项目"))
    else:
        state = "pass" if a is not None else ("fail" if want == "required" else "not-applicable")
        res.add_check(Check("audio-present", state, a is not None))

    err = decode_errors(video)
    res.add_check(Check("decode", "fail" if err else "pass", None, err[-500:] or "完整解码 0 错误"))

    if a is None or want == "none":
        for name in ("loudness", "clipping", "silence", "edge-silence", "audio-events"):
            res.add_check(Check(name, "not-applicable"))
    else:
        duration = float(info["format"].get("duration", 0))
        p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-i", str(video), "-filter_complex",
                            f"[0:a]ebur128=peak=true,{SILENCE}", "-f", "null", "-"],
                           capture_output=True, text=True)
        try:
            m = parse_ebur128(p.stderr)
        except (AttributeError, ValueError):
            res.add_check(Check("loudness", "not-tested", None, "ebur128 输出解析失败"))
            m = None
        if m:
            res.add_check(Check("loudness", loudness_state(m), m,
                                f"S0 暂定目标 {TARGET_I}±{TOL_I} LUFS，TP ≤ {MAX_TP} dBTP"))
            res.add_check(Check("clipping", "fail" if m["TP"] >= 0 else "pass", m["TP"], "真峰值 ≥ 0 dBFS 判削波"))
        try:
            if p.returncode or not m:
                raise ValueError('真峰值测量不完整')
            offset = float(a.get('start_time',0)) - float(info['format'].get('start_time',0))
            events = output_events.sound(video, expect, p.stderr, offset)
            if m['TP']>=0 and not any(e['kind']=='peak' for e in events):
                raise ValueError('真峰值超限但缺少对应时间窗')
            res.add_check(Check('audio-events', 'fail' if m['TP']>=0 else
                                'needs-review' if any(e['tier']=='judge' for e in events) else 'pass',
                                events, '真峰值、前后音量突变与短促爆音。正常说话起落和节拍只作参考，不要求处理'))
        except (OSError, ValueError) as exc:
            res.add_check(Check('audio-events','not-tested',None,str(exc)))
        sil = parse_silence(p.stderr, duration)
        inner = [s for s in sil if s[0] > EDGE_TOL and s[1] < duration - EDGE_TOL]
        res.add_check(Check("silence", "needs-review" if inner else "pass", sil,
                            "中段非预期静音需人工确认" if inner else "无中段长静音"))
        head, tail = edge_silences(video, duration)
        edge_bad = head > HEAD_SILENCE_MAX or tail > TAIL_SILENCE_MAX
        res.add_check(Check("edge-silence", "needs-review" if edge_bad else "pass",
                            {"headSec": round(head, 3), "tailSec": round(tail, 3)},
                            f"首 ≤ {HEAD_SILENCE_MAX}s、尾 ≤ {TAIL_SILENCE_MAX}s；有意的落版/静帧须在 storyboard 说明"))
    frac = bright_fraction(first_frame_gray(video))
    res.add_check(Check("first-frame", "needs-review" if frac < BLANK_FRACTION else "pass", round(frac, 4),
                        "首帧亮像素占比；过低时平台封面/首帧预览接近黑屏"))
    band = tuple(expect["captionBand"]) if expect.get("captionBand") else None
    fps = fps_of(v) or expect.get("fps") or 30
    scale = "480:270" if got["width"] > got["height"] else "270:480"
    diffs = frame_diffs(video, band, scale=scale)
    try:
        events = output_events.picture(video, expect, diffs, STATIC_EPS, STATIC_MAX_SEC)
        broken = any(e['kind'] in ('missing','duplicate') for e in events)
        res.add_check(Check('frame-events','fail' if broken else 'needs-review' if events else 'pass',
                            events, '逐帧检查黑屏、持续静止及时间戳缺口或重复'))
    except (OSError, ValueError) as exc:
        res.add_check(Check('frame-events','not-tested',None,str(exc)))
    if diffs:
        run = longest_static(diffs, fps)
        res.add_check(Check("static-run", "needs-review" if run["sec"] > STATIC_MAX_SEC else "pass", run,
                            f"最长画面静止段（排除颗粒{'与字幕带' if band else ''}）；> {STATIC_MAX_SEC}s 需确认是否有意落版"))
    else:
        res.add_check(Check("static-run", "not-tested", None, "帧差统计无输出"))
    if expect.get("bgLuma") is None:
        res.add_check(Check("blank-run", "not-tested", None, "tokens 未声明 background 底色，无法判定空帧"))
    else:
        runs = blank_runs(content_fractions(video, expect["bgLuma"], band, scale=scale), fps)
        res.add_check(Check("blank-run", "needs-review" if runs else "pass", runs,
                            f"去掉字幕带后内容像素 < {BLANK_CONTENT:.1%} 且连续 ≥ {BLANK_MIN_FRAMES} 帧（转场空帧，GEN-007 反例）"))
    res.metrics["sha256"] = file_sha256(Path(video))
    res.metrics["frames"] = frames
    res.nextAction = "全部 pass 后进入人工/Reviewer 审阅" if res.final_status() == "pass" else "按失败项修复后重检"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--video", required=True)
    ap.add_argument("--project", required=True)
    a = ap.parse_args(argv)
    out = Path(a.project) / "checks" / "output.json"
    from tools._atomic import write_json
    project = Path(a.project)
    cfg = json.loads((project / "project.json").read_text())
    latest = (cfg.get("exports") or [{}])[-1]
    if latest.get("versionedOutputCheck"):
        # A standalone recheck cannot complete an interrupted edit export.
        from tools.project_state import output_check_stale
        from tools import export_manifest
        try:
            previous = json.loads(out.read_text())
        except (OSError, ValueError):
            previous = {}
        if (Path(a.video).resolve() != (project / latest["path"]).resolve()
                or not isinstance(previous, dict) or output_check_stale(cfg, previous)):
            res = Result(tool="check_output")
            res.add_issue("STALE_OUTPUT_CHECK", "缺少本版完整终检或视频版本不符，请从剪辑台重新导出")
            return res.emit(a.project)
        timeline = export_manifest.load(project, latest)["timeline"]
        res = inspect(a.video, edit_expectation(cfg["delivery"], timeline))
        if latest.get("alphaMaster"):
            # Checking the MP4 alone must not replace a report covering the transparent master.
            return res.emit(a.project)
        res.metrics["exportVersion"] = latest["version"]
    else:
        res = inspect(a.video, expect_from_project(a.project))
    res.artifacts.append(str(out))
    code = res.emit(a.project)
    write_json(out, res.to_dict())
    return code


if __name__ == "__main__":
    sys.exit(main())
