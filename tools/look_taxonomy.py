#!/usr/bin/env python3
"""创作灵感库的分类与归属（S32）。

分类字典是 `library/taxonomy.json`，改库、改二级分类都只改这个文件，页面和校验跟着变。
旧条目的归属写在 `library/placement.txt`；用户改过的写进资产修订（字段 lib、sub、also），优先于该表。
技术条目不进专业库，只进技术索引。

用法：
    .venv/bin/python tools/look_taxonomy.py check                 # 每个旧编号都有去向，取值都在字典里
    .venv/bin/python tools/look_taxonomy.py ledger <输出.csv>      # 迁移对账清单
    .venv/bin/python tools/look_taxonomy.py gaps                   # 每个库有多少条、缺什么媒体
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402

PENDING = "?"
_TAX: dict[tuple[str, int], dict[str, Any]] = {}
_PLACE: dict[tuple[str, int], dict[str, dict[str, Any]]] = {}


def load(root: Path) -> dict[str, Any]:
    f = lib.base(root) / "taxonomy.json"
    if not f.is_file():
        return {"domains": [], "libs": []}
    key = (str(f), f.stat().st_mtime_ns)
    if key not in _TAX:
        _TAX.clear()
        _TAX[key] = json.loads(f.read_text(encoding="utf-8"))
    return _TAX[key]


def view(root: Path) -> dict[str, Any]:
    """给页面用的分类。有 18 个领域时按领域浏览，34 个库的编号不变；去掉字典里的 fields 就回到原来的分法。"""
    d = load(root)
    if not d.get("fields"):
        return d
    home = {c: f["id"] for f in d["fields"] for c in f["libs"]}
    aside = [x["code"] for x in d["libs"] if x["code"] not in home and x["domain"] == "craft"]
    return {**d, "groups": [*d["fields"], *([{"id": "aside", "name": "AI 生成与连续性", "say": "让 AI 画得准、前后对得上", "libs": aside}] if aside else [])],
            "domains": [{**x, "name": "分领域找", "say": "18 个专业领域"} if x["id"] == "craft" else x for x in d["domains"] if x["id"] != "style"],
            "libs": [{**x, "domain": "craft", "group": home[x["code"]]} if x["code"] in home else {**x, "group": "aside"} if x["code"] in aside else x for x in d["libs"]]}


def libs(root: Path) -> dict[str, dict[str, Any]]:
    return {x["code"]: x for x in load(root)["libs"]}


def switched(root: Path) -> bool:
    """目录 2.1 的归属是否启用。关掉就回到旧归属，资产本身不受影响。"""
    return (lib.base(root) / "catalog/switch.json").is_file()


def overlay(root: Path) -> dict[str, dict[str, Any]]:
    """目录 2.1 换过主库或补了关联库的条目。"""
    return _table(lib.base(root) / "catalog/placement.txt") if switched(root) else {}


def table(root: Path) -> dict[str, dict[str, Any]]:
    return _table(lib.base(root) / "placement.txt")


def _table(f: Path) -> dict[str, dict[str, Any]]:
    if not f.is_file():
        return {}
    key = (str(f), f.stat().st_mtime_ns)
    if key not in _PLACE:
        out = {}
        for line in f.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            aid, code, sub, also, note = line.split(" ", 4)
            out[aid] = {"lib": "" if code == PENDING else code, "sub": "" if sub == "-" else sub,
                        "also": [] if also == "-" else also.split(","), "note": note, "pending": code == PENDING, "basis": "ai"}
        for old in [k for k in _PLACE if k[0] == key[0]]:
            del _PLACE[old]
        _PLACE[key] = out
    return _PLACE[key]


def place(root: Path, a: dict[str, Any]) -> dict[str, Any]:
    """一条资产归在哪。人改过的优先；没有归属的算待整理，不替它猜。"""
    if a["kind"] == "tech":
        return {"lib": "", "sub": "", "also": [], "pending": False, "basis": "", "note": "技术索引"}
    p = dict(table(root).get(a["id"]) or {"lib": "", "sub": "", "also": [], "note": "", "pending": True, "basis": ""})
    new, prov = overlay(root).get(a["id"]), a.get("provenance") or {}
    if "lib" in a:
        p |= {"lib": a["lib"], "sub": a.get("sub") or "", "pending": not a["lib"], "basis": (prov.get("lib") or {}).get("basis", "human")}
    if "also" in a:
        p["also"] = a["also"]
    if new:  # 新目录的归属压过旧表和制作方填的，但不动用户自己改过的
        mine = lambda k: k in a and ((prov.get(k) or {}).get("by") == "user" or (prov.get(k) or {}).get("basis") == "human")
        if not mine("lib"):
            p |= {k: new[k] for k in ("lib", "sub", "note", "pending", "basis")}
            if not mine("also"):
                p["also"] = new["also"]
    return p


def check_fields(root: Path, patch: dict[str, Any], cur: dict[str, Any] | None = None) -> None:
    """保存前核对归属和专业字段的取值。"""
    known = libs(root)
    code = patch.get("lib", (cur or {}).get("lib", ""))
    if "lib" in patch and patch["lib"] and patch["lib"] not in known:
        raise lib.LookError("INVALID_FIELD", f"没有这个库：{patch['lib']}")
    if patch.get("sub") and patch["sub"] not in known.get(code, {}).get("subs", []):
        raise lib.LookError("INVALID_FIELD", f"「{known.get(code, {}).get('name', '待整理')}」没有二级分类 {patch['sub']}")
    if bad := [x for x in patch.get("also") or [] if x not in known or x == code]:
        raise lib.LookError("INVALID_FIELD", f"关联库不对：{'、'.join(bad)}")
    detail = (patch.get("spec") or {}).get("detail") or {}
    if detail and code in known and (bad := [k for k in detail if k not in known[code]["detail"]]):
        raise lib.LookError("INVALID_FIELD", f"「{known[code]['name']}」没有专业字段 {'、'.join(bad)}；可以写 {'、'.join(known[code]['detail'])}")


def check(root: Path) -> list[str]:
    known, rows, out = libs(root), table(root), []
    ids = {i for i in lib.baseline(root) if i[0] in "SE"}
    out += [f"{i} 没有归属记录" for i in sorted(ids - set(rows))] + [f"{i} 不是现有条目" for i in sorted(set(rows) - ids)]
    extra = overlay(root)
    out += [f"目录 2.1 的归属表里有不存在的 {i}" for i in extra if i not in set(lib.all_ids(root))]
    for i, p in [*rows.items(), *extra.items()]:
        if not p["pending"] and (p["lib"] not in known or p["sub"] not in known[p["lib"]]["subs"]):
            out.append(f"{i} 的分类不在字典里：{p['lib']} {p['sub']}")
        out += [f"{i} 的关联库不对：{x}" for x in p["also"] if x not in known or x == p["lib"]]
    return out


def _todo(p: dict[str, Any], a: dict[str, Any], media: str, pics: int) -> str:
    if p["pending"]:
        return "待整理"
    if p["lib"] == "V01" and pics < 2:
        return "补图"
    if media == "borrowed":
        return "补单独演示"
    if not (a.get("spec") or {}).get("core"):
        return "补充"
    return "保留"


def ledger(root: Path) -> list[dict[str, Any]]:
    """迁移对账：每个旧编号从哪来、到哪去、媒体还在不在、接下来怎么处理。"""
    from tools import look_analysis as ana, look_media
    smp, sk, known = lib.samples(root), lib.sketch_index(root), libs(root)
    rows = []
    for i, a in lib.load_all(root).items():
        if i not in lib.baseline(root):
            continue
        p, kind = place(root, a), ana.media_kind(root, a, smp, sk)
        files = [x for x in _files(root, a, smp, sk)]
        gone = [f for f in files if not (Path(root) / f).is_file()]
        also = p["also"]
        rows.append({"旧编号": i, "名称": a["name"], "类型": lib.KIND_NAMES[a["kind"]], "原分类": a.get("category") or "", "新主库": "技术索引" if a["kind"] == "tech" else f"{p['lib']} {known[p['lib']]['name']}" if p["lib"] else "待整理",
                     "二级分类": p["sub"], "关联库": "、".join(f"{x} {known[x]['name']}" for x in also), "判断依据": p["note"], "待复核": "是" if p["pending"] else "否（AI 判断，未经人确认）" if p["basis"] == "ai" else "否",
                     "媒体": ana.MEDIA[kind], "媒体文件数": len(files), "缺失文件": "、".join(gone), "处置": "保留" if a["kind"] == "tech" else _todo(p, a, kind, len(look_media.items(root, i)))})
    return rows


def _files(root: Path, a: dict[str, Any], smp: dict, sk: dict) -> list[str]:
    if a["id"] in smp:
        return [f"library/samples/{a['id']}/{x}" for x in ("sample.js", "manifest.json", "loop.webm", "poster.jpg")]
    if a["kind"] == "tech":
        return [x[k].removeprefix("/files/") for x in lib.tech_demos(root, a) for k in ("loop", "poster") if x[k]]
    s = lib.sketch(root, a, sk, smp)
    return [s[k].removeprefix("/files/") for k in ("loop", "poster")] if s else []


def gaps(root: Path) -> list[dict[str, Any]]:
    from tools import look_media
    known = libs(root)
    out = {c: {"code": c, "name": x["name"], "main": 0, "also": 0, "withMedia": 0, "empty": list(x["subs"])} for c, x in known.items()}
    for a in lib.load_all(root).values():
        p = place(root, a)
        if p["lib"] in out:
            r = out[p["lib"]]
            r["main"] += 1
            r["withMedia"] += bool(look_media.items(root, a["id"]))
            if p["sub"] in r["empty"]:
                r["empty"].remove(p["sub"])
        for x in p["also"]:
            out[x]["also"] += 1
    return list(out.values())


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="创作灵感库：分类与归属")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    sub.add_parser("gaps")
    sub.add_parser("ledger").add_argument("out")
    a = ap.parse_args(argv)
    if a.cmd == "check":
        bad = check(ROOT)
        print("\n".join(bad) or f"{len(table(ROOT))} 条归属都对得上")
        return 1 if bad else 0
    if a.cmd == "gaps":
        for r in gaps(ROOT):
            print(f"{r['code']} {r['name']}：主归属 {r['main']}，关联 {r['also']}，有示例媒体 {r['withMedia']}；空的二级分类：{'、'.join(r['empty']) or '无'}")
        return 0
    rows = ledger(ROOT)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    with open(a.out, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} 条已写入 {a.out}；缺失文件的有 {sum(bool(r['缺失文件']) for r in rows)} 条")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
