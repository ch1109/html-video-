"""按封面实测每个风格的冷暖和明暗，写进 library/catalog/tones.txt（S34 W09）。

    .venv/bin/python scripts/s34_tones.py          重新测量并写入
    .venv/bin/python scripts/s34_tones.py --check   和看图标注的 47 张对一遍，不写文件

只测风格：色调是风格自己的属性，动效和手法的示例用什么颜色不说明问题。换了封面要重跑。
"""
from __future__ import annotations

import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import look_library as lib, look_media as media, look_traits as traits  # noqa: E402

OUT = ROOT / "library/catalog/tones.txt"


def picture(aid: str, samples: dict, sketches: dict) -> str:
    """和卡片上看到的是同一张：先样片，再示例图，最后示意。"""
    if aid in samples and (f := ROOT / f"library/samples/{aid}/poster.jpg").is_file():
        return str(f.relative_to(ROOT))
    c = media.cover(ROOT, aid)
    if c and c["type"] != "audio":
        return str(c["poster"] if c["type"] == "video" else c["url"]).split("?")[0].removeprefix("/files/")
    k = sketches.get(aid)
    return str(k["poster"]).split("?")[0].removeprefix("/files/") if k and k.get("poster") else ""


def measure(rel: str) -> tuple[str, str]:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(ROOT / rel), "-frames:v", "1", "-vf", "scale=64:64:flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    c = np.frombuffer(raw, np.uint8).reshape(-1, 3) / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    x = c @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T / np.array([0.9505, 1, 1.089])
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    light, a, b = 116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])
    chroma, hue = np.hypot(a, b), np.degrees(np.arctan2(b, a)) % 360
    w = chroma * (chroma > 6)
    total = w.sum() or 1
    is_warm, is_cool = (hue < 105) | (hue > 345), (hue >= 140) & (hue <= 325)
    # 只有主体是暖的、底是冷的，不能算偏暖：还要看这一边占了多大画面
    wide = lambda side: (side & (chroma > 3)).mean() >= 0.5
    tone = "mono" if chroma.mean() < 6 else "warm" if w[is_warm].sum() / total >= 0.7 and wide(is_warm) else "cool" if w[is_cool].sum() / total >= 0.7 and wide(is_cool) else "many"
    dark = (light < 30).mean()
    return tone, "dark" if dark > 0.6 or light.mean() < 30 else "bright" if light.mean() >= 50 else "dusk"


def main() -> None:
    if "--check" in sys.argv:
        rows = traits.board(ROOT)["mediums"]["image"]["items"]
        with ThreadPoolExecutor(6) as pool:
            got = list(pool.map(lambda r: measure(r["url"].split("?")[0].removeprefix("/files/")), rows))
        for n, key in enumerate(("hue", "light")):
            pairs = [(r["traits"][key], g[n]) for r, g in zip(rows, got)]
            print(key, f"一致 {sum(a == b for a, b in pairs)}/{len(pairs)}", "判反", sum({a, b} in ({"warm", "cool"}, {"bright", "dark"}) for a, b in pairs))
        return
    samples, sketches, every = lib.samples(ROOT), lib.sketch_index(ROOT), lib.load_all(ROOT)
    todo = [(i, p) for i, a in every.items() if a["kind"] == "style" and (p := picture(i, samples, {i: lib.sketch(ROOT, a, sketches, samples)} if i not in samples else {}))]
    with ThreadPoolExecutor(6) as pool:
        got = list(pool.map(lambda x: measure(x[1]), todo))
    head = "# 按封面像素实测，不是看图判断。编号 冷暖 明暗 用的图。由 scripts/s34_tones.py 生成，换封面后重跑\n"
    OUT.write_text(head + "".join(f"{i} {h} {li} {p}\n" for (i, p), (h, li) in zip(todo, got)), encoding="utf-8")
    print(len(todo), {k: sum(g[0] == k for g in got) for k in ("warm", "cool", "mono", "many")}, {k: sum(g[1] == k for g in got) for k in ("bright", "dusk", "dark")})


if __name__ == "__main__":
    main()
