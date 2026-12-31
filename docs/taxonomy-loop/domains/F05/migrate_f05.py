#!/usr/bin/env python3
"""F05 色彩与材质设计 — 无损幂等迁移脚本（v2 反向审计精修版，支持 --dry-run 与 --force 防误覆写保护）。

功能：
1. 读取重构前基线 docs/taxonomy-loop/baseline/atlas/05.json（确保重复运行完全幂等）
2. 保留全部 47 个旧词条原 Wxxxx ID（W0845–W0861、W0880–W0909），含测试强保护词条 W0897（阳极氧化磨砂金属），rev += 1 并写入 past.json 快照
3. 合并新增/拆分 67 个高价值独立专业词条（W1620–W1686）→ 共计 114 活词条
4. 统一规范 near：支持旧词条 extra_near 双向辨析合并、新词条自动回填 name、内部缺 id 回填及跨领域 cross: True 标记
5. 支持旧词条 replace_params 精细补充明度口径（CIE Lab L* / HSB/HSL），并严防对外字段及 boundaries 泄露内部编号
6. 更新 doc["sample"]["统一题目"] 为新大类口径（配色 A–E；材质与纹样工艺 F–J），并保持顶层 doc["name"] = "色彩与材质" 与基线一致
7. 正式写盘加锁（lib.lock）并默认拒绝覆写已处于 v>=2 的线上 05.json（需显式 --force 放行）
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
for p in (str(ROOT), str(HERE)):
    if p not in sys.path:
        sys.path.insert(0, p)

from f05_schema import AXES, BOUNDARIES, GROUPS, SRC, SUBS  # noqa: E402
from legacy_map import LEGACY_UPGRADE  # noqa: E402
from new_terms import NEW_TERMS  # noqa: E402
from new_terms_extra import NEW_TERMS_EXTRA  # noqa: E402

BASELINE_05 = ROOT / "docs/taxonomy-loop/baseline/atlas/05.json"
MAPPING_CSV = HERE / "08_旧分类迁移映射.csv"

# 经核查两枚未挂链 V05 资产：
# 1. N177（整片冷色只剩一人）：media.json 备注「都是正常颜色」，切勿盲目挂 demo，已提醒主控人肉复核实际画面；
# 2. N849（色彩脚本）：已挂链 F12 W1397 demo，按 F05/F12 边界归属灯光、影调与调色。
# 故本次清空跨库新增挂链，保持 NEW_LINKS = []。
NEW_LINKS: list[tuple[str, str, str, str]] = []

LEAK_RE = re.compile(r"待补|注：|(?<![A-Za-z0-9])[WENSF]\d{2,4}(?![A-Za-z0-9])")


def _check_no_leak(term: dict) -> None:
    tid = term["id"]
    chunks: list[str] = []
    for field in ("say", "when", "avoid", "prompt", "displayMode"):
        v = term.get(field)
        if isinstance(v, str) and v:
            chunks.append(f"{field}:{v}")
    for field in ("signs", "plain", "pairs"):
        vals = term.get(field) or []
        for idx, item in enumerate(vals):
            if isinstance(item, str) and item:
                chunks.append(f"{field}[{idx}]:{item}")
    for chunk in chunks:
        m = LEAK_RE.search(chunk)
        assert not m, f"{tid} 对外字段含泄露编号或备注标记 ({m.group(0)}): {chunk[:120]}"


def _check_boundaries_no_leak(boundaries: list[dict]) -> None:
    for idx, b in enumerate(boundaries):
        for k, v in b.items():
            if isinstance(v, str) and v:
                m = LEAK_RE.search(v)
                assert not m, f"boundaries[{idx}].{k} 含泄露编号或备注标记 ({m.group(0)}): {v[:120]}"


def build_new_f05() -> tuple[dict, list[dict], dict]:
    base_doc = json.loads(BASELINE_05.read_text("utf-8"))
    base_terms = base_doc["terms"]
    assert len(base_terms) == 47, f"基线词条数异常：{len(base_terms)}"

    _check_boundaries_no_leak(BOUNDARIES)

    all_new_raw = [dict(t) for t in (*NEW_TERMS, *NEW_TERMS_EXTRA)]
    sub_ids = {s["id"] for s in SUBS}
    all_ids = {t["id"] for t in base_terms} | {t["id"] for t in all_new_raw}
    id_to_name = {t["id"]: t["name"] for t in base_terms}
    name_to_id = {t["name"]: t["id"] for t in base_terms}
    for t in all_new_raw:
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]

    # 校验新词条 ID 严格从 W1620 起连续递增
    expected_new_ids = [f"W{1620 + i}" for i in range(len(all_new_raw))]
    actual_new_ids = [t["id"] for t in all_new_raw]
    assert actual_new_ids == expected_new_ids, (
        f"新词 ID 非严格从 W1620 连续递增: 期望 {expected_new_ids[:5]}..{expected_new_ids[-3:]}, "
        f"实际 {actual_new_ids[:5]}..{actual_new_ids[-3:]}"
    )

    past_patch: dict[str, dict] = {}
    csv_rows: list[dict] = []
    upgraded_terms: list[dict] = []

    for bt in base_terms:
        tid = bt["id"]
        if tid not in LEGACY_UPGRADE:
            raise KeyError(f"旧词条 {tid} ({bt['name']}) 缺少升级映射")
        up = LEGACY_UPGRADE[tid]
        new_sub = up["sub"]
        assert new_sub in sub_ids, f"{tid} 非法小类 {new_sub}"

        old_rev = int(bt.get("rev", 1))
        past_patch[tid] = {
            str(old_rev): {
                k: bt[k]
                for k in ("say", "signs", "near", "axis", "en", "plain")
                if k in bt
            }
        }

        dv = {k: list(dict.fromkeys(v)) for k, v in up["dv"].items()}
        for k, vals in dv.items():
            assert k in AXES, f"{tid} 未知维度 {k}"
            if AXES[k]["one"]:
                assert len(vals) == 1, f"{tid} 单选轴违规 {k}: {vals}"
            allowed = set(AXES[k]["values"])
            assert set(vals) <= allowed, f"{tid} 非法维度值 {k}: {set(vals) - allowed}"

        # 规范 near：回填内部缺 id、跨领域标 cross: True，并合并 extra_near 双向辨析
        norm_near = []
        seen_near_ids: set[str] = set()
        for n in [*(bt.get("near") or []), *(up.get("extra_near") or [])]:
            entry = dict(n)
            if not entry.get("id"):
                matched = name_to_id.get(entry.get("name", ""))
                if matched:
                    entry["id"] = matched
                else:
                    entry["cross"] = True
            elif not entry.get("name") and entry["id"] in id_to_name:
                entry["name"] = id_to_name[entry["id"]]
            nid = entry.get("id")
            if nid:
                if nid in seen_near_ids:
                    continue
                seen_near_ids.add(nid)
            norm_near.append(entry)

        remove_set = set(up.get("remove_aliases") or [])
        base_aliases = [a for a in (bt.get("aliases") or []) if a not in remove_set]
        aliases = list(dict.fromkeys([*base_aliases, *(up.get("extra_aliases") or [])]))
        plain = list(
            dict.fromkeys([*(bt.get("plain") or []), *(up.get("extra_plain") or [])])
        )
        related = list(
            dict.fromkeys(r for r in (up.get("related") or []) if r in all_ids and r != tid)
        )

        # 来源替换（如需替换基线来源）
        replace_map = up.get("replace_source_urls") or {}
        norm_sources = []
        for s in bt["sources"]:
            if s.get("url") in replace_map:
                norm_sources.append(SRC[replace_map[s["url"]]])
            else:
                norm_sources.append(dict(s))

        # 参数口径精准增补（仅当 replace_params 显式指定旧字符串替换时生效）
        norm_params = [dict(p) for p in (bt.get("params") or [])]
        param_reps = up.get("replace_params") or {}
        if param_reps:
            for p in norm_params:
                for pk, pv in list(p.items()):
                    if isinstance(pv, str):
                        for old_s, new_s in param_reps.items():
                            if old_s in pv:
                                pv = pv.replace(old_s, new_s)
                        p[pk] = pv

        nt = {
            "id": tid,
            "name": bt["name"],
            "en": bt.get("en", ""),
            "sub": new_sub,
            "axis": "cmf_scope",
            "dimValues": dv,
            "state": bt["state"],
            "rev": old_rev + 1,
            "say": bt["say"],
            "signs": bt["signs"],
            "aliases": aliases,
            "plain": plain,
            "near": norm_near,
            "when": bt.get("when", ""),
            "avoid": bt.get("avoid", ""),
            "pairs": up.get("pairs") or [],
            "params": norm_params,
            "prompt": bt.get("prompt", ""),
            "displayMode": up.get("displayMode", ""),
            "mediaNeed": bt.get("mediaNeed", ""),
            "related": related,
            "sources": norm_sources,
            "sourceKey": bt.get("sourceKey", f"F05-v1/{tid}"),
        }
        if up.get("also"):
            assert set(up["also"]) <= sub_ids, f"{tid} 非法 also: {up['also']}"
            nt["also"] = up["also"]
        _check_no_leak(nt)
        upgraded_terms.append(nt)

        csv_rows.append(
            {
                "原词条ID": tid,
                "原名称": bt["name"],
                "原小类": bt["sub"],
                "新小类": new_sub,
                "原主轴": bt["axis"],
                "新主轴": "cmf_scope",
                "原rev": old_rev,
                "新rev": old_rev + 1,
                "迁移方式": "保留ID升级归类",
                "处理依据": "保留ID升级归类，补齐7专属正交维度数组、双向near辨析及富字段",
                "待复核事项": "无",
            }
        )

    # 校验测试强保护词条 W0897
    w0897 = next((t for t in upgraded_terms if t["id"] == "W0897"), None)
    assert w0897 is not None, "缺少测试保护词条 W0897"
    assert w0897["state"] == "own", f"W0897 state 必须为 own: {w0897['state']}"
    assert "阳极氧化磨砂金属" in w0897["name"], f"W0897 名称异常: {w0897['name']}"
    assert len(w0897["signs"]) > 0, "W0897 signs 不能为空"

    # 校验并规范新词条
    new_ids_seen = set()
    for t in all_new_raw:
        tid = t["id"]
        assert tid not in new_ids_seen, f"新词条 ID 重复: {tid}"
        new_ids_seen.add(tid)
        assert t["sub"] in sub_ids, f"{tid} 非法小类 {t['sub']}"
        for k, vals in t["dimValues"].items():
            assert k in AXES, f"{tid} 未知维度 {k}"
            if AXES[k]["one"]:
                assert len(vals) == 1, f"{tid} 单选轴违规 {k}: {vals}"
            assert set(vals) <= set(AXES[k]["values"]), (
                f"{tid} 非法维度值 {k}: {set(vals) - set(AXES[k]['values'])}"
            )
        norm_near = []
        for n in t.get("near") or []:
            entry = dict(n)
            if entry.get("id") and not entry.get("name") and entry["id"] in id_to_name:
                entry["name"] = id_to_name[entry["id"]]
            norm_near.append(entry)
        t["near"] = norm_near
        t["related"] = list(
            dict.fromkeys(r for r in t.get("related", []) if r in all_ids and r != tid)
        )
        hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in t["sources"]}
        assert len(hosts) >= 2, f"{tid} ({t['name']}) 来源域名不足 2 个: {hosts}"
        assert len(t["say"]) >= 12 and len(t["signs"]) >= 3 and len(t["near"]) >= 1
        _check_no_leak(t)

    final_terms = [*upgraded_terms, *all_new_raw]

    # 校验 7 维完全撞车与孤立新词
    sigs: dict[tuple, list[str]] = {}
    indeg = Counter()
    for t in final_terms:
        sig = tuple((ax, tuple(sorted(t["dimValues"][ax]))) for ax in sorted(AXES))
        sigs.setdefault(sig, []).append(t["id"])
        for r in t.get("related", []):
            indeg[r] += 1
    dup_sigs = [v for v in sigs.values() if len(v) > 1]
    assert not dup_sigs, f"存在 7/7 相同维度签名: {dup_sigs}"
    zero_in = [t["id"] for t in all_new_raw if indeg[t["id"]] == 0]
    assert not zero_in, f"存在零入度新词条: {zero_in}"

    # 更新 sample 统一题目以对齐新 10 大类（配色 A–E；材质与纹样工艺 F–J）
    sample_doc = dict(base_doc.get("sample") or {})
    sample_doc["统一题目"] = (
        "配色类（A–E 大类）统一用“同一组几何静物台 + 同一张含标题正文的信息卡”只换配色方案；"
        "材质与纹样工艺类（F–J 大类）统一用“同一个圆角立方体与球体静物组”在固定角度柔光下只换表面材质、纹样或印后工艺。"
    )

    doc = {
        "v": 2,
        "field": "05",
        "name": base_doc.get("name", "色彩与材质"),
        "say": "涵盖感知均匀色空间与视觉对比律、经典色轮配色关系、色调心理与东方文化色谱、无障碍对比与品牌色彩令牌、渐变与科学数据色谱，以及纸木石陶织皮、工业金属建筑做旧、透明折射薄膜光学、几何图案与印后微工艺的独立 CMF 体系",
        "source": "F05-v2-loop",
        "axes": AXES,
        "groups": GROUPS,
        "subs": SUBS,
        "boundaries": BOUNDARIES,
        "sample": sample_doc,
        "terms": final_terms,
    }
    return doc, csv_rows, past_patch


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="仅预演统计，不写生产数据文件")
    ap.add_argument(
        "--force",
        action="store_true",
        help="允许覆写已处于 v>=2 的 library/atlas/05.json（默认拒绝以防误回滚 UI 修订）",
    )
    args = ap.parse_args()

    doc, csv_rows, past_patch = build_new_f05()

    cnt = Counter(t["sub"] for t in doc["terms"])
    for t in doc["terms"]:
        for a in t.get("also") or []:
            cnt[a] += 1
    empty = [s["id"] for s in doc["subs"] if cnt[s["id"]] == 0]
    assert not empty, f"存在空壳小类: {empty}"

    names = Counter(t["name"] for t in doc["terms"])
    dup_names = {k: v for k, v in names.items() if v > 1}
    assert not dup_names, f"存在重名词条: {dup_names}"

    ids = Counter(t["id"] for t in doc["terms"])
    dup_ids = {k: v for k, v in ids.items() if v > 1}
    assert not dup_ids, f"存在重复 ID: {dup_ids}"

    sub_dist = Counter(t["sub"] for t in doc["terms"])
    print("F05 迁移预演统计：")
    print(
        f"  大类数: {len(doc['groups'])} | 小类数: {len(doc['subs'])} | "
        f"维度轴数: {len(doc['axes'])} | 硬边界数: {len(doc['boundaries'])}"
    )
    print(
        f"  词条数: 原 47 -> 新 {len(doc['terms'])}（保留旧ID 47 + 新增 {len(doc['terms']) - 47}）"
    )
    print(f"  小类分布: {dict(sorted(sub_dist.items()))}")
    print(f"  新增挂链候选: {len(NEW_LINKS)} 条")

    term_id_set = {t["id"] for t in doc["terms"]}
    try:
        from tools import look_atlas as atlas, look_library as lib

        all_assets = set(lib.all_ids(ROOT))
    except ImportError:
        if not args.dry_run:
            raise
        atlas = lib = None
        links_txt = ROOT / "library/atlas/links.txt"
        all_assets = set()
        if links_txt.exists():
            for ln in links_txt.read_text("utf-8").splitlines():
                parts = ln.strip().split()
                if len(parts) >= 2:
                    all_assets.add(parts[1])
        for p in (ROOT / "library").glob("*/*"):
            if p.is_dir():
                all_assets.add(p.name)

    for wid, aid, role, note in NEW_LINKS:
        assert wid in term_id_set, f"挂链词条不存在: {wid}"
        assert aid in all_assets, f"挂链资产不存在: {aid}"

    if args.dry_run:
        print("[DRY-RUN] 全部预校验通过，未修改任何生产文件。")
        return 0

    live_05 = atlas.folder(ROOT) / "05.json"
    if live_05.exists() and not args.force:
        live_doc = lib.read_json(live_05, {}) or {}
        if int(live_doc.get("v", 1)) >= 2:
            print(
                "[ABORT] 检测到 library/atlas/05.json 已处于 v>=2，默认拒绝覆写以防回滚 UI 修订；"
                "若确认覆盖请显式传入 --force。"
            )
            return 2

    with lib.lock(ROOT):
        with open(MAPPING_CSV, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(csv_rows[0].keys()))
            w.writeheader()
            w.writerows(csv_rows)

        atlas._write(ROOT, "05", doc)

        past_path = atlas.folder(ROOT) / "past.json"
        past = lib.read_json(past_path, {}) or {}
        changed_past = False
        for wid, revs in past_patch.items():
            bucket = past.setdefault(wid, {})
            for r_k, r_v in revs.items():
                if r_k not in bucket:
                    bucket[r_k] = r_v
                    changed_past = True
        if changed_past:
            lib._cache._atomic_write_json(past_path, past)

        lines_to_add = []
        if NEW_LINKS:
            links_path = atlas.folder(ROOT) / "links.txt"
            existing_pairs = {(x["term"], x["asset"]) for x in atlas.links(ROOT)}
            for wid, aid, role, note in NEW_LINKS:
                if (wid, aid) not in existing_pairs:
                    lines_to_add.append(f"{wid} {aid} {role} {' '.join(note.split())}")
            if lines_to_add:
                cur_txt = links_path.read_text("utf-8").rstrip("\n")
                atlas._put(links_path, cur_txt + "\n" + "\n".join(lines_to_add) + "\n")

    print(
        f"[APPLIED] 已加锁写入 library/atlas/05.json、past.json、{MAPPING_CSV.name}，"
        f"新增挂链 {len(lines_to_add)} 条。"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
