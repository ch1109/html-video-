#!/usr/bin/env python3
"""S16-T1.4：导演直写工程的并行渲染与串行是否一致（逐像素比对）。

用法：
  scripts/render_equiv.py --project P-TASK-20261208-01 [--seconds 3] [--workers 1,6] [--root <仓库或沙箱>]

- 对同一工程按 --workers 列出的每个进程数，各导出一次前 N 秒（--seconds 0 表示全片）。
  导出用 --lossless（无损 FFV1），放在临时目录，不碰项目。
  有损编码时，只要输入差一点，编码器的取舍就会整段分岔，所以比对一律用无损输出。
- 以第一个进程数为基准，逐帧比 RGB 的 SSIM 和 PSNR；透明工程另比 alpha 平面。
  可以写成 "6,6"，用来查同一进程数重跑是否一致。
- 判定：每帧 PSNR ≥ 50 dB（完全相同的帧记为无穷大），也就是只允许 ±1–2 个色阶的取整差。
  依据：S16-T1.4 实测，「跳着截」最低只有 36 dB，「逐帧走」最低 78 dB（evidence/t1-render.md）。
- 输出 JSON：{project, frames, workers: {N: {sec, framesPerSec}}, compare: {N: {...}}, equal}。
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import alpha as alpha_tool  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402
from tools.engines.html_director import DIRECTOR_EXPORTER, duration_sec  # noqa: E402


PSNR_MIN = 50.0


def _infer_delivery(html: Path) -> dict[str, Any]:
    """画面尺寸取页面里第一处 ≥ 720 的 width/height 像素声明，时长取 DURATION 常量（没有就 3 秒）。"""
    text = html.read_text(encoding="utf-8")
    size = next(((int(w), int(h)) for w, h in re.findall(r"width:\s*(\d+)px;\s*height:\s*(\d+)px", text)
                 if int(w) >= 720 and int(h) >= 720), (1080, 1920))
    m = re.search(r"DURATION\s*=\s*([\d.]+)", text)
    return {"width": size[0], "height": size[1], "fps": 30, "durationSec": float(m.group(1)) if m else 3.0}


def _stats(a: Path, b: Path, frames: int, plane: str) -> list[tuple[float, float]]:
    """逐帧 (SSIM, PSNR)。plane=rgb 比颜色，plane=alpha 只比透明通道。"""
    pre = "format=gbrp" if plane == "rgb" else "format=rgba,alphaextract"
    with tempfile.TemporaryDirectory() as tmp:
        ss, ps = Path(tmp) / "s.log", Path(tmp) / "p.log"
        graph = (f"[0:v]{pre},split[a1][a2];[1:v]{pre},split[b1][b2];"
                 f"[a1][b1]ssim=stats_file={ss};[a2][b2]psnr=stats_file={ps}")
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(a), "-i", str(b), "-frames:v", str(frames),
                        "-lavfi", graph, "-f", "null", "-"], check=True, capture_output=True)
        ssim = [float(ln.split("All:")[1].split()[0]) for ln in ss.read_text().splitlines() if "All:" in ln]
        psnr = []
        for ln in ps.read_text().splitlines():
            v = ln.split("psnr_avg:")[1].split()[0]
            psnr.append(float("inf") if v == "inf" else float(v))
    return list(zip(ssim, psnr))


def compare(a: Path, b: Path, frames: int, alpha: bool) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for plane in ("rgb", "alpha") if alpha else ("rgb",):
        st = _stats(a, b, frames, plane)
        diff = [i for i, (_, p) in enumerate(st) if p != float("inf")]
        out[plane] = {"frames": len(st), "differentFrames": len(diff), "firstDiffFrame": diff[0] if diff else None,
                      "minSsim": min(s for s, _ in st) if st else None,
                      "minPsnr": min((st[i][1] for i in diff), default=None)}
    out["equal"] = all(v["frames"] == frames and (v["minPsnr"] is None or v["minPsnr"] >= PSNR_MIN)
                       for v in out.values() if isinstance(v, dict))
    return out


def run(project: str, root: Path, seconds: float, workers: list[int], size: tuple[int, int] | None = None) -> dict[str, Any]:
    p = root / "projects" / project
    if (p / "project.json").is_file():
        proj = json.loads((p / "project.json").read_text(encoding="utf-8"))
        d = proj.get("delivery") or {}
        full = duration_sec(p, proj)
    else:  # 早期手工导演样片没有 project.json（S13 旁挂 workbench-meta.json）：从页面读画面尺寸和时长
        proj, d, full = {}, _infer_delivery(p / "output_video.html"), 0.0
        full = d.pop("durationSec")
    if size:
        d = {**d, "width": size[0], "height": size[1]}
    fps = int(d.get("fps", 30))
    dur = full if seconds <= 0 else min(seconds, full)
    frames = round(dur * fps)
    is_alpha = alpha_tool.is_alpha(proj)
    out: dict[str, Any] = {"project": project, "frames": frames, "alpha": is_alpha, "workers": {}, "compare": {}}
    with tempfile.TemporaryDirectory(prefix="render-equiv-") as tmp:
        files = []
        for i, k in enumerate(workers):
            dst = Path(tmp) / f"r{i}-w{k}.mkv"
            cmd = ["node", str(DIRECTOR_EXPORTER), "--html", str((p / "output_video.html").resolve()), "--out", str(dst),
                   "--width", str(int(d.get("width", 1080))), "--height", str(int(d.get("height", 1920))),
                   "--fps", str(fps), "--duration", str(dur), "--workers", str(k), "--lossless",
                   *(["--alpha"] if is_alpha else [])]
            t0 = time.monotonic()
            cp = subprocess.run(cmd, cwd=root, env=privacy_env(), capture_output=True, text=True, timeout=1800)
            sec = round(time.monotonic() - t0, 1)
            if cp.returncode != 0:
                out["workers"][f"{i}:{k}"] = {"error": (cp.stderr or "")[-600:]}
                out["equal"] = False
                return out
            out["workers"][f"{i}:{k}"] = {"sec": sec, "framesPerSec": round(frames / sec, 2)}
            files.append(dst)
        for i in range(1, len(files)):
            out["compare"][f"{i}:{workers[i]}"] = compare(files[0], files[i], frames, is_alpha)
    out["equal"] = all(c["equal"] for c in out["compare"].values())
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--project", required=True)
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--seconds", type=float, default=3.0, help="只比前 N 秒；0 = 全片")
    ap.add_argument("--workers", default="1,6", help="逗号分隔的进程数，第一个作为基准")
    ap.add_argument("--width", type=int, help="手工工程推断不出画面尺寸时指定")
    ap.add_argument("--height", type=int)
    a = ap.parse_args()
    res = run(a.project, Path(a.root).resolve(), a.seconds, [int(x) for x in a.workers.split(",")],
              (a.width, a.height) if a.width and a.height else None)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res.get("equal") else 1


if __name__ == "__main__":
    sys.exit(main())
