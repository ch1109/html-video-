"""F11 摄影与镜头语言 — v2 迁移与深度自检脚本（严格遵循 --dry-run 与 past→atlas→csv 原子顺序）。

用法：
  .venv/bin/python docs/taxonomy-loop/domains/F11/migrate_f11.py --dry-run
  .venv/bin/python docs/taxonomy-loop/domains/F11/migrate_f11.py --force   # 仅在评审与合并阶段由总控执行
"""
from __future__ import annotations

import argparse
import copy
import csv
import json
import math
import os
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[4]
DOMAIN_DIR = Path(__file__).resolve().parent
BASELINE_11 = ROOT / "docs/taxonomy-loop/baseline/atlas/11.json"
LIVE_11 = ROOT / "library/atlas/11.json"
LIVE_PAST = ROOT / "library/atlas/past.json"
MAPPING_CSV = DOMAIN_DIR / "08_旧分类迁移映射.csv"

sys.path.insert(0, str(DOMAIN_DIR))
sys.path.insert(0, str(ROOT))

from f11_schema import AXES, BOUNDARIES, FIELD, GROUPS, NAME, SAMPLE, SAY, SRC, SUBS
from legacy_map import LEGACY_UPGRADE
from new_terms import NEW_TERMS
from new_terms_extra import NEW_TERMS_EXTRA

LEAK_RE = re.compile(
    r"待补|待定|注：|(?<![A-Za-z0-9])[A-Z]{1,3}\d{2,4}(?:-\d{1,3})?(?![A-Za-z0-9])|\b(?:TODO|FIXME|TBD|WIP)\b",
    re.I,
)
LEAK_ALLOW = {"MP4", "H264", "H265", "AV1", "FOV", "ND", "ISO"}
JP_KANJI_RE = re.compile(r"[圧図気説関応変実広]|扣出")
TRAILING_EN_RE = re.compile(r"[（(][A-Za-z0-9\s\-/&+.]+[）)]$")


def _dedupe_str_list(items: list[str]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for x in items:
        s = str(x).strip()
        if s and s not in seen:
            seen.add(s)
            out.append(s)
    return out


def _merge_near(old_near: list[dict], extra_near: list[dict]) -> list[dict]:
    out: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for item in list(old_near or []) + list(extra_near or []):
        d = copy.deepcopy(item)
        key = (str(d.get("id") or ""), str(d.get("name") or ""))
        if key not in seen:
            seen.add(key)
            out.append(d)
    return out


def build_new_f11() -> tuple[dict, dict]:
    """基于基线 11.json 构建完整 F11 v2 数据与 past_patch 审计快照。"""
    base = json.loads(BASELINE_11.read_text(encoding="utf-8"))
    old_terms = base.get("terms", [])
    assert len(old_terms) == 47, f"基线词条数异常: {len(old_terms)} != 47"

    all_new_terms = list(NEW_TERMS) + list(NEW_TERMS_EXTRA)
    assert len(all_new_terms) == 41, f"新增词条数异常: {len(all_new_terms)} != 41"

    id_to_name: dict[str, str] = {}
    name_to_id: dict[str, str] = {}
    for t in old_terms:
        up = LEGACY_UPGRADE[t["id"]]
        final_name = up.get("name") or t["name"]
        id_to_name[t["id"]] = final_name
        name_to_id[final_name] = t["id"]
        name_to_id[t["name"]] = t["id"]
    for t in all_new_terms:
        assert t["id"] not in id_to_name, f"ID 冲突: {t['id']}"
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]

    upgraded_terms: list[dict] = []
    past_patch: dict[str, dict] = {}
    snapshot_fields = (
        "name",
        "sub",
        "say",
        "signs",
        "near",
        "axis",
        "dimValues",
        "en",
        "plain",
        "when",
        "avoid",
        "pairs",
        "displayMode",
        "mediaNeed",
        "params",
        "aliases",
        "related",
        "sources",
    )

    for orig in old_terms:
        tid = orig["id"]
        assert tid in LEGACY_UPGRADE, f"缺少老词升级映射: {tid}"
        up = LEGACY_UPGRADE[tid]
        t = copy.deepcopy(orig)

        old_rev = int(orig.get("rev") or 1)
        snap = {}
        for k in snapshot_fields:
            if k in orig:
                snap[k] = copy.deepcopy(orig[k])
        past_patch[tid] = {str(old_rev): snap}

        if up.get("name"):
            t["name"] = up["name"]
        t["sub"] = up["sub"]
        t["axis"] = "support"
        t["dimValues"] = copy.deepcopy(up["dv"])
        if up.get("pairs"):
            t["pairs"] = list(up["pairs"])
        if up.get("displayMode"):
            t["displayMode"] = up["displayMode"]
        if up.get("mediaNeed"):
            t["mediaNeed"] = up["mediaNeed"]
        if up.get("related"):
            t["related"] = _dedupe_str_list(list(up["related"]) + list(t.get("related") or []))
        base_aliases = [a for a in (t.get("aliases") or []) if a not in set(up.get("aliases_drop") or [])]
        if up.get("extra_aliases"):
            base_aliases = list(base_aliases) + list(up["extra_aliases"])
        t["aliases"] = _dedupe_str_list(base_aliases)
        if up.get("extra_plain"):
            t["plain"] = _dedupe_str_list(list(t.get("plain") or []) + list(up["extra_plain"]))
        if up.get("say"):
            t["say"] = up["say"]
        if up.get("signs"):
            t["signs"] = list(up["signs"])
        if up.get("when"):
            t["when"] = up["when"]
        if up.get("avoid"):
            t["avoid"] = up["avoid"]
        if up.get("params"):
            t["params"] = copy.deepcopy(up["params"])

        merged_near = _merge_near(
            up["override_near"] if "override_near" in up else (t.get("near") or []),
            up.get("extra_near") or [],
        )
        fixed_near: list[dict] = []
        seen_ids: set[tuple[str, str]] = set()
        for n in merged_near:
            if n.get("cross"):
                key = ("cross", str(n.get("name") or ""))
                if key not in seen_ids:
                    seen_ids.add(key)
                    fixed_near.append(n)
                continue
            nid = n.get("id")
            nname = n.get("name")
            if nid and nid in id_to_name:
                n["name"] = id_to_name[nid]
            elif nname and not nid and nname in name_to_id:
                n["id"] = name_to_id[nname]
                n["name"] = id_to_name[n["id"]]
            key = (str(n.get("id") or ""), str(n.get("name") or ""))
            if key not in seen_ids:
                seen_ids.add(key)
                fixed_near.append(n)
        t["near"] = fixed_near
        t["rev"] = int(orig.get("rev") or 1) + 1
        upgraded_terms.append(t)

    sub_order = {s["id"]: i for i, s in enumerate(SUBS)}
    all_terms = upgraded_terms + copy.deepcopy(all_new_terms)

    # 强制全部本域内部 near 100% 双向对称
    term_map = {t["id"]: t for t in all_terms}
    for t in all_terms:
        tid = t["id"]
        for n in list(t.get("near") or []):
            if n.get("cross"):
                continue
            nid = n.get("id")
            if not nid or nid not in term_map or nid == tid:
                continue
            other = term_map[nid]
            other_ids = {x.get("id") for x in (other.get("near") or []) if not x.get("cross")}
            if tid not in other_ids:
                other.setdefault("near", []).append(
                    {"id": tid, "name": t["name"], "diff": n.get("diff", "")}
                )

    all_terms.sort(key=lambda x: (sub_order[x["sub"]], x["id"]))

    sub_counts = Counter(t["sub"] for t in all_terms)
    subs_out = []
    for s in SUBS:
        sc = copy.deepcopy(s)
        sc["est"] = sub_counts[s["id"]]
        subs_out.append(sc)

    new_f11 = {
        "field": FIELD,
        "name": NAME,
        "say": SAY,
        "v": 2,
        "sample": copy.deepcopy(SAMPLE),
        "axes": copy.deepcopy(AXES),
        "groups": copy.deepcopy(GROUPS),
        "subs": subs_out,
        "boundaries": copy.deepcopy(BOUNDARIES),
        "terms": all_terms,
    }
    return new_f11, past_patch


def _compute_nmi(xs: list[str], ys: list[str]) -> float:
    n = len(xs)
    if n == 0:
        return 0.0
    cx, cy = Counter(xs), Counter(ys)
    cxy = Counter(zip(xs, ys))
    hx = -sum((v / n) * math.log2(v / n) for v in cx.values())
    hy = -sum((v / n) * math.log2(v / n) for v in cy.values())
    if hx == 0 or hy == 0:
        return 0.0
    mi = sum((v / n) * math.log2((v * n) / (cx[x] * cy[y])) for (x, y), v in cxy.items())
    return 2.0 * mi / (hx + hy)


def validate_f11(data: dict, past_patch: dict) -> dict:
    """全面防衰减自检。"""
    errors: list[str] = []
    terms = data["terms"]
    subs = data["subs"]
    groups = data["groups"]
    axes = data["axes"]
    sub_ids = {s["id"] for s in subs}
    group_ids = {g["id"] for g in groups}
    axis_keys = list(axes.keys())
    first_axis = axis_keys[0]

    if len(groups) != 8:
        errors.append(f"大类数应为 8，实际 {len(groups)}")
    if len(subs) != 20:
        errors.append(f"小类数应为 20，实际 {len(subs)}")
    if len(axes) != 6:
        errors.append(f"正交维度数应为 6，实际 {len(axes)}")
    if len(data["boundaries"]) != 10:
        errors.append(f"边界数应为 10，实际 {len(data['boundaries'])}")
    if len(terms) != 88:
        errors.append(f"总词条数应为 88，实际 {len(terms)}")

    for ak, ainfo in axes.items():
        if "group" in ainfo:
            errors.append(f"轴 {ak} 禁止使用 group，必须使用 dims")
        if not isinstance(ainfo.get("dims"), list) or not ainfo["dims"]:
            errors.append(f"轴 {ak} 缺少非空 dims")
        if not isinstance(ainfo.get("ask"), str) or not ainfo["ask"].strip():
            errors.append(f"轴 {ak} 缺少非空 ask")

    for s in subs:
        if int(s.get("est") or 0) < 3:
            errors.append(f"存在薄子组 < 3 词: {s['id']} ({s['est']})")

    id_to_term = {t["id"]: t for t in terms}
    id_to_name = {t["id"]: t["name"] for t in terms}
    if len(id_to_term) != len(terms):
        errors.append("存在重复词条 ID")

    base = json.loads(BASELINE_11.read_text(encoding="utf-8"))
    old_ids = {t["id"] for t in base["terms"]}
    cur_ids = set(id_to_term.keys())
    if old_ids - cur_ids:
        errors.append(f"丢失基线旧 ID: {sorted(old_ids - cur_ids)}")
    if data.get("field") != "11":
        errors.append(f"field 不得修改: {data.get('field')}")

    new_ids = sorted(cur_ids - old_ids)
    expected_new = [f"W{i}" for i in range(1894, 1894 + 41)]
    if new_ids != expected_new:
        errors.append(f"新增 ID 不连续: 期望 {expected_new[0]}–{expected_new[-1]}，实际 {new_ids[:3]}..{new_ids[-3:]}")

    dim_sigs: dict[tuple, list[str]] = {}
    used_urls: set[str] = set()
    indegree: Counter[str] = Counter()
    new_alias_counts: list[int] = []
    all_alias_counts: list[int] = []

    for t in terms:
        tid = t["id"]
        is_new = tid not in old_ids

        if t["sub"] not in sub_ids or t["sub"][0] not in group_ids:
            errors.append(f"{tid}: 无效 sub={t['sub']}")
        if t.get("axis") != first_axis:
            errors.append(f"{tid}: axis={t.get('axis')} != {first_axis}")
        if TRAILING_EN_RE.search(t["name"]):
            errors.append(f"{tid}: name 含尾随英文括号: {t['name']}")

        dv = t.get("dimValues") or {}
        if set(dv.keys()) != set(axis_keys):
            errors.append(f"{tid}: dimValues 键集合与 axes 不一致")
        sig_parts = []
        for ak in axis_keys:
            vals = dv.get(ak) or []
            if not vals:
                errors.append(f"{tid}: 维度 {ak} 为空")
            if axes[ak]["one"] and len(vals) != 1:
                errors.append(f"{tid}: 单选轴 {ak} 有 {len(vals)} 值")
            for v in vals:
                if v not in axes[ak]["values"]:
                    errors.append(f"{tid}: 维度 {ak} 含非法枚举: {v}")
            sig_parts.append((ak, tuple(sorted(vals))))
        ca_vals = dv.get("camera_angle") or []
        if "多角度调度不限" in ca_vals and len(ca_vals) > 1:
            errors.append(f"{tid}: camera_angle 互斥冲突 -> {ca_vals}")
        dim_sigs.setdefault(tuple(sig_parts), []).append(tid)

        for n in t.get("near") or []:
            if n.get("cross"):
                if not n.get("name") or not n.get("diff"):
                    errors.append(f"{tid}: cross near 缺少 name 或 diff: {n}")
                continue
            nid, nname = n.get("id"), n.get("name")
            if not nid or not nname:
                errors.append(f"{tid}: near 缺 id 或 name: {n}")
            elif nid not in id_to_name:
                errors.append(f"{tid}: near 引用未知 id={nid}")
            elif id_to_name[nid] != nname:
                errors.append(f"{tid}: near 名字漂移 id={nid} 期望 '{id_to_name[nid]}' 实际 '{nname}'")
            else:
                indegree[nid] += 1

        for rid in t.get("related") or []:
            if rid in id_to_term:
                indegree[rid] += 1

        if len(t.get("signs") or []) != 4:
            errors.append(f"{tid}: signs 须满配 4 条，实际 {len(t.get('signs') or [])}")
        mn = str(t.get("mediaNeed") or "").strip()
        if not mn or mn.startswith("待补"):
            errors.append(f"{tid}: mediaNeed 为空或含待补前缀 -> {mn}")
        all_alias_counts.append(len(t.get("aliases") or []))

        if is_new:
            if t.get("sourceKey") != f"F11-v2/{tid}":
                errors.append(f"{tid}: sourceKey 异常 -> {t.get('sourceKey')}")
            new_alias_counts.append(len(t.get("aliases") or []))
            if "knobs" in t:
                errors.append(f"{tid}: 禁止使用 knobs")
            params = t.get("params") or []
            if len(params) < 2:
                errors.append(f"{tid}: params 少于 2 项")
            for p in params:
                if set(p.keys()) != {"名称", "范围", "调了会怎样"}:
                    errors.append(f"{tid}: params 键名不合规 -> {list(p.keys())}")
            if "【" not in (t.get("prompt") or "") or "】" not in (t.get("prompt") or ""):
                errors.append(f"{tid}: prompt 缺少【】可替换槽位")
            srcs = t.get("sources") or []
            hosts = {urlparse(s["url"]).netloc for s in srcs if s.get("url")}
            if len(hosts) < 2:
                errors.append(f"{tid}: 来源独立域名 < 2 -> {hosts}")
            for s in srcs:
                u = s.get("url", "")
                used_urls.add(u)
                if urlparse(u).path in ("", "/"):
                    errors.append(f"{tid}: 来源为根首页 -> {u}")

    avg_new_aliases = sum(new_alias_counts) / max(1, len(new_alias_counts))
    avg_all_aliases = sum(all_alias_counts) / max(1, len(all_alias_counts))
    if avg_new_aliases < 4.5:
        errors.append(f"新词 aliases 均值过低: {avg_new_aliases:.2f} < 4.5")
    if avg_all_aliases < 4.5:
        errors.append(f"全量 aliases 均值过低: {avg_all_aliases:.2f} < 4.5")

    # 递归扫描全部公开字段零泄露与异体字
    def _scan_obj(obj, loc: str) -> None:
        if isinstance(obj, str):
            hits = [h for h in LEAK_RE.findall(obj) if h not in LEAK_ALLOW]
            if hits:
                errors.append(f"{loc}: 疑似内部泄露 -> {hits}")
            j_hits = JP_KANJI_RE.findall(obj)
            if j_hits:
                errors.append(f"{loc}: 含禁用字/日文异体字 -> {j_hits}")
        elif isinstance(obj, list):
            for idx, v in enumerate(obj):
                _scan_obj(v, f"{loc}[{idx}]")
        elif isinstance(obj, dict):
            for dk, dv in obj.items():
                if dk in ("id", "url", "sourceKey", "related", "field", "sub", "createdBatch"):
                    continue
                _scan_obj(dv, f"{loc}.{dk}")

    for section in ("name", "say", "sample", "axes", "groups", "subs", "boundaries", "terms"):
        _scan_obj(data.get(section), section)

    # 跨词重名 aliases
    alias_owners: dict[str, list[str]] = {}
    for t in terms:
        for a in t.get("aliases") or []:
            alias_owners.setdefault(str(a).strip().lower(), []).append(t["id"])
    dup_aliases = {a: ws for a, ws in alias_owners.items() if len(ws) > 1}
    if dup_aliases:
        errors.append(f"存在跨词重名 aliases: {dup_aliases}")

    # SRC 全覆盖、Top 3 与 Wikipedia 上限
    all_src_urls = {v["url"]: k for k, v in SRC.items()}
    unused_src = [k for u, k in all_src_urls.items() if u not in used_urls]
    if unused_src:
        errors.append(f"SRC 存在未使用键: {unused_src}")
    host_counts = Counter(urlparse(v["url"]).netloc for v in SRC.values())
    top3_sum = sum(c for _, c in host_counts.most_common(3))
    top3_ratio = top3_sum / len(SRC)
    if top3_ratio >= 0.65:
        errors.append(f"SRC Top 3 主机占比过高: {top3_ratio:.1%} >= 65%")
    wiki_ratio = host_counts.get("en.wikipedia.org", 0) / len(SRC)
    if wiki_ratio > 0.15:
        errors.append(f"Wikipedia 占比过高: {wiki_ratio:.1%} > 15%")

    # 双向 near 对称
    asym = []
    for t in terms:
        tid = t["id"]
        for n in t.get("near") or []:
            if n.get("cross"):
                continue
            nid = n.get("id")
            if not nid or nid not in id_to_term or nid == tid:
                continue
            other_nears = {x.get("id") for x in (id_to_term[nid].get("near") or []) if not x.get("cross")}
            if tid not in other_nears:
                asym.append((tid, nid))
    if asym:
        errors.append(f"双向 near 不对称: {asym}")

    collisions = {k: v for k, v in dim_sigs.items() if len(v) > 1}
    if collisions:
        errors.append(f"6 维完全撞车 ({len(collisions)} 组): {list(collisions.values())}")

    first_vals = [t["dimValues"][first_axis][0] for t in terms]
    grp_vals = [t["sub"][0] for t in terms]
    nmi = _compute_nmi(first_vals, grp_vals)
    if nmi >= 0.70:
        errors.append(f"NMI({first_axis}, group) = {nmi:.4f} >= 0.70")

    max_enum_ratio = 0.0
    max_enum_info = ""
    for ak, ainfo in axes.items():
        cnt = Counter()
        for t in terms:
            for v in t["dimValues"][ak]:
                cnt[v] += 1
        for v, c in cnt.items():
            ratio = c / len(terms)
            if ratio > max_enum_ratio:
                max_enum_ratio = ratio
                max_enum_info = f"{ak}={v} ({c}/{len(terms)}={ratio:.1%})"
            if ratio > 0.80:
                errors.append(f"枚举集中 > 80%: {ak}={v} ({c}/{len(terms)}={ratio:.1%})")

    zero_in_new = [tid for tid in new_ids if indegree[tid] == 0]
    if zero_in_new:
        errors.append(f"存在零入度新词: {zero_in_new}")

    if set(past_patch.keys()) != old_ids:
        errors.append("past_patch 未覆盖全部 47 基线旧词")

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "stats": {
            "groups": len(groups),
            "subs": len(subs),
            "axes": len(axes),
            "boundaries": len(data["boundaries"]),
            "total_terms": len(terms),
            "legacy_terms": len(old_ids),
            "new_terms": len(new_ids),
            "avg_new_aliases": round(avg_new_aliases, 2),
            "avg_all_aliases": round(avg_all_aliases, 2),
            "nmi_first_axis_group": round(nmi, 4),
            "collisions_6dim": len(collisions),
            "max_enum": max_enum_info,
            "src_total": len(SRC),
            "src_hosts": len(host_counts),
            "src_top3_ratio": round(top3_ratio, 4),
            "wiki_ratio": round(wiki_ratio, 4),
            "unused_src": len(unused_src),
            "zero_indegree_new": len(zero_in_new),
        },
    }


def build_mapping_rows(data: dict) -> list[dict]:
    base = json.loads(BASELINE_11.read_text(encoding="utf-8"))
    base_by_id = {t["id"]: t for t in base["terms"]}
    group_name_by_id = {g["id"]: g["name"] for g in data["groups"]}
    review_notes = {
        "W0677": "受 audit_domain_draft.py 基线词名比对锚点约束暂保留原名「移焦（焦点转移）」，已补齐简洁别名「移焦/Rack Focus/Pull Focus」确保检索 #1 命中；待总收口评估是否同步更新基线名",
        "W0700": "原 near「甩镜转场（转场领域）」已规范标为 cross:true 跨领域关联，避免误指向本域缺失 ID",
        "W0711": "原 near「剪辑节奏快切（剪辑领域）」已规范标为 cross:true 跨领域关联",
        "W0713": "原 near「故意跳切（剪辑领域）」已规范标为 cross:true 跨领域关联",
    }
    rows = []
    for t in data["terms"]:
        tid = t["id"]
        if tid in base_by_id:
            bt = base_by_id[tid]
            moved_group = bt["sub"][0] != t["sub"][0]
            moved_sub = bt["sub"] != t["sub"]
            if moved_group:
                reason = f"跨大类重组（{bt['sub']}→{t['sub']}）：依摄影支撑与取景语法归入「{group_name_by_id[t['sub'][0]]}」，原ID与资产挂链全保留"
            elif moved_sub:
                reason = f"同大类细分归位（{bt['sub']}→{t['sub']}）：消除旧薄子组并补齐 6 正交轴、双向 near 与 mediaNeed"
            else:
                reason = f"原位升级（{t['sub']}）：保留原ID与资产挂链，升级为 6 正交轴、双向 near 与 A/B 对照规范"
            rows.append({
                "原词条ID": tid,
                "原名称": bt["name"],
                "新名称": t["name"],
                "原小类": bt["sub"],
                "新小类": t["sub"],
                "新大类": f"{t['sub'][0]} {group_name_by_id[t['sub'][0]]}",
                "原主轴": bt.get("axis", ""),
                "新主轴": t["axis"],
                "原rev": int(bt.get("rev") or 1),
                "新rev": int(t.get("rev") or 2),
                "迁移方式": "跨大类迁入" if moved_group else ("细分归位" if moved_sub else "保留ID升级归类"),
                "处理依据": reason,
                "待复核事项": review_notes.get(tid, "无"),
            })
    return rows


def export_mapping_csv(data: dict) -> Path:
    rows = build_mapping_rows(data)
    tmp_path = MAPPING_CSV.with_suffix(".csv.tmp")
    with open(tmp_path, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp_path, MAPPING_CSV)
    return MAPPING_CSV


def apply_migration(data: dict, past_patch: dict, force: bool) -> None:
    """正式写入：加 lib.lock；严格顺序 ① _atomic_write_json(past.json) → ② atlas._write(11.json) → ③ tmp+os.replace(CSV)。"""
    from tools import look_atlas as atlas, look_library as lib

    with lib.lock(ROOT):
        if LIVE_11.exists() and not force:
            cur = lib.read_json(LIVE_11, {}) or {}
            if int(cur.get("v") or 1) >= 2:
                print("ERROR: library/atlas/11.json 已是 v>=2，拒绝覆盖（如需覆盖请显式加 --force）", file=sys.stderr)
                sys.exit(2)
        past = lib.read_json(LIVE_PAST, {}) or {}
        changed_past = False
        for wid, revs in past_patch.items():
            bucket = past.setdefault(wid, {})
            for r_k, r_v in revs.items():
                if r_k not in bucket:
                    bucket[r_k] = r_v
                    changed_past = True
        if changed_past:
            lib._cache._atomic_write_json(LIVE_PAST, past)
        data["source"] = "F11-v2-loop"
        atlas._write(ROOT, "11", data)
        export_mapping_csv(data)
        print(f"WRITTEN: {LIVE_11} ({len(data['terms'])} terms), {MAPPING_CSV.name}, past.json updated={changed_past}")


def main() -> None:
    parser = argparse.ArgumentParser(description="F11 v2 迁移与深度自检脚本")
    parser.add_argument("--dry-run", action="store_true", help="仅在内存中构建并校验，绝不修改线上库文件")
    parser.add_argument("--force", action="store_true", help="允许覆盖已为 v>=2 的 library/atlas/11.json")
    args = parser.parse_args()

    data, past_patch = build_new_f11()
    report = validate_f11(data, past_patch)

    print("=== F11 v2 自检统计 ===")
    for k, v in report["stats"].items():
        print(f"  {k}: {v}")

    if not report["ok"]:
        print(f"\n=== 发现 {len(report['errors'])} 项校验错误 ===", file=sys.stderr)
        for e in report["errors"]:
            print(f"  - {e}", file=sys.stderr)
        sys.exit(1)

    print("\nALL CHECKS PASSED (0 errors).")
    if args.dry_run:
        print("[DRY-RUN] 未修改任何线上库文件。")
        return

    apply_migration(data, past_patch, force=args.force)


if __name__ == "__main__":
    main()
