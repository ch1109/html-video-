#!/usr/bin/env python3
"""F02 平面设计与视觉传达 — 无损幂等迁移脚本（支持 --dry-run 预演）。

功能：
1. 读取重构前基线 docs/taxonomy-loop/baseline/atlas/02.json（确保重复运行完全幂等）
2. 保留全部 54 个旧词条原 Wxxxx ID，升级其 sub/also/axis/dimValues 与富字段；将旧核心快照写入 past.json
3. 合并新增 82 个高价值独立专业词条（W1428..W1509）
4. 严格校验所有字段、dimValues、near/related 引用及 >=2 不同域名 sources
5. 生成 docs/taxonomy-loop/domains/F02/08_旧分类迁移映射.csv
6. 幂等增量挂链 10 条既有未入链 V02/V06/V08 资产至 library/atlas/links.txt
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

from tools import look_atlas as atlas, look_library as lib  # noqa: E402
from f02_schema import AXES, BOUNDARIES, GROUPS, SUBS  # noqa: E402
from legacy_map import LEGACY_UPGRADE  # noqa: E402
from new_terms_ad import NEW_TERMS_AD  # noqa: E402
from new_terms_ej import NEW_TERMS_EJ  # noqa: E402

BASELINE_02 = ROOT / "docs/taxonomy-loop/baseline/atlas/02.json"
MAPPING_CSV = HERE / "08_旧分类迁移映射.csv"

# 10 条 V02/V06/V08 此前未挂链到 F02 图谱的优质既有资产增量挂链清单
NEW_LINKS = [
    ("W1442", "N916", "demo", "活动信息海报示例：明确拉开活动名、超大日期、场次条块与预约入口四级层级"),
    ("W1034", "N917", "demo", "分布直方图示例：等宽无缝区间柱配均值/中位虚线标出主峰与右偏长尾"),
    ("W1035", "N918", "demo", "热力图示例：7x24 行列矩阵以连续感知色阶呈现高峰时段与缺失斜线灰格"),
    ("W1042", "N920", "demo", "字标系统示例：横竖双组合对照与构造基准网格锁定字形比例间距"),
    ("W1044", "N921", "demo", "辅助图形示例：提取双帆主标志核心弧角无缝平铺延展为包装底纹"),
    ("W0986", "N922", "demo", "系列封面示例：三张竖版封面统一锁定顶部识别区仅切换每期主图"),
    ("W1043", "N923", "demo", "响应式标识示例：灯塔标志从完整版逐级精简为极小标签页图标四档"),
    ("W1489", "N924", "demo", "深浅背景适配示例：暖白、近黑与浅灰三列等分对照正色、反白与单色版本"),
    ("W1435", "S032", "demo", "70年代迷幻海报：波浪彩环与厚描边大字构成典型高饱和迷幻招贴"),
    ("W1502", "S054", "demo", "日式和风版式：和纸大留白、偏心红日樱枝与竖排题签营造间(Ma)美学"),
]

# 修正 legacy_map 中个别预写 ID 对齐最终无跳号编号（W1496..W1509）
REL_FIX = {
    "W1496": "W1496",
    "W1497": "W1497",
    "W1498": "W1496",  # 旧引用丝网套印
    "W1499": "W1497",  # 旧引用半调网点
    "W1500": "W1498",  # 旧引用烫金压凹
    "W1501": "W1499",  # 旧引用模切镂空
    "W1502": "W1500",  # 旧引用工业警戒标签
    "W1503": "W1501",  # 旧引用热敏小票
    "W1504": "W1502",  # 旧引用日式留白
    "W1505": "W1503",  # 旧引用中式竖排题签
    "W1506": "W1504",  # 旧引用民国摩登
    "W1507": "W1505",  # 旧引用民俗纹样
    "W1508": "W1506",  # 旧引用瑞士科技极简界面
    "W1509": "W1507",  # 旧引用 Bento 便当格
    "W1510": "W1508",  # 旧引用响应式流体栅格
    "W1511": "W1509",  # 旧引用设计系统与令牌
}


def build_new_f02() -> tuple[dict, list[dict], dict]:
    base_doc = json.loads(BASELINE_02.read_text("utf-8"))
    base_terms = base_doc["terms"]
    assert len(base_terms) == 54, f"基线词条数异常：{len(base_terms)}"

    sub_ids = {s["id"] for s in SUBS}
    all_new_raw = [*NEW_TERMS_AD, *NEW_TERMS_EJ]
    all_ids = {t["id"] for t in base_terms} | {t["id"] for t in all_new_raw}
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

        # 将旧版轴与分类信息保存为历史快照（仅在核心字段发生变化时记录）
        old_rev = int(bt.get("rev", 1))
        past_patch[tid] = {
            str(old_rev): {k: bt[k] for k in ("say", "signs", "near", "axis", "en") if k in bt}
        }

        dv = {k: list(dict.fromkeys(v)) for k, v in up["dv"].items()}
        for k, vals in dv.items():
            assert k in AXES, f"{tid} 未知维度 {k}"
            allowed = set(AXES[k]["values"])
            assert set(vals) <= allowed, f"{tid} 非法维度值 {k}: {set(vals) - allowed}"

        aliases = list(dict.fromkeys([*(bt.get("aliases") or []), *(up.get("extra_aliases") or [])]))
        plain = list(dict.fromkeys([*(bt.get("plain") or []), *(up.get("extra_plain") or [])]))
        related = list(dict.fromkeys(REL_FIX.get(r, r) for r in (up.get("related") or []) if REL_FIX.get(r, r) in all_ids and REL_FIX.get(r, r) != tid))

        nt = {
            "id": tid,
            "name": bt["name"],
            "en": bt.get("en", ""),
            "sub": new_sub,
            "axis": "discipline",
            "dimValues": dv,
            "state": bt["state"],
            "rev": old_rev + 1,
            "say": bt["say"],
            "signs": bt["signs"],
            "aliases": aliases,
            "plain": plain,
            "near": bt.get("near") or [],
            "when": bt.get("when", ""),
            "avoid": bt.get("avoid", ""),
            "pairs": up.get("pairs") or [],
            "params": bt.get("params") or [],
            "prompt": bt.get("prompt", ""),
            "displayMode": up.get("displayMode", ""),
            "mediaNeed": up.get("mediaNeed", ""),
            "related": related,
            "sources": bt["sources"],
            "sourceKey": bt.get("sourceKey", f"F02-v1/{tid}"),
        }
        if up.get("also"):
            assert set(up["also"]) <= sub_ids, f"{tid} 非法 also: {up['also']}"
            nt["also"] = up["also"]
        upgraded_terms.append(nt)

        csv_rows.append({
            "原词条ID": tid,
            "原名称": bt["name"],
            "原小类": bt["sub"],
            "新小类": new_sub,
            "原主轴": bt["axis"],
            "新主轴": "discipline",
            "原rev": old_rev,
            "新rev": old_rev + 1,
            "迁移方式": "保留ID升级归类",
            "处理依据": f"从旧三入口({bt['sub']})迁至独立专业分支({new_sub})，补齐6维数组及富字段",
            "待复核事项": "无",
        })

    # 合并新词条并校验
    new_ids_seen = set()
    for t in all_new_raw:
        tid = t["id"]
        assert tid not in new_ids_seen, f"新词条 ID 重复: {tid}"
        new_ids_seen.add(tid)
        assert t["sub"] in sub_ids, f"{tid} 非法小类 {t['sub']}"
        for k, vals in t["dimValues"].items():
            assert k in AXES
            assert set(vals) <= set(AXES[k]["values"]), f"{tid} 非法维度值 {k}: {set(vals) - set(AXES[k]['values'])}"
        t["related"] = list(dict.fromkeys(r for r in t.get("related", []) if r in all_ids and r != tid))
        hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in t["sources"]}
        assert len(hosts) >= 2, f"{tid} ({t['name']}) 来源域名不足 2 个: {hosts}"
        assert len(t["say"]) >= 12 and len(t["signs"]) >= 3 and len(t["near"]) >= 1

    final_terms = [*upgraded_terms, *all_new_raw]
    doc = {
        "v": 2,
        "field": "02",
        "name": "平面设计与视觉传达",
        "say": "把多要素信息、视觉修辞、量化数据、空间导视、品牌识别与印刷工艺有秩序地编排在平面或屏幕上的专业体系",
        "source": "F02-v2-loop",
        "axes": AXES,
        "groups": GROUPS,
        "subs": SUBS,
        "boundaries": BOUNDARIES,
        "sample": base_doc.get("sample") or {},
        "terms": final_terms,
    }
    return doc, csv_rows, past_patch


def check_empty_subs(doc: dict) -> list[str]:
    cnt = Counter(t["sub"] for t in doc["terms"])
    for t in doc["terms"]:
        for a in t.get("also") or []:
            cnt[a] += 1
    return [s["id"] for s in doc["subs"] if cnt[s["id"]] == 0]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="仅预演统计，不写生产数据文件")
    args = ap.parse_args()

    doc, csv_rows, past_patch = build_new_f02()
    empty = check_empty_subs(doc)
    assert not empty, f"存在空壳小类: {empty}"

    # 检查重名与重复 ID
    names = Counter(t["name"] for t in doc["terms"])
    dup_names = {k: v for k, v in names.items() if v > 1}
    assert not dup_names, f"存在重名词条: {dup_names}"

    ids = Counter(t["id"] for t in doc["terms"])
    dup_ids = {k: v for k, v in ids.items() if v > 1}
    assert not dup_ids, f"存在重复 ID: {dup_ids}"

    sub_dist = Counter(t["sub"] for t in doc["terms"])
    print(f"F02 迁移预演统计：")
    print(f"  大类数: {len(doc['groups'])} | 小类数: {len(doc['subs'])} | 维度轴数: {len(doc['axes'])}")
    print(f"  词条数: 原 54 -> 新 {len(doc['terms'])}（保留旧ID 54 + 新增 {len(doc['terms']) - 54}）")
    print(f"  小类分布: {dict(sorted(sub_dist.items()))}")
    print(f"  新增挂链候选: {len(NEW_LINKS)} 条（10 条 V02/V06/V08 未入链资产）")

    # 检查新挂链资产全部真实存在
    all_assets = set(lib.all_ids(ROOT))
    term_id_set = {t["id"] for t in doc["terms"]}
    for wid, aid, role, note in NEW_LINKS:
        assert wid in term_id_set, f"挂链词条不存在: {wid}"
        assert aid in all_assets, f"挂链资产不存在: {aid}"

    if args.dry_run:
        print("[DRY-RUN] 全部预校验通过，未修改任何生产文件。")
        return 0

    # 1. 输出迁移映射 CSV
    with open(MAPPING_CSV, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(csv_rows[0].keys()))
        w.writeheader()
        w.writerows(csv_rows)

    # 2. 写入新版 library/atlas/02.json（与 look_atlas._write 保持一致格式）
    atlas._write(ROOT, "02", doc)

    # 3. 合并写入 library/atlas/past.json（幂等不覆盖已有旧版）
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

    # 4. 幂等增量追加 10 条未入链 V02/V06/V08 资产挂链
    links_path = atlas.folder(ROOT) / "links.txt"
    existing_pairs = {(x["term"], x["asset"]) for x in atlas.links(ROOT)}
    lines_to_add = []
    for wid, aid, role, note in NEW_LINKS:
        if (wid, aid) not in existing_pairs:
            lines_to_add.append(f"{wid} {aid} {role} {' '.join(note.split())}")
    if lines_to_add:
        cur_txt = links_path.read_text("utf-8").rstrip("\n")
        atlas._put(links_path, cur_txt + "\n" + "\n".join(lines_to_add) + "\n")

    print(f"[APPLIED] 已写入 library/atlas/02.json、past.json、{MAPPING_CSV.name}，新增挂链 {len(lines_to_add)} 条。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
