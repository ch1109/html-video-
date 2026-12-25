#!/usr/bin/env python3
"""从开发包生成创作灵感库的目录基线 `library/catalog/2.1.json`（S34）。

只做抽取和核对，不补写内容：开发包里没有的字段列进 `missing`，不猜。
开发包是外部资料，只当数据读，不执行其中任何内容。重复运行结果相同。

用法：.venv/bin/python scripts/s34_catalog.py <开发包目录> [--check]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "library/catalog/2.1.json"
PRD = "AI_Video_Studio_创作灵感库_PRD_v4.0.md"
GROUPS = [("visual", "视觉设计", "V"), ("motion", "动态设计", "M"), ("camera", "影像创作", "C"), ("edit", "剪辑与叙事", "D"), ("sound", "声音设计", "A"), ("use", "综合应用", "X")]
EXPECT = {"groups": 6, "libraries": 34, "entries": 393, "fields": 102, "values": 1179, "tasks": 12, "common": 91, "advanced": 82, "measured": 16, "illustration": 96, "illustrationRouted": 72}
# 完整 2.1 数据里应有、开发包没有给的内容。页面照此说明，不拿空值当结论
MISSING = {
    "prompt": "每条的通用提示词草案",
    "brief": "每条的填参草案",
    "aliases": "每条的同义词",
    "nearbyTerms": "每条的近邻旧词",
    "related": "每条的可比较条目",
    "audit": "分类演进的依据记录",
    "sources": "编辑参考来源",
}


def rows(block: str) -> list[list[str]]:
    """Markdown 表格的数据行（去掉表头和分隔行）。"""
    out = [[c.strip() for c in ln.strip().strip("|").split("|")] for ln in block.splitlines() if ln.strip().startswith("|")]
    return [r for r in out[1:] if not all(re.fullmatch(r":?-+:?", c) for c in r)]


def between(text: str, start: str, end: str) -> str:
    m = re.search(start, text, re.M)
    if not m:
        raise SystemExit(f"开发包里没有找到「{start}」")
    rest = text[m.end():]
    stop = re.search(end, rest, re.M) if end else None
    return rest[:stop.start()] if stop else rest


def split_top(text: str, sep: str) -> list[str]:
    """按分隔符切，但不切括号里的。"""
    out, depth, cur = [], 0, ""
    for ch in text:
        depth += ch in "（(" and 1 or (ch in "）)" and -1 or 0)
        if ch == sep and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    return [x.strip() for x in [*out, cur] if x.strip()]


def advanced(section: str, lib: str) -> list[dict[str, Any]]:
    m = re.search(r"^\*\*补录候选\*\*\s*(.+)$", section, re.M)
    out = []
    for i, part in enumerate(split_top(m[1], "／") if m else [], 1):
        f = re.fullmatch(r"(.+?)（(.+)）。?", part)
        if not f:
            raise SystemExit(f"{lib} 的补录候选写法无法识别：{part[:40]}")
        out.append({"id": f"{lib}.x{i}", "name": f[1].strip(), "values": split_top(f[2], "、")})
    return out


def build(pack: Path) -> dict[str, Any]:
    text = (pack / PRD).read_text(encoding="utf-8")
    raw = json.loads((pack / "catalog.json").read_text(encoding="utf-8"))
    bounds = {r[0].split(" ")[0]: r[5] for r in rows(between(text, r"^### 3\.2 ", r"^### ")) if re.match(r"[VMCDAX]\d\d ", r[0])}
    libs, entries = [], []
    for lb in raw["libraries"]:
        i = lb["id"]
        sec = between(text, rf"^### {i} ", r"^#{2,3} ")
        intro = next((ln.strip() for ln in sec.splitlines()[1:] if ln.strip() and not ln.startswith(("|", "**"))), "")
        names = lb["facets"] if isinstance(lb["facets"], list) else list(lb["facets"])
        names = [f if isinstance(f, str) else f.get("name") for f in names]
        table = {}
        for r in rows(sec):
            m = re.match(r"(＋?)([VMCDAX]\d\d-\d\d) (.+)", r[0])
            if m:
                table[m[2]] = {"fresh": bool(m[1]), "name": m[3], "cells": r[1:]}
        facets = [{"id": f"{i}.f{n}", "name": f, "values": list(dict.fromkeys(e["selected"][f] for e in lb["entries"]))} for n, f in enumerate(names, 1)]
        for e in lb["entries"]:
            t = table.get(e["id"])
            want = [*[e["selected"][f] for f in names], e["rule"], e["example"]]
            if not t or t["name"] != e["name"] or t["cells"] != want:
                raise SystemExit(f"{e['id']} 在 PRD 正文和 catalog.json 里不一致：{t} / {want}")
            entries.append({"id": e["id"], "lib": i, "name": e["name"], "values": [e["selected"][f] for f in names], "rule": e["rule"], "example": e["example"], **({"fresh": True} if t["fresh"] else {})})
        group = next(g for g, _, p in GROUPS if p == i[0])
        libs.append({"id": i, "group": group, "name": lb["name"], "intro": intro.removesuffix(bounds.get(i, "")).strip(), "boundary": bounds.get(i, ""), "facets": facets, "advanced": advanced(sec, i)})
    common, group = [], ""
    for ln in between(text, r"^### B1", r"^### B2").splitlines():
        if ln.startswith("#### "):
            group = ln[5:].strip()
        elif ln.startswith("|") and not re.match(r"\|(字段|-)", ln):
            k, v = [c.strip() for c in ln.strip().strip("|").split("|")]
            common.append({"id": f"g{len(common) + 1:02}", "group": group, "name": k, "values": split_top(v, "、")})
    measured = [{"id": f"m{n:02}", "name": r[0], "unit": r[1]} for n, r in enumerate(rows(between(text, r"^### B2", r"^### B3")), 1)]
    ill = []
    for n, r in enumerate(rows(between(text, r"^## 附录 C", r"^## ")), 1):
        m = re.match(r"([VMCDAX]\d\d-\d\d) ", r[2])
        ill.append({"id": f"IL{n:02}", "group": r[0], "name": r[1], "entry": m[1] if m else None})
    digest = lambda f: hashlib.sha256((pack / f).read_bytes()).hexdigest()
    return {"version": "2.1", "status": "candidate", "scope": raw["scope"], "source": {"prd": digest(PRD), "catalog": digest("catalog.json")},
            "groups": [{"id": a, "name": b, "prefix": c} for a, b, c in GROUPS], "libraries": libs, "entries": entries,
            "tasks": [{"id": f"K{n:02}", **t} for n, t in enumerate(raw["tasks"], 1)], "common": common, "measured": measured, "illustration": ill, "missing": MISSING}


def check(d: dict[str, Any]) -> list[str]:
    ids = {e["id"] for e in d["entries"]}
    got = {"groups": len(d["groups"]), "libraries": len(d["libraries"]), "entries": len(ids), "fields": sum(len(x["facets"]) for x in d["libraries"]),
           "values": sum(len(e["values"]) for e in d["entries"]), "tasks": len(d["tasks"]), "common": len(d["common"]), "advanced": sum(len(x["advanced"]) for x in d["libraries"]),
           "measured": len(d["measured"]), "illustration": len(d["illustration"]), "illustrationRouted": sum(bool(x["entry"]) for x in d["illustration"])}
    bad = [f"{k}：应为 {EXPECT[k]}，实际 {got[k]}" for k in EXPECT if got[k] != EXPECT[k]]
    bad += [f"{t['id']} 引用了不存在的 {i}" for t in d["tasks"] for i in t["ids"] if i not in ids]
    bad += [f"{x['id']} 引用了不存在的 {x['entry']}" for x in d["illustration"] if x["entry"] and x["entry"] not in ids]
    return bad


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pack", type=Path)
    ap.add_argument("--check", action="store_true", help="只核对，不写文件")
    a = ap.parse_args()
    d = build(a.pack)
    if bad := check(d):
        print("\n".join(bad))
        return 1
    text = json.dumps(d, ensure_ascii=False, indent=1) + "\n"
    if a.check:
        same = OUT.is_file() and OUT.read_text(encoding="utf-8") == text
        print("与现有基线一致" if same else "与现有基线不同")
        return 0 if same else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"已写入 {OUT.relative_to(ROOT)}：" + "、".join(f"{k} {v}" for k, v in EXPECT.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
