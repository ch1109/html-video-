#!/usr/bin/env python3
"""持续学习、跨风格借用兼容性校验与不可变版本晋升工具（PRD §14 / AT-11 / AT-12 / AT-30）。

子命令：
  check-compat     检查配方对目标风格 tokens 的 CSS 变量兼容性（AT-11）
  check-mix        检查多参考借用与主风格锁定规则的冲突评估（AT-30）
  promote-style    将候选风格晋升为不可变正式版本（保持历史版本与项目锁定不变，AT-12）
  promote-recipe   将配方候选晋升为当前批准版本，旧版本归档到 versions/（S11-T2.4，用户决策）
  triage-feedback  按 PRD §14.1 六类归因汇总各项目 review/feedback.json
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import compile_tokens, sync_registry  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402

ATTRIBUTION_CATEGORIES = (
    "local-project",      # 项目局部问题
    "expression",         # 表达策略问题
    "recipe",             # 配方/组件问题
    "style-spec",         # 风格规范问题
    "global-aesthetic",   # 全局审美偏好
    "tooling",            # 流程或工具问题
)

MIX_ASPECTS = ("motion", "layout", "typography", "color")

VAR_DEF_RE = re.compile(r"^\s*(--[A-Za-z0-9_-]+)\s*:", re.MULTILINE)
VAR_USE_RE = re.compile(r"var\(\s*(--[A-Za-z0-9_-]+)(?:\s*,\s*([^)]+))?\)")


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def resolve_style_dir(root: Path, style_ref: str) -> Path | None:
    """按 STYLE-ID@VER 解析风格目录（正式 versions 优先于候选 candidates）。"""
    if "@" not in style_ref:
        return None
    sid, ver = style_ref.split("@", 1)
    for bucket in ("versions", "candidates"):
        d = root / "styles" / sid / bucket / ver
        if (d / "tokens.json").is_file():
            return d
    return None


def check_recipe_compatibility(root: str | Path, recipe_id: str, target_style_ref: str) -> Result:
    """校验配方入口对目标风格 tokens 的 CSS 变量与声明兼容性（AT-11）。"""
    root_p = Path(root).resolve()
    rid = recipe_id.split("@", 1)[0].strip()
    res = Result(tool="promote.check_compat")

    recipe_dir = root_p / "scenes" / rid
    mf_path = recipe_dir / "manifest.json"
    if not mf_path.is_file():
        res.add_issue("RECIPE_MISSING", f"未找到配方目录或 manifest：{rid}", location=str(mf_path))
        return res
    manifest = _read_json(mf_path)
    entry_path = recipe_dir / str(manifest.get("entry") or "scene.html")
    if not entry_path.is_file():
        res.add_issue("RECIPE_ENTRY_MISSING", f"配方入口不存在：{entry_path.name}", location=str(entry_path))
        return res

    style_dir = resolve_style_dir(root_p, target_style_ref)
    if not style_dir:
        res.add_issue("STYLE_NOT_FOUND", f"未找到目标风格：{target_style_ref}")
        return res

    tokens = compile_tokens.load_tokens(style_dir / "tokens.json")
    css_text = compile_tokens.render_css(tokens)
    target_vars = set(VAR_DEF_RE.findall(css_text))

    html_src = entry_path.read_text(encoding="utf-8", errors="replace")
    required_vars: set[str] = set()
    optional_vars: set[str] = set()
    for var_name, fallback in VAR_USE_RE.findall(html_src):
        if fallback and fallback.strip():
            optional_vars.add(var_name)
        else:
            required_vars.add(var_name)

    missing_required = sorted(required_vars - target_vars)
    missing_optional = sorted(optional_vars - target_vars)
    declared = target_style_ref in (manifest.get("compatibleStyles") or [])

    if missing_required:
        verdict = "rejected"
        res.add_issue(
            "STYLE_INCOMPATIBLE_VARS",
            f"目标风格 {target_style_ref} 缺少配方 {rid} 必需的 {len(missing_required)} 个 CSS 变量：{', '.join(missing_required)}",
            location=str(entry_path),
        )
    elif declared:
        verdict = "compatible"
    else:
        verdict = "adaptable"

    res.add_check(Check(
        "var-compatibility",
        "fail" if missing_required else "pass",
        {"missingRequired": len(missing_required), "missingOptional": len(missing_optional)},
        "需改写配方变量或改用兼容风格" if missing_required else "全部必需 Token 变量齐全",
    ))
    res.add_check(Check("declared-compatible", "pass" if declared else "needs-review", declared))
    res.metrics.update(
        recipeId=rid,
        targetStyle=target_style_ref,
        verdict=verdict,
        declaredCompatible=declared,
        requiredVars=sorted(required_vars),
        missingRequired=missing_required,
        missingOptional=missing_optional,
        adaptationHint=(
            f"需在 {rid} 中替换或补充 {missing_required}，并跑通边界检查后再登记 compatibleStyles"
            if missing_required
            else ("已声明完全兼容" if declared else "变量齐全，可跑完 --check-hf 后登记至 manifest.compatibleStyles")
        ),
    )
    res.nextAction = "禁止直接混用" if verdict == "rejected" else ("可直接装配" if verdict == "compatible" else "建议补跑边界校验后登记")
    return res


def check_multi_reference_mix(root: str | Path, primary_ref: str, borrow_ref: str, aspect: str) -> Result:
    """评估主参考风格借用另一参考局部基因（motion/layout/typography/color）的合法性与冲突（AT-30）。"""
    root_p = Path(root).resolve()
    res = Result(tool="promote.check_mix")
    if aspect not in MIX_ASPECTS:
        res.add_issue("INVALID_ASPECT", f"aspect 须为 {MIX_ASPECTS} 之一：{aspect}")
        return res

    p_dir = resolve_style_dir(root_p, primary_ref)
    b_dir = resolve_style_dir(root_p, borrow_ref)
    if not p_dir:
        res.add_issue("PRIMARY_STYLE_MISSING", f"未找到主风格：{primary_ref}")
        return res
    if not b_dir:
        res.add_issue("BORROW_STYLE_MISSING", f"未找到借用风格：{borrow_ref}")
        return res

    pt = compile_tokens.load_tokens(p_dir / "tokens.json")
    bt = compile_tokens.load_tokens(b_dir / "tokens.json")
    p_locked = pt.get("status") == "approved" or bool((pt.get("rules") or {}).get("locked"))

    conflicts: list[str] = []
    warnings: list[str] = []
    merged_preview: dict[str, Any] = {}

    if aspect == "color":
        if p_locked:
            conflicts.append(
                f"主风格 {primary_ref} 已启用 L5 锁定（rules.locked=true），严禁直接混入 {borrow_ref} 的主体色板"
            )
        p_pal = (pt.get("color") or {}).get("palette") or {}
        b_pal = (bt.get("color") or {}).get("palette") or {}
        merged_preview = {"primaryPalette": p_pal, "borrowedPalette": b_pal}

    elif aspect == "typography":
        p_min = int((pt.get("typography") or {}).get("minSize") or 40)
        b_min = int((bt.get("typography") or {}).get("minSize") or 40)
        p_fams = {f.get("name") for f in ((pt.get("typography") or {}).get("families") or {}).values()}
        b_fams = {f.get("name") for f in ((bt.get("typography") or {}).get("families") or {}).values()}
        if b_min < p_min:
            conflicts.append(f"借用风格字号下限 {b_min}px 低于主风格硬底线 {p_min}px")
        extra_fams = sorted(b_fams - p_fams)
        if p_locked and extra_fams:
            conflicts.append(f"主风格已锁定字体家族，拒绝引入未授权家族：{extra_fams}")
        merged_preview = {"primaryMinSize": p_min, "borrowedMinSize": b_min, "extraFamilies": extra_fams}

    elif aspect == "motion":
        p_mot = pt.get("motion") or {}
        b_mot = bt.get("motion") or {}
        if p_mot.get("eases") != b_mot.get("eases"):
            warnings.append("动效缓动曲线存在差异，借用后须确保符合主风格物理重量感")
        merged_preview = {"primaryMotion": p_mot, "borrowedMotion": b_mot}

    elif aspect == "layout":
        p_can = pt.get("canvas") or {}
        b_can = bt.get("canvas") or {}
        if (p_can.get("width"), p_can.get("height")) != (b_can.get("width"), b_can.get("height")):
            warnings.append(
                f"默认画幅不同（{p_can.get('width')}×{p_can.get('height')} vs {b_can.get('width')}×{b_can.get('height')}），必须按百分比与安全区重算坐标"
            )
        merged_preview = {
            "primaryRegions": (pt.get("layout") or {}).get("regions") or {},
            "borrowedRegions": (bt.get("layout") or {}).get("regions") or {},
        }

    for msg in conflicts:
        res.add_issue("MIX_CONFLICT", msg)
    verdict = "conflict" if conflicts else "compatible"
    res.add_check(Check("mix-conflict", "fail" if conflicts else "pass", verdict, "; ".join(conflicts) or "允许局部借用"))
    res.metrics.update(
        primaryStyle=primary_ref,
        borrowStyle=borrow_ref,
        aspect=aspect,
        primaryLocked=p_locked,
        verdict=verdict,
        conflicts=conflicts,
        warnings=warnings,
        mergedPreview=merged_preview,
    )
    res.nextAction = "存在规则冲突，保持主风格规则" if conflicts else "可局部借用并建项目候选验证"
    return res


def promote_style_version(
    root: str | Path,
    style_id: str,
    *,
    from_candidate: str,
    to_version: str,
    approver: str,
    reason: str = "",
    evidence_base: str | Path | None = None,
) -> Result:
    """将候选风格晋升为新不可变正式版，保持已有正式版本 sha256 与历史项目引用纹丝不动（AT-12）。"""
    root_p = Path(root).resolve()
    res = Result(tool="promote.style")
    if not approver or not approver.strip():
        res.add_issue("APPROVER_REQUIRED", "晋升不可变 L5 版本必须填写审批人 approver")
        return res

    cand_dir = root_p / "styles" / style_id / "candidates" / from_candidate
    cand_tok = cand_dir / "tokens.json"
    if not cand_tok.is_file():
        res.add_issue("CANDIDATE_MISSING", f"候选风格不存在：{style_id}@{from_candidate}", location=str(cand_tok))
        return res

    versions_root = root_p / "styles" / style_id / "versions"
    target_dir = versions_root / to_version
    if target_dir.exists():
        res.add_issue("IMMUTABLE_VERSION_EXISTS", f"不可变正式版已存在，禁止覆盖：{style_id}@{to_version}", location=str(target_dir))
        return res

    # 记录晋升前所有既有正式版本的 sha256 作为不可变前置指纹
    existing_hashes: dict[str, str] = {}
    if versions_root.is_dir():
        for vd in sorted(versions_root.iterdir()):
            tp = vd / "tokens.json"
            if tp.is_file():
                existing_hashes[vd.name] = file_sha256(tp)

    # 若候选自带 tokens.evidence.json，必须先校验通过
    cand_ev = cand_dir / "tokens.evidence.json"
    if cand_ev.is_file():
        ev_base = Path(evidence_base).resolve() if evidence_base else root_p
        ev_res = compile_tokens.check_evidence(cand_tok, cand_ev, ev_base)
        if ev_res.issues:
            res.issues.extend(ev_res.issues)
            return res

    # 复制候选到 versions/<to_version>/ 并切换不可变锁定元数据
    target_dir.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(cand_dir, target_dir)

    new_tok_path = target_dir / "tokens.json"
    cand_data = _read_json(cand_tok)
    new_data = json.loads(json.dumps(cand_data))
    new_data["version"] = to_version
    new_data["status"] = "approved"
    rules = new_data.setdefault("rules", {})
    rules["locked"] = True
    new_data["approval"] = {
        "approvedBy": approver.strip(),
        "approvedAt": datetime.now().isoformat(timespec="seconds"),
        "promotedFrom": f"{style_id}@{from_candidate}",
        "reason": reason.strip() or f"晋升 {style_id}@{to_version}",
    }
    new_tok_path.write_text(json.dumps(new_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 重新编译 tokens.css / tokens.js
    build_res = compile_tokens.build(new_tok_path, target_dir)
    if build_res.issues:
        shutil.rmtree(target_dir, ignore_errors=True)
        res.issues.extend(build_res.issues)
        return res

    # 校验全部历史正式版本 sha256 未发生任何改动
    for ver, old_sha in existing_hashes.items():
        cur_sha = file_sha256(versions_root / ver / "tokens.json")
        if cur_sha != old_sha:
            res.add_issue("HISTORY_MUTATED", f"既有正式版 {style_id}@{ver} 指纹意外变更！")

    # 扫描历史项目锁定引用（只读报告，不篡改任何历史项目）
    locked_projects: list[dict[str, Any]] = []
    proj_root = root_p / "projects"
    if proj_root.is_dir():
        for pd in sorted(proj_root.iterdir()):
            pj = pd / "project.json"
            if not pj.is_file():
                continue
            cfg = _read_json(pj)
            sref = cfg.get("styleRef")
            if isinstance(sref, str) and sref.startswith(f"{style_id}@"):
                locked_projects.append({"projectId": cfg.get("projectId") or pd.name, "styleRef": sref})

    # 计算相对于上一正式版或源候选的关键差异字段（按 SemVer 元组排序取最新版）
    def _semver_key(v: str) -> tuple[int, ...]:
        return tuple(int(x) if x.isdigit() else 0 for x in v.split("."))

    base_data = (
        _read_json(versions_root / sorted(existing_hashes.keys(), key=_semver_key)[-1] / "tokens.json")
        if existing_hashes
        else cand_data
    )
    changed_top_keys = [
        k for k in sorted(set(base_data.keys()) | set(new_data.keys()))
        if k not in ("version", "status", "approval") and base_data.get(k) != new_data.get(k)
    ]

    # 若同名候选项直接转正（from_candidate == to_version），在 build 通过且历史指纹无误后清理源候选以防 sync_registry DUPLICATE_ID
    graduated_removed = False
    if from_candidate == to_version and cand_dir.is_dir():
        shutil.rmtree(cand_dir)
        graduated_removed = True

    sync_res = sync_registry.run(root_p)
    res.issues.extend(sync_res.issues)
    res.artifacts.append(target_dir.relative_to(root_p).as_posix())
    res.add_check(Check("history-immutable", "pass", len(existing_hashes), "所有既有正式版 sha256 保持一致"))
    res.metrics.update(
        promotedRef=f"{style_id}@{to_version}",
        promotedFrom=f"{style_id}@{from_candidate}",
        graduatedCandidateRemoved=graduated_removed,
        existingVersionsPreserved=sorted(existing_hashes.keys()),
        lockedProjectsUnchanged=locked_projects,
        changedTopKeys=changed_top_keys,
    )
    res.nextAction = f"已发布 {style_id}@{to_version} 并同步注册索引"
    return res


def promote_recipe_version(
    root: str | Path,
    recipe_id: str,
    *,
    version: str,
    approver: str,
    reason: str = "",
) -> Result:
    """把配方候选晋升为当前批准版本（S11-T2.4）。

    旧的批准版本原样移入 `scenes/<id>/versions/<旧版本>/` 并封存 sha256，已批准项目里的 `@旧版本` 引用继续解析到它；
    候选内容成为主目录，status 改为 approved。属于用户决策权：approver 必须是用户本人的批准记录，Agent 不得自行调用。
    """
    from tools import _recipe

    root_p = Path(root).resolve()
    res = Result(tool="promote.recipe")
    if not approver or not approver.strip():
        res.add_issue("APPROVER_REQUIRED", "晋升配方必须填写审批人 approver（用户本人）")
        return res
    main_dir = root_p / "scenes" / recipe_id
    cand_dir = main_dir / "candidates" / version
    if not (main_dir / "manifest.json").is_file() or not (cand_dir / "manifest.json").is_file():
        res.add_issue("CANDIDATE_MISSING", f"候选配方不存在：{recipe_id}@{version}", location=str(cand_dir))
        return res
    errs = _recipe.validate_manifest(cand_dir, root_p)
    if errs:
        for e in errs:
            res.add_issue("CANDIDATE_INVALID", e, location=str(cand_dir))
        return res
    old = _recipe.load_manifest(main_dir)
    old_ver = str(old.get("version"))
    archive = main_dir / "versions" / old_ver
    if archive.exists():
        res.add_issue("ARCHIVE_EXISTS", f"归档 {recipe_id}@{old_ver} 已存在，拒绝覆盖", location=str(archive))
        return res
    if old_ver == version:
        res.add_issue("VERSION_UNCHANGED", f"候选版本号 {version} 与当前批准版本相同")
        return res

    def _own_files(d: Path) -> list[Path]:
        return [x for x in d.iterdir() if x.name not in ("candidates", "versions", ".DS_Store")]

    before = _recipe.file_digests(main_dir)
    archive.mkdir(parents=True)
    for item in _own_files(main_dir):
        (shutil.copytree if item.is_dir() else shutil.copy2)(item, archive / item.name)
    if _recipe.file_digests(archive) != before:
        shutil.rmtree(archive)
        res.add_issue("ARCHIVE_MISMATCH", "归档副本与原批准版本 sha256 不一致，已撤销，未做任何修改")
        return res
    now = datetime.now().isoformat(timespec="seconds")
    (archive / _recipe.ARCHIVE_MANIFEST).write_text(json.dumps(
        {"recipe": f"{recipe_id}@{old_ver}", "archivedAt": now, "supersededBy": version, "files": before},
        ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    for item in _own_files(main_dir):
        shutil.rmtree(item) if item.is_dir() else item.unlink()
    for item in _own_files(cand_dir):
        (shutil.copytree if item.is_dir() else shutil.copy2)(item, main_dir / item.name)
    mf = _recipe.load_manifest(main_dir)
    mf.pop("candidateOf", None)
    mf["status"] = "approved"
    mf["promotion"] = {"from": f"{recipe_id}@{version}（候选）", "previousVersion": old_ver,
                       "approvedBy": approver.strip(), "approvedAt": now, "reason": reason}
    (main_dir / "manifest.json").write_text(json.dumps(mf, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(cand_dir)
    if not any((main_dir / "candidates").iterdir()):
        (main_dir / "candidates").rmdir()

    for d in (main_dir, archive):
        for e in _recipe.validate_manifest(d, root_p):
            res.add_issue("POST_PROMOTE_INVALID", e, location=str(d))
    sync_registry.run(root_p)
    res.artifacts += [str(main_dir.relative_to(root_p)), str(archive.relative_to(root_p))]
    res.metrics.update(recipe=recipe_id, version=version, previousVersion=old_ver, archive=str(archive.relative_to(root_p)))
    res.nextAction = f"已批准项目的 {recipe_id}@{old_ver} 引用解析到归档；新项目默认用 @{version}"
    return res


def triage_feedback(root: str | Path, project_id: str | None = None) -> dict[str, Any]:
    """按 PRD §14.1 六类归因汇总各项目审片批注。"""
    root_p = Path(root).resolve()
    proj_root = root_p / "projects"
    buckets: dict[str, list[dict[str, Any]]] = {k: [] for k in ATTRIBUTION_CATEGORIES}
    targets = [proj_root / project_id] if project_id else (sorted(proj_root.iterdir()) if proj_root.is_dir() else [])
    total = 0

    for pd in targets:
        if not pd.is_dir():
            continue
        fb_p = pd / "review" / "feedback.json"
        if not fb_p.is_file():
            continue
        data = _read_json(fb_p)
        items = data.get("items") if isinstance(data, dict) else (data if isinstance(data, list) else [])
        for it in items or []:
            if not isinstance(it, dict) or it.get("draft"):
                continue
            total += 1
            attr = it.get("attribution") if it.get("attribution") in ATTRIBUTION_CATEGORIES else "local-project"
            buckets[attr].append({"projectId": pd.name, **it})

    return {
        "total": total,
        "counts": {k: len(v) for k, v in buckets.items()},
        "buckets": buckets,
        "policyNote": "一次局部反馈不自动等同全局禁忌；style-spec / recipe / global-aesthetic 类条目仅作升级候选，须验证并批准后发布。",
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_c = sub.add_parser("check-compat", help="校验配方对目标风格的兼容性 (AT-11)")
    p_c.add_argument("--recipe", required=True)
    p_c.add_argument("--style", required=True)

    p_m = sub.add_parser("check-mix", help="评估多参考借用规则冲突 (AT-30)")
    p_m.add_argument("--primary", required=True)
    p_m.add_argument("--borrow", required=True)
    p_m.add_argument("--aspect", required=True, choices=list(MIX_ASPECTS))

    p_p = sub.add_parser("promote-style", help="晋升候选风格为不可变正式版 (AT-12)")
    p_p.add_argument("--style-id", required=True)
    p_p.add_argument("--from-candidate", required=True)
    p_p.add_argument("--to-version", required=True)
    p_p.add_argument("--approver", required=True)
    p_p.add_argument("--reason", default="")
    p_p.add_argument("--evidence-base", default=None)

    p_r = sub.add_parser("promote-recipe", help="晋升配方候选为当前批准版本，旧版本归档（S11-T2.4，用户决策）")
    p_r.add_argument("--recipe", required=True)
    p_r.add_argument("--version", required=True)
    p_r.add_argument("--approver", required=True)
    p_r.add_argument("--reason", default="")

    p_t = sub.add_parser("triage-feedback", help="按六类归因汇总审片批注 (PRD §14.1)")
    p_t.add_argument("--project")

    args = ap.parse_args(argv)
    if args.cmd == "check-compat":
        return check_recipe_compatibility(args.root, args.recipe, args.style).emit()
    if args.cmd == "check-mix":
        return check_multi_reference_mix(args.root, args.primary, args.borrow, args.aspect).emit()
    if args.cmd == "promote-style":
        return promote_style_version(
            args.root,
            args.style_id,
            from_candidate=args.from_candidate,
            to_version=args.to_version,
            approver=args.approver,
            reason=args.reason,
            evidence_base=args.evidence_base,
        ).emit()
    if args.cmd == "promote-recipe":
        return promote_recipe_version(args.root, args.recipe, version=args.version, approver=args.approver,
                                      reason=args.reason).emit()
    if args.cmd == "triage-feedback":
        print(json.dumps(triage_feedback(args.root, args.project), ensure_ascii=False, indent=2))
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
