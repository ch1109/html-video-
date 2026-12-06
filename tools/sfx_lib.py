#!/usr/bin/env python3
"""程序化合规商务音效库（S2 T1.4，R1.5）：确定性生成 48 kHz 立体声 WAV 及 .meta.json 侧车。

*.wav 被 .gitignore 忽略不入库；*.meta.json 记录 sha256 与 commercial-ok 授权，入库并由 sync_registry 收录。
用法：sfx_lib.py [--out media/sfx]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import struct
import sys
import wave
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools._contract import Check, Result  # noqa: E402

SAMPLE_RATE = 48000
CHANNELS = 2
PEAK_TARGET = 0.5  # ≈ -6 dBFS，留足混音余量防止削波


def _fade_env(i: int, n: int, fade_in: int, fade_out: int) -> float:
    e = 1.0
    if fade_in > 0 and i < fade_in:
        e *= i / fade_in
    if fade_out > 0 and i >= n - fade_out:
        e *= max(0.0, (n - 1 - i) / fade_out)
    return e


def _normalize(samples: list[float], peak: float = PEAK_TARGET) -> list[float]:
    m = max((abs(x) for x in samples), default=0.0)
    if m <= 1e-9:
        return samples
    k = peak / m
    return [x * k for x in samples]


def _synth_whip() -> tuple[list[float], dict]:
    dur = 0.34
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(1001)
    lp1 = lp2 = 0.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        u = i / (n - 1)
        bell = math.sin(math.pi * u) ** 1.6
        alpha = 0.08 + 0.35 * bell
        raw = rng.uniform(-1.0, 1.0)
        lp1 += alpha * (raw - lp1)
        lp2 += (alpha * 0.7) * (lp1 - lp2)
        air = lp1 - lp2
        body = 0.18 * math.sin(2 * math.pi * (140 + 220 * u) * t) * bell
        out.append((air * 1.4 + body) * _fade_env(i, n, 240, 720))
    return _normalize(out), {"durationSec": dur, "tags": ["sfx", "transition", "whip", "gen-007"],
                             "notes": "克制翻页气流转场音效"}


def _synth_reveal() -> tuple[list[float], dict]:
    dur = 0.16
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(1002)
    lp = 0.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        click = math.exp(-t * 95.0) * math.sin(2 * math.pi * 1120.0 * t)
        overtone = 0.38 * math.exp(-t * 58.0) * math.sin(2 * math.pi * 1680.0 * t)
        lp += 0.25 * (rng.uniform(-1.0, 1.0) - lp)
        snap = 0.22 * math.exp(-t * 140.0) * lp
        out.append((click + overtone + snap) * _fade_env(i, n, 48, 480))
    return _normalize(out), {"durationSec": dur, "tags": ["sfx", "label", "reveal", "gen-002"],
                             "notes": "黑标签展开清脆提示音"}


def _synth_hit() -> tuple[list[float], dict]:
    dur = 0.32
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(1003)
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 60.0 + 68.0 * math.exp(-t * 24.0)
        phase += 2 * math.pi * freq / SAMPLE_RATE
        sub = math.sin(phase) * math.exp(-t * 11.0)
        transient = 0.25 * math.exp(-t * 110.0) * (rng.uniform(-1.0, 1.0) + math.sin(2 * math.pi * 420.0 * t))
        out.append((sub + transient) * _fade_env(i, n, 64, 960))
    return _normalize(out), {"durationSec": dur, "tags": ["sfx", "impact", "number", "hit"],
                             "notes": "关键数字与红线低频落点音"}


def _synth_draw() -> tuple[list[float], dict]:
    dur = 0.45
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(1004)
    lp = hp_prev = hp_in = 0.0
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        u = i / (n - 1)
        env = math.sin(math.pi * u) ** 0.9
        raw = rng.uniform(-1.0, 1.0)
        hp = 0.85 * (hp_prev + raw - hp_in)
        hp_prev, hp_in = hp, raw
        lp += 0.22 * (hp - lp)
        freq = 540.0 + 260.0 * u
        phase += 2 * math.pi * freq / SAMPLE_RATE
        tonal = 0.16 * math.sin(phase)
        out.append((lp * 0.7 + tonal) * env * _fade_env(i, n, 360, 720))
    return _normalize(out), {"durationSec": dur, "tags": ["sfx", "draw", "path", "gen-006"],
                             "notes": "路径线生长轻扫音效"}


SPECS = {
    "SFX-whip": _synth_whip,
    "SFX-reveal": _synth_reveal,
    "SFX-hit": _synth_hit,
    "SFX-draw": _synth_draw,
}


def _write_stereo_wav(path: Path, mono: list[float]) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = bytearray()
    for x in mono:
        val = max(-32767, min(32767, int(round(x * 32767.0))))
        pcm += struct.pack("<hh", val, val)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(bytes(pcm))
    return hashlib.sha256(path.read_bytes()).hexdigest()


def generate_all(out_dir: str | Path, root: str | Path | None = None) -> Result:
    out_dir = Path(out_dir)
    base = Path(root) if root is not None else Path(__file__).resolve().parent.parent
    res = Result(tool="sfx_lib")
    for sfx_id, fn in SPECS.items():
        samples, info = fn()
        wav_path = out_dir / f"{sfx_id}.wav"
        sha = _write_stereo_wav(wav_path, samples)
        try:
            rel_path = wav_path.resolve().relative_to(base.resolve()).as_posix()
        except ValueError:
            rel_path = wav_path.as_posix()
        meta = {
            "id": sfx_id,
            "type": "sfx",
            "path": rel_path,
            "license": "commercial-ok",
            "source": "procedural:tools/sfx_lib.py",
            "sha256": sha,
            "tags": info["tags"],
            "meta": {
                "durationSec": info["durationSec"],
                "sampleRate": SAMPLE_RATE,
                "channels": CHANNELS,
            },
            "notes": info["notes"],
        }
        meta_path = out_dir / f"{sfx_id}.meta.json"
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.artifacts += [str(wav_path), str(meta_path)]
    res.add_check(Check("generated", "pass", len(SPECS), "48 kHz 立体声合规音效"))
    res.metrics["count"] = len(SPECS)
    res.nextAction = "运行 tools/sync_registry.py 更新 media/catalog.json"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="media/sfx")
    ap.add_argument("--root")
    a = ap.parse_args(argv)
    return generate_all(a.out, a.root).emit()


if __name__ == "__main__":
    sys.exit(main())
