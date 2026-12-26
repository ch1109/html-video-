#!/usr/bin/env python3
"""用真实作品检验分类够不够用（S35，PRD §3.8）。数字全部从样本算出来，没测过就写没测过。

library/catalog/audit.json   样本：每件作品可借用的点，对应到哪些条目
library/catalog/terms.json   新名词的去处：别名、变体、组合可以直接搜到；只有独立的新做法才进新增提案

用法：
    .venv/bin/python tools/look_audit.py report
    .venv/bin/python tools/look_audit.py replay <新目录版本号>   # 发布新目录前重放旧内容，有丢失就不能发布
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
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_catalog as cat, look_library as lib, look_like as like, look_works as works  # noqa: E402

LookError = lib.LookError
GROUPS = {"design": ("设计", 100), "ai": ("AI 图像与视频", 100), "code": ("创意编程", 100), "web": ("网站交互", 50), "mg": ("MG 动画", 50), "edit": ("影视广告剪辑", 50), "art": ("实验艺术", 50)}
MATCH = {"direct": "直接对上", "combine": "几条合起来能表达", "forced": "勉强对上", "missing": "库里没有"}
# 新名词的去处。前三种指向已有条目，entry 是全新的做法，study 证据还不够
KINDS = {"alias": "同一种做法的别名", "variant": "只变参数或题材", "recipe": "几条合起来的组合", "entry": "独立的新做法", "study": "还要再找证据"}
PROOF = {"differs": "和最像的那条有什么区别", "counter": "一个反例", "swap": "换题材时什么不能变", "fails": "什么情况会失败"}


def _bad(text: str) -> LookError:
    return LookError("INVALID_FIELD", text)


def _text(b: dict[str, Any], key: str, name: str, need: bool = True) -> str:
    v = str(b.get(key) or "").strip()
    if need and not v:
        raise _bad(f"还没写{name}")
    return v[:400]


def _ids(root: Path, raw: Any, least: int = 0) -> list[str]:
    ids, known = list(dict.fromkeys(str(x) for x in raw or [])), cat.entries(root)
    if gone := [i for i in ids if i not in known]:
        raise _bad(f"目录里没有 {'、'.join(gone)}")
    if len(ids) < least:
        raise _bad(f"至少要写 {least} 条对应的做法")
    return ids


def load(root: Path) -> dict[str, Any]:
    return lib.read_json(cat.folder(root) / "audit.json", {}) or {"v": 1, "seed": "s35", "samples": []}


def _blind(seed: str, ref: str) -> bool:
    """五分之一留作盲测，由种子和编号决定，谁都改不了。"""
    return int(hashlib.sha256(f"{seed}/{ref}".encode()).hexdigest(), 16) % 5 == 0


# ---------------------------------------------------------------- 样本

def sample(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    """记一件样本：最多三个可借用的点。看不到原作的写 unjudged 原因，不计入覆盖率。"""
    ref, group = str(b.get("ref") or ""), str(b.get("group") or "")
    if group not in GROUPS:
        raise _bad("group 只能是 " + "、".join(GROUPS))
    w = works.get(root, ref)
    row: dict[str, Any] = {"ref": ref, "group": group, "at": lib.now(), "catalog": cat.current(root), "points": [], "unjudged": _text(b, "unjudged", "", False)}
    if not row["unjudged"]:
        if w["seen"] != "page":
            raise _bad("没看过画面的作品不能判断，写 unjudged 说明原因")
        raw = b.get("points") or []
        if not isinstance(raw, list) or not 1 <= len(raw) <= 3:
            raise _bad("每件写 1 到 3 个可借用的点")
        for p in raw:
            m = p.get("match")
            if m not in MATCH:
                raise _bad("match 只能是 " + "、".join(MATCH))
            ids = _ids(root, p.get("entries"), {"direct": 1, "combine": 2, "forced": 1, "missing": 0}[m])
            if m == "missing" and ids:
                raise _bad("库里没有的点不能再写对应条目，只是有点像就选 forced")
            row["points"].append({"text": _text(p, "text", "这个点是什么"), "evidence": _text(p, "evidence", "在第几秒看到的"), "match": m, "entries": ids,
                                  "how": _text(p, "how", "几条怎么连起来", m == "combine"), "searchMiss": bool(p.get("searchMiss"))})
    with lib.lock(root):
        d = load(root)
        d["samples"] = [*[x for x in d["samples"] if x["ref"] != ref], row]
        lib._cache._atomic_write_json(cat.folder(root) / "audit.json", d)
    return row


def _score(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """完全表达成功的作品 / 能判断的作品。分母是零就没有比例。"""
    judged = [x for x in rows if not x["unjudged"]]
    points = [p["match"] for x in judged for p in x["points"]]
    full = [x for x in judged if all(p["match"] in ("direct", "combine") for p in x["points"])]
    return {"samples": len(rows), "judged": len(judged), "full": len(full), "unjudged": len(rows) - len(judged), "rate": round(len(full) / len(judged), 3) if judged else None,
            "points": {k: points.count(k) for k in MATCH}, "say": f"{len(full)}/{len(judged)}" if judged else "还没测"}


def queries(root: Path, version: str = "") -> list[dict[str, Any]]:
    """题目先定好、答案先写好的查询：用「想要的效果」里的原话，看前五条有没有对的做法。"""
    out = []
    for w in like.wants(root):
        top = [r["id"] for r in cat.find(root, w["say"], 5, version=version)]
        out.append({"q": w["say"], "want": w["ways"], "top": top, "hit": bool({y for x in w["ways"] for y in cat.moved(root, x, version)} & set(top))})
    return out


def report(root: Path) -> dict[str, Any]:
    d, cov = load(root), cat.coverage(root)
    rows, names = d["samples"], {x["id"]: x["name"] for x in cat.load(root).get("libraries") or []}
    title = {i: w["title"] for i, w in works.load_all(root).items()}
    groups = []
    for k, (name, target) in GROUPS.items():
        mine = [x for x in rows if x["group"] == k]
        groups.append({"id": k, "name": name, "target": target, **_score(mine),
                       "missing": [{"ref": x["ref"], "title": title.get(x["ref"], x["ref"]), "why": x["unjudged"]} for x in mine if x["unjudged"]],
                       # 盲测的样本只计数，不露出是哪一点没对上，免得照着答案改分类
                       "failed": [{"ref": x["ref"], "title": title.get(x["ref"], x["ref"]), "points": [] if _blind(d["seed"], x["ref"]) else [p for p in x["points"] if p["match"] in ("forced", "missing")]}
                                  for x in mine if any(p["match"] in ("forced", "missing") for p in x["points"])]})
    asks, target = queries(root), sum(t for _, t in GROUPS.values())
    text = [{"id": i, "name": names[i], "entries": c["entries"]} for i, c in cov.items() if not c["demo"]]
    enough = all(g["judged"] >= g["target"] for g in groups)
    total = _score(rows)
    lack = [f"{g['name']}还差 {g['target'] - g['samples']} 件" for g in groups if g["samples"] < g["target"]]
    return {"catalog": cat.current(root), "total": {**total, "target": target}, "groups": groups, "blind": sum(_blind(d["seed"], x["ref"]) for x in rows),
            "search": {"asked": len(asks), "hit": sum(a["hit"] for a in asks), "rows": asks}, "textOnly": text,
            "entries": {k: sum(c[k] for c in cov.values()) for k in ("entries", "demo", "near", "none")}, "enough": enough, "lack": lack,
            "say": f"已用 {total['samples']} 件作品检验，建议 {target} 件。" + ("" if enough else "样本不够，分类还没有验证过。") + (f"能判断的里完全表达成功 {total['say']}，另有 {total['unjudged']} 件缺证据。" if total["samples"] else "")}


# ---------------------------------------------------------------- 新名词去哪

def terms(root: Path) -> list[dict[str, Any]]:
    return cat.extra(root)


def term(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    """登记一个新名词。说成独立新做法但证据不够的，自动降为“还要再找证据”。"""
    name, kind = _text(b, "name", "名称")[:40], str(b.get("kind") or "")
    if kind not in KINDS:
        raise _bad("kind 只能是 " + "、".join(KINDS))
    if hit := next((e for e in cat.entries(root).values() if e["name"] == name), None):
        raise _bad(f"目录里已经有「{name}」（{hit['id']}）")
    row: dict[str, Any] = {"name": name, "kind": kind, "to": _ids(root, b.get("to"), {"alias": 1, "variant": 1, "recipe": 2}.get(kind, 0)), "why": _text(b, "why", "为什么这样归"), "at": lib.now()}
    if kind in ("alias", "variant") and len(row["to"]) != 1:
        raise _bad("别名和变体只能指向一条做法")
    if kind in ("entry", "study"):
        row["proof"] = {k: _text(b.get("proof") or {}, k, n, False) for k, n in PROOF.items()}
        row["sources"] = [works.get(root, str(x))["id"] for x in dict.fromkeys(b.get("sources") or [])]
        authors = {works.get(root, x)["author"] for x in row["sources"] if works.get(root, x)["seen"] == "page"}
        row["lack"] = [f"还没写{n}" for k, n in PROOF.items() if not row["proof"][k]] + ([] if len(authors) >= 2 else ["还没有两位不同作者的作品作证，而且要看过画面"])
        row["kind"] = "study" if row["lack"] else kind
    with lib.lock(root):
        rows = [*[x for x in terms(root) if x["name"] != name], row]
        lib._cache._atomic_write_json(cat.folder(root) / "terms.json", {"v": 1, "items": rows})
    return row


def proposals(root: Path) -> list[dict[str, Any]]:
    """只有独立的新做法才排队等用户决定。"""
    return [x for x in terms(root) if x["kind"] == "entry"]


# ---------------------------------------------------------------- 换新目录之前先重放

def used(root: Path) -> dict[str, list[str]]:
    """现在哪些地方写着条目号：作品、专题、对应关系、用户的研究和项目。只读不改。"""
    base, out = lib.base(root), {}
    files = [*base.glob("works/*.json"), *base.glob("front/*.json"), *base.glob("pages/*.json"), base / "wants.json", *(cat.folder(root) / f for f in ("links.txt", "needs.txt", "audit.json", "terms.json")),
             *(root / "research").rglob("*.json"), *(root / "projects").glob("*/look*.json"), *(root / "projects").glob("*/look*/*.json")]
    for f in files:
        if f.is_file():
            for i in set(re.findall(r"(?<![A-Za-z0-9-])[VMCDAX]\d{2}-\d{2}(?![0-9-])", f.read_text("utf-8", errors="ignore"))):
                out.setdefault(i, []).append(str(f.relative_to(root)))
    return out


def replay(root: Path, version: str) -> dict[str, Any]:
    """拿旧查询、旧引用和样本在新目录里走一遍。丢了东西或原来能表达的变得不能表达，就不能发布。"""
    old, new = cat.entries(root), cat.entries(root, version)
    if not new:
        raise LookError("CATALOG_NOT_FOUND", f"没有目录文件 {version}.json", 404)
    go = lambda i: cat.moved(root, i, version)  # noqa: E731
    lost = [{"id": i, "name": old[i]["name"], "at": sorted(at)[:5], "places": len(at)} for i, at in sorted(used(root).items()) if i in old and not go(i)]
    silent = [{"id": i, "name": e["name"]} for i, e in old.items() if not go(i) and i not in {x["id"] for x in lost}]
    before, after = queries(root), queries(root, version)
    dropped = [a["q"] for a, b in zip(before, after) if a["hit"] and not b["hit"]]

    def fate(p: dict[str, Any]) -> str:
        to = [go(i) for i in p["entries"]]
        if p["match"] in ("forced", "missing"):
            return p["match"]
        if not all(to):
            return "missing"
        return "combine" if len({x for r in to for x in r}) > 1 else "direct"
    rows = [x for x in load(root)["samples"] if not x["unjudged"]]
    was, now = ([p["match"] for x in rows for p in x["points"]], [fate(p) for x in rows for p in x["points"]])
    worse = [{"ref": x["ref"], "text": p["text"]} for x in rows for p in x["points"] if p["match"] in ("direct", "combine") and fate(p) == "missing"]
    return {"from": cat.current(root), "to": version, "ok": not (lost or silent or dropped or worse), "moved": {i: go(i) for i in old if go(i) and go(i) != [i]}, "added": [i for i in new if i not in old],
            "lost": lost, "gone": silent, "queries": {"asked": len(before), "before": sum(a["hit"] for a in before), "after": sum(a["hit"] for a in after), "dropped": dropped},
            "points": {"before": {k: was.count(k) for k in MATCH}, "after": {k: now.count(k) for k in MATCH}, "worse": worse}, "checked": sum(len(x) for x in used(root).values())}


def check(root: Path) -> list[str]:
    known, every, out = cat.entries(root), works.load_all(root), []
    for x in load(root)["samples"]:
        if x["ref"] not in every:
            out.append(f"样本 {x['ref']} 对应的作品不在了")
        out += [f"样本 {x['ref']} 指向不存在的 {i}" for p in x["points"] for i in p["entries"] if not cat.moved(root, i)]
    return out + [f"名词「{x['name']}」指向不存在的 {i}" for x in terms(root) for i in x["to"] if i not in known and not cat.moved(root, i)]


def act(root: Path, b: dict[str, Any]) -> Any:
    do = b.get("do") or "report"
    if do == "report":
        return {**report(root), "proposals": proposals(root)}
    if do == "replay":
        return replay(root, str(b.get("version") or ""))
    if do == "sample":
        return sample(root, b)
    if do == "term":
        return term(root, b)
    raise LookError("NOT_FOUND", "没有这个操作", 404)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="用真实作品检验分类")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("report")
    sub.add_parser("replay").add_argument("version")
    a = ap.parse_args(argv)
    r = report(ROOT) if a.cmd == "report" else replay(ROOT, a.version)
    print(json.dumps(r, ensure_ascii=False, indent=1))
    return 0 if a.cmd == "report" or r["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
