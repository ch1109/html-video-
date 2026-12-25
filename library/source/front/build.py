"""前沿专题里“换成我的题材怎么做”的示意动画：照专题里写的要求自己重做一段，不用原作的画面和代码。

    .venv/bin/python library/source/front/build.py --sheet 目录   只出联系表给人核对
    .venv/bin/python library/source/front/build.py               导出到 library/front/media/
"""
from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT))
from tools import look_media, look_samples as smp  # noqa: E402

OUT = ROOT / "library/front/media"
FILMS = {"shelf": (8, 4.9), "cube": (9, 3.1), "eraser": (9, 3.2)}  # 秒数，封面取第几秒
# 方块上贴的 36 张，全部是本库自己的 AI 示例图
PICS = "S005 S037 S011 S144 S003 S036 S055 S059 S039 S056 S152 S040 S004 S006 S007 S008 S009 S010 S057 S012 S013 S014 S015 S016 S017 S018 S019 S020 S021 S022 S023 S024 S025 S026 S027 S028 S029 S031 S032 S033 S035 S038 S041 S042 S043 S044 S045 S046 S047 S048 S049 S050 S051 S052 S053 S054".split()


def inline(f: Path, size: int) -> str:
    """裁成方图塞进页面里：导出时页面不读本地文件，也不联网。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vf", f"scale={size}:{size}:force_original_aspect_ratio=increase:flags=lanczos,crop={size}:{size}", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"], check=True, capture_output=True).stdout
    return "data:image/jpeg;base64," + base64.b64encode(raw).decode()


def page(name: str, d: Path) -> Path:
    text = (HERE / f"{name}.html").read_text("utf-8")
    if "%PICS%" in text:
        got = [ROOT / "library/media" / i / x[0]["file"] for i in PICS if (x := [m for m in look_media.items(ROOT, i) if m["type"] == "image" and m.get("subject")])][:36]
        assert len(got) == 36, len(got)
        with ThreadPoolExecutor(6) as pool:  # 每面中间那张要放大，留大一点
            text = text.replace('"%PICS%"', json.dumps(list(pool.map(inline, got, [760 if n % 9 == 4 else 240 for n in range(36)]))))
    (d / "index.html").write_text(text, "utf-8")
    return d / "index.html"


def sheet(name: str, out: Path) -> None:
    sec, n = FILMS[name][0], 16
    with tempfile.TemporaryDirectory(prefix="front-") as tmp:
        d = Path(tmp)
        smp._export(page(name, d), ["--snapshots", str(d / "s"), "--times", ",".join(f"{sec * (i + .5) / n:.3f}" for i in range(n)), "--width", "1920", "--height", "1080"])
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-pattern_type", "glob", "-i", str(d / "s/*.png"), "-vf", "scale=480:-2,tile=4x4", "-frames:v", "1", str(out / f"{name}.jpg")], check=True)


def film(name: str) -> None:
    sec, still = FILMS[name]
    with tempfile.TemporaryDirectory(prefix="front-") as tmp:
        d = Path(tmp)
        smp._export(page(name, d), ["--out", str(d / "out.mp4"), "--workers", "2", "--width", "1920", "--height", "1080", "--duration", str(sec), "--fps", "30"])
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(d / "out.mp4"), "-vf", "scale=1280:720:flags=lanczos", "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", str(OUT / f"{name}.mp4")], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(still), "-i", str(OUT / f"{name}.mp4"), "-frames:v", "1", "-q:v", "3", str(OUT / f"{name}.jpg")], check=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("--sheet"); p.add_argument("names", nargs="*")
    a = p.parse_args()
    names = a.names or list(FILMS)
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        list(pool.map((lambda n: sheet(n, Path(a.sheet))) if a.sheet else film, names))
    print("好", names)
