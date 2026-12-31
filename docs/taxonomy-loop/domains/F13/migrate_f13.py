"""F13 剪辑手法与节奏 — v2 迁移与深度自检脚本（严格遵循 --dry-run 纪律）。

用法：
  python3 docs/taxonomy-loop/domains/F13/migrate_f13.py --dry-run
  python3 docs/taxonomy-loop/domains/F13/migrate_f13.py --force   # 仅在评审与合并阶段由总控执行
"""
from __future__ import annotations

import argparse
import copy
import csv
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[4]
DOMAIN_DIR = Path(__file__).resolve().parent
BASELINE_13 = ROOT / "docs/taxonomy-loop/baseline/atlas/13.json"
LIVE_13 = ROOT / "library/atlas/13.json"
LIVE_PAST = ROOT / "library/atlas/past.json"
MAPPING_CSV = DOMAIN_DIR / "08_旧分类迁移映射.csv"

sys.path.insert(0, str(DOMAIN_DIR))
sys.path.insert(0, str(ROOT))

from f13_schema import AXES, BOUNDARIES, FIELD, GROUPS, NAME, SAMPLE, SAY, SRC, SUBS
from legacy_map import LEGACY_UPGRADE
from new_terms import NEW_TERMS
from new_terms_extra import NEW_TERMS_EXTRA

LEAK_RE = re.compile(
    r"待补|待定|注：|(?<![A-Za-z0-9])[A-Z]{1,3}\d{2,4}(?:-\d{1,3})?(?![A-Za-z0-9])|\b(?:TODO|FIXME|TBD|WIP)\b",
    re.I,
)
LEAK_ALLOW = {
    "H264", "H265", "AV1", "B2B", "B2C", "S35", "TVC", "MV", "EDL", "XML",
    "AAF", "OMF", "BPM", "ASL", "FPS", "LUFS", "DBFS", "VHS",
}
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


def build_new_f13() -> tuple[dict, dict]:
    """基于基线 13.json 构建完整 F13 v2 数据与 past_patch 审计快照。"""
    base = json.loads(BASELINE_13.read_text(encoding="utf-8"))
    old_terms = base.get("terms", [])
    assert len(old_terms) == 50, f"基线词条数异常: {len(old_terms)} != 50"

    all_new_terms = list(NEW_TERMS) + list(NEW_TERMS_EXTRA)
    assert len(all_new_terms) == 40, f"新增词条数异常: {len(all_new_terms)} != 40"

    id_to_name: dict[str, str] = {}
    name_to_id: dict[str, str] = {}
    for t in old_terms:
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]
    for t in all_new_terms:
        assert t["id"] not in id_to_name, f"ID 冲突: {t['id']}"
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]

    upgraded_terms: list[dict] = []
    past_patch: dict[str, dict] = {}
    snapshot_fields = (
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

        t["sub"] = up["sub"]
        t["axis"] = "murch_priority"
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
            if nid and not nname and nid in id_to_name:
                n["name"] = id_to_name[nid]
            elif nname and not nid and nname in name_to_id:
                n["id"] = name_to_id[nname]
            key = (str(n.get("id") or ""), str(n.get("name") or ""))
            if key not in seen_ids:
                seen_ids.add(key)
                fixed_near.append(n)
        t["near"] = fixed_near
        t["rev"] = int(orig.get("rev") or 1) + 1
        upgraded_terms.append(t)

    sub_order = {s["id"]: i for i, s in enumerate(SUBS)}
    all_terms = upgraded_terms + copy.deepcopy(all_new_terms)

    # 保证全部内部 near 100% 双向对称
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
        s_copy = copy.deepcopy(s)
        s_copy["est"] = sub_counts[s["id"]]
        subs_out.append(s_copy)

    new_f13 = {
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
    return new_f13, past_patch


def _compute_nmi(xs: list[str], ys: list[str]) -> float:
    n = len(xs)
    if n == 0:
        return 0.0
    cx = Counter(xs)
    cy = Counter(ys)
    cxy = Counter(zip(xs, ys))
    hx = -sum((v / n) * math.log2(v / n) for v in cx.values())
    hy = -sum((v / n) * math.log2(v / n) for v in cy.values())
    if hx == 0 or hy == 0:
        return 0.0
    mi = sum(
        (v / n) * math.log2((v * n) / (cx[x] * cy[y]))
        for (x, y), v in cxy.items()
    )
    return 2.0 * mi / (hx + hy)


def compute_nmi_matrix(data: dict) -> dict[str, dict[str, float]]:
    """计算全部 6 轴对大类(group)及全部轴对轴两两 NMI 矩阵。"""
    terms = data["terms"]
    axis_keys = list(data["axes"].keys())
    series: dict[str, list[str]] = {"group": [t["sub"][0] for t in terms]}
    for ak in axis_keys:
        if data["axes"][ak]["one"]:
            series[ak] = [t["dimValues"][ak][0] for t in terms]
        else:
            series[ak] = ["|".join(sorted(t["dimValues"][ak])) for t in terms]
    keys = ["group"] + axis_keys
    mat: dict[str, dict[str, float]] = {}
    for k1 in keys:
        mat[k1] = {}
        for k2 in keys:
            mat[k1][k2] = round(_compute_nmi(series[k1], series[k2]), 4)
    return mat


def validate_f13(data: dict, past_patch: dict) -> dict:
    """全面自检：覆盖单测锚点(J 切/L 切/域名)、W1991 承接词、全部防衰减契约、双向近邻、零泄露、来源多样性、正交 NMI 与无撞车。"""
    errors: list[str] = []
    terms = data["terms"]
    subs = data["subs"]
    groups = data["groups"]
    axes = data["axes"]
    sub_ids = {s["id"] for s in subs}
    group_ids = {g["id"] for g in groups}
    axis_keys = list(axes.keys())
    first_axis = axis_keys[0]

    if len(groups) != 7:
        errors.append(f"大类数应为 7，实际 {len(groups)}")
    if len(subs) != 17:
        errors.append(f"小类数应为 17，实际 {len(subs)}")
    if len(axes) != 6:
        errors.append(f"正交维度数应为 6，实际 {len(axes)}")
    if len(data["boundaries"]) != 10:
        errors.append(f"边界数应为 10，实际 {len(data['boundaries'])}")
    if len(terms) != 90:
        errors.append(f"总词条数应为 90，实际 {len(terms)}")

    for ak, ainfo in axes.items():
        if "group" in ainfo:
            errors.append(f"轴 {ak} 禁止使用 group 字段，必须使用 dims")
        if not isinstance(ainfo.get("dims"), list) or not ainfo["dims"]:
            errors.append(f"轴 {ak} 缺少非空 dims 数组")
        if not isinstance(ainfo.get("ask"), str) or not ainfo["ask"].strip():
            errors.append(f"轴 {ak} 缺少非空 ask")

    for s in subs:
        if int(s.get("est") or 0) < 3:
            errors.append(f"存在薄子组 < 3 词: {s['id']} ({s['est']})")

    id_to_term = {t["id"]: t for t in terms}
    id_to_name = {t["id"]: t["name"] for t in terms}
    if len(id_to_term) != len(terms):
        errors.append("存在重复词条 ID")

    # 核心单测硬锚点保护：
    # 1) tests/test_look_intake_ft.py:100 -> domain name == "剪辑手法与节奏"
    if data.get("field") != "13":
        errors.append(f"field 不得修改: {data.get('field')}")
    if data.get("name") != "剪辑手法与节奏":
        errors.append(f"领域名不得修改: {data.get('name')} != 剪辑手法与节奏")

    # 2) tests/test_look_catalog.py:62 -> "J 切" (W0758) & "L 切" (W0759)
    w0758 = id_to_term.get("W0758")
    if not w0758 or w0758.get("name") != "J 切":
        errors.append(f"单测硬锚点 W0758 异常: {w0758.get('name') if w0758 else 'MISSING'} != J 切")
    else:
        j_pool = set(w0758.get("aliases") or []) | set(w0758.get("plain") or [])
        if not ("声音提前" in j_pool or "声先画后" in j_pool):
            errors.append("W0758(J 切) 须在 aliases/plain 中保留「声音提前」或「声先画后」")
    w0759 = id_to_term.get("W0759")
    if not w0759 or w0759.get("name") != "L 切":
        errors.append(f"单测硬锚点 W0759 异常: {w0759.get('name') if w0759 else 'MISSING'} != L 切")

    # 3) 跨领域迁入缺口承接词：W1991 档案影像拼贴剪辑 (D02)
    w1991 = id_to_term.get("W1991")
    if not w1991 or w1991.get("name") != "档案影像拼贴剪辑" or w1991.get("sub") != "D02":
        errors.append(f"跨域迁入承接词 W1991 异常: {w1991}")

    # 保护全部 50 个旧 ID
    base = json.loads(BASELINE_13.read_text(encoding="utf-8"))
    old_ids = {t["id"] for t in base["terms"]}
    cur_ids = set(id_to_term.keys())
    missing_old = old_ids - cur_ids
    if missing_old:
        errors.append(f"丢失基线旧 ID: {sorted(missing_old)}")

    # 新增 ID 连续性（W1976–W2015）
    new_ids = sorted(cur_ids - old_ids)
    expected_new = [f"W{i}" for i in range(1976, 1976 + 40)]
    if new_ids != expected_new:
        errors.append(f"新增 ID 不连续: 期望 {expected_new[0]}–{expected_new[-1]}，实际 {new_ids[:3]}..{new_ids[-3:]}")

    dim_sigs: dict[tuple, list[str]] = {}
    used_urls: set[str] = set()
    indegree: Counter[str] = Counter()
    all_alias_counts: list[int] = []
    new_alias_counts: list[int] = []

    for t in terms:
        tid = t["id"]
        is_new = tid not in old_ids

        if t["sub"] not in sub_ids:
            errors.append(f"{tid}: 无效 sub={t['sub']}")
        if t["sub"][0] not in group_ids:
            errors.append(f"{tid}: sub 首字母不在 groups 中")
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
                errors.append(f"{tid}: 单选轴 {ak} 有 {len(vals)} 个值: {vals}")
            for v in vals:
                if v not in axes[ak]["values"]:
                    errors.append(f"{tid}: 维度 {ak} 含非法枚举值: {v}")
            sig_parts.append((ak, tuple(sorted(vals))))
        dim_sigs.setdefault(tuple(sig_parts), []).append(tid)

        for n in t.get("near") or []:
            if n.get("cross"):
                if not str(n.get("name") or "").strip() or not str(n.get("diff") or "").strip():
                    errors.append(f"{tid}: cross near 缺少 name 或 diff: {n}")
                continue
            nid = n.get("id")
            nname = n.get("name")
            if not nid or not nname:
                errors.append(f"{tid}: near 缺少 id 或 name: {n}")
            elif nid not in id_to_name:
                errors.append(f"{tid}: near 引用未知 id={nid}")
            elif id_to_name[nid] != nname:
                errors.append(f"{tid}: near 名字漂移 id={nid} 期望 '{id_to_name[nid]}' 实际 '{nname}'")
            else:
                indegree[nid] += 1

        for rid in t.get("related") or []:
            if rid in id_to_term:
                indegree[rid] += 1

        all_alias_counts.append(len(t.get("aliases") or []))
        if len(t.get("signs") or []) != 4:
            errors.append(f"{tid}: signs 须为 4 条，实际 {len(t.get('signs') or [])}")
        mn = str(t.get("mediaNeed") or "").strip()
        if not mn or mn.startswith("待补"):
            errors.append(f"{tid}: mediaNeed 为空或含待补前缀 -> {mn}")

        if is_new:
            if t.get("sourceKey") != f"F13-v2/{tid}":
                errors.append(f"{tid}: sourceKey 异常 -> {t.get('sourceKey')}")
            new_alias_counts.append(len(t.get("aliases") or []))
            if "knobs" in t:
                errors.append(f"{tid}: 禁止使用 knobs 字段")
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
                errors.append(f"{tid}: 来源独立主机域名少于 2 个 -> {hosts}")
            for s in srcs:
                u = s.get("url", "")
                used_urls.add(u)
                parsed = urlparse(u)
                if parsed.path in ("", "/"):
                    errors.append(f"{tid}: 来源为根首页 URL -> {u}")

    avg_all_aliases = sum(all_alias_counts) / max(1, len(all_alias_counts))
    avg_new_aliases = sum(new_alias_counts) / max(1, len(new_alias_counts))
    if avg_all_aliases < 4.5:
        errors.append(f"全量 aliases 均值过低: {avg_all_aliases:.2f} < 4.5")
    if avg_new_aliases < 4.5:
        errors.append(f"新增词 aliases 均值过低: {avg_new_aliases:.2f} < 4.5")

    # 全量公开结构递归扫描（零内部泄露、零日文异体字）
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

    # 跨词重名 aliases 校验
    alias_owners: dict[str, list[str]] = {}
    for t in terms:
        for a in t.get("aliases") or []:
            alias_owners.setdefault(str(a).strip().lower(), []).append(t["id"])
    dup_aliases = {a: ws for a, ws in alias_owners.items() if len(ws) > 1}
    if dup_aliases:
        errors.append(f"存在跨词重名 aliases: {dup_aliases}")

    # SRC 覆盖与域名多样性
    all_src_urls = {v["url"]: k for k, v in SRC.items()}
    unused_src = [k for u, k in all_src_urls.items() if u not in used_urls]
    if unused_src:
        errors.append(f"SRC 存在未被新增词引用的冗余条目: {unused_src}")
    host_counts = Counter(urlparse(v["url"]).netloc for v in SRC.values())
    top3_sum = sum(c for _, c in host_counts.most_common(3))
    top3_ratio = top3_sum / len(SRC)
    if top3_ratio >= 0.65:
        errors.append(f"SRC Top 3 域名占比过高: {top3_ratio:.1%} >= 65%")
    wiki_ratio = host_counts.get("en.wikipedia.org", 0) / len(SRC)
    if wiki_ratio > 0.15:
        errors.append(f"Wikipedia 占比过高: {wiki_ratio:.1%} > 15%")

    # 全量双向 near 对称性检查
    asymmetric_pairs = []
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
                asymmetric_pairs.append((tid, nid))
    if asymmetric_pairs:
        errors.append(f"双向 near 不对称: {asymmetric_pairs}")

    # 6 维组合撞车检测
    collisions = {k: v for k, v in dim_sigs.items() if len(v) > 1}
    if collisions:
        errors.append(f"6 维完全撞车词组 ({len(collisions)} 组): {list(collisions.values())}")

    # NMI 检查
    nmi_mat = compute_nmi_matrix(data)
    nmi_first_group = nmi_mat[first_axis]["group"]
    if nmi_first_group >= 0.70:
        errors.append(f"NMI({first_axis}, group) = {nmi_first_group:.4f} >= 0.70")

    # 单枚举值占比 <= 80%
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
                errors.append(f"枚举值过度集中 > 80%: {ak}={v} ({c}/{len(terms)}={ratio:.1%})")

    # 零入度新增词检查
    zero_in_new = [tid for tid in new_ids if indegree[tid] == 0]
    if zero_in_new:
        errors.append(f"存在零入度新增词条: {zero_in_new}")

    if set(past_patch.keys()) != old_ids:
        errors.append("past_patch 未覆盖全部 50 个基线旧词")

    # 校验 08 迁移映射待复核事项中 Wxxxx（词名）严格与真名一致，杜绝错位
    for row in build_mapping_rows(data):
        note_str = row.get("待复核事项") or ""
        for wid_ref, wname_ref in re.findall(r"(W\d{4})（([^）]+)）", note_str):
            if wid_ref in id_to_name and id_to_name[wid_ref] != wname_ref:
                errors.append(f"review_notes 词名错位: {row['原词条ID']} 提到 {wid_ref}（{wname_ref}），真名应为「{id_to_name[wid_ref]}」")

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
            "avg_all_aliases": round(avg_all_aliases, 2),
            "avg_new_aliases": round(avg_new_aliases, 2),
            "nmi_first_axis_group": nmi_first_group,
            "collisions_6dim": len(collisions),
            "max_enum": max_enum_info,
            "src_total": len(SRC),
            "src_hosts": len(host_counts),
            "src_top3_ratio": round(top3_ratio, 4),
            "unused_src": len(unused_src),
            "zero_indegree_new": len(zero_in_new),
            "anchors": f"J={w0758['id']}:{w0758['name']} | L={w0759['id']}:{w0759['name']} | Collage={w1991['id']}:{w1991['name']}({w1991['sub']})",
        },
        "nmi_matrix": nmi_mat,
    }


def build_mapping_rows(data: dict) -> list[dict]:
    """生成 08_旧分类迁移映射.csv 全部 50 条老词映射行。"""
    base = json.loads(BASELINE_13.read_text(encoding="utf-8"))
    base_by_id = {t["id"]: t for t in base["terms"]}
    group_name_by_id = {g["id"]: g["name"] for g in data["groups"]}
    three_sign_ids = {"W0755", "W0756"} | {f"W{i}" for i in range(758, 773)}
    review_notes = {
        "W0756": "已补齐第 4 条 signs（3->4），并与 W0757（插入镜头）完成 6 维消重",
        "W0757": "已与 W0756（反应镜头）完成 6 维消重，并补充双向近邻与 mediaNeed",
        "W0758": "单测硬锚点锁定名称「J 切」，保留「声音提前」「声先画后」「J切」别名，并补齐第 4 条 signs（3->4）",
        "W0759": "单测硬锚点锁定名称「L 切」，补「L切」别名，并补齐第 4 条 signs（3->4）与双向近邻",
        "W0826": "已与 W0842（音频剪口微淡化）完成 6 维消重，并补充双向近邻与 mediaNeed",
        "W0842": "已与 W0826（声音匹配硬切）完成 6 维消重，并补充双向近邻与 mediaNeed",
    }
    rows = []
    for t in data["terms"]:
        tid = t["id"]
        if tid in base_by_id:
            bt = base_by_id[tid]
            moved_group = bt["sub"][0] != t["sub"][0]
            moved_sub = bt["sub"] != t["sub"]
            if moved_group:
                reason = f"跨大类重组（{bt['sub']}→{t['sub']}）：依专业剪辑层级归入「{group_name_by_id[t['sub'][0]]}」，原ID与资产挂链全保留"
            elif moved_sub:
                reason = f"同大类细分归位（{bt['sub']}→{t['sub']}）：依细化工艺重排并补齐双向 near、mediaNeed 与 6 维标签"
            else:
                reason = f"原位升级（{t['sub']}）：保留原ID与资产挂链，升级为 6 正交轴、双向 near、mediaNeed 与对照样片规范"
            note = review_notes.get(tid)
            if not note:
                if tid in three_sign_ids:
                    note = "已补齐第 4 条 signs（3->4）并补齐双向 near 与 mediaNeed"
                elif moved_group:
                    note = "跨大类语义抽检已通过"
                else:
                    note = "无"
            rows.append({
                "原词条ID": tid,
                "原名称": bt["name"],
                "原小类": bt["sub"],
                "新小类": t["sub"],
                "新大类": f"{t['sub'][0]} {group_name_by_id[t['sub'][0]]}",
                "原主轴": bt.get("axis", ""),
                "新主轴": t["axis"],
                "原rev": int(bt.get("rev") or 1),
                "新rev": int(t.get("rev") or 2),
                "迁移方式": "跨大类迁入" if moved_group else ("细分归位" if moved_sub else "保留ID升级归类"),
                "处理依据": reason,
                "待复核事项": note,
            })
    return rows


def export_mapping_csv(data: dict) -> Path:
    import os
    rows = build_mapping_rows(data)
    tmp_path = MAPPING_CSV.with_suffix(".csv.tmp")
    with open(tmp_path, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp_path, MAPPING_CSV)
    return MAPPING_CSV


def apply_migration(data: dict, past_patch: dict, force: bool) -> None:
    """正式写入（加 lib.lock；先原子写 past.json，再写 13.json，最后原子写 CSV）。"""
    from tools import look_atlas as atlas, look_library as lib

    with lib.lock(ROOT):
        if LIVE_13.exists() and not force:
            cur = lib.read_json(LIVE_13, {}) or {}
            if int(cur.get("v") or 1) >= 2:
                print("ERROR: library/atlas/13.json 已是 v>=2，拒绝覆盖（如需覆盖请显式加 --force）", file=sys.stderr)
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
        data["source"] = "F13-v2-loop"
        atlas._write(ROOT, "13", data)
        export_mapping_csv(data)
        print(f"WRITTEN: {LIVE_13} ({len(data['terms'])} terms), {MAPPING_CSV.name}, past.json updated={changed_past}")


def main() -> None:
    parser = argparse.ArgumentParser(description="F13 v2 迁移与深度自检脚本")
    parser.add_argument("--dry-run", action="store_true", help="仅在内存中构建并校验，绝不修改线上库文件")
    parser.add_argument("--force", action="store_true", help="允许覆盖已为 v>=2 的 library/atlas/13.json")
    args = parser.parse_args()

    data, past_patch = build_new_f13()
    report = validate_f13(data, past_patch)

    print("=== F13 v2 自检统计 ===")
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
