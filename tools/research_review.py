"""用户核对分析结果：逐条采纳、改写、忽略，存成可复用的规则（S34，PRD §7.2）。"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from tools import look_library as lib, look_rules as rules, look_web, research as rs, research_compile as comp, research_schema as schema, research_tasks as rt

LookError = lib.LookError


def candidate(root: Path, sid: str, n: int, owner: str = rs.OWNER) -> dict[str, Any]:
    c = lib.read_json(rs.folder(root, sid, owner) / "candidates" / f"c{int(n):03}.json")
    if not c:
        raise LookError("TASK_NOT_FOUND", "没有找到这份分析", 404)
    return c


def _task(root: Path, tid: str, n: Any, owner: str, states: tuple[str, ...] = ("review",)) -> dict[str, Any]:
    t = rt._load(root, tid, owner)
    if t["status"] not in states or t["candidate"] != n:
        raise LookError("STALE_REVISION", "这份分析刚有变化，请刷新后再看", 409)
    if rs.source(root, t["sourceId"], owner)["revision"] != t["revision"]:
        raise LookError("STALE_REVISION", "素材或要求已经换过，这份分析对应的是旧版", 409)
    return t


def save(root: Path, tid: str, b: dict[str, Any], owner: str = rs.OWNER) -> dict[str, Any]:
    """picks 里没有的就是没采纳，系统不替用户默认勾选。改写后的规则按同样的标准再查一遍。"""
    with rs.lock(root, owner):
        t = _task(root, tid, b.get("candidate"), owner, ("review", "done"))
        sid, s = t["sourceId"], rs.source(root, t["sourceId"], owner)
        c, row = candidate(root, sid, t["candidate"], owner), rs.inputs(root, sid, t["revision"], owner)
        res = c["result"]
        have, ev = {r["id"]: r for r in res["rules"]}, {e["id"]: e for e in res["evidence"]}
        where = {f["id"]: f["inputId"] for f in row["focus"]}
        can = {x["id"]: schema.abilities(x) for x in row["inputs"]}
        picks, note, out = b.get("picks") or [], str(b.get("note") or "").strip()[:2000], []
        if not isinstance(picks, list) or any(not isinstance(p, dict) or p.get("id") not in have for p in picks) or len({p["id"] for p in picks}) != len(picks):
            raise LookError("INVALID_INPUT", "选中的规则不在这份分析里")
        for p in picks:
            old = have[p["id"]]
            r = {k: old[k] for k in ("id", "dimension", "keep", "failure", "replace", "exclude", "basis")}
            for k, limit in (("keep", 1200), ("failure", 1200)):
                if k in p:
                    r[k] = str(p[k]).strip()[:limit]
            for k in ("replace", "exclude"):
                if k in p:
                    r[k] = rs.words(p[k], "可以换掉" if k == "replace" else "不要什么")
            if not r["keep"]:
                raise LookError("INVALID_INPUT", "规则不能是空的，不想要就不勾")
            r["edited"] = any(r[k] != old[k] for k in ("keep", "failure", "replace", "exclude"))
            if r["edited"] and (bad := schema.rule_problems(r, set().union(*(can[where[ev[i]["focusId"]]] for i in r["basis"])))):
                raise LookError("NO_EVIDENCE", f"改写后的内容，素材证明不了：{'；'.join(bad)}。可以写到个人备注里", 400, [{"id": r["id"], "problems": bad}])
            out.append(r)
        if not out and not note:
            raise LookError("INVALID_INPUT", "至少勾选一条规则，或写一句备注")
        if t["status"] == "done" and not out:
            raise LookError("INVALID_INPUT", "至少留一条规则")
        if note:
            s["note"] = note
        ver = None
        if out:
            ver = max((c["version"] for c in rs.cards(root, sid, owner)), default=0) + 1
            kept = {r["id"] for r in out if not r["edited"]}
            used = {i for r in out for i in r["basis"]}
            rs.write(rs.folder(root, sid, owner) / "cards" / f"v{ver:03}.json", {
                "version": ver, "at": rs.stamp(), "by": "user", "sourceId": sid, "taskId": tid, "candidate": t["candidate"], "revision": t["revision"], "name": str(b.get("name") or s["title"]).strip()[:60],
                "rules": out, "exclude": row["exclude"], "evidence": [e for e in res["evidence"] if e["id"] in used], "names": res["names"], "mapping": res["mapping"],
                # Agent 写的成稿只在它引用的规则全部原样采纳时才留下，否则里面会混进用户没要的内容
                "outputs": [o for o in res["outputs"] if set(o["ruleIds"]) <= kept], "test": res["test"], "limitations": res["limitations"]})
            s["usable"] = ver
        if b.get("name"):
            s["title"] = str(b["name"]).strip()[:60] or s["title"]
        rs.write(rs.folder(root, sid, owner) / "source.json", {**s, "updatedAt": rs.stamp()})
        if t["status"] == "review":
            rt._move(root, t, "done", "user", f"保留 {len(out)} 条规则" if out else "只存了备注", owner)
        return {"sourceId": sid, "version": ver, "usable": bool(out)}


def send_back(root: Path, tid: str, n: int, note: str, owner: str = rs.OWNER) -> dict[str, Any]:
    """退回重做：写清哪里不对，下一轮的任务里会带上。这一轮的内容留着。"""
    if not str(note or "").strip():
        raise LookError("INVALID_INPUT", "写一句哪里不对，下一轮才知道怎么改")
    with rs.lock(root, owner):
        t = _task(root, tid, n, owner)
        return rt._move(root, t, "queued", "user", f"退回：{note.strip()}", owner, notBefore=None, returned=[*t["returned"], {"candidate": n, "note": note.strip()[:600]}])


def drop(root: Path, tid: str, n: int, owner: str = rs.OWNER) -> dict[str, Any]:
    with rs.lock(root, owner):
        return rt._move(root, _task(root, tid, n, owner), "cancelled", "user", "放弃这份分析", owner)


# ---------------------------------------------------------------- 列表与详情

VIEWS = {"all": "全部收录", "todo": "待处理", "review": "待复核", "usable": "可复用", "archived": "归档"}
TODO = ("queued", "running", "needs_input", "failed")
NEXT = {"queued": "待领取", "running": "正在分析", "needs_input": "要补材料", "failed": "没分析成", "review": "等你核对"}


def _row(root: Path, s: dict[str, Any], tasks: list[dict[str, Any]], owner: str) -> dict[str, Any]:
    row = rs.inputs(root, s["id"], owner=owner)
    t = next((t for t in reversed(tasks) if t["status"] not in rt.ENDED), None)
    pic = next((x for x in row["inputs"] if x["kind"] in ("image", "video")), None)
    card = lib.read_json(rs.folder(root, s["id"], owner) / "cards" / f"v{s['usable']:03}.json") if s["usable"] else None
    base = f"/research/media/{s['id']}/r{row['revision']}"
    return {"id": s["id"], "title": s["title"], "createdAt": s["createdAt"], "updatedAt": s["updatedAt"], "archived": s["status"] == "archived", "revoked": s["revoked"], "pinned": s["pinned"], "revision": s["revision"], "usable": s["usable"],
            "intent": row["intent"], "exclude": [rules.say(x) for x in row["exclude"]], "kinds": list(dict.fromkeys(x["kind"] for x in row["inputs"])), "count": len(row["inputs"]),
            "cover": f"{base}/{pic['id']}/poster" if pic and not s["revoked"] else None, "durationMs": next((x["durationMs"] for x in row["inputs"] if x.get("durationMs")), None),
            "task": {k: t[k] for k in ("id", "status", "notBefore", "error", "need", "updatedAt")} | {"by": (t["lease"] or {}).get("by"), "beatAt": (t["lease"] or {}).get("beatAt"), "mode": (t["lease"] or {}).get("mode"), "expiresAt": (t["lease"] or {}).get("expiresAt")} if t else None,
            "next": "已停止使用" if s["revoked"] else NEXT[t["status"]] if t else "可以用了" if s["usable"] else "已存笔记" if s.get("note") else "还没分析",
            "rules": [{"id": r["id"], "dimension": r["dimension"], "keep": r["keep"]} for r in card["rules"]] if card and not s["revoked"] else [], "names": [n["zh"] for n in card["names"]] if card else [], "note": s.get("note") or ""}


def views(r: dict[str, Any]) -> set[str]:
    """一条收录可以同时在几个视图里：有能用的旧版，也有等核对的新版。"""
    if r["archived"]:
        return {"archived"}
    st = (r["task"] or {}).get("status")
    return {"all"} | ({"todo"} if st in TODO else set()) | ({"review"} if st == "review" else set()) | ({"usable"} if r["usable"] and not r["revoked"] else set())


def _hit(r: dict[str, Any], q: str) -> bool:
    from tools import look_recommend as rec
    hay = rec.norm(" ".join([r["id"], r["title"], r["intent"], r["note"], *r["names"], *[x["keep"] for x in r["rules"]]]))
    words = rec.norm(q).split()
    return all(w in hay for w in words) or bool((c := rec.concepts_in(rec.norm(q))) and c <= rec.concepts_in(hay))


def listing(root: Path, view: str = "all", q: str = "", owner: str = rs.OWNER) -> dict[str, Any]:
    tasks: dict[str, list[dict[str, Any]]] = {}
    for t in rt.sync(root, owner):
        tasks.setdefault(t["sourceId"], []).append(t)
    rows = [_row(root, s, tasks.get(s["id"], []), owner) for s in rs.sources(root, owner)]
    got = [r for r in rows if view in views(r) and (not q.strip() or _hit(r, q))]
    got.sort(key=lambda r: not r["pinned"])
    return {"items": got, "counts": {v: sum(v in views(r) for r in rows) for v in VIEWS}, "views": VIEWS, "waiting": sum((r["task"] or {}).get("status") == "queued" for r in rows if not r["archived"]),
            "targets": rs.TARGETS, "limits": {rs.KIND_NAMES[k]: v // rs.MB for k, v in rs.LIMITS.items()}, "accept": sorted(rs.EXT), "maxBatch": rs.MAX_BATCH}


def find(root: Path, q: str = "", owner: str = rs.OWNER) -> list[dict[str, Any]]:
    """已确认、能直接借用的个人规则。"""
    return [{k: r[k] for k in ("id", "title", "usable", "rules", "names", "exclude", "cover", "intent")} for r in listing(root, "usable", q, owner)["items"]]


def detail(root: Path, sid: str, owner: str = rs.OWNER) -> dict[str, Any]:
    tasks = [t for t in rt.sync(root, owner) if t["sourceId"] == sid]
    s = rs.source(root, sid, owner)
    row = rs.inputs(root, sid, owner=owner)
    out = _row(root, s, tasks, owner)
    base = f"/research/media/{sid}/r{row['revision']}"
    say = lambda rs_: [{**r, "say": comp.SAY[rules.dim_of(r["dimension"])]} for r in rs_]
    files = []
    for x in row["inputs"]:
        y = {k: v for k, v in x.items() if k not in ("sha", "bytes")}
        if x.get("sha") and not s["revoked"]:
            f = rs.blob(root, x["sha"], owner)
            y["url"], y["poster"] = f"{base}/{x['id']}/file", f"{base}/{x['id']}/poster" if f.with_suffix(".poster.jpg").is_file() else None
            if x["kind"] == "video" and x.get("codec") not in rs.PLAYS:
                y["play"] = f"{base}/{x['id']}/play" if f.with_suffix(".play.mp4").is_file() else None
                y["converting"] = not y["play"]
            if x["kind"] in ("web", "code") and look_web.is_page(text := f.read_text(encoding="utf-8", errors="replace")):
                y["run"] = {"url": f"/research/run/{sid}/r{row['revision']}/{x['id']}.html", **look_web.facts(text)}
        files.append(y)
    t = next((t for t in reversed(tasks) if t["status"] not in rt.ENDED), None)
    last = t if t and t["status"] == "review" else next((x for x in reversed(tasks) if x["status"] == "done" and x["candidate"] and x["revision"] == s["revision"]), None)
    cand = candidate(root, sid, last["candidate"], owner) if last and not s["revoked"] else None
    if cand:
        cand["result"]["rules"] = say(cand["result"]["rules"])
    return {**out, "inputs": files, "focus": row["focus"], "targets": row["targets"], "candidate": cand, "reviewTask": last["id"] if last else None,
            "cards": [{"rules": say(c["rules"])} | {k: c.get(k) for k in ("version", "at", "name", "evidence", "exclude", "names", "mapping", "test", "limitations", "revision", "candidate")} for c in reversed(rs.cards(root, sid, owner))] if not s["revoked"] else [],
            "history": [{"task": x["id"], "revision": x["revision"], "turn": x["turn"], **h} for x in tasks for h in x["history"]], "late": rt.late(root, sid, owner), "usedBy": rs.used_by(root, sid)}
