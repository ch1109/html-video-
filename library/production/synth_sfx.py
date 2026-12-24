#!/usr/bin/env python3
"""合成外部工具做不了的单个音效。固定随机种子，重跑结果一致。用法：synth_sfx.py <输出.wav>"""
import sys
import wave

import numpy as np

SR = 48000


def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * gain, len(x))


def paper_turn(dur=0.95):
    """厚纸轻翻：摩擦声渐起，夹着细碎纸响，落下时一声轻拍。"""
    r, n = np.random.default_rng(32), int(SR * dur)
    t = np.arange(n) / SR
    rub = band(r.normal(size=n), 700, 6500) * np.exp(-(((t - 0.36) / 0.17) ** 2)) * (1 + 0.35 * band(r.normal(size=n), 5, 30) * 12)
    ticks = np.zeros(n)
    for at in r.normal(0.38, 0.13, 70):
        i = int(np.clip(at, 0.05, 0.7) * SR)
        m = int(SR * r.uniform(0.001, 0.006))
        ticks[i:i + m] += r.normal(size=m) * np.exp(-np.linspace(0, 5, m)) * r.uniform(0.2, 1)
    ticks = band(ticks, 1500, 9000)
    lay = np.where(t >= 0.66, np.exp(-(t - 0.66) / 0.035), 0) * np.clip((t - 0.66) / 0.004, 0, 1)
    land = band(r.normal(size=n), 180, 1800) * lay
    y = rub / np.abs(rub).max() + 0.55 * ticks / np.abs(ticks).max() + 0.6 * land / np.abs(land).max()
    y *= np.clip(t / 0.05, 0, 1) * np.clip((dur - t) / 0.08, 0, 1)
    return y / np.abs(y).max() * 0.5


if __name__ == "__main__":
    pcm = (paper_turn() * 32767).astype("<i2")
    with wave.open(sys.argv[1], "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(SR), w.writeframes(pcm.tobytes())
