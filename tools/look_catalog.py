"""创作灵感目录 2.1（S34）：34 库、393 条目、12 个任务入口，以及条目和现有资产的对应关系。

条目号（V01-01）只表示分类，资产号（S/E/N/T）才是具体内容，两者分开存：
  library/catalog/2.1.json     目录本身，由 scripts/s34_catalog.py 从开发包生成。以后每次更新另存一个版本号
  library/catalog/needs.txt    哪些做法要先备好什么材料
  library/catalog/links.txt    条目 ↔ 资产，每行：条目 资产 demo|near 说明
没有对应资产的条目照实显示“样例待制作”，不拿相近的冒充。
"""
from __future__ import annotations

import re
from collections import Counter
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_taxonomy as tax

ENTRY_RE = re.compile(r"[VMCDAX]\d{2}-\d{2}")
BASELINE = "2.1"
ROLES = {"demo": "直接示范", "near": "相近参考"}
_CACHE: dict[str, tuple[int, Any]] = {}


def folder(root: Path) -> Path:
    return lib.base(root) / "catalog"


def _cached(f: Path, build: Any, empty: Any) -> Any:
    if not f.is_file():
        return empty
    stamp = f.stat().st_mtime_ns
    hit = _CACHE.get(str(f))
    if not hit or hit[0] != stamp:
        hit = _CACHE[str(f)] = (stamp, build(f))
    return hit[1]


def current(root: Path) -> str:
    """正在用的目录版本。发布新版时改开关文件里的 catalog，旧版本文件留着，旧作品照旧读得到。"""
    v = str(_cached(folder(root) / "switch.json", lambda f: lib.read_json(f, {}) or {}, {}).get("catalog") or "")
    return v if re.fullmatch(r"\d+(\.\d+){1,2}", v) and (folder(root) / f"{v}.json").is_file() else BASELINE


def load(root: Path, version: str = "") -> dict[str, Any]:
    if version and not re.fullmatch(r"\d+(\.\d+){1,2}", version):
        raise lib.LookError("INVALID_ID", "目录版本无效")
    return _cached(folder(root) / f"{version or current(root)}.json", lambda f: lib.read_json(f, {}) or {}, {})


def entries(root: Path, version: str = "") -> dict[str, dict[str, Any]]:
    return {e["id"]: e for e in load(root, version).get("entries") or []}


def moved(root: Path, eid: str, version: str = "") -> list[str]:
    """旧条目号在某一版目录里对应谁。合并或拆分写在新目录的 moved 里，没变的就是它自己，找不到返回空。"""
    every, out = entries(root, version), []
    for i in [eid] if eid in every else (load(root, version).get("moved") or {}).get(eid) or []:
        if i in every and i not in out:
            out.append(i)
    return out


def extra(root: Path) -> list[dict[str, Any]]:
    """登记过的别名、变体和组合，搜它们能找到对应条目。由 look_audit.py 写入。"""
    return _cached(folder(root) / "terms.json", lambda f: (lib.read_json(f, {}) or {}).get("items") or [], [])


def _needs(root: Path) -> dict[str, str]:
    return _cached(folder(root) / "needs.txt", lambda f: dict(x.split(None, 1) for x in f.read_text(encoding="utf-8").splitlines() if x.strip() and not x.startswith("#")), {})


def needs(root: Path, eid: str) -> str:
    """用这种做法之前手上要先有什么。空的就是用现有内容就能做。"""
    return _needs(root).get(eid, "")


def _parse_links(f: Path, first: re.Pattern[str] = ENTRY_RE) -> list[dict[str, str]]:
    out = []
    for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        p = line.split(None, 3)
        if len(p) != 4 or not first.fullmatch(p[0]) or not lib.ID_RE.fullmatch(p[1]) or p[2] not in ROLES:
            raise lib.LookError("INVALID_LINK", f"{f.name} 第 {n} 行格式不对")
        out.append({"entry": p[0], "asset": p[1], "role": p[2], "note": p[3], "basis": "ai"})
    return out


def links(root: Path) -> list[dict[str, str]]:
    rows = _cached(folder(root) / "links.txt", _parse_links, [])
    if not load(root).get("moved"):
        return rows
    return [{**x, "entry": (moved(root, x["entry"]) or [x["entry"]])[0]} for x in rows]


def for_asset(root: Path, aid: str) -> list[dict[str, str]]:
    """这条资产示范了哪些条目。先列直接示范，再列相近。"""
    every = entries(root)
    rows = [{"id": x["entry"], "name": every[x["entry"]]["name"], "lib": every[x["entry"]]["lib"], "role": x["role"], "note": x["note"]}
            for x in links(root) if x["asset"] == aid and x["entry"] in every]
    return sorted(rows, key=lambda r: (r["role"] != "demo", r["id"]))


def names_by_asset(root: Path) -> dict[str, list[str]]:
    """资产能被哪些条目名搜到。只认直接示范，相近的不算。"""
    every, out = entries(root), {}
    for x in links(root):
        if x["role"] == "demo" and x["entry"] in every:
            out.setdefault(x["asset"], []).append(every[x["entry"]]["name"])
    return out


def status(rows: list[dict[str, str]]) -> str:
    roles = {r["role"] for r in rows}
    return "demo" if "demo" in roles else "near" if roles else "none"


STATUS = {"demo": "有样例", "near": "只有相近参考", "none": "样例待制作"}


def browse(root: Path) -> dict[str, Any]:
    """目录页一次要用的全部内容。体积小，前端自己筛选，不用每点一下就请求。"""
    d = load(root)
    if not d:
        return {"version": None, "libraries": [], "entries": [], "tasks": []}
    linked: dict[str, list[dict[str, str]]] = {}
    for x in links(root):
        linked.setdefault(x["entry"], []).append({"id": x["asset"], "role": x["role"], "note": x["note"]})
    order = {"demo": 0, "near": 1}
    rows = [{**e, "links": sorted(linked.get(e["id"], []), key=lambda r: order[r["role"]]), "needs": needs(root, e["id"]), "status": status(linked.get(e["id"], []))} for e in d["entries"]]
    return {"version": d["version"], "groups": d["groups"], "libraries": d["libraries"], "entries": rows, "tasks": d["tasks"], "common": d["common"],
            "measured": d["measured"], "illustration": d["illustration"], "missing": d["missing"], "fields": fields(root), "statusNames": STATUS, "roleNames": ROLES}


def entry(root: Path, eid: str, version: str = "") -> dict[str, Any]:
    e = next((entries(root, version)[i] for i in moved(root, eid or "", version)), None)
    if not e:
        raise lib.LookError("ENTRY_NOT_FOUND", f"目录里没有 {eid}", 404)
    L = next(x for x in load(root, version)["libraries"] if x["id"] == e["lib"])
    rows = [{k: x[k] for k in ("asset", "role", "note", "basis")} for x in links(root) if x["entry"] == e["id"]]
    return {**e, "library": {k: L[k] for k in ("id", "name", "intro", "boundary")},
            "fields": [{"name": f["name"], "value": v} for f, v in zip(L["facets"], e["values"])],
            "advanced": L["advanced"], "links": rows, "needs": needs(root, eid), "status": status([{"role": r["role"]} for r in rows])}


def history(root: Path, q: str) -> list[dict[str, Any]]:
    """插画旧名回查。没有对应条目的只告诉用户“旧词还在”，不替她换成别的画法。"""
    from tools import look_recommend as rec
    q = rec.norm(str(q or "").strip())
    every = entries(root)
    return [{"id": x["id"], "name": x["name"], "entry": x["entry"], "entryName": every[x["entry"]]["name"] if x["entry"] else ""}
            for x in load(root).get("illustration") or [] if q and (q == rec.norm(x["name"]) or len(q) > 1 and q in rec.norm(x["name"]))]


def find(root: Path, q: str, limit: int = 12, assets: list[str] | None = None, version: str = "") -> list[dict[str, Any]]:
    """按名称、编号、观察依据和插画旧名找条目，名称命中排最前。

    assets 是同一句话搜到的作品，按相关度排好。整句大白话往往对不上条目的字面，就用最像的几件作品示范了什么做法来补。
    “不要什么”只用来排除，不当成要找的词。
    """
    from tools import look_recommend as rec
    q = str(q or "")
    ban = rec.concepts_in(" ".join(m[0] for m in rec.NEGATION.finditer(q)))
    q = rec.norm(rec.NEGATION.sub(" ", q).strip())
    if not q:
        return []
    near = {a: n for n, a in enumerate((assets or [])[:6])}
    shown: dict[str, int] = {}
    for x in links(root):
        if x["role"] == "demo" and x["asset"] in near:
            shown[x["entry"]] = max(shown.get(x["entry"], 0), 12 - near[x["asset"]])
    terms, old = [t for t in re.split(r"[\s,，、]+", q) if t], {}
    d = load(root, version)
    for x in d.get("illustration") or []:
        if x["entry"]:
            old.setdefault(x["entry"], []).append(rec.norm(x["name"]))
    for x in extra(root):
        for i in x["to"] if x["kind"] in ("alias", "variant", "recipe") else []:
            for to in moved(root, i, version):
                old.setdefault(to, []).append(rec.norm(x["name"]))
    every, pairs = d.get("entries") or [], lambda t: {t[i:i + 2] for i in range(len(t) - 1)}
    common = Counter(b for e in every for b in pairs(rec.norm(e["name"])))
    said = {b for t in terms for b in pairs(t) if 0 < common[b] <= 6}  # “蓝色绘本封面”和“彩铅绘本”只共用“绘本”两个字，也算找到
    out = []
    for e in every:
        name, body = rec.norm(e["name"]), rec.norm(f"{e['rule']} {e['example']} {' '.join(e['values'])}")
        score = sum(100 if t == e["id"].lower() else 40 if t == name else 30 if t in old.get(e["id"], []) else 14 if t in name or len(name) > 1 and name in t else 4 if t in body else 0 for t in terms) + shown.get(e["id"], 0) + 6 * len(said & pairs(name))
        if score and not (ban and ban & rec.concepts_in(rec.NEGATION.sub(" ", f"{name} {body}"))):
            out.append((score, e))
    out.sort(key=lambda r: (-r[0], r[1]["id"]))
    return [{"id": e["id"], "name": e["name"], "lib": e["lib"], "rule": e["rule"], "score": s} for s, e in out[:limit]]


TARGETS = {"general": "通用", "image": "生图", "video": "视频", "code": "网页或代码", "edit": "剪辑或 AE"}
# 每种用途多说的话：只补这个媒介要交代的事，做法本身一个字不改
FOR = {
    "general": ["【交付】先做最能看出这个做法的一段，自己看过再继续；没做到的地方照实说。"],
    "image": ["【交付】只出静态图，不写运镜、转场和声音。放大看一遍细节，再缩到手机大小，仍然认得出这个做法。"],
    "video": ["【先后】先给一眼能看懂的起始画面，再开始动作；动作有起因、有先后，结束后完全停稳，留出看清的时间。", "【交付】先做最能看出这个做法的一段，从头到尾看一遍，再停在关键画面上看；没做到的地方照实说。"],
    "code": ["【触发方式】{触发方式：打开时、点击或滚动，还没定}。如果选滚动，动作跟着滚动进度走，往回滚也能还原。", "【减弱动态】用户开了“减弱动态效果”时，直接显示最后的样子。", "【沿用】现有的字体、颜色、间距和组件，不另起一套。", "【交付】在浏览器里从头操作一遍，再看手机宽度；没做到的地方照实说。"],
    "edit": ["【需要的素材】先列出要用到的原片或图层，以及每段的入点和出点。缺的先说，不要自己编。", "【交付】写清每个切点和关键帧在第几秒，从头到尾看一遍，再逐帧看动作的开始和结束。"],
}


def prompt(root: Path, eid: str, task: str = "", target: str = "general") -> dict[str, str]:
    """通用条目的完整要求。原文是方法，不是测量结果，所以不写任何精确数值。换用途只换媒介相关的几句。"""
    e = entry(root, eid)
    if target not in TARGETS:
        raise lib.LookError("INVALID_INPUT", "没有这种用途")
    if target == "image" and eid[0] == "A":
        raise lib.LookError("NOTHING_FITS", "这是声音的做法，生图用不上。换一种用途", 409)
    still = ["【只画一刻】这个做法靠时间展开，静态图只画最关键的那一刻，不画运动模糊来冒充动作。"] if target == "image" and eid[0] in "MD" else []
    task = str(task or "").strip()[:2000]
    text = "\n".join([
        f"【要做的】{task or '把下面的做法用到我的内容里（内容、时长、画幅按本次任务）'}",
        f"【做法】{e['name']}：{e['rule']}",
        f"【怎么算做到】照这个例子想一遍：{e['example']}",
        "【关键点】" + "；".join(f"{f['name']}：{f['value']}" for f in e["fields"]),
        *([f"【先准备】{e['needs']}。没有就先停下来问我，不要编造，也不要用别的画面冒充。"] if e["needs"] else []),
        *still, "【不要】不要把例子里的主体、文字和颜色一起搬过来；上面没写到的地方按本次内容决定。", *FOR[target]])
    return {"id": eid, "name": e["name"], "target": target, "text": re.sub(r"\n{2,}", "\n", text), "basis": "方法说明，不是从某个作品测出来的"}


# ---------------------------------------------------------------- 通用字段：只认真实标注和实测，没标的就是未知

LICENSED = ("own", "pd")  # 确认能用在作品里的授权；AI 生成的要先核对条款，不算


def _parse_marks(f: Path) -> dict[str, dict[str, list[str]]]:
    out: dict[str, dict[str, list[str]]] = {}
    for line in f.read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            aid, field, values = line.split(None, 2)
            out.setdefault(aid, {})[field] = [v for v in re.split(r"[,，、]", values.strip()) if v]
    return out


def marks(root: Path) -> dict[str, dict[str, Any]]:
    """资产 → 字段 → 值。枚举是取值列表，数值是一个数。实测值直接来自媒体文件，其余来自 marks.txt。"""
    from tools import look_media as media
    out = {i: dict(v) for i, v in _cached(folder(root) / "marks.txt", _parse_marks, {}).items()}
    smp = lib.samples(root)
    for i in lib.all_ids(root):
        files = media.items(root, i)
        first = next((x for x in files if x["type"] != "audio"), files[0] if files else None)
        row = out.setdefault(i, {})
        if i in smp:
            row |= {"m01": smp[i]["duration"], "license": "own"}
        elif first:
            row |= {k: first[f] for k, f in (("m01", "seconds"), ("m03", "width"), ("m04", "height")) if first.get(f)}
            row["license"] = first.get("license") or "unknown"
    return {i: v for i, v in out.items() if v}


def fields(root: Path) -> dict[str, Any]:
    """通用字段各标了多少条。一条都没标的不开放筛选，只列名字。"""
    d, m = load(root), marks(root)
    count: dict[str, dict[str, int]] = {}
    for row in m.values():
        for k, v in row.items():
            for x in v if isinstance(v, list) else ["有数值"] if k[0] == "m" else []:
                count.setdefault(k, {})[x] = count.setdefault(k, {}).get(x, 0) + 1
    known = [*(d.get("common") or []), *(d.get("measured") or [])]
    return {"open": [{**f, "counts": count[f["id"]]} for f in known if f["id"] in count], "waiting": [f["name"] for f in known if f["id"] not in count],
            "advanced": sum(len(x["advanced"]) for x in d.get("libraries") or []), "commercial": sum(r.get("license") in LICENSED for r in m.values())}


def parse_marks(text: str) -> dict[str, Any]:
    """网址里的写法：g51:无人|背影;m01:0-10;license:commercial"""
    out: dict[str, Any] = {}
    for part in filter(None, str(text or "").split(";")):
        k, _, v = part.partition(":")
        if k[:1] == "m" and (r := re.fullmatch(r"(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?", v)):
            out[k] = (float(r[1] or 0), float(r[2]) if r[2] else float("inf"))
        elif re.fullmatch(r"g\d{2}", k) and v:
            out[k] = v.split("|")
        elif k == "license" and v == "commercial":
            out[k] = v
        else:
            raise lib.LookError("INVALID_PARAM", f"看不懂这个条件：{part}")
    return out


def sift(root: Path, ids: list[str], want: dict[str, Any], avoid: dict[str, list[str]] | None = None) -> tuple[set[str], int]:
    """返回（确认符合的, 没有标注所以没列出的条数）。未知既不算符合，也不算不符合。"""
    if not want and not avoid:
        return set(ids), 0
    m, ok, unknown = marks(root), set(), 0
    for i in ids:
        row, state = m.get(i) or {}, True
        for k, v in want.items():
            have = row.get(k)
            if have is None or k == "license" and have in ("unknown", "ai"):
                state = None if state else state
            elif not (have in LICENSED if k == "license" else v[0] <= have <= v[1] if isinstance(v, tuple) else set(v) & set(have)):
                state = False
        for k, v in (avoid or {}).items():
            have = row.get(k)
            if have is None:
                state = None if state else state
            elif set(v) & set(have):
                state = False
        ok |= {i} if state else set()
        unknown += state is None
    return ok, unknown


def coverage(root: Path) -> dict[str, dict[str, int]]:
    """逐库的真实数量：条目数、有直接示范、只有相近、没有样例、归入该库的资产。"""
    linked: dict[str, list[dict[str, str]]] = {}
    for x in links(root):
        linked.setdefault(x["entry"], []).append(x)
    out: dict[str, dict[str, int]] = {x["id"]: {"entries": 0, "demo": 0, "near": 0, "none": 0, "assets": 0} for x in load(root).get("libraries") or []}
    for e in load(root).get("entries") or []:
        out[e["lib"]]["entries"] += 1
        out[e["lib"]][status(linked.get(e["id"], []))] += 1
    for a in lib.load_all(root).values():
        p = tax.place(root, a)
        if p["lib"] in out:
            out[p["lib"]]["assets"] += 1
    return out


def check(root: Path) -> list[str]:
    """目录自身和对应关系的完整性。"""
    d, out = load(root), []
    if not d:
        return ["没有目录文件 library/catalog/2.1.json"]
    libs, every, assets = {x["id"]: x for x in d["libraries"]}, entries(root), set(lib.all_ids(root))
    if len(every) != len(d["entries"]):
        out.append("条目编号有重复")
    for e in d["entries"]:
        if e["lib"] not in libs or not e["id"].startswith(e["lib"] + "-"):
            out.append(f"{e['id']} 的所属库不对")
            continue
        out += [f"{e['id']} 的“{f['name']}”取值不在字典里：{v}" for f, v in zip(libs[e["lib"]]["facets"], e["values"]) if v not in f["values"]]
    for t in d["tasks"]:
        out += [f"任务 {t['id']} 指向不存在的 {i}" for i in t["ids"] if i not in every]
    for x in d["illustration"]:
        if x["entry"] and x["entry"] not in every:
            out.append(f"插画旧名 {x['id']} 指向不存在的 {x['entry']}")
    seen = set()
    for x in links(root):
        if x["entry"] not in every or x["asset"] not in assets:
            out.append(f"对应关系指向不存在的内容：{x['entry']} {x['asset']}")
        if (x["entry"], x["asset"]) in seen:
            out.append(f"对应关系重复：{x['entry']} {x['asset']}")
        seen.add((x["entry"], x["asset"]))
    out += [f"要准备的材料指向不存在的 {i}" for i in _needs(root) if i not in every]
    known = {x["id"]: x.get("values") for x in [*d["common"], *d["measured"]]}
    for i, row in _cached(folder(root) / "marks.txt", _parse_marks, {}).items():
        if i not in assets:
            out.append(f"标注指向不存在的 {i}")
        out += [f"{i} 的标注不在字典里：{k} {v}" for k, vs in row.items() for v in vs if v not in (known.get(k) or [])]
    codes = {x["code"] for x in tax.load(root).get("libs") or []}
    out += [f"分类字典和目录的库不一致：{i}" for i in sorted(set(libs) ^ codes)]
    return out
