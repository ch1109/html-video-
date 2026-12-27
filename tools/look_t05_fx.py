#!/usr/bin/env python3
"""确定性程序化 T05 前后对照图生成器（Phase 3）。

纯 Python（NumPy + SciPy + ffmpeg），零 Pillow 依赖；固定种子、零主体整体位移、
输出前后双图 100% 同宽高像素对齐，双次运行输出字节 SHA256 完全一致。

用法：
    .venv/bin/python tools/look_t05_fx.py --list
    .venv/bin/python tools/look_t05_fx.py --preset s027_vhs --input in.webp --out-before b.png --out-after a.png
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from typing import Any, Callable

import numpy as np
from scipy.ndimage import gaussian_filter


def _decode_rgb(path: Path) -> tuple[np.ndarray, int, int]:
    """用 ffprobe + ffmpeg 将任意图片解码为 (H, W, 3) float32 [0, 1]。"""
    if not path.is_file():
        raise FileNotFoundError(f"找不到底图：{path}")
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    w, h = map(int, probe.split("x"))
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    ).stdout
    arr = np.frombuffer(raw, dtype=np.uint8).reshape((h, w, 3)).astype(np.float32) / 255.0
    return arr, w, h


def _encode_rgb(arr: np.ndarray, path: Path) -> None:
    """将 (H, W, 3) float32 [0, 1] 无损确定性写出为 PNG 或 lossless WebP。"""
    h, w, _ = arr.shape
    u8 = np.clip(np.rint(arr * 255.0), 0, 255).astype(np.uint8)
    path.parent.mkdir(parents=True, exist_ok=True)
    ext = path.suffix.lower()
    if ext == ".webp":
        codec = ["-c:v", "libwebp", "-lossless", "1", "-compression_level", "4", "-q:v", "100"]
    else:
        codec = ["-c:v", "png", "-compression_level", "6", "-pred", "mixed"]
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-i", "-", "-frames:v", "1", *codec, str(path)],
        input=u8.tobytes(), capture_output=True, check=True,
    )


def _luma(rgb: np.ndarray) -> np.ndarray:
    return 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]


def _vignette(h: int, w: int, strength: float = 0.45) -> np.ndarray:
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ny = (yy / max(h - 1, 1) - 0.5) * 2.0
    nx = (xx / max(w - 1, 1) - 0.5) * 2.0
    r2 = nx * nx + ny * ny
    return np.clip(1.0 - strength * (r2 ** 1.25), 0.15, 1.0)[..., None]


def _fx_s027_vhs(img: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """VHS 模拟磁带：轻度水平色度偏移、扫描线、磁带颗粒与柔和暗角，主体轮廓零位移。"""
    h, w, _ = img.shape
    out = img.copy()
    # 色度水平错位（仅 R/B 通道微移，亮度主轮廓锁稳）
    shift = max(2, int(round(w * 0.003)))
    out[..., 0] = 0.72 * img[..., 0] + 0.28 * np.roll(img[..., 0], shift, axis=1)
    out[..., 2] = 0.72 * img[..., 2] + 0.28 * np.roll(img[..., 2], -shift, axis=1)
    # 微微柔化模拟低带宽 + 暖绿磁带底偏
    soft = np.stack([gaussian_filter(out[..., c], sigma=(0.3, 1.0)) for c in range(3)], axis=-1)
    out = 0.45 * out + 0.55 * soft
    out = np.clip(out * np.array([1.02, 0.99, 1.05], dtype=np.float32) + np.array([0.02, 0.025, 0.035], dtype=np.float32), 0.0, 1.0)
    # 水平扫描线
    scan = (1.0 - 0.08 * (np.arange(h) % 2)).astype(np.float32)[:, None, None]
    out *= scan
    # 底部细微跟踪条纹
    band_y = int(h * 0.93)
    noise = rng.normal(0.0, 0.028, size=(h, w, 1)).astype(np.float32)
    out = np.clip(out + noise, 0.0, 1.0)
    if band_y < h:
        out[band_y:min(h, band_y + 10)] = np.clip(out[band_y:min(h, band_y + 10)] * 0.85 + rng.uniform(0.0, 0.22, size=(min(h, band_y + 10) - band_y, w, 1)).astype(np.float32), 0.0, 1.0)
    return out * _vignette(h, w, 0.28)


def _fx_s028_silent_film(img: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """默片胶片：高对比银盐暖褐黑白、强暗角、细垂直划痕与稀疏胶片尘点。"""
    h, w, _ = img.shape
    y = _luma(img)
    # S 曲线增强反差
    y = np.clip(0.5 + 1.38 * (y - 0.47), 0.0, 1.0)
    y = np.power(y, 1.08)
    # 轻微暖银灰调
    out = np.stack([y * 1.03, y * 0.99, y * 0.89], axis=-1)
    # 固定种子银盐颗粒
    grain = rng.normal(0.0, 0.032, size=(h, w, 1)).astype(np.float32)
    out = np.clip(out + grain, 0.0, 1.0)
    # 3 条极细垂直胶片划痕
    for _ in range(3):
        x = int(rng.integers(int(w * 0.12), int(w * 0.88)))
        y0 = int(rng.integers(0, int(h * 0.25)))
        y1 = int(rng.integers(int(h * 0.7), h))
        out[y0:y1, x:min(w, x + 1)] = np.clip(out[y0:y1, x:min(w, x + 1)] + 0.34, 0.0, 1.0)
    return np.clip(out * _vignette(h, w, 0.62), 0.0, 1.0)


def _fx_s088_glitch(img: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """数字信号故障：局部细窄切片微错位与局部 RGB 通道分离，保留整体主体轮廓。"""
    h, w, _ = img.shape
    out = img.copy()
    # 轻微全局 RGB 边缘色散
    dx = max(2, int(round(w * 0.004)))
    out[..., 0] = 0.62 * img[..., 0] + 0.38 * np.roll(img[..., 0], dx, axis=1)
    out[..., 2] = 0.62 * img[..., 2] + 0.38 * np.roll(img[..., 2], -dx, axis=1)
    # 8 条窄横向故障条带（仅占少量高度，主体结构高度保留）
    for _ in range(8):
        bh = int(rng.integers(max(4, h // 90), max(10, h // 32)))
        y0 = int(rng.integers(0, max(1, h - bh)))
        shift = int(rng.integers(-max(8, w // 45), max(9, w // 45)))
        band = np.roll(out[y0:y0 + bh], shift, axis=1)
        band[..., 0] = np.roll(band[..., 0], dx, axis=1)
        out[y0:y0 + bh] = np.clip(band * 1.04, 0.0, 1.0)
    # 少量青品扫描线
    for row in rng.integers(0, h, size=max(6, h // 60)):
        out[int(row)] = np.clip(out[int(row)] * 0.8 + np.array([0.08, 0.22, 0.24], dtype=np.float32), 0.0, 1.0)
    return np.clip(out, 0.0, 1.0)


def _fx_s190_darkroom_split(img: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """暗房分屏影调：高对比银盐冷高光与深黑暗部，左侧窄区保留低反差暗房试条对照。"""
    h, w, _ = img.shape
    y = _luma(img)
    # 暗房印相：暗部扎实、高光微冷银
    hi = np.clip(0.5 + 1.48 * (y - 0.48), 0.0, 1.0)
    dark = np.stack([hi * 0.94, hi * 0.98, hi * 1.05], axis=-1)
    # 左 36% 为柔和未加反差试条
    split_x = int(w * 0.36)
    soft = np.clip(0.52 + 0.72 * (y - 0.50), 0.0, 1.0)
    left = np.stack([soft * 1.04, soft * 0.97, soft * 0.88], axis=-1)
    out = dark.copy()
    out[:, :split_x] = left[:, :split_x]
    # 细白暗房分界线
    out[:, max(0, split_x - 1):min(w, split_x + 2)] = 0.92
    grain = rng.normal(0.0, 0.014, size=(h, w, 1)).astype(np.float32)
    return np.clip(out + grain, 0.0, 1.0)


def _fx_s212_thermal(img: np.ndarray, _rng: np.random.Generator) -> np.ndarray:
    """热成像伪彩：保留主体边界梯度，按亮度映射为深蓝紫→品红→橙黄→白热色阶。"""
    y = np.clip(gaussian_filter(_luma(img), sigma=0.6), 0.0, 1.0)
    stops = np.array([0.0, 0.25, 0.50, 0.78, 1.0], dtype=np.float32)
    colors = np.array([
        [0.05, 0.04, 0.26],  # 低温深蓝紫
        [0.36, 0.06, 0.54],  # 紫
        [0.82, 0.16, 0.36],  # 品红暖红
        [0.98, 0.62, 0.10],  # 橙黄
        [0.99, 0.97, 0.78],  # 高温白热
    ], dtype=np.float32)
    out = np.stack([np.interp(y, stops, colors[:, c]) for c in range(3)], axis=-1)
    return np.clip(out, 0.0, 1.0)


def _validate_geom(cx: float | None = None, cy: float | None = None, rx: float | None = None, ry: float | None = None) -> dict[str, float]:
    """校验并填充默认几何参数（默认值与历史硬编码完全一致，零回归）。"""
    g = {
        "cx": 0.5 if cx is None else float(cx),
        "cy": 0.5 if cy is None else float(cy),
        "rx": 0.34 if rx is None else float(rx),
        "ry": 0.40 if ry is None else float(ry),
    }
    if not (0.0 <= g["cx"] <= 1.0 and 0.0 <= g["cy"] <= 1.0):
        raise ValueError(f"几何中心须在 [0, 1] 范围内：cx={g['cx']}, cy={g['cy']}")
    if not (g["rx"] > 0.0 and g["ry"] > 0.0):
        raise ValueError(f"几何半径须大于 0：rx={g['rx']}, ry={g['ry']}")
    return g


def _fx_e011_local_develop(
    img: np.ndarray,
    _rng: np.random.Generator,
    *,
    cx: float = 0.5,
    cy: float = 0.5,
    rx: float = 0.34,
    ry: float = 0.40,
) -> np.ndarray:
    """局部显影：中心椭圆形区域饱和锐利显影，外围退回低反差淡冷底纸态。"""
    h, w, _ = img.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt(((xx / max(w - 1, 1) - cx) / rx) ** 2 + ((yy / max(h - 1, 1) - cy) / ry) ** 2)
    mask = np.clip(1.0 - (dist - 0.65) / 0.65, 0.0, 1.0)
    mask = (mask * mask * (3.0 - 2.0 * mask))[..., None]
    y = _luma(img)[..., None]
    muted = np.clip(y * 0.55 + np.array([0.36, 0.37, 0.40], dtype=np.float32), 0.0, 1.0)
    sharp = np.clip(0.5 + 1.18 * (img - 0.5), 0.0, 1.0)
    return np.clip(muted * (1.0 - mask) + sharp * mask, 0.0, 1.0)


def _fx_n130_blue_hour(img: np.ndarray, _rng: np.random.Generator) -> np.ndarray:
    """蓝调时刻：阴影与中灰统一推向暮蓝青色，亮部灯火保留柔和暖琥珀光晕。"""
    y = _luma(img)[..., None]
    cool = np.clip(img * np.array([0.56, 0.72, 1.12], dtype=np.float32) + np.array([-0.02, 0.01, 0.08], dtype=np.float32), 0.0, 1.0)
    # 高光区域保留暖琥珀光感
    hi = np.clip((y - 0.62) / 0.32, 0.0, 1.0)
    hi_soft = gaussian_filter(hi[..., 0], sigma=max(1.0, img.shape[1] * 0.008))[..., None]
    warm = np.clip(img * np.array([1.15, 0.96, 0.76], dtype=np.float32) + np.array([0.08, 0.03, -0.02], dtype=np.float32), 0.0, 1.0)
    out = cool * (1.0 - hi_soft * 0.78) + warm * (hi_soft * 0.78)
    return np.clip(out * 0.94, 0.0, 1.0)


PRESETS: dict[str, tuple[str, int, Callable[[np.ndarray, np.random.Generator], np.ndarray]]] = {
    "s027_vhs": ("VHS 模拟磁带（色度微偏、扫描线与颗粒）", 2701, _fx_s027_vhs),
    "s028_silent_film": ("默片胶片（高反差银盐黑白、暗角与竖划痕）", 2802, _fx_s028_silent_film),
    "s088_glitch": ("数字信号故障（局部微错位切片与色偏）", 8803, _fx_s088_glitch),
    "s190_darkroom_split": ("暗房分屏影调（左侧试条 vs 右侧高反差冷银）", 1904, _fx_s190_darkroom_split),
    "s212_thermal": ("热成像伪彩（蓝紫低温至白热高温映射）", 2125, _fx_s212_thermal),
    "e011_local_develop": ("局部显影（中心高饱和锐利、外围淡冷底纸）", 1106, _fx_e011_local_develop),
    "n130_blue_hour": ("蓝调时刻（深蓝青暮色压暗、暖灯留光晕）", 1307, _fx_n130_blue_hour),
}


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _grad_mag(gray: np.ndarray) -> np.ndarray:
    gy, gx = np.gradient(gray)
    return np.hypot(gx, gy)


def check_pair(before_path: Path, after_path: Path) -> dict[str, Any]:
    """校验前后双图同尺寸、像素差异显著、结构边缘高度相关（零整体平移）。"""
    b, bw, bh = _decode_rgb(before_path)
    a, aw, ah = _decode_rgb(after_path)
    same_size = (bw == aw) and (bh == ah)
    if not same_size:
        return {"ok": False, "sameSize": False, "beforeSize": [bw, bh], "afterSize": [aw, ah], "meanAbsDiff": 0.0, "edgeCorr": 0.0}
    diff = float(np.mean(np.abs(a - b)) * 255.0)
    gb = _grad_mag(_luma(b)).ravel()
    ga = _grad_mag(_luma(a)).ravel()
    std_b, std_a = float(np.std(gb)), float(np.std(ga))
    corr = float(np.corrcoef(gb, ga)[0, 1]) if std_b > 1e-6 and std_a > 1e-6 else 0.0
    ok = same_size and diff >= 3.0 and corr >= 0.55
    return {
        "ok": ok,
        "sameSize": same_size,
        "size": [bw, bh],
        "meanAbsDiff": round(diff, 3),
        "edgeCorr": round(corr, 4),
    }


def render_pair(
    preset: str,
    input_path: Path,
    out_before: Path,
    out_after: Path,
    *,
    cx: float | None = None,
    cy: float | None = None,
    rx: float | None = None,
    ry: float | None = None,
) -> dict[str, Any]:
    if preset not in PRESETS:
        raise ValueError(f"未知预设：{preset}（可选：{', '.join(PRESETS)}）")
    desc, seed, fn = PRESETS[preset]
    has_geom = any(v is not None for v in (cx, cy, rx, ry))
    geom = _validate_geom(cx, cy, rx, ry) if has_geom else None
    src, w, h = _decode_rgb(input_path)
    rng = np.random.default_rng(seed)
    if preset == "e011_local_develop" and geom is not None:
        after = _fx_e011_local_develop(src, rng, **geom)
    else:
        after = fn(src, rng)
    _encode_rgb(src, out_before)
    _encode_rgb(after, out_after)
    metrics = check_pair(out_before, out_after)
    return {
        "preset": preset,
        "desc": desc,
        "size": [w, h],
        **({"geom": geom} if preset == "e011_local_develop" and geom is not None else {}),
        "shaBefore": _sha256(out_before),
        "shaAfter": _sha256(out_after),
        **metrics,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="确定性 T05 前后对照图生成器")
    ap.add_argument("--list", action="store_true", help="列出内置预设")
    ap.add_argument("--preset", default="", help="预设名")
    ap.add_argument("--input", default="", help="源底图路径")
    ap.add_argument("--out-before", default="", help="输出 before 图路径")
    ap.add_argument("--out-after", default="", help="输出 after 图路径")
    ap.add_argument("--cx", type=float, default=None, help="可选椭圆中心 X（0–1，默认 0.5）")
    ap.add_argument("--cy", type=float, default=None, help="可选椭圆中心 Y（0–1，默认 0.5）")
    ap.add_argument("--rx", type=float, default=None, help="可选椭圆半径 X（>0，默认 0.34）")
    ap.add_argument("--ry", type=float, default=None, help="可选椭圆半径 Y（>0，默认 0.40）")
    args = ap.parse_args(argv)
    if args.list:
        for name, (desc, seed, _) in PRESETS.items():
            print(f"{name}\tseed={seed}\t{desc}")
        return 0
    if not (args.preset and args.input and args.out_before and args.out_after):
        ap.error("请提供 --preset / --input / --out-before / --out-after，或使用 --list")
    res = render_pair(
        args.preset, Path(args.input), Path(args.out_before), Path(args.out_after),
        cx=args.cx, cy=args.cy, rx=args.rx, ry=args.ry,
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
