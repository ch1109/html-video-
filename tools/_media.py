"""ffprobe 公共读取。"""
from __future__ import annotations

import json
import subprocess
from fractions import Fraction
from pathlib import Path


def probe(path: str | Path) -> dict:
    p = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                       capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip() or "ffprobe 失败")
    return json.loads(p.stdout)


def video_stream(info: dict) -> dict | None:
    return next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), None)


def audio_stream(info: dict) -> dict | None:
    return next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), None)


def fps_of(stream: dict) -> float:
    return float(Fraction(stream.get("r_frame_rate", "0/1")))


def frame_count(info: dict) -> int:
    v = video_stream(info) or {}
    if str(v.get("nb_frames", "")).isdigit():
        return int(v["nb_frames"])
    dur = float(v.get("duration") or info.get("format", {}).get("duration") or 0)
    return round(dur * fps_of(v))


def decode_errors(path: str | Path) -> str:
    """完整解码一遍，返回 ffmpeg 报告的错误文本（空串表示 0 错误）。"""
    p = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-f", "null", "-"],
                       capture_output=True, text=True)
    return p.stderr.strip() if p.returncode == 0 else (p.stderr.strip() or f"ffmpeg 退出码 {p.returncode}")
