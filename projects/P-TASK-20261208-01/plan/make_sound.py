"""《跨境付汇证据链》混音：口播 + 动作音效 + 程序生成的低声垫乐 + 结尾收束尾音。

垫乐由本文件计算生成，没有使用外部音乐。写出 composition/assets/mix.wav。
"""
import json, subprocess, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

P = Path(__file__).resolve().parents[1]; ROOT = P.parents[1]
SR, FPS, TOTAL = 48000, 30, 26.0
N = round(TOTAL * SR); T = np.arange(N) / SR


def read(path):
    with wave.open(str(path)) as w:
        assert w.getframerate() == SR and w.getsampwidth() == 2
        a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
        return a.reshape(-1, w.getnchannels()).mean(1)


def low(x, f): return sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
def put(tr, at, x, g):
    i = round(at * SR); n = min(len(x), N - i); tr[i:i + n] += g * x[:n]


def note(f, dur, tau, warm=.35):
    t = np.arange(round(dur * SR)) / SR
    return (np.sin(2 * np.pi * f * t) + warm * np.sin(4 * np.pi * f * t) * np.exp(-t / tau * 2) + .12 * np.sin(6 * np.pi * f * t) * np.exp(-t / tau * 4)) * np.exp(-t / tau) * np.minimum(1, t / .006)


voice = np.zeros(N); put(voice, 0, read(P / 'inputs/voice-tts.wav'), 1.)
sb = json.loads((P / 'plan/storyboard.json').read_text()); fx = np.zeros(N)
for sc in sb['scenes']:
    for c in sc.get('sfxCues', []):
        put(fx, c['frame'] / FPS, read(ROOT / f"media/sfx/{c['sound']}.wav"), 10 ** ((c['gainDb'] + 3) / 20))

# 和弦跟着段落走：悬着 → 三步逐级上行 → 对比段回落 → 证据链落在稳定和弦
D, F, G, A, Bb, C = 73.42, 87.31, 98.0, 110.0, 116.54, 130.81
parts = [(0, 4.72, (D, A, 2 * F)), (4.72, 8.7, (Bb / 2, F, 2 * D)), (8.7, 12.64, (F, C, 2 * A)), (12.64, 17.02, (G, 2 * D, 2 * Bb)),
         (17.02, 21.5, (D, A, 2 * F)), (21.5, 23.1, (A / 2, A, 2 * D)), (23.1, TOTAL, (D, A, 2 * D, 2 * 92.5, 2 * A))]
pad = np.zeros(N)
for a, b, chord in parts:
    env = np.clip((T - a + .15) / .5, 0, 1) * np.clip((b + .35 - T) / .5, 0, 1)
    for i, f in enumerate(chord):
        pad += env * sum(np.sin(2 * np.pi * f * k * T * (1 + d) + i) for k, d in ((1, 0), (1, .0023), (2, -.0016))) / (1.5 + i)
pulse = np.zeros(N)  # 每 0.6 秒一下的低拨音，给步骤一个稳定的推进
for k, at in enumerate(np.arange(4.8, 21.4, .6)):
    ch = next(c for a, b, c in parts if a <= at + .05 < b); put(pulse, at, note(ch[(0, 1, 2, 1)[k % 4]] * 2, .9, .22), .8 if k % 4 == 0 else .55)
bed = .055 * low(pad, 900) + .075 * pulse
# 口播时让位，停顿时略抬
act = np.sqrt(low(voice ** 2, 4).clip(0)); duck = 1 - .45 * np.clip(act / .08, 0, 1)
bed *= duck * np.interp(T, [0, .4, 21.4, 21.7, 22.5, 23.1, 24.6, 26], [0, 1, 1, .45, .45, 1.5, 1.35, 0])
tail = np.zeros(N)  # 三环扣合后的尾音，一直延到片尾
for f, g in ((146.83, 1), (220, .7), (293.66, .6), (369.99, .45), (587.33, .2)): put(tail, 23.12, note(f, 2.88, 1.5), .06 * g)
tail *= np.interp(T, [0, 25.2, 26], [1, 1, 0])
# 轻微左右展开垫乐，口播居中
d = round(.011 * SR); wide = np.concatenate([np.zeros(d), bed[:-d]])
mix = np.stack([voice + fx + bed + tail, voice + fx + wide + tail], 1)
tmp = P / 'composition/raw-mix.wav'
with wave.open(str(tmp), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix * .7, -1, 1) * 32767).astype('<i2').tobytes())
def ff(af, out): return subprocess.run(['ffmpeg', '-y', '-hide_banner', '-nostdin', '-i', str(tmp), '-af', af, *out], capture_output=True, text=True, check=True).stderr
base = 'loudnorm=I=-16:TP=-2:LRA=11'
m = json.loads('{' + ff(base + ':print_format=json', ['-f', 'null', '-']).rsplit('{', 1)[1].rsplit('}', 1)[0] + '}')
ff(f"{base}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true",
   ['-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', str(P / 'composition/assets/mix.wav')])
tmp.unlink()
r = lambda x, a, b: round(20 * np.log10(np.sqrt((x[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-6), 1)
print('口播', r(voice, 5, 8), '垫乐', r(bed, 5, 8), '尾音', r(bed + tail, 23.6, 24.6), r(bed + tail, 25, 25.6), '口播末', r(voice, 22.6, 23.4), r(voice, 24, 25))
