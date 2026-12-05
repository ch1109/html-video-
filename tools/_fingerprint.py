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
