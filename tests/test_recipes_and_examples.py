"""标准化配方包、STYLE-002 证据链与审美范例索引契约测试（S2-T6 / S3-T5）。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from scripts.validate_recipes import (  # noqa: E402
    _resolve_recipe_tokens,
    validate_golden_examples,
    validate_manifest,
    validate_params,
)
from tools import assemble  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools.compile_tokens import check_evidence, lint as lint_tokens, load_tokens  # noqa: E402
from tools.sync_registry import sync  # noqa: E402


EXPECTED_STYLE1_RECIPES = [
    "SCN-evidence-to-number",
    "SCN-graph-anchor",
    "SCN-keyword-label",
    "SCN-metaphor-meter",
    "SCN-person-card",
]
EXPECTED_STYLE2_RECIPES = [
    "SCN-lightbox-balance",
    "SCN-lightbox-broll",
    "SCN-lightbox-dossier",
    "SCN-lightbox-steps",
]
EXPECTED_CROSS_RECIPES = [
    "SCN-editorial-callout",
    "SCN-hybrid-broll-frame",
]
EXPECTED_RECIPES = sorted(EXPECTED_STYLE1_RECIPES + EXPECTED_STYLE2_RECIPES + EXPECTED_CROSS_RECIPES)


def test_all_recipes_manifests_and_boundary_examples():
    scene_names = {p.parent.name for p in ROOT.glob("scenes/*/manifest.json")}
    assert set(EXPECTED_RECIPES) <= scene_names
    for name in EXPECTED_RECIPES:
        assert validate_manifest(ROOT / "scenes" / name, ROOT) == []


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
    for name in EXPECTED_RECIPES:
        rdir = ROOT / "scenes" / name
        manifest = json.loads((rdir / "manifest.json").read_text(encoding="utf-8"))
        t = load_tokens(_resolve_recipe_tokens(manifest, ROOT))
        # lint_tokens 逐文件扫描 scene.html；只验证无色板/字号/字体错误（index.html 在装配时由宿主提供）
        res = lint_tokens(t, rdir)
        blocking = [
            i for i in res.issues
            if i.get("severity") == "blocking" and i.get("code") != "TOKEN_CSS_MISSING"
        ]
        assert blocking == [], f"{name} lint failed: {blocking}"


def test_style002_candidate_and_l5_release_evidence():
    cand_dir = ROOT / "styles/STYLE-002/candidates/0.1.0"
    ver_dir = ROOT / "styles/STYLE-002/versions/1.0.0"

    t_cand = load_tokens(cand_dir / "tokens.json")
    assert t_cand["status"] == "candidate"
    assert t_cand["rules"]["locked"] is False
    ev_cand = check_evidence(cand_dir / "tokens.json", cand_dir / "tokens.evidence.json", ROOT)
    assert ev_cand.issues == []
    assert ev_cand.checks[0].state == "pass"
    assert ev_cand.checks[0].value["covered"] == ev_cand.checks[0].value["total"]

    t_ver = load_tokens(ver_dir / "tokens.json")
    assert t_ver["version"] == "1.0.0"
    assert t_ver["status"] == "approved"
    assert t_ver["rules"]["locked"] is True
    assert (ver_dir / "design.md").is_file()
    assert (ver_dir / "tokens.css").is_file()
    ev_ver = check_evidence(ver_dir / "tokens.json", ver_dir / "tokens.evidence.json", ROOT)
    assert ev_ver.issues == []
    assert ev_ver.checks[0].state == "pass"
    assert ev_ver.checks[0].value["covered"] == ev_ver.checks[0].value["total"]


def test_at17_style002_recipes_assemble_without_source_edits(tmp_path: Path):
    """AT-17：不修改共享配方源码，仅替换文案参数与合法商业素材完成参数化装配。"""
    src_hashes = {
        name: file_sha256(ROOT / "scenes" / name / "scene.html")
        for name in EXPECTED_STYLE2_RECIPES
    }
    bg_art = ROOT / "projects/PROJECT-M3-DIRECTOR/assets/art/bg-lighttable.png"
    assert bg_art.is_file()

    proj = tmp_path / "PROJECT-AT17-S2"
    (proj / "plan").mkdir(parents=True)
    (proj / "assets").mkdir(parents=True)
    (proj / "assets/assets.json").write_text(
        json.dumps({
            "assets": [{
                "id": "AST-BG-LIGHTTABLE",
                "provider": "local",
                "license": "commercial-ok",
                "path": "projects/PROJECT-M3-DIRECTOR/assets/art/bg-lighttable.png",
                "sha256": file_sha256(bg_art),
            }]
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (proj / "project.json").write_text(
        json.dumps({
            "projectId": "PROJECT-AT17-S2",
            "status": "created",
            "tokensPath": "styles/STYLE-002/versions/1.0.0/tokens.json",
            "delivery": {"width": 1080, "height": 1920, "fps": 30},
            "commercial": True,
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (proj / "plan/storyboard.json").write_text(
        json.dumps({
            "fps": 30,
            "scenes": [
                {
                    "sceneId": "SC01",
                    "recipeRef": "SCN-lightbox-dossier@0.1.0",
                    "params": {
                        "caseCode": "CASE-AT17-01",
                        "headline": "替换文案审查焦点",
                        "highlightMetric": "100%",
                        "subnote": "在不改源码前提下注入自定义暗房底图与参数",
                        "holdSec": 1.5,
                        "mediaAsset": str(bg_art),
                        "beamAngleDeg": -3,
                        "exitDirection": "left",
                    },
                    "shots": [{
                        "shotId": "S001",
                        "startFrame": 0,
                        "endFrameExclusive": 120,
                        "displayMode": "evidence",
                        "assetEdits": [{"assetId": "AST-BG-LIGHTTABLE", "audio": "mute"}],
                    }],
                },
                {
                    "sceneId": "SC02",
                    "recipeRef": "SCN-lightbox-balance@0.1.0",
                    "params": {
                        "sectionTag": "实操对比结论",
                        "leftTitle": "表面数字",
                        "leftValue": "0%",
                        "rightTitle": "实际约束",
                        "rightValue": "全核查",
                        "verdictText": "以实质穿透与成本测算为准",
                        "tiltDeg": 11,
                        "holdSec": 1.6,
                        "mediaAsset": str(bg_art),
                    },
                    "shots": [{
                        "shotId": "S002",
                        "startFrame": 120,
                        "endFrameExclusive": 240,
                        "displayMode": "motion",
                        "assetEdits": [{"assetId": "AST-BG-LIGHTTABLE", "audio": "mute"}],
                    }],
                },
            ],
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    res = assemble.assemble_project(proj, root=ROOT)
    assert res.issues == []
    assert res.to_dict()["status"] == "pass"
    assert (proj / "composition/compositions/SC01.html").is_file()
    assert (proj / "composition/compositions/SC02.html").is_file()
    assert "替换文案审查焦点" in (proj / "composition/params/SC01.js").read_text(encoding="utf-8")
    assert "以实质穿透与成本测算为准" in (proj / "composition/params/SC02.js").read_text(encoding="utf-8")

    # 装配产物须通过 STYLE-002 tokens lint 且共享配方源码零改动
    lint_res = lint_tokens(load_tokens(ROOT / "styles/STYLE-002/versions/1.0.0/tokens.json"), proj / "composition")
    assert [i for i in lint_res.issues if i.get("severity") == "blocking"] == []
    for name, before_hash in src_hashes.items():
        assert file_sha256(ROOT / "scenes" / name / "scene.html") == before_hash


def test_golden_examples_index_and_approval_guard():
    index_path = ROOT / "golden-examples/index.json"
    errors = validate_golden_examples(index_path, ROOT)
    assert errors == [], f"golden-examples validation errors: {errors}"
    data = json.loads(index_path.read_text(encoding="utf-8"))
    by_id = {ex["id"]: ex for ex in data["examples"]}
    assert len(by_id) >= 9
    # S2 历史基线 GEX-001..006 未经重新审批前保持 unapproved；S3/S5 已批准 GEX-007..009 须附真实 approval
    for gid in (f"GEX-00{i}" for i in range(1, 7)):
        assert by_id[gid]["status"] != "approved"
        assert by_id[gid]["approval"] is None
    for gid in ("GEX-007", "GEX-008", "GEX-009"):
        assert by_id[gid]["status"] == "approved"
        assert by_id[gid]["approval"] and by_id[gid]["approval"].get("approvedBy") == "user"


def test_sync_registry_collects_all_recipes_and_styles():
    res, index, _catalog = sync(ROOT)
    assert res.issues == []
    assert res.metrics["styles"] >= 3
    assert res.metrics["recipes"] >= 7
    assert res.metrics["assets"] >= 6
    style_refs = {s["ref"] for s in index["styles"]}
    assert {"STYLE-001@0.1.0", "STYLE-002@0.1.0", "STYLE-002@1.0.0"} <= style_refs
    refs = {r["ref"] for r in index["recipes"]}
    assert {f"{name}@0.1.0" for name in EXPECTED_RECIPES} <= refs
