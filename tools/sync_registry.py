#!/usr/bin/env python3
"""扫描 styles/、scenes/、media/ 生成 system/registry/index.json 与 media/catalog.json（PRD §4.2）。

只读源资产；检测重复 ID、失效路径、非法授权枚举。目录为空时输出空索引。
媒体来源：media/fonts/fonts.json 的 fonts[] 与 media/**/*.meta.json 单素材侧车。
用法：sync_registry.py [--root .]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Result  # noqa: E402

LICENSES = {"reference-only", "commercial-ok", "restricted", "unverified", "forbidden"}


def _read(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _rel(root: Path, p: Path) -> str:
    return p.relative_to(root).as_posix()


def sync(root: str | Path) -> tuple[Result, dict, dict]:
    root = Path(root)
    res = Result(tool="sync_registry")
    seen: dict[str, str] = {}

    def claim(ident: str, where: str) -> None:
        if ident in seen:
            res.add_issue("DUPLICATE_ID", f"ID 重复: {ident}（另见 {seen[ident]}）", location=where)
        else:
            seen[ident] = where

    styles = []
    for p in sorted(root.glob("styles/*/versions/*/tokens.json")) + sorted(root.glob("styles/*/candidates/*/tokens.json")):
        d = _read(p)
        if d is None:
            res.add_issue("JSON_INVALID", "无法解析", location=_rel(root, p))
            continue
        ref = f"{d.get('id')}@{d.get('version')}"
        claim(ref, _rel(root, p))
        styles.append({"ref": ref, "status": d.get("status"), "path": _rel(root, p.parent),
                       "candidate": "candidates" in p.parts,
                       "hasDesign": (p.parent / "design.md").exists()})
    recipes = []
    for p in sorted(root.glob("scenes/*/manifest.json")):
        d = _read(p)
        if d is None:
            res.add_issue("JSON_INVALID", "无法解析", location=_rel(root, p))
            continue
        ref = f"{d.get('id')}@{d.get('version')}"
        claim(ref, _rel(root, p))
        recipes.append({"ref": ref, "status": d.get("status"), "path": _rel(root, p.parent),
                        "motionLevel": d.get("motionLevel"), "semanticTags": d.get("semanticTags", []),
                        "previewRef": d.get("previewRef")})
    raw: list[tuple[dict, Path]] = []
    fonts = root / "media" / "fonts" / "fonts.json"
    if fonts.exists():
        raw += [({"type": "font", **f}, fonts) for f in (_read(fonts) or {}).get("fonts", [])]
    for p in sorted(root.glob("media/**/*.meta.json")):
        d = _read(p)
        if d is None:
            res.add_issue("JSON_INVALID", "媒体元数据无法解析", location=_rel(root, p))
            continue
        raw.append((d, p))
    assets = []
    for d, src in raw:
        where = _rel(root, src)
        claim(str(d.get("id")), where)
        if d.get("license") not in LICENSES:
            res.add_issue("INVALID_LICENSE", f"{d.get('id')} 授权值非法: {d.get('license')}", location=where)
        if not d.get("path") or not (root / d["path"]).exists():
            res.add_issue("PATH_MISSING", f"{d.get('id')} 文件不存在: {d.get('path')}", location=where)
        assets.append({k: d.get(k) for k in ("id", "type", "path", "license", "source", "sha256", "tags",
                                              "meta", "safeZones", "previewKeyframe", "notes") if k in d})
    index = {"generatedBy": "tools/sync_registry.py", "styles": styles, "recipes": recipes,
             "media": {"catalog": "media/catalog.json", "count": len(assets)}}
    catalog = {"generatedBy": "tools/sync_registry.py", "assets": assets}
    res.metrics.update(styles=len(styles), recipes=len(recipes), assets=len(assets))
    return res, index, catalog


def run(root: str | Path) -> Result:
    root = Path(root)
    res, index, catalog = sync(root)
    for rel, data in (("system/registry/index.json", index), ("media/catalog.json", catalog)):
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.artifacts.append(rel)
    _check_ops_manifest(root, res)
    res.nextAction = "修复列出的索引问题" if res.issues else "索引已更新"
    return res


def _check_ops_manifest(root: Path, res: Result) -> None:
    """S10：system/registry/ops.json 须与操作注册表一致（只在本仓库根目录检查；清单由 ops.py export 生成）。"""
    if root.resolve() != Path(__file__).resolve().parent.parent:
        return
    from tools import ops as ops_cli  # 延迟导入：注册表依赖工作台模块
    mf = root / "system" / "registry" / "ops.json"
    if not mf.is_file() or mf.read_text(encoding="utf-8") != ops_cli.manifest_text():
        res.add_issue("OPS_MANIFEST_STALE", "操作清单落后于 tools/ops_registry.py，请运行 tools/ops.py export",
                      location="system/registry/ops.json")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    return run(ap.parse_args(argv).root).emit()


if __name__ == "__main__":
    sys.exit(main())
