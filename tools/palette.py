#!/usr/bin/env python3
"""S8-E4 参考帧色板提取（colorthief + culori，断网沙箱运行）。

从一组图片（参考片关键帧、项目素材截图等）自动给出全片主色候选，附 OKLCH，可与某个风格 tokens 色板逐色比对。
结果只是**候选证据**：小面积强调色可能漏掉，照片色可能混入，须人工判断，不得直接写入已批准风格。

用法：
  .venv/bin/python tools/palette.py --images references/REF-001/keyframes [--tokens styles/STYLE-001/.../tokens.json] [--out x.json]
  参考片流程内：ref_analyze.py --ref references/REF-001 --steps palette   → analysis/palette.json
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "tools" / "palette_extract.mjs"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
DEFAULTS = {"colors": 6, "merge": 0.04, "top": 12, "hit": 0.05}
HEX_LEN = 7  # "#RRGGBB"


def versions() -> dict[str, str]:
    """实际安装的依赖版本（写进产物 inputs，版本变化即缓存失效）。"""
    out = {}
    for pkg in ("colorthief", "culori"):
        try:
            out[pkg] = json.loads((ROOT / "node_modules" / pkg / "package.json").read_text(encoding="utf-8"))["version"]
        except (OSError, json.JSONDecodeError, KeyError):
            out[pkg] = "missing"
    return out


def collect_images(src: Path) -> list[Path]:
    if src.is_file():
        return [src] if src.suffix.lower() in IMAGE_EXT else []
    return sorted(p for p in src.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXT)


def tokens_palette(tokens: Path) -> dict[str, str]:
    """tokens.json 的 color.palette（名称 → #RRGGBB）；非 6 位十六进制的条目跳过。"""
    pal = json.loads(tokens.read_text(encoding="utf-8")).get("color", {}).get("palette", {})
    return {k: v.upper() for k, v in pal.items() if isinstance(v, str) and v.startswith("#") and len(v) == HEX_LEN}


def extract(images: list[Path], *, target: dict[str, str] | None = None, timeout: int = 600,
            **params: float) -> dict[str, Any]:
    """在断网沙箱内运行 palette_extract.mjs；失败抛 lt.ToolError。"""
    node = shutil.which("node")
    if not node:
        raise lt.ToolError("TOOL_MISSING", "未找到 node")
    if versions()["colorthief"] == "missing" or versions()["culori"] == "missing":
        raise lt.ToolError("TOOL_MISSING", "colorthief / culori 未安装：在仓库根目录执行 npm ci --ignore-scripts")
    if not images:
        raise lt.ToolError("NO_INPUT", "没有可用的输入图片（jpg/png/webp）")
    opts = {**DEFAULTS, **params}
    cmd = [node, str(SCRIPT)]
    for k, v in opts.items():
        cmd += [f"--{k}", f"{v:g}"]
    with tempfile.TemporaryDirectory() as td:
        if target:
            tp = Path(td) / "target.json"
            tp.write_text(json.dumps(target), encoding="utf-8")
            cmd += ["--target", str(tp)]
        cp = lt.run([*cmd, *(str(p.resolve()) for p in images)], cwd=ROOT, timeout=timeout)
    if cp.returncode != 0:
        raise lt.ToolError("PALETTE_FAILED", f"取色失败：{lt.tail(cp)}")
    data = json.loads(cp.stdout)
    data["params"] = opts
    data["versions"] = versions()
    return data


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", required=True, help="图片目录或单张图片")
    ap.add_argument("--tokens", help="风格 tokens.json：与其 color.palette 逐色比对")
    ap.add_argument("--out", help="写出 JSON 的路径（默认只打印）")
    for k, v in DEFAULTS.items():
        ap.add_argument(f"--{k}", type=type(v), default=v)
    a = ap.parse_args(argv)
    res = Result(tool="palette")
    try:
        target = tokens_palette(Path(a.tokens)) if a.tokens else None
        data = extract(collect_images(Path(a.images)), target=target,
                       **{k: getattr(a, k) for k in DEFAULTS})
    except (lt.ToolError, OSError, json.JSONDecodeError) as exc:
        res.add_issue(getattr(exc, "code", "PALETTE_FAILED"), str(exc), location=a.images)
        return res.emit()
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.artifacts.append(a.out)
    res.metrics.update(frames=data["frames"], colors=[c["hex"] for c in data["colors"]],
                       **({"matched": f"{data['matched']}/{data['total']}"} if target else {}))
    res.nextAction = "色板仅为候选证据：人工剔除照片/肤色等非风格色后，再写入风格候选的 tokens.evidence.json"
    return res.emit()


if __name__ == "__main__":
    raise SystemExit(main())
