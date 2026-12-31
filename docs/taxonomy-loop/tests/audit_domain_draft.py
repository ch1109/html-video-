#!/usr/bin/env python3
"""外包草稿单域硬验收脚本（只读，不修改任何生产数据）。

依据 OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md 沉淀的 12 条硬红线，
对 docs/taxonomy-loop/domains/FXX/ 下的 schema/legacy/new_terms 及文档进行自动审查。

用法：
  .venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 04
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BASELINE_DIR = ROOT / "docs/taxonomy-loop/baseline/atlas"
DOMAINS_DIR = ROOT / "docs/taxonomy-loop/domains"

FORBIDDEN_CHARS = {
    "圧": "日文异体字，应为简体「压」",
    "図": "日文异体字，应为简体「图」",
    "気": "日文异体字，应为简体「气」",
    "説": "日文/繁体异体字，应为简体「说」",
    "関": "日文异体字，应为简体「关」",
    "応": "日文异体字，应为简体「应」",
    "変": "日文异体字，应为简体「变」",
    "実": "日文异体字，应为简体「实」",
    "広": "日文异体字，应为简体「广」",
    "扣出": "疑错别字，若指抠图应为「抠出」",
}
LEAK_RE = re.compile(
    r"待补挂|待补：?\s*[ENS]\d{3}|(?<![A-Za-z0-9])[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?(?![A-Za-z0-9])|(?<![A-Za-z0-9])[WENSF]\d{2,4}(?![A-Za-z0-9])|(?<!标)注：|\b(?:TODO|FIXME|TBD)\b"
)
# 允许在文本中出现的合法规格/技术词（如 W3C、AOV、H264、D65 等），避免误报
ALLOW_CODE_RE = re.compile(r"^(?:W3C|F\d+mm|S\d{1,2}|E\d{1,2}|N\d{1,2}|D\d{2}|H264|H265|BT2020|C4D|V2|V3)$")


def _load_py(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, str(path))
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--field", required=True, help="领域编号，如 04")
    ap.add_argument("--allow-thin", action="store_true", help="允许 <3 词小类仅告警不报错")
    args = ap.parse_args()

    field = args.field.zfill(2)
    dom_dir = DOMAINS_DIR / f"F{field}"
    base_path = BASELINE_DIR / f"{field}.json"
    if not dom_dir.exists():
        print(f"[FAIL] 目录不存在: {dom_dir}")
        return 1
    if not base_path.exists():
        print(f"[FAIL] 基线文件不存在: {base_path}")
        return 1

    # 将域目录加入 sys.path 以支持内部 from fXX_schema import ...
    sys.path.insert(0, str(dom_dir))
    sys.path.insert(0, str(ROOT))

    p0: list[str] = []
    p1: list[str] = []
    p2: list[str] = []

    # 1. 文档齐全检查
    req_docs = [
        "01_现状诊断.md",
        "02_专业研究与参考来源.md",
        "03_专业知识地图.md",
        "04_完整分类体系.md",
        "05_维度与筛选字段.md",
        "06_分类边界与关联关系.md",
        "07_真实案例验证.md",
    ]
    for fn in req_docs:
        if not (dom_dir / fn).exists():
            p1.append(f"缺少文档: {fn}")

    # 2. 动态加载 schema / legacy_map / new_terms*.py
    schema_p = dom_dir / f"f{field}_schema.py"
    legacy_p = dom_dir / "legacy_map.py"
    new_ps = sorted(dom_dir.glob("new_terms*.py"))
    if not schema_p.exists() or not legacy_p.exists() or not new_ps:
        p0.append(f"缺少核心 Python 模块: schema={schema_p.exists()}, legacy={legacy_p.exists()}, new={len(new_ps)}")
        for x in p0:
            print(f"[P0] {x}")
        return 1

    schema = _load_py(schema_p, f"_f{field}_schema")
    legacy = _load_py(legacy_p, f"_f{field}_legacy")
    all_new: list[dict] = []
    for np in new_ps:
        mod = _load_py(np, f"_f{field}_{np.stem}")
        for attr in dir(mod):
            if attr.startswith("NEW_TERMS") and isinstance(getattr(mod, attr), list):
                all_new.extend(getattr(mod, attr))

    base = json.loads(base_path.read_text("utf-8"))
    base_terms = base["terms"]
    base_ids = {t["id"] for t in base_terms}

    axes = schema.AXES
    groups = schema.GROUPS
    subs = schema.SUBS
    boundaries = schema.BOUNDARIES
    src = schema.SRC
    leg_map = legacy.LEGACY_UPGRADE

    group_ids = {g["id"] for g in groups}
    sub_ids = {s["id"] for s in subs}

    # 3. 组、小类与轴契约（必含 dims 与非空 ask，禁用 group 防 look_atlas.py 静默忽略）
    for ak, ax in axes.items():
        if "group" in ax:
            p0.append(f"axes.{ak} 误用 group 键（look_atlas.py 仅读 dims，会导致逐轴锁维映射静默失效）")
        if not isinstance(ax.get("dims"), list) or not ax.get("dims"):
            p0.append(f"axes.{ak} 缺失非空 dims 列表")
        if not str(ax.get("ask") or "").strip():
            p1.append(f"axes.{ak} 缺失 ask 引导提问")
    for g in groups:
        if not re.fullmatch(r"[A-Z]", g["id"]):
            p0.append(f"group.id 非单个大写字母: {g['id']}")
    for s in subs:
        if not s["id"] or s["id"][0] not in group_ids:
            p0.append(f"sub.id 首字母不对应大类: {s['id']}")

    # 4. 边界完整性（不可少于基线）
    if len(boundaries) < len(base.get("boundaries") or []):
        p0.append(f"BOUNDARIES 数量({len(boundaries)}) 少于基线({len(base.get('boundaries') or [])})，疑似丢失旧边界")

    # 5. SRC 零根首页检查
    root_urls = [k for k, v in src.items() if v["url"].rstrip("/").count("/") <= 2]
    if root_urls:
        p0.append(f"SRC 存在根首页 URL（禁）: {root_urls}")
    used_urls = {s["url"] for t in all_new for s in t.get("sources", [])}
    unused_src = [k for k, v in src.items() if v["url"] not in used_urls]
    if unused_src:
        p2.append(f"SRC 存在未引用键: {unused_src}")

    # 6. 旧词条覆盖率
    missing_leg = sorted(base_ids - set(leg_map))
    extra_leg = sorted(set(leg_map) - base_ids)
    if missing_leg:
        p0.append(f"legacy_map 遗漏旧词条: {missing_leg}")
    if extra_leg:
        p0.append(f"legacy_map 多余未知 ID: {extra_leg}")

    # 7. 新词 ID 唯一性与全量合并校验
    new_ids = [t["id"] for t in all_new]
    dup_new = [k for k, v in Counter(new_ids).items() if v > 1]
    if dup_new:
        p0.append(f"新词条 ID 重复: {dup_new}")
    overlap = sorted(base_ids & set(new_ids))
    if overlap:
        p0.append(f"新旧词条 ID 冲突: {overlap}")
    all_ids = base_ids | set(new_ids)

    sub_c = Counter()
    sigs: dict[tuple, list[str]] = {}
    indeg = Counter()
    val_cov: dict[str, Counter] = {ax: Counter() for ax in axes}
    total_terms = len(leg_map) + len(all_new)

    for tid, up in leg_map.items():
        if up["sub"] not in sub_ids:
            p0.append(f"{tid} 非法小类 {up['sub']}")
        sub_c[up["sub"]] += 1
        dv = up["dv"]
        for ax, vals in dv.items():
            if ax not in axes:
                p0.append(f"{tid} 未知维度 {ax}")
                continue
            if axes[ax].get("one") and len(vals) != 1:
                p0.append(f"{tid} 单选轴违规 {ax}: {vals}")
            bad = set(vals) - set(axes[ax]["values"])
            if bad:
                p0.append(f"{tid} 非法维度值 {ax}: {sorted(bad)}")
            for v in vals:
                val_cov[ax][v] += 1
        sig = tuple((ax, tuple(sorted(dv.get(ax, [])))) for ax in sorted(axes))
        sigs.setdefault(sig, []).append(tid)
        for r in up.get("related") or []:
            if r not in all_ids:
                p0.append(f"{tid} related 含非本域或死链 ID: {r}")
            elif r != tid:
                indeg[r] += 1
        dm = up.get("displayMode", "")
        for m in LEAK_RE.finditer(dm):
            tok = m.group(0)
            if not ALLOW_CODE_RE.match(tok):
                p0.append(f"{tid} displayMode 泄露内部编号/待办「{tok}」: {dm}")

    # 收集全部 ID->名称、双向 near 统计
    id_to_name = {t["id"]: t["name"] for t in base_terms}
    for t in all_new:
        id_to_name[t["id"]] = t["name"]
    near_edges: set[tuple[str, str]] = set()
    for tid, up in leg_map.items():
        for n in up.get("extra_near") or []:
            if n.get("id") in all_ids:
                near_edges.add((tid, n["id"]))
    for bt in base_terms:
        tid = bt["id"]
        for n in bt.get("near") or []:
            if n.get("id") in all_ids:
                near_edges.add((tid, n["id"]))

    for t in all_new:
        tid = t["id"]
        # 契约：axis 必存在且合法（防 look_atlas.one() KeyError）
        if "axis" in t and t["axis"] not in axes:
            p0.append(f"{tid} axis 非法: {t['axis']}")
        elif "axis" not in t:
            p0.append(f"{tid} 缺失 axis 字段（look_atlas.one/clean 会直接 KeyError）")
        if not t.get("sourceKey"):
            p0.append(f"{tid} 缺失 sourceKey 字段（look_atlas.check 会报错）")
        # 契约：参数字段须为 params 且统一中文键（防 look_atlas 白名单丢弃 knobs）
        if "knobs" in t:
            p0.append(f"{tid} 误用 knobs 字段（look_atlas 白名单仅导出 params）")
        for pr in (t.get("params") or t.get("knobs") or []):
            if isinstance(pr, dict) and set(pr.keys()) != {"名称", "范围", "调了会怎样"}:
                p0.append(f"{tid} params/knobs 键名不规范: {sorted(pr.keys())}（须为 名称/范围/调了会怎样）")
                break
        if "exampleNote" in t:
            p2.append(f"{tid} 含 exampleNote（look_atlas 白名单不导出，建议并入 displayMode 或 mediaNeed）")
        if t["sub"] not in sub_ids:
            p0.append(f"{tid} 非法小类 {t['sub']}")
        sub_c[t["sub"]] += 1
        dv = t["dimValues"]
        for ax, vals in dv.items():
            if ax not in axes:
                p0.append(f"{tid} 未知维度 {ax}")
                continue
            if axes[ax].get("one") and len(vals) != 1:
                p0.append(f"{tid} 单选轴违规 {ax}: {vals}")
            bad = set(vals) - set(axes[ax]["values"])
            if bad:
                p0.append(f"{tid} 非法维度值 {ax}: {sorted(bad)}")
            for v in vals:
                val_cov[ax][v] += 1
        sig = tuple((ax, tuple(sorted(dv.get(ax, [])))) for ax in sorted(axes))
        sigs.setdefault(sig, []).append(tid)
        for r in t.get("related") or []:
            if r not in all_ids:
                p0.append(f"{tid} related 含非本域或死链 ID: {r}")
            elif r != tid:
                indeg[r] += 1
        # near ID 存在性与反向统计
        for n in t.get("near") or []:
            nid = n.get("id")
            if nid:
                if nid in all_ids:
                    near_edges.add((tid, nid))
                    if n.get("name") and n["name"] != id_to_name.get(nid):
                        p0.append(f"{tid} near.id={nid} ({id_to_name.get(nid)}) 与 near.name={n['name']} 不符")
                elif not n.get("cross"):
                    p0.append(f"{tid} near.id 不存在于本域且未标 cross=True: {nid}")
        # 硬字段与来源检查
        srcs = t.get("sources") or []
        hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in srcs if "://" in s.get("url", "")}
        if len(hosts) < 2:
            p0.append(f"{tid} 来源独立域名 < 2: {sorted(hosts)}")
        if len(t.get("say", "")) < 12:
            p1.append(f"{tid} say 过短 (<12 字)")
        if len(t.get("signs") or []) < 3:
            p1.append(f"{tid} signs < 3 条")
        if len(t.get("near") or []) < 1:
            p1.append(f"{tid} near 为空")
        blob = " ".join([
            str(t.get("prompt", "")),
            str(t.get("displayMode", "")),
            str(t.get("mediaNeed", "")),
            str(t.get("say", "")),
            " ".join(t.get("signs") or []),
            " ".join(str(n.get("diff", "")) for n in (t.get("near") or [])),
            str(t.get("when", "")),
            str(t.get("avoid", "")),
        ])
        for m in LEAK_RE.finditer(blob):
            tok = m.group(0)
            if ALLOW_CODE_RE.match(tok):
                continue
            p0.append(f"{tid} 对外字段疑似泄露内部编号/注记「{tok}」: {blob[max(0,m.start()-10):m.end()+15]}")
        # 避免新词 name 冗余包含英文括号与 en 重复（防 look_atlas.rule 双重括号）
        if re.search(r"[（(][A-Za-z][^）)]{3,}[）)]$", t.get("name", "")):
            p2.append(f"{tid} name 末尾带英文括号可能与 en 重复: {t.get('name')}")
        full_txt = json.dumps(t, ensure_ascii=False)
        for ch, reason in FORBIDDEN_CHARS.items():
            if ch in full_txt:
                p0.append(f"{tid} 含违禁字符「{ch}」: {reason}")

    # 8. 空壳/空薄小类
    empty_subs = [s["id"] for s in subs if sub_c[s["id"]] == 0]
    if empty_subs:
        p0.append(f"空壳小类: {empty_subs}")
    thin_subs = {s["id"]: sub_c[s["id"]] for s in subs if 0 < sub_c[s["id"]] < 3}
    if thin_subs:
        (p2 if args.allow_thin else p1).append(f"空薄小类(<3 词): {thin_subs}")

    # 9. 维度签名撞车与高覆盖失真
    dup_sigs = [v for v in sigs.values() if len(v) > 1]
    if dup_sigs:
        p1.append(f"存在全维度 100% 撞车词条对: {dup_sigs}")
    for ax, cnt in val_cov.items():
        for v, c in cnt.items():
            ratio = c / max(total_terms, 1)
            if ratio > 0.80:
                p1.append(f"维度值覆盖率过高失真 (>80%): {ax}={v} ({c}/{total_terms} = {ratio*100:.1f}%)")

    # 10. 零入度孤立新词
    zero_in = [tid for tid in new_ids if indeg[tid] == 0]
    if zero_in:
        p2.append(f"零入度孤立新词条（建议反向补链）: {zero_in}")

    # 11. 07_真实案例验证 留出样本检查
    case_doc = dom_dir / "07_真实案例验证.md"
    if case_doc.exists():
        txt = case_doc.read_text("utf-8")
        holdouts = len(re.findall(r"\[H\]", txt))
        if holdouts < 8:
            p1.append(f"07_真实案例验证.md 留出样本 [H] 数量不足 8 个（当前 {holdouts}）")

    print(f"=== F{field} 草稿硬验收报告 ===")
    print(f"大类={len(groups)} | 小类={len(subs)} | 轴={len(axes)} | 边界={len(boundaries)} | 旧词={len(leg_map)} | 新词={len(all_new)} | 合计={total_terms}")
    print(f"小类分布: {dict(sorted(sub_c.items()))}")
    print(f"P0={len(p0)} | P1={len(p1)} | P2={len(p2)}")
    for msg in p0:
        print(f"  [P0] {msg}")
    for msg in p1:
        print(f"  [P1] {msg}")
    for msg in p2:
        print(f"  [P2] {msg}")
    ok = len(p0) == 0 and len(p1) == 0
    print(f"结论: {'PASS（可进入独立反向审计与正式迁移）' if ok else 'FAIL（请 followup 打回修复 P0/P1）'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
