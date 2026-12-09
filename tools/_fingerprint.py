"""composition 指纹：检查报告记录它，门禁与渲染比对它，防止「检查后又改了工程」仍凭旧报告放行。"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

SKIP_DIRS = {".hyperframes", "node_modules", "__pycache__"}


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def alpha_salt(project: str | Path) -> bytes:
    """S12：透明项目把 delivery.alpha / previewBackground 计入指纹，切换透明后旧检查自然失效。
    非透明项目返回空串，原有项目的指纹保持不变。"""
    try:
        cfg = json.loads((Path(project) / "project.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return b""
    d = cfg.get("delivery") if isinstance(cfg, dict) else None
    if not isinstance(d, dict) or d.get("alpha") is not True:
        return b""
    return f"delivery.alpha\0true\0{d.get('previewBackground') or ''}\n".encode()


def composition_fingerprint(comp: str | Path) -> str:
    comp = Path(comp)
    h = hashlib.sha256()
    h.update(alpha_salt(comp.parent))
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
    h.update(alpha_salt(p))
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
    h.update(alpha_salt(project))
    if rdir.is_dir():
        for p in sorted(rdir.rglob("*")):
            rel = p.relative_to(rdir)
            if p.is_dir() or any(part in REMOTION_SKIP_DIRS or part.startswith(".") for part in rel.parts):
                continue
            h.update(rel.as_posix().encode() + b"\0" + file_sha256(p).encode() + b"\n")
    return "sha256:" + h.hexdigest()
