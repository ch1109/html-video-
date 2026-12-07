"""composition 指纹：检查报告记录它，门禁与渲染比对它，防止「检查后又改了工程」仍凭旧报告放行。"""
from __future__ import annotations

import hashlib
from pathlib import Path

SKIP_DIRS = {".hyperframes", "node_modules", "__pycache__"}


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def composition_fingerprint(comp: str | Path) -> str:
    comp = Path(comp)
    h = hashlib.sha256()
    for p in sorted(comp.rglob("*")):
        rel = p.relative_to(comp)
        if p.is_dir() or any(part in SKIP_DIRS or part.startswith(".") for part in rel.parts):
            continue
        h.update(rel.as_posix().encode() + b"\0" + file_sha256(p).encode() + b"\n")
    return "sha256:" + h.hexdigest()


def director_fingerprint(project: str | Path) -> str:
    """html-director 工程指纹：覆盖 output_video.html、STYLE_PACK/tokens.css 与本地非 vendor 资产。"""
    p = Path(project)
    h = hashlib.sha256()
    targets: list[tuple[str, Path]] = []
    for name in ("output_video.html", "STYLE_PACK.md", "tokens.css"):
        f = p / name
        if f.is_file():
            targets.append((name, f))
    assets_dir = p / "assets"
    if assets_dir.is_dir():
        for f in sorted(assets_dir.rglob("*")):
            rel = f.relative_to(p)
            if f.is_dir() or "vendor" in rel.parts or any(part in SKIP_DIRS or part.startswith(".") for part in rel.parts):
                continue
            targets.append((rel.as_posix(), f))
    for label, f in sorted(targets, key=lambda x: x[0]):
        h.update(label.encode() + b"\0" + file_sha256(f).encode() + b"\n")
    return "sha256:" + h.hexdigest()


REMOTION_SKIP_DIRS = SKIP_DIRS | {"out"}


def remotion_fingerprint(project: str | Path) -> str:
    """Remotion 工程指纹（S7）：覆盖 remotion/ 下的源码、生成物（generated/）、public/ 素材与配置；
    跳过 node_modules（webpack 缓存）、out/（Studio/临时输出）与隐藏文件。"""
    rdir = Path(project) / "remotion"
    h = hashlib.sha256()
    if rdir.is_dir():
        for p in sorted(rdir.rglob("*")):
            rel = p.relative_to(rdir)
            if p.is_dir() or any(part in REMOTION_SKIP_DIRS or part.startswith(".") for part in rel.parts):
                continue
            h.update(rel.as_posix().encode() + b"\0" + file_sha256(p).encode() + b"\n")
    return "sha256:" + h.hexdigest()
