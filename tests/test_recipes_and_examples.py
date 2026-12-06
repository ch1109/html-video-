"""S2-T6 首批标准化配方包与审美范例索引契约测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from scripts.validate_recipes import (  # noqa: E402
    validate_golden_examples,
    validate_manifest,
    validate_params,
)
from tools.compile_tokens import lint as lint_tokens, load_tokens  # noqa: E402
from tools.sync_registry import sync  # noqa: E402


EXPECTED_RECIPES = [
    "SCN-evidence-to-number",
    "SCN-graph-anchor",
    "SCN-keyword-label",
    "SCN-metaphor-meter",
    "SCN-person-card",
]


def test_five_recipes_manifests_and_boundary_examples():
    scene_dirs = sorted(p.parent for p in ROOT.glob("scenes/*/manifest.json"))
    assert [d.name for d in scene_dirs] == EXPECTED_RECIPES
    for d in scene_dirs:
        assert validate_manifest(d, ROOT) == []


def test_recipe_params_schema_rejects_invalid_and_oversized():
    kw_schema = json.loads((ROOT / "scenes/SCN-keyword-label/manifest.json").read_text())["paramsSchema"]
    # 超长 8 字标签 (> maxLength=7) 必被拦截
    errs = validate_params({"labelText": "超出七个字符标签", "position": "upper", "holdSec": 1.2}, kw_schema)
    assert any("maxLength" in e for e in errs)
    # 过短可读时长 (< minimum=1.0) 必被拦截
    errs_hold = validate_params({"labelText": "穿透监管", "position": "upper", "holdSec": 0.5}, kw_schema)
    assert any("minimum" in e for e in errs_hold)
    # 未知字段 (additionalProperties=false) 必被拦截
    errs_extra = validate_params({"labelText": "穿透监管", "position": "upper", "holdSec": 1.2, "rogue": 1}, kw_schema)
    assert any("rogue" in e for e in errs_extra)


def test_recipe_scenes_pass_tokens_lint():
    t = load_tokens(ROOT / "styles/STYLE-001/candidates/0.1.0/tokens.json")
    for name in EXPECTED_RECIPES:
        # lint_tokens 逐文件扫描 scene.html；只验证无色板/字号/字体错误（index.html 在装配时由宿主提供）
        res = lint_tokens(t, ROOT / "scenes" / name)
        blocking = [
            i for i in res.issues
            if i.get("severity") == "blocking" and i.get("code") != "TOKEN_CSS_MISSING"
        ]
        assert blocking == [], f"{name} lint failed: {blocking}"


def test_golden_examples_index_and_approval_guard():
    index_path = ROOT / "golden-examples/index.json"
    errors = validate_golden_examples(index_path, ROOT)
    assert errors == [], f"golden-examples validation errors: {errors}"
    data = json.loads(index_path.read_text(encoding="utf-8"))
    assert len(data["examples"]) == 6
    # 用户未批准前严禁将任何范例设为 approved
    for ex in data["examples"]:
        assert ex["status"] != "approved"
        assert ex["approval"] is None


def test_sync_registry_collects_all_five_recipes():
    res, index, _catalog = sync(ROOT)
    assert res.issues == []
    assert res.metrics["styles"] >= 2
    assert res.metrics["recipes"] == 5
    assert res.metrics["assets"] == 6
    refs = sorted(r["ref"] for r in index["recipes"])
    assert refs == [f"{name}@0.1.0" for name in EXPECTED_RECIPES]
