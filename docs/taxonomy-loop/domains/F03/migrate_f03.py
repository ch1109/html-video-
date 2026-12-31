#!/usr/bin/env python3
"""F03 构图与版式设计 — 无损幂等迁移脚本（支持 --dry-run 预演）。

功能：
1. 读取重构前基线 docs/taxonomy-loop/baseline/atlas/03.json（确保重复运行完全幂等）
2. 保留全部 41 个旧词条原 Wxxxx ID（W0773..W0813），rev += 1 并写入 past.json 快照
3. 合并新增 50 个高价值独立专业词条（W1516..W1565）→ 共计 91 活词条
4. 统一规范 near：为新词条自动按 id 回填 name；为旧词条内部缺 id 的 23 条 near 自动回填 id；跨领域无 id 的 15 条标记 cross: True
5. 收窄旧 W0813 说明并补双向 near 指向 W1554
6. 输出 docs/taxonomy-loop/domains/F03/08_旧分类迁移映射.csv
7. 幂等增量追加 4 条未入链 V03 资产挂链（N039 / N174 / S001 / E012，共 5 条关系）至 library/atlas/links.txt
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
from f03_schema import AXES, BOUNDARIES, GROUPS, SUBS  # noqa: E402
from legacy_map import LEGACY_UPGRADE  # noqa: E402
from new_terms import NEW_TERMS  # noqa: E402
from new_terms_extra import NEW_TERMS_EXTRA  # noqa: E402

BASELINE_03 = ROOT / "docs/taxonomy-loop/baseline/atlas/03.json"
MAPPING_CSV = HERE / "08_旧分类迁移映射.csv"

# 4 条 V03 此前未挂链优质既有资产（经 look_library.load_all 核验真实含义）
NEW_LINKS = [
    ("W0779", "N039", "demo", "前景框住主体：退后借近处门窗洞口作暗框，把远处明亮主体稳稳围在中间"),
    ("W1526", "N174", "demo", "层层门洞：三道对齐门框由暗到亮层层套叠，把视线引向最深处亮部主体"),
    ("W0781", "S001", "demo", "极简留白：大面积空白与克制细元素衬托呼吸感焦点"),
    ("W1552", "E012", "demo", "竖幅展宽：中央主体位置不变，可见裁切窗向左右拉开揭开同场横版全景"),
    ("W1551", "E012", "near", "真实横版裁切窗展开参考：展示无损展宽逻辑，但未涉及生成式像素外绘"),
]


def build_new_f03() -> tuple[dict, list[dict], dict]:
    base_doc = json.loads(BASELINE_03.read_text("utf-8"))
    base_terms = base_doc["terms"]
    assert len(base_terms) == 41, f"基线词条数异常：{len(base_terms)}"

    all_new_raw = [dict(t) for t in (*NEW_TERMS, *NEW_TERMS_EXTRA)]
    sub_ids = {s["id"] for s in SUBS}
    all_ids = {t["id"] for t in base_terms} | {t["id"] for t in all_new_raw}
    id_to_name = {t["id"]: t["name"] for t in base_terms}
    name_to_id = {t["name"]: t["id"] for t in base_terms}
    for t in all_new_raw:
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]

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
            str(old_rev): {k: bt[k] for k in ("say", "signs", "near", "axis", "en", "plain") if k in bt}
        }

        dv = {k: list(dict.fromkeys(v)) for k, v in up["dv"].items()}
        for k, vals in dv.items():
            assert k in AXES, f"{tid} 未知维度 {k}"
            if AXES[k]["one"]:
                assert len(vals) == 1, f"{tid} 单选轴违规 {k}: {vals}"
            allowed = set(AXES[k]["values"])
            assert set(vals) <= allowed, f"{tid} 非法维度值 {k}: {set(vals) - allowed}"

        # 规范 near：回填内部缺 id 的条目，跨领域标记 cross: True
        norm_near = []
        for n in (bt.get("near") or []):
            entry = dict(n)
            if not entry.get("id"):
                matched = name_to_id.get(entry.get("name", ""))
                if matched:
                    entry["id"] = matched
                else:
                    entry["cross"] = True
            elif not entry.get("name") and entry["id"] in id_to_name:
                entry["name"] = id_to_name[entry["id"]]
            norm_near.append(entry)

        # W0813 收窄聚焦广播/终端过扫描安全框，补充指向 W1554 的 near 辨析
        say = bt["say"]
        plain = list(dict.fromkeys([*(bt.get("plain") or []), *(up.get("extra_plain") or [])]))
        if tid == "W0813":
            say = "面向电视、投影与横屏播放终端的四周对称过扫描保护标准（SMPTE ST 2046-1 动作 93% / 字幕 90% 安全框），避免边缘重要元素被硬件裁掉"
            plain = ["按广播标准在画面四周留出保险边框防止重要字幕和脸被屏幕裁掉", "避免文字贴边被电视或显示器吞掉"]
            if not any(x.get("id") == "W1554" for x in norm_near):
                norm_near.append({"id": "W1554", "name": id_to_name["W1554"], "diff": "SMPTE 画面安全区面向电视/横屏四周对称过扫描裁剪；短视频 UI 安全区规避手机 App 不对称的点赞按钮与底部文案遮挡"})

        aliases = list(dict.fromkeys([*(bt.get("aliases") or []), *(up.get("extra_aliases") or [])]))
        related = list(dict.fromkeys(r for r in (up.get("related") or []) if r in all_ids and r != tid))

        nt = {
            "id": tid,
            "name": bt["name"],
            "en": bt.get("en", ""),
            "sub": new_sub,
            "axis": "domain_layer",
            "dimValues": dv,
            "state": bt["state"],
            "rev": old_rev + 1,
            "say": say,
            "signs": bt["signs"],
            "aliases": aliases,
            "plain": plain,
            "near": norm_near,
            "when": bt.get("when", ""),
            "avoid": bt.get("avoid", ""),
            "pairs": up.get("pairs") or [],
            "params": bt.get("params") or [],
            "prompt": bt.get("prompt", ""),
            "displayMode": up.get("displayMode", ""),
            "mediaNeed": bt.get("mediaNeed", ""),
            "related": related,
            "sources": bt["sources"],
            "sourceKey": bt.get("sourceKey", f"F03-v1/{tid}"),
        }
        if up.get("also"):
            assert set(up["also"]) <= sub_ids, f"{tid} 非法 also: {up['also']}"
            nt["also"] = up["also"]
        upgraded_terms.append(nt)

        note = "保留ID升级归类，补齐6维数组及富字段"
        if tid == "W0813":
            note = "收窄边界为广播/终端过扫描安全框，双向辨析 W1554"
        elif tid == "W0803":
            note = "主归反转至 G02 网格分区（also: E01）"
        elif tid == "W0785":
            note = "移除跨库 related W1507（记入 06 文档），保留本域关联"
        csv_rows.append({
            "原词条ID": tid,
            "原名称": bt["name"],
            "原小类": bt["sub"],
            "新小类": new_sub,
            "原主轴": bt["axis"],
            "新主轴": "domain_layer",
            "原rev": old_rev,
            "新rev": old_rev + 1,
            "迁移方式": "保留ID升级归类",
            "处理依据": note,
            "待复核事项": "无",
        })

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
            assert set(vals) <= set(AXES[k]["values"]), f"{tid} 非法维度值 {k}: {set(vals) - set(AXES[k]['values'])}"
        # 为新词条 near 自动回填 name
        norm_near = []
        for n in t.get("near") or []:
            entry = dict(n)
            if entry.get("id") and not entry.get("name") and entry["id"] in id_to_name:
                entry["name"] = id_to_name[entry["id"]]
            norm_near.append(entry)
        t["near"] = norm_near
        t["related"] = list(dict.fromkeys(r for r in t.get("related", []) if r in all_ids and r != tid))
        hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in t["sources"]}
        assert len(hosts) >= 2, f"{tid} ({t['name']}) 来源域名不足 2 个: {hosts}"
        assert len(t["say"]) >= 12 and len(t["signs"]) >= 3 and len(t["near"]) >= 1
        assert not re.search(r"待补挂|N039|N174|E012|S001", t["prompt"] + " " + t["displayMode"]), f"{tid} 含泄露编号"

    final_terms = [*upgraded_terms, *all_new_raw]

    # 校验 6 维完全撞车与孤立新词
    sigs: dict[tuple, list[str]] = {}
    indeg = Counter()
    for t in final_terms:
        sig = tuple((ax, tuple(sorted(t["dimValues"][ax]))) for ax in sorted(AXES))
        sigs.setdefault(sig, []).append(t["id"])
        for r in t.get("related", []):
            indeg[r] += 1
    dup_sigs = [v for v in sigs.values() if len(v) > 1]
    assert not dup_sigs, f"存在 6/6 相同维度签名: {dup_sigs}"
    zero_in = [t["id"] for t in all_new_raw if indeg[t["id"]] == 0]
    assert not zero_in, f"存在零入度新词条: {zero_in}"

    doc = {
        "v": 2,
        "field": "03",
        "name": "构图与版式设计",
        "say": "研究单帧空间组织、视觉力学平衡、视线引导、纵深层次、东方章法、页面网格、多画面组合与跨画幅安全区的独立专业体系",
        "source": "F03-v2-loop",
        "axes": AXES,
        "groups": GROUPS,
        "subs": SUBS,
        "boundaries": BOUNDARIES,
        "sample": base_doc.get("sample") or {},
        "terms": final_terms,
    }
    return doc, csv_rows, past_patch


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="仅预演统计，不写生产数据文件")
    args = ap.parse_args()

    doc, csv_rows, past_patch = build_new_f03()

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
    print("F03 迁移预演统计：")
    print(f"  大类数: {len(doc['groups'])} | 小类数: {len(doc['subs'])} | 维度轴数: {len(doc['axes'])} | 硬边界数: {len(doc['boundaries'])}")
    print(f"  词条数: 原 41 -> 新 {len(doc['terms'])}（保留旧ID 41 + 新增 {len(doc['terms']) - 41}）")
    print(f"  小类分布: {dict(sorted(sub_dist.items()))}")
    print(f"  新增挂链候选: {len(NEW_LINKS)} 条（4 条 V03 优质未入链资产）")

    all_assets = set(lib.all_ids(ROOT))
    term_id_set = {t["id"] for t in doc["terms"]}
    for wid, aid, role, note in NEW_LINKS:
        assert wid in term_id_set, f"挂链词条不存在: {wid}"
        assert aid in all_assets, f"挂链资产不存在: {aid}"

    if args.dry_run:
        print("[DRY-RUN] 全部预校验通过，未修改任何生产文件。")
        return 0

    with open(MAPPING_CSV, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(csv_rows[0].keys()))
        w.writeheader()
        w.writerows(csv_rows)

    atlas._write(ROOT, "03", doc)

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

    links_path = atlas.folder(ROOT) / "links.txt"
    existing_pairs = {(x["term"], x["asset"]) for x in atlas.links(ROOT)}
    lines_to_add = []
    for wid, aid, role, note in NEW_LINKS:
        if (wid, aid) not in existing_pairs:
            lines_to_add.append(f"{wid} {aid} {role} {' '.join(note.split())}")
    if lines_to_add:
        cur_txt = links_path.read_text("utf-8").rstrip("\n")
        atlas._put(links_path, cur_txt + "\n" + "\n".join(lines_to_add) + "\n")

    print(f"[APPLIED] 已写入 library/atlas/03.json、past.json、{MAPPING_CSV.name}，新增挂链 {len(lines_to_add)} 条。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
