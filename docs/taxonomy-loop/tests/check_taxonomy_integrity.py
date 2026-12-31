#!/usr/bin/env python3
"""创作灵感库全领域分类体系完整性与防回退校验器。

用法：
    .venv/bin/python docs/taxonomy-loop/tests/check_taxonomy_integrity.py
    .venv/bin/python docs/taxonomy-loop/tests/check_taxonomy_integrity.py --field 02
    .venv/bin/python docs/taxonomy-loop/tests/check_taxonomy_integrity.py --strict-fields 01,02
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_atlas as atlas, look_catalog as cat, look_library as lib, look_taxonomy as tax  # noqa: E402

BASELINE_ATLAS = ROOT / "docs/taxonomy-loop/baseline/atlas"
WID_RE = re.compile(r"^W\d{4}$")


def as_list(val: Any) -> list[str]:
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


def check_integrity(target_fields: list[str] | None = None, strict_fields: set[str] | None = None) -> tuple[list[str], list[str], dict[str, Any]]:
    errors: list[str] = []
    warnings: list[str] = []
    stats: dict[str, Any] = {}
    strict = strict_fields or set()

    # 1. 全局 look_atlas.check() 契约校验
    atlas_bad = atlas.check(ROOT)
    for msg in atlas_bad:
        errors.append(f"[atlas.check] {msg}")

    # 2. 全库 ID 唯一性与格式
    all_terms: dict[str, dict[str, Any]] = {}
    f_defs = [f for f in tax.load(ROOT).get("fields") or [] if f.get("atlas")]
    for f in f_defs:
        fid = f["id"]
        d = atlas.load(ROOT, fid)
        for t in d.get("terms") or []:
            tid = str(t.get("id") or "")
            if not WID_RE.match(tid):
                errors.append(f"[ID格式] F{fid} 存在非法词条 ID: {tid}")
            if tid in all_terms:
                errors.append(f"[ID重复] {tid} 同时出现在 F{all_terms[tid]['field']} 与 F{fid}")
            all_terms[tid] = {**t, "field": fid}

    # 3. 基线历史 ID 兼容性（禁止静默删除）
    if BASELINE_ATLAS.is_dir():
        for bf in sorted(BASELINE_ATLAS.glob("[0-9][0-9].json")):
            bd = json.loads(bf.read_text("utf-8"))
            bfid = bf.stem
            for bt in bd.get("terms") or []:
                btid = bt["id"]
                if btid not in all_terms:
                    errors.append(f"[历史ID丢失] 基线 F{bfid} 词条 {btid}（{bt.get('name')}）在新库中不存在")

    # 4. 逐域深度校验
    check_list = [f["id"] for f in f_defs if not target_fields or f["id"] in target_fields]
    all_links = atlas.links(ROOT)
    links_by_term: dict[str, list[dict[str, str]]] = {}
    for lnk in all_links:
        links_by_term.setdefault(lnk["term"], []).append(lnk)
    all_assets = set(lib.all_ids(ROOT))

    f_by_id = {f["id"]: f for f in f_defs}
    for fid in check_list:
        f_meta = f_by_id.get(fid, {})
        d = atlas.load(ROOT, fid)
        groups = d.get("groups") or []
        subs = d.get("subs") or []
        axes = d.get("axes") or {}
        terms = d.get("terms") or []
        live = [t for t in terms if t.get("state") in atlas.LIVE]

        group_ids = [g.get("id") for g in groups]
        sub_ids = [s.get("id") for s in subs]

        # 大类/小类结构检查
        for gid, cnt in Counter(group_ids).items():
            if cnt > 1:
                errors.append(f"[F{fid}] 重复大类 ID: {gid}")
            if not gid or len(gid) != 1 or not gid.isupper():
                errors.append(f"[F{fid}] 非法大类 ID（须为单个大写字母）: {gid}")
        for sid, cnt in Counter(sub_ids).items():
            if cnt > 1:
                errors.append(f"[F{fid}] 重复小类 ID: {sid}")
            if not sid or sid[0] not in group_ids:
                errors.append(f"[F{fid}] 小类 {sid} 缺少有效父大类")

        # 空壳大类/小类检查
        live_sub_counts = Counter(t.get("sub") for t in live)
        for t in live:
            for a_sub in t.get("also") or []:
                live_sub_counts[a_sub] += 1
        empty_subs = [s["id"] for s in subs if live_sub_counts[s["id"]] == 0]
        if empty_subs:
            errors.append(f"[F{fid}] 存在空壳小类（0 活词条）: {empty_subs}")
        for g in groups:
            g_subs = [s["id"] for s in subs if s["id"].startswith(g["id"])]
            if not g_subs:
                errors.append(f"[F{fid}] 存在空壳大类（0 小类）: {g['id']} {g.get('name')}")

        # 维度合法性与覆盖率检查
        dim_complete = 0
        rich_complete = 0
        for t in live:
            tid = t["id"]
            dv = t.get("dimValues") or {}
            main_axis = t.get("axis")
            if main_axis not in axes:
                errors.append(f"[F{fid}] {tid} 主轴 {main_axis} 未在 axes 中定义")
            has_dv = isinstance(dv, dict) and bool(dv)
            bad_vals = []
            for ak, av in (dv.items() if isinstance(dv, dict) else []):
                if ak not in axes:
                    bad_vals.append(f"未知轴:{ak}")
                    continue
                allowed = set(axes[ak].get("values") or [])
                if allowed:
                    for v in as_list(av):
                        if v not in allowed:
                            bad_vals.append(f"{ak}={v}")
            if bad_vals:
                errors.append(f"[F{fid}] {tid}({t.get('name')}) dimValues 非法值: {bad_vals}")
            if has_dv and (fid in strict or fid == "01"):
                if main_axis not in dv or not as_list(dv.get(main_axis)):
                    errors.append(f"[F{fid}] {tid}({t.get('name')}) 主轴 {main_axis} 未落入 dimValues")
                else:
                    dim_complete += 1
            elif has_dv:
                dim_complete += 1
            elif fid in strict:
                errors.append(f"[F{fid}] {tid}({t.get('name')}) 缺少 dimValues")

            # 词条专业字段完备性统计
            if t.get("state") == "own":
                hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in (t.get("sources") or []) if str(s.get("url") or "").count("/") >= 2}
                ok_rich = (
                    len(t.get("say") or "") >= 12
                    and len(t.get("signs") or []) >= 3
                    and len(t.get("near") or []) >= 1
                    and len(hosts) >= 2
                    and bool(t.get("aliases"))
                    and bool(t.get("plain"))
                    and bool(t.get("when"))
                )
                if ok_rich:
                    rich_complete += 1

            # related 引用有效性
            for rel in t.get("related") or []:
                rid = rel if isinstance(rel, str) else (rel.get("id") if isinstance(rel, dict) else "")
                if rid and WID_RE.match(rid) and rid not in all_terms:
                    errors.append(f"[F{fid}] {tid} related 引用不存在词条: {rid}")
                if rid == tid:
                    errors.append(f"[F{fid}] {tid} related 自引用")

            # 别名循环检查
            if t.get("state") == "alias":
                seen = {tid}
                cur = t.get("to")
                while cur and cur in all_terms:
                    if cur in seen:
                        errors.append(f"[F{fid}] {tid} alias 循环引用")
                        break
                    seen.add(cur)
                    nxt = all_terms[cur]
                    cur = nxt.get("to") if nxt.get("state") == "alias" else None

        # 媒体覆盖统计（区分 demo / near / none）
        demo_cnt = sum(1 for t in live if any(x["role"] == "demo" for x in links_by_term.get(t["id"], [])))
        near_cnt = sum(1 for t in live if links_by_term.get(t["id"]) and not any(x["role"] == "demo" for x in links_by_term.get(t["id"], [])))
        none_cnt = len(live) - demo_cnt - near_cnt

        # 核验 dimValues 在 atlas.view() 中均能被真实统计
        view_obj = atlas.view(ROOT, fid)
        for ak, ax_meta in (view_obj.get("axes") or {}).items():
            if ax_meta.get("termCount", 0) == 0 and any(as_list((t.get("dimValues") or {}).get(ak)) for t in live):
                errors.append(f"[F{fid}] API view().axes[{ak}] termCount=0，但活词条实际存在该维度取值（统计漏计！）")

        own_cnt = sum(1 for t in live if t.get("state") == "own")
        stats[f"F{fid}"] = {
            "name": d.get("name") or f_meta.get("name"),
            "groups": len(groups),
            "subs": len(subs),
            "axes": len(axes),
            "totalTerms": len(terms),
            "liveTerms": len(live),
            "ownTerms": own_cnt,
            "dimComplete": dim_complete,
            "richComplete": rich_complete,
            "mediaDemo": demo_cnt,
            "mediaNear": near_cnt,
            "mediaNone": none_cnt,
            "links": sum(len(links_by_term.get(t["id"], [])) for t in live),
        }

    # 5. F01 基准保护
    d01 = atlas.load(ROOT, "01")
    live01 = [t for t in d01.get("terms") or [] if t.get("state") in atlas.LIVE]
    if len(d01.get("terms") or []) != 597 or len(live01) != 438 or len(d01.get("axes") or {}) != 9:
        errors.append(f"[F01保护] F01 基线被破坏：total={len(d01.get('terms') or [])}, live={len(live01)}, axes={len(d01.get('axes') or {})}")

    # 6. 资产与收藏/配方引用完整性
    user = lib.user_state(ROOT)
    for aid in user.get("favorites") or []:
        if aid not in all_assets:
            warnings.append(f"[收藏] 收藏项 {aid} 不在当前资产库")
    if (atlas.folder(ROOT) / "past.json").is_file():
        past = lib.read_json(atlas.folder(ROOT) / "past.json", {}) or {}
        for pwid in past:
            if pwid not in all_terms:
                errors.append(f"[past.json] 历史版本词条 {pwid} 不存在于当前词表")

    # 7. catalog 2.1 引用完整性
    cat_links = cat.links(ROOT)
    cat_entries = cat.entries(ROOT)
    for x in cat_links:
        if x["entry"] not in cat_entries or x["asset"] not in all_assets:
            errors.append(f"[catalog/links] 无效关联: {x}")

    return errors, warnings, stats


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--field", help="仅检查指定域，如 02 或 01,02")
    ap.add_argument("--strict-fields", default="", help="强制校验主轴和 dimValues 100% 完整的域，如 01,02")
    ap.add_argument("--json", action="store_true", help="输出 JSON 格式")
    args = ap.parse_args()

    targets = [x.strip().zfill(2) for x in args.field.split(",") if x.strip()] if args.field else None
    strict = {x.strip().zfill(2) for x in args.strict_fields.split(",") if x.strip()} if args.strict_fields else set()
    errors, warnings, stats = check_integrity(targets, strict)

    if args.json:
        print(json.dumps({"ok": not errors, "errors": errors, "warnings": warnings, "stats": stats}, ensure_ascii=False, indent=2))
    else:
        for fid, st in stats.items():
            print(
                f"{fid} {st['name']} | {st['groups']}大类/{st['subs']}小类/{st['axes']}轴 | "
                f"词条={st['liveTerms']}/{st['totalTerms']} (own={st['ownTerms']}) | "
                f"dim={st['dimComplete']}/{st['liveTerms']} | 富字段={st['richComplete']}/{st['ownTerms']} | "
                f"素材(示范/相近/缺)={st['mediaDemo']}/{st['mediaNear']}/{st['mediaNone']}"
            )
        if warnings:
            print(f"\n[WARNINGS] ({len(warnings)})")
            for w in warnings:
                print("  -", w)
        if errors:
            print(f"\n[ERRORS] ({len(errors)})")
            for e in errors:
                print("  -", e)
        else:
            print("\n[PASS] 全部分类完整性、历史 ID 兼容、F01 保护与 API 视图一致性检查通过。")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
