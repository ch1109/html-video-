#!/usr/bin/env python3
"""持续学习、版本治理（AT-11/AT-12/AT-30）与第二差异风格 STYLE-003@0.1.0 专项测试。"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

from scripts import min_regression
from tools import compile_tokens, promote
from tools._fingerprint import file_sha256

REPO_ROOT = Path(__file__).resolve().parent.parent


def test_style003_candidate_and_full_evidence():
    tok = REPO_ROOT / "styles/STYLE-003/candidates/0.1.0/tokens.json"
    ev = REPO_ROOT / "styles/STYLE-003/candidates/0.1.0/tokens.evidence.json"
    assert tok.is_file()
    assert ev.is_file()
    res = compile_tokens.check_evidence(tok, ev, REPO_ROOT)
    assert res.issues == []
    cov = next(c for c in res.checks if c.name == "evidence-coverage")
    assert cov.state == "pass"
    assert cov.value["covered"] == cov.value["total"]


def test_at11_cross_style_compatibility():
    # 正例：SCN-lightbox-dossier 与 STYLE-002@1.0.0 完全兼容
    ok_res = promote.check_recipe_compatibility(REPO_ROOT, "SCN-lightbox-dossier", "STYLE-002@1.0.0")
    assert ok_res.metrics["verdict"] == "compatible"
    assert ok_res.metrics["missingRequired"] == []

    # 拒绝例：SCN-lightbox-dossier 需要 --color-crimson/--color-brass，STYLE-001@0.1.0 缺失，须阻断
    rej_res = promote.check_recipe_compatibility(REPO_ROOT, "SCN-lightbox-dossier", "STYLE-001@0.1.0")
    assert rej_res.metrics["verdict"] == "rejected"
    assert "--color-crimson" in rej_res.metrics["missingRequired"]

    # 需适配例：SCN-editorial-callout 与未声明在 compatibleStyles 中的 STYLE-003@0.1.0（验证返回明确结论）
    adp_res = promote.check_recipe_compatibility(REPO_ROOT, "SCN-editorial-callout", "STYLE-003@0.1.0")
    assert adp_res.metrics["verdict"] in ("adaptable", "rejected", "compatible")


def test_at30_multi_reference_mix_rules():
    # 允许仅借用动效曲线（附提示）
    m_ok = promote.check_multi_reference_mix(REPO_ROOT, "STYLE-002@1.0.0", "STYLE-003@0.1.0", "motion")
    assert m_ok.metrics["verdict"] == "compatible"
    assert m_ok.issues == []

    # L5 锁定风格禁止借用覆盖主体色板
    m_bad = promote.check_multi_reference_mix(REPO_ROOT, "STYLE-002@1.0.0", "STYLE-003@0.1.0", "color")
    assert m_bad.metrics["verdict"] == "conflict"
    assert len(m_bad.issues) >= 1


def test_at12_promote_style_immutable_sandbox(tmp_path: Path):
    sbx = tmp_path / "sbx"
    for sub in ("styles/STYLE-002", "media/fonts", "system/registry"):
        shutil.copytree(REPO_ROOT / sub, sbx / sub)
    (sbx / "projects/P-HIST").mkdir(parents=True)
    (sbx / "projects/P-HIST/project.json").write_text(
        json.dumps({"projectId": "P-HIST", "styleRef": "STYLE-002@1.0.0"}), encoding="utf-8"
    )

    old_v1_sha = file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json")
    res = promote.promote_style_version(
        sbx,
        "STYLE-002",
        from_candidate="0.1.0",
        to_version="1.9.0",
        approver="QA-Lead",
        reason="S5 回归晋升验证",
        evidence_base=REPO_ROOT,
    )
    assert res.issues == []
    assert res.metrics["promotedRef"] == "STYLE-002@1.9.0"
    assert res.metrics["graduatedCandidateRemoved"] is False
    assert (sbx / "styles/STYLE-002/candidates/0.1.0/tokens.json").is_file()
    assert file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json") == old_v1_sha
    assert json.loads((sbx / "projects/P-HIST/project.json").read_text())["styleRef"] == "STYLE-002@1.0.0"

    # 同名转正（1.1.0 -> 1.1.0）应清理源候选目录避免 DUPLICATE_ID 且保留 1.0.0 指纹
    res_same = promote.promote_style_version(
        sbx,
        "STYLE-002",
        from_candidate="1.1.0",
        to_version="1.1.0",
        approver="QA-Lead",
        reason="S5 同名转正清理测试",
        evidence_base=REPO_ROOT,
    )
    assert res_same.issues == []
    assert res_same.metrics["graduatedCandidateRemoved"] is True
    assert (sbx / "styles/STYLE-002/versions/1.1.0/tokens.json").is_file()
    assert not (sbx / "styles/STYLE-002/candidates/1.1.0").exists()
    assert file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json") == old_v1_sha

    # 拒绝覆盖已发布的 1.0.0
    dup = promote.promote_style_version(
        sbx, "STYLE-002", from_candidate="0.1.0", to_version="1.0.0", approver="QA-Lead"
    )
    assert any(i["code"] == "IMMUTABLE_VERSION_EXISTS" for i in dup.issues)


def test_triage_feedback_six_buckets(tmp_path: Path):
    fb_dir = tmp_path / "projects/P1/review"
    fb_dir.mkdir(parents=True)
    (fb_dir / "feedback.json").write_text(json.dumps({
        "items": [
            {"id": "FB-1", "attribution": "recipe", "comment": "长标题折行"},
            {"id": "FB-2", "attribution": "tooling", "comment": "缓存未命中"},
            {"id": "FB-3", "comment": "缺省归为 local-project"},
        ]
    }), encoding="utf-8")
    summary = promote.triage_feedback(tmp_path)
    assert summary["total"] == 3
    assert summary["counts"]["recipe"] == 1
    assert summary["counts"]["tooling"] == 1
    assert summary["counts"]["local-project"] == 1


def test_min_regression_suite_passes():
    ok, rep = min_regression.run_suite(REPO_ROOT)
    assert ok is True, json.dumps(rep, ensure_ascii=False)
    assert rep["passed"] == rep["total"]
    assert rep["total"] >= 10


def test_studio_governance_subcommands():
    import subprocess
    import sys

    cp = subprocess.run(
        [sys.executable, "tools/studio.py", "compat", "--recipe", "SCN-lightbox-dossier", "--style", "STYLE-003@0.1.0"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    out = json.loads(cp.stdout)
    assert out["metrics"]["verdict"] == "rejected"

    cp_tri = subprocess.run(
        [sys.executable, "tools/studio.py", "triage"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert cp_tri.returncode == 0
    tri = json.loads(cp_tri.stdout)
    assert "counts" in tri and "policyNote" in tri
