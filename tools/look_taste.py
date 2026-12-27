"""我的审美（S34 W09，PRD §7.3）：用户亲口说过的喜好，只用来排先后，不替用户做决定。

- 只记明确说过的“喜欢”和“不要”。收藏、看过、复制、用过都不算喜好；用得多了只问一句要不要记下来
- 范围三档：这部作品 > 这类内容 > 所有作品。同一处说法不同，听范围小的，并写明为什么
- 只排先后，不藏东西，也不盖过这次说的要求和作品里的硬要求
- 看片时记下的偏好在 tools/taste.py，讲的是成片里的具体一刻；这里讲的是选风格时的整体口味
"""
from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Any

from tools import look_catalog as cat, look_library as lib, look_recommend as rec, look_traits as traits, project_meta, research as rs

SCOPES = {"project": "这部作品", "scene": "这类内容", "global": "所有作品"}
MANY = ("mood",)  # 一件作品可以同时有几种气质，不同的气质不互相顶替
MAX = 200
OFTEN = 3  # 用过的里面至少几件都这样，才问要不要记
LEVEL = {"density": ("low", "mid", "high"), "energy": ("low", "mid", "high"), "formality": ("low", "mid", "high")}


def _bad(msg: str) -> lib.LookError:
    return lib.LookError("INVALID_INPUT", msg)


def _path(root: Path, owner: str) -> Path:
    return rs.home(root, owner) / "taste.json"


def load(root: Path, owner: str = rs.OWNER) -> dict[str, Any]:
    d = lib.read_json(_path(root, owner), {}) or {}
    return {"v": 1, "on": d.get("on", True) is True, "items": d.get("items") or [], "asked": d.get("asked") or []}


def dims(root: Path) -> list[dict[str, Any]]:
    """能说喜好的地方。取值和看图选择、筛选用的是同一套。"""
    w, out = traits.words(root), []
    for medium, tail in (("image", ""), ("motion", "（动态）")):
        out += [{"key": f"{medium}-{d['id']}", "name": d["name"] + tail, "values": [{"id": v["id"], "name": v["name"]} for v in d["values"]]} for d in (w.get(medium) or {}).get("dims") or []]
    out += [{"key": k, "name": traits.LEVELS[k][0], "values": [{"id": i, "name": n} for i, n in zip(ids, traits.LEVELS[k][1])]} for k, ids in LEVEL.items()]
    return [*out, {"key": "mood", "name": "气质", "values": [{"id": m, "name": m} for m in rec.MOODS]}]


def _tones(root: Path) -> dict[str, tuple[str, str]]:
    return cat._cached(cat.folder(root) / "tones.txt", lambda f: {x[0]: (x[1], x[2]) for line in f.read_text("utf-8").splitlines() if line and line[0] != "#" and len(x := line.split()) >= 3}, {})


def features(root: Path, a: dict[str, Any]) -> dict[str, set[str]]:
    """一件作品有哪些特征。看图标过的优先；风格没标过冷暖明暗的，用封面实测。"""
    out = {k: set(x["value"]) if k == "mood" else {LEVEL[k][x["value"] - 1]} if k in LEVEL else {x["value"]} for k, x in traits.of(root, a).items() if k not in LEVEL or x["value"] in (1, 2, 3)}
    if t := _tones(root).get(a["id"]):
        out.setdefault("image-hue", {t[0]})
        out.setdefault("image-light", {t[1]})
    return out


# ---------------------------------------------------------------- 哪几条现在生效

def _project(root: Path, pid: str) -> dict[str, Any]:
    if not pid:
        return {}
    from tools import workbench_api as api
    api.validate_ident(pid, "projectId")
    p = Path(root) / "projects" / pid
    return project_meta.load_cfg(p) if p.is_dir() else {}


def scenes(root: Path, pid: str = "", contents: list[str] | None = None) -> list[str]:
    """现在做的是哪类内容：这次选的优先，没选就看作品名字里写没写。"""
    got = [c for c in contents or [] if c in rec.CONTENTS]
    return got or [c for c in rec.parse(str(_project(root, pid).get("title") or ""))["contents"] if c in rec.CONTENTS]


def active(root: Path, pid: str = "", contents: list[str] | None = None, owner: str = rs.OWNER) -> dict[str, Any]:
    d = load(root, owner)
    here = {"project": [pid] if pid else [], "scene": scenes(root, pid, contents), "global": [""]}
    rows = [r for r in d["items"] if r["target"] in here[r["scope"]]]
    slot = lambda r: (r["key"], r["value"]) if r["key"] in MANY else r["key"]
    lead: dict[Any, str] = {}
    for s in SCOPES:
        for r in rows:
            if r["scope"] == s:
                lead.setdefault(slot(r), s)
    on, off = [], []
    for r in rows:
        if lead[slot(r)] == r["scope"]:
            on.append(r)
            continue
        by = [x for x in rows if slot(x) == slot(r) and x["scope"] == lead[slot(r)]]
        off.append({**r, "over": f"{SCOPES[by[0]['scope']]}里记的是{'、'.join(say(x) for x in by)}，先按那条"})
    return {"on": d["on"], "items": on, "over": off, "scenes": here["scene"]}


def say(r: dict[str, Any]) -> str:
    return f"{'' if r['sign'] > 0 else '不要'}{r['name']}"


def rank(root: Path, pid: str = "", contents: list[str] | None = None, owner: str = rs.OWNER, every: dict[str, Any] | None = None) -> dict[str, Any]:
    """每件作品合了几条、犯了几条。关掉个性化就一条都不给，页面回到基础排序。"""
    now = active(root, pid, contents, owner)
    out: dict[str, Any] = {"on": now["on"], "scores": {}, "why": {}, "used": [say(r) for r in now["items"]] if now["on"] else [], "over": [f"{say(r)}：{r['over']}" for r in now["over"]]}
    if not now["on"] or not now["items"]:
        return out
    for i, a in (every or lib.load_all(root)).items():
        f = features(root, a)
        hit = [r for r in now["items"] if r["value"] in f.get(r["key"], ())]
        if hit:
            out["scores"][i] = sum(r["sign"] for r in hit)
            out["why"][i] = "、".join(say(r) for r in hit)
    return out


# ---------------------------------------------------------------- 记下、改、清

def _clean(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    d = next((x for x in dims(root) if x["key"] == b.get("key")), None)
    v = next((x for x in d["values"] if x["id"] == b.get("value")), None) if d else None
    if not v:
        raise _bad("没有这种感觉")
    if b.get("sign") not in (1, -1):
        raise _bad("说明是喜欢还是不要")
    return {"key": d["key"], "value": v["id"], "sign": b["sign"], "name": v["name"] if d["key"] == "mood" else f"{d['name']}：{v['name']}", **_scope(root, b)}


def _scope(root: Path, b: dict[str, Any]) -> dict[str, str]:
    s, t = b.get("scope") or "global", str(b.get("target") or "")
    if s not in SCOPES:
        raise _bad("范围写作品、内容或全部")
    if s == "scene" and t not in rec.CONTENTS:
        raise _bad("选一类内容")
    if s == "project" and not _project(root, t):
        raise _bad("没有找到这部作品")
    return {"scope": s, "target": "" if s == "global" else t}


def _same(r: dict[str, Any], x: dict[str, Any]) -> bool:
    return all(r[k] == x[k] for k in ("key", "value", "scope", "target"))


def add(root: Path, rows: list[dict[str, Any]], owner: str = rs.OWNER, by: str = "user") -> None:
    if not rows or not isinstance(rows, list) or len(rows) > 20:
        raise _bad("一次记 1 到 20 条")
    new = [{**_clean(root, b), "why": str(b.get("why") or "").strip()[:200]} for b in rows]
    if by != "user" and any(not r["why"] for r in new):
        raise _bad("写上用户的原话。没有明说的不能记成喜好")
    with rs.lock(root, owner):
        d = load(root, owner)
        for r in new:
            old = next((x for x in d["items"] if _same(x, r)), None)
            row = {"id": old["id"] if old else "TA-" + str(max((int(x["id"][3:]) for x in d["items"]), default=0) + 1), **r, "by": by, "at": old["at"] if old else rs.stamp(), "updatedAt": rs.stamp()}
            d["items"] = [row, *[x for x in d["items"] if x is not old]]
        if len(d["items"]) > MAX:
            raise _bad(f"最多记 {MAX} 条，先去掉几条")
        rs.write(_path(root, owner), d)


def change(root: Path, b: dict[str, Any], owner: str = rs.OWNER) -> None:
    """改范围、去掉一条、清空、开关、不再问。都只动喜好，不碰收藏、研究档案和配方。"""
    do = b["do"]
    with rs.lock(root, owner):
        d = load(root, owner)
        row = next((x for x in d["items"] if x["id"] == b.get("id")), None)
        if do in ("move", "drop") and not row:
            raise _bad("这条已经不在了")
        if do == "move":
            now = {**row, **_scope(root, b), "updatedAt": rs.stamp()}
            d["items"] = [now if x is row else x for x in d["items"] if x is row or not _same(x, now)]
        elif do == "drop":
            d["items"].remove(row)
        elif do == "clear":
            if b.get("confirm") is not True:
                raise _bad("确认后才会清空")
            d["items"], d["asked"] = [], []
        elif do == "switch":
            d["on"] = b.get("on") is True
        elif do == "skip":
            d["asked"] = list(dict.fromkeys([*d["asked"], f"{b.get('key')}:{b.get('value')}"]))[-100:]
        rs.write(_path(root, owner), d)


# ---------------------------------------------------------------- 页面要看的

def often(root: Path, every: dict[str, Any], d: dict[str, Any]) -> list[dict[str, Any]]:
    """用过的作品里反复出现的特征。只问，不自动记。全库本来就常见的不算口味。"""
    used = [every[i] for i in lib.user_state(root)["recent"] if i in every]
    if len(used) < OFTEN:
        return []
    known = {(r["key"], r["value"]) for r in d["items"]} | {tuple(x.split(":", 1)) for x in d["asked"]}
    count = lambda rows: Counter((k, v) for a in rows for k, vs in features(root, a).items() for v in vs)
    mine, names, out = count(used), {(x["key"], v["id"]): f"{x['name']}：{v['name']}" if x["key"] != "mood" else v["name"] for x in dims(root) for v in x["values"]}, []
    kinds = {a["kind"] for a in used}
    pool = [a for a in every.values() if a["kind"] in kinds]
    base = count(pool)
    has = Counter(k for a in pool for k in features(root, a))
    for (k, v), n in mine.most_common():
        if n >= OFTEN and n / len(used) >= 0.5 and (k, v) not in known and (k, v) in names and base[k, v] / max(1, has[k]) < 0.5:
            out.append({"key": k, "value": v, "name": names[k, v], "n": n, "of": len(used)})
    return out[:3]


def explore(root: Path, every: dict[str, Any], d: dict[str, Any], count: int = 6) -> list[dict[str, Any]]:
    """没怎么看过的方向：有画面、没看过没用过，和已有口味不一样。明确说不要的不给。"""
    u, liked, no = lib.user_state(root), {}, [(r["key"], r["value"]) for r in d["items"] if r["sign"] < 0]
    for r in d["items"]:
        if r["sign"] > 0:
            liked.setdefault(r["key"], set()).add(r["value"])
    tried = {*u["recent"], *u["seen"], *u["favorites"]}
    for i in tried:
        if i in every:
            for k, vs in features(root, every[i]).items():
                liked.setdefault(k, set()).update(vs)
    smp, rows = lib.samples(root), []
    for i, a in every.items():
        if a["kind"] != "style" or i in tried or i not in smp:
            continue
        f = features(root, a)
        if any(v in f.get(k, ()) for k, v in no):
            continue
        fresh = [k for k, vs in f.items() if k in liked and not vs & liked[k]] if liked else list(f)
        same_liked = sum(1 for k, vs in f.items() if k in liked and vs & liked[k]) if liked else 0
        rows.append((len(fresh) - same_liked, i, f))
    rows.sort(key=lambda r: (-r[0], r[1]))
    out: list[tuple[int, str, dict[str, set[str]]]] = []
    while rows and len(out) < count:  # 彼此也要不一样
        near = lambda r: max((sum(1 for k, vs in r[2].items() if vs & o[2].get(k, set())) for o in out), default=0)
        best = max(rows, key=lambda r: (r[0] - near(r), r[1]))
        rows.remove(best)
        out.append(best)
    return [{"id": i, "name": every[i]["name"]} for _, i, _ in out]


def page(root: Path, owner: str = rs.OWNER) -> dict[str, Any]:
    from tools import look_trials
    d, every, u = load(root, owner), lib.load_all(root), lib.user_state(root)
    titles = {p.name: str(project_meta.load_cfg(p).get("title") or p.name) for p in sorted((Path(root) / "projects").glob("*")) if (p / "project.json").is_file()}
    items = []
    for r in d["items"]:
        where = "所有作品" if r["scope"] == "global" else r["target"] if r["scope"] == "scene" else titles.get(r["target"], "")
        rival = [x for x in d["items"] if x["key"] == r["key"] and (r["key"] not in MANY or x["value"] == r["value"]) and list(SCOPES).index(x["scope"]) < list(SCOPES).index(r["scope"])]
        items.append({**r, "where": where, "gone": r["scope"] == "project" and not where, "over": [f"{'「' + titles.get(x['target'], '已不在的作品') + '」' if x['scope'] == 'project' else x['target'] + '内容'}里不按这条，那里记的是{say(x)}" for x in rival]})
    done = {r["ref"] for r in look_trials._own(root, owner) if (r.get("review") or {}).get("verdict") == "ok"}
    return {"on": d["on"], "items": items, "dims": dims(root), "scenes": list(rec.CONTENTS), "projects": [{"id": k, "title": t} for k, t in titles.items()], "often": often(root, every, d), "explore": explore(root, every, d),
            "records": {"favorites": len(u["favorites"]), "seen": len(u["seen"]), "copied": len(u["copied"]), "recent": len(u["recent"]), "worked": len(done)}, "basis": "特征由 AI 看图标注；没标过的风格，冷暖和明暗按封面实测"}


def act(root: Path, b: dict[str, Any], *, owner: str = rs.OWNER, by: str = "user") -> Any:
    do = b.get("do") or "page"
    if do == "rank":
        return rank(root, str(b.get("projectId") or ""), b.get("contents") or [], owner)
    if do == "add":
        add(root, b.get("items"), owner, by)
    elif do in ("move", "drop", "clear", "switch", "skip") and by == "user":
        change(root, b, owner)
    elif do != "page":
        raise lib.LookError("FORBIDDEN", "这一步要用户自己来", 403)
    return page(root, owner)
