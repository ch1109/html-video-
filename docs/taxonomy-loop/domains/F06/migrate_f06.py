#!/usr/bin/env python3
"""F06 三维与空间设计 — 无损幂等迁移脚本（v2，支持 --dry-run 与 --force 防误覆写保护）。

功能：
1. 读取重构前基线 docs/taxonomy-loop/baseline/atlas/06.json（确保重复运行完全幂等）
2. 保留全部 44 个旧词条原 Wxxxx ID（W1264–W1282、W1299–W1323），rev += 1 并写入 past.json 快照
3. 合并新增 47 个高价值独立专业词条（W1687–W1733）→ 共计 91 活词条
4. 统一规范 near：支持旧词条 extra_near 双向辨析合并、新词条自动回填 name、内部缺 id 回填及跨领域 cross: True 标记
5. 严格扫描对外文本字段与边界规则，严防内部代号（W/F/N/S/E+数字）/待补/注：泄露；校验纯中文 name 与 prompt 槽位【】
6. 校验首轴低耦合 NMI(spatial_scale, group) < 0.70 与来源域名多样性（Top 3 < 65%、0 根首页、0 未使用 SRC）
7. 正式写盘加锁（lib.lock）并默认拒绝覆写已处于 v>=2 的线上 06.json（需显式 --force 放行）
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
for p in (str(ROOT), str(HERE)):
    if p not in sys.path:
        sys.path.insert(0, p)

from f06_schema import AXES, BOUNDARIES, GROUPS, NAME, SAMPLE, SAY, SRC, SUBS  # noqa: E402
from legacy_map import LEGACY_UPGRADE  # noqa: E402
from new_terms import NEW_TERMS  # noqa: E402
from new_terms_extra import NEW_TERMS_EXTRA  # noqa: E402

BASELINE_06 = ROOT / "docs/taxonomy-loop/baseline/atlas/06.json"
MAPPING_CSV = HERE / "08_旧分类迁移映射.csv"

# V06 实测为旧 F02 信息图视频与平面结构图解资产，非 F06 三维/空间实拍资产，故清空跨库挂链，避免错挂。
NEW_LINKS: list[tuple[str, str, str, str]] = []

LEAK_RE = re.compile(
    r"待补|注：|(?<![A-Za-z0-9])[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?(?![A-Za-z0-9])|(?<![A-Za-z0-9])[WENSF]\d{2,4}(?![A-Za-z0-9])|\b(?:TODO|FIXME|TBD)\b"
)
ALLOW_CODE_RE = re.compile(r"^(?:W3C|F\d+mm|S\d{1,2}|E\d{1,2}|N\d{1,2}|D\d{2}|H264|H265|BT2020|C4D|V2|V3)$")
TRAILING_EN_RE = re.compile(r"[（(][^）)]*[A-Za-z]{2,}[^）)]*[）)]\s*$")
JP_KANJI_RE = re.compile(r"[圧図気説関応変実広]")


def _check_no_leak(term: dict) -> None:
    tid = term["id"]
    chunks: list[str] = []
    for field in ("name", "say", "when", "avoid", "prompt", "displayMode"):
        v = term.get(field)
        if isinstance(v, str) and v:
            chunks.append(f"{field}:{v}")
    for field in ("signs", "plain", "pairs"):
        vals = term.get(field) or []
        for idx, item in enumerate(vals):
            if isinstance(item, str) and item:
                chunks.append(f"{field}[{idx}]:{item}")
    for chunk in chunks:
        for m in LEAK_RE.finditer(chunk):
            if ALLOW_CODE_RE.match(m.group(0)):
                continue
            raise AssertionError(f"{tid} 对外字段含泄露编号或备注标记 ({m.group(0)}): {chunk[:120]}")
        jm = JP_KANJI_RE.search(chunk)
        assert not jm, f"{tid} 对外字段含日文异体字 ({jm.group(0)}): {chunk[:120]}"


def _nmi(xs: list[str], ys: list[str]) -> float:
    n = len(xs)
    assert n == len(ys) and n > 0
    cx = Counter(xs)
    cy = Counter(ys)
    cxy = Counter(zip(xs, ys))
    hx = -sum((v / n) * math.log2(v / n) for v in cx.values())
    hy = -sum((v / n) * math.log2(v / n) for v in cy.values())
    if hx == 0 or hy == 0:
        return 0.0
    mi = sum(
        (v / n) * math.log2((v / n) / ((cx[x] / n) * (cy[y] / n)))
        for (x, y), v in cxy.items()
    )
    return 2.0 * mi / (hx + hy)


def build_new_f06() -> tuple[dict, list[dict], dict]:
    base_doc = json.loads(BASELINE_06.read_text("utf-8"))
    base_terms = base_doc["terms"]
    assert len(base_terms) == 44, f"基线词条数异常：{len(base_terms)}"

    # 校验硬边界零泄露
    for b in BOUNDARIES:
        for k, v in b.items():
            assert not LEAK_RE.search(str(v)), f"边界 {b['相邻领域']} 字段 {k} 含内部代号泄露: {v}"
            assert not JP_KANJI_RE.search(str(v)), f"边界 {b['相邻领域']} 字段 {k} 含日文异体字: {v}"

    all_new_raw = [dict(t) for t in (*NEW_TERMS, *NEW_TERMS_EXTRA)]
    sub_ids = {s["id"] for s in SUBS}
    all_ids = {t["id"] for t in base_terms} | {t["id"] for t in all_new_raw}
    id_to_name = {t["id"]: t["name"] for t in base_terms}
    name_to_id = {t["name"]: t["id"] for t in base_terms}
    for t in all_new_raw:
        id_to_name[t["id"]] = t["name"]
        name_to_id[t["name"]] = t["id"]

    # 校验新词条 ID 严格从 W1687 起连续递增
    expected_new_ids = [f"W{1687 + i}" for i in range(len(all_new_raw))]
    actual_new_ids = [t["id"] for t in all_new_raw]
    assert actual_new_ids == expected_new_ids, (
        f"新词 ID 非严格从 W1687 连续递增: 期望 {expected_new_ids[:5]}..{expected_new_ids[-3:]}, "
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
                for k in (
                    "sub", "say", "signs", "near", "axis", "dimValues",
                    "en", "plain", "when", "avoid", "pairs", "displayMode", "params",
                )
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

        aliases = list(dict.fromkeys([*(bt.get("aliases") or []), *(up.get("extra_aliases") or [])]))
        plain = list(dict.fromkeys([*(bt.get("plain") or []), *(up.get("extra_plain") or [])]))
        related = list(
            dict.fromkeys(r for r in (up.get("related") or []) if r in all_ids and r != tid)
        )

        # 清洗基线历史遗留的内部编号括号备注与精确化等轴测角度（原文本已完整保存在 past_patch 快照中）
        LEGACY_CLEAN_SAY = {
            "W1273": "采用平行正交等轴测投影（仰角 arctan(1/√2)≈35.264°、屏幕三轴夹角 120°）锁定三轴等比例无透视畸变，在独立底座上呈现微缩立体场景",
        }
        LEGACY_CLEAN_WHEN = {
            "W1302": "欢快派对主视觉、三维节日数字开场、潮玩品牌立体主标与三维鼓胀字母造型",
            "W1303": "前沿品牌抽象主视觉、液态金属标志演进、音频或能量抽象化三维雕塑",
            "W1304": "需要高倍率微距不变糊的大理石、木纹、铸铁三维静物与批量变体资产快速换肤",
            "W1306": "节日主题立体整景、建筑园区环境提案、故事绘本三维室外世界与雪夜小屋搭建",
            "W1307": "学习陪伴桌面背景、个人品牌数字房间名片、室内软装单间与温馨等距房间示意",
            "W1309": "地理地貌科普、海洋海沟深度演示、地质断层与矿藏分布、农业水文结构与地貌切片解说",
            "W1313": "运动鞋中底碳板气垫、机身内部散热铜管电池布局、人体骨骼与汽车底盘内部核心展示",
            "W1317": "开放式办公室权力分布、夫妻冷战同室分居、多人圆桌阵营站位或实拍场景动线规划",
            "W1320": "历史纪实重演、年代剧情短片、品牌周年复古回溯或三维复原旧城街景",
        }
        LEGACY_CLEAN_AVOID = {
            "W1309": "只需交代城市平面街道转弯路线的平面导航地图（应归视频包装与栏目中的地图路线包装）",
        }

        nt = {
            "id": tid,
            "name": bt["name"],
            "en": bt.get("en", ""),
            "sub": new_sub,
            "axis": "spatial_scale",
            "dimValues": dv,
            "state": bt["state"],
            "rev": old_rev + 1,
            "say": LEGACY_CLEAN_SAY.get(tid, bt["say"]),
            "signs": bt["signs"],
            "aliases": aliases,
            "plain": plain,
            "near": norm_near,
            "when": LEGACY_CLEAN_WHEN.get(tid, bt.get("when", "")),
            "avoid": LEGACY_CLEAN_AVOID.get(tid, bt.get("avoid", "")),
            "pairs": up.get("pairs") or bt.get("pairs") or [],
            "params": bt.get("params") or [],
            "prompt": bt.get("prompt", ""),
            "displayMode": up.get("displayMode") or bt.get("displayMode", ""),
            "mediaNeed": bt.get("mediaNeed", ""),
            "related": related,
            "sources": [dict(s) for s in bt["sources"]],
            "sourceKey": bt.get("sourceKey", f"F06-v1/{tid}"),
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
                "原主轴": bt.get("axis", ""),
                "新主轴": "spatial_scale",
                "原rev": old_rev,
                "新rev": old_rev + 1,
                "迁移方式": "保留ID升级归类",
                "处理依据": "保留原Wxxxx ID升级至8大类22小类体系，补齐6正交维度数组与双向near辨析",
                "待复核事项": "无",
            }
        )

    # 校验并规范新词条
    new_ids_seen = set()
    used_src_urls: set[str] = set()
    for t in all_new_raw:
        tid = t["id"]
        assert tid not in new_ids_seen, f"新词条 ID 重复: {tid}"
        new_ids_seen.add(tid)
        assert not TRAILING_EN_RE.search(t["name"]), f"{tid} 中文名含尾随英文括号: {t['name']}"
        assert "【" in t.get("prompt", "") and "】" in t.get("prompt", ""), (
            f"{tid} prompt 缺少【】参数槽位: {t.get('prompt', '')[:60]}"
        )
        assert t.get("axis") in AXES, f"{tid} 缺失或非法 axis: {t.get('axis')}"
        assert "knobs" not in t, f"{tid} 仍含 knobs 字段，须统一为 params"
        for pr in t.get("params") or []:
            assert set(pr.keys()) == {"名称", "范围", "调了会怎样"}, f"{tid} params 键名违规: {sorted(pr.keys())}"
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
            if entry.get("id") and entry["id"] in id_to_name:
                if entry.get("name"):
                    assert entry["name"] == id_to_name[entry["id"]], (
                        f"{tid} near id/name 不一致: {entry['id']}={id_to_name[entry['id']]} vs {entry['name']}"
                    )
                else:
                    entry["name"] = id_to_name[entry["id"]]
            norm_near.append(entry)
        t["near"] = norm_near
        t["related"] = list(
            dict.fromkeys(r for r in t.get("related", []) if r in all_ids and r != tid)
        )
        hosts = {re.sub(r"^www\.", "", urlparse(s["url"]).netloc) for s in t["sources"]}
        assert len(hosts) >= 2, f"{tid} ({t['name']}) 来源域名不足 2 个: {hosts}"
        for s in t["sources"]:
            u = urlparse(s["url"])
            assert u.path not in ("", "/"), f"{tid} 含根首页 URL: {s['url']}"
            used_src_urls.add(s["url"])
        assert len(t["say"]) >= 12 and len(t["signs"]) >= 3 and len(t["near"]) >= 1
        _check_no_leak(t)

    # 校验 SRC 零未使用键 & Top 3 域名占比 < 65%
    unused_src = [k for k, v in SRC.items() if v["url"] not in used_src_urls]
    assert not unused_src, f"f06_schema.SRC 存在未引用来源键: {unused_src}"
    src_host_cnt = Counter(re.sub(r"^www\.", "", urlparse(v["url"]).netloc) for v in SRC.values())
    top3_share = sum(c for _, c in src_host_cnt.most_common(3)) / len(SRC)
    assert top3_share < 0.65, f"SRC Top 3 域名占比超标 ({top3_share:.1%} >= 65%): {src_host_cnt.most_common(5)}"

    final_terms = [*upgraded_terms, *all_new_raw]

    # 校验 6 维完全撞车、孤立新词与首轴低耦合 NMI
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

    nmi_val = _nmi(
        [t["dimValues"]["spatial_scale"][0] for t in final_terms],
        [t["sub"][0] for t in final_terms],
    )
    assert nmi_val < 0.70, f"首轴 spatial_scale 与大类 group 耦合过高: NMI={nmi_val:.3f} >= 0.70"

    doc = {
        "v": 2,
        "field": "06",
        "name": NAME,
        "say": SAY,
        "source": "F06-v2-loop",
        "axes": AXES,
        "groups": GROUPS,
        "subs": SUBS,
        "boundaries": BOUNDARIES,
        "sample": SAMPLE,
        "terms": final_terms,
    }
    return doc, csv_rows, past_patch


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="仅预演统计，不写生产数据文件")
    ap.add_argument(
        "--force",
        action="store_true",
        help="允许覆写已处于 v>=2 的 library/atlas/06.json（默认拒绝以防误回滚 UI 修订）",
    )
    args = ap.parse_args()

    doc, csv_rows, past_patch = build_new_f06()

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
    nmi_val = _nmi(
        [t["dimValues"]["spatial_scale"][0] for t in doc["terms"]],
        [t["sub"][0] for t in doc["terms"]],
    )
    src_host_cnt = Counter(re.sub(r"^www\.", "", urlparse(v["url"]).netloc) for v in SRC.values())
    top3_share = sum(c for _, c in src_host_cnt.most_common(3)) / len(SRC)

    print("F06 迁移预演统计：")
    print(
        f"  大类数: {len(doc['groups'])} | 小类数: {len(doc['subs'])} | "
        f"维度轴数: {len(doc['axes'])} | 硬边界数: {len(doc['boundaries'])}"
    )
    print(
        f"  词条数: 原 44 -> 新 {len(doc['terms'])}（保留旧ID 44 + 新增 {len(doc['terms']) - 44}）"
    )
    print(
        f"  首轴低耦合检验: NMI(spatial_scale, group) = {nmi_val:.3f} (< 0.70 PASS)"
    )
    print(
        f"  来源域名多样性: {len(src_host_cnt)} 个独立主机 / {len(SRC)} 条来源，"
        f"Top 3 占比 {top3_share:.1%} (< 65% PASS)"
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
        all_assets = set()

    for wid, aid, role, note in NEW_LINKS:
        assert wid in term_id_set, f"挂链词条不存在: {wid}"
        assert aid in all_assets, f"挂链资产不存在: {aid}"

    if args.dry_run:
        print("[DRY-RUN] 全部预校验通过，未修改任何生产文件。")
        return 0

    live_06 = atlas.folder(ROOT) / "06.json"
    if live_06.exists() and not args.force:
        live_doc = lib.read_json(live_06, {}) or {}
        if int(live_doc.get("v", 1)) >= 2:
            print(
                "[ABORT] 检测到 library/atlas/06.json 已处于 v>=2，默认拒绝覆写以防回滚 UI 修订；"
                "若确认覆盖请显式传入 --force。"
            )
            return 2

    with lib.lock(ROOT):
        with open(MAPPING_CSV, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(csv_rows[0].keys()))
            w.writeheader()
            w.writerows(csv_rows)

        atlas._write(ROOT, "06", doc)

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
        f"[APPLIED] 已加锁写入 library/atlas/06.json、past.json、{MAPPING_CSV.name}，"
        f"新增挂链 {len(lines_to_add)} 条。"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
