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
    """html-director 工程指纹：覆盖 output_video.html、STYLE_PACK/tokens.css、本地非 vendor 资产，
    以及 composition/（导演 HTML 从这里引用 tokens.css、字体、GSAP 与配音混音）、
    plan/storyboard.json（S14：分镜决定导演渲染时长与截图时刻）。"""
    return _director_fingerprint(Path(project), with_composition=True, with_storyboard=True)


def director_fingerprint_pre_s14(project: str | Path) -> str:
    """2026-12-10 之前的导演指纹（含 composition/、不含 storyboard），只用于认可旧记录。"""
    return _director_fingerprint(Path(project), with_composition=True, with_storyboard=False)


def director_fingerprint_legacy(project: str | Path) -> str:
    """2026-12-09 之前的导演指纹（不含 composition/），只用于认可旧记录。"""
    return _director_fingerprint(Path(project), with_composition=False, with_storyboard=False)


def director_fingerprint_matches(project: str | Path, recorded: str | None) -> bool:
    """记录的指纹是否与当前导演工程一致。旧算法记下的值按旧算法比对：保持原有强度，
    已导出版本不会因升级算法全部变成「过期」；新渲染的版本用新算法。两种算法的值不会相同。"""
    if not recorded:
        return False
    return recorded in (director_fingerprint(project), director_fingerprint_pre_s14(project),
                        director_fingerprint_legacy(project))


def _director_fingerprint(p: Path, *, with_composition: bool, with_storyboard: bool) -> str:
    h = hashlib.sha256()
    h.update(alpha_salt(p))
    targets: list[tuple[str, Path]] = []
    for name in ("output_video.html", "STYLE_PACK.md", "tokens.css", "style/plate.js"):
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
    comp_dir = p / "composition"
    if with_composition and comp_dir.is_dir():
        for f in sorted(comp_dir.rglob("*")):
            rel = f.relative_to(p)
            if f.is_dir() or any(part in SKIP_DIRS or part.startswith(".") for part in rel.parts):
                continue
            targets.append((rel.as_posix(), f))
    sb = p / "plan" / "storyboard.json"
    if with_storyboard and sb.is_file():
        targets.append(("plan/storyboard.json", sb))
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
