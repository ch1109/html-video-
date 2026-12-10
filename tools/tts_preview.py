#!/usr/bin/env python3
"""TTS 占位口播：macOS say → 48 kHz 立体声 → 两遍 loudnorm（I=-16、TP=-1.5）。产物标 tts-preview，只作占位。

用法：tts_preview.py --text inputs/script.txt --out inputs/voice-tts.wav --voice Tingting --rate 285 [--project P]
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
from tools._media import audio_stream, probe  # noqa: E402

LUFS, TP_MAX, LRA = -16, -1.5, 11


def parse_loudnorm(stderr: str) -> dict:
    blocks = re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", stderr)
    if not blocks:
        raise ValueError("ffmpeg 输出中没有 loudnorm 测量结果")
    return json.loads(blocks[-1])


def second_pass_filter(m: dict, lufs: float = LUFS, tp_max: float = TP_MAX) -> str:
    return (f"loudnorm=I={lufs}:TP={tp_max}:LRA={LRA}:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}"
            ":linear=true:print_format=json")


def _ffmpeg(args: list[str]) -> str:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip()[-800:])
    return p.stderr


def make_voice(text: str | Path, out: str | Path, voice: str, rate: int) -> Result:
    res = Result(tool="tts_preview")
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.with_suffix(".json").unlink(missing_ok=True)  # S13-P2：旧的 AI 配音说明（tts_local）不能挂在占位音上
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.aiff"
        subprocess.run(["say", "-v", voice, "-r", str(rate), "-f", str(text), "-o", str(raw)], check=True)
        pre = ["-i", str(raw), "-ar", "48000", "-ac", "2"]
        first = parse_loudnorm(_ffmpeg([*pre, "-af", f"loudnorm=I={LUFS}:TP={TP_MAX}:LRA={LRA}:print_format=json",
                                        "-f", "null", "-"]))
        after = parse_loudnorm(_ffmpeg([*pre, "-af", second_pass_filter(first), "-c:a", "pcm_s16le", str(out)]))
    a = audio_stream(probe(out)) or {}
    res.metrics.update({"voice": voice, "rate": rate, "durationSec": float(a.get("duration", 0)),
                        "sampleRate": int(a.get("sample_rate", 0)), "channels": int(a.get("channels", 0)),
                        "lufsBefore": float(first["input_i"]), "lufsAfter": float(after["output_i"]),
                        "truePeakAfter": float(after["output_tp"]), "kind": "tts-preview"})
    ok = abs(res.metrics["lufsAfter"] - LUFS) <= 1 and res.metrics["truePeakAfter"] <= TP_MAX + 0.5
    res.add_check(Check("loudness", "pass" if ok else "fail", res.metrics["lufsAfter"], f"目标 {LUFS} LUFS / TP ≤ {TP_MAX}"))
    res.artifacts.append(str(out))
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--text", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--voice", default="Tingting")
    ap.add_argument("--rate", type=int, default=200)
    ap.add_argument("--project")
    a = ap.parse_args(argv)
    return make_voice(a.text, a.out, a.voice, a.rate).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
