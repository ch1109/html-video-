#!/usr/bin/env python3
"""真实作品记录（S35）：作者、链接、热度快照、值得看的几秒。

放在 `library/works/WK-0001.json`。只记链接和分析，不下载、不存外站作品的副本。
播放一律用各平台的官方播放器，用户点了才加载。

用法：
    .venv/bin/python tools/look_works.py list
    .venv/bin/python tools/look_works.py check
"""
from __future__ import annotations

import argparse
import re
import sys
import urllib.parse
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib, research as rs  # noqa: E402

LookError = lib.LookError
WID = re.compile(r"WK-\d{4}")
CLIP = re.compile(r"(WK-\d{4})#(c\d{1,2})")
KINDS = {"ai": "AI 视频", "faceless": "无真人出镜", "edit": "优秀剪辑"}
# 只有这些平台上的数字才算热度；代码站和新闻站的分数不算
VIDEO = ("哔哩哔哩", "抖音", "小红书", "YouTube", "TikTok", "Vimeo", "Behance", "视频号", "X")
SEEN = {"page": "看过画面", "text": "只读了文字", "": "还没看"}
MAX_CLIPS, MAX_SECONDS = 12, 6 * 3600
TEXTS = {"title": 200, "author": 100, "dateOf": 60, "say": 600, "take": 600, "limits": 400, "block": 200, "tools": 300}
CLIP_TEXTS = {"title": 40, "see": 300, "why": 300, "how": 400}
FIELDS = {"v", "id", "kinds", "published", "links", "seconds", "heat", "access", "seen", "checkedAt", "clips", "review", "checked", "sourceKey", "by", "at", *TEXTS}


def _bad(text: str) -> LookError:
    return LookError("INVALID_INPUT", text, 400)


def folder(root: Path) -> Path:
    return lib.base(root) / "works"


# ---------------------------------------------------------------- 官方播放器

def _id(url: str) -> tuple[str, str]:
    """链接 → （平台, 作品号）。认不出或暂不提供站内嵌入播放器（如 X）的返回空，由前端降级为外链打开。"""
    u = urllib.parse.urlsplit(str(url or ""))
    host, path, q = re.sub(r"^(www|m)\.", "", (u.hostname or "").lower()), u.path, urllib.parse.parse_qs(u.query)
    if host == "bilibili.com" and (m := re.match(r"/video/(BV[0-9A-Za-z]{10})", path)):
        return "bilibili", m[1]
    if host == "youtu.be" and (m := re.fullmatch(r"/([\w-]{11})", path)):
        return "youtube", m[1]
    if host == "youtube.com" and (v := (q.get("v") or [""])[0] if path == "/watch" else (re.match(r"/(?:shorts|embed)/([\w-]{11})", path) or ["", ""])[1]) and re.fullmatch(r"[\w-]{11}", v):
        return "youtube", v
    if host == "vimeo.com" and (m := re.match(r"/(?:channels/[\w-]+/)?(\d+)(?:/([0-9a-f]{8,12}))?/?$", path)):
        return "vimeo", m[1] + (f"/{m[2]}" if m[2] else "")
    if host == "tiktok.com" and (m := re.match(r"/@[\w.-]+/video/(\d+)", path)):
        return "tiktok", m[1]
    if host == "douyin.com" and (m := re.match(r"/video/(\d+)", path)):
        return "douyin", m[1]
    return "", ""


PLAYERS = {"bilibili": "哔哩哔哩", "youtube": "YouTube", "vimeo": "Vimeo", "tiktok": "TikTok", "douyin": "抖音"}


def player(url: str, start: float = 0, end: float | None = None) -> dict[str, Any] | None:
    """官方播放器的地址。

    - seek=False 的平台（如 TikTok / 抖音）不支持直接跳到指定秒，前端须显式提示手动拖到对应时间；
    - X 等平台暂未提供可跳秒的官方站内嵌入播放器，返回 None，由前端走外链新窗口打开。
    """
    site, vid = _id(url)
    s = max(0, int(start or 0))
    if site == "bilibili":
        page = (urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).get("p") or ["1"])[0]
        return {"site": site, "seek": True, "src": f"https://player.bilibili.com/player.html?bvid={vid}&p={page if page.isdigit() else 1}&t={s}&autoplay=1&danmaku=0&high_quality=1"}
    if site == "youtube":
        return {"site": site, "seek": True, "src": f"https://www.youtube-nocookie.com/embed/{vid}?autoplay=1&rel=0&start={s}" + (f"&end={int(-(-end // 1))}" if end else "")}
    if site == "vimeo":
        n, _, h = vid.partition("/")
        return {"site": site, "seek": True, "src": f"https://player.vimeo.com/video/{n}?autoplay=1&dnt=1{f'&h={h}' if h else ''}#t={s}s"}
    if site == "tiktok":
        return {"site": site, "seek": False, "src": f"https://www.tiktok.com/player/v1/{vid}?autoplay=1"}
    if site == "douyin":
        return {"site": site, "seek": False, "src": f"https://open.douyin.com/player/video?vid={vid}&autoplay=1"}
    return None


def watch(w: dict[str, Any]) -> str:
    """能看到成片的那个链接。只有报道、没有片源的，返回空。"""
    from tools import look_front as fr
    return next((x["url"] for x in w["links"] if player(x["url"])), next((x["url"] for x in w["links"] if fr._platform(x["url"]) in VIDEO), ""))


# ---------------------------------------------------------------- 存取

_CACHE: dict[str, tuple[Any, dict[str, dict[str, Any]]]] = {}


def load_all(root: Path) -> dict[str, dict[str, Any]]:
    d = folder(root)
    files = sorted(d.glob("WK-*.json")) if d.is_dir() else []
    stamp = tuple((f.name, f.stat().st_mtime_ns) for f in files)
    if _CACHE.get(str(d), (None,))[0] != stamp:
        _CACHE[str(d)] = (stamp, {r["id"]: r for f in files if (r := lib.read_json(f))})
    return {k: {**v} for k, v in _CACHE[str(d)][1].items()}


def get(root: Path, wid: str) -> dict[str, Any]:
    w = load_all(root).get(str(wid or ""))
    if not w:
        raise LookError("NOT_FOUND", f"没有找到作品 {str(wid)[:20]}", 404)
    return w


def _clips(raw: Any, w: dict[str, Any], known: set[str]) -> list[dict[str, Any]]:
    if not isinstance(raw or [], list) or len(raw or []) > MAX_CLIPS:
        raise _bad(f"值得看的片段最多 {MAX_CLIPS} 段")
    out = []
    for n, c in enumerate(raw or [], 1):
        a, z = c.get("from"), c.get("to")
        if any(isinstance(x, bool) or not isinstance(x, (int, float)) for x in (a, z)) or not 0 <= a < z <= (w.get("seconds") or MAX_SECONDS):
            raise _bad(f"第 {n} 段的起止秒数不对：要写成秒，结束晚于开始，不超过片长")
        if any(not str(c.get(k) or "").strip() for k in ("title", "see", "why")):
            raise _bad(f"第 {n} 段要写清看哪里、看到了什么、为什么好")
        refs, dims = list(dict.fromkeys(c.get("refs") or [])), list(dict.fromkeys(c.get("dims") or []))
        if lost := [x for x in refs if x not in known]:
            raise _bad(f"第 {n} 段对应的编号不存在：{'、'.join(map(str, lost))}")
        if lost := [x for x in dims if x not in lib.DIMS]:
            raise _bad(f"第 {n} 段的维度不认识：{'、'.join(map(str, lost))}")
        out.append({"id": f"c{n}", "from": round(float(a), 2), "to": round(float(z), 2), **{k: str(c[k]).strip()[:m] for k, m in CLIP_TEXTS.items() if c.get(k)}, "refs": refs, "dims": dims})
    return out


def clean(root: Path, raw: dict[str, Any], old: dict[str, Any] | None = None) -> dict[str, Any]:
    """检查一条作品记录。没看过画面的不能写片段，也不能评分。"""
    from tools import look_catalog as cat, look_front as fr
    if odd := set(raw) - FIELDS:
        raise _bad(f"不认识的内容：{'、'.join(sorted(odd))}")
    r = {**(old or {}), **raw}
    w: dict[str, Any] = {"v": 1, "id": r.get("id") or "", **{k: str(r[k]).strip()[:n] for k, n in TEXTS.items() if r.get(k)}}
    links = []
    for x in r.get("links") or []:
        rs.plain_url(x.get("url"))
        links.append({"platform": fr._platform(x["url"]), "url": x["url"][:2000], "why": str(x.get("why") or "")[:100]})
    if not links or not w.get("title"):
        raise _bad("作品要有片名和至少一个链接")
    w |= {"author": w.get("author", ""), "links": links, "published": fr._day(r.get("published"), "发布日期")}
    if lost := [k for k in r.get("kinds") or [] if k not in KINDS]:
        raise _bad(f"类型只认 {'、'.join(KINDS)}：{'、'.join(map(str, lost))}")
    w["kinds"] = list(dict.fromkeys(r.get("kinds") or []))
    sec = r.get("seconds")
    if sec is not None and (isinstance(sec, bool) or not isinstance(sec, (int, float)) or not 0 < sec <= MAX_SECONDS):
        raise _bad("片长写成秒；不知道就留空")
    w["seconds"] = sec
    if r.get("seen", "") not in SEEN or r.get("access", "") not in ("", "ok", "blocked", "gone"):
        raise _bad("seen 写 page、text 或留空；access 写 ok、blocked 或 gone")
    w |= {"seen": r.get("seen", ""), "access": r.get("access", ""), "checkedAt": str(r.get("checkedAt") or "")[:10]}
    if w["access"] in ("blocked", "gone") and not w.get("block"):
        raise _bad("打不开的原因写进 block")
    w["heat"] = [fr._heat(h, w) for h in r.get("heat") or []]
    w["clips"] = _clips(r.get("clips"), w, set(lib.all_ids(root)) | set(cat.entries(root)))
    if w["clips"] and w["seen"] != "page":
        raise _bad("没看过画面的作品不能写片段")
    if r.get("review"):
        w["review"] = {**fr._review(r["review"], w), "at": r["review"].get("at") or rs.stamp()[:10]}
    if c := r.get("checked"):
        w["checked"] = {k: str(c.get(k) or "")[:200] for k in ("by", "at", "how")}
    return {**w, **{k: r[k] for k in ("sourceKey", "by", "at") if r.get(k)}}


def twin(root: Path, w: dict[str, Any]) -> tuple[dict[str, Any] | None, str]:
    """库里是不是已经有这一件：同一个链接，或标题和作者都一样。"""
    from tools import look_front as fr
    every = list(load_all(root).values())
    for x in w["links"]:
        got, why = fr._find(every, {"url": x["url"], "title": w.get("title") or "", "author": w.get("author") or ""})
        if got:
            return got, why
    return None, ""


def save(root: Path, raw: dict[str, Any], *, by: str = "agent") -> dict[str, Any]:
    """新增或更新。同一件作品自动并到原来那条：链接和热度快照累加，旧数字不改不删。"""
    with lib.lock(root):
        old = load_all(root).get(raw.get("id") or "")
        if raw.get("id") and not old:
            raise LookError("NOT_FOUND", f"没有找到作品 {raw['id']}", 404)
        w = clean(root, raw, old)
        if not old:
            old, _ = twin(root, w)
            if old:
                more = lambda k, key: [*old.get(k, []), *[x for x in w[k] if key(x) not in {key(y) for y in old.get(k, [])}]]  # noqa: E731
                w = clean(root, {**old, **{k: v for k, v in w.items() if v not in ("", None, [])}, "id": old["id"], "links": more("links", lambda x: rs.plain_url(x["url"])), "heat": more("heat", lambda x: (x["url"], x["metric"], x["window"], x["at"]))})
        n = max((int(i[3:]) for i in load_all(root)), default=0) + 1
        w |= {"id": old["id"] if old else f"WK-{n:04}", "by": (old or {}).get("by") or by, "at": lib.now()}
        folder(root).mkdir(parents=True, exist_ok=True)
        lib._cache._atomic_write_json(folder(root) / f"{w['id']}.json", w)
        return w


def remove(root: Path, wid: str) -> None:
    if not WID.fullmatch(str(wid or "")):
        raise _bad("作品编号不对")
    with lib.lock(root):
        (folder(root) / f"{wid}.json").unlink(missing_ok=True)


# ---------------------------------------------------------------- 给页面和接口

def clip(w: dict[str, Any], c: dict[str, Any]) -> dict[str, Any]:
    """一段画面连同它的作品信息和播放地址。"""
    url = watch(w)
    return {**c, "ref": f"{w['id']}#{c['id']}", "work": w["id"], "workTitle": w["title"], "author": w["author"], "url": url, "player": player(url, c["from"], c["to"]) if url else None, "checked": bool(w.get("checked"))}


def by_ref(root: Path) -> dict[str, list[dict[str, Any]]]:
    """资产或做法条目 → 真实作品里用到它的片段。来源没了的不算。"""
    out: dict[str, list[dict[str, Any]]] = {}
    for w in load_all(root).values():
        if w["access"] == "gone":
            continue
        for c in w["clips"]:
            for i in c["refs"]:
                out.setdefault(i, []).append(clip(w, c))
    return out


def view(root: Path, w: dict[str, Any]) -> dict[str, Any]:
    from tools import look_front as fr
    every, url = lib.load_all(root), watch(w)
    names = {i: every[i]["name"] for c in w["clips"] for i in c["refs"] if i in every}
    from tools import look_catalog as cat
    names |= {i: e["name"] for i, e in cat.entries(root).items() if any(i in c["refs"] for c in w["clips"])}
    return {**w, "clips": [clip(w, c) for c in w["clips"]], "watch": url, "player": player(url) if url else None, "names": names, "seenName": SEEN[w["seen"]], "kindNames": [KINDS[k] for k in w["kinds"]],
            "growth": fr.growth(w), "excellent": fr.excellent(w), "ready": ready(w), "topics": topics(root, w["id"])}


def topics(root: Path, wid: str) -> list[dict[str, str]]:
    from tools import look_front as fr
    return [{"id": d["id"], "title": d["title"]} for d in fr.shipped(root) if not d.get("retired") and any(x.get("work") == wid for x in d["works"])]


def ready(w: dict[str, Any]) -> bool:
    """能拿出来给人看：有片源、看过画面、有作者、至少标了一段。"""
    return bool(watch(w) and w["access"] == "ok" and w["seen"] == "page" and w["author"] and w["clips"])


def listing(root: Path, kind: str = "") -> list[dict[str, Any]]:
    """能看的排前面，再按发布时间从近到远。"""
    rows = [w for w in load_all(root).values() if not kind or kind in w["kinds"]]
    rows.sort(key=lambda w: (ready(w), w["published"], w["id"]), reverse=True)
    return [{**{k: w.get(k) for k in ("id", "title", "author", "published", "kinds", "seconds", "say", "take", "seen", "access")}, "ready": ready(w), "platform": next((x["platform"] for x in w["links"] if x["url"] == watch(w)), ""), "clips": len(w["clips"]), "checked": bool(w.get("checked"))} for w in rows]


def hot(root: Path, kind: str = "", group: str = "") -> dict[str, Any]:
    """热门：三类视频作品，只认视频平台上的数字，沿用同平台、同指标、同时间窗才能比的口径。"""
    from tools import look_front as fr
    rows = []
    for w in load_all(root).values():
        if w["kinds"] and (not kind or kind in w["kinds"]) and watch(w):
            rows.append({**w, "heat": [h for h in w["heat"] if h["platform"] in VIDEO]})
    return {**fr.heat(rows, group), "kinds": KINDS, "kind": kind}


def search(root: Path, q: str = "", kind: str = "", ref: str = "") -> list[dict[str, Any]]:
    words = [x for x in re.split(r"[\s,，、]+", str(q or "").lower()) if x]
    if ref:
        return [{k: c[k] for k in ("ref", "workTitle", "author", "from", "to", "title", "see", "why", "url")} for c in by_ref(root).get(ref, [])]
    every = load_all(root)
    text = lambda w: " ".join([w["title"], w["author"], w.get("say", ""), w.get("take", ""), *[f"{c['title']} {c['see']} {c['why']}" for c in w["clips"]]]).lower()  # noqa: E731
    return [r for r in listing(root, kind) if all(x in text(every[r["id"]]) for x in words)]


def check(root: Path) -> list[str]:
    out, seen = [], {}
    for i, w in load_all(root).items():
        try:
            if clean(root, w)["id"] != i or not WID.fullmatch(i) or not (folder(root) / f"{i}.json").is_file():
                out.append(f"{i} 的编号和文件名对不上")
        except LookError as e:
            out.append(f"{i} {e}")
        for x in w["links"]:
            u = rs.plain_url(x["url"])
            if u in seen and seen[u] != i:
                out.append(f"{i} 和 {seen[u]} 是同一个链接")
            seen[u] = i
        if any(h["platform"] not in VIDEO for h in w["heat"]) and w["kinds"]:
            out.append(f"{i} 的热度来自非视频平台，不能算热门")
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("do", choices=("list", "check"))
    x = p.parse_args(argv)
    if x.do == "list":
        for w in listing(ROOT):
            print(w["id"], w["title"], w["author"], w["platform"], f"{w['clips']} 段", "可看" if w["ready"] else "还不能给人看")
        return 0
    bad = check(ROOT)
    print("\n".join(bad) or f"{len(load_all(ROOT))} 件作品，没有问题")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
