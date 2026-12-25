"""剪点与声音桥的对照样例：同一段画面只改切点，或同一个切点只改声音先后。

    .venv/bin/python library/source/cuts/build.py 输出目录 [--only ball|bridge] [--sheet]

画面由同目录的 HTML 逐帧导出，声音全部由程序合成。声音我只能量参数，好不好听要人来听。
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT))
SR = 48000

BALL = {
    "early": {"name": "飞到一半就切", "why": "球正快时换近景，眼睛跟着球走，感觉不到剪开", "cuts": [{"at": 0, "cam": "wide", "story": 0}, {"at": 1.6, "cam": "near", "story": 1.6}],
              "lanes": [{"name": "画面", "parts": [{"name": "远景", "from": 0, "to": 1.6}, {"name": "近景", "from": 1.6, "to": 4.5}]}]},
    "late": {"name": "打完再切", "why": "切过去球又飞来一遍，击球声响两次，动作断了", "cuts": [{"at": 0, "cam": "wide", "story": 0}, {"at": 2.25, "cam": "near", "story": 1.55}],
             "lanes": [{"name": "画面", "parts": [{"name": "远景", "from": 0, "to": 2.25}, {"name": "近景", "from": 2.25, "to": 4.5}]}]},
}
BRIDGE = {
    "cut": {"name": "声音和画面一起换", "why": "干脆，但换场有点突然", "fire": (0, 3.0, 0.02), "birds": (3.0, 6, 0.02)},
    "j": {"name": "下一场的声音先到", "why": "屋里还黑着就听见鸟叫，画面一亮，人已经等着了", "fire": (0, 3.0, 0.8), "birds": (1.7, 6, 0.6)},
    "l": {"name": "上一场的声音留一会儿", "why": "天亮了还听得见炉火，像是舍不得那间屋子", "fire": (0, 4.6, 1.0), "birds": (3.7, 6, 0.8)},
}


def _hits(cuts: list[dict], total: float) -> list[tuple[float, str]]:
    """成片里每一次击球和落台的时刻，按剪辑表从故事时间换算。"""
    story = [(0.9 + n, "hit") for n in range(6)] + [(1.5 + n, "bounce") for n in range(6)]
    out = []
    for i, c in enumerate(cuts):
        end = cuts[i + 1]["at"] if i + 1 < len(cuts) else total
        out += [(round(c["at"] + s - c["story"], 3), k) for s, k in story if c["story"] <= s < c["story"] + end - c["at"]]
    return sorted(out)


def _room(x: np.ndarray, rng, seconds: float, wet: float) -> np.ndarray:
    n = int(SR * seconds)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = signal.sosfilt(signal.butter(2, 5200, fs=SR, output="sos"), ir)
    return x + wet * signal.fftconvolve(x, ir / np.sqrt((ir ** 2).sum()))[: len(x)]


def _tock(kind: str, rng) -> np.ndarray:
    t = np.arange(int(SR * 0.12)) / SR
    tones = ((1080, 0.011, 1), (2230, 0.006, .5), (3900, 0.003, .25)) if kind == "hit" else ((820, 0.013, .7), (1730, 0.007, .3))
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, d, a in tones)
    return x + (0.35 if kind == "hit" else 0.15) * rng.standard_normal(len(t)) * np.exp(-t / 0.0016)


def ball_sound(cuts: list[dict], total: float) -> np.ndarray:
    rng = np.random.default_rng(7)
    x = np.zeros(int(SR * (total + 0.2)))
    for t, k in _hits(cuts, total):
        s, i = _tock(k, rng), int(t * SR)
        x[i:i + len(s)] += s[: len(x) - i]
    return _room(x, rng, 0.45, 0.22)[: int(SR * total)]


def fire(total: float) -> np.ndarray:
    rng = np.random.default_rng(3)
    n = int(SR * total)
    low = signal.sosfilt(signal.butter(2, [60, 420], "band", fs=SR, output="sos"), rng.standard_normal(n))
    slow = np.interp(np.arange(n) / SR, np.arange(0, total + 1, 0.35), 0.7 + 0.3 * rng.random(len(np.arange(0, total + 1, 0.35))))
    x = 0.5 * low * slow
    for t in np.sort(rng.random(int(total * 15))) * total:  # 噼啪：大多很轻，偶尔一声响的
        size, d = rng.pareto(1.8) * 0.09 + 0.03, rng.uniform(0.002, 0.009)
        m = int(SR * d * 7)
        s = signal.sosfilt(signal.butter(2, [rng.uniform(700, 1500), rng.uniform(3000, 7000)], "band", fs=SR, output="sos"), rng.standard_normal(m)) * np.exp(-np.arange(m) / SR / d)
        i = int(t * SR)
        x[i:i + m] += min(size, 0.9) * s[: n - i]
    return _room(x, rng, 0.3, 0.15)


def birds(total: float) -> np.ndarray:
    rng = np.random.default_rng(11)
    n = int(SR * total)
    x = np.zeros(n)

    def note(at: float, f0: float, f1: float, f2: float, d: float, amp: float) -> None:
        m, i = int(SR * d), int(at * SR)
        if i + m >= n:
            return
        u = np.linspace(0, 1, m)
        f = np.where(u < 0.5, f0 + (f1 - f0) * u * 2, f1 + (f2 - f1) * (u - 0.5) * 2)
        ph = 2 * np.pi * np.cumsum(f) / SR
        x[i:i + m] += amp * (np.sin(ph) + 0.12 * np.sin(2 * ph)) * np.sin(np.pi * u) ** 0.7

    t = 0.05
    while t < total:  # 近处一只：三四声一句，每句略有不同
        base = rng.uniform(3300, 3700)
        for k in range(rng.integers(3, 5)):
            note(t, base * (1 + 0.05 * k), base * 1.28, base * 1.05, rng.uniform(0.06, 0.1), 0.5)
            t += rng.uniform(0.11, 0.15)
        t += rng.uniform(0.35, 0.6)
    t = 0.5
    while t < total:  # 远处一只：下滑的颤音
        for k in range(7):
            note(t, 5200 - 130 * k, 5600 - 130 * k, 4900 - 130 * k, 0.045, 0.13)
            t += 0.062
        t += rng.uniform(0.9, 1.3)
    air = signal.sosfilt(signal.butter(1, [900, 5000], "band", fs=SR, output="sos"), rng.standard_normal(n))
    return _room(x, rng, 1.1, 0.3) + 0.012 * air


def lane(x: np.ndarray, start: float, end: float, fade: float, total: float, offset: bool) -> np.ndarray:
    n = int(SR * total)
    t = np.arange(n) / SR
    y = np.zeros(n)
    a, b = int(start * SR), int(min(end, total) * SR)
    y[a:b] = x[: b - a] if offset else x[a:b]
    gain = np.ones(n)
    if start > 0:
        gain *= np.clip((t - start) / max(fade, 0.005), 0, 1)
    if end < total:
        gain *= np.clip((end - t) / max(fade, 0.005), 0, 1)
    return y * gain


def save(path: Path, x: np.ndarray, peak: float = 0.5) -> None:
    x = np.clip(x / max(np.abs(x).max(), 1e-6) * peak, -1, 1)
    x[-240:] *= np.linspace(1, 0, 240)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def main() -> None:
    from tools import look_media as media, look_samples as smp
    ap = argparse.ArgumentParser()
    ap.add_argument("out", type=Path)
    ap.add_argument("--only", choices=("ball", "bridge"))
    ap.add_argument("--sheet", action="store_true", help="只出联系表，不导出视频")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    meta: dict[str, dict] = {}
    pic = lambda aid: next(media.folder(ROOT, aid) / x["file"] for x in media.items(ROOT, aid) if x.get("subject") == "小车站")
    for group, rows in (("ball", BALL), ("bridge", BRIDGE)):
        if a.only not in (None, group):
            continue
        total = 4.5 if group == "ball" else 6.0
        for key, r in rows.items():
            name = f"{group}-{key}"
            with tempfile.TemporaryDirectory(prefix="cuts-") as tmp:
                work, page = Path(tmp), (HERE / f"{group}.html").read_text("utf-8")
                if group == "ball":
                    page = re.sub(r"window\.CUTS \|\| \[.*?\];", lambda _: json.dumps(r["cuts"]) + ";", page, count=1)
                    hits = _hits(r["cuts"], total)
                    lanes = [*r["lanes"], {"name": "击球声", "parts": [], "marks": [t for t, k in hits if k == "hit"]}]
                    info = {"name": r["name"], "why": r["why"], "at": [r["cuts"][1]["at"]], "lanes": lanes, "markName": "击球声"}
                    x = ball_sound(r["cuts"], total)
                else:
                    shutil.copy(pic("S156"), work / "night.webp"); shutil.copy(pic("S135"), work / "day.webp")
                    part = lambda label, p: {"name": label, "from": p[0], "to": p[1], **({"in": p[2]} if p[0] and p[2] > 0.1 else {}), **({"out": p[2]} if p[1] < total and p[2] > 0.1 else {})}
                    info = {"name": r["name"], "why": r["why"], "at": [3.0], "same": True, "lanes": [
                        {"name": "画面", "parts": [{"name": "夜里候车室", "from": 0, "to": 3.0}, {"name": "天亮了", "from": 3.0, "to": total}]},
                        {"name": "炉火声", "parts": [part("炉火", r["fire"])]}, {"name": "鸟叫声", "parts": [part("鸟叫", r["birds"])]}]}
                    x = lane(fire(total), *r["fire"], total, False) * 0.9 + lane(birds(total), *r["birds"], total, True) * 0.42
                (work / "index.html").write_text(page, "utf-8")
                (a.out / f"{name}.html").write_text(page, "utf-8")
                size = ["--width", "1920", "--height", "1080", "--duration", str(total)]
                if a.sheet:
                    smp._export(work / "index.html", ["--snapshots", str(a.out / name), "--times", ",".join(f"{total * (i + .5) / 12:.3f}" for i in range(12)), *size])
                else:
                    save(work / "a.wav", x, 0.5 if group == "ball" else 0.42)
                    shutil.copy(work / "a.wav", a.out / f"{name}.wav")
                    smp._export(work / "index.html", ["--out", str(a.out / f"{name}.mp4"), "--fps", "30", "--audio", str(work / "a.wav"), "--workers", "2", *size])
                meta[name] = info
    (a.out / f"cuts{'-' + a.only if a.only else ''}.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), "utf-8")
    print("、".join(meta))


if __name__ == "__main__":
    main()
