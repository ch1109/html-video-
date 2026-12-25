"""research/1：交给 Agent 的任务和它交回的结果怎么写才算数（S34，PRD §8.1）。

格式通过只说明能进入复核，不说明分析是对的。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import look_catalog as cat, look_library as lib, look_rules as rules, research

SPEC = "research/1"
LookError = lib.LookError
REVIEW = {"summary": str, "names": list, "evidence": list, "hypotheses": list, "rules": list, "mapping": dict, "outputs": list, "test": str, "limitations": list}
IDENT = ("schema", "taskId", "sourceId", "revision", "attempt", "outcome")
MOVING = {"motion", "rhythm", "transition"}  # 静止画面证明不了的维度
MOVE_WORDS = re.compile(r"缓动|淡入|淡出|滑入|滑出|运镜|推镜|拉镜|摇镜|转场|回弹|弹入|逐帧|镜头(?:推|拉|摇|移|跟)")
SOUND_WORDS = re.compile(r"音效|配乐|鼓点|音量|人声|混响|音轨")
STACK = re.compile(r"\b(gsap|three\.?js|webgl|webgpu|framer[- ]?motion|react|vue|lottie|css|svg|canvas|after\s?effects|blender|cinema\s?4d|houdini|unreal|unity|premiere|davinci|sora|runway|kling|midjourney|shader)\b|可灵|即梦", re.I)
MAP_KINDS = ("direct", "combination", "variant", "gap")


def task_json(src: dict[str, Any], row: dict[str, Any], task: dict[str, Any], attempt: int, readable: set[str] | None = None) -> dict[str, Any]:
    """发给 Agent 的任务。只含这一条收录，不带文件位置之外的本机信息。"""
    keep = ("id", "kind", "name", "durationMs", "fps", "hasAudio", "width", "height", "lines", "animated", "note", "canRead", "canRedistribute")
    files = []
    for x in row["inputs"]:
        y = {k: x[k] for k in keep if k in x} | {k: x[k] for k in ("url", "text") if k in x}
        if readable is not None and x.get("sha") and x["id"] not in readable:
            y["canRead"] = False
        files.append(y)
    return {"schema": SPEC, "taskId": task["id"], "sourceId": src["id"], "revision": task["revision"], "attempt": attempt, "taxonomy": task["taxonomy"], "title": src["title"],
            "intent": row["intent"], "exclude": row["exclude"], "targets": row["targets"], "inputs": files, "focus": row["focus"],
            **({"returned": task["returned"]} if task.get("returned") else {})}


def abilities(x: dict[str, Any]) -> set[str]:
    """这份素材能证明什么：still 静态画面、move 动作、sound 声音、code 写法、words 文字。"""
    k = x["kind"]
    if not x.get("canRead", True):
        return set()
    return ({"still"} if k == "image" else {"still", "move"} if k == "video" else {"sound"} if k == "audio" else {"code", "still", "move"} if k in ("web", "code") else {"words"} if k == "text" and len(x.get("text") or "") >= 80 else set()) \
        | ({"move"} if x.get("animated") else set()) | ({"sound"} if x.get("hasAudio") else set())


def rule_problems(r: dict[str, Any], can: set[str]) -> list[str]:
    """一条规则说的事，它的证据能不能证明。用户改写后的规则也走这里。"""
    d, text, bad = rules.dim_of(r.get("dimension")), f"{r.get('keep', '')} {r.get('failure', '')}", []
    if not d:
        bad.append(f"dimension 要以这些开头：{'、'.join(rules.PREFIX)}")
    if can == {"words"} and d != "narrative":
        bad.append("只有文字，不能得出画面、动作或声音的规则")
    if (d in MOVING or MOVE_WORDS.search(text)) and "move" not in can and can != {"words"}:
        bad.append("只有静态画面，不能断言动作、运镜或转场")
    if (d == "sound" or SOUND_WORDS.search(text)) and "sound" not in can and "code" not in can:
        bad.append("这段素材没有声音，不能写声音的规则")
    if (m := STACK.search(text)) and "code" not in can:
        bad.append(f"只看画面不能认定用了什么技术（{m.group(0)}），请放进 hypotheses")
    return bad


def check(root: Path, task: dict[str, Any], src: dict[str, Any], row: dict[str, Any], result: Any, readable: set[str] | None = None) -> dict[str, Any]:
    """逐项校验，一次说全所有问题。返回去掉多余空白的结果。"""
    bad: list[str] = []
    if not isinstance(result, dict):
        raise LookError("INVALID_INPUT", "结果要是一个 JSON 对象")
    for k, want in (("schema", SPEC), ("taskId", task["id"]), ("sourceId", src["id"])):
        if result.get(k) != want:
            bad.append(f"{k} 应为 {want}")
    if type(result.get("revision")) is not int or type(result.get("attempt")) is not int:
        bad.append("revision、attempt 要是整数")
    elif result["revision"] != src["revision"] or result["revision"] != task["revision"]:
        raise LookError("STALE_REVISION", "用户已经换了素材或要求，这份结果对应的是旧版", 409)
    elif result["attempt"] != task["attempt"]:
        raise LookError("LEASE_EXPIRED", "这一轮已经失效，请重新领取", 409)
    if bad:
        raise LookError("INVALID_INPUT", "；".join(bad), details=bad)
    text = lambda v, n: isinstance(v, str) and 0 < len(v.strip()) <= n
    if result.get("outcome") == "needs_input":
        miss = result.get("missing")
        if not isinstance(miss, list) or not miss or len(miss) > 10 or not all(text(x, 200) for x in miss) or not text(result.get("nextAction"), 400):
            raise LookError("INVALID_INPUT", "needs_input 要写清 missing（缺什么）和 nextAction（用户下一步做什么）")
        if extra := set(result) - set(IDENT) - {"missing", "nextAction", "summary", "limitations"}:
            raise LookError("INVALID_INPUT", f"材料不够时不要交分析内容：{'、'.join(sorted(extra))}")
        return {**{k: result[k] for k in IDENT}, "missing": [x.strip() for x in miss], "nextAction": result["nextAction"].strip(), "summary": str(result.get("summary") or "")[:600]}
    if result.get("outcome") != "review":
        raise LookError("INVALID_INPUT", "outcome 只能是 review 或 needs_input")
    for k, t in REVIEW.items():
        if not isinstance(result.get(k), t):
            bad.append(f"缺少 {k}，或类型不对")
    if extra := set(result) - set(IDENT) - set(REVIEW):
        bad.append(f"多出没有约定的内容：{'、'.join(sorted(extra))}")
    if bad:
        raise LookError("INVALID_INPUT", "；".join(bad), details=bad)

    known = {x["id"]: {**x, "canRead": x.get("canRead", True) and (readable is None or not x.get("sha") or x["id"] in readable)} for x in row["inputs"]}
    focus = {f["id"]: f for f in row["focus"]}

    def rows(name: str, limit: int, need: tuple[str, ...] = ()) -> list[dict[str, Any]]:
        out = result[name]
        if len(out) > limit or not all(isinstance(x, dict) for x in out):
            bad.append(f"{name} 最多 {limit} 项，每项是一个对象")
            return []
        ids = [x.get("id") for x in out]
        if need and (not all(isinstance(i, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,24}", i) for i in ids) or len(set(ids)) != len(ids)):
            bad.append(f"{name} 的编号要有且不能重复")
            return []
        for x in out:
            bad.extend(f"{name} {x.get('id', '')} 缺少 {k}" for k in need if k != "id" and not text(x.get(k), 1200))
        return out

    evidence = {}
    for e in rows("evidence", 60, ("id", "focusId", "observation")):
        f = focus.get(e["focusId"])
        if not f:
            bad.append(f"证据 {e['id']} 指向了不存在的选区 {e['focusId']}")
            continue
        can = abilities(known[f["inputId"]])
        if not can:
            bad.append(f"证据 {e['id']} 的素材读不到内容（{research.KIND_NAMES[known[f['inputId']]['kind']]}），不能当证据；缺材料请交 needs_input")
        at = e.get("atMs")
        if at is not None and (type(at) is not int or not f.get("startMs", 0) <= at < f.get("endMs", known[f["inputId"]].get("durationMs") or 0)):
            bad.append(f"证据 {e['id']} 的时间不在选区里")
        evidence[e["id"]] = can
    if not evidence:
        bad.append("至少要有一条证据；只有想法或读不到素材时交 needs_input")
    limits = [str(x) for x in result["limitations"] if str(x).strip()]
    used = {e.get("focusId") for e in result["evidence"] if isinstance(e, dict)}
    bad.extend(f"选区 {i} 没有证据，也没有在 limitations 里写明原因（要写出 {i}）" for i in focus if i not in used and not any(re.search(rf"\b{i}\b", x) for x in limits))

    hard, ruled = [rules.say(x) for x in row["exclude"]], set()
    for r in rows("rules", 30, ("id", "dimension", "keep", "failure")):
        basis = r.get("basis")
        if not isinstance(basis, list) or not basis or any(b not in evidence for b in basis):
            bad.append(f"规则 {r['id']} 至少要对应一条本次的证据")
            continue
        bad.extend(f"规则 {r['id']}：{x}" for x in rule_problems(r, set().union(*(evidence[b] for b in basis))))
        for k in ("replace", "exclude"):
            if not isinstance(r.get(k), list) or not all(text(x, 80) for x in r[k]):
                bad.append(f"规则 {r['id']} 的 {k} 要是文字列表")
                break
        else:
            if lost := [x for x in hard if x not in [rules.say(y) for y in r["exclude"]]]:
                bad.append(f"规则 {r['id']} 漏了用户明确不要的：{'、'.join(lost)}")
        ruled.add(r["id"])

    m = result["mapping"]
    ids, every = m.get("ids"), cat.entries(root)
    if m.get("kind") not in MAP_KINDS or not isinstance(ids, list) or not text(m.get("reason"), 600):
        bad.append("mapping 要写 kind（direct、combination、variant、gap）、ids 和 reason")
    elif m["kind"] == "gap" and ids:
        bad.append("mapping 是 gap 时 ids 要为空")
    elif m["kind"] != "gap" and (not ids or [i for i in ids if i not in every] or m["kind"] == "combination" and len(set(ids)) < 2):
        bad.append("mapping 的 ids 要是目录里有的条目（如 M01-02），combination 至少两个")
    for o in rows("outputs", 10):
        if o.get("target") not in row["targets"]:
            bad.append(f"outputs 的 target 只能是用户要的：{'、'.join(row['targets'])}")
        if not isinstance(o.get("ruleIds"), list) or not o["ruleIds"] or set(o["ruleIds"]) - ruled:
            bad.append("outputs 只能引用本次的规则")
        if not text(o.get("text"), 6000):
            bad.append("outputs 的 text 是空的")
    for n in rows("names", 10):
        if not text(n.get("zh"), 60) or not text(n.get("basis"), 200):
            bad.append("names 每项要有 zh 和 basis（谁这么叫的，编辑描述就写编辑描述）")
    if not text(result["summary"], 1200) or not text(result["test"], 1200):
        bad.append("summary 和 test 不能为空")
    if bad:
        raise LookError("INVALID_INPUT", "；".join(bad[:6]) + (f"；还有 {len(bad) - 6} 处" if len(bad) > 6 else ""), details=bad)
    return {**{k: result[k] for k in IDENT}, **{k: result[k] for k in REVIEW}, "limitations": limits}
