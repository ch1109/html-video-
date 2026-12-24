#!/usr/bin/env python3
"""复刻对比（S31）：只凭提示词做出来的网页，与原样片在同样的时刻逐项比较。

用法：
    .venv/bin/python tools/look_replica.py brief S201 --out 目录              # 给测试者的唯一材料：提示词原文
    .venv/bin/python tools/look_replica.py compare S201 --html 目录/index.html --by "测试者说明" [--round 1] [--record]
    .venv/bin/python tools/look_replica.py control S201 S207                  # 反例：拿别的样片来比，应当不通过

测试者不能看到原样片、源码和本仓库。达标线在 LIMITS，测试前写定；没过就如实记录，不调低标准。
证据带提示词摘要，提示词一变旧结论自动失效。
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib, look_prompts, look_samples as smp  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402

LookError = lib.LookError
RATE = 10
# 名称、方向（ge 不低于 / le 不高于）、达标线、说明
LIMITS = {
    "structure": ("画面结构", "ge", 0.55, "12 个时刻缩略图的结构相似度，1 为相同"),
    "palette": ("颜色分布", "ge", 0.60, "颜色直方图重合度，1 为相同"),
    "motion": ("运动节奏", "ge", 0.50, "逐帧变化量曲线的相关系数，1 为同步"),
    "centre": ("视觉重心", "le", 0.08, "重心平均偏移，占画面宽度的比例"),
    "beats": ("动作时刻", "ge", 0.60, "原片动作高峰在 0.3 秒内能对上的比例"),
}


def _frames(page: Path, w: int, h: int, sec: float, tmp: Path) -> np.ndarray:
    """按 RATE 逐帧截图并缩小。截图走现有导出器，只认 window.seekTo。"""
    times = [k / RATE for k in range(int(sec * RATE))]
    tmp.mkdir(parents=True, exist_ok=True)
    smp._export(page, ["--snapshots", str(tmp), "--times", ",".join(f"{t:.4f}" for t in times), "--width", str(w), "--height", str(h)])
    shots = sorted(tmp.glob("snap-*.png"), key=lambda p: p.name)
    if len(shots) != len(times):
        raise LookError("EXPORT_FAILED", f"应有 {len(times)} 张截图，实际 {len(shots)} 张", 500)
    for k, f in enumerate(shots):
        f.rename(tmp / f"f{k:04}.png")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(tmp / "f%04d.png"), "-vf", f"scale={160 if w >= h else 90}:{90 if w >= h else 160}:flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(len(times), 90 if w >= h else 160, -1, 3).astype(np.float64)


def _ssim(a: np.ndarray, b: np.ndarray) -> float:
    """灰度 10×10 分块的结构相似度。"""
    g = [x @ np.array([0.299, 0.587, 0.114]) for x in (a, b)]
    H, W = g[0].shape
    s = [x[: H // 10 * 10, : W // 10 * 10].reshape(H // 10, 10, W // 10, 10).transpose(0, 2, 1, 3).reshape(-1, 100) for x in g]
    m, v = [x.mean(1) for x in s], [x.var(1) for x in s]
    cov = ((s[0] - m[0][:, None]) * (s[1] - m[1][:, None])).mean(1)
    return float((((2 * m[0] * m[1] + 6.5) * (2 * cov + 58.5)) / ((m[0] ** 2 + m[1] ** 2 + 6.5) * (v[0] + v[1] + 58.5))).mean())


def _hist(fr: np.ndarray) -> np.ndarray:
    q = (fr[::3] // 43).astype(int).reshape(-1, 3)
    n = np.bincount(q[:, 0] * 36 + q[:, 1] * 6 + q[:, 2], minlength=216).astype(float)
    n = n.reshape(6, 6, 6)
    for ax in range(3):  # 相邻色阶互相算一点，避免边界两侧的同色被判成不同
        n = 0.6 * n + 0.2 * np.roll(n, 1, ax) + 0.2 * np.roll(n, -1, ax)
    return n / n.sum()


def _centre(x: np.ndarray) -> np.ndarray:
    bg = np.median(x.reshape(-1, 3), axis=0)
    w = np.abs(x - bg).sum(2) + 1e-6
    H, W = w.shape
    return np.array([(w.sum(0) * np.arange(W)).sum() / w.sum() / W, (w.sum(1) * np.arange(H)).sum() / w.sum() / W])


def score(a: np.ndarray, b: np.ndarray) -> dict[str, float]:
    pick = np.linspace(0, len(a) - 1, 12).round().astype(int)
    ma, mb = (np.abs(np.diff(x, axis=0)).mean((1, 2, 3)) for x in (a, b))
    soft = lambda m: np.convolve(m, [0.25, 0.5, 0.25], "same")
    x, y = soft(ma), soft(mb)
    corr = float(np.corrcoef(x, y)[0, 1]) if x.std() > 1e-6 and y.std() > 1e-6 else float(x.std() <= 1e-6 and y.std() <= 1e-6)
    top = lambda m: [k for k in range(len(m)) if m[k] > 0.4 * m.max() and m[k] == m[max(0, k - 3):k + 4].max()]
    pa, pb = top(x), top(y)
    hit = sum(any(abs(p - q) <= 0.3 * RATE for q in pb) for p in pa) / len(pa) if pa else 1.0
    return {"structure": round(float(np.mean([_ssim(a[k], b[k]) for k in pick])), 3), "palette": round(float(np.minimum(_hist(a), _hist(b)).sum()), 3), "motion": round(corr, 3),
            "centre": round(float(np.mean([np.hypot(*(_centre(a[k]) - _centre(b[k]))) for k in pick])), 3), "beats": round(hit, 3)}


def verdict(s: dict[str, float]) -> dict[str, Any]:
    rows = {k: {"value": s[k], "limit": v[2], "pass": s[k] >= v[2] if v[1] == "ge" else s[k] <= v[2]} for k, v in LIMITS.items()}
    return {"rows": rows, "pass": all(r["pass"] for r in rows.values())}


def _native(root: Path, aid: str, out: Path, w: int, h: int) -> float:
    shown = look_prompts.subject(root, aid)["shown"]
    return float(smp.write_page(root, shown, out, width=w, height=h)["duration"])


def compare(root: Path, aid: str, html: Path, *, aspect: str = "16:9", by: str = "", rnd: int = 1, kind: str = "html", record: bool = False) -> dict[str, Any]:
    w, h = smp.SIZES[aspect]
    p = look_prompts.make(root, aid, kind, aspect=aspect, original=True)
    with tempfile.TemporaryDirectory(prefix="look-replica-") as tmp:
        t = Path(tmp)
        sec = _native(root, aid, t / "native", w, h)
        a = _frames(t / "native/index.html", w, h, sec, t / "a")
        b = _frames(html, w, h, sec, t / "b")
        out = {"id": aid, "at": lib.now(), "by": by, "round": rnd, "aspect": aspect, "prompt": kind, "promptSha": p["sha"], "seconds": sec, **verdict(score(a, b))}
        if record:
            folder = lib.base(root) / "replicas" / aid
            folder.mkdir(parents=True, exist_ok=True)
            pick = np.linspace(0, int(sec * RATE) - 1, 6).round().astype(int)
            for side in "ab":
                for n, k in enumerate(pick):
                    shutil.copyfile(t / side / f"f{k:04}.png", t / f"{side}{n}.png")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(t / "a%d.png"), "-i", str(t / "b%d.png"), "-filter_complex", "[0]scale=320:-2,tile=6x1:padding=4:color=white[x];[1]scale=320:-2,tile=6x1:padding=4:color=white[y];[x][y]vstack", "-frames:v", "1", "-q:v", "4", str(folder / f"round{rnd}.jpg")], check=True)
            shutil.copyfile(html, folder / f"round{rnd}.html")
            out |= {"sheet": f"/files/library/replicas/{aid}/round{rnd}.jpg"}
            f = lib.base(root) / "replicas" / f"{aid}.json"
            with lib.lock(root):
                rows = [r for r in lib.read_json(f, []) or [] if r["round"] != rnd]
                lib._cache._atomic_write_json(f, [*rows, out])
    return out


def latest(root: Path, aid: str) -> dict[str, Any] | None:
    """最近一次复刻测试。提示词改过，旧结论只作参考。"""
    rows = lib.read_json(lib.base(root) / "replicas" / f"{lib._check_id(aid)}.json", []) or []
    if not rows:
        return None
    r = max(rows, key=lambda x: x["round"])
    try:
        now = look_prompts.make(root, aid, r["prompt"], aspect=r["aspect"], original=True)["sha"]
    except LookError:
        now = ""
    return {**r, "current": now == r["promptSha"], "rounds": len(rows), "names": {k: [v[0], v[3], v[1]] for k, v in LIMITS.items()}}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="复刻对比")
    ap.add_argument("cmd", choices=("brief", "compare", "control"))
    ap.add_argument("ids", nargs="+")
    ap.add_argument("--html", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--by", default="")
    ap.add_argument("--round", type=int, default=1)
    ap.add_argument("--aspect", default="16:9")
    ap.add_argument("--record", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "brief":
            for i in a.ids:
                d = Path(a.out).resolve() / i
                d.mkdir(parents=True, exist_ok=True)
                (d / "PROMPT.md").write_text(look_prompts.make(ROOT, i, "html", aspect=a.aspect, original=True)["text"] + "\n", encoding="utf-8")
                print(d / "PROMPT.md")
        elif a.cmd == "compare":
            print(json.dumps(compare(ROOT, a.ids[0], Path(a.html).resolve(), aspect=a.aspect, by=a.by, rnd=a.round, record=a.record), ensure_ascii=False, indent=1))
        else:
            w, h = smp.SIZES[a.aspect]
            with tempfile.TemporaryDirectory(prefix="look-control-") as tmp:
                t = Path(tmp)
                sec = _native(ROOT, a.ids[0], t / "p0", w, h)
                base = _frames(t / "p0/index.html", w, h, sec, t / "f0")
                for n, i in enumerate(a.ids[1:], 1):
                    _native(ROOT, i, t / f"p{n}", w, h)
                    v = verdict(score(base, _frames(t / f"p{n}/index.html", w, h, sec, t / f"f{n}")))
                    print(i, "通过" if v["pass"] else "不通过", {k: r["value"] for k, r in v["rows"].items()})
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
