#!/usr/bin/env python3
"""按 storyboard Shot 区间从成片抽过程帧，拼带时间码/Shot ID 的 Contact Sheet（与渲染引擎无关）。

采样：Shot 显式 contactSamples 优先；否则所在 Scene intensity=high 取 7 帧，其余 3 帧；区间内均匀、含首末帧。
用法：make_contact_sheet.py --video V --storyboard SB --out previews/contact-sheet.png [--project P]
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._media import frame_count, probe  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
LABEL_FONT = ROOT / "media" / "fonts" / "NotoSansSC-Regular.otf"
HIGH_SAMPLES, DEFAULT_SAMPLES = 7, 3


def sample_frames(start: int, end_excl: int, n: int) -> list[int]:
    length = end_excl - start
    if length <= 0:
        return []
    if n >= length:
        return list(range(start, end_excl))
    if n == 1:
        return [start]
    return [start + i * (length - 1) // (n - 1) for i in range(n)]


def timecode(frame: int, fps: float) -> str:
    sec = frame / fps
    whole = int(sec)
    ff = frame - round(whole * fps)
    return f"{whole // 60:02d}:{whole % 60:02d}:{ff:02d}"  # SMPTE MM:SS:FF


DENSE_WINDOW_SEC, DENSE_SAMPLES = 1.0, 6


def label_font_size(thumb_width: int) -> int:
    return max(12, round(thumb_width / 14))


def plan_samples(sb: dict) -> list[dict]:
    """均匀采样 + 对标 contact=dense 的 cue 在其后 1 秒窗口内加密采样（转场/连续变形不能只看首尾帧）。"""
    fps = float(sb.get("fps", 30))
    step = max(1, round(DENSE_WINDOW_SEC * fps / DENSE_SAMPLES))
    plan = []
    for sc in sb.get("scenes", []):
        default = HIGH_SAMPLES if sc.get("intensity") == "high" else DEFAULT_SAMPLES
        for sh in sc.get("shots", []):
            lo, hi = sh["startFrame"], sh["endFrameExclusive"]
            frames = set(sample_frames(lo, hi, sh.get("contactSamples", default)))
            for cue in sh.get("cues", []):
                if cue.get("contact") == "dense":
                    frames |= {min(cue["frame"] + k * step, hi - 1) for k in range(DENSE_SAMPLES)}
            for f in sorted(x for x in frames if lo <= x < hi):
                plan.append({"sceneId": sc.get("sceneId"), "shotId": sh.get("shotId"), "frame": f})
    return plan


def _extract(video: Path, frame: int, fps: float, label: str, width: int, out: Path, tmp: Path) -> None:
    label_file = tmp / f"{out.stem}.txt"
    label_file.write_text(label, encoding="utf-8")
    font = f"fontfile='{LABEL_FONT}':" if LABEL_FONT.exists() else ""
    fs = label_font_size(width)
    bar = round(fs * 1.8)
    vf = (f"scale={width}:-2,drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black@0.65:t=fill,"
          f"drawtext={font}textfile='{label_file}':fontcolor=white:fontsize={fs}:x=6:y=h-{round(fs * 1.4)}")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{frame / fps:.6f}", "-i", str(video),
                    "-frames:v", "1", "-vf", vf, str(out)], check=True)


def make(video: str | Path, storyboard: str | Path, out: str | Path, *, columns: int = 6,
         thumb_width: int = 240) -> Result:
    res = Result(tool="make_contact_sheet")
    video, out = Path(video), Path(out)
    sb = json.loads(Path(storyboard).read_text(encoding="utf-8"))
    fps = float(sb["fps"])
    plan = plan_samples(sb)
    if not plan:
        res.add_issue("CONTACT_PLAN_EMPTY", "分镜中没有可采样的镜头", location=str(storyboard))
        return res
    total = frame_count(probe(video))
    beyond = [p for p in plan if p["frame"] >= total]
    if beyond:
        res.add_issue("FRAME_BEYOND_VIDEO", f"{len(beyond)} 个采样帧超出成片帧数 {total}",
                      location=str(video), frames=[p["frame"] for p in beyond])
        res.nextAction = "核对 storyboard 时长与成片时长是否一致"
        return res
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for i, p in enumerate(plan):
            label = f"{p['shotId']} f{p['frame']} {timecode(p['frame'], fps)}"
            _extract(video, p["frame"], fps, label, thumb_width, tmp / f"f_{i:03d}.png", tmp)
        cols = min(columns, len(plan))
        rows = math.ceil(len(plan) / cols)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp / "f_%03d.png"), "-vf",
                        f"tile={cols}x{rows}:padding=6:margin=6:color=0x1a1a1a", "-frames:v", "1",
                        "-update", "1", str(out)], check=True)
    side = out.with_suffix(".json")
    side.write_text(json.dumps({"video": str(video), "fps": fps, "totalFrames": total, "columns": cols,
                                "samples": plan}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts += [str(out), str(side)]
    res.add_check(Check("contact-sheet", "pass", len(plan), f"{len(plan)} 帧 / {cols}×{rows}"))
    res.nextAction = "目视检查联系表；连续变形处如需更密采样，在 Shot 上设 contactSamples"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--video", required=True)
    ap.add_argument("--storyboard", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--columns", type=int, default=6)
    ap.add_argument("--thumb-width", type=int, default=240)
    ap.add_argument("--project")
    a = ap.parse_args(argv)
    return make(a.video, a.storyboard, a.out, columns=a.columns, thumb_width=a.thumb_width).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
