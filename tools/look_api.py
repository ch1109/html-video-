"""风格与动效库的接口层（S30）：工作台路由与 Agent 操作共用，只做取参和转发。"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from tools import look_web, look_library as lib, look_media as media, look_taxonomy as tax, look_recommend as rec, look_analysis as ana, look_catalog as cat, look_prompts as prompts, look_replica as replica, look_resolve as look, look_review as review, look_samples as smp, look_traits as traits, look_use as use, research_review

LookError = lib.LookError


def _project(root: Path, pid: str) -> Path:
    from tools import workbench_api as api
    api.validate_ident(pid, "projectId")
    p = Path(root) / "projects" / pid
    if not p.is_dir():
        raise LookError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return p


def _quality_tier(qi: dict[str, Any] | None, cov: dict[str, Any] | None) -> str:
    """结合 quarantine.json 与首图 qualityScore 推导等级：隔离项优先，否则 >=95 为 S、>=90 为 A，默认 A。"""
    if qi and qi.get("tier"):
        return str(qi["tier"]).upper()
    score = (cov or {}).get("qualityScore")
    if isinstance(score, (int, float)) and not isinstance(score, bool):
        if score >= 95:
            return "S"
        if score >= 90:
            return "A"
    return "A"


def _wall(root: Path, m: dict[str, Any]) -> dict[str, Any]:
    folder = lib.base(root) / "samples" / m["id"]
    loop = lib.read_json(folder / "loop.json", {}) or {}
    has = (folder / "loop.webm").is_file()
    return {"id": m["id"], "title": m.get("title"), "duration": m["duration"], "aspects": m.get("aspects") or ["16:9"], "wall": m.get("wall") or "16:9",
            "mode": m.get("mode"), "note": m.get("note") or "", "kind": m.get("kind"), "tests": m.get("tests") or [], "params": m.get("params") or [],
            "interactive": bool(m.get("interactive")),
            "loop": f"/files/library/samples/{m['id']}/loop.webm" if has else None,
            "poster": f"/files/library/samples/{m['id']}/poster.jpg" if has else None,
            "audio": f"/files/library/samples/{m['id']}/assets/{m['audio']}" if m.get("audio") else None,
            "loopStale": bool(has and loop.get("sampleSha") != lib.sample_sha(root, m["id"]))}


def catalog(root: Path, q: dict[str, str]) -> dict[str, Any]:
    from tools import look_atlas, look_taste
    keys = ("kind", "category", "mood", "content", "tech", "state", "library")
    user = lib.user_state(root)
    ids = user["favorites"] if q.get("only") == "favorites" else user[q["only"]] if q.get("only") in ("recent", "seen") else None
    note: dict[str, Any] = {}
    lite = bool(q.get("lite"))  # 页面手里已经有全部条目，边打字边搜只要知道命中哪些
    rows = rec.search(root, q.get("q", ""), **{k: q.get(k, "") for k in keys}, ids=ids, marks=q.get("marks", ""), report=note, brief=lite)
    if ids is not None:
        rows.sort(key=lambda r: ids.index(r["id"]))
    found = {"unknown": note["unknown"], "entries": cat.find(root, q.get("q", ""), assets=[r["id"] for r in rows] if ids is None else None), "terms": look_atlas.find(root, q.get("q", "")), "oldNames": cat.history(root, q.get("q", "")), "research": research_review.find(root, q["q"]) if q.get("q") else []}
    if lite:
        return {"hits": [r["id"] for r in rows], **found}
    every, smp_index, sk = lib.load_all(root), lib.samples(root), lib.sketch_index(root)
    rec.warm(root, every)
    styles = [a for a in every.values() if a["kind"] == "style"]
    own = {i for i, by in lib.makers(root).items() if by == "user"}
    from tools import look_like, look_slots
    tax_view = tax.view(root)
    shown, felt = look_slots.table(root), look_like.moods(root)
    # 一次性构建 18 域映射、F01 九大维度聚合、隔离表与主色缓存，避免逐条重复扫表
    field_by_lib = {code: f["id"] for f in tax_view.get("fields") or [] for code in f.get("libs") or []}
    terms_all = look_atlas.terms(root)
    linked_fields_by_asset: dict[str, set[str]] = {}
    f01_dims_by_asset: dict[str, dict[str, set[str]]] = {}
    for lnk in look_atlas.links(root):
        tid = lnk.get("term") or ""
        aid = lnk.get("asset") or ""
        t_obj = terms_all.get(tid)
        if not t_obj or not aid:
            continue
        fid = t_obj.get("field") or ""
        if fid:
            linked_fields_by_asset.setdefault(aid, set()).add(fid)
        if fid == "01" and t_obj.get("state") in look_atlas.LIVE:
            dv = t_obj.get("dimValues")
            if isinstance(dv, dict):
                bucket = f01_dims_by_asset.setdefault(aid, {})
                for ax_k, vals in dv.items():
                    if isinstance(vals, list) and vals:
                        bucket.setdefault(ax_k, set()).update(str(v) for v in vals if v)
    f01_axes = list(look_atlas.axes_of(root, "01").keys())
    f01_dims_map = {
        aid: {ax_k: sorted(ax_map[ax_k]) for ax_k in f01_axes if ax_map.get(ax_k)}
        for aid, ax_map in f01_dims_by_asset.items()
    }
    q_items = lib.quarantine_items(root)
    color_cache = media.dominant_colors_cache(root)
    sketches_map = {i: x for i, a in every.items() if (x := lib.sketch(root, a, sk, smp_index))}
    for r in rows:
        rid = r["id"]
        r["own"] = rid in own
        cov = media.cover(root, rid)
        if cov:
            r["cover"] = cov
        r["mediaMeta"] = media.media_meta(root, rid, cov, smp_index.get(rid), sketches_map.get(rid))
        r["dominantColors"] = list(color_cache.get(rid) or [])
        qi = q_items.get(rid)
        r["quarantined"] = bool(qi and not qi.get("protected"))
        r["qualityTier"] = _quality_tier(qi, cov)
        if qi:
            r["quarantineInfo"] = {k: qi[k] for k in ("tier", "reason", "rule", "protected", "recoverable") if k in qi}
        fids = set(linked_fields_by_asset.get(rid) or ())
        if r.get("lib") in field_by_lib:
            fids.add(field_by_lib[r["lib"]])
        for code in r.get("also") or []:
            if code in field_by_lib:
                fids.add(field_by_lib[code])
        r["fieldIds"] = sorted(fids)
        r["f01Dims"] = f01_dims_map.get(rid, {})
        have = shown[rid]["have"]
        r["grade"] = next((g for g in ("applied", "principle") if have.get(g)), "")
        r["films"] = have.get("film", 0)
        t = (every[rid].get("spec") or {}).get("traits") or {}
        r["feel"] = {k: t[k] for k in ("dir", "tempo") if t.get(k)}
        if rid in felt and not r["facets"]:
            r["facets"] = {"moods": felt[rid], "basis": "ai"}
    q_summary = {
        "count": len(q_items),
        "hidden": sum(not bool(v.get("protected")) for v in q_items.values()),
        "protected": sum(bool(v.get("protected")) for v in q_items.values()),
    }
    return {"items": rows, **found, "taxonomy": tax_view, "samples": {i: _wall(root, m) for i, m in smp_index.items()},
            "taste": look_taste.rank(root, q.get("pid", ""), every=every),
            "sketches": sketches_map, "user": user, "summary": lib.summary(root), "quarantineSummary": q_summary,
            "categories": list(dict.fromkeys(a.get("category") for a in styles if a.get("category"))),
            "moods": list(rec.MOODS), "contents": list(rec.CONTENTS), "dims": lib.DIMS, "promptNames": prompts.KINDS, "locks": look.LOCKS, "basis": lib.BASIS,
            "tests": tests(root), "bindings": lib.read_json(lib.base(root) / "bindings.json", {}) or {}, "recipes": look.recipes(root), "pending": len([p for p in lib.proposals(root) if p["status"] == "pending"])}


def suggest(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    """三个方向。先看这次说的，喜好只在差不多合适的几个里帮着排先后。"""
    from tools import look_taste
    text, intent = str(b.get("text") or "")[:500], b.get("intent")
    contents = (intent or {}).get("contents") if isinstance(intent, dict) else rec.parse(text)["contents"]
    return rec.recommend(root, text, intent=intent, liked=look_taste.rank(root, str(b.get("projectId") or ""), contents if isinstance(contents, list) else []))


def tests(root: Path) -> list[dict[str, Any]]:
    return lib.read_json(lib.base(root) / "tests.json", []) or []


def detail(root: Path, aid: str, revision: int | None = None, *, view: str = "", entry: str = "") -> dict[str, Any]:
    a = lib.get(root, aid, revision)
    every = lib.load_all(root)
    m = lib.samples(root).get(aid)
    name = a["name"]
    back = {"styles": [i for i, x in every.items() if x["kind"] == "style" and (aid in (x.get("effects") or []) or a["kind"] == "tech" and name in (x.get("tech") or []))],
            "effects": [i for i, x in every.items() if x["kind"] == "effect" and (x.get("exampleStyle") == aid or a["kind"] == "tech" and name in (x.get("tech") or []))]}
    smp_index, sk_index = lib.samples(root), lib.sketch_index(root)

    def label(rows):
        out = []
        for x in rows:
            x = {"id": x} if isinstance(x, str) else x
            b = every.get(x["id"])
            if b:
                w = smp_index.get(b["id"])
                pic = f"/files/library/samples/{b['id']}/" if w else None
                k = None if w else lib.sketch(root, b, sk_index, smp_index)
                out.append({**{q: x[q] for q in ("same", "gap", "why", "order") if x.get(q)}, "id": b["id"], "name": b["name"], "kind": b["kind"], "hasSample": bool(w), "line": lib.line(b), **({"cover": c} if (c := media.cover(root, b["id"])) else {}),
                            "loop": f"{pic}loop.webm" if w else (k or {}).get("loop"), "poster": f"{pic}poster.jpg" if w else (k or {}).get("poster")})
        return out
    code = a.pop("code", None)
    cited = [{"id": i, "from": g["from"], "to": g["to"], "title": g["title"], "note": g["note"], "name": x["name"]} for i, x in every.items() for g in (x.get("spec") or {}).get("segments") or [] if aid in g["refs"]]
    s = prompts.subject(root, aid, a["revision"])
    live = s["manifest"] if a["kind"] != "tech" else None
    spec = a.get("spec") or {}
    techs = {x["name"]: i for i, x in every.items() if x["kind"] == "tech"}
    a["place"] = tax.place(root, a)
    a["entries"] = cat.for_asset(root, aid)
    from tools import look_pages
    qi = lib.quarantine_items(root).get(aid)
    cov = media.cover(root, aid)
    return {"page": look_pages.build(root, aid, view=view, entry=entry) if revision is None else None, "asset": a, "place": tax.place(root, a), "files": media.view(root, aid), "cited": cited, "refs": label(list(dict.fromkeys(i for g in spec.get("segments") or [] for i in g["refs"]))), "codeFacts": look_web.facts(code) if code else None, "hasCode": bool(code), "states": lib.states(root, a), "stateNames": lib.STATE_NAMES, "facets": rec.facets(root).get(aid),
            "quarantine": qi, "quarantined": bool(qi and not qi.get("protected")), "qualityTier": _quality_tier(qi, cov), "dominantColors": media.dominant_colors(root, aid),
            "history": [{k: r.get(k) for k in ("revision", "at", "by", "basis", "note")} | {"fields": list(r["patch"])} for r in lib.revisions(root, aid)],
            "sample": _wall(root, m) if m else None,
            "live": {**_wall(root, live), "sketch": bool(live.get("sketch")), "sharp": live.get("scale", 3) > 1, "from": s["shown"], "vendor": live.get("tech") or []} if live and (live.get("sketch") or s["shown"] != aid) else None,
            "media": ana.media_kind(root, a, smp_index, sk_index), "mediaNames": ana.MEDIA, "facts": {k: v for k, v in s["facts"].items() if k not in ("v", "dead", "params")},
            "prompts": {g: prompts.kinds(root, s, g) for g in ("zh", "en")}, "promptNames": prompts.KINDS, "traitNames": lib.TRAITS, "claimNames": lib.CLAIMS,
            "missing": [ana.NEED_ZH[k] for k in ana.NEED[a["kind"]] if not spec.get(k)], "variants": use.variants(root, aid), "replica": replica.latest(root, aid),
            "source": _source(root, s) if a["kind"] != "tech" else "", "sketch": lib.sketch(root, a), "demos": lib.tech_demos(root, a), "evidence": lib.evidence(root, aid), "proposals": lib.proposals(root, aid),
            "related": {"effects": label(a.get("effects") or []), "example": label([a["exampleStyle"]] if a.get("exampleStyle") else []),
                        "usedByStyles": label(back["styles"])[:24], "usedByEffects": label(back["effects"])[:24], "similar": label(rec.similar(root, aid)), "pairs": label(spec.get("pairs") or []), "tech": label([techs[t] for t in a.get("tech") or [] if t in techs])},
            "bindings": (lib.read_json(lib.base(root) / "bindings.json", {}) or {}).get(aid) or []}


def _source(root: Path, s: dict[str, Any]) -> str:
    """画面的核心源码，供学习和改写。共用工具箱不在内，完整可运行的版本用“原始模板副本”取。"""
    from tools import look_sketch
    d = lib.base(root) / "samples" / s["shown"]
    if d.is_dir():
        return "\n\n".join(f.read_text(encoding="utf-8").strip() for f in (d / "effect.js", d / "sample.js") if f.is_file())
    b = look_sketch.blocks(root).get(s["shown"])
    return b["code"] if b else ""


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
    page = smp.html(root, aid, params=params, width=w, height=h, duration=dur)
    return smp.wait_images(page) if q.get("images") else page


def code_page(root: Path, aid: str) -> str:
    """用户收录的外部代码。放进无网络、无同源身份的沙箱里，用户点了运行才会请求这一页。"""
    code = lib.get(root, aid).get("code")
    if not code:
        raise LookError("NO_CODE", f"{aid} 没有收录代码", 404)
    return look_web.page(code, aid)


def demo_source(root: Path, demo: str) -> str:
    """一条技术示例的源码：文件开头的公用部分加这一段。"""
    from tools import look_tech
    b = look_tech.blocks(root).get(demo)
    if not b:
        raise LookError("DEMO_NOT_FOUND", "没有这条示例的源码", 404)
    text = (look_tech.folder(root) / "src" / b["file"]).read_text(encoding="utf-8")
    marks = list(look_tech.HEAD.finditer(text))
    k = next(i for i, m in enumerate(marks) if m[1] == demo.split("-")[1])
    end = marks[k + 1].start() if k + 1 < len(marks) else len(text)
    return text[:marks[0].start()].strip() + "\n\n" + text[marks[k].start():end].strip()


def act(root: Path, action: str, b: dict[str, Any], *, by: str = "user") -> Any:
    """库级动作。by=user 只来自工作台；Agent 走 ops_registry 里各自的操作。"""
    if action == "recommend":
        return suggest(root, b)
    if action == "taste":
        from tools import look_taste
        return look_taste.act(root, b, by=by)
    if action == "copied":
        return lib.mark(root, copied=b.get("id"))
    if action == "favorite":
        return lib.mark(root, favorite=b.get("id"), on=bool(b.get("on", True)), merge=b.get("merge"))
    if action == "seen":
        return lib.mark(root, seen=b.get("id"))
    if action == "saveFilter":
        return lib.save_filter(root, b)
    if action == "dropFilter":
        return lib.drop_filter(root, str(b.get("id") or ""))
    if action == "save":
        return lib.save(root, b.get("id"), b.get("patch") or {}, base_revision=b.get("baseRevision"), by=by, basis="human", note=str(b.get("note") or ""))
    if action == "restore":
        return lib.restore(root, b.get("id"), b.get("revision"), base_revision=b.get("baseRevision"), by=by)
    if action == "add":
        if b.get("text") and not b.get("fields"):
            return lib.quick_add(root, b["text"], kind=b.get("kind") or "style", by=by, **({"code": b["code"]} if b.get("code") else {}), **{k: b[k] for k in ("links", "lib", "sub") if b.get(k)})
        return lib.create(root, b.get("kind") or "craft", b.get("fields") or {}, by=by, basis="unverified")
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
    if action == "prompt":
        return prompts.make(root, b.get("id"), b.get("kind") or "replica", lang=b.get("lang") or "zh", params=b.get("params"), duration=b.get("duration"), aspect=b.get("aspect") or "", dims=b.get("dims"),
                            variant=int(b.get("variant") or 0), demo=str(b.get("demo") or ""), original=bool(b.get("original")))
    if action == "desk":
        return prompts.desk(root, b)
    if action == "promptedit":
        return prompts.save_edit(root, b.get("id"), b.get("kind"), b.get("lang") or "zh", b.get("text"))
    if action == "variant":
        return use.save_variant(root, b)
    if action == "dropvariant":
        return use.drop_variant(root, b.get("variantId"))
    if action == "clone":
        return use.clone(root, None, b, by=by)
    if action == "export":
        return use.export(root, None, b)
    if action == "runner":
        from tools import look_runner as runner
        return runner.status(root)
    if action == "run":
        from tools import look_runner as runner
        return runner.start(root, _project(root, b["projectId"]) if b.get("projectId") else None, b, by=by)
    if action == "runs":
        from tools import look_runner as runner
        return {"items": runner.listing(root, asset_id=str(b.get("id") or ""), project_id=str(b.get("projectId") or ""), limit=int(b.get("limit") or 30)), "runner": runner.status(root)}
    if action == "runstatus":
        from tools import look_runner as runner
        return {"run": runner.get(root, str(b.get("runId") or b.get("run_id") or "")), "runner": runner.status(root)}
    if action == "work":
        from tools import look_works
        return look_works.view(root, look_works.get(root, b.get("id")))
    if action == "works":
        from tools import look_works
        return {"items": look_works.listing(root, b.get("kind") or ""), "kinds": look_works.KINDS}
    if action == "front":
        from tools import look_front
        return look_front.act(root, b, by=by)
    if action == "like":
        from tools import look_like
        return look_like.act(root, b)
    if action == "audit":
        from tools import look_audit
        return look_audit.act(root, b)
    if action == "entries":
        from tools import look_like
        return {**cat.browse(root), "wants": look_like.wants(root), "lead": look_like.lead(root), "feelNames": {k: lib.TRAITS[k] for k in ("dir", "tempo")}}
    if action == "atlas":
        from tools import look_atlas
        return look_atlas.one(root, str(b["id"])) if b.get("id") else look_atlas.view(root, str(b.get("field") or "01"))
    if action == "entry":
        return cat.entry(root, str(b.get("id") or ""))
    if action == "entryprompt":
        return cat.prompt(root, str(b.get("id") or ""), b.get("task") or "", str(b.get("target") or "general"))
    if action == "see":
        return traits.board(root)
    if action == "alike":
        return traits.alike(root, b.get("ids"), b.get("still") is True)
    if action == "same":
        return {"match": media.same(root, b.get("groups") or [])}
    if action == "suit":
        return use.suit(root, b.get("id"), b.get("text"))
    if action == "demo":
        return {"code": demo_source(root, str(b.get("demo") or ""))}
    if action == "gaps":
        return ana.gaps(root, b.get("kind") or "")
    if action == "recipe":
        return look.save_recipe(root, b.get("name"), b.get("selection"), note=str(b.get("note") or ""), recipe_id=b.get("recipeId"), by=by, project=_project(root, b["projectId"]) if b.get("projectId") else None)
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
            "updates": look.updates(root, res["selection"]), "needs": look.needs(res), "diff": look.diff(before, res), "context": ctx["text"], "sha": res["sha"], "baseRevision": cur["revision"] if cur else look._head(project)["revision"] if project else 0}


def project_act(root: Path, pid: str, action: str, b: dict[str, Any], *, by: str = "user") -> Any:
    p = _project(root, pid)
    if action == "state":
        return look.state(root, p)
    if action == "preview":
        return preview(root, p, b)
    if action == "apply":
        return look.apply(root, p, b.get("selection"), base_revision=b.get("baseRevision", 0), by=by, request_key=str(b.get("requestKey") or ""))
    if action in ("undo", "redo"):
        return look.step(root, p, action, base_revision=b.get("baseRevision", 0))
    if action == "context":
        return look.context(root, p, external=bool(b.get("external")))
    if action == "ack":
        return look.ack(root, p, b.get("contextSha") or "", b.get("note") or "", by=by)
    if action == "clone":
        return use.clone(root, p, b, by=by)
    if action == "export":
        return use.export(root, p, b)
    if action == "trial":
        from tools import look_runner as runner
        return runner.start(root, p, b, by=by)
    if action == "runs":
        from tools import look_runner as runner
        return {"items": runner.listing(root, asset_id=str(b.get("id") or ""), project_id=pid, limit=int(b.get("limit") or 30)), "runner": runner.status(root)}
    if action == "install":
        return look.install(root, p, b.get("effectId") or "")
    if action == "evaluate":
        return review.evaluate(root, p, b.get("version"))
    if action == "answer":
        return review.answer(root, p, b)
    raise LookError("UNKNOWN_ACTION", f"没有这个动作：{action}", 404)
