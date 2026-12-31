#!/usr/bin/env python3
"""专业词条、特征和组合案例（S36）。先做图片风格一个领域，别的领域照同样的结构加文件。

library/atlas/01.json         领域 01 的大类、小类和词条。编号（W0001）定了不变，归在哪可以改
library/atlas/source-01.csv   文章原词逐个对到哪个词条，一个不少
library/atlas/links.txt       词条 ↔ 作品，写法同 catalog/links.txt
library/atlas/combos.json     组合案例：完整效果由哪几个词条和特征组成
library/atlas/past.json       改过说明的词条的旧版。旧作品按当时那一版

词条的状态只有考据过才会变。没考据的叫 raw，只有名称，不替它编说明。

用法：
    .venv/bin/python tools/look_atlas.py check      # 编号、归类、引用、原词去向、组合能不能一起用
    .venv/bin/python tools/look_atlas.py status     # 考据和补图做到哪了
    .venv/bin/python tools/look_atlas.py review     # 合并、移走、证据不足的清单，给用户确认
"""
from __future__ import annotations

import csv
import json
import math
import re
import sys
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_catalog as cat, look_library as lib, look_taxonomy as tax  # noqa: E402

LookError = lib.LookError
WID = re.compile(r"W\d{4}")
CID = re.compile(r"CB\d{2,3}")
# 九个维度。one：同一处只能有一个；dims：对应作品的哪几个维度，锁定时用
AXES: dict[str, dict[str, Any]] = {
    "school": {"name": "艺术流派", "ask": "遵循什么艺术传统", "one": False, "dims": ["material", "color"]},
    "medium": {"name": "创作媒介", "ask": "用什么材料画或做的", "one": True, "dims": ["material"]},
    "form": {"name": "表现形式", "ask": "以什么形式呈现", "one": False, "dims": ["material"]},
    "shape": {"name": "造型语言", "ask": "物体怎么被塑造", "one": True, "dims": ["material"]},
    "craft": {"name": "绘制技法", "ask": "画面怎么形成", "one": False, "dims": ["material"]},
    "mood": {"name": "视觉美学", "ask": "整体是什么审美", "one": False, "dims": ["material", "color"]},
    "culture": {"name": "文化地域", "ask": "来自什么文化传统", "one": False, "dims": ["material", "color"]},
    "era": {"name": "年代特征", "ask": "像哪个时代", "one": False, "dims": ["material", "color"]},
    "tech": {"name": "技术表现", "ask": "靠什么技术实现", "one": True, "dims": ["material"]},
}
STATES = {"raw": "待考据", "own": "独立", "alias": "别名", "variant": "变体", "moved": "移到别的领域", "doubt": "证据不足", "archive": "已归档"}
LIVE = ("raw", "own", "variant", "doubt")  # 还算在这个领域里的


def folder(root: Path) -> Path:
    return lib.base(root) / "atlas"


def _json(root: Path, name: str) -> dict[str, Any]:
    return cat._cached(folder(root) / name, lambda f: lib.read_json(f, {}) or {}, {})


def fields(root: Path) -> list[dict[str, Any]]:
    return tax.load(root).get("fields") or []


def load(root: Path, field: str = "01") -> dict[str, Any]:
    return _json(root, f"{field}.json")


def axes_of(root: Path, field: str = "01") -> dict[str, dict[str, Any]]:
    """某个领域的维度字典。新领域自带 axes；未单独定义的默认回退图片风格九维度。"""
    d = load(root, field)
    raw = d.get("axes")
    if not isinstance(raw, dict) or not raw:
        return AXES
    f_info = next((f for f in fields(root) if f["id"] == field), None)
    all_libs = tax.libs(root)
    default_dims = list(dict.fromkeys(
        dim for code in (f_info.get("libs") or [] if f_info else [])
        for dim in ((all_libs.get(code) or {}).get("dims") or [])
    ))
    return {
        k: {
            **v,
            "one": bool(v.get("one", False)),
            "dims": list(v["dims"]) if v.get("dims") is not None else list(default_dims),
        }
        for k, v in raw.items()
        if isinstance(v, dict) and v.get("name")
    }


def terms(root: Path) -> dict[str, dict[str, Any]]:
    return {t["id"]: {**t, "field": f["id"]} for f in fields(root) if f.get("atlas") for t in load(root, f["id"]).get("terms") or []}


def _parse_links(f: Path) -> list[dict[str, str]]:
    return [{**x, "term": x.pop("entry")} for x in cat._parse_links(f, WID)]


def links(root: Path) -> list[dict[str, str]]:
    return cat._cached(folder(root) / "links.txt", _parse_links, [])


def linked(root: Path) -> dict[str, list[dict[str, str]]]:
    out: dict[str, list[dict[str, str]]] = {}
    for x in sorted(links(root), key=lambda x: x["role"] != "demo"):
        out.setdefault(x["term"], []).append({"id": x["asset"], "role": x["role"], "note": x["note"]})
    return out


def combos(root: Path) -> list[dict[str, Any]]:
    return _json(root, "combos.json").get("items") or []


def term(root: Path, wid: str) -> dict[str, Any]:
    t = terms(root).get(str(wid or ""))
    if not t:
        raise LookError("TERM_NOT_FOUND", f"没有词条 {str(wid)[:20]}", 404)
    return t


def settle(root: Path, wid: str) -> dict[str, Any]:
    """真正拿来用的那一条：别名换成本名。移走或归档的用不了，照实说。"""
    t = term(root, wid)
    if t["state"] == "alias":
        t = term(root, t["to"])
    if t["state"] == "moved":
        name = next((f["name"] for f in fields(root) if f["id"] == t["dest"]), t["dest"])
        tail = "不是一种画面风格" if t.get("field") == "01" else "不在当前领域"
        raise LookError("TERM_MOVED", f"「{t['name']}」归在「{name}」，{tail}", 409)
    if t["state"] == "archive":
        raise LookError("TERM_ARCHIVED", f"「{t['name']}」已归档，不再作为独立风格使用", 409)
    return t


def rule(root: Path, wid: str, rev: int | None = None) -> dict[str, Any]:
    """一个词条 → 一条可以应用的规则。没考据过的只交代名称，不编特征。"""
    t = settle(root, wid)
    now = t.get("rev", 1)
    if rev and rev != now:
        old = (_json(root, "past.json").get(t["id"]) or {}).get(str(rev))
        if not old:
            raise LookError("TERM_NOT_FOUND", f"「{t['name']}」没有第 {rev} 版", 404)
        t, now = {**t, **old}, rev
    ax_map = axes_of(root, t["field"])
    ax, full = ax_map[t["axis"]], bool(t.get("signs"))
    called = f"「{t['name']}」" + (f"（{t['en']}）" if t.get("en") else "")
    every, near = terms(root), (t.get("near") or [{}])[0]
    near_name = every[near["id"]]["name"] if near.get("id") in every else str(near.get("name") or "")
    return {
        "ref": f"{t['id']}@{now}", "kind": "term", "lib": "", "field": t["field"], "axis": t["axis"],
        "axisMeta": {"name": ax["name"], "one": bool(ax.get("one", False))},
        "name": t["name"], "basis": "考据过的专业词条" if full else "只有名称，还没有考据",
        "items": [{
            "id": "r1", "dimension": "", "dims": list(ax.get("dims") or []),
            "keep": f"{ax['name']}用{called}：{t['say'].rstrip('。')}。看得见的特征：{'；'.join(t['signs'])}。" if full else f"{ax['name']}用{called}。这个词还没有写过说明，动手前先核对它通常长什么样，拿不准就问用户。",
            "failure": f"看起来更像「{near_name}」：{near.get('diff', '')}" if near_name and near.get("diff") else "",
            "replace": [], "check": "",
        }],
        "exclude": [],
    }


# ---------------------------------------------------------------- 找

# 纯通用中文口语停用短语与虚词（不含任何领域名词或题库专词），用于大白话检索去噪
_STOP_PHRASES = (
    "看起来", "看上去", "感觉像", "好像", "那种", "这种", "那样", "这样",
    "怎么", "如何", "什么", "哪些", "为什么", "能不能", "会不会", "可以", "能够",
    "不要", "不是", "没有", "不会", "有点", "比较", "非常", "特别", "像是", "就是",
    "还是", "或者", "以及", "因为", "所以", "而且", "但是", "如果", "时候", "东西",
    "地方", "才能", "让人", "愿意", "往下", "一直", "慢慢", "突然",
    "一些", "一个", "一种", "一条", "一片", "一段", "一起", "一边", "整条", "整段",
    "看见", "看到", "听到", "觉得", "显得", "变得", "用来", "做成", "想找",
)
_STOP_CHARS = set("的得地了着过呢吧啊呀嘛哦嗯么这那哪什谁怎很挺极太较更只就也还又才都把被让给从到向和与或及而并是上一在能会要我你他她它")
_CJK_RE = re.compile(r"[\u4e00-\u9fff]")
_PUNCT_RE = re.compile(r"[\s,，、。；：:！？!?（）()「」『』“”\"'·—…-]+")
# 面向中文创作者口语的通用同义词组（领域无关，仅做低权召回补充）
_SYNONYMS: tuple[tuple[str, ...], ...] = (
    ("q弹", "弹性", "回弹", "挤压拉伸"),
    ("一镜到底", "长镜头", "不切镜"),
    ("手绘", "手画", "逐帧", "线条画"),
    ("留白", "负空间", "空旷"),
    ("撞色", "互补色", "对比色"),
    ("慢动作", "升格", "变速"),
    ("卡点", "踩拍", "节拍", "鼓点"),
    ("抠像", "去背", "抠图", "分层抠"),
    ("渐隐", "叠化", "溶解", "交叉淡"),
    ("颗粒", "噪点", "胶片质感"),
    ("磨砂", "毛玻璃", "背景模糊"),
    ("拉丝", "金属拉丝", "各向异性"),
    ("爆炸图", "零件拆开", "轴向拆解"),
    ("滚动", "下滑", "视差"),
    ("骨架屏", "占位加载", "灰框"),
    ("打字机", "逐字打字", "敲字"),
    ("描边生长", "一笔一划", "线条生长"),
    ("错峰", "一个接一个", "依次进场"),
    ("低饱和", "莫兰迪", "温柔安静"),
    ("无衬线", "黑体", "粗黑"),
    ("衬线", "宋体", "明体"),
    ("花字", "关键词强调", "情绪字"),
    ("音效", "声效", "拟音"),
    ("铺底", "垫音", "氛围长音"),
    ("钩子", "前三秒", "开场抓人"),
    ("倒叙", "结果先抛", "结论先行"),
    ("层级", "层次", "主次"),
    ("折纸", "纸艺", "立体书"),
    ("水墨", "墨韵", "宣纸"),
    ("拼贴", "剪报", "剪贴"),
    ("定格", "抽格", "逐格"),
)
_NEG_CLAUSE_RE = re.compile(r"(?:不要|别用|不想用|不用|避免|去掉|排除|别像|别做成|不是|别搞|别弄|别放)([^\s,，。；;！!？?]+)")


def _strip_stop(s: str) -> str:
    """去掉通用口语功能短语、标点与语法虚词，保留连续实义字。"""
    t = s
    for ph in _STOP_PHRASES:
        t = t.replace(ph, " ")
    return "".join(ch for ch in _PUNCT_RE.sub("", t) if ch not in _STOP_CHARS)


def _neg_terms(raw_q: str) -> set[str]:
    """提取否定表达后的实义词/双字，用于排序惩罚而非误删。"""
    out: set[str] = set()
    for m in _NEG_CLAUSE_RE.finditer(str(raw_q or "")):
        seg = _strip_stop(m.group(1).lower())
        if len(seg) >= 2:
            out.add(seg[:6])
            for i in range(len(seg) - 1):
                out.add(seg[i:i + 2])
    return out


def _syn_expand(q_low: str) -> set[str]:
    """命中通用口语同义词组时返回扩展双字集合，作低权辅助召回。"""
    extra: set[str] = set()
    for grp in _SYNONYMS:
        if any(g in q_low for g in grp):
            for term_g in grp:
                tc = _PUNCT_RE.sub("", term_g)
                for i in range(len(tc) - 1):
                    extra.add(tc[i:i + 2])
    return extra


_FIND_INDEX_CACHE: dict[Any, tuple[dict[str, dict[str, Any]], list[Any], dict[str, float], float]] = {}


def find(root: Path, q: str, limit: int = 12, field: str = "") -> list[dict[str, Any]]:
    """按名称、英文名、别名、大白话说法、说明和特征找。别名指到本名，移走的不列。

    在精确词/别名/大白话匹配基础上，叠加纯通用中文口语停用词清洗、
    去噪后的连续双字（q_core）匹配及基于当前候选词条集动态计算的字符 IDF 加权。
    """
    from tools import look_recommend as rec
    raw_q = str(q or "")
    neg_words = _neg_terms(raw_q)
    q_norm = rec.norm(rec.NEGATION.sub(" ", raw_q).strip())
    if not q_norm:
        return []
    atlas_docs = [(f["id"], load(root, f["id"])) for f in fields(root) if f.get("atlas")]
    cache_key = (str(root), field, tuple((fid, id(doc)) for fid, doc in atlas_docs))
    cached = _FIND_INDEX_CACHE.get(cache_key)
    pairs = lambda s: {s[i:i + 2] for i in range(len(s) - 1)}  # noqa: E731
    if cached is not None:
        every, prepared, idf_map, default_idf = cached
        if not prepared:
            return []
    else:
        every = {t["id"]: {**t, "field": fid} for fid, doc in atlas_docs for t in doc.get("terms") or []}
        pool = [t for t in every.values() if not field or t["field"] == field]
        if not pool:
            return []

        # 预处理候选词条并按当前词条集动态计算字符 DF/IDF（与具体领域无关）
        df: Counter[str] = Counter()
        prepared = []
        for t in pool:
            names = [rec.norm(x) for x in (t["name"], t.get("en") or "", *(t.get("aliases") or [])) if x]
            plains = [rec.norm(x) for x in (t.get("plain") or []) if x]
            raw_body = " ".join([
                t["name"],
                t.get("en") or "",
                *(t.get("aliases") or []),
                t.get("say") or "",
                *(t.get("signs") or []),
                *(t.get("plain") or []),
                t.get("when") or "",
                t.get("from") or "",
                *[
                    str(val)
                    for dv_v in (t.get("dimValues") or {}).values()
                    for val in (dv_v if isinstance(dv_v, list) else ([dv_v] if dv_v else []))
                ],
            ])
            body = rec.norm(raw_body)
            body_clean = _PUNCT_RE.sub("", body)
            body_core = _strip_stop(body)
            cjk_set = set(_CJK_RE.findall(body_clean))
            name_clean = _PUNCT_RE.sub("", " ".join(names))
            name_pairs = pairs(name_clean)
            df.update(cjk_set)
            prepared.append((t, names, plains, body, pairs(body_clean), pairs(body_core), name_pairs, cjk_set))

        n_docs = len(pool)
        idf_map = {c: math.log((n_docs + 1.0) / (cnt + 1.0)) + 1.0 for c, cnt in df.items()}
        default_idf = math.log(n_docs + 1.0) + 1.0
        if len(_FIND_INDEX_CACHE) >= 32:
            _FIND_INDEX_CACHE.clear()
        _FIND_INDEX_CACHE[cache_key] = (every, prepared, idf_map, default_idf)

    words = [w for w in re.split(r"[\s,，、。；?!？！]+", q_norm) if w]
    idf = lambda c: idf_map.get(c, default_idf)  # noqa: E731

    q_clean = _PUNCT_RE.sub("", q_norm)
    q_core = _strip_stop(q_norm)
    q_pairs = pairs(q_clean)
    q_core_pairs = pairs(q_core)
    q_core_cjk = set(_CJK_RE.findall(q_core))
    syn_pairs = _syn_expand(q_norm) - q_pairs - q_core_pairs
    # 若正查询已显式出现某词，则不对该词施加否定惩罚
    neg_words = {nw for nw in neg_words if nw not in q_clean}

    best: dict[str, tuple[float, dict[str, Any], str]] = {}
    for t, names, plains, body, b_pairs, bc_pairs, n_pairs, cjk_set in prepared:
        score = 0.0
        for w in words:
            score += (
                100 if w == t["id"].lower()
                else 40 if w in names
                else 26 if w in plains
                else 14 if len(w) > 1 and any(w in n for n in (*names, *plains))
                else 12 if any(len(n) > 1 and n in w for n in (*names, *plains))
                else 5 if len(w) > 1 and w in body
                else 0
            )
        if b_pairs:
            hit_bg = q_pairs & b_pairs
            if hit_bg:
                score += 1.5 * len(hit_bg) + 0.8 * sum((idf(bg[0]) + idf(bg[1])) * 0.5 for bg in hit_bg)
            extra_bg = (q_core_pairs & bc_pairs) - hit_bg
            if extra_bg:
                score += 1.0 * sum((idf(bg[0]) + idf(bg[1])) * 0.5 for bg in extra_bg)
            if syn_pairs:
                syn_hit = syn_pairs & (b_pairs | bc_pairs)
                if syn_hit:
                    score += 0.65 * sum((idf(bg[0]) + idf(bg[1])) * 0.5 for bg in syn_hit)
        if n_pairs:
            n_hit = (q_pairs | q_core_pairs) & n_pairs
            if n_hit:
                score += 3.5 * len(n_hit)
            if syn_pairs:
                sn_hit = syn_pairs & n_pairs
                if sn_hit:
                    score += 2.2 * len(sn_hit)
        if q_core_cjk:
            hit_cjk = q_core_cjk & cjk_set
            if hit_cjk:
                score += 0.4 * sum(idf(c) for c in hit_cjk)
        if neg_words:
            if any(nw in n for nw in neg_words for n in names):
                score -= 12.0
            elif any(nw in pl for nw in neg_words for pl in plains):
                score -= 6.0
        if score < 2.5:
            continue
        to = every.get(t.get("to") or "") if t["state"] == "alias" else t
        if to and to["state"] in LIVE and score > best.get(to["id"], (0,))[0]:
            best[to["id"]] = (score, to, t["name"] if to is not t else "")
    rows = sorted(best.values(), key=lambda r: (-r[0], r[1]["id"]))[:limit]
    return [
        {
            "id": t["id"], "field": t["field"], "name": t["name"],
            "axis": axes_of(root, t["field"])[t["axis"]]["name"],
            "say": t.get("say") or "", "state": t["state"],
            **({"via": via} if via else {}),
        }
        for _, t, via in rows
    ]


# ---------------------------------------------------------------- 给页面和 Agent

def _parts(root: Path, c: dict[str, Any]) -> list[dict[str, Any]]:
    from tools import look_traits as traits
    every, out = terms(root), []
    for p in c["parts"]:
        if p in every:
            t = every[every[p]["to"]] if every[p]["state"] == "alias" else every[p]
            ax_map = axes_of(root, t["field"])
            out.append({"ref": f"{t['id']}@{t.get('rev', 1)}", "id": t["id"], "name": t["name"], "axis": t["axis"], "axisName": ax_map[t["axis"]]["name"]})
        else:
            m = traits.REF.fullmatch(p)
            r = traits.rule(root, p)
            out.append({"ref": p, "id": p, "name": r["name"].split("：")[1], "axis": f"see-{m[2]}", "axisName": r["name"].split("：")[0]})
    return out


def _resolve_near(near_list: list[dict[str, Any]], by_name: dict[str, str], every: dict[str, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    out = []
    for n in near_list or []:
        if not isinstance(n, dict):
            continue
        item = dict(n)
        nid = item.get("id")
        if nid and every and nid in every:
            item.setdefault("name", every[nid]["name"])
        elif not nid and item.get("name") in by_name:
            item["id"] = by_name[item["name"]]
        out.append(item)
    return out


def view(root: Path, field: str = "01") -> dict[str, Any]:
    """页面一次取回指定领域的词表与维度，之后在本机筛。"""
    from tools import look_traits as traits
    d, have = load(root, field), linked(root)
    f_meta = next((f for f in fields(root) if f["id"] == field), {})
    if not d:
        return {
            "field": field, "name": f_meta.get("name", ""), "say": f_meta.get("say", ""),
            "terms": [], "combos": [], "groups": [], "subs": [], "axes": {},
            "boundaries": [], "sample": {}, "states": STATES, "status": status(root, field),
            "feel": {"dims": [], "items": {}},
        }
    ax_map = axes_of(root, field)
    # 统计活词条在各个维度上的真实可选值与词条数，供前端零硬编码渲染交叉筛选
    dim_counts: dict[str, Counter[str]] = {k: Counter() for k in ax_map}
    dim_term_counts: Counter[str] = Counter()
    for t in d.get("terms") or []:
        if t.get("state") not in LIVE:
            continue
        dv = t.get("dimValues")
        if not isinstance(dv, dict):
            continue
        for k in ax_map:
            vals = dv.get(k)
            vals_list = vals if isinstance(vals, list) else ([vals] if isinstance(vals, str) and vals.strip() else [])
            if vals_list:
                dim_term_counts[k] += 1
                for val in dict.fromkeys(str(v) for v in vals_list if v):
                    dim_counts[k][val] += 1
    axes_out = {}
    for k, a in ax_map.items():
        declared = list(a.get("values") or [])
        seen_vals = list(dim_counts[k].keys())
        values = [*declared, *[v for v in seen_vals if v not in declared]]
        entry: dict[str, Any] = {
            "name": a["name"],
            "short": a.get("short") or "",
            "ask": a.get("ask", ""),
            "one": bool(a.get("one", False)),
            "counts": {v: int(dim_counts[k].get(v, 0)) for v in values} if dim_counts[k] else {},
            "termCount": int(dim_term_counts.get(k, 0)),
        }
        if values:
            entry["values"] = values
        axes_out[k] = entry
    keep = (
        "id", "name", "en", "sub", "also", "axis", "state", "say", "signs", "near",
        "from", "aliases", "sources", "to", "dest", "why", "rev",
        "dimValues", "plain", "when", "avoid", "params", "prompt",
        "pairs", "displayMode", "mediaNeed", "related", "plainDef",
    )
    by_name = {t["name"]: t["id"] for t in d.get("terms") or [] if t.get("id") and t.get("name")}
    term_rows = []
    for t in d.get("terms") or []:
        row = {k: t[k] for k in keep if k in t}
        if "near" in row:
            row["near"] = _resolve_near(row["near"], by_name)
        row["links"] = have.get(t["id"], [])
        term_rows.append(row)
    if field == "01":
        w = traits.words(root).get("image") or {}
        dims = [*w.get("dims", []), *w.get("extra", [])]
        items = {i: dict(zip([x["id"] for x in w.get("dims", [])], v)) for i, v in (w.get("items") or {}).items()}
        for i, v in traits.feel(root).items():
            items.setdefault(i, {}).update(v)
        feel_out = {"dims": dims, "items": items}
        combos_out = [{**c, "parts": _parts(root, c)} for c in combos(root)]
    else:
        feel_out = {"dims": [], "items": {}}
        combos_out = []
    return {
        "field": d["field"],
        "name": d.get("name") or f_meta.get("name", ""),
        "say": d.get("say") or f_meta.get("say", ""),
        "groups": d["groups"],
        "subs": d["subs"],
        "axes": axes_out,
        "boundaries": d.get("boundaries") or [],
        "sample": d.get("sample") or {},
        "states": STATES,
        "status": status(root, field),
        "terms": term_rows,
        "combos": combos_out,
        "feel": feel_out,
    }


def one(root: Path, wid: str) -> dict[str, Any]:
    """Agent 查一个词条。"""
    t, every = term(root, wid), terms(root)
    to = every.get(t.get("to") or "")
    ax_map = axes_of(root, t["field"])
    by_name = {x["name"]: i for i, x in every.items() if x["field"] == t["field"]}
    return {
        **t,
        "axisName": ax_map[t["axis"]]["name"],
        "stateName": STATES[t["state"]],
        "links": linked(root).get(to["id"] if to and t["state"] == "alias" else t["id"], []),
        **({"toName": to["name"]} if to else {}),
        "near": _resolve_near(t.get("near") or [], by_name, every),
        **({"rule": rule(root, wid)["items"][0]["keep"]} if t["state"] != "moved" else {}),
    }


def status(root: Path, field: str = "") -> dict[str, Any]:
    every_all, have = terms(root), linked(root)
    every = {i: t for i, t in every_all.items() if not field or t["field"] == field}
    n = Counter(t["state"] for t in every.values())
    live = [t for t in every.values() if t["state"] in LIVE]
    pics = Counter("demo" if any(x["role"] == "demo" for x in have.get(t["id"], [])) else "near" if t["id"] in have else "none" for t in live)
    c_list = combos(root) if (not field or field == "01") else []
    return {
        "total": len(every), "live": len(live), "studied": len(every) - n["raw"],
        "states": {k: n[k] for k in STATES},
        "pictures": {k: pics[k] for k in ("demo", "near", "none")},
        "combos": len(c_list), "combosPictured": sum(c.get("role") == "demo" for c in c_list),
    }


# ---------------------------------------------------------------- 写回

def _put(f: Path, text: str) -> None:
    tmp = f.with_name(f".{f.name}.tmp")
    tmp.write_text(text, "utf-8")
    tmp.replace(f)


def _write(root: Path, field: str, d: dict[str, Any]) -> None:
    """一个词条一行，改一个词只动一行。"""
    head = json.dumps({k: v for k, v in d.items() if k != "terms"}, ensure_ascii=False, indent=1)[:-2]
    text = head + ',\n "terms": [\n' + ",\n".join("  " + json.dumps(t, ensure_ascii=False) for t in d["terms"]) + "\n ]\n}\n"
    _put(folder(root) / f"{field}.json", text)


FACTS = ("say", "signs", "near", "from", "aliases", "en", "sources", "to", "dest", "why", "sourceKey", "checked")


def clean(root: Path, wid: str, raw: dict[str, Any]) -> list[str]:
    """一条结论站不站得住。返回要改的地方。"""
    t, every, bad = term(root, wid), terms(root), []
    ax_map = axes_of(root, t["field"])
    state = raw.get("state")
    if state not in STATES or state == "raw":
        return [f"结论只能是：{'、'.join(v for k, v in STATES.items() if k != 'raw')}"]
    if raw.get("axis") not in ax_map:
        bad.append(f"维度只能是：{'、'.join(a['name'] for a in ax_map.values())}")
    if raw.get("sub") not in {s["id"] for s in load(root, t["field"])["subs"]}:
        bad.append("小类不在这个领域里")
    src = raw.get("sources") or []
    if any(not re.fullmatch(r"https?://[^\s<>\"…]+", str(s.get("url") or "")) or len(str(s.get("says") or "")) < 6 for s in src):
        bad.append("每个来源都要有完整链接，并写清它怎么说")
    hosts = {re.sub(r"^www\.", "", s["url"].split("/")[2]) for s in src if str(s.get("url") or "").count("/") >= 2}
    if state in ("own", "variant"):
        if len(hosts) < 2:
            bad.append("至少两个不同网站的来源")
        if len(raw.get("say") or "") < 12:
            bad.append("一句话说明没写或太短")
        if len([x for x in raw.get("signs") or [] if len(x) >= 5]) < 3:
            bad.append("看得见的特征至少 3 条")
        if not raw.get("near"):
            bad.append("没写最容易和谁混")
    elif state in ("alias", "moved", "archive") and not hosts:
        bad.append("至少一个来源")
    allow_named_near = t["field"] != "01"
    for n in raw.get("near") or []:
        nid = n.get("id")
        if nid:
            if nid not in every or nid == wid:
                bad.append(f"容易混的词不在词表里：{str(n.get('name') or nid)[:30]}")
            elif len(n.get("diff") or "") < 6:
                bad.append("和容易混的词差在哪没写清")
        elif allow_named_near and str(n.get("name") or "").strip():
            if len(n.get("diff") or "") < 6:
                bad.append("和容易混的词差在哪没写清")
        else:
            bad.append(f"容易混的词不在词表里：{str(n.get('name') or n.get('id'))[:30]}")
    if state in ("alias", "variant"):
        to = every.get(raw.get("to") or "")
        if not to or to["id"] == wid:
            bad.append("没写是哪个词的" + STATES[state] + "，或者那个词不在词表里")
        elif to["state"] in ("alias", "moved", "archive"):
            bad.append(f"「{to['name']}」自己已经并走、移走或归档，不能再指向它")
    if state != "own" and state != "variant" and any(x.get("to") == wid and x["state"] in ("alias", "variant") for x in every.values()):
        bad.append("别的词正指着它，不能并走、移走或归档")
    if state == "moved" and raw.get("dest") not in {f["id"] for f in fields(root)} - {t["field"]}:
        bad.append("没写移到哪个领域")
    if state in ("alias", "variant", "moved", "doubt", "archive") and len(raw.get("why") or "") < 8:
        bad.append("没写理由")
    return bad


def alike(root: Path, wid: str, raw: dict[str, Any]) -> list[str]:
    """说明写得太像的词。只提醒，是不是同一个由人看。"""
    say = raw.get("say") or ""
    return [t["name"] for i, t in terms(root).items() if i != wid and t.get("say") and SequenceMatcher(None, say, t["say"]).ratio() > 0.7]


def save(root: Path, wid: str, raw: dict[str, Any]) -> dict[str, Any]:
    if bad := clean(root, wid, raw):
        raise LookError("INVALID_FIELD", "；".join(bad))
    with lib.lock(root):
        field = term(root, wid)["field"]
        d = json.loads((folder(root) / f"{field}.json").read_text("utf-8"))
        at = next(n for n, t in enumerate(d["terms"]) if t["id"] == wid)
        old = d["terms"][at]
        new = {k: old[k] for k in ("id", "name", "en", "also") if k in old} | {"sub": raw["sub"], "axis": raw["axis"], "state": raw["state"], "rev": old.get("rev", 1)} | {k: raw[k] for k in FACTS if raw.get(k)}
        told = ("say", "signs", "near", "axis", "en")
        if any(old.get(k) != new.get(k) for k in told):  # 作品会引用的几项变了才算新版
            new["rev"] = old.get("rev", 1) + 1
            past = lib.read_json(folder(root) / "past.json", {}) or {}
            past.setdefault(wid, {})[str(old.get("rev", 1))] = {k: old.get(k) for k in told}
            lib._cache._atomic_write_json(folder(root) / "past.json", past)
        d["terms"][at] = new
        _write(root, field, d)
    return new


def link(root: Path, wid: str, asset: str, role: str, note: str) -> None:
    """作品入库后连到词条。同一对只留一条。"""
    term(root, wid)
    f = folder(root) / "links.txt"
    if role not in cat.ROLES or not note.strip() or any(x["term"] == wid and x["asset"] == asset for x in links(root)):
        return
    with lib.lock(root):
        _put(f, f.read_text("utf-8").rstrip("\n") + f"\n{wid} {asset} {role} {' '.join(note.split())}\n")


def unlink(root: Path, asset: str) -> None:
    """作品撤回后，词条、组合和特征里都不再提它。"""
    from tools import look_traits as traits
    f, d = folder(root) / "links.txt", _json(root, "combos.json")
    with lib.lock(root):
        rows = f.read_text("utf-8").splitlines()
        _put(f, "\n".join(x for x in rows if x.startswith("#") or x.split()[1:2] != [asset]) + "\n")
        if any(c.get("asset") == asset for c in d.get("items") or []):
            show(root, "", asset, drop=True)
    if asset in traits.feel(root):
        traits.mark(root, asset, dict.fromkeys(traits.feel(root)[asset], ""))


def show(root: Path, cid: str, asset: str, drop: bool = False) -> None:
    """给组合案例配上专门画的图；drop 去掉。原来那张相近的参考留在 was，撤回时放回去。"""
    d = json.loads((folder(root) / "combos.json").read_text("utf-8"))
    for c in d["items"]:
        if drop and c.get("asset") == asset:
            old = c.pop("was", None) or {"asset": "", "role": ""}
            c.pop("note", None)
            c.update(old)
        elif not drop and c["id"] == cid and c.get("asset") != asset:
            c["was"] = {k: c[k] for k in ("asset", "role", "note", "was") if k in c}
            c.pop("note", None)
            c.update(asset=asset, role="demo")
    _put(folder(root) / "combos.json", json.dumps(d, ensure_ascii=False, indent=1) + "\n")


def restore(root: Path, wid: str, old: dict[str, Any], new: dict[str, Any]) -> str:
    """撤回一次考据。返回空表示撤了；否则是撤不了的原因。"""
    with lib.lock(root):
        field = term(root, wid)["field"]
        d = json.loads((folder(root) / f"{field}.json").read_text("utf-8"))
        at = next(n for n, t in enumerate(d["terms"]) if t["id"] == wid)
        if d["terms"][at] != new:
            return "入库以后又被改过，先处理后来的改动"
        if old["state"] == "raw" and any(t.get("to") == wid for t in d["terms"]) and new["state"] in ("own", "variant"):
            return "别的词并到了它这里，先撤那几个"
        d["terms"][at] = old
        _write(root, field, d)
        f = folder(root) / "past.json"
        past = lib.read_json(f, {}) or {}
        (past.get(wid) or {}).pop(str(old.get("rev", 1)), None)
        past = {k: v for k, v in past.items() if v}
        if past:
            lib._cache._atomic_write_json(f, past)
        else:
            f.unlink(missing_ok=True)
    return ""


# ---------------------------------------------------------------- 检查

def check(root: Path) -> list[str]:
    out, codes = [], [c for f in fields(root) for c in f["libs"]]
    out += [f"库 {c} 归在两个领域" for c, n in Counter(codes).items() if n > 1] + [f"领域里有不存在的库 {c}" for c in codes if c not in tax.libs(root)]
    out += [f"库 {c} 没有领域" for c in tax.libs(root) if fields(root) and c not in codes and c not in tax.load(root).get("aside", [])]
    every, assets = terms(root), set(lib.all_ids(root))
    for f in [f for f in fields(root) if f.get("atlas")]:
        d = load(root, f["id"])
        if not d:
            out.append(f"领域 {f['id']} 没有词条文件")
            continue
        ax_map = axes_of(root, f["id"])
        ids, subs = [t["id"] for t in d["terms"]], {s["id"] for s in d["subs"]}
        out += [f"词条编号重复或不对：{i}" for i, n in Counter(ids).items() if n > 1 or not WID.fullmatch(i)]
        out += [f"词条重名：{n}" for n, k in Counter(t["name"] for t in d["terms"]).items() if k > 1]
        out += [f"小类 {s['id']} 没有大类" for s in d["subs"] if s["id"][0] not in {g["id"] for g in d["groups"]}]
        for t in d["terms"]:
            if t["sub"] not in subs or not set(t.get("also") or []) <= subs or t["axis"] not in ax_map or t["state"] not in STATES:
                out.append(f"{t['id']} {t['name']} 的归类不在字典里")
            elif t["state"] != "raw":
                out += [f"{t['id']} {t['name']}：{x}" for x in clean(root, t["id"], t)]
        src_csv = folder(root) / f"source-{f['id']}.csv"
        if src_csv.is_file():
            with open(src_csv, encoding="utf-8", newline="") as fh:
                rows = list(csv.DictReader(fh))
            out += [f"原词「{r['原词']}」没有去向" for r in rows if r["词条"] not in every]
            out += [f"{i} 不在原词表里，要写明从哪来" for i in ids if i not in {r["词条"] for r in rows} and not every[i].get("sourceKey")]
        else:
            out += [f"{i} 缺少来源 sourceKey" for i in ids if not every[i].get("sourceKey")]
    seen = set()
    for x in links(root):
        if x["term"] not in every or x["asset"] not in assets:
            out.append(f"对应关系指向不存在的内容：{x['term']} {x['asset']}")
        elif every[x["term"]]["state"] in ("alias", "moved", "archive"):
            out.append(f"{x['term']} 已经并走、移走或归档，对应的作品要改挂")
        if (x["term"], x["asset"]) in seen:
            out.append(f"对应关系重复：{x['term']} {x['asset']}")
        seen.add((x["term"], x["asset"]))
    for c in combos(root):
        try:
            parts = _parts(root, c)
            taken = Counter((every[p["id"]]["field"] if p["id"] in every else "01", p["axis"]) for p in parts)
            [settle(root, p) for p in c["parts"] if WID.fullmatch(p)]
        except (LookError, KeyError) as e:
            out.append(f"组合 {c['id']} 用不了：{getattr(e, 'message', e)}")
            continue
        for (fid, a), n in taken.items():
            if n <= 1:
                continue
            ax_map = axes_of(root, fid)
            if a in ax_map and ax_map[a].get("one"):
                out.append(f"组合 {c['id']} 里有两个{ax_map[a]['name']}")
            elif a not in ax_map and (a not in AXES or AXES[a]["one"]):
                out.append(f"组合 {c['id']} 里有两个{AXES[a]['name'] if a in AXES else a}")
        if c.get("asset") and (c["asset"] not in assets or c.get("role") not in cat.ROLES):
            out.append(f"组合 {c['id']} 的作品不对")
    return out


def review(root: Path) -> str:
    every, L = terms(root), ["# 词表要你确认的地方\n"]
    names = {f["id"]: f["name"] for f in fields(root)}
    for k, title in (("alias", "并进别的词"), ("variant", "算作某个词的变体"), ("moved", "移到别的领域"), ("doubt", "证据不足，先留着"), ("archive", "已归档")):
        rows = [t for t in every.values() if t["state"] == k]
        L += [f"## {title}（{len(rows)}）\n", *[f"- {t['name']}" + (f" → {every[t['to']]['name']}" if t.get("to") else f" → {names[t['dest']]}" if t.get("dest") else "") + f"。{t['why']}" for t in rows], ""]
    s = status(root)
    return "\n".join(L + [f"还没考据：{s['states']['raw']} 个；独立：{s['states']['own']} 个。"])


def main(argv: list[str] | None = None) -> int:
    cmd = (argv if argv is not None else sys.argv[1:])[:1]
    if cmd == ["check"]:
        bad = check(ROOT)
        print("\n".join(bad) or f"{len(terms(ROOT))} 个词条、{len(links(ROOT))} 条对应、{len(combos(ROOT))} 个组合都对得上")
        return 1 if bad else 0
    if cmd == ["review"]:
        print(review(ROOT))
        return 0
    if cmd == ["status"]:
        s = status(ROOT)
        print(f"共 {s['total']} 个词，已考据 {s['studied']}；" + "、".join(f"{STATES[k]} {v}" for k, v in s["states"].items()))
        print(f"还在本领域的 {s['live']} 个里：有示范图 {s['pictures']['demo']}，只有相近参考 {s['pictures']['near']}，没有图 {s['pictures']['none']}")
        print(f"组合案例 {s['combos']} 个，有示范图 {s['combosPictured']} 个")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
