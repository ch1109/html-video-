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
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._media import audio_stream, fps_of, frame_count, probe, video_stream  # noqa: E402

TARGET_I, TOL_I, MAX_TP = -16.0, 2.0, -1.0
SILENCE = "silencedetect=n=-45dB:d=1.0"
EDGE_TOL = 0.5
HEAD_SILENCE_MAX, TAIL_SILENCE_MAX = 1.0, 1.5   # 首/尾静音上限（秒）；S0 Reviewer 发现尾部 2.5 s 空白未被拦
BRIGHT_LUMA, BLANK_FRACTION = 64, 0.005          # 首帧亮像素占比 < 0.5% 视为空白（封面/首帧预览会黑屏）
# 画面静止：缩到 270×480 后相邻帧灰度差 > 16 才算变化（颗粒/噪点被滤掉；freezedetect 会被背景颗粒骗过，LC-S0-17）
STATIC_DIFF_LUMA, STATIC_EPS, STATIC_MAX_SEC = 16, 0.0005, 2.5   # 上限与 motion keepsMoving 一致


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


def frame_diffs(video: str | Path) -> list[float]:
    """相邻帧变化像素占比（长度 = 帧数 − 1）。metadata=print 不支持写 pipe，经临时文件读回。"""
    with tempfile.TemporaryDirectory() as d:
        stats = Path(d) / "diff.txt"
        vf = (f"scale=270:480,format=gray,tblend=all_mode=difference,"
              f"lutyuv=y='if(gt(val\\,{STATIC_DIFF_LUMA})\\,255\\,0)',signalstats,metadata=print:file={stats}")
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-vf", vf, "-f", "null", "-"],
                       capture_output=True, text=True)
        text = stats.read_text(encoding="utf-8") if stats.exists() else ""
    return [float(m) / 255 for m in re.findall(r"lavfi\.signalstats\.YAVG=([\d.]+)", text)]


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
    d = json.loads((project / "project.json").read_text(encoding="utf-8"))["delivery"]
    sb = json.loads((project / "plan" / "storyboard.json").read_text(encoding="utf-8"))
    frames = max(sh["endFrameExclusive"] for sc in sb["scenes"] for sh in sc["shots"])
    return {"width": d["width"], "height": d["height"], "fps": d["fps"], "frames": frames,
            "audio": d.get("audio", "required")}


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

    dec = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-f", "null", "-"],
                         capture_output=True, text=True)
    res.add_check(Check("decode", "pass" if dec.returncode == 0 and not dec.stderr.strip() else "fail",
                        None, dec.stderr.strip()[-500:] or "完整解码 0 错误"))

    if a is None or want == "none":
        for name in ("loudness", "clipping", "silence"):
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
    diffs = frame_diffs(video)
    if diffs:
        run = longest_static(diffs, fps_of(v) or expect.get("fps") or 30)
        res.add_check(Check("static-run", "needs-review" if run["sec"] > STATIC_MAX_SEC else "pass", run,
                            f"最长画面静止段（排除颗粒）；> {STATIC_MAX_SEC}s 需确认是否有意落版"))
    else:
        res.add_check(Check("static-run", "not-tested", None, "帧差统计无输出"))
    res.metrics["sha256"] = file_sha256(Path(video))
    res.metrics["frames"] = frames
    res.nextAction = "全部 pass 后进入人工/Reviewer 审阅" if res.final_status() == "pass" else "按失败项修复后重检"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--video", required=True)
    ap.add_argument("--project", required=True)
    a = ap.parse_args(argv)
    res = inspect(a.video, expect_from_project(a.project))
    out = Path(a.project) / "checks" / "output.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    res.artifacts.append(str(out))
    code = res.emit(a.project)
    out.write_text(json.dumps(res.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    sys.exit(main())
