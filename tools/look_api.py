"""风格与动效库的接口层（S30）：工作台路由与 Agent 操作共用，只做取参和转发。"""
from __future__ import annotations

import html as html_lib
import json
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_recommend as rec, look_resolve as look, look_review as review, look_samples as smp

LookError = lib.LookError


def _project(root: Path, pid: str) -> Path:
    from tools import workbench_api as api
    api.validate_ident(pid, "projectId")
    p = Path(root) / "projects" / pid
    if not p.is_dir():
        raise LookError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return p


def _wall(root: Path, m: dict[str, Any]) -> dict[str, Any]:
    folder = lib.base(root) / "samples" / m["id"]
    loop = lib.read_json(folder / "loop.json", {}) or {}
    has = (folder / "loop.webm").is_file()
    return {"id": m["id"], "title": m.get("title"), "duration": m["duration"], "aspects": m.get("aspects") or ["16:9"], "wall": m.get("wall") or "16:9",
            "mode": m.get("mode"), "note": m.get("note") or "", "kind": m.get("kind"), "tests": m.get("tests") or [], "params": m.get("params") or [],
            "loop": f"/files/library/samples/{m['id']}/loop.webm" if has else None,
            "poster": f"/files/library/samples/{m['id']}/poster.jpg" if has else None,
            "audio": f"/files/library/samples/{m['id']}/assets/{m['audio']}" if m.get("audio") else None,
            "loopStale": bool(has and loop.get("sampleSha") != lib.sample_sha(root, m["id"]))}


def catalog(root: Path, q: dict[str, str]) -> dict[str, Any]:
    keys = ("kind", "category", "mood", "content", "tech", "state")
    user = lib.user_state(root)
    ids = user["favorites"] if q.get("only") == "favorites" else user["recent"] if q.get("only") == "recent" else None
    rows = rec.search(root, q.get("q", ""), **{k: q.get(k, "") for k in keys}, ids=ids)
    if ids is not None:
        rows.sort(key=lambda r: ids.index(r["id"]))
    every, smp_index, sk = lib.load_all(root), lib.samples(root), lib.sketch_index(root)
    styles = [a for a in every.values() if a["kind"] == "style"]
    return {"items": rows, "samples": {i: _wall(root, m) for i, m in smp_index.items()},
            "sketches": {i: x for i, a in every.items() if (x := lib.sketch(root, a, sk, smp_index))}, "user": user, "summary": lib.summary(root),
            "categories": list(dict.fromkeys(a.get("category") for a in styles if a.get("category"))),
            "moods": list(rec.MOODS), "contents": list(rec.CONTENTS), "dims": lib.DIMS, "locks": look.LOCKS, "basis": lib.BASIS,
            "tests": tests(root), "bindings": lib.read_json(lib.base(root) / "bindings.json", {}) or {}, "recipes": look.recipes(root), "pending": len([p for p in lib.proposals(root) if p["status"] == "pending"])}


def tests(root: Path) -> list[dict[str, Any]]:
    return lib.read_json(lib.base(root) / "tests.json", []) or []


def detail(root: Path, aid: str, revision: int | None = None) -> dict[str, Any]:
    a = lib.get(root, aid, revision)
    every = lib.load_all(root)
    m = lib.samples(root).get(aid)
    name = a["name"]
    back = {"styles": [i for i, x in every.items() if x["kind"] == "style" and (aid in (x.get("effects") or []) or a["kind"] == "tech" and name in (x.get("tech") or []))],
            "effects": [i for i, x in every.items() if x["kind"] == "effect" and (x.get("exampleStyle") == aid or a["kind"] == "tech" and name in (x.get("tech") or []))]}
    label = lambda ids: [{"id": i, "name": every[i]["name"], "hasSample": i in lib.samples(root)} for i in ids if i in every]
    code = a.pop("code", None)
    return {"asset": a, "hasCode": bool(code), "states": lib.states(root, a), "stateNames": lib.STATE_NAMES, "facets": rec.facets(root).get(aid),
            "history": [{k: r.get(k) for k in ("revision", "at", "by", "basis", "note")} | {"fields": list(r["patch"])} for r in lib.revisions(root, aid)],
            "sample": _wall(root, m) if m else None, "sketch": lib.sketch(root, a), "demos": lib.tech_demos(root, a), "evidence": lib.evidence(root, aid), "proposals": lib.proposals(root, aid),
            "related": {"effects": label(a.get("effects") or []), "example": label([a["exampleStyle"]] if a.get("exampleStyle") else []),
                        "usedByStyles": label(back["styles"])[:24], "usedByEffects": label(back["effects"])[:24], "similar": label([x["id"] for x in rec.similar(root, aid)])},
            "bindings": (lib.read_json(lib.base(root) / "bindings.json", {}) or {}).get(aid) or []}


def stage(root: Path, aid: str, q: dict[str, str]) -> str:
    try:
        params = json.loads(q.get("params") or "{}")
        w, h = smp.SIZES.get(q.get("aspect") or "") or tuple(int(x) for x in (q.get("size") or "1920x1080").split("x"))
        dur = float(q["duration"]) if q.get("duration") else None
    except (ValueError, TypeError) as exc:
        raise LookError("INVALID_PARAM", "试演参数格式不对") from exc
    if q.get("test"):
        t = next((t for t in tests(root) if t["id"] == q["test"]), None)
        if not t:
            raise LookError("INVALID_PARAM", "没有这组测试内容")
        params = {**smp.test_params(root, smp.manifest(root, aid), t), **params}
    return smp.html(root, aid, params=params, width=w, height=h, duration=dur)


def code_page(root: Path, aid: str) -> str:
    """用户收录的外部代码。放进无网络、无同源身份的沙箱里，用户点了运行才会请求这一页。"""
    code = lib.get(root, aid).get("code")
    if not code:
        raise LookError("NO_CODE", f"{aid} 没有收录代码", 404)
    return code if "<html" in code.lower() or "<body" in code.lower() else f"<!doctype html><meta charset=utf-8><title>{html_lib.escape(aid)}</title><body>{code}"


def act(root: Path, action: str, b: dict[str, Any], *, by: str = "user") -> Any:
    """库级动作。by=user 只来自工作台；Agent 走 ops_registry 里各自的操作。"""
    if action == "recommend":
        return rec.recommend(root, str(b.get("text") or "")[:500], intent=b.get("intent"))
    if action == "favorite":
        return lib.mark(root, favorite=b.get("id"), on=bool(b.get("on", True)), merge=b.get("merge"))
    if action == "save":
        return lib.save(root, b.get("id"), b.get("patch") or {}, base_revision=b.get("baseRevision"), by=by, basis="human", note=str(b.get("note") or ""))
    if action == "restore":
        return lib.restore(root, b.get("id"), b.get("revision"), base_revision=b.get("baseRevision"), by=by)
    if action == "add":
        if b.get("text") and not b.get("fields"):
            return lib.quick_add(root, b["text"], kind=b.get("kind") or "style", by=by, **({"code": b["code"]} if b.get("code") else {}), **({"links": b["links"]} if b.get("links") else {}))
        return lib.create(root, b.get("kind") or "style", b.get("fields") or {}, by=by, basis="unverified")
    if action == "bulk":
        return lib.bulk_add(root, b.get("rows"), by=by)
    if action == "propose":
        return lib.propose(root, b.get("id"), b.get("patch") or {}, reason=b.get("reason") or "", by=by, evidence=b.get("evidence"))
    if action == "proposals":
        return lib.proposals(root, b.get("id"))
    if action == "decide":
        return lib.decide(root, b.get("proposalId"), bool(b.get("accept")))
    if action == "preview":
        return preview(root, None, b)
    if action == "recipe":
        return look.save_recipe(root, b.get("name"), b.get("selection"), note=str(b.get("note") or ""), recipe_id=b.get("recipeId"), by=by)
    raise LookError("UNKNOWN_ACTION", f"没有这个动作：{action}", 404)


def preview(root: Path, project: Path | None, b: dict[str, Any]) -> dict[str, Any]:
    """应用前预览：会改什么、保留什么、有何冲突，以及 Agent 将收到的原文。不写任何文件。"""
    sel = b.get("selection") or {}
    res = look.resolve(root, project, sel)
    cur = look.current(project) if project else None
    before = None
    if cur:
        try:
            before = look.resolve(root, project, cur["selection"])
        except LookError:
            pass  # 旧选择指向的镜头已不存在：按“从空白开始”列变更
    ctx = look.context(root, project, sel, external=bool(b.get("external")), content=str(b.get("content") or "")[:4000], output=str(b.get("output") or "")[:80])
    return {"conflicts": res["conflicts"], "blocked": res["blocked"], "used": res["used"], "segments": res["segments"], "selection": res["selection"],
            "diff": look.diff(before, res), "context": ctx["text"], "sha": res["sha"], "baseRevision": cur["revision"] if cur else look._head(project)["revision"] if project else 0}


def project_act(root: Path, pid: str, action: str, b: dict[str, Any], *, by: str = "user") -> Any:
    p = _project(root, pid)
    if action == "state":
        return look.state(root, p)
    if action == "preview":
        return preview(root, p, b)
    if action == "apply":
        return look.apply(root, p, b.get("selection"), base_revision=b.get("baseRevision", 0), by=by)
    if action in ("undo", "redo"):
        return look.step(root, p, action, base_revision=b.get("baseRevision", 0))
    if action == "context":
        return look.context(root, p, external=bool(b.get("external")))
    if action == "ack":
        return look.ack(root, p, b.get("contextSha") or "", b.get("note") or "", by=by)
    if action == "install":
        return look.install(root, p, b.get("effectId") or "")
    if action == "evaluate":
        return review.evaluate(root, p, b.get("version"))
    if action == "answer":
        return review.answer(root, p, b)
    raise LookError("UNKNOWN_ACTION", f"没有这个动作：{action}", 404)
