#!/usr/bin/env python3
"""标准化场景配方包与审美范例校验工具（S2-T6）。

提供纯函数契约校验（供 pytest 导入）与 `--check-hf` 模式（为每个配方的 short/long 边界样例
装配临时工程运行 compile_tokens.lint 与 HyperFrames check 布局/对比度/运行时检查）。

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
from tools.compile_tokens import build as build_tokens, lint as lint_tokens, load_tokens  # noqa: E402

ALLOWED_RECIPE_STATUS = {"draft", "validated", "approved"}
ALLOWED_EXAMPLE_STATUS = {"draft", "validated", "approved"}
ALLOWED_MODES = {
    "reference-only",
    "study",
    "migration-faithful",
    "migration-evolve",
    "original",
}
REQUIRED_MANIFEST_KEYS = {
    "id",
    "version",
    "status",
    "motionLevel",
    "capabilityKind",
    "semanticTags",
    "compatibleStyles",
    "aspectRatios",
    "durationFrames",
    "entry",
    "paramsSchema",
    "output",
    "previewRef",
}
REQUIRED_GEX_KEYS = {
    "id",
    "status",
    "styleRef",
    "semanticTags",
    "displayMode",
    "referenceRef",
    "timeRange",
    "previewRef",
    "processFrames",
    "visualReason",
    "recipeRefs",
    "params",
    "applicability",
    "counterexample",
    "approval",
}


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_params(params: Any, schema: dict[str, Any], prefix: str = "params") -> list[str]:
    """按 JSON Schema 子集校验配方参数（类型、枚举、长度、数值范围、附加字段、嵌套数组）。"""
    errors: list[str] = []
    expected_type = schema.get("type")

    if expected_type == "object":
        if not isinstance(params, dict):
            return [f"{prefix}: 应为 object"]
        for req in schema.get("required", []):
            if req not in params:
                errors.append(f"{prefix}.{req}: 缺少必填字段")
        props = schema.get("properties", {})
        if schema.get("additionalProperties") is False:
            for key in params:
                if key not in props:
                    errors.append(f"{prefix}.{key}: 不允许的未定义字段")
        for key, val in params.items():
            if key in props:
                errors.extend(validate_params(val, props[key], f"{prefix}.{key}"))
        return errors

    if expected_type == "array":
        if not isinstance(params, list):
            return [f"{prefix}: 应为 array"]
        if "minItems" in schema and len(params) < schema["minItems"]:
            errors.append(f"{prefix}: 长度 {len(params)} < minItems({schema['minItems']})")
        if "maxItems" in schema and len(params) > schema["maxItems"]:
            errors.append(f"{prefix}: 长度 {len(params)} > maxItems({schema['maxItems']})")
        item_schema = schema.get("items")
        if isinstance(item_schema, dict):
            for idx, item in enumerate(params):
                errors.extend(validate_params(item, item_schema, f"{prefix}[{idx}]"))
        return errors

    if expected_type == "string":
        if not isinstance(params, str):
            return [f"{prefix}: 应为 string"]
        if "minLength" in schema and len(params) < schema["minLength"]:
            errors.append(f"{prefix}: 长度 {len(params)} < minLength({schema['minLength']})")
        if "maxLength" in schema and len(params) > schema["maxLength"]:
            errors.append(f"{prefix}: 长度 {len(params)} > maxLength({schema['maxLength']})")
    elif expected_type == "integer":
        if isinstance(params, bool) or not isinstance(params, int):
            return [f"{prefix}: 应为 integer"]
        if "minimum" in schema and params < schema["minimum"]:
            errors.append(f"{prefix}: {params} < minimum({schema['minimum']})")
        if "maximum" in schema and params > schema["maximum"]:
            errors.append(f"{prefix}: {params} > maximum({schema['maximum']})")
    elif expected_type == "number":
        if isinstance(params, bool) or not isinstance(params, (int, float)):
            return [f"{prefix}: 应为 number"]
        if "minimum" in schema and params < schema["minimum"]:
            errors.append(f"{prefix}: {params} < minimum({schema['minimum']})")
        if "maximum" in schema and params > schema["maximum"]:
            errors.append(f"{prefix}: {params} > maximum({schema['maximum']})")
    elif expected_type == "boolean":
        if not isinstance(params, bool):
            return [f"{prefix}: 应为 boolean"]

    if "enum" in schema and params not in schema["enum"]:
        errors.append(f"{prefix}: 值 {params!r} 不在枚举 {schema['enum']} 内")
    return errors


def validate_manifest(recipe_dir: Path, root: Path = ROOT) -> list[str]:
    """校验单个 scenes/<SCN-id>/ 配方包的清单契约、入口、文档及边界样例。"""
    errors: list[str] = []
    manifest_path = recipe_dir / "manifest.json"
    if not manifest_path.exists():
        return [f"{recipe_dir.name}: 缺少 manifest.json"]
    try:
        manifest = _read_json(manifest_path)
    except (OSError, json.JSONDecodeError) as exc:
        return [f"{recipe_dir.name}: manifest.json 解析失败 ({exc})"]

    missing = sorted(REQUIRED_MANIFEST_KEYS - set(manifest.keys()))
    if missing:
        errors.append(f"{recipe_dir.name}: 缺少必填键 {missing}")
    if manifest.get("id") != recipe_dir.name:
        errors.append(f"{recipe_dir.name}: id ({manifest.get('id')}) 应与目录名一致")
    if manifest.get("status") not in ALLOWED_RECIPE_STATUS:
        errors.append(f"{recipe_dir.name}: 非法 status {manifest.get('status')}")

    entry = recipe_dir / str(manifest.get("entry", ""))
    if not entry.exists():
        errors.append(f"{recipe_dir.name}: 入口文件不存在 {entry.name}")
    if not (recipe_dir / "README.md").exists():
        errors.append(f"{recipe_dir.name}: 缺少 README.md")

    prev = manifest.get("previewRef")
    if not prev or not (root / str(prev)).exists():
        errors.append(f"{recipe_dir.name}: previewRef 路径不存在 ({prev})")

    schema = manifest.get("paramsSchema") or {}
    for ex_name in ("short.json", "long.json"):
        ex_path = recipe_dir / "examples" / ex_name
        if not ex_path.exists():
            errors.append(f"{recipe_dir.name}: 缺少边界样例 examples/{ex_name}")
            continue
        try:
            ex_data = _read_json(ex_path)
            errors.extend(validate_params(ex_data, schema, prefix=f"{recipe_dir.name}/{ex_name}"))
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"{recipe_dir.name}/examples/{ex_name}: JSON 无效 ({exc})")
    return errors


def validate_golden_examples(index_path: Path, root: Path = ROOT) -> list[str]:
    """校验 golden-examples/index.json 字段规范、真实路径引用与防伪造审批守卫。"""
    errors: list[str] = []
    if not index_path.exists():
        return [f"缺少 {index_path}"]
    try:
        data = _read_json(index_path)
    except (OSError, json.JSONDecodeError) as exc:
        return [f"golden-examples/index.json 解析失败 ({exc})"]

    examples = data.get("examples")
    if not isinstance(examples, list) or not examples:
        return ["golden-examples/index.json: examples[] 不能为空"]

    seen_ids: set[str] = set()
    for ex in examples:
        ex_id = str(ex.get("id", "<unknown>"))
        if ex_id in seen_ids:
            errors.append(f"{ex_id}: 范例 ID 重复")
        seen_ids.add(ex_id)
        missing = sorted(REQUIRED_GEX_KEYS - set(ex.keys()))
        if missing:
            errors.append(f"{ex_id}: 缺少字段 {missing}")
        if ex.get("status") not in ALLOWED_EXAMPLE_STATUS:
            errors.append(f"{ex_id}: 非法 status {ex.get('status')}")
        if ex.get("status") == "approved" and not ex.get("approval"):
            errors.append(f"{ex_id}: 无真实 approval 时禁止标记为 approved")
        if ex.get("category") and ex.get("category") not in ALLOWED_MODES:
            errors.append(f"{ex_id}: 非法 category {ex.get('category')}")

        for path_key in ("referenceRef", "previewRef", "processFrames"):
            val = ex.get(path_key)
            if val and not (root / str(val)).exists():
                errors.append(f"{ex_id}: {path_key} 路径不存在 ({val})")

        for rref in ex.get("recipeRefs") or []:
            rid = str(rref).split("@")[0]
            if not (root / "scenes" / rid / "manifest.json").exists():
                errors.append(f"{ex_id}: recipeRef {rref} 在 scenes/ 中不存在")
    return errors


def check_recipe_boundary_hf(recipe_dir: Path, example_name: str, root: Path = ROOT) -> dict[str, Any]:
    """装配临时独立测试工程并运行 tokens lint + HyperFrames check。"""
    manifest = _read_json(recipe_dir / "manifest.json")
    params = _read_json(recipe_dir / "examples" / example_name)
    tokens_path = root / "styles/STYLE-001/candidates/0.1.0/tokens.json"
    kit_dir = root / "styles/STYLE-001/candidates/0.1.0/kit"
    gsap_src = root / "projects/PROJECT-S0-SMOKE/composition/assets/vendor/gsap-3.15.0.min.js"

    dur_frames = int((manifest.get("durationFrames") or {}).get("max", 120))
    dur_sec = f"{dur_frames / 30.0:.3f}".rstrip("0").rstrip(".")
    if "." not in dur_sec:
        dur_sec += ".0"

    with tempfile.TemporaryDirectory(prefix=f"recipe-{recipe_dir.name}-") as tmp:
        comp = Path(tmp) / "composition"
        (comp / "compositions").mkdir(parents=True)
        (comp / "kit").mkdir()
        (comp / "assets/vendor").mkdir(parents=True)

        build_tokens(tokens_path, comp)
        shutil.copy2(gsap_src, comp / "assets/vendor/gsap-3.15.0.min.js")
        for fn in ("kit.css", "kit.js", "art.js", "grain.png"):
            shutil.copy2(kit_dir / fn, comp / "kit" / fn)

        (comp / "timing.js").write_text(
            f"window.TIMING = {json.dumps({'fps': 30, 'totalFrames': dur_frames, 'cues': {}, 'shots': {'S001': [0, dur_frames]}} , ensure_ascii=False)};\n",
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
    <meta name="viewport" content="width=1080, height=1920" />
    <link rel="stylesheet" href="tokens.css" />
    <link rel="stylesheet" href="kit/kit.css" />
    <script src="assets/vendor/gsap-3.15.0.min.js"></script>
    <script src="tokens.js"></script>
    <script src="timing.js"></script>
    <script src="params.js"></script>
    <script src="kit/kit.js"></script>
    <script src="kit/art.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: var(--canvas-w); height: var(--canvas-h); overflow: hidden; background: var(--bg-color); }}
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="{dur_sec}" data-width="1080" data-height="1920">
      <div id="sc01" data-composition-id="sc01" data-composition-src="compositions/sc01.html"
           data-start="0" data-duration="{dur_sec}" data-track-index="1" data-width="1080" data-height="1920"></div>
    </div>
    <script>window.__timelines["main"] = gsap.timeline({{ paused: true }});</script>
  </body>
</html>
""",
            encoding="utf-8",
        )
        shutil.copy2(recipe_dir / manifest["entry"], comp / "compositions/sc01.html")

        lint_res = lint_tokens(load_tokens(tokens_path), comp)
        lint_errors = [i for i in lint_res.issues if i.severity == "blocking"]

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
                    blocking.append({"section": sec, "code": item.get("code"), "location": item.get("selector"), "message": item.get("message")})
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
