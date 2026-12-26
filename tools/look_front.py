"""专题与研究批次（S34 PRD §4.5，S35 改版）：热度快照、共性判断、专题够不够格。

随库专题放 library/front/，只读，作品只写编号，内容在 library/works/（tools/look_works.py）。
用户自己建的批次放 research/<owner>/front/，不进 git，作品直接写在批次里。
趋势、精选、排名都由这里算，谁也不能直接填：填了也按证据重新判。
"""
from __future__ import annotations

import re
from datetime import date
from pathlib import Path
from typing import Any

from tools import look_library as lib, research as rs

LookError = lib.LookError
FID = re.compile(r"FT-[a-z]{2,20}|FB-\d{8}-\d{2,4}")
METRICS = {"得分": "分", "点赞": "次", "播放": "次", "收藏": "次", "评论": "条", "星标": "个", "转发": "次"}
ACCESS = {"paste": "人工收集", "agent": "AI 查找"}
SEEN = {"page": "看过画面", "text": "只读了作者自述或报道", "": "还没看"}
SCORES = {"clear": "辨识度", "fair": "公平对照", "swap": "换题表现", "worth": "任务价值", "craft": "完成质量"}
ASKS = {"borrow": "哪些地方值得借", "ways": "有哪些作品用了不同方法达到类似效果", "yours": "换成我的题材怎么做", "spread": "哪些现象可能只和传播有关"}
LEVELS = {"trend": "本批观察到的趋势", "single": "单例", "unverified": "待核实"}
MIN_CREATORS, MAX_WORKS, APART = 3, 60, 7
MIN_WORKS = 5  # 专题至少要有几件能看、看过画面、标了片段的作品


def _bad(text: str, details: Any = None) -> LookError:
    return LookError("INVALID_INPUT", text, 400, details)


def _key(text: Any) -> str:
    return re.sub(r"[\W_]+", "", str(text or "").lower())


def _day(text: Any, what: str) -> str:
    """日期允许只写到年或年月；写不出就是未知，不猜。"""
    s = str(text or "").strip()
    if not s or s in ("未知", "不详"):
        return ""
    if not re.fullmatch(r"\d{4}(-\d{2}(-\d{2})?)?", s):
        raise _bad(f"{what}写成 2026-12-25 这样；不知道就留空")
    try:
        date.fromisoformat((s + "-01-01")[:10])
    except ValueError as e:
        raise _bad(f"{what}不是有效日期：{s}") from e
    return s


def _text(raw: Any, limit: int) -> str:
    return str(raw or "").strip()[:limit]


# ---------------------------------------------------------------- 存取

def _mine(root: Path, owner: str) -> Path:
    return rs.home(root, owner) / "front"


def _path(root: Path, fid: str, owner: str) -> Path:
    if not FID.fullmatch(str(fid or "")):
        raise LookError("NOT_FOUND", "没有找到这个专题", 404)
    return (lib.base(root) / "front" if fid.startswith("FT-") else _mine(root, owner)) / f"{fid}.json"


def _filled(root: Path, d: dict[str, Any]) -> dict[str, Any]:
    """专题里的作品只写编号，读的时候把作品记录补进来。"""
    from tools import look_works
    every = look_works.load_all(root) if any(w.get("work") for w in d["works"]) else {}
    rows = []
    for w in d["works"]:
        if "work" in w and w["work"] not in every:
            continue
        full = every.get(w.get("work"), {})
        rows.append({"heat": [], "say": "", "take": "", "limits": "", "block": "", **full, **w, **({"ready": look_works.ready(full), "watch": look_works.watch(full)} if full else {})})
    return {**d, "works": rows}


def shipped(root: Path) -> list[dict[str, Any]]:
    """随库专题的原文，作品只有编号。"""
    return sorted((d for f in (lib.base(root) / "front").glob("FT-*.json") if (d := lib.read_json(f))), key=lambda d: (d.get("order", 99), d["id"]))


def load(root: Path, fid: str, owner: str = rs.OWNER) -> dict[str, Any]:
    d = lib.read_json(_path(root, fid, owner))
    if not d:
        raise LookError("NOT_FOUND", "没有找到这个专题", 404)
    return _filled(root, d)


def _change(root: Path, fid: str, owner: str) -> dict[str, Any]:
    if str(fid).startswith("FT-"):
        raise LookError("READ_ONLY", "随库专题不能直接改。可以新建一个批次，或把其中的作品收进研究室", 403)
    return load(root, fid, owner)


def _save(root: Path, d: dict[str, Any], owner: str) -> None:
    rs.write(_path(root, d["id"], owner), {**d, "updatedAt": rs.stamp()})


# ---------------------------------------------------------------- 收链接与去重

def _platform(url: str) -> str:
    host = re.sub(r"^(www|m)\.", "", rs.plain_url(url).split("/")[2])
    return {"news.ycombinator.com": "Hacker News", "github.com": "GitHub", "youtube.com": "YouTube", "youtu.be": "YouTube", "bilibili.com": "哔哩哔哩", "b23.tv": "哔哩哔哩", "xiaohongshu.com": "小红书", "xhslink.com": "小红书", "douyin.com": "抖音", "v.douyin.com": "抖音", "tiktok.com": "TikTok", "behance.net": "Behance", "channels.weixin.qq.com": "视频号", "vimeo.com": "Vimeo", "x.com": "X", "twitter.com": "X", "tympanus.net": "Codrops", "nofilmschool.com": "No Film School", "editorial.rottentomatoes.com": "烂番茄", "morningbrew.com": "Morning Brew"}.get(host, host)


def parse(text: str) -> tuple[list[dict[str, str]], list[dict[str, str]]]:
    """一行一件：链接 | 标题 | 作者 | 发布日期 | 原作链接，除了链接都可以不写。"""
    good, bad = [], []
    for n, line in enumerate(str(text or "").splitlines(), 1):
        if not line.strip():
            continue
        cells = [c.strip() for c in re.split(r"\s*[|｜\t]\s*", line.strip())]
        try:
            rs.plain_url(cells[0])
            if len(cells) > 4 and cells[4]:
                rs.plain_url(cells[4])
            good.append({"url": cells[0][:2000], "title": _text("".join(cells[1:2]), 200), "author": _text("".join(cells[2:3]), 100), "published": _day("".join(cells[3:4]), "发布日期"), "original": "".join(cells[4:5])[:2000]})
        except LookError as e:
            bad.append({"line": n, "text": line.strip()[:120], "error": e.args[0] if e.args else "这一行读不出来"})
    return good, bad


def _find(works: list[dict[str, Any]], row: dict[str, str]) -> tuple[dict[str, Any] | None, str]:
    """同一件作品：同一个链接、写明了原作链接、标题和作者都一样。只有标题一样不算，留给人判断。"""
    urls = {rs.plain_url(row["url"]): "同一个链接", **({rs.plain_url(row["original"]): "写明了原作链接"} if row.get("original") else {})}
    for w in works:
        for x in w["links"]:
            if why := urls.get(rs.plain_url(x["url"])):
                return w, why
    if row["title"] and row["author"]:
        for w in works:
            if _key(w["title"]) == _key(row["title"]) and _key(w["author"]) == _key(row["author"]):
                return w, "标题和作者都一样"
    return None, ""


def _add(d: dict[str, Any], rows: list[dict[str, str]]) -> dict[str, int]:
    out = {"added": 0, "merged": 0}
    for r in rows:
        w, why = _find(d["works"], r)
        link = {"platform": _platform(r["url"]), "url": r["url"], "why": why}
        if w:
            if all(rs.plain_url(x["url"]) != rs.plain_url(r["url"]) for x in w["links"]):
                w["links"].append(link)
            for k in ("title", "author", "published"):
                w[k] = w[k] or r[k]
            out["merged"] += 1
            continue
        if len(d["works"]) >= MAX_WORKS:
            raise _bad(f"一个批次最多 {MAX_WORKS} 件，请另建一批")
        links = [link, *([{"platform": _platform(r["original"]), "url": r["original"], "why": "写明了原作链接"}] if r.get("original") else [])]
        n = max((int(x["id"][1:]) for x in d["works"]), default=0) + 1
        d["works"].append({"id": f"w{n}", "title": r["title"], "author": r["author"], "published": r["published"], "links": links, "heat": [], "access": "", "block": "", "picked": None, "seen": "", "say": "", "take": "", "limits": ""})
        out["added"] += 1
    return out


def create(root: Path, b: dict[str, Any], owner: str = rs.OWNER, by: str = "user") -> dict[str, Any]:
    title = _text(b.get("title"), 60)
    if not title:
        raise _bad("写一下想研究什么")
    a, z = _day(b.get("from"), "开始日期"), _day(b.get("to"), "结束日期")
    if a and z and a > z:
        raise _bad("开始日期晚于结束日期")
    target = b.get("target") or 10
    if not isinstance(target, int) or not 1 <= target <= MAX_WORKS:
        raise _bad(f"目标数量写 1 到 {MAX_WORKS} 之间的数")
    if b.get("access", "paste") not in ACCESS:
        raise _bad("访问方式不对")
    rows, bad = parse(b.get("text") or "")
    with rs.lock(root, owner):
        home = _mine(root, owner)
        home.mkdir(parents=True, exist_ok=True)
        day = rs.stamp()[:10].replace("-", "")
        n = max((int(f.stem.split("-")[2]) for f in home.glob(f"FB-{day}-*.json")), default=0) + 1
        d = {"v": 1, "id": f"FB-{day}-{n:02}", "title": title, "range": _text(b.get("range"), 200), "from": a, "to": z, "target": target, "access": b.get("access", "paste"), "by": by, "createdAt": rs.stamp(), "asOf": rs.stamp()[:10], "works": [], "claims": [], "answers": {}}
        got = _add(d, rows)
        _save(root, d, owner)
    return {"id": d["id"], **got, "rejected": bad}


def paste(root: Path, fid: str, text: str, owner: str = rs.OWNER) -> dict[str, Any]:
    rows, bad = parse(text)
    if not rows and not bad:
        raise _bad("先粘贴至少一个链接")
    with rs.lock(root, owner):
        d = _change(root, fid, owner)
        got = _add(d, rows)
        d["asOf"] = rs.stamp()[:10]
        _save(root, d, owner)
    return {"id": fid, **got, "rejected": bad}


def _work(d: dict[str, Any], wid: Any) -> dict[str, Any]:
    w = next((w for w in d["works"] if w["id"] == wid), None)
    if not w:
        raise _bad(f"这一批里没有 {wid}")
    return w


def join(root: Path, fid: str, wid: str, into: str, owner: str = rs.OWNER) -> dict[str, Any]:
    """用户认定两条是同一件。各平台的数字分别留着，不相加。"""
    with rs.lock(root, owner):
        d = _change(root, fid, owner)
        a, b = _work(d, wid), _work(d, into)
        if a is b:
            raise _bad("这是同一条")
        b["links"] += [{**x, "why": x["why"] or "你认定是同一件"} for x in a["links"]]
        b["heat"] += a["heat"]
        for k in ("title", "author", "published", "say", "take", "limits", "seen"):
            b[k] = b[k] or a[k]
        d["works"].remove(a)
        for c in d["claims"]:
            c["points"] = {into if k == wid else k: x for k, x in c["points"].items()}
        for rows in d["answers"].values():
            for r in rows:
                r["works"] = list(dict.fromkeys(into if x == wid else x for x in r["works"]))
        _save(root, d, owner)
    return {"id": fid}


# ---------------------------------------------------------------- 写入分析

def _heat(raw: Any, w: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(raw, dict) or raw.get("metric") not in METRICS:
        raise _bad(f"指标只认：{'、'.join(METRICS)}")
    v, url = raw.get("value"), str(raw.get("url") or w["links"][0]["url"])
    if v is not None and (not isinstance(v, int) or isinstance(v, bool) or v < 0):
        raise _bad("数值写页面上看得到的整数；看不到就写 null，不要写 0")
    if all(rs.plain_url(x["url"]) != rs.plain_url(url) for x in w["links"]):
        raise _bad(f"{w['id']} 没有这个链接，先把它加进来")
    basis, at = _text(raw.get("basis"), 200), _day(raw.get("at") or rs.stamp()[:10], "观察日期")
    if not basis:
        raise _bad("写明这个数是在哪里看到的")
    if len(at) != 10 or at > rs.stamp()[:10]:
        raise _bad("观察日期要写到哪一天，不能晚于今天")
    win = _text(raw.get("window") or "累计", 20)
    if not re.fullmatch(r"累计|近 \d{1,3} 天", win):
        raise _bad("统计时间窗写“累计”或“近 7 天”这样")
    return {"platform": _platform(url), "url": url, "metric": raw["metric"], "unit": METRICS[raw["metric"]], "window": win, "value": v, "at": at, "basis": basis}


def fill(root: Path, fid: str, b: dict[str, Any], owner: str = rs.OWNER) -> dict[str, Any]:
    """Agent 写回核对和拆解。等级不收，按证据算；要求写成趋势却不够格的，照实降级并说明差什么。"""
    with rs.lock(root, owner):
        d = _change(root, fid, owner)
        _apply(d, b)
        d["asOf"] = rs.stamp()[:10]
        _save(root, d, owner)
    v = view(root, d)
    return {"id": fid, "steps": v["steps"], "claims": [{k: c[k] for k in ("text", "level", "levelName", "missing")} for c in v["claims"]]}


def _apply(d: dict[str, Any], b: dict[str, Any]) -> None:
    for r in b.get("works") or []:
        w = _work(d, r.get("id"))
        for k, n in (("title", 200), ("author", 100), ("say", 600), ("take", 600), ("limits", 400), ("block", 200), ("like", 12), ("likeSay", 100), ("dateOf", 60)):
            if k in r:
                w[k] = _text(r[k], n)
        if "published" in r:
            w["published"] = _day(r["published"], "发布日期")
        if "seen" in r:
            if r["seen"] not in SEEN:
                raise _bad("seen 写 page（看过画面）、text（只读了文字）或留空")
            w["seen"] = r["seen"]
        if "access" in r:
            if r["access"] not in ("ok", "blocked", "gone"):
                raise _bad("access 写 ok、blocked 或 gone")
            if r["access"] != "ok" and not w.get("block"):
                raise _bad(f"{w['id']} 打不开的原因写进 block")
            w["access"] = r["access"]
            w["checkedAt"] = rs.stamp()[:10]
        if "picked" in r:
            w["picked"] = r["picked"] is True
        for h in r.get("heat") or []:
            row = _heat(h, w)
            if row not in w["heat"]:
                w["heat"].append(row)  # 旧的快照不改不删
        if "review" in r:
            w["review"] = _review(r["review"], w)
    ids = {w["id"] for w in d["works"]}
    if "claims" in b:
        out = []
        for c in b["claims"]:
            pts, no = c.get("points") or {}, c.get("against") or []
            if not _text(c.get("text"), 200) or set(pts) - ids or any(x.get("work") not in ids or not x.get("why") for x in no):
                raise _bad("每条共性要有一句话，points 写每件作品里具体看到什么，against 写反例是哪件、为什么")
            out.append({"text": _text(c["text"], 200), "points": {k: _text(x, 300) for k, x in pts.items()}, "against": [{"work": x["work"], "why": _text(x["why"], 300)} for x in no], "note": _text(c.get("note"), 300)})
        d["claims"] = out
    if "answers" in b:
        for k, rows in b["answers"].items():
            if k not in ASKS or not isinstance(rows, list):
                raise _bad(f"专题只回答这几问：{'、'.join(ASKS)}")
            if any(not _text(r.get("text"), 400) or set(r.get("works") or []) - ids for r in rows):
                raise _bad("每条回答要有一句话，works 只能写这一批里的作品")
            d["answers"][k] = [{"text": _text(r["text"], 400), "works": r.get("works") or [], "refs": r.get("refs") or [], "ask": _text(r.get("ask"), 1200), **({"demo": _text(r["demo"], 40)} if r.get("demo") else {})} for r in rows]


def publish(root: Path, fid: str, ids: dict[str, str], claims: list[dict[str, Any]], answers: dict[str, Any]) -> str:
    """把验收过的研究写进随库专题：作品只加编号，规律和回答接在原来的后面。ids 是片名 → 作品编号。"""
    f = lib.base(root) / "front" / f"{fid}.json"
    with lib.lock(root):
        d = lib.read_json(f)
        if not FID.fullmatch(fid) or not d:
            raise LookError("NOT_FOUND", "没有找到这个专题", 404)
        row = {w["work"]: w["id"] for w in d["works"] if w.get("work")}
        for wid in dict.fromkeys(ids.values()):
            if wid not in row:
                row[wid] = f"w{max((int(w['id'][1:]) for w in d['works']), default=0) + 1}"
                d["works"].append({"id": row[wid], "work": wid, "picked": True})
        at = {name: row[wid] for name, wid in ids.items()}
        new = {"claims": [*d["claims"], *[{**c, "points": {at[k]: v for k, v in c["points"].items()}, "against": [{**x, "work": at[x["work"]]} for x in c["against"]]} for c in claims]],
               "answers": {k: [*d["answers"].get(k, []), *[{**r, "works": [at[w] for w in r["works"]]} for r in rows]] for k, rows in answers.items()}}
        _apply(d, new)
        lib._cache._atomic_write_json(f, {**d, "asOf": rs.stamp()[:10]})
    return fid


def _review(raw: Any, w: dict[str, Any]) -> dict[str, Any]:
    if w["seen"] != "page":
        raise _bad(f"{w['id']} 没看过画面，不能评分")
    s, why = (raw or {}).get("scores") or {}, (raw or {}).get("why") or {}
    if set(s) != set(SCORES) or any(x not in (0, 1, 2) for x in s.values()) or any(not _text(why.get(k), 200) for k in SCORES):
        raise _bad(f"五项各评 0 到 2 分，每项写一句依据：{'、'.join(SCORES.values())}")
    return {"scores": s, "why": {k: _text(why[k], 200) for k in SCORES}, "by": _text(raw.get("by"), 40) or "AI 编辑", "at": rs.stamp()[:10]}


# ---------------------------------------------------------------- 判断

def excellent(w: dict[str, Any]) -> bool:
    s = list((w.get("review") or {}).get("scores", {}).values())
    return bool(s) and sum(s) >= 8 and min(s) > 0


def judge(c: dict[str, Any], works: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """共性够不够叫趋势：至少三位独立创作者，每一件都有作者、发布日期、打得开的来源。"""
    ok, gaps = {}, []
    for i, seen in c["points"].items():
        w = works.get(i)
        if not w:  # 作品撤回以后，引用它的依据不再算数
            gaps.append(f"{i} 已经撤回")
            continue
        lack = [n for n, bad in (("作者", not w["author"]), ("发布日期", not w["published"]), ("能打开的来源", w["access"] != "ok"), ("具体依据", not seen)) if bad]
        if lack:
            gaps.append(f"「{w['title'] or w['id']}」缺{'、'.join(lack)}")
        else:
            ok.setdefault(_key(w["author"]), []).append(i)
    if len(ok) >= MIN_CREATORS:
        level, missing = "trend", gaps
    else:
        level = "single" if len(c["points"]) == 1 else "unverified"
        missing = [*gaps, f"现在能核实的独立创作者有 {len(ok)} 位，至少要 {MIN_CREATORS} 位"]
    return {"level": level, "levelName": LEVELS[level], "creators": len(ok), "missing": missing}


def _group(h: dict[str, Any]) -> str:
    return f"{h['platform']}，{h['metric']}，{h['window']}"


def growth(w: dict[str, Any]) -> list[dict[str, Any]]:
    """同一个链接、同一口径、至少隔一天的两次观察才算得出变化。"""
    out, seen = [], {}
    for h in sorted((h for h in w["heat"] if h["value"] is not None), key=lambda h: h["at"]):
        seen.setdefault((_group(h), rs.plain_url(h["url"])), []).append(h)
    for (g, _), rows in seen.items():
        if rows[0]["at"] < rows[-1]["at"]:
            out.append({"group": g, "from": rows[0]["at"], "to": rows[-1]["at"], "delta": rows[-1]["value"] - rows[0]["value"], "unit": rows[0]["unit"]})
    return out


def heat(works: list[dict[str, Any]], group: str = "") -> dict[str, Any]:
    """只在同平台、同指标、同统计时间窗里排。观察日相差超过一周的、没有数字的，都放进未核实。"""
    size: dict[str, int] = {}
    for w in works:
        for g in {_group(h) for h in w["heat"] if h["value"] is not None}:
            size[g] = size.get(g, 0) + 1
    groups = sorted(size, key=lambda g: (-size[g], g))
    group = group if group in size else (groups or [""])[0]
    rows, rest = [], []
    for w in works:
        got = sorted((h for h in w["heat"] if _group(h) == group), key=lambda h: (h["at"], h["value"] or 0))
        have = [h for h in got if h["value"] is not None]
        (rows if have else rest).append((w, have[-1] if have else None, "看不到数字" if got else "这个平台上没有找到" if w["heat"] or group else "没有可核实的数字"))
    last = max((h["at"] for _, h, _ in rows), default="")
    late = [(w, h, f"{h['at']} 看的，和最近一次隔得太久") for w, h, _ in rows if (date.fromisoformat(last) - date.fromisoformat(h["at"])).days > APART]
    rows = sorted((r for r in rows if all(r[0] is not x[0] for x in late)), key=lambda r: -r[1]["value"])
    return {"group": group, "groups": [{"name": g, "count": size[g]} for g in groups], "asOf": last,
            "ranked": [{"work": w["id"], "title": w["title"], "author": w["author"], "topic": w.get("topic"), "value": h["value"], "unit": h["unit"], "at": h["at"], "basis": h["basis"], "url": h["url"], "gone": w["access"] == "gone", "growth": next((g for g in growth(w) if g["group"] == group), None)} for w, h, _ in rows],
            "unverified": [{"work": w["id"], "title": w["title"], "author": w["author"], "topic": w.get("topic"), "why": why} for w, _, why in [*late, *rest]]}


def steps(d: dict[str, Any]) -> list[dict[str, Any]]:
    """八步走到哪了，每步受阻在哪。全部从数据里数，不单独存状态。"""
    w = d["works"]
    n, links = len(w), sum(len(x["links"]) for x in w)
    facts = [x for x in w if x["title"] and x["author"] and x["published"]]
    shut = [x for x in w if x["access"] in ("blocked", "gone")]
    tried = [x for x in w if x["access"]]
    picks = [x for x in w if x["picked"]]
    split = [x for x in picks if x["say"] and x["take"]]
    done = [k for k in ASKS if d["answers"].get(k)]
    twins = sum(1 for x in w if x.get("maybe"))
    row = lambda name, a, z, stuck="": {"name": name, "done": a, "total": z, "stuck": stuck}
    return [row("发现候选", links, None, "" if n >= d["target"] else f"目标 {d['target']} 件，还差 {d['target'] - n} 件"),
            row("记录原始来源", len(facts), n, f"{n - len(facts)} 件缺标题、作者或发布日期" if n > len(facts) else ""),
            row("去重", n, None, f"{twins} 件标题一样，等你认定是不是同一件" if twins else ""),
            row("核对访问条件", len(tried), n, "；".join(dict.fromkeys(f"「{x['title'] or x['id']}」{x['block']}" for x in shut))),
            row("选样", len(picks), n),
            row("拆解", len(split), len(picks)),
            row("编辑复核", sum(1 for x in picks if x.get("review")), len(picks), f"{c} 件没看过画面，不评分" if (c := sum(1 for x in picks if x["seen"] != "page")) else ""),
            row("形成专题", len(done), len(ASKS))]


def lack(d: dict[str, Any]) -> list[str]:
    """专题还差什么才算做完。没有达到的如实列出来，页面和派任务都看这里。"""
    ok = [w for w in d["works"] if w.get("ready")]
    people, by = {_key(w["author"]) for w in ok}, {w["id"]: w for w in d["works"]}
    got = [c for c in d["claims"] if judge(c, by)["level"] == "trend"]
    a = d["answers"]
    want = [(len(ok) < MIN_WORKS, f"看过画面、标好片段的作品有 {len(ok)} 件，至少要 {MIN_WORKS} 件"), (len(people) < MIN_CREATORS, f"这些作品的作者有 {len(people)} 位，至少要 {MIN_CREATORS} 位"),
            (not got, "还没有站得住的共同规律"), (not any(c["against"] or c["note"] for c in got), "还没有反例"),
            (not any(r["refs"] for k in ("borrow", "yours") for r in a.get(k, [])), "还没有对应的可用资产"), (not a.get("yours"), "还没写换成自己的题材怎么做")]
    return [text for bad, text in want if bad]


def view(root: Path, d: dict[str, Any]) -> dict[str, Any]:
    works, every, demos = d["works"], lib.load_all(root), {}
    names: dict[str, list[str]] = {}
    for w in works:
        if w["title"]:
            names.setdefault(_key(w["title"]), []).append(w["id"])
    for w in works:
        w["maybe"] = [i for i in names.get(_key(w["title"]), []) if i != w["id"]]
        w["growth"], w["seenName"], w["excellent"] = growth(w), SEEN[w["seen"]], excellent(w)
        if w.get("like") in every:
            demos[w["like"]] = every[w["like"]]["name"]
    by = {w["id"]: w for w in works}
    refs = {r for rows in d["answers"].values() for x in rows for r in x["refs"]}
    return {**d, "accessName": ACCESS[d["access"]], "steps": steps(d), "claims": [{**c, **judge(c, by)} for c in d["claims"]], "asks": ASKS, "scoreNames": SCORES, "heat": heat(works),
            "names": demos | {r: every[r]["name"] for r in refs if r in every}, "mine": d["id"].startswith("FB-"), **({} if d["id"].startswith("FB-") else {"lack": lack(d)})}


def rows(root: Path, owner: str = rs.OWNER) -> list[dict[str, Any]]:
    """随库专题在前，下架的不列；旧网址按编号仍然打得开。"""
    mine = [d for f in sorted(_mine(root, owner).glob("FB-*.json"), reverse=True) if (d := lib.read_json(f))]
    return [_filled(root, d) for d in [*[d for d in shipped(root) if not d.get("retired")], *mine]]


def listing(root: Path, owner: str = rs.OWNER) -> dict[str, Any]:
    out = []
    for d in rows(root, owner):
        v = view(root, d)
        stuck = next((s for s in v["steps"] if s["total"] and s["done"] < s["total"] and s["name"] != "编辑复核"), None)
        out.append({"id": d["id"], "title": d["title"], "lead": d.get("lead") or d["range"], "count": len(d["works"]), "creators": len({_key(w["author"]) for w in d["works"] if w["author"]}), "asOf": d["asOf"], "accessName": v["accessName"], "mine": v["mine"],
                    "trends": sum(c["level"] == "trend" for c in v["claims"]), **{k: d[k] for k in ("gain", "question") if d.get(k)}, **({} if v["mine"] else {"lack": v["lack"], "watch": [{"work": w["work"], "title": w["title"], "url": w["watch"]} for w in d["works"] if w.get("ready")][:4]}), "next": f"{stuck['name']} {stuck['done']}/{stuck['total']}" if stuck else "" if d["works"] else "还没有作品",
                    "likes": [w["like"] for w in d["works"] if w.get("like")][:4]})
    return {"items": out}


def waiting(root: Path, owner: str = rs.OWNER) -> list[dict[str, Any]]:
    """用户自己的批次里还没做完的，和待分析的收录一起交给 Agent。"""
    return [{k: t[k] for k in ("id", "title", "count", "next")} for t in listing(root, owner)["items"] if t["mine"] and t["next"] and t["count"]]


def _all(root: Path, owner: str) -> list[dict[str, Any]]:
    """几个专题合在一起看时，同一件作品只出现一次。"""
    out: list[dict[str, Any]] = []
    for d in rows(root, owner):
        for w in d["works"]:
            w["topic"] = d["id"]
            at = next((x for x in out if {rs.plain_url(y["url"]) for y in x["links"]} & {rs.plain_url(y["url"]) for y in w["links"]}), None)
            if at:
                at["heat"] += [h for h in w["heat"] if h not in at["heat"]]
            else:
                out.append(w)
    return out


def act(root: Path, b: dict[str, Any], owner: str = rs.OWNER, by: str = "user") -> dict[str, Any]:
    do, fid = b.get("do") or "list", str(b.get("id") or "")
    if do == "list":
        return listing(root, owner)
    if do == "get":
        return view(root, load(root, fid, owner))
    if do == "heat":  # 不指定专题就是热门：只看作品库里的三类视频
        from tools import look_works
        return heat(load(root, fid, owner)["works"], str(b.get("group") or "")) if fid else look_works.hot(root, str(b.get("kind") or ""), str(b.get("group") or ""))
    if do == "picks":
        return {"items": [{**{k: w.get(k) for k in ("id", "topic", "title", "author", "links", "like", "say", "take", "review")}, "total": sum(w["review"]["scores"].values())} for w in _all(root, owner) if excellent(w)], "scoreNames": SCORES}
    if do == "create":
        return create(root, b, owner, by)
    if do == "paste":
        return paste(root, fid, str(b.get("text") or ""), owner)
    if do == "fill":
        return fill(root, fid, b, owner)
    if do == "join" and by == "user":
        return join(root, fid, b.get("work"), b.get("into"), owner)
    raise LookError("NOT_FOUND", "没有这个操作", 404)
