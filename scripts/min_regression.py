#!/usr/bin/env python3
"""PRD §14.2 最小回归测试集一键入口（覆盖 AT-11 / AT-12 / AT-30 / 配方与证据 / S4 基线）。

全部写入或模拟晋升动作均在 tempfile.TemporaryDirectory 沙箱内执行，绝不修改真实仓内资产。
用法：
  .venv/bin/python scripts/min_regression.py [--root .]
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

from tools import _recipe, benchmark_s4, compile_tokens, promote  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402


def run_suite(root: str | Path = ROOT) -> tuple[bool, dict[str, Any]]:
    root_p = Path(root).resolve()
    checks: list[dict[str, Any]] = []

    # 1. 风格证据覆盖检查（STYLE-001 基于 references/REF-001，STYLE-002/003 基于仓根）
    ev_failures: list[str] = []
    ev_checked = 0
    for tok in sorted(root_p.glob("styles/*/*/*/tokens.json")):
        ev = tok.parent / "tokens.evidence.json"
        if not ev.is_file():
            continue
        ev_checked += 1
        sid = tok.parent.parent.parent.name
        base_dir = (root_p / "references" / "REF-001") if sid == "STYLE-001" and (root_p / "references" / "REF-001").is_dir() else root_p
        res = compile_tokens.check_evidence(tok, ev, base_dir)
        if res.issues:
            ev_failures.append(f"{sid}@{tok.parent.name}: {len(res.issues)} issues")
    checks.append({
        "name": "styles_evidence",
        "ok": ev_checked >= 2 and not ev_failures,
        "detail": f"checked={ev_checked}, failures={ev_failures}",
    })

    # 2. 配方清单一键校验
    recipe_errs: list[str] = []
    recipe_dirs = sorted(p.parent for p in root_p.glob("scenes/*/manifest.json"))
    for d in recipe_dirs:
        recipe_errs.extend(_recipe.validate_manifest(d, root_p))
    checks.append({
        "name": "recipes_manifest",
        "ok": len(recipe_dirs) >= 7 and not recipe_errs,
        "detail": f"recipes={len(recipe_dirs)}, errors={recipe_errs}",
    })

    # 3. AT-11 跨风格兼容性校验（正例 + 拒绝例）
    c_ok = promote.check_recipe_compatibility(root_p, "SCN-lightbox-dossier", "STYLE-002@1.0.0").metrics
    c_rej = promote.check_recipe_compatibility(root_p, "SCN-lightbox-dossier", "STYLE-001@0.1.0").metrics
    at11_ok = c_ok.get("verdict") == "compatible" and c_rej.get("verdict") == "rejected"
    checks.append({
        "name": "at11_cross_style_compat",
        "ok": at11_ok,
        "detail": f"STYLE-002={c_ok.get('verdict')}, STYLE-001={c_rej.get('verdict')}(missing={c_rej.get('missingRequired')})",
    })

    # 4. AT-30 多参考借用规则冲突评估
    m_ok = promote.check_multi_reference_mix(root_p, "STYLE-002@1.0.0", "STYLE-003@0.1.0", "motion").metrics
    m_conf = promote.check_multi_reference_mix(root_p, "STYLE-002@1.0.0", "STYLE-003@0.1.0", "color").metrics
    at30_ok = m_ok.get("verdict") == "compatible" and m_conf.get("verdict") == "conflict"
    checks.append({
        "name": "at30_multi_ref_mix",
        "ok": at30_ok,
        "detail": f"motion={m_ok.get('verdict')}, color={m_conf.get('verdict')}",
    })

    # 5. AT-12 隔离沙箱风格版本晋升（历史版本与项目保持锁定不变）
    at12_ok = False
    at12_detail = ""
    with tempfile.TemporaryDirectory(prefix="min-reg-at12-") as tmp:
        sbx = Path(tmp)
        for sub in ("styles/STYLE-002", "media/fonts", "system/registry"):
            src = root_p / sub
            if src.exists():
                shutil.copytree(src, sbx / sub)
        (sbx / "projects/P-LOCK").mkdir(parents=True)
        (sbx / "projects/P-LOCK/project.json").write_text(
            json.dumps({"projectId": "P-LOCK", "styleRef": "STYLE-002@1.0.0"}), encoding="utf-8"
        )
        # 给候选 0.1.0 增加测试标注以便观测 Diff，同时校验 1.0.0 sha256 不变
        old_v1_sha = file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json")
        res_p = promote.promote_style_version(
            sbx,
            "STYLE-002",
            from_candidate="0.1.0",
            to_version="1.1.0",
            approver="regression-bot",
            reason="AT-12 沙箱版本晋升测试",
            evidence_base=root_p,
        )
        new_v1_sha = file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json")
        locked_proj = json.loads((sbx / "projects/P-LOCK/project.json").read_text(encoding="utf-8"))
        at12_ok = (
            not res_p.issues
            and old_v1_sha == new_v1_sha
            and (sbx / "styles/STYLE-002/versions/1.1.0/tokens.json").is_file()
            and locked_proj.get("styleRef") == "STYLE-002@1.0.0"
        )
        at12_detail = f"promoted={res_p.metrics.get('promotedRef')}, v1_preserved={old_v1_sha == new_v1_sha}"
    checks.append({"name": "at12_version_lock_sandbox", "ok": at12_ok, "detail": at12_detail})

    # 6. S4 效率基线采集只读校验
    bm = benchmark_s4.collect_benchmark(root_p)
    bm_ok = bm.get("summary", {}).get("projectCount", 0) >= 1
    checks.append({
        "name": "s4_benchmark_read",
        "ok": bm_ok,
        "detail": f"projects={bm.get('summary', {}).get('projectCount')}",
    })

    all_ok = all(c["ok"] for c in checks)
    return all_ok, {"ok": all_ok, "passed": sum(1 for c in checks if c["ok"]), "total": len(checks), "checks": checks}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=str(ROOT))
    args = ap.parse_args(argv)
    all_ok, report = run_suite(args.root)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
