#!/usr/bin/env python3
"""每条内容“有什么、缺什么”（S35）。页面、推荐和派任务都读这里，全部从真实文件算，不手填。

技法看三个版本：原理演示、实际应用、成片里怎么用。
风格看三层：看作品、看懂它、用它做。

用法：
    .venv/bin/python tools/look_slots.py summary
    .venv/bin/python tools/look_slots.py gaps [--kind style|effect|craft] [--limit 20]
"""
from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_catalog as cat, look_library as lib, look_media as media, look_taxonomy as tax, look_works as works  # noqa: E402

GRADES = {"principle": "原理演示", "applied": "实际应用", "film": "成片里怎么用"}
LAYERS = {"watch": "看作品", "read": "看懂它", "make": "用它做"}
STATE = {"full": "有", "part": "不完整", "none": "缺"}
ORIGINS = {"work": "真实作品", "open": "改造自开源作品", "own": "自制样片", "html": "自制演示", "ai": "AI 生成", "stock": "授权素材", "sketch": "示意图", "demo": "技术示例"}


# 声音没有“圆点方块演示”这一说；脚本和选题没有画面可演，看方法和真实作品就够
NOT_NEEDED = {"A": ("principle",), "D05": ("principle", "applied"), "D06": ("principle", "applied"), "X02": ("principle", "applied"), "X03": ("principle",)}


def grades(root: Path) -> dict[str, tuple[str, str]]:
    """样片是原理演示还是实际应用。要有人看过画面才能写 applied。"""
    def build(f: Path) -> dict[str, tuple[str, str]]:
        out = {}
        for n, line in enumerate(f.read_text("utf-8").splitlines(), 1):
            if line.strip() and not line.startswith("#"):
                p = line.split(None, 2)
                if len(p) != 3 or not lib.ID_RE.fullmatch(p[0]) or p[1] not in ("principle", "applied"):
                    raise lib.LookError("INVALID_FIELD", f"grades.txt 第 {n} 行格式不对")
                out[p[0]] = (p[1], p[2])
        return out
    return cat._cached(cat.folder(root) / "grades.txt", build, {})


def sample_grade(root: Path, m: dict[str, Any]) -> str:
    hit = grades(root).get(m["id"])
    return hit[0] if hit else "applied" if m.get("grade") == "applied" else "principle"


def file_grade(x: dict[str, Any]) -> str:
    """网页录出来的演示算原理；看得见真实场景的图、对照、声音算应用。"""
    return "principle" if x.get("code") else "applied"


def file_origin(x: dict[str, Any]) -> str:
    return "html" if x.get("code") else {"ai": "ai", "own": "own", "stock": "stock"}.get(x.get("source"), "ai")


def _all(root: Path) -> dict[str, Any]:
    from tools import look_pages as pages
    return {"every": lib.load_all(root), "samples": lib.samples(root), "shows": lib.shows(root), "sketches": lib.sketch_index(root), "clips": works.by_ref(root), "pages": pages.load_all(root)}


def of(root: Path, aid: str, box: dict[str, Any] | None = None) -> dict[str, Any]:
    """一条内容的现状。have 是各版本手上有几份，state 是每一格够不够，lack 用大白话写缺什么。"""
    b = box or _all(root)
    a = b["every"][aid]
    spec, page = a.get("spec") or {}, b["pages"].get(aid) or {}
    have = Counter()
    m = b["samples"].get(aid)
    if m:
        have[sample_grade(root, m)] += 1
    for i, x in b["shows"].items():
        if i.startswith(f"{aid}-"):
            have[sample_grade(root, x)] += 1
    for x in media.items(root, aid):
        have[file_grade(x)] += 1
    if not m and lib.sketch(root, a, b["sketches"], b["samples"]):
        have["principle"] += 1
    have["film"] = len(b["clips"].get(aid, []))
    if a["kind"] == "tech":
        shown = sum(1 for x in lib.tech_demos(root, a) if x.get("loop"))
        return {"kind": "tech", "have": {"demo": shown}, "state": {}, "lack": [] if shown else ["技术示例"]}
    if a["kind"] == "style":
        ready = bool(m and m.get("params"))
        state = {"watch": "full" if have["film"] >= 2 else "part" if have["film"] or have["applied"] else "none",
                 "read": "full" if page.get("coreTraits") and page.get("commonPitfalls") else "part" if spec.get("core") else "none",
                 "make": "full" if ready else "part" if spec.get("dims") or a.get("prompt") else "none"}
        want = {"watch": f"真实作品片段（现有 {have['film']} 段，至少 2 段）", "read": "详情页内容", "make": "可以换成自己内容的样片"}
        names = LAYERS
    else:
        code = tax.place(root, a)["lib"]
        off = next((v for k, v in NOT_NEEDED.items() if code.startswith(k)), ())
        state = {k: "full" if have[k] else "none" for k in GRADES if have[k] or k not in off}
        want = {"principle": "原理演示", "applied": "高质量的实际应用", "film": "真实作品里用到它的片段"}
        names = GRADES
        if not (page.get("coreTraits") or spec.get("core")):
            state["read"], want["read"] = "none", "详情页内容"
    return {"kind": a["kind"], "have": {k: have[k] for k in GRADES}, "state": state, "names": {k: names.get(k, LAYERS.get(k, k)) for k in state}, "lack": [want[k] for k, v in state.items() if v != "full"]}


def table(root: Path) -> dict[str, dict[str, Any]]:
    b = _all(root)
    return {i: of(root, i, b) for i in b["every"]}


# ---------------------------------------------------------------- 缺口变成任务

# 一格缺了该派哪种任务。样片和作品分给能上网、能运行程序的；文字和画面分给对话工具
TASK = {"watch": "works", "film": "works", "make": "sample", "applied": "sample", "read": "page", "principle": "html"}


def weight(root: Path, b: dict[str, Any]) -> Counter:
    """先补哪条：用户收藏、用过、说喜欢的最先；再看多少任务入口和风格会用到它。"""
    user, w = lib.user_state(root), Counter()
    for i in user["favorites"]:
        w[i] += 30
    for i in user["recent"]:
        w[i] += 12
    asked = {e for t in cat.load(root).get("tasks") or [] for e in t["ids"]}
    for x in cat.links(root):
        if x["entry"] in asked and x["role"] == "demo":
            w[x["asset"]] += 6
    for a in b["every"].values():
        for e in a.get("effects") or []:
            w[e] += 2
    for i in grades(root):  # 被点名说看不出用在哪的样片
        if grades(root)[i][0] == "principle":
            w[i] += 10
    for r in wanted(root):
        w[r["ref"]] += 20
    return w


def wanted(root: Path) -> list[dict[str, Any]]:
    """用户在作品里点了“我喜欢这几秒”，但库里没有能做出来的东西。"""
    from tools import research as rs
    out = []
    home = Path(root) / "research"
    for f in sorted(home.glob("*/wanted.json")) if home.is_dir() else []:
        out += [r for r in (lib.read_json(f, {}) or {}).get("items") or [] if not r.get("done")]
    return out


def gaps(root: Path, kind: str = "", need: str = "") -> list[dict[str, Any]]:
    """按该先补哪条排好的缺口。need 只看某一种任务。没有任何画面的旧条目排在后面，不催。"""
    b = _all(root)
    w, rows = weight(root, b), []
    for i, a in b["every"].items():
        if a["kind"] == "tech" or kind and a["kind"] != kind:
            continue
        s = of(root, i, b)
        for slot, st in s["state"].items():
            if st == "full" or need and TASK[slot] != need:
                continue
            seen = sum(s["have"].values())
            rows.append({"id": i, "name": a["name"], "kind": a["kind"], "lib": tax.place(root, a)["lib"], "slot": slot, "slotName": s["names"][slot], "task": TASK[slot], "score": w[i] + (3 if seen else 0) + (2 if st == "part" else 0)})
    rows.sort(key=lambda r: (-r["score"], r["id"]))
    return rows


def summary(root: Path) -> dict[str, Any]:
    out: dict[str, Counter] = {}
    for s in table(root).values():
        for slot, st in s["state"].items():
            out.setdefault(f"{lib.KIND_NAMES[s['kind']]}：{s['names'][slot]}", Counter())[STATE[st]] += 1
    return {k: dict(v) for k, v in out.items()}


def check(root: Path) -> list[str]:
    ids, smp = set(lib.all_ids(root)), lib.samples(root)
    return [f"grades.txt 里的 {i} 没有样片" for i in grades(root) if i not in ids or i not in smp]


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("do", choices=("summary", "gaps", "check"))
    p.add_argument("--kind", default="", choices=("", "style", "effect", "craft"))
    p.add_argument("--need", default="", choices=("", *sorted(set(TASK.values()))))
    p.add_argument("--limit", type=int, default=20)
    x = p.parse_args(argv)
    if x.do == "summary":
        for k, v in summary(ROOT).items():
            print(k, v)
    elif x.do == "gaps":
        for r in gaps(ROOT, x.kind, x.need)[: x.limit]:
            print(r["score"], r["id"], r["name"], "缺", r["slotName"], "→", r["task"])
    else:
        bad = check(ROOT)
        print("\n".join(bad) or "没有问题")
        return 1 if bad else 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
