"""S8-J3 动效库按项目声明复制（HTML 引擎用）。

project.json 写 `"vendorLibs": ["three", "three-quarks", ...]`，`studio.py libs` 与 hyperframes assemble 把声明的库
（来自仓库 package.json 精确锁定的 node_modules，绝不走 CDN）复制到 `<资产根>/assets/vendor/<lib>/`，并写
`assets/vendor/importmap.json`（ESM 裸模块名 → 相对路径）与 `vendor-libs.json`（版本、sha256）。
不声明 vendorLibs 的项目零变化。Remotion 项目直接 import npm 包，不需要复制。
"""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NM = ROOT / "node_modules"

# id → npm 包、(源文件, 目标文件) 列表、import map、依赖、许可。源路径相对 node_modules（seeded 相对仓库根）。
LIBS: dict[str, dict] = {
    "matter-js": {"package": "matter-js", "files": [("matter-js/build/matter.min.js", "matter.min.js")],
                  "imports": {}, "requires": [], "license": "MIT"},
    "three": {"package": "three", "files": [("three/build/three.module.js", "three.module.js"),
                                            ("three/build/three.core.js", "three.core.js")],
              "imports": {"three": "three.module.js"}, "requires": [], "license": "MIT"},
    "quarks-core": {"package": "quarks.core", "files": [("quarks.core/dist/quarks.core.esm.js", "quarks.core.esm.js")],
                    "imports": {"quarks.core": "quarks.core.esm.js"}, "requires": [], "license": "MIT"},
    "three-quarks": {"package": "three.quarks", "files": [("three.quarks/dist/three.quarks.esm.js", "three.quarks.esm.js")],
                     "imports": {"three.quarks": "three.quarks.esm.js"}, "requires": ["three", "quarks-core"], "license": "MIT"},
    "postprocessing": {"package": "postprocessing", "files": [("postprocessing/build/index.js", "index.js")],
                       "imports": {"postprocessing": "index.js"}, "requires": ["three"], "license": "Zlib"},
    "lottie": {"package": "lottie-web", "files": [("lottie-web/build/player/lottie.min.js", "lottie.min.js")],
               "imports": {}, "requires": [], "license": "MIT", "global": "lottie"},
    "tweakpane": {"package": "tweakpane", "files": [("tweakpane/dist/tweakpane.min.js", "tweakpane.min.js")],
                  "imports": {"tweakpane": "tweakpane.min.js"}, "requires": [], "license": "MIT",
                  "note": "仅预览调参用；导出时不得依赖面板状态"},
    "seeded": {"package": None, "files": [("@repo/tools/runtime/seeded.js", "seeded.js")],
               "imports": {"seeded": "seeded.js"}, "requires": [], "license": "本仓库"},
}


class UnknownLib(ValueError):
    pass


def _src(rel: str) -> Path:
    return ROOT / rel.removeprefix("@repo/") if rel.startswith("@repo/") else NM / rel


def version(lib: str) -> str:
    pkg = LIBS[lib]["package"]
    if pkg is None:
        return "repo"
    return json.loads((NM / pkg / "package.json").read_text(encoding="utf-8"))["version"]


def resolve(names: list[str]) -> list[str]:
    """声明的库加上依赖，按依赖在前排序；未知库报错。"""
    out: list[str] = []

    def add(n: str) -> None:
        if n not in LIBS:
            raise UnknownLib(n)
        for d in LIBS[n]["requires"]:
            add(d)
        if n not in out:
            out.append(n)

    for n in names:
        add(n)
    return out


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def plan(names: list[str]) -> dict:
    """期望的复制结果（不写文件）：{lib: {version, files: {目标相对路径: sha256}}} 与 import map。"""
    libs, imports = {}, {}
    for lib in resolve(names):
        spec = LIBS[lib]
        files = {}
        for src, dst in spec["files"]:
            sp = _src(src)
            if not sp.is_file():
                raise FileNotFoundError(f"{lib}: 缺少 {sp}（先 npm ci）")
            files[f"{lib}/{dst}"] = sha256(sp)
        libs[lib] = {"version": version(lib), "license": spec["license"], "files": files}
        imports.update({k: f"./assets/vendor/{lib}/{v}" for k, v in spec["imports"].items()})
    return {"libs": libs, "importmap": {"imports": imports}}


def install(names: list[str], asset_root: Path) -> dict:
    """复制到 <asset_root>/assets/vendor/，写 importmap.json 与 vendor-libs.json；返回 plan。"""
    want = plan(names)
    vend = asset_root / "assets" / "vendor"
    for lib in want["libs"]:
        for src, dst in LIBS[lib]["files"]:
            out = vend / lib / dst
            out.parent.mkdir(parents=True, exist_ok=True)
            if not out.is_file() or sha256(out) != want["libs"][lib]["files"][f"{lib}/{dst}"]:
                shutil.copyfile(_src(src), out)
    vend.mkdir(parents=True, exist_ok=True)
    (vend / "importmap.json").write_text(json.dumps(want["importmap"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (vend / "vendor-libs.json").write_text(json.dumps(want["libs"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return want


def stale(names: list[str], asset_root: Path) -> list[str]:
    """已声明但缺失或与锁定版本不一致的文件（相对 assets/vendor/）。"""
    vend = asset_root / "assets" / "vendor"
    bad = []
    for lib, info in plan(names)["libs"].items():
        for rel, digest in info["files"].items():
            p = vend / rel
            if not p.is_file() or sha256(p) != digest:
                bad.append(rel)
    return bad


def importmap_tag(names: list[str]) -> str:
    """供页面 <head> 粘贴的 import map 标签（必须出现在任何 type=module 脚本之前）。"""
    return '<script type="importmap">' + json.dumps(plan(names)["importmap"], ensure_ascii=False) + "</script>"
