#!/usr/bin/env python3
"""详情页先给看什么（S37）。12 种看法对应 12 种要判断的问题，按“想借走什么”分，不按文件后缀分。

library/catalog/experience.csv   393 个做法条目各自建议的看法，来自详情页 PRD v2.0 的配套表
library/pages/<编号>.json         某一条另外能从哪些角度看（views），以及切点、机位、叙事对照等人写的标注

- 选看法的先后：网址里点名的 → 从哪个条目进来 → 这条自己的条目特例 → 所在专业库的默认。
- 选好后用真实素材核对。证据不够时看法不变，写明缺什么，页面退回普通画面，不拿别的顶替。
- 只决定先看什么。不改分类、收藏，也不改已经选进作品的内容。

用法：
    .venv/bin/python tools/look_views.py check      # 配置有没有漏条目、写错看法
    .venv/bin/python tools/look_views.py ledger     # 每一条建议看什么、实际能不能看、差什么
"""
from __future__ import annotations

import csv
import io
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_catalog as cat, look_library as lib, look_taxonomy as tax  # noqa: E402

# name 看法名，ask 帮她判断的问题，use 主按钮，again 能当场改时的按钮，take 会带走什么
TYPES: dict[str, dict[str, str]] = {
    "T01": {"name": "看画面", "ask": "换个题材，还认得出是这种画法吗？", "use": "用这个画法创作", "try": "换成我的内容", "take": "造型、笔触、光影和构图的规律"},
    "T02": {"name": "看版式", "ask": "先看到哪里？换成长中文还成立吗？", "use": "套用这个版式", "try": "换成我的文字", "take": "版式、字级、配色和网格"},
    "T03": {"name": "看动作", "ask": "什么在动，怎样开始、怎样停下？", "use": "用这个动作创作", "try": "改参数试试", "take": "谁在动、什么时候动、动多少、快慢怎么变"},
    "T04": {"name": "看衔接", "ask": "前后两段怎么接？我的素材合适吗？", "use": "保存这个转场要求", "try": "换成我的两段", "take": "切点、方向、遮挡条件和过渡时长"},
    "T05": {"name": "看前后", "ask": "改了哪里，原来的细节还在吗？", "use": "用这个处理", "try": "换成我的内容", "take": "处理步骤、作用在哪、强度和色彩条件"},
    "T06": {"name": "看镜头", "ask": "动的是机位、焦点，还是主体？", "use": "使用这个镜头方案", "try": "换成我的内容", "take": "起止景别、机位和主体的关系、焦点"},
    "T07": {"name": "看剪点", "ask": "为什么在这里切？早一点晚一点会怎样？", "use": "保存这个剪法", "try": "换成我的内容", "take": "切在哪、凭什么切、声音和画面差多少"},
    "T08": {"name": "看整片", "ask": "整条片子靠什么统一？哪一段能借？", "use": "选用整套规律", "try": "换成我的内容", "take": "贯穿全片的规律，或者选中的一段"},
    "T09": {"name": "听声音", "ask": "听起来怎样？和动作怎么对上？", "use": "保存这个声音要求", "try": "", "take": "声音的听感、检索词和对准动作的那一刻"},
    "T10": {"name": "看讲法", "ask": "信息怎么排，才会让人想看下去？", "use": "套用这个结构", "try": "换成我的内容", "take": "信息的先后和每一步的作用，不带走原来的内容"},
    "T11": {"name": "动手试", "ask": "做什么操作，会有什么反应？", "use": "使用这套交互规则", "try": "", "take": "怎么触发、过程里怎么变、怎么回到开头"},
    "T12": {"name": "看怎么用", "ask": "换成我的内容能不能做出来？", "use": "用这个模板创作", "try": "换成我的内容", "take": "能换的位置、固定的部分和输出条件"},
}
ALL = "按资产决定"
COLS = ("目录ID", "主库", "默认体验", "可选辅助体验", "配置来源", "适配重点", "建议对照方式")
SEG = re.compile(r"(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)")


def table(root: Path) -> dict[str, dict[str, Any]]:
    """条目编号 → {type, more, own, focus, compare}。own 是这个条目单独定的，不是跟着库走。"""
    def build(f: Path) -> dict[str, dict[str, Any]]:
        out = {}
        for r in csv.DictReader(io.StringIO(f.read_text(encoding="utf-8-sig"))):
            more = r["可选辅助体验"].strip()
            out[r["目录ID"]] = {"type": r["默认体验"], "more": [] if more == ALL else more.split("、"), "any": more == ALL, "own": r["配置来源"] == "专项", "focus": r["适配重点"], "compare": r["建议对照方式"]}
        return out
    return cat._cached(cat.folder(root) / "experience.csv", build, {})


_BY_LIB_CACHE: dict[str, tuple[tuple[int, int], dict[str, dict[str, Any]]]] = {}


def by_lib(root: Path) -> dict[str, dict[str, Any]]:
    """每个专业库跟着走的那一种。X03 全是特例，取最常见的看法。"""
    csv_path = cat.folder(root) / "experience.csv"
    if not csv_path.is_file():
        return {}
    st = csv_path.stat()
    stamp = (st.st_mtime_ns, st.st_size)
    cache_key = str(csv_path)
    hit = _BY_LIB_CACHE.get(cache_key)
    if hit and hit[0] == stamp:
        return hit[1]
    rows = table(root)
    out: dict[str, dict[str, Any]] = {}
    for code in dict.fromkeys(i[:3] for i in rows):
        mine = [r for i, r in rows.items() if i.startswith(code)]
        plain = next((r for r in mine if not r["own"]), None)
        out[code] = plain or {**mine[0], "type": Counter(r["type"] for r in mine).most_common(1)[0][0], "more": [], "any": True, "own": False}
    _BY_LIB_CACHE[cache_key] = (stamp, out)
    return out


# ---------------------------------------------------------------- 手上有什么

def able(page: dict[str, Any], sample: dict[str, Any] | None) -> dict[str, bool]:
    """真正能展示和操作的，全部从文件算。"""
    cases, lab, params = page["cases"], page.get("soundLab") or {}, (sample or {}).get("params") or []
    has = lambda *k: any(c["mediaType"] in k for c in cases)  # noqa: E731
    pics = [p["key"] for p in params if p["type"] == "image"]
    cuts = [c["cut"] for c in cases if c.get("cut")]
    has_cut = any(c.get("kind", "single") in ("single", "rhythm") for c in cuts)
    cut_na = any(c.get("kind") == "na" for c in cuts) and not has_cut
    return {"still": has("image"), "pair": has("before_after"), "moving": has("video", "live_video"), "join": has("ab_video"), "film": has("film"),
            "segments": any(c.get("segments") for c in cases), "cut": has_cut, "cutNa": cut_na, "live": bool(params), "swap": {"from", "to"} <= set(pics), "interactive": bool((sample or {}).get("interactive") or page.get("interactive")),
            "layoutCompare": bool(page.get("layoutCompare")), "gradeNotes": bool(page.get("gradeNotes")), "templateMeta": bool(page.get("templateMeta")), "recipeProof": bool(page.get("recipeProof")),
            "audio": bool(lab.get("tracks")), "scene": bool(lab.get("scenes")), "story": bool(page.get("story")), "camera": bool(page.get("camera")), "text": bool(page.get("text"))}


def proof(kind: str, x: dict[str, bool]) -> tuple[str, str]:
    """这种看法的证据够不够：full 够，part 只能看个大概，none 没有。后一项写缺什么。"""
    seen = x["still"] or x["moving"] or x["pair"] or x["join"] or x["film"]
    if kind in ("T01", "T02"):
        return ("full", "") if x["still"] or x["moving"] or x["pair"] else ("none", "还没有画面，先看文字说明")
    if kind == "T03":
        return ("full", "") if x["moving"] else ("part", "只有静止画面，看不出怎么动") if seen else ("none", "还没有动态演示，先看文字说明")
    if kind == "T04":
        return ("full", "") if x["swap"] or x["join"] else ("part", "只有一段录好的演示，不能换前后两段素材") if x["moving"] else ("none", "还没有前后两段的衔接演示")
    if kind == "T05":
        return ("full", "") if x["pair"] else ("part", "没有处理前的原图，只能看结果，不能比前后") if seen else ("none", "还没有处理前后的画面")
    if kind == "T06":
        return ("full", "") if x["moving"] or x["still"] else ("none", "还没有镜头演示，先看文字说明")
    if kind == "T07":
        if x["cut"]:
            return ("full", "")
        if x.get("cutNa"):
            return ("part", "不适用单一前后切点，更适合整段观看")
        return ("part", "还没人标出切在哪一刻，只能整段看") if x["moving"] else ("none", "还没有剪辑演示，先看文字说明")
    if kind == "T08":
        return ("full", "") if x["film"] else ("part", "还没有真实作品，先看库里自己做的画面") if seen else ("none", "还没有完整作品，先看文字说明")
    if kind == "T09":
        return ("full", "") if x["audio"] else ("none", "还没有能听的声音，先看描述和检索词")
    if kind == "T10":
        return ("full", "") if x["story"] else ("part", "还没有同一件事的两种讲法可以比") if x["text"] or seen else ("none", "还没有讲法示例")
    if kind == "T11":
        return ("full", "") if x["interactive"] else ("part", "只有录好的演示，还不能动手试") if seen else ("none", "还没有能操作的演示，先看文字说明")
    return ("full", "") if x["live"] or x["recipeProof"] else ("part", "没有能直接换内容的模板，只能保存创作要求") if seen or x["text"] else ("none", "还没有模板")


# ---------------------------------------------------------------- 选哪一种

_LINKS_BY_ASSET_CACHE: dict[str, tuple[list[dict[str, str]], int, dict[str, list[dict[str, str]]]]] = {}


def _links_by_asset(root: Path) -> dict[str, list[dict[str, str]]]:
    """按资产编号索引 cat.links(root)，将 plan() 查询从线性扫描降至 O(1)。"""
    links = cat.links(root)
    key = str(root)
    hit = _LINKS_BY_ASSET_CACHE.get(key)
    if hit is not None and hit[0] is links and hit[1] == len(links):
        return hit[2]
    idx: dict[str, list[dict[str, str]]] = {}
    for x in links:
        idx.setdefault(x["asset"], []).append(x)
    if len(_LINKS_BY_ASSET_CACHE) >= 8:
        _LINKS_BY_ASSET_CACHE.clear()
    _LINKS_BY_ASSET_CACHE[key] = (links, len(links), idx)
    return idx


def plan(root: Path, a: dict[str, Any], entry: str = "") -> dict[str, Any] | None:
    """按条目或所在库，这一条该先看什么。技术和没归类的没有建议，用普通资料页。"""
    rows, eid = table(root), str(entry or "").split("@")[0]
    asset_links = _links_by_asset(root).get(a["id"], ())
    if eid in rows and any(x["entry"] == eid for x in asset_links):
        return {**rows[eid], "from": "entry", "entry": eid}
    code = tax.place(root, a).get("lib") if a["kind"] != "tech" else ""
    base = by_lib(root).get(code or "")
    if not base:
        return None
    mine = [rows[x["entry"]] for x in asset_links if x["role"] == "demo" and x["entry"].startswith(code)]
    if mine and all(r["own"] for r in mine) and len({r["type"] for r in mine}) == 1:
        return {**mine[0], "from": "special"}
    return {**base, "from": "library"}


def resolve(root: Path, a: dict[str, Any], page: dict[str, Any], sample: dict[str, Any] | None, *, view: str = "", entry: str = "") -> dict[str, Any] | None:
    want, x, own = plan(root, a, entry), able(page, sample), page.get("views") or {}
    if not want and view not in own:
        return None
    base = want["type"] if want else view
    kind, note = base, ""
    if view in TYPES and view != base:
        if view in own or proof(view, x)[0] == "full":
            kind = view
        else:
            note = f"这一条不能{TYPES[view]['name']}：{proof(view, x)[1]}。先给你{TYPES[base]['name']}"
    # 按资产决定的，只放确实有专门证据的，不把每条都配齐一排按钮
    sure = {"T03": x["moving"] and (x["live"] or x["segments"]), "T05": x["pair"], "T06": x["camera"], "T07": x["cut"], "T08": x["film"], "T09": x["audio"], "T10": x["story"], "T11": x["interactive"], "T12": x["live"] or x["recipeProof"]}
    more = [*own, *(want or {}).get("more", []), *([k for k, v in sure.items() if v] if (want or {}).get("any") else [])]
    keep = [k for k in dict.fromkeys([base, *more]) if k == base or k in own or sure.get(k, proof(k, x)[0] == "full")]

    na_note = next((c["cut"]["note"] for c in page["cases"] if (c.get("cut") or {}).get("kind") == "na" and c["cut"].get("note")), "")

    def one(k: str) -> dict[str, Any]:
        state, lack = proof(k, x)
        if k == "T07" and state == "part" and x.get("cutNa") and na_note:
            lack = f"不适用单切点：{na_note}"
        return {"type": k, **TYPES[k], "try": TYPES[k]["try"] if x["live"] else "", "state": state, "lack": lack, "at": own.get(k) or {}}
    return {**one(kind), "base": base, "from": (want or {}).get("from", "page"), "entry": (want or {}).get("entry", ""), "note": note, "able": x, "others": [one(k) for k in keep], "compareHint": (want or {}).get("compare", "")}


def span(text: Any, total: float | None) -> list[float] | None:
    """网址里的 seg=2-5。起点要在终点前面，都不能超出片长；不对就当没写。"""
    m = SEG.fullmatch(str(text or ""))
    if not m:
        return None
    x, y = float(m[1]), float(m[2])
    return [x, y] if x < y and (not total or y <= total + 0.05) else None


# ---------------------------------------------------------------- 对账

def _interactive_kind(page: dict[str, Any] | None) -> str:
    """提取 T11 二级交互类型（未配置返回空串）。"""
    inter = (page or {}).get("interactive")
    if isinstance(inter, dict):
        return str(inter.get("kind") or "drag-snap").strip() or "drag-snap"
    return ""


def ledger(root: Path) -> list[dict[str, Any]]:
    from tools import look_pages as pages, look_slots as slots
    box = slots._all(root)
    every, smp, out = box["every"], box["samples"], []
    for i, a in every.items():
        v = pages.build(root, i, every, with_near=False, box=box)["view"]
        out.append({
            "id": i, "name": a["name"], "lib": tax.place(root, a).get("lib") or "",
            "type": v["type"] if v else "", "state": v["state"] if v else "", "lack": v["lack"] if v else "",
            "others": [x["type"] for x in v["others"][1:]] if v else [], "live": i in smp,
            "layoutCompare": bool(v["able"]["layoutCompare"]) if v else False,
            "gradeNotes": bool(v["able"]["gradeNotes"]) if v else False,
            "camera": bool(v["able"]["camera"]) if v else False,
            "templateMeta": bool(v["able"]["templateMeta"]) if v else False,
            "recipeProof": bool(v["able"]["recipeProof"]) if v else False,
            "interactiveKind": _interactive_kind(box["pages"].get(i)),
        })
    return out


def check(root: Path) -> list[str]:
    rows, every, out = table(root), cat.entries(root), []
    out += [f"{i} 没有配看法" for i in every if i not in rows] + [f"{i} 不在目录里" for i in rows if i not in every]
    for i, r in rows.items():
        if odd := [k for k in [r["type"], *r["more"]] if k not in TYPES]:
            out.append(f"{i} 的看法写错了：{'、'.join(odd)}")
    if len(by_lib(root)) != len(cat.load(root).get("libraries") or []):
        out.append("有专业库没有默认看法")
    return out


def main(argv: list[str] | None = None) -> int:
    do = (argv or sys.argv[1:] or ["check"])[0]
    if do == "check":
        bad = check(ROOT)
        print("\n".join(bad) if bad else f"看法配置正常：{len(table(ROOT))} 个条目，{sum(r['own'] for r in table(ROOT).values())} 个单独定")
        return 1 if bad else 0
    if do != "ledger":
        print(__doc__)
        return 2
    rows = ledger(ROOT)
    if "--json" in (argv or sys.argv):
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return 0
    word = {"full": "够", "part": "不完整", "none": "没有"}
    for k, t in TYPES.items():
        mine = [r for r in rows if r["type"] == k]
        n = Counter(r["state"] for r in mine)
        print(f"{k} {t['name']}：{len(mine)} 条，" + "，".join(f"{word[s]} {n[s]}" for s in word if n[s]))
        if k == "T02":
            lc = sum(1 for r in mine if r.get("layoutCompare"))
            print(f"    其中：结构化版式对照 {lc} 条，普通静态图/演示 {len(mine) - lc} 条")
        elif k == "T05":
            gn = sum(1 for r in mine if r["state"] == "full" and r.get("gradeNotes"))
            missing_ids = [r["id"] for r in mine if r["state"] == "full" and not r.get("gradeNotes")]
            print(f"    其中：含调色观测说明 {gn} 条，缺观测说明 {len(missing_ids)} 条")
            if missing_ids:
                print(f"    缺 gradeNotes ID（{len(missing_ids)} 条）：{'、'.join(missing_ids)}")
            sec_t05 = [r for r in rows if r["type"] != "T05" and "T05" in (r.get("others") or [])]
            if sec_t05:
                sec_gn = sum(1 for r in sec_t05 if r.get("gradeNotes"))
                sec_ids = [r["id"] for r in sec_t05]
                print(f"    次看法 T05：{len(sec_t05)} 条（含观测说明 {sec_gn} 条，缺 {len(sec_t05) - sec_gn} 条）：{'、'.join(sec_ids)}")
        elif k == "T06":
            cam = sum(1 for r in mine if r.get("camera"))
            print(f"    其中：已标机位 {cam} 条，缺机位 {len(mine) - cam} 条")
        elif k == "T11":
            kinds = Counter(r.get("interactiveKind") or "未配置" for r in mine)
            dist = "、".join(f"{name} {cnt}" for name, cnt in kinds.most_common())
            print(f"    其中：二级交互类型分布：{dist}")
            sec_t11 = [r for r in rows if r["type"] != "T11" and "T11" in (r.get("others") or [])]
            if sec_t11:
                skinds = Counter(r.get("interactiveKind") or "未配置" for r in sec_t11)
                sdist = "、".join(f"{name} {cnt}" for name, cnt in skinds.most_common())
                print(f"    次看法 T11：{len(sec_t11)} 条（{sdist}）")
        elif k == "T12":
            tm = sum(1 for r in mine if r.get("templateMeta"))
            rp = sum(1 for r in mine if r.get("recipeProof"))
            print(f"    其中：含模板元数据 {tm} 条，含配方对照证据 {rp} 条")
        for why, c in Counter(r["lack"] for r in mine if r["lack"]).most_common():
            print(f"    {c} 条：{why}")
    print(f"普通资料页：{sum(not r['type'] for r in rows)} 条")
    live_s = [r for r in rows if r["live"] and r["id"].startswith("S")]
    live_s_tm = sum(1 for r in live_s if r.get("templateMeta"))
    print(f"live 风格样片 templateMeta：{live_s_tm} / {len(live_s)} 条")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
