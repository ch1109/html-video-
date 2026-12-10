#!/usr/bin/env python3
"""两个版本的逐帧差异，按镜头汇总（S14-T1.7）。

回答返修后最要紧的问题：「只改了这一处吗？其他镜头、动效保持原样吗？」
做法：两版各缩到 270 宽，用 ffmpeg ssim 逐帧比较；SSIM 低于阈值的帧连成区间，再对到时间线的镜头上。
确定性渲染下，没改的帧 SSIM 恒为 1.0；阈值留一点余量给编码噪声。声音不比较（结果里写明）。

用法：
  .venv/bin/python tools/version_diff.py --project P --a v001 --b v002
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

_REPO = Path(__file__).resolve().parents[1]
if str(_REPO) not in sys.path:
    sys.path.insert(0, str(_REPO))

from tools import project_timeline  # noqa: E402

SSIM_THRESHOLD = 0.9995
SCALE_W = 270
_LINE_RE = re.compile(r"n:(\d+).*?All:([0-9.]+|inf)")


class DiffError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def frame_ssim(a: Path, b: Path, timeout: int = 600) -> list[float]:
    """逐帧 SSIM（All 通道），长度取两者较短的一方。"""
    graph = f"[0:v]scale={SCALE_W}:-2,format=yuv420p[a];[1:v]scale={SCALE_W}:-2,format=yuv420p[b];[a][b]ssim=stats_file=-"
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error", "-i", str(a), "-i", str(b),
           "-lavfi", graph, "-f", "null", "-"]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as exc:
        raise DiffError("DIFF_TIMEOUT", "逐帧比较超时", 504) from exc
    if proc.returncode != 0:
        raise DiffError("DIFF_FAILED", f"ffmpeg 比较失败：{proc.stderr.strip()[-300:]}", 500)
    out = []
    for line in proc.stdout.splitlines():
        m = _LINE_RE.search(line)
        if m:
            out.append(1.0 if m.group(2) == "inf" else float(m.group(2)))
    return out


def ranges_from(scores: list[float], threshold: float = SSIM_THRESHOLD) -> list[tuple[int, int]]:
    """SSIM 低于阈值的帧连成 [起, 止) 区间。"""
    out: list[tuple[int, int]] = []
    start = None
    for i, s in enumerate(scores):
        if s < threshold and start is None:
            start = i
        elif s >= threshold and start is not None:
            out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(scores)))
    return out


def summarize(scores: list[float], shots: list[dict[str, Any]], fps: int) -> dict[str, Any]:
    rngs = ranges_from(scores)
    by_shot = []
    for sh in shots:
        a, b = sh["startFrame"], sh["endFrameExclusive"]
        n = sum(1 for i in range(a, min(b, len(scores))) if scores[i] < SSIM_THRESHOLD)
        lo = min((scores[i] for i in range(a, min(b, len(scores)))), default=1.0)
        by_shot.append({"sceneId": sh["sceneId"], "shotId": sh["shotId"], "title": sh.get("title") or "",
                        "changedFrames": n, "minSsim": round(lo, 5)})
    changed = [s for s in by_shot if s["changedFrames"]]
    if not rngs:
        headline = "两版画面逐帧一致"
    elif changed:
        headline = "画面改动只在 " + "、".join(f"{s['sceneId']}（{s['changedFrames']} 帧）" for s in changed)
    else:
        headline = f"有 {sum(b - a for a, b in rngs)} 帧不同（不在任何镜头范围内）"
    return {
        "frames": len(scores),
        "changedFrames": sum(b - a for a, b in rngs),
        "ranges": [{"startFrame": a, "endFrameExclusive": b, "startSec": round(a / fps, 3),
                    "endSec": round(b / fps, 3)} for a, b in rngs],
        "byShot": by_shot,
        "headline": headline,
        "threshold": SSIM_THRESHOLD,
        "note": "只比较画面（缩到 270 宽逐帧 SSIM），不比较声音",
    }


def diff_versions(root: Path | str, project_id: str, va: str, vb: str) -> dict[str, Any]:
    tl = project_timeline.build(root, project_id)
    paths = {e["version"]: e["path"] for e in tl["exports"]}
    for v in (va, vb):
        if v not in paths:
            raise DiffError("VERSION_NOT_FOUND", f"{project_id} 没有版本 {v}", 404)
    proj_dir = Path(root).resolve() / "projects" / project_id
    scores = frame_ssim(proj_dir / paths[va], proj_dir / paths[vb])
    out = summarize(scores, tl["shots"], tl["fps"])
    out.update({"projectId": project_id, "a": va, "b": vb})
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--a", required=True)
    ap.add_argument("--b", required=True)
    ap.add_argument("--root", default=str(_REPO))
    a = ap.parse_args(argv)
    try:
        print(json.dumps(diff_versions(Path(a.root), a.project, a.a, a.b), ensure_ascii=False, indent=2))
    except (DiffError, project_timeline.TimelineError) as exc:
        print(json.dumps({"error": exc.code, "message": exc.message}, ensure_ascii=False), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
