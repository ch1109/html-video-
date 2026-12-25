"""预览和真实导出是不是同一个画面（S34 T18）。

    .venv/bin/python tests/export_check.py [输出.json]

每个代表样例做四件事：跳着看几帧、从头连着渲染、导出成 MP4、再从 MP4 里抽同样几帧。
跳看和连播画面必须相同，只允许浏览器给字边做平滑时的细微取舍（不超过千分之一的像素，幅度不超过 48 级）；MP4 有压缩，按画面误差核对。长度、分辨率和帧数用 ffprobe 读。
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import look_samples as smp  # noqa: E402

FPS = 30
# 名称、样片、画幅、时长、参数、额外要看的切点帧
CASES = [
    ("大标题（换成自己的话，竖屏）", "S002", (1080, 1920), 6, {"headline": "雨停之前/先别急着走", "sub": "雨停之前，先别急着走", "stamp": ""}, []),
    ("铅字（横屏）", "S222", (1920, 1080), 8, {"title": "雨停之前/先别急着走", "key": "雨"}, []),
    ("件数与比例（横屏）", "N282", (1920, 1080), 8, {}, []),
    ("动作接剪（有切点）", "ball", (1920, 1080), 4.5, {}, [47, 48]),
]


def _frames(video: Path, picks: list[int], size: tuple[int, int]) -> dict[int, np.ndarray]:
    w, h = size
    expr = "+".join(f"eq(n\\,{n})" for n in picks)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"select='{expr}'", "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], check=True, capture_output=True).stdout
    got = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
    return dict(zip(picks, got))


def _png(path: Path, size: tuple[int, int]) -> np.ndarray:
    w, h = size
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3)


def check(case: tuple) -> dict[str, Any]:
    name, sid, size, seconds, params, cuts = case
    total = round(seconds * FPS)
    picks = sorted({0, total // 2, total - 1, *cuts})
    dims = ["--width", str(size[0]), "--height", str(size[1]), "--duration", str(seconds), "--fps", str(FPS)]
    with tempfile.TemporaryDirectory(prefix="export-") as tmp:
        d = Path(tmp)
        page = d / "page"
        if sid == "ball":
            page.mkdir()
            (page / "index.html").write_text((ROOT / "library/source/cuts/ball.html").read_text("utf-8"), "utf-8")
        else:
            smp.write_page(ROOT, sid, page, params=params, width=size[0], height=size[1], duration=seconds)
        html = page / "index.html"
        smp._export(html, ["--snapshots", str(d / "jump"), "--times", ",".join(f"{n / FPS:.9f}" for n in reversed(picks)), *dims[:4]])  # 倒着跳
        smp._export(html, ["--out", str(d / "run.mkv"), "--lossless", "--workers", "1", *dims])
        smp._export(html, ["--out", str(d / "out.mp4"), "--workers", "2", *dims])
        info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_read_frames,r_frame_rate:format=duration", "-of", "json", str(d / "out.mp4")], check=True, capture_output=True, text=True).stdout)
        s = info["streams"][0]
        jump = [_png(p, size) for p in sorted((d / "jump").glob("*.png"))][::-1]
        run, mp4 = _frames(d / "run.mkv", picks, size), _frames(d / "out.mp4", picks, size)
        gap = [np.abs(jump[i].astype(int) - run[n]).max(axis=2) for i, n in enumerate(picks)]
        rows = [{"帧": n, "跳看与连播不同的像素": int((gap[i] > 0).sum()), "最大差几级": int(gap[i].max()), "与导出的平均误差": round(float(np.abs(jump[i].astype(int) - mp4[n]).mean()), 2)} for i, n in enumerate(picks)]
        out = {"样例": name, "编号": sid, "分辨率": f"{s['width']}x{s['height']}", "帧数": int(s["nb_read_frames"]), "时长": round(float(info["format"]["duration"]), 3), "抽帧": rows}
        out["通过"] = (s["width"], s["height"]) == size and int(s["nb_read_frames"]) == total and abs(out["时长"] - seconds) < 1.5 / FPS and all(r["跳看与连播不同的像素"] <= size[0] * size[1] / 1000 and r["最大差几级"] <= 48 and r["与导出的平均误差"] < 3 for r in rows)
        if cuts:  # 切点前后必须真的换了画面，而且换在说好的那一帧
            a, b = cuts
            out["切点前后平均误差"] = round(float(np.abs(mp4[a].astype(int) - mp4[b]).mean()), 1)
            out["通过"] = out["通过"] and out["切点前后平均误差"] > 8
        return out


def main() -> int:
    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(check, CASES))
    text = json.dumps({"说明": "跳看是倒着直接跳到那一帧，连播是从第 0 帧一帧帧走到那里", "结果": rows}, ensure_ascii=False, indent=1)
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(text + "\n", "utf-8")
    print(text)
    return 0 if all(r["通过"] for r in rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
