"""风格选择的解析、保存与上下文组装（S30）。

一份选择 = 若干条目（主风格 / 借用维度 / 动效 / 参数，各有作用域）+ 显式锁定。
优先级：显式锁定 > 区间 > 镜头 > 场景 > 项目 > 风格默认。同级矛盾不替用户决定，作为冲突返回并拦下保存。
选择存在 `projects/<ID>/review/look/`：修订只追加，撤销和恢复只移动指针。此目录不计入渲染指纹。
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from tools import _cache, look_library as lib, look_rules

LookError = lib.LookError
LEVELS = ("project", "scene", "shot", "range")
LEVEL_NAMES = {"project": "整部作品", "scene": "这一幕", "shot": "这个镜头", "range": "这段时间", "lock": "锁定", "default": "风格默认"}
LOCKS = {**lib.DIMS, "copy": "文案", "footage": "素材", "audio": "音轨", "duration": "时长"}
MAX_ENTRIES = 40


# ---------------------------------------------------------------- 项目时间轴

def timeline(project: Path | None) -> dict[str, Any]:
    """整数帧为统一坐标。没有分镜时只知道帧率。"""
    if project is None:
        return {"fps": 30, "total": None, "scenes": []}
    cfg = lib.read_json(project / "project.json", {}) or {}
    sb = lib.read_json(project / "plan/storyboard.json", {}) or {}
    fps = int(sb.get("fps") or (cfg.get("delivery") or {}).get("fps") or 30)
    scenes = []
    for n, sc in enumerate(sb.get("scenes") or [], 1):
        shots = [s for s in sc.get("shots") or [] if type(s.get("startFrame")) is int and type(s.get("endFrameExclusive")) is int]
        if shots:
            scenes.append({"id": str(sc.get("sceneId")), "n": n, "start": shots[0]["startFrame"], "end": shots[-1]["endFrameExclusive"],
                           "text": "".join(str(s.get("scriptText") or s.get("displayText") or "") for s in shots),
                           "shots": [{"id": str(s.get("shotId")), "start": s["startFrame"], "end": s["endFrameExclusive"],
                                      "text": str(s.get("scriptText") or s.get("displayText") or "")} for s in shots]})
    total = scenes[-1]["end"] if scenes else None
    return {"fps": fps, "total": total, "scenes": scenes}


def _scope(raw: Any, tl: dict[str, Any]) -> dict[str, Any]:
    raw = raw or {"level": "project"}
    level = raw.get("level") if isinstance(raw, dict) else None
    if level not in LEVELS:
        raise LookError("INVALID_SCOPE", "作用范围只能是整部作品、一幕、一个镜头或一段时间")
    if level == "project":
        return {"level": level, "start": 0, "end": tl["total"]}
    if level == "range":
        a, b = raw.get("start"), raw.get("end")
        if type(a) is not int or type(b) is not int or not 0 <= a < b:
            raise LookError("INVALID_SCOPE", "时间段须写整数起止帧，且结束晚于开始")
        if tl["total"] is not None and b > tl["total"]:
            raise LookError("INVALID_SCOPE", f"时间段超出作品长度（共 {tl['total']} 帧）")
        return {"level": level, "start": a, "end": b}
    for sc in tl["scenes"]:
        if level == "scene" and sc["id"] == raw.get("sceneId"):
            return {"level": level, "sceneId": sc["id"], "start": sc["start"], "end": sc["end"]}
        if level == "shot":
            for sh in sc["shots"]:
                if sh["id"] == raw.get("shotId") and raw.get("sceneId") in (None, sc["id"]):
                    return {"level": level, "sceneId": sc["id"], "shotId": sh["id"], "start": sh["start"], "end": sh["end"]}
    raise LookError("INVALID_SCOPE", "作品里没有这一幕或这个镜头，分镜可能已经改过")


def _ref(root: Path, raw: Any, *kinds: str) -> tuple[dict[str, Any], str]:
    m = re.fullmatch(r"([SEN]\d{3,5})(?:@(\d+))?", str(raw or ""))
    if not m:
        raise LookError("INVALID_ID", f"编号无效：{raw!r}")
    a = lib.get(root, m[1], int(m[2]) if m[2] else None)
    if a["kind"] not in kinds:
        raise LookError("INVALID_ID", f"{m[1]} 不是{lib.KIND_NAMES[kinds[0]]}")
    return a, f"{a['id']}@{a['revision']}"


def _known(root: Path, project: Path | None) -> dict[str, dict[str, Any]]:
    """这部作品和配方里以前存过的规则原文。来源没了以后靠它还能照旧执行。"""
    files = [*sorted((lib.base(root) / "recipes").glob("R*/r*.json")), *(sorted(_dir(project).glob("r*.json")) if project else [])]
    return {look_rules.key(r): r for f in files for e in (lib.read_json(f, {}) or {}).get("selection", {}).get("entries") or [] for r in e.get("rules") or []}


def normalize(root: Path, project: Path | None, raw: Any, known: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    """校验并固定版本：保存的是当时的资产版本，资产以后更新不会悄悄改变旧作品。"""
    if not isinstance(raw, dict):
        raise LookError("INVALID_SELECTION", "选择内容格式不对")
    tl = timeline(project)
    entries = []
    rows = raw.get("entries") or []
    if not isinstance(rows, list) or len(rows) > MAX_ENTRIES:
        raise LookError("INVALID_SELECTION", f"最多 {MAX_ENTRIES} 条选择")
    for i, e in enumerate(rows, 1):
        if not isinstance(e, dict):
            raise LookError("INVALID_SELECTION", "选择条目格式不对")
        scope = _scope(e.get("scope"), tl)
        row: dict[str, Any] = {"id": f"e{i}", "scope": scope}
        if e.get("style"):
            row["style"] = _ref(root, e["style"], "style")[1]
        if e.get("effect"):
            row["effect"] = _ref(root, e["effect"], "effect")[1]
        borrow = []
        for b in e.get("borrow") or []:
            dims = b.get("dims") if isinstance(b, dict) else None
            if not isinstance(dims, list) or not dims or set(dims) - set(lib.DIMS):
                raise LookError("INVALID_SELECTION", "借用时须写明借哪几个维度")
            say = b.get("notes") or {}
            if not isinstance(say, dict) or set(say) - set(dims) or any(not isinstance(x, str) or len(x) > 200 for x in say.values()):
                raise LookError("INVALID_SELECTION", "借用的说明要对应所借的维度，每条最多 200 字")
            borrow.append({"asset": _ref(root, b.get("asset"), "style", "craft", "effect")[1], "dims": [d for d in lib.DIMS if d in dims], **({"notes": {d: say[d].strip() for d in lib.DIMS if say.get(d, "").strip()}} if any(x.strip() for x in say.values()) else {})})
        if borrow:
            row["borrow"] = borrow
        params = e.get("params") or {}
        if not isinstance(params, dict) or len(json.dumps(params, ensure_ascii=False)) > 4000:
            raise LookError("INVALID_SELECTION", "参数格式不对或过长")
        if params:
            row["params"] = params
        if e.get("rules"):
            row["rules"] = look_rules.freeze(root, e["rules"], known=_known(root, project) if known is None else known)
        if not {"style", "effect", "borrow", "params", "rules"} & set(row):
            raise LookError("INVALID_SELECTION", "空的选择条目")
        entries.append(row)
    locks = []
    for k in raw.get("locks") or []:
        if not isinstance(k, dict) or k.get("dim") not in LOCKS:
            raise LookError("INVALID_SELECTION", f"能锁定的只有 {'、'.join(LOCKS.values())}")
        row = {"dim": k["dim"]}
        if k.get("asset"):
            row["asset"] = _ref(root, k["asset"], "style", "craft")[1]
        if k.get("note"):
            row["note"] = str(k["note"])[:200]
        if any(x["dim"] == row["dim"] for x in locks):
            raise LookError("INVALID_SELECTION", f"「{LOCKS[row['dim']]}」被锁定了两次")
        locks.append(row)
    bans = look_rules.excludes([*(raw.get("exclude") or []), *[x for e in entries for r in e.get("rules") or [] for x in r["exclude"]]] if isinstance(raw.get("exclude") or [], list) else raw["exclude"])
    return {"entries": entries, "locks": locks, "note": str(raw.get("note") or "")[:400], **({"exclude": bans} if bans else {})}


# ---------------------------------------------------------------- 解析

def _rule(a: dict[str, Any], dim: str) -> tuple[str, str]:
    """返回（规则, 依据）。没有拆过的维度明说没有，不拿整句描述顶替。"""
    text = ((a.get("spec") or {}).get("dims") or {}).get(dim)
    if text:
        return text, lib.BASIS.get(((a.get("provenance") or {}).get("spec") or {}).get("basis", "source"), "原库")
    # 没拆过就直说。拿整句描述顶替会把配色、素材等没选的特征一起带进来
    spec = a.get("spec") or {}
    if spec.get("dims"):
        return f"「{a['name']}」没有这一项的专门做法，保持作品现有的{lib.DIMS[dim]}", "它的规格里没有这一项"
    return f"「{a['name']}」的{lib.DIMS[dim]}还没拆解，不要自行猜测；保持作品现有做法，或先在详情页补上这一项", "这个维度还没拆解"


def filled(root: Path, a: dict[str, Any], params: dict[str, Any] | None = None, *, manifest: dict[str, Any] | None = None) -> dict[str, Any]:
    """规格里的时间、颜色、文案占位换成当前值，供解析和指令使用。"""
    from tools import look_prompts
    spec = a.get("spec")
    if not spec or not look_prompts.TOKEN.search(json.dumps(spec, ensure_ascii=False)):
        return a
    m = (look_prompts.subject(root, a["id"], a["revision"])["manifest"] if manifest is None else manifest) or {}
    native = float(m.get("duration") or 5)
    v = params or {}
    f = look_prompts.Fill(m.get("params") or [], v, float(v.get("_duration") or native) / native, "zh")
    walk = lambda x: f(x) if isinstance(x, str) else [walk(y) for y in x] if isinstance(x, list) else {k: walk(y) for k, y in x.items()} if isinstance(x, dict) else x
    return {**a, "spec": walk({k: x for k, x in spec.items() if k != "en"})}


def _params_for(sel: dict[str, Any], ref: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for e in sel["entries"]:
        if e.get("params") and (e.get("effect") == ref or e.get("style") == ref and not e.get("effect")):
            out |= e["params"]
    return out


def _covers(e: dict[str, Any], start: int) -> bool:
    s = e["scope"]
    return s["start"] <= start and (s["end"] is None or start < s["end"])


def resolve(root: Path, project: Path | None, raw: Any, known: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    sel = normalize(root, project, raw, known)
    tl = timeline(project)
    cache: dict[str, dict[str, Any]] = {}
    pure: dict[str, dict[str, Any]] = {}

    def asset(ref: str) -> dict[str, Any]:
        if ref not in cache:
            aid, rev = ref.split("@")
            pure[ref] = lib.get(root, aid, int(rev))
            cache[ref] = filled(root, pure[ref], _params_for(sel, ref))
        return cache[ref]

    cuts = {0} | {x for e in sel["entries"] for x in (e["scope"]["start"], e["scope"]["end"]) if x is not None}
    if tl["total"]:
        cuts.add(tl["total"])
    marks = sorted(cuts)
    spans = [(a, b) for a, b in zip(marks, marks[1:])] or []
    if tl["total"] is None:
        spans.append((marks[-1], None))
    locks = {k["dim"]: k for k in sel["locks"]}
    conflicts: list[dict[str, Any]] = []

    def conflict(code: str, block: bool, message: str, fix: str, **at: Any) -> None:
        row = {"code": code, "block": block, "message": message, "fix": fix, **at}
        if row not in conflicts:
            conflicts.append(row)

    segments = []
    for start, end in spans:
        live = [e for e in sel["entries"] if _covers(e, start)]
        dims: dict[str, dict[str, Any]] = {}
        effect = None
        params: dict[str, Any] = {}
        for level in LEVELS:  # 低到高，后者覆盖前者
            here = [e for e in live if e["scope"]["level"] == level]
            claims: dict[str, list[tuple[str, str]]] = {}
            for e in here:
                own = {d: (r["asset"], "borrow") for r in e.get("borrow") or [] for d in r["dims"]}
                doubled = [d for d in own if sum(d in r["dims"] for r in e["borrow"]) > 1]
                for d in doubled:
                    conflict("SAME_DIM", True, f"「{lib.DIMS[d]}」同时向两个风格借用", "只保留一个来源", start=start, end=end)
                if e.get("style"):
                    spec_dims = ((asset(e["style"]).get("spec") or {}).get("dims") or {})
                    for d in (spec_dims or lib.DIMS):
                        own.setdefault(d, (e["style"], "style"))
                for d, claim in own.items():
                    claims.setdefault(d, []).append(claim)
            for d, rows in claims.items():
                refs = {r for r, _ in rows}
                if len(refs) > 1:
                    names = "、".join(f"{asset(r)['id']} {asset(r)['name']}" for r in sorted(refs))
                    conflict("SAME_LEVEL", True, f"{LEVEL_NAMES[level]}里有两种风格都要决定「{lib.DIMS[d]}」：{names}",
                             "改小其中一条的范围，或只借用不重叠的维度", start=start, end=end)
                ref, how = rows[-1]
                rule, basis = _rule(asset(ref), d)
                # 用户在详情页点选的是某个案例里的那一项，以它为准
                if how == "borrow" and (said := next((b["notes"][d] for e in reversed(here) for b in e.get("borrow") or [] if b["asset"] == ref and d in (b.get("notes") or {})), "")):
                    rule, basis = said, "你在案例里选的"
                dims[d] = {"asset": ref, "name": asset(ref)["name"], "rule": rule, "basis": basis, "level": level, "how": how}
            fx = [e["effect"] for e in here if e.get("effect")]
            if len(set(fx)) > 1:
                conflict("SAME_LEVEL", True, f"{LEVEL_NAMES[level]}里重叠了两种动效：{'、'.join(asset(x)['name'] for x in sorted(set(fx)))}",
                         "错开时间，或只留一种", start=start, end=end)
            if fx:
                effect = {"asset": fx[-1], "level": level}
                src = next(e for e in here if e.get("effect") == fx[-1])
                effect |= {"start": src["scope"]["start"], "end": src["scope"]["end"]}
            for e in here:
                params |= e.get("params") or {}
        for d, k in locks.items():
            if d not in lib.DIMS:
                continue
            if k.get("asset"):
                rule, basis = _rule(asset(k["asset"]), d)
                dims[d] = {"asset": k["asset"], "name": asset(k["asset"])["name"], "rule": rule, "basis": basis, "level": "lock", "how": "lock"}
            else:
                over = dims.get(d)
                dims[d] = {"asset": None, "name": "作品现有设置", "rule": k.get("note") or f"保持作品现在的{lib.DIMS[d]}，不改", "basis": "你锁定的",
                           "level": "lock", "how": "keep", **({"over": over["name"]} if over else {})}
        if effect:
            if "motion" in locks:
                conflict("EFFECT_LOCKED", True, f"运动规律已锁定，不能再加动效「{asset(effect['asset'])['name']}」", "解除运动锁定，或去掉这个动效", start=start, end=end)
                effect = None
        mine = [r for level in reversed(LEVELS) for e in live if e["scope"]["level"] == level for r in e.get("rules") or []]
        styles = {asset(r["asset"])["name"]: " ".join([asset(r["asset"]).get("visual") or "", *((asset(r["asset"]).get("spec") or {}).get("core") or [])]) for r in dims.values() if r["how"] == "style"}
        if effect:
            styles[asset(effect["asset"])["name"]] = asset(effect["asset"]).get("action") or ""
        look_rules.check(mine, sel.get("exclude") or [], set(locks), {"start": start, "end": end}, styles, conflict, LOCKS)
        segments.append({"start": start, "end": end, "dims": {d: dims[d] for d in lib.DIMS if d in dims}, "effect": effect, "params": params, **({"rules": mine} if mine else {})})

    _checks(root, sel, tl, segments, asset, conflict)
    used = sorted({r["asset"] for s in segments for r in s["dims"].values() if r["asset"]} | {s["effect"]["asset"] for s in segments if s["effect"]})
    body = {"segments": segments, "locks": sel["locks"], "assets": {r: _cache.hash_payload(asset(r) and pure[r]) for r in used}, "fps": tl["fps"], **({"exclude": sel["exclude"]} if sel.get("exclude") else {})}
    return {"selection": sel, "timeline": tl, "segments": segments, "conflicts": conflicts, "blocked": any(c["block"] for c in conflicts),
            "used": [{"ref": r, "id": asset(r)["id"], "name": asset(r)["name"], "kind": asset(r)["kind"], "specified": bool((asset(r).get("spec") or {}).get("core"))} for r in used],
            "sha": _cache.hash_payload(body)}


def _checks(root: Path, sel, tl, segments, asset, conflict) -> None:
    from tools import look_recommend as rec
    facets = rec.facets(root)
    smp = lib.samples(root)
    fps = tl["fps"]
    for s in segments:
        fx = s["effect"]
        if not fx:
            continue
        a = asset(fx["asset"])
        spec = a.get("spec") or {}
        need = (spec.get("timing") or {}).get("minSec")
        sec = (fx["end"] - fx["start"]) / fps if fx["end"] is not None else None
        if need and sec is not None and fx["level"] == "range" and sec < need:
            conflict("EFFECT_SHORT", False, f"「{a['name']}」只有 {sec:.1f} 秒，读完至少要 {need} 秒", f"把范围放宽到 {need} 秒以上", start=fx["start"], end=fx["end"])
        if fx["level"] == "project":
            conflict("EFFECT_WIDE", False, f"「{a['name']}」会用在整部作品的每一处", "通常指定到一个镜头或一段时间更有效")
        if a["id"] not in smp:
            conflict("NO_MODULE", False, f"「{a['name']}」还没有可直接调用的动效模块，需要 Agent 按描述制作", "先做一小段试拍再定")
    mains = {r["asset"] for s in segments for r in s["dims"].values() if r["how"] == "style"}
    lends = {(r["asset"], d) for s in segments for d, r in s["dims"].items() if r["how"] == "borrow"}
    for m in mains:
        fm = facets.get(m.split("@")[0]) or {}
        for ref, d in sorted(lends):
            fb = facets.get(ref.split("@")[0]) or {}
            if d in ("motion", "rhythm", "camera") and abs(fm.get("energy", 2) - fb.get("energy", 2)) >= 2:
                conflict("ENERGY", False, f"「{asset(m)['name']}」与借来的「{asset(ref)['name']}」快慢相差很大", f"只借{lib.DIMS[d]}里的一个动作，或换一个节奏接近的来源")
            if d in ("layout", "type") and abs(fm.get("density", 2) - fb.get("density", 2)) >= 2:
                conflict("DENSITY", False, f"「{asset(m)['name']}」与「{asset(ref)['name']}」的信息疏密相反", "先定一镜放多少字，再决定用谁的版式")
    # 同一风格的动效与其“禁止项”直接冲突
    for s in segments:
        fx = s["effect"]
        if not fx:
            continue
        concepts = rec.asset_concepts(asset(fx["asset"]))
        for m in {r["asset"] for r in s["dims"].values() if r["asset"] and r["how"] == "style"}:
            for word in (asset(m).get("spec") or {}).get("avoid") or []:
                hit = concepts & rec.concepts_in(word)
                if hit:
                    conflict("STYLE_AVOIDS", False, f"「{asset(m)['name']}」明确避免：{word}", f"换掉「{asset(fx['asset'])['name']}」，或只在不用这个风格的镜头里使用", start=s["start"], end=s["end"])
    _trait_checks(segments, asset, facets, mains, lends, conflict)
    for ref in sorted({r["asset"] for s in segments for r in s["dims"].values() if r["asset"]}):
        if not (asset(ref).get("spec") or {}).get("dims"):
            conflict("THIN_SPEC", False, f"「{asset(ref)['name']}」目前只有一句话描述", "可以用，但细节由 Agent 自行判断，建议先出小样")


OPPOSITE = [{"in", "out"}, {"left", "right"}, {"up", "down"}, {"radial", "converge"}]


def _trait_checks(segments, asset, facets, mains, lends, conflict) -> None:
    """按拆解出的运动方向、空间、重心、明暗、速度找冲突。都是提醒，不替用户决定。"""
    from tools.look_library import TRAITS
    tr = lambda ref: (asset(ref).get("spec") or {}).get("traits") or {}
    word = lambda k, v: TRAITS[k].get(v, v)
    pairs = [(m, ref, d) for m in mains for ref, d in sorted(lends)] + [(r["asset"], s["effect"]["asset"], "effect") for s in segments if s["effect"] for r in s["dims"].values() if r["how"] == "style"]
    for m, o, d in dict.fromkeys(pairs):
        a, b = tr(m), tr(o)
        if not a or not b:
            continue
        x, y = f"「{asset(m)['name']}」", f"「{asset(o)['name']}」"
        if d in ("motion", "camera", "effect", "transition") and {a.get("dir"), b.get("dir")} in OPPOSITE:
            conflict("DIR", False, f"{x}{word('dir', a['dir'])}，{y}{word('dir', b['dir'])}，同时出现会互相抵消", "两个动作前后错开，或把其中一个改成同向")
        if d in ("camera", "motion", "effect", "material") and {a.get("space"), b.get("space")} == {"flat", "deep"}:
            conflict("SPACE", False, f"{x}是{word('space', a['space'])}，{y}是{word('space', b['space'])}，空间关系对不上", "统一成一种空间：把纵深动作改写成缩放和平移，或给整个画面建立透视")
        if d in ("layout", "camera", "effect") and a.get("focus") != b.get("focus") and "full" in (a.get("focus"), b.get("focus")) and "split" in (a.get("focus"), b.get("focus")):
            conflict("FOCUS", False, f"{x}的重心{word('focus', a['focus'])}，{y}的重心{word('focus', b['focus'])}", "先定主画面放在哪里，再让另一方避让")
        if d in ("color", "material") and {a.get("tone"), b.get("tone")} == {"light", "dark"}:
            conflict("TONE", False, f"{x}是{word('tone', a['tone'])}，{y}是{word('tone', b['tone'])}，直接混用会让文字看不清", "以一方的底色为准，只取另一方的强调色，并重查文字对比度")
        if d in ("motion", "rhythm", "effect") and {a.get("tempo"), b.get("tempo")} == {"slow", "fast"}:
            conflict("TEMPO", False, f"{x}偏慢，{y}偏快", "快动作只放在重音处，前后留出静止")
    for s in segments:
        fx = s["effect"]
        dense = max([(facets.get(r["asset"].split("@")[0]) or {}).get("density", 1) for r in s["dims"].values() if r["asset"] and r["how"] == "style"], default=1)
        if fx and dense == 3 and tr(fx["asset"]).get("focus") == "full":
            conflict("READ", False, f"画面信息已经很密，「{asset(fx['asset'])['name']}」又铺满全画面，文字来不及读", "动作期间隐去次要信息，停稳后再出现")


def diff(before: dict[str, Any] | None, after: dict[str, Any]) -> dict[str, list[str]]:
    """应用前给用户看的三栏：会改什么、保留什么、新加什么动效。"""
    old = {}
    for s in (before or {}).get("segments") or []:
        for d, r in s["dims"].items():
            old.setdefault(d, []).append((s["start"], s["end"], r["asset"]))
    changed: dict[tuple[str, str], list[str]] = {}  # (来源, 范围) → 维度，同一来源并成一行
    keep = []
    fps = after["timeline"]["fps"]
    whole = after["timeline"]["total"]

    def where(s):
        if s["start"] == 0 and s["end"] in (None, whole):
            return "整部作品"
        return f"{s['start'] / fps:.1f}–{s['end'] / fps:.1f} 秒" if s["end"] else f"{s['start'] / fps:.1f} 秒以后"
    lent_dims, free = {d for s in after["segments"] for r in s.get("rules") or [] for i in r["items"] for d in i["dims"]}, []
    for d, name in lib.DIMS.items():
        parts = {}
        for s in after["segments"]:
            r = s["dims"].get(d)
            if r and r["asset"]:
                parts.setdefault(r["asset"], []).append(where(s))
            elif r:
                parts.setdefault(None, []).append(where(s))
        for ref, spans in parts.items():
            if ref is None:
                keep.append(f"{name}：保持作品现有设置")
            elif {x[2] for x in old.get(d, [])} == {ref} and len(parts) == 1:
                keep.append(f"{name}：继续用「{_name(after, ref)}」")
            else:
                span = "整部作品" if len(parts) == 1 else "、".join(spans)
                changed.setdefault((_name(after, ref), span), []).append(name)
        if not parts and d not in lent_dims:
            free.append(name)
    fx = [f"「{_name(after, s['effect']['asset'])}」（{where(s)}）" for s in after["segments"] if s["effect"]]
    keep += [f"{LOCKS[k['dim']]}：已锁定" for k in after["selection"]["locks"] if k["dim"] not in lib.DIMS]
    change = [f"{'、'.join(names)} → 「{src}」（{span}）" for (src, span), names in changed.items()]
    lent: dict[str, list[str]] = {}
    for s in after["segments"]:
        for r in s.get("rules") or []:
            lent.setdefault(f"「{r['name']}」：{'；'.join(i['keep'].rstrip('。') for i in r['items'])}" + ("（来源已失效，按存下的原文）" if r.get("gone") else ""), []).append(where(s))
    change += [f"{text}（{'整部作品' if len(at) == len(after['segments']) else '、'.join(at)}）" for text, at in lent.items()]
    keep += [f"不要：{x}" for x in after["selection"].get("exclude") or []]
    if free:
        keep.append(f"{'、'.join(free)}：没有指定，由 Agent 按内容决定")
    return {"change": change, "keep": keep, "effects": list(dict.fromkeys(fx)), "drop": _dropped(before, after)}


def _dropped(before: dict[str, Any] | None, after: dict[str, Any]) -> list[str]:
    """原来有、这次之后不再用的。替换主风格时别让人以为旧的还在。"""
    def has(res):
        out = {u["name"]: "动效" if u["kind"] == "effect" else "" for u in res["used"]}
        return out | {r["name"]: "单独借用的" for s in res["segments"] for r in s.get("rules") or []}
    left = has(after)
    return [f"{kind}「{name}」" for name, kind in (has(before) if before else {}).items() if name not in left]


def _say_params(root: Path, seg: dict[str, Any]) -> str:
    """参数写成人能读懂的名称；认不出的原样给出。"""
    from tools import look_prompts
    known: dict[str, dict[str, Any]] = {}
    for ref in {seg["effect"]["asset"] if seg["effect"] else "", *[r["asset"] for r in seg["dims"].values() if r["how"] == "style"]} - {"", None}:
        m = look_prompts.subject(root, ref.split("@")[0], int(ref.split("@")[1]))["manifest"] or {}
        known |= {p["key"]: p for p in m.get("params") or []}
    rows = []
    for k, v in seg["params"].items():
        p = known.get(k)
        rows.append(f"时长 {v} 秒" if k == "_duration" else f"画幅 {v}" if k == "_aspect" else f"{p['label']} = {p['options'].get(v, v) if p['type'] == 'choice' else v}" if p else f"{k} = {json.dumps(v, ensure_ascii=False)}")
    return "；".join(rows)


def _name(res: dict[str, Any], ref: str) -> str:
    return next((u["name"] for u in res["used"] if u["ref"] == ref), ref)


# ---------------------------------------------------------------- 项目里的选择：修订、撤销、恢复

def _dir(project: Path) -> Path:
    d = Path(project) / "review" / "look"
    if d.resolve() != Path(project).resolve() / "review" / "look":
        raise LookError("INVALID_PATH", "选择文件位置异常")
    return d


def _head(project: Path) -> dict[str, Any]:
    return lib.read_json(_dir(project) / "head.json", {"revision": 0, "redo": []})


def current(project: Path) -> dict[str, Any] | None:
    n = _head(project)["revision"]
    return lib.read_json(_dir(project) / f"r{n:03}.json") if n else None


def history(project: Path) -> list[dict[str, Any]]:
    rows = [lib.read_json(p) for p in sorted(_dir(project).glob("r*.json"))]
    return [{k: r.get(k) for k in ("revision", "parent", "at", "by", "note", "sha")} for r in rows if r]


def updates(root: Path, sel: dict[str, Any] | None) -> list[dict[str, Any]]:
    """选择里哪些来源后来有了新版。只告诉用户，不自动换。"""
    out: dict[str, dict[str, Any]] = {}
    for e in (sel or {}).get("entries") or []:
        for ref in filter(None, [e.get("style"), e.get("effect"), *[b["asset"] for b in e.get("borrow") or []]]):
            aid, _, rev = ref.partition("@")
            a = lib.get(root, aid)
            if rev and a["revision"] > int(rev):
                out[ref] = {"ref": ref, "to": f"{aid}@{a['revision']}", "name": a["name"], "now": f"第 {rev} 版", "latest": f"第 {a['revision']} 版"}
        for r in e.get("rules") or []:
            if to := look_rules.newest(root, r["ref"]):
                say = (lambda x: f"目录 {x} 版") if r["kind"] == "entry" else (lambda x: f"第 {x} 版")
                out[r["ref"]] = {"ref": r["ref"], "to": to, "name": r["name"], "now": say(r["ref"].split("@")[1]), "latest": say(to.split("@")[1])}
    return list(out.values())


def needs(res: dict[str, Any]) -> list[str]:
    """用到这些做法之前手上要先有的材料。"""
    return list(dict.fromkeys(f"「{r['name']}」要用到{r['needs']}" for s in res["segments"] for r in s.get("rules") or [] if r.get("needs")))


def state(root: Path, project: Path) -> dict[str, Any]:
    head, cur = _head(project), current(project)
    out = {"revision": head["revision"], "canUndo": bool(head["revision"]), "canRedo": bool(head["redo"]), "history": history(project),
           "timeline": timeline(project), "acks": acks(project)}
    if cur:
        try:
            out["resolved"] = resolve(root, project, cur["selection"])
            out["stale"] = out["resolved"]["sha"] != cur["sha"]
        except LookError as exc:  # 分镜改过，原来的镜头不存在了
            out["error"] = exc.message
        out["selection"] = cur["selection"]
        out["updates"] = updates(root, cur["selection"])
    return out


def _writable(project: Path) -> None:
    from tools import workbench_api as api
    try:
        api._ensure_writable(project)
    except api.WorkbenchError as exc:
        raise LookError(exc.code, str(exc), exc.status) from exc


def _receipt(project: Path, request_key: str, raw: Any) -> bool:
    """同一次提交重发（断网重试、连点两下）只算一次。同一个键却换了内容，说明客户端搞混了，拒绝。"""
    if not request_key:
        return False
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,80}", request_key):
        raise LookError("INVALID_PARAM", "请求键格式不对")
    for f in _dir(project).glob("r*.json"):
        old = lib.read_json(f, {}) or {}
        if old.get("requestKey") == request_key:
            if old.get("requestSha") != _cache.hash_payload(raw):
                raise LookError("KEY_CONFLICT", "这次提交和之前同一次的内容不一样，请重新打开再试", 409)
            return True
    return False


def apply(root: Path, project: Path, raw: Any, *, base_revision: int, by: str = "user", request_key: str = "") -> dict[str, Any]:
    from tools import look_review, workbench_feedback
    _writable(project)
    with workbench_feedback.project_lock(project):
        if _receipt(project, request_key, raw):
            return state(root, project)
        head = _head(project)
        if head["revision"] != base_revision:
            raise LookError("REVISION_CONFLICT", "这部作品的风格选择刚被改过，请重新打开后核对", 409)
        res = resolve(root, project, raw)
        if res["blocked"]:
            raise LookError("LOOK_CONFLICT", "还有冲突没解决：" + "；".join(c["message"] for c in res["conflicts"] if c["block"]), 409, res["conflicts"])
        n = 1 + max([int(p.stem[1:]) for p in _dir(project).glob("r*.json")], default=0)
        _cache._atomic_write_json(_dir(project) / f"r{n:03}.json", {
            "revision": n, "parent": head["revision"], "at": lib.now(), "by": by, "note": res["selection"]["note"],
            "selection": res["selection"], "sha": res["sha"], "baseline": look_review.baseline(project), **({"requestKey": request_key, "requestSha": _cache.hash_payload(raw)} if request_key else {})})
        _cache._atomic_write_json(_dir(project) / "head.json", {"revision": n, "redo": []})
    for u in res["used"]:
        lib.mark(root, used=u["id"])
    return state(root, project)


def step(root: Path, project: Path, direction: str, *, base_revision: int) -> dict[str, Any]:
    from tools import workbench_feedback
    _writable(project)
    with workbench_feedback.project_lock(project):
        head = _head(project)
        if head["revision"] != base_revision:
            raise LookError("REVISION_CONFLICT", "这部作品的风格选择刚被改过，请重新打开后核对", 409)
        if direction == "undo":
            cur = current(project)
            if not cur:
                raise LookError("NOTHING_TO_UNDO", "没有可撤销的选择", 409)
            new = {"revision": cur["parent"], "redo": [head["revision"], *head["redo"]]}
        elif direction == "redo":
            if not head["redo"]:
                raise LookError("NOTHING_TO_REDO", "没有可恢复的选择", 409)
            new = {"revision": head["redo"][0], "redo": head["redo"][1:]}
        else:
            raise LookError("INVALID_PARAM", "只能撤销或恢复")
        _cache._atomic_write_json(_dir(project) / "head.json", new)
    return state(root, project)


# ---------------------------------------------------------------- 上下文

def _frames(fps: int, a: int, b: int | None) -> str:
    return f"{a / fps:.2f}–{b / fps:.2f} 秒（第 {a}–{b} 帧，不含末帧）" if b is not None else f"{a / fps:.2f} 秒起到片尾"


def _phases(a: dict[str, Any], start: int, end: int | None, fps: int) -> list[str]:
    spec = a.get("spec") or {}
    rows = spec.get("phases") or []
    length = (end - start) if end is not None else round((spec.get("timing") or {}).get("defaultSec", 3) * fps)
    out = []
    for p in rows:
        x, y = start + round(p["from"] * length), start + round(p["to"] * length)
        out.append(f"{x / fps:.2f}–{y / fps:.2f} 秒（第 {x}–{y} 帧）：{p['action']}" + (f"。触发：{p['trigger']}" if p.get("trigger") else ""))
    return out


def _brief(root: Path, project: Path | None) -> dict[str, Any]:
    if project is None:
        return {}
    cfg = lib.read_json(project / "project.json", {}) or {}
    script = ""
    for rel in ("inputs/script.txt", "script.txt"):
        if (project / rel).is_file():
            script = (project / rel).read_text(encoding="utf-8").strip()
            break
    from tools import tasks
    task = next((t for t in reversed(tasks.list_tasks(root)) if t.get("projectId") == project.name), None) or {}
    d = cfg.get("delivery") or {}
    return {"title": cfg.get("title") or project.name, "purpose": task.get("purpose") or "", "ask": task.get("brief") or "", "script": script,
            "size": f"{d.get('width', '?')}×{d.get('height', '?')}，{d.get('fps', 30)} 帧/秒", "engine": cfg.get("engine") or "hyperframes"}


def context(root: Path, project: Path | None, raw: Any = None, *, external: bool = False, content: str = "", output: str = "") -> dict[str, Any]:
    """组装给 Agent 的创作指令。external=True 时展开全部编号、附动效源码，不写任何本机路径。"""
    cur = None
    if raw is None:
        cur = current(project) if project else None
        if not cur:
            raise LookError("NO_LOOK", "这部作品还没有选风格", 404)
        raw = cur["selection"]
    res = resolve(root, project, raw)
    tl, fps = res["timeline"], res["timeline"]["fps"]
    info = _brief(root, project)
    assets = {u["ref"]: filled(root, lib.get(root, u["id"], int(u["ref"].split("@")[1])), _params_for(res["selection"], u["ref"])) for u in res["used"]}
    smp = lib.samples(root)
    tag = (lambda ref: f"「{assets[ref]['name']}」") if external else (lambda ref: f"{ref}「{assets[ref]['name']}」")
    mains = list(dict.fromkeys(r["asset"] for s in res["segments"] for r in s["dims"].values() if r["how"] == "style"))
    effects = list(dict.fromkeys(s["effect"]["asset"] for s in res["segments"] if s["effect"]))
    order = [*mains, *[r for r in assets if r not in mains and r not in effects], *effects]
    L: list[str] = ["# 视觉创作指令" + ("" if external else f"（选择第 {cur['revision']} 版 · 校验 {res['sha'][7:19]}）" if cur else f"（未保存的预览 · 校验 {res['sha'][7:19]}）")]

    L += ["", "## 1. 表达目标与叙事"]
    if info.get("title"):
        L.append(f"- 作品：{info['title']}")
    for k, v in (("用途", info.get("purpose")), ("画幅", output or info.get("size")), ("需求", _clip(info.get("ask"), 300)), ("脚本", _clip(content or info.get("script"), 900))):
        if v:
            L.append(f"- {k}：{v}")
    for ref in order:
        if st := (assets[ref].get("spec") or {}).get("strategy"):
            L.append(f"- 叙事策略（来自{tag(ref)}）：{st}")
    L.append("- 先读懂内容再套用下面的规则。继承设计原则，不复制参考画面，也不让每个镜头长得一样。")

    L += ["", "## 2. 继承的风格特征"]
    for ref in mains:
        a = assets[ref]
        L.append(f"- 主风格{tag(ref)}：{a.get('visual') or lib.line(a)}")
        L += [f"  - 不能丢：{x}" for x in (a.get("spec") or {}).get("core") or []]
    lend: dict[str, list[str]] = {}
    for s in res["segments"]:
        for d, r in s["dims"].items():
            if r["how"] in ("borrow", "lock"):
                lend.setdefault(r["asset"], [])
                if lib.DIMS[d] not in lend[r["asset"]]:
                    lend[r["asset"]].append(lib.DIMS[d])
    for ref, ds in lend.items():
        L.append(f"- 只从{tag(ref)}借用：{'、'.join(ds)}。它的其他特征不要带进来。")

    L += ["", "## 3. 各维度的要求"]
    whole = len(res["segments"]) == 1
    seen: dict[str, str] = {}
    for s in res["segments"]:
        rows = []
        for d, r in s["dims"].items():
            line = f"- {lib.DIMS[d]}：{r['rule']}" + (f"（来自{tag(r['asset'])}；依据：{r['basis']}）" if r["asset"] else "（锁定）")
            if seen.get(d) != line:
                rows.append(line)
                seen[d] = line
        if rows:
            if not whole:
                L.append(f"### {_frames(fps, s['start'], s['end'])}")
            L += rows
        if s["params"]:
            L.append(f"- 指定参数：{_say_params(root, s)}")

    lent: dict[str, dict[str, Any]] = {}
    for s in res["segments"]:
        for r in s.get("rules") or []:
            row = lent.setdefault(look_rules.key(r), {"r": r, "at": []})
            if row["at"] and row["at"][-1][1] == s["start"]:
                row["at"][-1] = (row["at"][-1][0], s["end"])
            else:
                row["at"].append((s["start"], s["end"]))
    if lent:
        L += ["", "### 单独借用的规则", "只照下面写到的做，不要带进来源作品的主体、文字、颜色或没提到的特征。和主风格不一致时以这里为准。"]
    for x in lent.values():
        r, at = x["r"], "；".join("整部作品" if a == 0 and b in (None, tl["total"]) else _frames(fps, a, b) for a, b in x["at"])
        L.append(f"- 「{r['name']}」" + ("" if external else f"（{r['ref']}；{r['basis']}{'；来源已失效，以这里的原文为准' if r.get('gone') else ''}）") + f"，作用于{at if at == '整部作品' else ' ' + at}")
        for i in r["items"]:
            L.append(f"  - 必须做到：{i['keep']}")
            L += [f"  - 可以换：{'、'.join(i['replace'])}"] if i["replace"] else []
            L += [f"  - 出现这种情况就是没做到：{i['failure']}"] if i["failure"] else []
        if r.get("needs"):
            L.append(f"  - 动手前先确认手上有：{r['needs']}。没有就停下来告诉用户缺什么，不编造，也不用别的画面冒充。")
            L += [f"  - 换题自查：{i['check']}"] if i["check"] else []
    if lent and any(at != (0, tl["total"]) and at != (0, None) for x in lent.values() for at in x["at"]):
        L.append("- 上面写了时间的规则，只在那段时间内生效，前后画面不得因此改变。")

    L += ["", "## 4. 动作时间表"]
    done = set()
    for s in res["segments"]:
        fx = s["effect"]
        if fx and (fx["asset"], fx["start"]) not in done:
            done.add((fx["asset"], fx["start"]))
            a = assets[fx["asset"]]
            L.append(f"- 动效{tag(fx['asset'])}，作用于 {_frames(fps, fx['start'], fx['end'])}")
            L.append(f"  - 动作：{a['action']}。约束：{a.get('constraint', '无')}。")
            L += [f"  - {x}" for x in _phases(a, fx["start"], fx["end"], fps)]
            L.append("  - 这段时间以外的画面不得因此改变。")
    for ref in mains:
        sp = assets[ref].get("spec") or {}
        if sp.get("phases"):
            sec = (sp.get("timing") or {}).get("defaultSec", 8)
            L.append(f"- {tag(ref)}单镜参考节奏（以 {sec} 秒为例，按实际镜长等比调整，口播停顿优先）：")
            L += [f"  - {x}" for x in _phases(assets[ref], 0, round(sec * fps), fps)]
    if tl["scenes"]:
        L.append("- 当前分镜：")
        L += [f"  - 第 {sc['n']} 幕 {_frames(fps, sc['start'], sc['end'])}：{_clip(sc['text'], 80)}" for sc in tl["scenes"][:24]]
    if L[-1] == "## 4. 动作时间表":
        lent = any("motion" in i["dims"] for s in res["segments"] for r in s.get("rules") or [] for i in r["items"])
        L.append(f"- {'动作按上面借用的规则做' if lent else '没有指定动效'}。按口播重音安排动作，每个镜头只设一个主要变化。")

    L += ["", "## 5. 必须遵守与禁止"]
    for k in res["selection"]["locks"]:
        L.append(f"- 锁定{LOCKS[k['dim']]}：{k.get('note') or '保持原样，不得改动'}")
    for ref in order:
        L += [f"- 禁止：{x}" for x in (assets[ref].get("spec") or {}).get("avoid") or []]
        if assets[ref]["kind"] == "effect" and assets[ref].get("constraint"):
            L.append(f"- 动效约束：{assets[ref]['constraint']}")
    for word in res["selection"].get("exclude") or []:
        L.append(f"- 不要出现：{word}" + ("" if look_rules.checkable(word) else "（程序认不出这一项，交付前请自己逐镜检查）"))
    if res["selection"]["note"]:
        L.append(f"- 用户补充：{res['selection']['note']}")
    L += ["- 不编造引文、数据、出处和品牌。没有依据的内容标明“示意”。"]
    for c in res["conflicts"]:
        if not c["block"]:
            L.append(f"- 注意：{c['message']}。{c['fix']}。")

    L += ["", "## 6. 可以自主发挥"]
    free = [x for ref in order for x in (assets[ref].get("spec") or {}).get("free") or []]
    adapt = [x for ref in order for x in (assets[ref].get("spec") or {}).get("adaptable") or []]
    L += [f"- {x}" for x in free] + [f"- 可按内容调整：{x}" for x in adapt]
    open_dims = [n for d, n in lib.DIMS.items() if not any(d in s["dims"] for s in res["segments"])]
    if open_dims:
        L.append(f"- 没有指定的维度由你决定：{'、'.join(open_dims)}")

    L += ["", "## 7. 实现参考与降级"]
    for ref in order:
        a = assets[ref]
        if a.get("tech"):
            L.append(f"- {tag(ref)}可用技术：{'、'.join(a['tech'])}（候选，按环境选依赖最少的）")
        m = smp.get(a["id"])
        if m:
            L.append(f"- {tag(ref)}已有可运行实现，用到：{'、'.join(m.get('tech') or [])}。画面只由时间决定，可逐帧导出。"
                     + ("" if external else f"源码 `library/samples/{a['id']}/`"))
        L += [f"- 做不到的：{x}" for x in (a.get("spec") or {}).get("limits") or []]
    L.append("- 某项做不到时，保留动作的先后和因果，用位移、裁切或硬切代替，并说明换了什么。")
    codes = {}
    for ref in effects:
        f = lib.base(root) / "samples" / assets[ref]["id"] / "effect.js"
        if f.is_file():
            codes[ref] = f.read_text(encoding="utf-8")
            if not external:
                L.append(f"- 取用动效模块：调用 `look.install` 复制到作品的 `assets/look/`，用法见 `library/samples/{assets[ref]['id']}/effect.js` 开头。")

    L += ["", "## 8. 验收标准", "可以直接核对："]
    checks = [x for ref in order for x in (assets[ref].get("spec") or {}).get("checks") or []]
    L += [f"- [ ] {x}" for x in checks] + ["- [ ] 跳到任意一帧，画面与顺序播放时相同", "- [ ] 文字没有被裁切或重叠"]
    if effects:
        L.append("- [ ] 动效区间以外的画面没有变化")
    L.append("需要人看片判断：")
    L += [f"- [ ] {x}" for x in [x for ref in order for x in (assets[ref].get("spec") or {}).get("judge") or []] or ["风格是否服务于内容，而不是抢戏"]]
    if external and codes:
        L += ["", "## 9. 动效参考代码", "依赖的小工具（缓动、取位置）见末尾运行时。可改写到你的框架里，保留动作顺序和时间比例。"]
        for ref, code in codes.items():
            L += [f"### {assets[ref]['name']}", "```js", code.rstrip(), "```"]
        L += ["### 运行时", "```js", (lib.base(root) / "samples/_runtime/runtime.js").read_text(encoding="utf-8").rstrip(), "```"]
    if not external:
        L += ["", f"读完后调用 `look.ack`，contextSha 填 `{res['sha']}`，说明你准备怎么用。"]
    return {"text": "\n".join(L), "sha": res["sha"], "revision": cur["revision"] if cur else None, "assets": [u["ref"] for u in res["used"]],
            "conflicts": res["conflicts"], "blocked": res["blocked"], "segments": res["segments"], "external": external}


def _clip(text: Any, n: int) -> str:
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text if len(text) <= n else text[: n - 1] + "…"


# ---------------------------------------------------------------- 读取回执与动效安装

def acks(project: Path) -> list[dict[str, Any]]:
    return lib.read_json(_dir(project) / "acks.json", []) or []


def ack(root: Path, project: Path, sha: str, note: str, *, by: str = "agent") -> dict[str, Any]:
    """Agent 读过上下文的回执。摘要对不上说明读的是旧选择，拒收。"""
    from tools import workbench_feedback
    ctx = context(root, project)
    if sha != ctx["sha"]:
        raise LookError("CONTEXT_STALE", "风格选择已经变化，请重新读取 look.context", 409)
    if not str(note or "").strip():
        raise LookError("INVALID_PARAM", "请写一句准备怎么用这些要求")
    with workbench_feedback.project_lock(project):
        row = {"at": lib.now(), "by": by, "revision": ctx["revision"], "sha": sha, "assets": ctx["assets"], "note": str(note).strip()[:400]}
        _cache._atomic_write_json(_dir(project) / "acks.json", [*acks(project), row])
    return row


def export_stamp(project: Path) -> dict[str, Any] | None:
    """写进导出记录：这一版成片做的时候，用的是哪一版选择、Agent 有没有确认读过。"""
    cur = current(project)
    if not cur:
        return None
    read = [a for a in acks(project) if a["sha"] == cur["sha"]]
    return {"revision": cur["revision"], "sha": cur["sha"], "acknowledged": bool(read)}


def note_export(project: Path, version: str) -> None:
    """Agent 读过要求并真的导出了成片，才给用到的资产记一条“Agent 已验证”的证据。"""
    stamp, root = export_stamp(project), Path(project).resolve().parents[1]
    if not stamp or not stamp["acknowledged"]:
        return
    for ref in next(a for a in reversed(acks(project)) if a["sha"] == stamp["sha"])["assets"]:
        lib.add_evidence(root, ref.split("@")[0], {"type": "agent", "project": Path(project).name, "version": version, "contextSha": stamp["sha"], "asset": ref})


def install(root: Path, project: Path, effect_id: str) -> dict[str, Any]:
    """把动效模块复制进作品的 assets/look/（计入渲染指纹），与库里的后续更新脱钩。"""
    _writable(project)
    m = lib.samples(root).get(effect_id) or {}
    src = lib.base(root) / "samples"
    if not m.get("effect") or not (src / effect_id / "effect.js").is_file():
        raise LookError("NO_MODULE", f"{effect_id} 还没有可直接调用的动效模块", 404)
    out = Path(project) / "assets" / "look"
    out.mkdir(parents=True, exist_ok=True)
    files = []
    for rel, name in (("_runtime/runtime.js", "runtime.js"), *[(f"{x}/effect.js", f"{x}.js") for x in m.get("uses") or [effect_id]]):
        (out / name).write_bytes((src / rel).read_bytes())
        files.append(f"assets/look/{name}")
    if m.get("vendor"):
        from tools.look_samples import VENDOR
        for v in m["vendor"]:
            (out / f"{v}.js").write_bytes((lib.ROOT / VENDOR[v]).read_bytes())
            files.insert(0, f"assets/look/{v}.js")
    _cache._atomic_write_json(out / f"{effect_id}.json", {"id": effect_id, "sampleSha": lib.sample_sha(root, effect_id), "at": lib.now(), "files": files})
    return {"files": files, "usage": "页面里按顺序引入这些脚本（没有 #look-config 时运行时不会自动启动），再调用 AVSLook.effects." + effect_id + ".create({...})，在 seekTo(t) 里调用返回值的 seek(t - 起点秒数)；页面准备好后设 window.__ready = true（须是布尔值，不能是 Promise）。"}


# ---------------------------------------------------------------- 配方

def recipes(root: Path) -> list[dict[str, Any]]:
    out = []
    for d in sorted((lib.base(root) / "recipes").glob("R*")):
        files = sorted(d.glob("r*.json"))
        if files:
            out.append(lib.read_json(files[-1]))
    return out


def _design_params(root: Path, e: dict[str, Any]) -> dict[str, Any]:
    """配方只留设计参数。文案、图片、声音属于原来那部作品，不带走。"""
    from tools import look_prompts
    known: dict[str, str] = {"_duration": "number", "_aspect": "choice"}
    for ref in filter(None, (e.get("style"), e.get("effect"))):
        aid, _, rev = str(ref).partition("@")
        known |= {p["key"]: p["type"] for p in (look_prompts.subject(root, aid, int(rev) if rev else None)["manifest"] or {}).get("params") or []}
    return {k: v for k, v in e["params"].items() if known.get(k) not in (None, "text", "image", "audio", "list")}


def save_recipe(root: Path, name: str, raw: Any, *, note: str = "", recipe_id: str | None = None, by: str = "user", project: Path | None = None) -> dict[str, Any]:
    """配方保存组合关系，不带某部作品的镜头和帧号；带入作品时再指定范围。"""
    if not str(name or "").strip():
        raise LookError("INVALID_FIELD", "给配方起个名字")
    merged: dict[str, Any] = {"entries": [], "locks": [{k: v for k, v in x.items() if k != "note"} for x in (raw or {}).get("locks") or []], "note": "", "exclude": (raw or {}).get("exclude") or []}
    for e in (raw or {}).get("entries") or []:
        merged["entries"].append({k: v for k, v in e.items() if k in ("style", "borrow", "effect", "params", "rules")})
    # 不同范围的条目去掉范围后可能相互冲突，用同一套规则检查
    main = [e for e in merged["entries"] if e.get("style")][:1]
    fx = [{"effect": e["effect"], **({"params": e["params"]} if e.get("params") else {})} for e in merged["entries"] if e.get("effect") and e not in main]
    borrow = [b for e in merged["entries"] if e not in main for b in e.get("borrow") or []]
    one = {**(main[0] if main else {})}
    if borrow:
        one["borrow"] = [*(one.get("borrow") or []), *borrow]
    if fx and not one.get("effect"):
        one |= fx[0]
    if rules := [r for e in merged["entries"] for r in e.get("rules") or []]:
        one["rules"] = rules
    if one.get("params") and not (kept := _design_params(root, one)):
        one.pop("params")
    elif one.get("params"):
        one["params"] = kept
    known = _known(root, project)
    sel = normalize(root, None, {**merged, "entries": [one] if one else []}, known)
    res = resolve(root, None, sel, known)
    if res["blocked"]:
        raise LookError("LOOK_CONFLICT", "；".join(c["message"] for c in res["conflicts"] if c["block"]), 409)
    with lib.lock(root):
        folder = lib.base(root) / "recipes"
        rid = recipe_id or f"R{1 + max([int(p.name[1:]) for p in folder.glob('R*')], default=0):03}"
        if not re.fullmatch(r"R\d{3,5}", rid):
            raise LookError("INVALID_ID", "配方编号无效")
        n = 1 + max([int(p.stem[1:]) for p in (folder / rid).glob("r*.json")], default=0)
        row = {"id": rid, "revision": n, "name": str(name).strip()[:40], "note": note[:300], "by": by, "at": lib.now(),
               "selection": {**sel, "entries": [{k: v for k, v in e.items() if k not in ("id", "scope")} for e in sel["entries"]]}, "sha": res["sha"]}
        _cache._atomic_write_json(folder / rid / f"r{n:03}.json", row)
    return row
