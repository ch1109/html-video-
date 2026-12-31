"""F16 程序化视频与创意编程 — v2 迁移与深度自检脚本（严格遵循 --dry-run 纪律）。

用法：
  python3 docs/taxonomy-loop/domains/F16/migrate_f16.py --dry-run
  python3 docs/taxonomy-loop/domains/F16/migrate_f16.py --force   # 仅在评审与合并阶段由总控执行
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
BASELINE_16 = ROOT / "docs/taxonomy-loop/baseline/atlas/16.json"
LIVE_16 = ROOT / "library/atlas/16.json"
LIVE_PAST = ROOT / "library/atlas/past.json"
MAPPING_CSV = DOMAIN_DIR / "08_旧分类迁移映射.csv"

sys.path.insert(0, str(DOMAIN_DIR))
sys.path.insert(0, str(ROOT))

from f16_schema import AXES, BOUNDARIES, FIELD, GROUPS, NAME, SAMPLE, SAY, SRC, SUBS
from legacy_map import LEGACY_UPGRADE
from new_terms import NEW_TERMS
from new_terms_extra import NEW_TERMS_EXTRA

LEAK_RE = re.compile(
    r"待补|待定|注：|(?<![A-Za-z0-9])[A-Z]{1,3}\d{2,4}(?:-\d{1,3})?(?![A-Za-z0-9])|\b(?:TODO|FIXME|TBD|WIP)\b",
    re.I,
)
LEAK_ALLOW = {
    "2D", "3D", "4D", "SDF", "WFC", "FFT", "STFT", "MIDI", "LUT", "GPU", "CPU",
    "RGB", "HSV", "CMYK", "DLA", "IFS", "CSG", "FBM", "PDE", "SVG", "API",
    "GLSL", "WEBGL", "BOIDS", "CA", "FPS", "60FPS", "4K", "1080P", "XY",
    "F1", "F2", "N1", "N2", "N3",
}
FRAMEWORK_FORBIDDEN_RE = re.compile(
    r"Three\.?js|p5\.?js|Processing|TouchDesigner|GLSL|HLSL|Shadertoy|Manim|Remotion|Houdini|Blender|Max/MSP|Hydra|Cables\.gl|OpenFrameworks|Notch",
    re.I,
)
JP_KANJI_RE = re.compile(r"[圧図気説関応変実広]|扣出")
TRAILING_EN_RE = re.compile(r"[（(][A-Za-z0-9\s\-/&+.]+[）)]$")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")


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


def build_new_f16() -> tuple[dict, dict]:
    """基于基线 16.json 构建完整 F16 v2 数据与 past_patch 审计快照。"""
    base = json.loads(BASELINE_16.read_text(encoding="utf-8"))
    old_terms = base.get("terms", [])
    assert len(old_terms) == 37, f"基线词条数异常: {len(old_terms)} != 37"

    all_new_terms = list(NEW_TERMS) + list(NEW_TERMS_EXTRA)
    assert len(all_new_terms) == 47, f"新增词条数异常: {len(all_new_terms)} != 47"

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
        t["axis"] = "visual_emergence"
        t["dimValues"] = copy.deepcopy(up["dv"])
        if up.get("pairs"):
            t["pairs"] = list(up["pairs"])
        if up.get("displayMode"):
            t["displayMode"] = up["displayMode"]
        if up.get("mediaNeed"):
            t["mediaNeed"] = up["mediaNeed"]
        if up.get("related"):
            t["related"] = _dedupe_str_list(list(up["related"]) + list(t.get("related") or []))

        en_lower = str(t.get("en") or "").strip().lower()
        drop_set = set(up.get("aliases_drop") or [])
        base_aliases = [
            a for a in (t.get("aliases") or [])
            if a not in drop_set and str(a).strip().lower() != en_lower
        ]
        if up.get("extra_aliases"):
            base_aliases = list(base_aliases) + [
                a for a in up["extra_aliases"] if str(a).strip().lower() != en_lower
            ]
        t["aliases"] = _dedupe_str_list(base_aliases)

        if up.get("extra_plain"):
            t["plain"] = _dedupe_str_list(list(t.get("plain") or []) + list(up["extra_plain"]))
        if up.get("say"):
            t["say"] = up["say"]
        if up.get("signs"):
            t["signs"] = list(up["signs"])
        elif up.get("extra_sign"):
            cur_signs = list(t.get("signs") or [])
            if up["extra_sign"] not in cur_signs:
                cur_signs.append(up["extra_sign"])
            t["signs"] = cur_signs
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
            elif nname and not nid and nname not in name_to_id:
                n["cross"] = True
                key = ("cross", str(nname))
                if key not in seen_ids:
                    seen_ids.add(key)
                    fixed_near.append(n)
                continue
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

    new_f16 = {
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
    return new_f16, past_patch


def _compute_nmi(xs: list[str], ys: list[str], avg: str = "arithmetic") -> float:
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
    if avg == "geometric":
        return mi / math.sqrt(hx * hy)
    return 2.0 * mi / (hx + hy)


def compute_nmi_matrices(data: dict) -> dict[str, dict[str, dict[str, float]]]:
    """同时计算算术平均与几何平均两套 8×8 NMI 矩阵（6 轴 + GROUP + SUB）。"""
    terms = data["terms"]
    axis_keys = list(data["axes"].keys())
    series: dict[str, list[str]] = {
        "GROUP": [t["sub"][0] for t in terms],
        "SUB": [t["sub"] for t in terms],
    }
    for ak in axis_keys:
        if data["axes"][ak]["one"]:
            series[ak] = [t["dimValues"][ak][0] for t in terms]
        else:
            series[ak] = ["|".join(sorted(t["dimValues"][ak])) for t in terms]
    keys = axis_keys + ["GROUP", "SUB"]
    out: dict[str, dict[str, dict[str, float]]] = {}
    for avg in ("arithmetic", "geometric"):
        mat: dict[str, dict[str, float]] = {}
        for k1 in keys:
            mat[k1] = {}
            for k2 in keys:
                mat[k1][k2] = round(_compute_nmi(series[k1], series[k2], avg=avg), 4)
        out[avg] = mat
    return out


def validate_f16(data: dict, past_patch: dict) -> dict:
    """全面自检：覆盖 7 大类/19 小类/6 正交轴/10 硬边界、禁框架名红线、84 处零泄露清洗、双口径 NMI 与防衰减契约。"""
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
    if len(subs) != 19:
        errors.append(f"小类数应为 19，实际 {len(subs)}")
    if len(axes) != 6:
        errors.append(f"正交维度数应为 6，实际 {len(axes)}")
    if len(data["boundaries"]) != 10:
        errors.append(f"边界数应为 10，实际 {len(data['boundaries'])}")
    if len(terms) != 84:
        errors.append(f"总词条数应为 84，实际 {len(terms)}")

    # 严格禁止以工具/框架/语言名命名大类、小类或词条名
    for g in groups:
        if FRAMEWORK_FORBIDDEN_RE.search(g["name"]):
            errors.append(f"大类名禁用工具/框架名: {g['name']}")
    for s in subs:
        if FRAMEWORK_FORBIDDEN_RE.search(s["name"]):
            errors.append(f"小类名禁用工具/框架名: {s['name']}")
        if int(s.get("est") or 0) < 3:
            errors.append(f"存在薄子组 < 3 词: {s['id']} ({s['est']})")

    for ak, ainfo in axes.items():
        if "group" in ainfo:
            errors.append(f"轴 {ak} 禁止使用 group 字段，必须使用 dims")
        if not isinstance(ainfo.get("dims"), list) or not ainfo["dims"]:
            errors.append(f"轴 {ak} 缺少非空 dims 数组")
        if not isinstance(ainfo.get("ask"), str) or not ainfo["ask"].strip():
            errors.append(f"轴 {ak} 缺少非空 ask")
        if len(str(ainfo.get("name") or "")) > 4:
            errors.append(f"轴 {ak} 名称过长（须 <= 4 字适配 1440px UI）: {ainfo.get('name')}")

    id_to_term = {t["id"]: t for t in terms}
    id_to_name = {t["id"]: t["name"] for t in terms}
    if len(id_to_term) != len(terms):
        errors.append("存在重复词条 ID")

    if data.get("field") != "16":
        errors.append(f"field 不得修改: {data.get('field')}")
    if data.get("name") != "程序化视频与创意编程":
        errors.append(f"领域名不得修改: {data.get('name')} != 程序化视频与创意编程")

    base = json.loads(BASELINE_16.read_text(encoding="utf-8"))
    old_ids = {t["id"] for t in base["terms"]}
    cur_ids = set(id_to_term.keys())
    missing_old = old_ids - cur_ids
    if missing_old:
        errors.append(f"丢失基线旧 ID: {sorted(missing_old)}")

    new_ids = sorted(cur_ids - old_ids)
    expected_new = [f"W{i}" for i in range(2102, 2102 + 47)]
    if new_ids != expected_new:
        errors.append(f"新增 ID 不连续: 期望 {expected_new[0]}–{expected_new[-1]}，实际 {new_ids[:3]}..{new_ids[-3:]}")

    dim_sigs: dict[tuple, list[str]] = {}
    used_urls: set[str] = set()
    indegree: Counter[str] = Counter()
    all_alias_counts: list[int] = []
    new_alias_counts: list[int] = []
    new_source_counts: list[int] = []
    cross_near_count = 0

    for t in terms:
        tid = t["id"]
        is_new = tid not in old_ids

        if FRAMEWORK_FORBIDDEN_RE.search(t["name"]):
            errors.append(f"{tid}: 词条名禁用工具/框架名 -> {t['name']}")
        if t["sub"] not in sub_ids:
            errors.append(f"{tid}: 无效 sub={t['sub']}")
        if t["sub"][0] not in group_ids:
            errors.append(f"{tid}: sub 首字母不在 groups 中")
        if t.get("axis") != first_axis:
            errors.append(f"{tid}: axis={t.get('axis')} != {first_axis}")
        if TRAILING_EN_RE.search(t["name"]):
            errors.append(f"{tid}: name 含尾随英文括号: {t['name']}")

        dm = str(t.get("displayMode") or "").strip()
        if not dm or not CJK_RE.search(dm) or dm == "video_demo":
            errors.append(f"{tid}: displayMode 须为中文人类可读短语，实际 -> {dm!r}")

        en_lower = str(t.get("en") or "").strip().lower()
        for a in t.get("aliases") or []:
            if en_lower and str(a).strip().lower() == en_lower:
                errors.append(f"{tid}: alias 与本词 en 重复 -> {a}")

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
                cross_near_count += 1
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
            if t.get("sourceKey") != f"F16-v2/{tid}":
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
            new_source_counts.append(len(srcs))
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
    avg_new_sources = sum(new_source_counts) / max(1, len(new_source_counts))
    if avg_all_aliases < 4.5:
        errors.append(f"全量 aliases 均值过低: {avg_all_aliases:.2f} < 4.5")
    if avg_new_aliases < 4.5:
        errors.append(f"新增词 aliases 均值过低: {avg_new_aliases:.2f} < 4.5")
    if avg_new_sources < 2.5:
        errors.append(f"新增词平均来源数过低: {avg_new_sources:.2f} < 2.5")
    if cross_near_count < 4:
        errors.append(f"跨域 near (cross: true) 数量过少: {cross_near_count} < 4")

    # 全量公开结构递归扫描（零内部泄露、零日文异体字）
    def _scan_obj(obj, loc: str) -> None:
        if isinstance(obj, str):
            hits = [h for h in LEAK_RE.findall(obj) if h.upper() not in LEAK_ALLOW]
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
    if top3_ratio >= 0.50:
        errors.append(f"SRC Top 3 域名占比过高: {top3_ratio:.1%} >= 50%")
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

    # 双口径 NMI 检查
    nmi_mats = compute_nmi_matrices(data)
    nmi_arith = nmi_mats["arithmetic"][first_axis]["GROUP"]
    nmi_geom = nmi_mats["geometric"][first_axis]["GROUP"]
    if nmi_arith >= 0.70:
        errors.append(f"算术平均 NMI({first_axis}, GROUP) = {nmi_arith:.4f} >= 0.70")
    if nmi_geom >= 0.70:
        errors.append(f"几何平均 NMI({first_axis}, GROUP) = {nmi_geom:.4f} >= 0.70")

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
        errors.append("past_patch 未覆盖全部 37 个基线旧词")

    # 校验 08 迁移映射待复核事项中 Wxxxx（词名）严格与真名一致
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
            "avg_new_sources": round(avg_new_sources, 2),
            "cross_near_count": cross_near_count,
            "nmi_first_axis_group_arith": nmi_arith,
            "nmi_first_axis_group_geom": nmi_geom,
            "collisions_6dim": len(collisions),
            "max_enum": max_enum_info,
            "src_total": len(SRC),
            "src_hosts": len(host_counts),
            "src_top3_ratio": round(top3_ratio, 4),
            "src_wiki_ratio": round(wiki_ratio, 4),
            "unused_src": len(unused_src),
            "zero_indegree_new": len(zero_in_new),
        },
        "nmi_matrices": nmi_mats,
    }


def build_mapping_rows(data: dict) -> list[dict]:
    """生成 08_旧分类迁移映射.csv 全部 37 条老词映射行。"""
    base = json.loads(BASELINE_16.read_text(encoding="utf-8"))
    base_by_id = {t["id"]: t for t in base["terms"]}
    group_name_by_id = {g["id"]: g["name"] for g in data["groups"]}
    review_notes = {
        "W1358": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，并与 W1379（周期铺砌瓦片拼接）完成 6 维消重",
        "W1359": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 B02 向量流场与无散度涡旋",
        "W1360": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 B01 梯度噪声与标量等值场（承接噪声生成）",
        "W1361": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 B03 离散元胞与生物涌现纹（承接元胞自动机）",
        "W1362": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 C01 塑形重组与飘散发射粒子（承接粒子系统）",
        "W1363": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 C01 塑形重组与飘散发射粒子",
        "W1364": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 C02 堆积、路径与力场粒子",
        "W1365": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 C02 堆积、路径与力场粒子",
        "W1366": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 D01 刚体碰撞与约束机构模拟",
        "W1367": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 D02 流体混合、软体与波动场",
        "W1368": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 E01 交互着色器与干涉波场（承接着色器艺术）",
        "W1369": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 E03 递归帧反馈与量化抖动（承接反馈影像）",
        "W1370": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 E03 递归帧反馈与量化抖动",
        "W1371": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 F01 频谱分层与节拍触发映射",
        "W1372": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 F02 环形声纹、轨道与相位图",
        "W1373": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 F02 环形声纹、轨道与相位图",
        "W1374": "已清洗 .when 内部编号泄露、补齐第 4 条 signs，重归 G01 数据艺术与参数化出片",
        "W1375": "与 W1377（噪声等高线波纹）完成 6 维消重并补齐双向 near、中文 displayMode 与 mediaNeed",
        "W1377": "与 W1375（沃罗诺伊晶胞划分）完成 6 维消重，重归 B01 梯度噪声与标量等值场",
        "W1379": "与 W1358（网格参数化图案）完成 6 维消重并补齐双向 near、中文 displayMode 与 mediaNeed",
        "W1380": "已清洗 .when/.avoid 内部编号泄露，重归 C01 塑形重组与飘散发射粒子",
        "W1382": "已清洗 .when/.avoid 内部编号泄露，重归 D01 刚体碰撞与约束机构模拟",
        "W1386": "已清洗 .when/.avoid 内部编号泄露，重归 E01 交互着色器与干涉波场",
        "W1387": "已清洗 .when/.avoid 内部编号泄露，重归 E02 距离场光线步进与域扭曲",
        "W1388": "已清洗 .when/.avoid 内部编号泄露，重归 E02 距离场光线步进与域扭曲",
        "W1389": "已清洗 .when 内部编号泄露，并与 W1391（实时音频时域示波）完成 6 维消重，重归 F01",
        "W1390": "已清洗 .when 内部编号泄露，重归 F01 频谱分层与节拍触发映射",
        "W1391": "与 W1389（强弱拍事件盖印）完成 6 维消重，重归 F01 频谱分层与节拍触发映射",
        "W1393": "已清洗 .when 内部编号泄露，重归 G01 数据艺术与参数化出片",
        "W1394": "重归 G01 数据艺术与参数化出片，与 W2142（沉浸数据雕塑与数据艺术）协同承接数据艺术",
    }
    rows = []
    for t in data["terms"]:
        tid = t["id"]
        if tid in base_by_id:
            bt = base_by_id[tid]
            moved_group = bt["sub"][0] != t["sub"][0]
            moved_sub = bt["sub"] != t["sub"]
            if moved_group:
                reason = f"跨大类重组（{bt['sub']}→{t['sub']}）：依底层算法家族与渲染管线归入「{group_name_by_id[t['sub'][0]]}」，原ID与资产挂链全保留"
            elif moved_sub:
                reason = f"同大类细分归位（{bt['sub']}→{t['sub']}）：补齐 6 维标签、双向 near、中文 displayMode 与 mediaNeed"
            else:
                reason = f"原位升级（{t['sub']}）：保留原ID与资产挂链，升级 6 正交轴、清洗泄露、补齐中文 displayMode 与双向 near"
            note = review_notes.get(tid) or "已补齐 6 维、中文 displayMode、mediaNeed 与双向 near"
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
    rows = build_mapping_rows(data)
    tmp_path = MAPPING_CSV.with_suffix(".csv.tmp")
    with open(tmp_path, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp_path, MAPPING_CSV)
    return MAPPING_CSV


def apply_migration(data: dict, past_patch: dict, force: bool) -> None:
    """正式写入（加 lib.lock；先原子写 past.json，再写 16.json，最后原子写 CSV）。"""
    from tools import look_atlas as atlas, look_library as lib

    with lib.lock(ROOT):
        if LIVE_16.exists() and not force:
            cur = lib.read_json(LIVE_16, {}) or {}
            if int(cur.get("v") or 1) >= 2:
                print("ERROR: library/atlas/16.json 已是 v>=2，拒绝覆盖（如需覆盖请显式加 --force）", file=sys.stderr)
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
        data["source"] = "F16-v2-loop"
        atlas._write(ROOT, "16", data)
        export_mapping_csv(data)
        print(f"WRITTEN: {LIVE_16} ({len(data['terms'])} terms), {MAPPING_CSV.name}, past.json updated={changed_past}")


def main() -> None:
    parser = argparse.ArgumentParser(description="F16 v2 迁移与深度自检脚本")
    parser.add_argument("--dry-run", action="store_true", help="仅在内存中构建并校验，绝不修改线上库文件")
    parser.add_argument("--force", action="store_true", help="允许覆盖已为 v>=2 的 library/atlas/16.json")
    args = parser.parse_args()

    data, past_patch = build_new_f16()
    report = validate_f16(data, past_patch)

    print("=== F16 v2 自检统计 ===")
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
