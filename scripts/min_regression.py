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

from tools import _recipe, assemble, asset_acquire, benchmark_s4, compile_tokens, media_ingest, promote  # noqa: E402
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
            to_version="1.9.0",
            approver="regression-bot",
            reason="AT-12 沙箱版本晋升测试",
            evidence_base=root_p,
        )
        new_v1_sha = file_sha256(sbx / "styles/STYLE-002/versions/1.0.0/tokens.json")
        locked_proj = json.loads((sbx / "projects/P-LOCK/project.json").read_text(encoding="utf-8"))
        at12_ok = (
            not res_p.issues
            and old_v1_sha == new_v1_sha
            and (sbx / "styles/STYLE-002/versions/1.9.0/tokens.json").is_file()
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

    # 7. AT-11 assemble 主链路跨风格硬拦截（沙箱）
    at11_asm_ok = False
    at11_asm_detail = ""
    with tempfile.TemporaryDirectory(prefix="min-reg-asm-") as tmp:
        sbx = Path(tmp)
        for sub in ("styles/STYLE-003", "scenes/SCN-lightbox-dossier", "media/fonts"):
            src = root_p / sub
            if src.exists():
                shutil.copytree(src, sbx / sub)
        pdir = sbx / "projects" / "P-BAD-MIX"
        (pdir / "plan").mkdir(parents=True)
        (pdir / "assets").mkdir(parents=True)
        (pdir / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
        (pdir / "project.json").write_text(json.dumps({
            "projectId": "P-BAD-MIX",
            "styleRef": "STYLE-003@0.1.0",
            "tokensPath": "styles/STYLE-003/candidates/0.1.0/tokens.json",
            "delivery": {"width": 1920, "height": 1080, "fps": 30},
        }), encoding="utf-8")
        ex = json.loads((sbx / "scenes/SCN-lightbox-dossier/examples/short.json").read_text(encoding="utf-8"))
        # 切换为 16:9 与不兼容风格，确认 assemble 先拦截或报错，不产半成品 index.html
        (pdir / "plan/storyboard.json").write_text(json.dumps({
            "fps": 30,
            "scenes": [{
                "sceneId": "SC01",
                "recipeRef": "SCN-lightbox-dossier@0.1.0",
                "params": ex,
                "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 120, "displayMode": "evidence"}],
            }],
        }), encoding="utf-8")
        ares = assemble.assemble_project(pdir, root=sbx)
        codes = [i["code"] for i in ares.issues]
        at11_asm_ok = "RECIPE_STYLE_INCOMPATIBLE" in codes and not (pdir / "composition/index.html").exists()
        at11_asm_detail = f"issues={codes}"
    checks.append({"name": "at11_assemble_hard_block", "ok": at11_asm_ok, "detail": at11_asm_detail})

    # 8. AT-27 非口播 16:9 光学工程规范只读校验
    optics_dirs = [p for p in ("PROJECT-S5-OPTICS-DEMO", "PROJECT-S5-OPTICS-FULL") if (root_p / "projects" / p / "project.json").is_file()]
    at27_ok = False
    at27_details: list[str] = []
    for pname in optics_dirs:
        pcfg = json.loads((root_p / "projects" / pname / "project.json").read_text(encoding="utf-8"))
        d = pcfg.get("delivery") or {}
        if pcfg.get("timingDriver") == "music" and (d.get("width"), d.get("height")) == (1920, 1080):
            at27_ok = True
            at27_details.append(f"{pname}:music@1920x1080")
    checks.append({"name": "at27_non_speech_16x9_optics", "ok": at27_ok, "detail": ", ".join(at27_details) or "missing"})

    # 9. P1 离线生视频阻断与本地同义词语义检索
    p1_ok = False
    p1_detail = ""
    with tempfile.TemporaryDirectory(prefix="min-reg-p1-") as tmp:
        sbx = Path(tmp)
        pdir = sbx / "projects/P-VG"
        pdir.mkdir(parents=True)
        (pdir / "project.json").write_text(json.dumps({
            "projectId": "P-VG",
            "permissions": {"paidGeneration": False},
            "budget": {"maxExternalSpend": 0.0, "maxRetryPerTransientFailure": 1},
        }), encoding="utf-8")
        vgres = asset_acquire.acquire(
            {"provider": "video-generation", "prompt": "laser bench", "durationSec": 3.0, "license": "commercial-ok"},
            project=pdir,
            root=sbx,
            asset_id="AST-VG-TEST",
        )
        cat = root_p / "media/catalog.json"
        syn_hits = media_ingest.search_local_catalog(cat, keywords=["桌面"]) if cat.is_file() else []
        p1_ok = vgres.status == "blocked" and any(i["code"] == "PERMISSION_DENIED" for i in vgres.issues) and len(syn_hits) >= 1
        p1_detail = f"vg_status={vgres.status}, syn_hits={len(syn_hits)}"
    checks.append({"name": "p1_offline_video_gen_and_semantic_search", "ok": p1_ok, "detail": p1_detail})

    # 10. P0 统一装配兼容 STYLE-001 kit/ 与多幕 .SC01 隔离
    kit_ok = False
    kit_detail = ""
    with tempfile.TemporaryDirectory(prefix="min-reg-kit-") as tmp:
        pdir = Path(tmp) / "P-KIT"
        (pdir / "plan").mkdir(parents=True)
        (pdir / "assets").mkdir(parents=True)
        (pdir / "style").mkdir(parents=True)
        shutil.copy2(root_p / "styles/STYLE-001/candidates/0.1.0/tokens.json", pdir / "style/tokens.json")
        (pdir / "project.json").write_text(json.dumps({
            "projectId": "P-KIT",
            "commercial": False,
            "styleRef": "STYLE-001@0.1.0",
            "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none"},
        }), encoding="utf-8")
        (pdir / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
        ex1 = json.loads((root_p / "scenes/SCN-keyword-label/examples/short.json").read_text(encoding="utf-8"))
        ex2 = json.loads((root_p / "scenes/SCN-editorial-callout/examples/short.json").read_text(encoding="utf-8"))
        (pdir / "plan/storyboard.json").write_text(json.dumps({
            "fps": 30,
            "scenes": [
                {"sceneId": "SC01", "recipeRef": "SCN-keyword-label@0.1.0", "params": ex1, "shots": [{"shotId": "S1", "startFrame": 0, "endFrameExclusive": 60}]},
                {"sceneId": "SC02", "recipeRef": "SCN-editorial-callout@0.1.0", "params": ex2, "shots": [{"shotId": "S2", "startFrame": 60, "endFrameExclusive": 120}]},
            ],
        }, ensure_ascii=False), encoding="utf-8")
        ares = assemble.assemble_project(pdir, root=root_p)
        sc02_txt = (pdir / "composition/compositions/SC02.html").read_text(encoding="utf-8") if (pdir / "composition/compositions/SC02.html").is_file() else ""
        sc02_isolated = "RECIPE_PARAMS['SC02']" in sc02_txt
        kit_exists = (pdir / "composition/kit/kit.js").is_file()
        kit_ok = kit_exists and sc02_isolated and ares.final_status() in ("pass", "needs-review")
        kit_detail = f"kit={kit_exists}, sc02_isolated={sc02_isolated}"
    checks.append({"name": "p0_assemble_kit_and_sc01_scope", "ok": kit_ok, "detail": kit_detail})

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
