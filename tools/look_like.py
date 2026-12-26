"""从喜欢到能用（S35）：按想要的效果找，以及“我喜欢这几秒”之后的事。

库里做得出来的，给出能换成自己内容的样片；做不出来的记成缺口，下一批任务优先补（look_slots.wanted 读这里写的文件）。
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from tools import look_catalog as cat, look_library as lib, look_recommend as rec, look_works as works, research as rs

LookError = lib.LookError
MAX_WANTED = 200


def _bad(text: str) -> LookError:
    return LookError("INVALID_INPUT", text)


def wants(root: Path) -> list[dict[str, Any]]:
    """用户会怎么说这个需求 → 哪些做法、哪些样片。"""
    return _wants(root).get("items") or []


def lead(root: Path) -> list[str]:
    """发现页开场轮流播的几条，都看过画面。"""
    return _wants(root).get("lead") or []


def _wants(root: Path) -> dict[str, Any]:
    return cat._cached(lib.base(root) / "wants.json", lambda f: lib.read_json(f, {}) or {}, {})


def moods(root: Path) -> dict[str, list[str]]:
    """动效的气质。风格的气质在 facets.txt。"""
    def build(f: Path) -> dict[str, list[str]]:
        rows = (x.split(None, 1) for x in f.read_text("utf-8").splitlines() if x.strip() and not x.startswith("#"))
        return {i: v.strip().split(",") for i, v in rows}
    return cat._cached(cat.folder(root) / "moods.txt", build, {})


def check(root: Path) -> list[str]:
    ways, assets, out = cat.entries(root), set(lib.all_ids(root)), []
    for w in wants(root):
        out += [f"需求“{w['say']}”指向不存在的 {i}" for i in w["ways"] if i not in ways] + [f"需求“{w['say']}”指向不存在的 {i}" for i in w["shows"] if i not in assets]
    out += [f"开场用的 {i} 没有样片" for i in lead(root) if i not in lib.samples(root)]
    for i, v in moods(root).items():
        if i not in assets or set(v) - set(rec.MOODS):
            out.append(f"moods.txt 的 {i} 写错了")
    return out


# ---------------------------------------------------------------- 喜欢的这几秒，用什么做

def _source(root: Path, ref: str) -> dict[str, Any]:
    """喜欢的是库里的哪一条，或者哪件真实作品的哪一段。"""
    every = lib.load_all(root)
    if m := works.CLIP.fullmatch(ref):
        w = works.get(root, m[1])
        c = next((c for c in w["clips"] if c["id"] == m[2]), None)
        if not c:
            raise LookError("NOT_FOUND", "这一段已经不在了", 404)
        return {"ref": ref, "name": f"《{w['title']}》{c['title']}", "url": works.watch(w), "ids": [i for i in c["refs"] if i in every], "ways": [i for i in c["refs"] if i not in every], "see": c["see"], "dims": c.get("dims") or []}
    if works.WID.fullmatch(ref):
        w = works.get(root, ref)
        return {"ref": ref, "name": f"《{w['title']}》", "url": works.watch(w), "ids": [], "ways": [], "see": "", "dims": []}
    if ref not in every:
        raise LookError("ASSET_NOT_FOUND", f"没有找到 {ref}", 404)
    return {"ref": ref, "name": every[ref]["name"], "url": "", "ids": [ref], "ways": [x["id"] for x in cat.for_asset(root, ref)], "see": lib.line(every[ref]), "dims": []}


def makers(root: Path, ref: str, dims: list[str] | None = None, note: str = "", limit: int = 6) -> dict[str, Any]:
    """能做出它的样片，最像的在前。每条写明为什么是它；凑不出来就返回空，不拿不相干的顶上。"""
    src, every, samples = _source(root, ref), lib.load_all(root), lib.samples(root)
    out: dict[str, str] = {}

    def add(i: str, why: str) -> None:
        if i in samples and i not in out and samples[i].get("params"):
            out[i] = why
    for i in src["ids"]:
        add(i, "就是你喜欢的这一条" if i == ref else "这一段标注的就是它")
    rows = cat.links(root)
    for role, why in (("demo", "用的是同一种做法"), ("near", "做法相近")):
        for e in src["ways"]:
            for x in rows:
                if x["entry"] == e and x["role"] == role:
                    add(x["asset"], f"{why}：{cat.entries(root)[e]['name']}")
    for i in src["ids"]:
        for e in every[i].get("effects") or []:
            add(e, f"「{every[i]['name']}」里用到的动作")
    for i in src["ids"]:
        for s in rec.similar(root, i, count=30) if every[i]["kind"] in ("style", "effect") else []:
            if s["score"] >= 2.5:
                add(s["id"], f"和它相近：{s['same']}" if s["same"] else "和它相近")
    if note.strip():
        for r in rec.search(root, note)[:20]:
            add(r["id"], "名字或说明里有你写的词")
    said = {d: ((every[src["ids"][0]].get("spec") or {}).get("dims") or {}).get(d, "") for d in dims or []} if src["ids"] else {}
    return {"source": {k: src[k] for k in ("ref", "name", "url", "see")}, "said": {k: v for k, v in said.items() if v},
            "items": [{"id": i, "name": every[i]["name"], "kind": every[i]["kind"], "why": why, "self": i == ref} for i, why in list(out.items())[:limit]]}


# ---------------------------------------------------------------- 做不出来的记下来

def _file(root: Path, owner: str) -> Path:
    return rs.home(root, owner) / "wanted.json"


def want(root: Path, b: dict[str, Any], owner: str = rs.OWNER) -> dict[str, Any]:
    """库里没有能做出来的：记一条，下一批任务先补。同一处只记一条。"""
    src = _source(root, str(b.get("ref") or ""))
    dims = [d for d in b.get("dims") or [] if d in lib.DIMS]
    row = {"ref": (src["ids"] or src["ways"] or [src["ref"]])[0], "from": src["ref"], "name": src["name"], "dims": dims, "note": str(b.get("note") or "").strip()[:400], "at": rs.stamp(), "done": False}
    if (a := b.get("at")) is not None:
        if not isinstance(a, list) or len(a) != 2 or any(isinstance(x, bool) or not isinstance(x, (int, float)) for x in a) or not 0 <= a[0] < a[1]:
            raise _bad("这几秒的起止不对")
        row["seconds"] = [round(float(x), 1) for x in a]
    with rs.lock(root, owner):
        d = lib.read_json(_file(root, owner), {}) or {}
        items = [x for x in d.get("items") or [] if not (x["from"] == row["from"] and not x.get("done"))]
        rs.write(_file(root, owner), {"v": 1, "items": [*items, row][-MAX_WANTED:]})
    return row


def unwant(root: Path, ref: str, owner: str = rs.OWNER) -> dict[str, Any]:
    with rs.lock(root, owner):
        d = lib.read_json(_file(root, owner), {}) or {}
        left = [x for x in d.get("items") or [] if x["from"] != ref or x.get("done")]
        rs.write(_file(root, owner), {"v": 1, "items": left})
    return {"left": len(left)}


def act(root: Path, b: dict[str, Any], owner: str = rs.OWNER) -> Any:
    do, ref = b.get("do") or "makers", str(b.get("ref") or "")
    if do == "makers":
        return makers(root, ref, b.get("dims"), str(b.get("note") or "")[:400])
    if do == "want":
        return want(root, b, owner)
    if do == "unwant":
        return unwant(root, ref, owner)
    raise LookError("NOT_FOUND", "没有这个操作", 404)
