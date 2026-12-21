#!/usr/bin/env python3
"""标准化场景配方包与审美范例校验工具（S2-T6 / S3-T1）。

纯函数校验逻辑已抽离至 tools._recipe 供 assemble.py 共用；本脚本负责 CLI 与 `--check-hf` 模式
（为每个配方的 short/long 边界样例装配临时工程运行 compile_tokens.lint 与 HyperFrames check）。

用法：
  .venv/bin/python scripts/validate_recipes.py [--check-hf]
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import _hf  # noqa: E402
from tools._recipe import (  # noqa: E402,F401
    ALLOWED_EXAMPLE_STATUS,
    ALLOWED_MODES,
    ALLOWED_RECIPE_STATUS,
    REQUIRED_GEX_KEYS,
    REQUIRED_MANIFEST_KEYS,
    read_json as _read_json,
    validate_golden_examples,
    validate_manifest,
    validate_params,
)
from tools.compile_tokens import build as build_tokens, lint as lint_tokens, load_tokens  # noqa: E402


def _resolve_recipe_tokens(manifest: dict[str, Any], root: Path) -> Path:
    """按 manifest.compatibleStyles 解析首选兼容风格的 tokens.json（优先正式版 L5，其次候选版）。"""
    for ref in manifest.get("compatibleStyles") or []:
        if "@" in str(ref):
            sid, ver = str(ref).split("@", 1)
            for bucket in ("versions", "candidates"):
                cand = root / "styles" / sid / bucket / ver / "tokens.json"
                if cand.is_file():
                    return cand
    return root / "styles/STYLE-001/candidates/0.1.0/tokens.json"


def check_recipe_boundary_hf(recipe_dir: Path, example_name: str, root: Path = ROOT) -> dict[str, Any]:
    """装配临时独立测试工程并运行 tokens lint + HyperFrames check。"""
    manifest = _read_json(recipe_dir / "manifest.json")
    params = _read_json(recipe_dir / "examples" / example_name)
    tokens_path = _resolve_recipe_tokens(manifest, root)
    kit_dir = tokens_path.parent / "kit"
    has_kit = kit_dir.is_dir()
    gsap_src = root / "projects/PROJECT-S0-SMOKE/composition/assets/vendor/gsap-3.15.0.min.js"

    tokens_obj = load_tokens(tokens_path)
    canvas = tokens_obj.get("canvas") or {}
    cw = int(canvas.get("width") or 1080)
    ch = int(canvas.get("height") or 1920)
    cfps = float(canvas.get("fps") or 30)

    dur_frames = int((manifest.get("durationFrames") or {}).get("max", 120))
    dur_sec = f"{dur_frames / cfps:.3f}".rstrip("0").rstrip(".")
    if "." not in dur_sec:
        dur_sec += ".0"

    with tempfile.TemporaryDirectory(prefix=f"recipe-{recipe_dir.name}-") as tmp:
        comp = Path(tmp) / "composition"
        (comp / "compositions").mkdir(parents=True)
        (comp / "assets/vendor").mkdir(parents=True)

        build_tokens(tokens_path, comp)
        shutil.copy2(gsap_src, comp / "assets/vendor/gsap-3.15.0.min.js")
        kit_css_tag = ""
        kit_js_tags = ""
        if manifest.get("id") == "SCN-style-plate":
            from tools import style_plates
            style_plates.attach(comp, tokens_path.parent, "动效试样")
            shutil.move(comp / "style/plate.js", comp / "assets/plate.js")
            shutil.rmtree(comp / "style")
            kit_js_tags = '\n    <script src="assets/plate.js"></script>'
        if has_kit:
            (comp / "kit").mkdir()
            for fn in ("kit.css", "kit.js", "art.js", "grain.png"):
                if (kit_dir / fn).is_file():
                    shutil.copy2(kit_dir / fn, comp / "kit" / fn)
            kit_css_tag = '\n    <link rel="stylesheet" href="kit/kit.css" />'
            kit_js_tags = '\n    <script src="kit/kit.js"></script>\n    <script src="kit/art.js"></script>'

        (comp / "timing.js").write_text(
            f"window.TIMING = {json.dumps({'fps': int(cfps), 'totalFrames': dur_frames, 'cues': {}, 'shots': {'S001': [0, dur_frames]}}, ensure_ascii=False)};\n",
            encoding="utf-8",
        )
        (comp / "params.js").write_text(
            f"window.RECIPE_PARAMS = {json.dumps(params, ensure_ascii=False)};\n",
            encoding="utf-8",
        )
        (comp / "index.html").write_text(
            f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={cw}, height={ch}" />
    <link rel="stylesheet" href="tokens.css" />{kit_css_tag}
    <script src="assets/vendor/gsap-3.15.0.min.js"></script>
    <script src="tokens.js"></script>
    <script src="timing.js"></script>
    <script src="params.js"></script>{kit_js_tags}
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: var(--canvas-w); height: var(--canvas-h); overflow: hidden; background: var(--bg-color); }}
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="{dur_sec}" data-width="{cw}" data-height="{ch}">
      <div id="sc01" data-composition-id="sc01" data-composition-src="compositions/sc01.html"
           data-start="0" data-duration="{dur_sec}" data-track-index="1" data-width="{cw}" data-height="{ch}"></div>
    </div>
    <script>window.__timelines["main"] = gsap.timeline({{ paused: true }});</script>
  </body>
</html>
""",
            encoding="utf-8",
        )
        shutil.copy2(recipe_dir / manifest["entry"], comp / "compositions/sc01.html")

        lint_res = lint_tokens(load_tokens(tokens_path), comp)
        lint_errors = [i for i in lint_res.issues if i.get("severity") == "blocking"]

        cp = _hf.run(["check", "--json", "--safe-zone=off"], cwd=comp, timeout=180)
        try:
            hf_rep = json.loads(cp.stdout) if cp.stdout.strip() else {}
        except json.JSONDecodeError:
            hf_rep = {}
        blocking: list[dict[str, Any]] = []
        if not hf_rep or hf_rep.get("browserSkipped"):
            blocking.append({"section": "runtime", "code": "HF_PARSE_FAIL", "message": (cp.stderr or cp.stdout)[-300:]})
        for sec in ("lint", "runtime", "layout", "contrast"):
            for item in (hf_rep.get(sec) or {}).get("findings", []):
                if item.get("severity") == "error":
                    blocking.append({
                        "section": sec,
                        "code": item.get("code"),
                        "location": item.get("selector"),
                        "message": item.get("message"),
                    })
        return {
            "recipe": recipe_dir.name,
            "example": example_name,
            "tokensLintErrors": len(lint_errors),
            "hfExit": cp.returncode,
            "hfBlocking": blocking,
            "ok": len(lint_errors) == 0 and len(blocking) == 0 and cp.returncode in (0, 1),
        }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check-hf", action="store_true", help="对 5 配方 short/long 边界执行离线 hyperframes check")
    args = ap.parse_args(argv)

    scene_dirs = sorted(p.parent for p in ROOT.glob("scenes/*/manifest.json"))
    scene_dirs += sorted(p.parent for p in ROOT.glob("scenes/*/candidates/*/manifest.json"))
    scene_dirs += sorted(p.parent for p in ROOT.glob("scenes/*/versions/*/manifest.json"))  # S11-T2.4 归档版本（只读，校验 sha256）
    all_errors: list[str] = []
    for d in scene_dirs:
        all_errors.extend(validate_manifest(d, ROOT))

    gex_path = ROOT / "golden-examples/index.json"
    if gex_path.exists():
        all_errors.extend(validate_golden_examples(gex_path, ROOT))

    if all_errors:
        print(json.dumps({"status": "fail", "schemaErrors": all_errors}, ensure_ascii=False, indent=2))
        return 1

    results: list[dict[str, Any]] = []
    if args.check_hf:
        for d in scene_dirs:
            for ex_name in ("short.json", "long.json"):
                res = check_recipe_boundary_hf(d, ex_name, ROOT)
                results.append(res)
                if not res["ok"]:
                    all_errors.append(f"{d.name}/{ex_name}: {res}")

    print(json.dumps({
        "status": "pass" if not all_errors else "fail",
        "recipesChecked": len(scene_dirs),
        "boundaryCases": results,
        "errors": all_errors,
    }, ensure_ascii=False, indent=2))
    return 0 if not all_errors else 1


if __name__ == "__main__":
    sys.exit(main())
