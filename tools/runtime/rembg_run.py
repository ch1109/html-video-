"""在 rembg 独立 venv 里以 `python -I` 运行（由 tools/matte.py 调用，勿直接 import）：批量抠图。
用法：rembg_run.py <模型名> <输入目录> <输出目录> [--alpha-matting]；只加载 U2NET_HOME 下已存在的本地模型。"""
import os
import sys
from pathlib import Path

model, src, dst = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
if not (Path(os.environ["U2NET_HOME"]) / f"{model}.onnx").is_file():
    sys.exit(f"本地模型 {model}.onnx 不存在")
from PIL import Image  # noqa: E402
from rembg import new_session, remove  # noqa: E402

session = new_session(model)
files = sorted(p for p in src.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"})
for i, p in enumerate(files, 1):
    out = remove(Image.open(p), session=session, alpha_matting="--alpha-matting" in sys.argv)
    out.save(dst / f"{p.stem}.png")
    if i % 25 == 0 or i == len(files):
        print(f"{i}/{len(files)}", flush=True)
