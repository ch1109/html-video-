#!/usr/bin/env python3
"""风格库的客观事实（S31）：从源码提取、从画面测量，不含任何主观描述。页面和提示词里的数值以这里为准。

用法：
    .venv/bin/python tools/look_facts.py build [S201 E024 T017 …] [--all]   # 默认只重测源码变过的
    .venv/bin/python tools/look_facts.py stale                               # 哪些已过期或缺失

每条记录：
    sha      测量时的源码摘要，源码变了就算过期
    motion   每 1/12 秒的画面变化量（0–100，占全片最大值的比例），peaks 动作最集中的时刻，holds 基本不动的时间段
    palette  实际出现的主要颜色与面积占比；light 平均明度（0–1）
    cues     源码里写明的起止时间（只取直接写成数字的）
    sharp    高清运行与原清晰度的画面是否一致；params 试改后画面确实会变的参数
"""
from __future__ import annotations

import argparse
import base64
import json
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib, look_sketch, look_tech  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402

VERSION = 1
RATE = 12
SEG = re.compile(r"\b(?:seg|io)\(\s*[tkx]\s*,\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)(?:\s*,\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+))?")


def sources(root: Path) -> dict[str, dict[str, Any]]:
    """每条可测的画面：源码摘要、视频文件、源码文字。"""
    out: dict[str, dict[str, Any]] = {}
    for i, b in look_sketch.blocks(root).items():
        out[i] = {"sha": b["sha"], "video": look_sketch.folder(root) / "media" / f"{i}.webm", "code": b["code"], "kind": "sketch", "three": b["three"]}
    for i, m in lib.samples(root).items():
        d = lib.base(root) / "samples" / i
        code = "\n".join(p.read_text(encoding="utf-8") for p in (d / "effect.js", d / "sample.js") if p.is_file())
        out[i] = {"sha": lib.sample_sha(root, i), "video": d / "loop.webm", "code": code, "kind": "sample", "duration": m["duration"]}
    for i, b in look_tech.blocks(root).items():
        out[i] = {"sha": b["sha"], "video": look_tech.folder(root) / "media" / f"{i}.webm", "code": "", "kind": "tech"}
    return out


def measure(video: Path) -> dict[str, Any]:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"fps={RATE},scale=160:90:flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                         capture_output=True, check=True, env=privacy_env()).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, 90, 160, 3).astype(np.int16)
    d = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2, 3))
    top = float(d.max()) if len(d) else 0.0
    rel = d / top if top > 0 else d
    n, sec = len(fr), len(fr) / RATE
    # 停顿：变化量低于最大值 6% 且绝对变化很小，持续 0.33 秒以上
    quiet, holds, start = (rel < 0.06) | (d < 0.12), [], None
    for k, q in enumerate([*quiet, False]):
        if q and start is None:
            start = k
        elif not q and start is not None:
            if k - start >= RATE // 3:
                holds.append([round(start / RATE, 2), round(k / RATE, 2)])
            start = None
    peaks = [k for k in range(len(d)) if rel[k] >= 0.45 and rel[k] == rel[max(0, k - 3):k + 4].max()]
    seam = float(np.abs(fr[-1] - fr[0]).mean())
    q = (fr[:: max(1, n // 24)] // 24).reshape(-1, 3)
    keys, cnt = np.unique(q, axis=0, return_counts=True)
    order = np.argsort(-cnt)
    pix = fr[:: max(1, n // 24)].reshape(-1, 3)
    code = q[:, 0] * 121 + q[:, 1] * 11 + q[:, 2]
    pal: list[tuple[np.ndarray, float]] = []
    for k in order[:60]:
        c = pix[code == int(keys[k] @ np.array([121, 11, 1]))].mean(axis=0)
        share = cnt[k] / len(q)
        for j, (p, s) in enumerate(pal):
            if np.abs(p - c).sum() < 60:
                pal[j] = ((p * s + c * share) / (s + share), s + share)
                break
        else:
            pal.append((c, share))
    pal.sort(key=lambda x: -x[1])
    lum = float((fr @ np.array([0.2126, 0.7152, 0.0722])).mean() / 255)
    return {"seconds": round(sec, 2), "motion": [round(float(x) * 100) for x in rel], "energy": round(float(d.mean()), 2), "peaks": [round((k + 1) / RATE, 2) for k in peaks][:8],
            "holds": holds, "loop": bool(seam <= max(3.0, 1.6 * float(np.median(d)) + 0.8)), "light": round(lum, 2),
            "palette": [["#%02x%02x%02x" % tuple(int(round(v)) for v in c), round(float(s), 3)] for c, s in pal[:6] if s >= 0.008]}


def cues(code: str) -> list[list[float]]:
    out = set()
    for m in SEG.finditer(code):
        a = [float(x) for x in m.groups() if x]
        out.add((a[0], a[1]))
        if len(a) == 4:
            out.add((a[2], a[3]))
    return [list(x) for x in sorted(out) if x[0] < x[1] <= 60]


def probe(root: Path, ids: list[str], src: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    rt = lib.base(root) / "samples/_runtime"
    jobs, known = [], {}
    for i in ids:
        ps = look_sketch.literals(src[i]["code"])
        known[i] = ps
        jobs.append({"id": i, "three": src[i]["three"], "code": src[i]["code"], "params": [{"key": p["key"], "type": p["type"], "raw": p["raw"],
                     "alt": _alt(p["default"]) if p["type"] == "color" else ("试" * min(p["max"], len(p["default"])) if p["default"] != "试" else "改")} for p in ps]})
    with tempfile.TemporaryDirectory(prefix="look-probe-") as tmp:
        t = Path(tmp)
        (t / "jobs.json").write_text(json.dumps({"jobs": jobs, "fonts": [str(ROOT / "media/fonts" / f) for f in ("NotoSansSC-Regular.otf", "NotoSansSC-Black.otf")],
                                                 "scripts": {"three": str(rt / "three.min.js"), "runtime": str(rt / "runtime.js"), "kit": str(look_sketch.folder(root) / "kit.js"), "live": str(look_sketch.folder(root) / "live.js")}}), encoding="utf-8")
        cp = subprocess.run(["node", "tools/look_probe.mjs", "--jobs", str(t / "jobs.json"), "--out", str(t / "o.json")], cwd=ROOT, env=privacy_env(), capture_output=True, text=True, timeout=3600)
        if cp.returncode:
            raise lib.LookError("EXPORT_FAILED", (cp.stderr or cp.stdout)[-900:], 500)
        got = json.loads((t / "o.json").read_text(encoding="utf-8"))
    out = {}
    for i, r in got.items():
        if r.get("error"):
            out[i] = {"error": r["error"], "sharp": False, "params": []}
            continue
        a, b = (np.stack([np.frombuffer(base64.b64decode(x), np.uint8) for x in r[k]]).astype(np.int16) for k in ("base", "sharp"))
        gap = np.abs(a - b)
        far = float((gap.reshape(-1, 4)[:, :3].max(axis=1) > 40).mean())
        good = [p["key"] for p in r.get("params") or [] if p.get("changed", 0) > max(2, 2 * p.get("noise", 0))]
        out[i] = {"sharp": bool(gap.mean() < 3 and far < 0.02), "sharpGap": round(float(gap.mean()), 2), "sharpFar": round(far, 4), "params": good,
                  "dead": [p.get("key") for p in r.get("params") or [] if p.get("key") not in good]}
    return out


def _alt(h: str) -> str:
    """换成明暗和色相都不同的颜色，看画面变不变。"""
    h = h[1:]
    h = "".join(x * 2 for x in h) if len(h) == 3 else h
    return "#%02x%02x%02x" % tuple((int(h[k:k + 2], 16) + 128) % 256 for k in (0, 2, 4))


def stale(root: Path) -> list[str]:
    old = lib.facts(root)
    return [i for i, s in sources(root).items() if (old.get(i) or {}).get("sha") != s["sha"] or (old.get(i) or {}).get("v") != VERSION]


def build(root: Path, names: list[str] | None = None, *, everything: bool = False) -> dict[str, Any]:
    src, old = sources(root), dict(lib.facts(root))
    pick = [i for i in src if i in names or i.split("-")[0] in names] if names else list(src) if everything else stale(root)
    pick = [i for i in pick if src[i]["video"].is_file()]
    sk = [i for i in pick if src[i]["kind"] == "sketch"]
    live = probe(root, sk, src) if sk else {}
    with ThreadPoolExecutor(6) as pool:
        for i, m in zip(pick, pool.map(lambda i: measure(src[i]["video"]), pick)):
            s = src[i]
            old[i] = {"v": VERSION, "sha": s["sha"], "kind": s["kind"], **m, **({"cues": cues(s["code"])} if s["kind"] == "sketch" else {}), **live.get(i, {})}
    lib._cache._atomic_write_json(lib.base(root) / "facts.json", {i: old[i] for i in sorted(old) if i in src})
    return {"measured": len(pick), "errors": {i: x["error"] for i, x in live.items() if x.get("error")}, "notSharp": [i for i, x in live.items() if not x["sharp"]]}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="风格库的客观事实")
    ap.add_argument("cmd", choices=("build", "stale"))
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--all", action="store_true")
    a = ap.parse_args(argv)
    try:
        print(json.dumps(stale(ROOT) if a.cmd == "stale" else build(ROOT, a.ids or None, everything=a.all), ensure_ascii=False))
    except lib.LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
