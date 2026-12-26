"""试做与核对（S34，PRD §6.2）。

一条规则能不能用，只看照着它做出来的东西。每次试做单独存一份，重试另起一份，旧的不改。
结论按「规则原文 × 工具与版本 × 用途」归组：规则改了字、换了工具或换了用途，都从「未试做」重新开始。
AI 核对的结论单独标明，只有用户自己看过的才会变成「已验证」。
"""
from __future__ import annotations

import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from tools import _cache, look_catalog as cat, look_library as lib, look_rules, research as rs

LookError = lib.LookError
KINDS = {"same": "原来的题材", "swap": "换了题材"}
RESULTS = {"pass": "做到了", "fail": "没做到", "unsure": "看不出来"}
FAILS = ("构图偏差", "质感偏差", "动作节奏", "内容残留", "工具限制", "其他")
STATES = {"none": "未试做", "review": "待核对", "partial": "部分有效", "fail": "失败", "ok": "已验证"}
VERDICT = {"ok": "全部做到", "partial": "部分做到", "fail": "没有成立"}
INPUTS = {"topic": "题材", "text": "画面文字", "aspect": "画幅", "seconds": "时长"}
TID = re.compile(r"TR-\d{8}-\d{2,4}")
MAX_FILES = 6


def _home(root: Path, owner: str) -> Path:
    return rs.home(root, owner) / "trials"


def _public(root: Path) -> list[dict[str, Any]]:
    """随库提供的试做，由 AI 核对，只读。"""
    return (lib.read_json(lib.base(root) / "catalog/trials.json", {}) or {}).get("items") or []


def _own(root: Path, owner: str) -> list[dict[str, Any]]:
    return [r for f in sorted(_home(root, owner).glob("TR-*.json")) if (r := lib.read_json(f))]


def _all(root: Path, owner: str) -> list[dict[str, Any]]:
    """随库的和自己的。用户看过随库的那条后，结论存在自己这里，以自己的为准。"""
    own = _own(root, owner)
    return [*[r for r in _public(root) if r["id"] not in {x["id"] for x in own}], *own]


# ---------------------------------------------------------------- 试的是哪条规则

def subject(root: Path, ref: str, rules: list[str] | None = None, owner: str = rs.OWNER) -> dict[str, Any]:
    """规则的原文和指纹。指纹只由原文算出，换了版本号但一个字没改，结论照样有效。"""
    m = look_rules.REF.fullmatch(str(ref or ""))
    if not m or m["see"]:
        raise LookError("INVALID_ID", "规则的编号无效")
    row = look_rules.freeze(root, [{"ref": ref, "rules": rules or []}], owner=owner)[0]
    core = [{"id": i["id"], "text": i["keep"].strip()} for i in sorted(row["items"], key=lambda i: i["id"])]
    keep = {"core": [c["text"] for c in core], "exclude": sorted(row["exclude"])}
    return {"base": m["entry"] or m["research"] or m["term"], "ref": row["ref"], "rules": [c["id"] for c in core], "name": row["name"], "core": core, "exclude": row["exclude"], "sha": _cache.hash_payload(keep)}


def tool_key(tool: dict[str, Any]) -> str:
    return " ".join(x for x in (str(tool.get("name") or "").strip().lower(), str(tool.get("version") or "").strip().lower() or "版本未知") if x)


def _checks(sub: dict[str, Any], hard: list[str]) -> list[dict[str, Any]]:
    return [*[{"id": f"c{n}", "kind": "core", "text": c["text"]} for n, c in enumerate(sub["core"], 1)],
            *[{"id": f"x{n}", "kind": "exclude", "text": f"不要{t}"} for n, t in enumerate(sub["exclude"], 1)],
            *[{"id": f"h{n}", "kind": "hard", "text": t} for n, t in enumerate(hard, 1)]]


# ---------------------------------------------------------------- 存一次试做

def _measured(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """画幅和时长以文件为准，不靠填写。"""
    x = next((r for r in rows if r.get("width") and r.get("height")), {})
    ratio = x["width"] / x["height"] if x else 0
    near = min(((abs(ratio - a / b), f"{a}:{b}") for a, b in ((16, 9), (9, 16), (1, 1), (4, 3), (3, 4), (4, 5), (3, 2), (2, 3), (21, 9))), default=(1, "")) if x else (1, "")
    return {"aspect": near[1] if near[0] < 0.03 else f"{x['width']}×{x['height']}" if x else "", "seconds": round((x.get("durationMs") or 0) / 1000, 1)}


def add(root: Path, b: dict[str, Any], owner: str = rs.OWNER, by: str = "user") -> dict[str, Any]:
    key = str(b.get("requestKey") or "")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,80}", key):
        raise LookError("INVALID_INPUT", "缺少请求键，请刷新页面再试")
    sub = subject(root, b.get("ref"), b.get("rules"), owner)
    target, kind = str(b.get("target") or ""), str(b.get("kind") or "")
    tool = {k: str((b.get("tool") or {}).get(k) or "").strip()[:120] for k in ("name", "version", "params", "seed")}
    topic, source = str(b.get("topic") or "").strip()[:200], str(b.get("source") or "").strip()[:200]
    if target not in rs.TARGETS or target == "general":
        raise LookError("INVALID_INPUT", "先选这次做的是图片、视频、代码还是剪辑")
    if kind not in KINDS:
        raise LookError("INVALID_INPUT", "先选这次用的是原来的题材，还是换了题材")
    if not tool["name"]:
        raise LookError("INVALID_INPUT", "写上用了什么工具。同一条规则换个工具，结果可能不一样")
    if not topic:
        raise LookError("INVALID_INPUT", "写一句这次做的是什么内容")
    ask = {k: b.get(k) for k in ("ref", "rules", "target", "kind", "tool", "topic", "text", "files", "retryOf", "hard", "note", "source", "prompt")}
    digest = _cache.hash_payload(ask)
    with rs.lock(root, owner):
        rows = _own(root, owner)
        if old := next((r for r in rows if r["requestKey"] == key), None):
            if old["requestSha"] != digest:
                raise LookError("KEY_CONFLICT", "这次提交和之前同一次的内容不一样，请刷新页面再试", 409)
            return old
        prev = None
        if b.get("retryOf"):
            prev = next((r for r in _all(root, owner) if r["id"] == b["retryOf"]), None)
            if not prev or prev["base"] != sub["base"]:
                raise LookError("NOT_FOUND", "没有找到要重试的那一次", 404)
        plain = re.sub(r"\W+", "", topic).lower()
        if kind == "swap" and any(re.sub(r"\W+", "", r["inputs"]["topic"]).lower() == plain for r in rows if r["base"] == sub["base"] and r["kind"] == "same"):
            raise LookError("SAME_TOPIC", "这个题材前面试过了，不算换题。换一个完全不同的内容再试", 409)
        files = rs._rows(root, [{"uploadId": u} for u in b.get("files") or []][:MAX_FILES + 1], owner)
        if not files:
            raise LookError("INVALID_INPUT", "放上做出来的东西。没有成品就还是“未试做”")
        if len(files) > MAX_FILES:
            raise LookError("INVALID_INPUT", f"一次最多放 {MAX_FILES} 个文件")
        row = {"id": rs._next(_home(root, owner), "TR"), "owner": owner, "by": by, "at": rs.stamp(), "requestKey": key, "requestSha": digest, "base": sub["base"], "ref": sub["ref"], "rules": sub["rules"],
               "sha": sub["sha"], "ruleText": sub["core"], "target": target, "kind": kind, "tool": tool, "inputs": {"topic": topic, "text": str(b.get("text") or "").strip()[:1000], **_measured(files)},
               "source": source, "prompt": str(b.get("prompt") or "").strip()[:8000], "note": str(b.get("note") or "").strip()[:1000], "files": files,
               "retryOf": prev["id"] if prev else "", "attempt": prev["attempt"] + 1 if prev else 1, "checks": _checks(sub, rs.words(b.get("hard"), "这次还必须做到什么")), "review": None, "aiReview": None}
        rs.write(_home(root, owner) / f"{row['id']}.json", row)
    return row


def verdict(checks: list[dict[str, Any]], results: dict[str, str]) -> str:
    """硬条件破一条就是失败；特征一条都没做到也是失败；全做到才算做到。"""
    core = [results[c["id"]] for c in checks if c["kind"] == "core"]
    rest = [results[c["id"]] for c in checks if c["kind"] != "core"]
    if "fail" in rest or all(r == "fail" for r in core):
        return "fail"
    return "ok" if all(r == "pass" for r in [*core, *rest]) else "partial"


def review(root: Path, tid: str, b: dict[str, Any], owner: str = rs.OWNER, by: str = "user") -> dict[str, Any]:
    """逐条核对。改主意可以重新核对，上一次的结论留在记录里。"""
    with rs.lock(root, owner):
        f = _home(root, owner) / f"{tid}.json"
        row = lib.read_json(f) or next(({**r, "owner": owner} for r in _public(root) if r["id"] == tid), None) if TID.fullmatch(str(tid or "")) else None
        if not row:
            raise LookError("NOT_FOUND", "没有找到这次试做", 404)
        res = b.get("results") if isinstance(b.get("results"), dict) else {}
        if left := [c["text"] for c in row["checks"] if res.get(c["id"]) not in RESULTS]:
            raise LookError("INCOMPLETE", f"还有 {len(left)} 条没看：{left[0]}")
        fails = [{"kind": x.get("kind"), "where": str(x.get("where") or "").strip()[:80]} for x in b.get("fails") or [] if isinstance(x, dict)]
        if any(x["kind"] not in FAILS for x in fails):
            raise LookError("INVALID_INPUT", "没有这种失败原因")
        out = verdict(row["checks"], res)
        if out == "fail" and not fails:
            raise LookError("INCOMPLETE", "选一个没成立的原因，下次重试才知道改哪里")
        done = {"by": by, "at": rs.stamp(), "results": {c["id"]: res[c["id"]] for c in row["checks"]}, "fails": fails, "note": str(b.get("note") or "").strip()[:1000], "verdict": out}
        slot = "review" if by == "user" else "aiReview"
        if row[slot]:
            row.setdefault("past", []).append(row[slot])
        row[slot] = done
        rs.write(f, row)
    return row


# ---------------------------------------------------------------- 结论

def state(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """一组试做合起来的结论。重试过的只看最后一次，前面的仍留着。"""
    redone = {r["retryOf"] for r in rows if r["retryOf"]}
    heads = [r for r in rows if r["id"] not in redone]
    seen = [r for r in heads if r["review"]]
    got = {(r["kind"], r["review"]["verdict"]) for r in seen}
    if not rows:
        k, why = "none", "还没有照着做过"
    elif not seen:
        k, why = "review", "做出来了，还没有人逐条看过" if not any(r["aiReview"] for r in heads) else "AI 逐条核对过，还没有人看过"
    elif ("swap", "ok") in got and {v for _, v in got} == {"ok"}:
        k, why = "ok", "换了题材也做到了"
    elif {v for _, v in got} == {"fail"}:
        k, why = "fail", "看过的都没有成立"
    else:
        k, why = "partial", "有的做到了，有的没有" if {v for _, v in got} != {"ok"} else "只在原来的题材上做到，还没换题试过"
    return {"state": k, "say": STATES[k], "why": why, "waiting": len(heads) - len(seen), "tries": len(rows)}


def same_inputs(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    """两次的题材、文字、画幅和时长都一样，才能说“只变了一项”。"""
    x, y = a["inputs"], b["inputs"]
    diff = [n for k, n in INPUTS.items() if (abs((x.get(k) or 0) - (y.get(k) or 0)) > 0.1 if k == "seconds" else (x.get(k) or "") != (y.get(k) or ""))]
    return {"controlled": not diff, "diff": diff}


def _show(root: Path, r: dict[str, Any]) -> dict[str, Any]:
    part = lambda x: f"/research/trials/{r['id']}/{x['id']}/"
    copy = lambda x: bool(x.get("sha")) and rs.blob(root, x["sha"], r["owner"]).with_suffix(".play.mp4").is_file()
    files = [{"id": x["id"], "kind": x["kind"], "name": x["name"], "width": x.get("width"), "height": x.get("height"), "durationMs": x.get("durationMs"),
              "url": x.get("url") or part(x) + ("play" if copy(x) else "file"), "poster": x.get("posterUrl") or (part(x) + "poster" if x["kind"] == "video" else "")} for x in r["files"]]
    return {k: r.get(k) for k in ("id", "by", "at", "ref", "rules", "target", "kind", "tool", "inputs", "source", "prompt", "note", "retryOf", "attempt", "checks", "review", "aiReview", "ruleText", "past", "shared")} | {"files": files}


def listing(root: Path, ref: str, rules: list[str] | None = None, owner: str = rs.OWNER) -> dict[str, Any]:
    """这条规则的全部试做，按工具和用途分组。规则改过字的旧试做另列，结论留着但不沿用。"""
    sub = subject(root, ref, rules, owner)
    groups: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for r in _all(root, owner):
        if r["base"] == sub["base"]:
            groups.setdefault((r["sha"], r["target"], tool_key(r["tool"])), []).append(r)
    out = [{"target": t, "targetName": rs.TARGETS[t], "tool": g[0]["tool"]["name"], "version": g[0]["tool"]["version"], "ref": g[0]["ref"], "rule": "；".join(c["text"] for c in g[0]["ruleText"]),
            "old": sha != sub["sha"], **state(g), "items": [_show(root, r) for r in reversed(g)]} for (sha, t, _), g in groups.items()]
    out.sort(key=lambda g: g["items"][0]["at"], reverse=True)
    now = [g for g in out if not g["old"]]
    heads = [g["items"][0] for g in now]
    return {"subject": {k: sub[k] for k in ("base", "ref", "rules", "name", "core", "exclude")}, "groups": now, "old": [g for g in out if g["old"]], "overall": None if now else state([]),
            "controlled": [{"a": x["id"], "b": y["id"], **same_inputs(x, y)} for n, x in enumerate(heads) for y in heads[n + 1:]], "kinds": KINDS, "results": RESULTS, "fails": list(FAILS)}


def brief(root: Path, base: str, sha: str = "", owner: str = rs.OWNER) -> list[dict[str, str]]:
    """列表和 Agent 用的一行结论：在哪个工具、哪种用途上，到了哪一步。"""
    groups: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for r in _all(root, owner):
        if r["base"] == base and (not sha or r["sha"] == sha):
            groups.setdefault((r["sha"], r["target"], tool_key(r["tool"])), []).append(r)
    return [{"target": rs.TARGETS[t], "tool": tool, "state": (s := state(v))["say"], "why": s["why"]} for (_, t, tool), v in groups.items()]


def media(root: Path, tid: str, fid: str, part: str, owner: str = rs.OWNER) -> tuple[Path, str]:
    row = lib.read_json(_home(root, owner) / f"{tid}.json") if TID.fullmatch(tid) else None
    x = next((i for i in (row or {}).get("files") or [] if i["id"] == fid and i.get("sha")), None)
    if not x or part not in ("file", "poster", "play"):
        raise LookError("MEDIA_UNAVAILABLE", "素材不可用", 404)
    f = rs.blob(root, x["sha"], owner)
    f = {"file": f, "poster": f.with_suffix(".poster.jpg"), "play": f.with_suffix(".play.mp4")}[part]
    if not f.is_file():
        raise LookError("MEDIA_UNAVAILABLE", "素材不可用", 404)
    return f, {"poster": "image/jpeg", "play": "video/mp4"}.get(part, x["mime"])


ACTIONS: dict[str, Callable[..., Any]] = {
    "trials": lambda root, b: listing(root, b.get("ref"), b.get("rules") or None),
    "trial": lambda root, b: _show(root, add(root, b)),
    "judge": lambda root, b: _show(root, review(root, str(b.get("id") or ""), b)),
}
