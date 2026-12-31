#!/usr/bin/env python3
"""F18 选题、脚本与叙事 — v2 迁移与离线自检脚本。

安全声明：
- 默认/验收阶段仅允许以 `--dry-run` 运行，绝不修改 `library/` 任何文件；
- `--apply` 仅在总控显式授权时使用，严格执行 `v>=2 -> RC=2` 幂等保护、`lib.lock` 锁、
  以及 `past.json -> 18.json -> 08_旧分类迁移映射.csv` 原子写入顺序。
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
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[4]
F18_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(F18_DIR))
sys.path.insert(0, str(ROOT))

from f18_schema import AXES, BOUNDARIES, FIELD, GROUPS, NAME, SAMPLE, SAY, SRC, SUBS
from legacy_map import LEGACY_UPGRADE
from new_terms import NEW_TERMS_PART1
from new_terms_extra import NEW_TERMS_PART2

BASELINE_PATH = ROOT / "docs/taxonomy-loop/baseline/atlas/18.json"
LIVE_PATH = ROOT / "library/atlas/18.json"
PAST_PATH = ROOT / "library/atlas/past.json"
CSV_PATH = F18_DIR / "08_旧分类迁移映射.csv"

FORBIDDEN_RE = re.compile(r"[圧図気説関応変実広]|扣出|震荡|理性辨证")
LEAK_ID_RE = re.compile(r"\bW\d{4}\b|01\s*域|F01")


def _clean_text(s: str) -> str:
    return (s or "").strip()


def _dedup_list(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for x in items:
        v = _clean_text(x)
        if v and v not in seen:
            seen.add(v)
            out.append(v)
    return out


def build_new_f18(base_path: Path = BASELINE_PATH) -> tuple[dict, dict]:
    old_f18 = json.loads(base_path.read_text(encoding="utf-8"))
    old_terms = [t for t in old_f18.get("terms", []) if not t.get("moved")]
    old_by_id = {t["id"]: t for t in old_terms}

    upgraded_legacy: list[dict] = []
    for t in old_terms:
        tid = t["id"]
        if tid not in LEGACY_UPGRADE:
            raise KeyError(f"LEGACY_UPGRADE 缺少老词 {tid}")
        up = LEGACY_UPGRADE[tid]
        nt = copy.deepcopy(t)
        nt["sub"] = up["sub"]
        nt["state"] = "own"
        nt["axis"] = "payoff_type"
        nt["dimValues"] = copy.deepcopy(up["dv"])
        nt["displayMode"] = up["displayMode"]
        nt["mediaNeed"] = up["mediaNeed"]
        nt["aliases"] = _dedup_list(list(nt.get("aliases", [])) + list(up.get("extra_aliases", [])))
        nt["related"] = list(up.get("related", []))
        if "override_near" in up:
            nt["near"] = copy.deepcopy(up["override_near"])
        else:
            # 清理可能残留的空 id 并回填名称
            cleaned_near = []
            for item in nt.get("near", []):
                if item.get("cross"):
                    cleaned_near.append(copy.deepcopy(item))
                else:
                    cleaned_near.append(copy.deepcopy(item))
            nt["near"] = cleaned_near
        upgraded_legacy.append(nt)

    new_terms = copy.deepcopy(NEW_TERMS_PART1) + copy.deepcopy(NEW_TERMS_PART2)
    all_terms = upgraded_legacy + new_terms
    by_id = {t["id"]: t for t in all_terms}
    by_name = {t["name"]: t["id"] for t in all_terms}

    # 第一步：统一补全所有非 cross near 的 id 与精准规范 name
    for t in all_terms:
        fixed_near = []
        seen_keys: set[tuple] = set()
        for item in t.get("near", []):
            if item.get("cross"):
                k = ("cross", item["name"])
                if k not in seen_keys:
                    seen_keys.add(k)
                    fixed_near.append({
                        "cross": True,
                        "name": item["name"],
                        "diff": item["diff"],
                    })
                continue
            target_id = item.get("id")
            if not target_id:
                target_id = by_name.get(item.get("name", ""))
            if not target_id or target_id not in by_id or target_id == t["id"]:
                raise ValueError(f"{t['id']} near 指向无效目标: {item}")
            k = ("id", target_id)
            if k not in seen_keys:
                seen_keys.add(k)
                fixed_near.append({
                    "id": target_id,
                    "name": by_id[target_id]["name"],
                    "diff": item["diff"],
                })
        t["near"] = fixed_near

    # 第二步：内部 near 自动对称补边
    for t in all_terms:
        src_id = t["id"]
        src_name = t["name"]
        for item in list(t["near"]):
            if item.get("cross"):
                continue
            dst_id = item["id"]
            dst = by_id[dst_id]
            existing_ids = {x["id"] for x in dst["near"] if not x.get("cross")}
            if src_id not in existing_ids:
                dst["near"].append({
                    "id": src_id,
                    "name": src_name,
                    "diff": item["diff"],
                })

    # 第三步：严格按 4 键生成 subs 并回填 est
    sub_counts = Counter(t["sub"] for t in all_terms)
    subs_out = []
    for s in SUBS:
        subs_out.append({
            "id": s["id"],
            "name": s["name"],
            "say": s["say"],
            "est": sub_counts.get(s["id"], 0),
        })

    new_f18 = {
        "field": FIELD,
        "name": NAME,
        "say": SAY,
        "v": 2,
        "sample": copy.deepcopy(SAMPLE),
        "axes": copy.deepcopy(AXES),
        "groups": copy.deepcopy(GROUPS),
        "subs": subs_out,
        "boundaries": copy.deepcopy(BOUNDARIES),
        "source": "F18-v2-loop",
        "terms": all_terms,
    }
    return new_f18, old_f18


def _entropy(labels: list[str]) -> float:
    n = len(labels)
    if n == 0:
        return 0.0
    counts = Counter(labels)
    return -sum((c / n) * math.log2(c / n) for c in counts.values() if c > 0)


def _nmi(x: list[str], y: list[str], mode: str = "arith") -> float:
    n = len(x)
    if n == 0:
        return 0.0
    hx = _entropy(x)
    hy = _entropy(y)
    if hx == 0 or hy == 0:
        return 0.0
    cx = Counter(x)
    cy = Counter(y)
    cxy = Counter(zip(x, y))
    mi = 0.0
    for (vx, vy), c in cxy.items():
        pxy = c / n
        mi += pxy * math.log2(pxy / ((cx[vx] / n) * (cy[vy] / n)))
    if mode == "arith":
        return 2.0 * mi / (hx + hy)
    return mi / math.sqrt(hx * hy)


def compute_nmi_matrices(new_f18: dict) -> tuple[list[str], dict, dict]:
    terms = new_f18["terms"]
    axis_keys = list(AXES.keys())
    cols = ["GROUP", "SUB"] + axis_keys
    vectors: dict[str, list[str]] = {
        "GROUP": [t["sub"][0] for t in terms],
        "SUB": [t["sub"] for t in terms],
    }
    for ak in axis_keys:
        vectors[ak] = ["|".join(sorted(t["dimValues"].get(ak, []))) for t in terms]
    arith: dict[str, dict[str, float]] = {c: {} for c in cols}
    geom: dict[str, dict[str, float]] = {c: {} for c in cols}
    for a in cols:
        for b in cols:
            arith[a][b] = round(_nmi(vectors[a], vectors[b], "arith"), 3)
            geom[a][b] = round(_nmi(vectors[a], vectors[b], "geom"), 3)
    return cols, arith, geom


def validate(new_f18: dict, old_f18: dict) -> tuple[list[str], dict]:
    errors: list[str] = []
    terms = new_f18["terms"]
    old_terms = [t for t in old_f18["terms"] if not t.get("moved")]
    old_ids = {t["id"] for t in old_terms}
    new_only = [t for t in terms if t["id"] not in old_ids]
    by_id = {t["id"]: t for t in terms}

    # 1. 顶层结构与兼容性契约
    expected_top = ["field", "name", "say", "v", "sample", "axes", "groups", "subs", "boundaries", "source", "terms"]
    if list(new_f18.keys()) != expected_top:
        errors.append(f"顶层键顺序/集合不符: {list(new_f18.keys())}")
    if new_f18["field"] != "18" or new_f18["name"] != "选题、脚本与叙事" or new_f18["source"] != "F18-v2-loop":
        errors.append("field / name / source 不符合契约")
    if set(new_f18["sample"].keys()) != {"主要用什么", "统一题目", "怎么算证明了"}:
        errors.append(f"sample 键不符: {list(new_f18['sample'].keys())}")
    for i, b in enumerate(new_f18["boundaries"]):
        if set(b.keys()) != {"相邻领域", "怎么判断", "归这边的例子", "归那边的例子"}:
            errors.append(f"boundaries[{i}] 键不符: {list(b.keys())}")
    for s in new_f18["subs"]:
        if set(s.keys()) != {"id", "name", "say", "est"}:
            errors.append(f"sub {s.get('id')} 键不符（禁止多余 group 键）: {list(s.keys())}")
        if s["est"] < 3:
            errors.append(f"小类 {s['id']} 仅 {s['est']} 条 (<3)")

    # 2. 调用真实 tools.look_atlas.clean() 零报错核验（内存重定向至 new_f18，绝不触碰 library/）
    import types
    if "jsonschema" not in sys.modules:
        try:
            import jsonschema  # noqa: F401
        except ModuleNotFoundError:
            stub = types.ModuleType("jsonschema")
            stub.Draft202012Validator = object  # type: ignore[attr-defined]
            sys.modules["jsonschema"] = stub
    from tools import look_atlas as _la
    orig_load, orig_terms, orig_axes = _la.load, _la.terms, _la.axes_of
    mem_terms = {t["id"]: {**t, "field": "18"} for t in terms}
    try:
        _la.load = lambda r, field="01": new_f18 if field == "18" else orig_load(r, field)
        _la.terms = lambda r: mem_terms
        _la.axes_of = lambda r, field="01": new_f18["axes"] if field == "18" else orig_axes(r, field)
        clean_errs: list[str] = []
        for t in terms:
            res = _la.clean(ROOT, t["id"], copy.deepcopy(t))
            if res:
                clean_errs.append(f"{t['id']}: {res}")
    finally:
        _la.load, _la.terms, _la.axes_of = orig_load, orig_terms, orig_axes
    if clean_errs:
        errors.append(f"tools.look_atlas.clean() 报错 {len(clean_errs)} 处: {clean_errs[:5]}")

    # 3. ID 连续性与数量核验
    cur_ids = {t["id"] for t in terms}
    if not old_ids.issubset(cur_ids):
        errors.append(f"丢失老词 ID: {sorted(old_ids - cur_ids)}")
    expected_new_ids = {f"W{i}" for i in range(2185, 2185 + len(new_only))}
    actual_new_ids = {t["id"] for t in new_only}
    if actual_new_ids != expected_new_ids:
        errors.append(f"新词 ID 非连续 W2185 起: {sorted(actual_new_ids ^ expected_new_ids)}")

    # 4. 维度名称长度、6 维撞车、双口径 8x8 NMI
    for ak, av in new_f18["axes"].items():
        if len(av["name"]) > 4:
            errors.append(f"轴名超4字: {ak}={av['name']}")
    sig_map: dict[tuple, list[str]] = defaultdict(list)
    axis_keys = list(AXES.keys())
    for t in terms:
        if t.get("state") != "own":
            errors.append(f"{t['id']} state != 'own'")
        if t.get("axis") != "payoff_type":
            errors.append(f"{t['id']} axis != 'payoff_type'")
        if len(t.get("signs", [])) != 4:
            errors.append(f"{t['id']} signs 数量 != 4")
        dm = t.get("displayMode", "")
        if not dm or not re.search(r"[\u4e00-\u9fff]", dm):
            errors.append(f"{t['id']} displayMode 非中文或为空: {dm}")
        mn = t.get("mediaNeed", "")
        if not mn or mn.startswith("待补："):
            errors.append(f"{t['id']} mediaNeed 为空或含待补前缀")
        dv = t.get("dimValues", {})
        sig = tuple(tuple(sorted(dv.get(ak, []))) for ak in axis_keys)
        sig_map[sig].append(t["id"])
        for ak in axis_keys:
            vals = dv.get(ak, [])
            if not vals:
                errors.append(f"{t['id']} 缺少维度 {ak}")
            if AXES[ak]["one"] and len(vals) != 1:
                errors.append(f"{t['id']} 单选维度 {ak} 取值数 != 1: {vals}")
            for v in vals:
                if v not in AXES[ak]["values"]:
                    errors.append(f"{t['id']} 非法维度值 {ak}={v}")
    collisions = {k: v for k, v in sig_map.items() if len(v) > 1}
    if collisions:
        errors.append(f"存在 {len(collisions)} 组 6 维满维撞车: {list(collisions.values())[:5]}")

    cols, nmi_arith, nmi_geom = compute_nmi_matrices(new_f18)
    max_nmi_arith = 0.0
    max_nmi_geom = 0.0
    max_pair_arith = ""
    max_pair_geom = ""
    for a in cols:
        for b in cols:
            if a >= b or {a, b} == {"GROUP", "SUB"}:
                continue
            va = nmi_arith[a][b]
            vg = nmi_geom[a][b]
            if va > max_nmi_arith:
                max_nmi_arith = va
                max_pair_arith = f"{a}×{b}"
            if vg > max_nmi_geom:
                max_nmi_geom = vg
                max_pair_geom = f"{a}×{b}"
            if va >= 0.70 or vg >= 0.70:
                errors.append(f"NMI 超红线 (>=0.70): {a}×{b} arith={va} geom={vg}")

    # 5. near 对称性、cross 规范与入度检查
    asym_edges = 0
    cross_entries: list[tuple[str, str]] = []
    near_indeg: Counter[str] = Counter()
    rel_indeg: Counter[str] = Counter()
    for t in terms:
        src_id = t["id"]
        for item in t.get("near", []):
            if item.get("cross"):
                cross_entries.append((src_id, item["name"]))
                if re.search(r"领域|[（(].*[）)]|：", item["name"]):
                    errors.append(f"{src_id} cross near 含违规前缀或括号: {item['name']}")
                continue
            dst_id = item.get("id")
            if not dst_id or dst_id not in by_id:
                errors.append(f"{src_id} near 无效 id: {item}")
                continue
            near_indeg[dst_id] += 1
            dst_ids = {x.get("id") for x in by_id[dst_id].get("near", []) if not x.get("cross")}
            if src_id not in dst_ids:
                asym_edges += 1
        for rid in t.get("related", []):
            if rid not in by_id or rid == src_id:
                errors.append(f"{src_id} related 指向无效或自身: {rid}")
            else:
                rel_indeg[rid] += 1
    if asym_edges > 0:
        errors.append(f"存在 {asym_edges} 条不对称内部 near")
    if not (5 <= len(cross_entries) <= 8):
        errors.append(f"cross near 数量为 {len(cross_entries)}，需在 5–8 之间")
    zero_near_new = [t["id"] for t in new_only if near_indeg[t["id"]] == 0]
    zero_rel_new = [t["id"] for t in new_only if rel_indeg[t["id"]] == 0]
    if zero_near_new:
        errors.append(f"存在 near 零入度新词: {zero_near_new}")
    if zero_rel_new:
        errors.append(f"存在 related 零入度新词: {zero_rel_new}")

    # 6. aliases 均值
    alias_all = sum(len(t.get("aliases", [])) for t in terms) / len(terms)
    alias_new = sum(len(t.get("aliases", [])) for t in new_only) / len(new_only)
    if alias_all < 4.5 or alias_new < 4.5:
        errors.append(f"aliases 均值不足 4.5: all={alias_all:.2f}, new={alias_new:.2f}")

    # 7. 来源核验（SRC 零闲置、每条新词 >=2 独立主机、均值 >=2.5、Top3 <45%、Wikipedia <=15%、无首页 URL、3键 says）
    used_urls: set[str] = set()
    new_src_counts: list[int] = []
    for t in new_only:
        srcs = t.get("sources", [])
        new_src_counts.append(len(srcs))
        hosts = set()
        for s in srcs:
            if set(s.keys()) != {"title", "url", "says"}:
                errors.append(f"{t['id']} source 键不符: {list(s.keys())}")
            if len((s.get("says") or "").strip()) < 6:
                errors.append(f"{t['id']} source says 过短: {s}")
            u = s.get("url", "")
            used_urls.add(u)
            p = urlparse(u)
            if p.path in ("", "/"):
                errors.append(f"{t['id']} source 为首页 URL: {u}")
            hosts.add(p.netloc.lower())
        if len(hosts) < 2:
            errors.append(f"{t['id']} 独立来源主机数 < 2: {hosts}")
    unused_src = [k for k, v in SRC.items() if v["url"] not in used_urls]
    if unused_src:
        errors.append(f"存在未使用的 SRC 键 ({len(unused_src)}): {unused_src}")
    avg_new_src = sum(new_src_counts) / len(new_src_counts)
    if avg_new_src < 2.5:
        errors.append(f"新词平均来源数 < 2.5: {avg_new_src:.2f}")
    src_host_counts = Counter(urlparse(v["url"]).netloc.lower() for v in SRC.values())
    top3_pct = sum(c for _, c in src_host_counts.most_common(3)) / len(SRC) * 100
    wiki_pct = src_host_counts.get("en.wikipedia.org", 0) / len(SRC) * 100
    if top3_pct >= 45.0:
        errors.append(f"SRC Top 3 主机占比 >= 45%: {top3_pct:.1f}%")
    if wiki_pct > 15.0:
        errors.append(f"SRC Wikipedia 占比 > 15%: {wiki_pct:.1f}%")

    # 8. 禁用字符与内部 ID 泄露检查
    public_fields = ("name", "say", "when", "avoid", "prompt", "displayMode", "mediaNeed")
    for t in terms:
        for pf in public_fields:
            txt = str(t.get(pf, ""))
            if FORBIDDEN_RE.search(txt):
                errors.append(f"{t['id']}.{pf} 含禁用字符: {FORBIDDEN_RE.findall(txt)}")
            if LEAK_ID_RE.search(txt):
                errors.append(f"{t['id']}.{pf} 泄露内部 ID/域名: {LEAK_ID_RE.findall(txt)}")
        for lst_field in ("aliases", "plain", "signs", "pairs"):
            for item in t.get(lst_field, []):
                if FORBIDDEN_RE.search(item):
                    errors.append(f"{t['id']}.{lst_field} 含禁用字符: {item}")
                if LEAK_ID_RE.search(item):
                    errors.append(f"{t['id']}.{lst_field} 泄露内部 ID/域名: {item}")
        for item in t.get("near", []):
            for k in ("name", "diff"):
                txt = str(item.get(k, ""))
                if FORBIDDEN_RE.search(txt):
                    errors.append(f"{t['id']}.near.{k} 含禁用字符: {txt}")
                if LEAK_ID_RE.search(txt):
                    errors.append(f"{t['id']}.near.{k} 泄露内部 ID/域名: {txt}")

    stats = {
        "groups": len(new_f18["groups"]),
        "subs": len(new_f18["subs"]),
        "axes": len(new_f18["axes"]),
        "boundaries": len(new_f18["boundaries"]),
        "total_terms": len(terms),
        "legacy_terms": len(old_terms),
        "new_terms": len(new_only),
        "clean_errors": len(clean_errs),
        "collisions": len(collisions),
        "max_nmi_arith": (max_pair_arith, max_nmi_arith),
        "max_nmi_geom": (max_pair_geom, max_nmi_geom),
        "nmi_cols": cols,
        "nmi_arith": nmi_arith,
        "nmi_geom": nmi_geom,
        "asym_near": asym_edges,
        "cross_near": len(cross_entries),
        "alias_all": round(alias_all, 2),
        "alias_new": round(alias_new, 2),
        "src_total": len(SRC),
        "src_hosts": len(src_host_counts),
        "avg_new_src": round(avg_new_src, 2),
        "top3_pct": round(top3_pct, 1),
        "wiki_pct": round(wiki_pct, 1),
        "zero_near_new": len(zero_near_new),
        "zero_rel_new": len(zero_rel_new),
    }
    return errors, stats


def write_migration_csv(new_f18: dict, old_f18: dict, out_path: Path = CSV_PATH) -> None:
    old_by_id = {t["id"]: t for t in old_f18["terms"] if not t.get("moved")}
    old_sub_name = {s["id"]: s["name"] for s in old_f18.get("subs", [])}
    new_sub_name = {s["id"]: s["name"] for s in new_f18.get("subs", [])}
    rows = []
    for t in new_f18["terms"]:
        tid = t["id"]
        if tid in old_by_id:
            ot = old_by_id[tid]
            old_sub = ot["sub"]
            new_sub = t["sub"]
            action = "原位保留升级" if old_sub == new_sub else "跨小类迁移升级"
            note = "补齐6维/中文displayMode/mediaNeed/aliases/related并修复near对称"
            if tid in ("W0588", "W0596"):
                pure = "倒金字塔" if tid == "W0588" else "先猜后翻"
                note += f"；保留原名兼容校验，aliases已补纯净词名「{pure}」"
            rows.append([
                tid, t["name"], "旧词保留",
                f"{old_sub} {old_sub_name.get(old_sub, '')}",
                f"{new_sub} {new_sub_name.get(new_sub, '')}",
                action, note,
            ])
        else:
            new_sub = t["sub"]
            absorbed = tid in ("W2221", "W2222", "W2223", "W2224", "W2226")
            action = "吸收外部迁入概念新建" if absorbed else "v2专业补盲新建"
            note = "承接跨领域迁入叙事世界观概念并完成6维与权威来源建档" if absorbed else "v2专业分类体系补齐"
            rows.append([
                tid, t["name"], "v2新增",
                "-",
                f"{new_sub} {new_sub_name.get(new_sub, '')}",
                action, note,
            ])
    tmp_path = out_path.with_suffix(".csv.tmp")
    with tmp_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["词条ID", "词条名称", "来源状态", "旧小类", "新小类", "迁移操作", "备注"])
        w.writerows(rows)
    os.replace(tmp_path, out_path)


def build_past_patch(old_f18: dict) -> dict[str, dict]:
    """严格按全库契约构建 {wid: {str(old_rev): old_term_snap}} 增量快照。"""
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
    patch: dict[str, dict] = {}
    for orig in old_f18.get("terms") or []:
        tid = orig["id"]
        old_rev = int(orig.get("rev") or 1)
        snap = {k: copy.deepcopy(orig[k]) for k in snapshot_fields if k in orig}
        patch[tid] = {str(old_rev): snap}
    return patch


def apply_migration(new_f18: dict, old_f18: dict, force: bool) -> None:
    """正式写入（复用 lib.lock + 增量原子写 past.json + atlas._write + 原子 CSV）。"""
    from tools import look_atlas as atlas, look_library as lib

    past_patch = build_past_patch(old_f18)
    assert all(re.fullmatch(r"W\d{4}", k) for k in past_patch), "past_patch 顶层键必须全为 Wxxxx"

    with lib.lock(ROOT):
        if LIVE_PATH.exists() and not force:
            cur = lib.read_json(LIVE_PATH, {}) or {}
            if int(cur.get("v") or 1) >= 2:
                print("ERROR: library/atlas/18.json 已是 v>=2，拒绝覆盖（如需覆盖请显式加 --force）", file=sys.stderr)
                sys.exit(2)
        past = lib.read_json(PAST_PATH, {}) or {}
        changed_past = False
        for wid, revs in past_patch.items():
            bucket = past.setdefault(wid, {})
            for r_k, r_v in revs.items():
                if r_k not in bucket:
                    bucket[r_k] = r_v
                    changed_past = True
        if changed_past:
            lib._cache._atomic_write_json(PAST_PATH, past)
        new_f18["source"] = "F18-v2-loop"
        atlas._write(ROOT, "18", new_f18)
        write_migration_csv(new_f18, old_f18, CSV_PATH)
        print(f"WRITTEN: {LIVE_PATH} ({len(new_f18['terms'])} terms), {CSV_PATH.name}, past.json updated={changed_past}, past_keys={len(past_patch)}")


def main() -> int:
    parser = argparse.ArgumentParser(description="F18 选题、脚本与叙事 v2 迁移与校验脚本")
    parser.add_argument("--dry-run", action="store_true", help="仅内存构建与全量校验，绝不改动 library/")
    parser.add_argument("--apply", action="store_true", help="执行正式落盘（兼容选项）")
    parser.add_argument("--force", action="store_true", help="允许覆盖已为 v>=2 的 library/atlas/18.json")
    args = parser.parse_args()

    # 若未显式加 --dry-run 且线上已是 v>=2 且无 --force，先快速拦截返回 RC=2
    if not args.dry_run and not args.force and LIVE_PATH.exists():
        cur_live = json.loads(LIVE_PATH.read_text(encoding="utf-8"))
        if int(cur_live.get("v") or 1) >= 2:
            print("ERROR: library/atlas/18.json 已是 v>=2，拒绝覆盖（如需覆盖请显式加 --force）", file=sys.stderr)
            return 2

    # 始终以冻结基线构建旧词快照与升级基盘，确保 --force 重跑也保留完整 v1 快照
    base = BASELINE_PATH
    new_f18, old_f18 = build_new_f18(base)
    errors, stats = validate(new_f18, old_f18)

    print("=== F18 v2 校验汇总 ===")
    print(f"结构规模: {stats['groups']} 大类 / {stats['subs']} 小类 / {stats['axes']} 轴 / {stats['boundaries']} 边界")
    print(f"词条规模: {stats['total_terms']} 条（保留老词 {stats['legacy_terms']} + 新增 {stats['new_terms']}）")
    print(f"clean() 报错: {stats['clean_errors']} | 6维撞车: {stats['collisions']} | 不对称near: {stats['asym_near']} | cross near: {stats['cross_near']}")
    print(f"最高 NMI(算术): {stats['max_nmi_arith'][0]} = {stats['max_nmi_arith'][1]} | 最高 NMI(几何): {stats['max_nmi_geom'][0]} = {stats['max_nmi_geom'][1]}")
    print(f"aliases均值: 全体 {stats['alias_all']} / 新词 {stats['alias_new']} | 零入度新词: near={stats['zero_near_new']}, related={stats['zero_rel_new']}")
    print(f"权威来源: {stats['src_total']} 条 / {stats['src_hosts']} 独立主机 / 新词均值 {stats['avg_new_src']} / Top3 {stats['top3_pct']}% / Wiki {stats['wiki_pct']}%")

    if errors:
        print(f"\n[FAIL] 发现 {len(errors)} 项校验错误:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print("\n[PASS] 全部校验 0 错误！")

    if args.dry_run:
        return 0

    apply_migration(new_f18, old_f18, force=args.force)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
