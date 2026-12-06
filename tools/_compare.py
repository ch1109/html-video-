"""对照公共模块：被 compare_repro.py 与 compare_variants.py 复用，避免重复时间对齐、事件配对、拼图与沙箱 measure 逻辑。"""
from __future__ import annotations

import hashlib
import json
import statistics
import subprocess
from pathlib import Path

from tools import _hf

FPS = 30
MAX_WINDOW_SEC = 2.0
PAIR_TOL_SEC = 0.5
MOMENT_GAP_SEC = 0.4
MOMENT_CAP = 16
THUMB_W = 216
CONCLUSION_MARK = "<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->"


def to_repro_time(t_ref_rel: float, ref_dur: float, repro_dur: float) -> float:
    return t_ref_rel * repro_dur / ref_dur


def to_ref_time(t_repro: float, ref_dur: float, repro_dur: float) -> float:
    return t_repro * ref_dur / repro_dur


def window_events(m: dict, origin: float = 0.0, max_window: float = MAX_WINDOW_SEC) -> tuple[list[dict], list[dict]]:
    """map 窗口 → (离散事件[{t, what}], 连续运动区间[{start, end, what}])，时间相对 origin。"""
    events, continuous = [], []
    for w in m.get("windows", []):
        s, e = w["start"] - origin, w["end"] - origin
        if e - s > max_window:
            continuous.append({"start": s, "end": e, "what": w.get("what", [])})
        else:
            events.append({"t": s, "what": w.get("what", [])})
    return events, continuous


def pair_events(ref: list[float], rep: list[float], tol: float = PAIR_TOL_SEC, fps: int = FPS) -> dict:
    """按时间顺序配对（不交叉）：两指针推进，差值 ≤ tol 才配，否则较早的一方记为未配对。"""
    i = j = 0
    pairs, un_ref, un_rep = [], [], []
    while i < len(ref) and j < len(rep):
        a, b = ref[i], rep[j]
        if abs(a - b) <= tol:
            if i + 1 < len(ref) and abs(ref[i + 1] - b) < abs(a - b):
                un_ref.append(a)
                i += 1
                continue
            if j + 1 < len(rep) and abs(rep[j + 1] - a) < abs(a - b):
                un_rep.append(b)
                j += 1
                continue
            pairs.append({"ref": a, "repro": b, "deltaFrames": round((b - a) * fps)})
            i += 1
            j += 1
        elif a < b:
            un_ref.append(a)
            i += 1
        else:
            un_rep.append(b)
            j += 1
    un_ref += ref[i:]
    un_rep += rep[j:]
    return {"pairs": pairs, "unpairedRef": un_ref, "unpairedRepro": un_rep}


def merge_moments(ts: list[float], min_gap: float = MOMENT_GAP_SEC, cap: int = MOMENT_CAP) -> list[float]:
    out: list[float] = []
    for t in sorted(ts):
        if not out or t - out[-1] >= min_gap:
            out.append(t)
    if len(out) > cap:
        step = (len(out) - 1) / (cap - 1)
        out = [out[round(k * step)] for k in range(cap)]
    return out


def rhythm(m: dict) -> dict:
    dur = m.get("duration") or (m.get("end", 0) - m.get("start", 0))
    holds = [h["seconds"] for h in m.get("holds", [])]
    n = len(m.get("windows", []))
    return {"windows": n, "windowsPerSec": round(n / dur, 3) if dur else None,
            "holdMedianSec": statistics.median(holds) if holds else None,
            "holdLongestSec": max(holds) if holds else None}


def fmt(v, nd: int = 2) -> str:
    return "—" if v is None else (f"{v:.{nd}f}" if isinstance(v, float) else str(v))


def spans(cs: list[dict]) -> str:
    return ", ".join("%.1f–%.1f" % (c["start"], c["end"]) for c in cs) or "无"


def keep_conclusion(new_md: str, old_md: str | None, marker: str = CONCLUSION_MARK) -> str:
    if not old_md or marker not in old_md:
        return new_md
    return new_md.split(marker)[0] + marker + old_md.split(marker, 1)[1]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def measure_cached(args: list[str], cache: Path, key_inputs: dict, cwd: Path) -> dict:
    key = hashlib.sha256(json.dumps({"args": args, **key_inputs}, sort_keys=True).encode()).hexdigest()[:20]
    f = cache / f"{args[0]}-{key}.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    p = _hf.run(["measure", *args], cwd=cwd, timeout=1800)
    try:
        data = json.loads(p.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"measure {args[0]} 输出无法解析: {(p.stderr or p.stdout)[-400:]}") from e
    if not data.get("ok", True):
        raise RuntimeError(f"measure {args[0]} 失败: {json.dumps(data, ensure_ascii=False)[:400]}")
    data.pop("_meta", None)
    cache.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    return data


def probe_duration(video: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def side_by_side_videos(left: Path, right: Path, out: Path, *, left_start: float = 0.0,
                        left_dur: float | None = None, right_dur: float | None = None,
                        label: str = "原片 | 复刻", fps: int = FPS, audio_from: str = "right") -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    if left_dur and right_dur and left_dur > 0:
        k = right_dur / left_dur
        pts = f"setpts=(PTS-STARTPTS)*{k:.6f},"
    else:
        pts = "setpts=PTS-STARTPTS,"
    left_in = ["-ss", f"{left_start:.3f}", "-t", f"{left_dur:.3f}"] if left_dur and left_start > 0 else (
        ["-t", f"{left_dur:.3f}"] if left_dur and left_start == 0 and right_dur else [])
    flt = (f"[0:v]{pts}fps={fps},scale=-2:960,setsar=1[l];"
           f"[1:v]fps={fps},scale=-2:960,setsar=1[r];[l][r]hstack=inputs=2,"
           f"drawtext=text='{label}   t=%{{pts\\:hms}}':x=12:y=h-40:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.6[v]")
    audio_map = "0:a?" if audio_from == "left" else "1:a?"
    cmd = ["ffmpeg", "-v", "error", "-y", *left_in, "-i", str(left), "-i", str(right),
           "-filter_complex", flt, "-map", "[v]", "-map", audio_map,
           "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(out)]
    subprocess.run(cmd, check=True)


def pairs_sheet_videos(left: Path, right: Path, moments_left: list[float], moments_right: list[float],
                       labels: list[str], out: Path, *, cols: int = 4, thumb_w: int = THUMB_W,
                       prefix: str = "pair") -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    frames = out.parent / f"frames-{prefix}"
    frames.mkdir(parents=True, exist_ok=True)
    inputs, parts = [], []
    for i, (tl, tr, lab) in enumerate(zip(moments_left, moments_right, labels)):
        fl, fr = frames / f"l-{i:02d}.png", frames / f"r-{i:02d}.png"
        for src, ts, dst in ((left, max(0.0, tl), fl), (right, max(0.0, tr), fr)):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{ts:.3f}", "-i", str(src), "-frames:v", "1",
                            "-vf", f"scale={thumb_w}:-2", str(dst)], check=True)
        inputs += ["-i", str(fl), "-i", str(fr)]
        parts.append(f"[{2 * i}:v]scale={thumb_w}:384,setsar=1[a{i}];[{2 * i + 1}:v]scale={thumb_w}:384,setsar=1[b{i}];"
                     f"[a{i}][b{i}]hstack=inputs=2,drawtext=text='{lab}':x=4:y=4:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.6[p{i}];")
    n = len(labels)
    w, h = thumb_w * 2 + 8, 384 + 8
    layout = "|".join(f"{(i % cols) * w}_{(i // cols) * h}" for i in range(n))
    flt = "".join(parts) + "".join(f"[p{i}]" for i in range(n)) + f"xstack=inputs={n}:layout={layout}:fill=0x202020"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", flt, str(out)], check=True)
