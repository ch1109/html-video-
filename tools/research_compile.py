"""把用户确认过的规则写成可以直接交给 AI 的话（S34，PRD §8.2）。

只用选中的规则拼写，同样的选择每次结果都一样。不带原作里的主体、文字和人名，也不带没选的规则。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_rules as rules, research as rs

LookError = lib.LookError
ORDER = ("layout", "type", "color", "material", "camera", "motion", "rhythm", "transition", "sound", "narrative")
SAY = {"layout": "构图", "type": "文字", "color": "颜色", "material": "光线与质感", "camera": "镜头", "motion": "动作", "rhythm": "节奏", "transition": "转场", "sound": "声音", "narrative": "叙事"}
SKIP = {"image": {"motion": "动作", "rhythm": "节奏", "transition": "转场", "sound": "声音"}, "code": {"sound": "声音"}}
MOVES = {"motion", "rhythm", "transition"}
FREE = {"general": "上面没写到的地方由你按内容决定，选最能帮观众看懂的做法。",
        "image": "主体、场景和细节由你按内容设计。",
        "video": "镜头、速度和细节由你按内容设计，保证动作有起因、有先后、能停稳。",
        "code": "用什么技术由你决定，选现有项目里已经在用的。",
        "edit": "用什么工具和插件由你决定。"}


def _pick(card: dict[str, Any], ids: list[str] | None) -> list[dict[str, Any]]:
    every = {r["id"]: r for r in card["rules"]}
    want = list(dict.fromkeys(ids or every))
    if gone := [i for i in want if i not in every]:
        raise LookError("INVALID_SELECTION", f"没有这条规则：{'、'.join(gone)}")
    return sorted((every[i] for i in want), key=lambda r: ORDER.index(rules.dim_of(r["dimension"]) or "narrative"))


def build(card: dict[str, Any], target: str = "general", ids: list[str] | None = None, subject: str = "") -> dict[str, Any]:
    if target not in rs.TARGETS:
        raise LookError("INVALID_INPUT", "没有这种用途")
    picked, skip = _pick(card, ids), SKIP.get(target, {})
    rows = [r for r in picked if rules.dim_of(r["dimension"]) not in skip]
    left = [{"id": r["id"], "why": f"{SAY[rules.dim_of(r['dimension'])]}用不到{rs.TARGETS[target]}里"} for r in picked if r not in rows]
    if not rows:
        raise LookError("NOTHING_FITS", f"选中的都是{'、'.join(dict.fromkeys(SAY[rules.dim_of(r['dimension'])] for r in picked))}，{rs.TARGETS[target]}用不上。换一种用途，或多选几条", 409)
    dims = {rules.dim_of(r["dimension"]) for r in rows}
    subject = str(subject or "").strip()[:2000]
    no = list(dict.fromkeys(rules.say(x) for x in [*(card.get("exclude") or []), *[y for r in rows for y in r.get("exclude") or []]]))
    swap = list(dict.fromkeys(x for r in rows for x in r.get("replace") or []))
    say = lambda s: s.strip().rstrip("。；;")
    out = [f"【要做的】{subject or '{你的内容：主题、主体、时长和画幅}'}", "【必须做到】", *[f"{n}. {SAY[rules.dim_of(r['dimension'])]}：{say(r['keep'])}。" for n, r in enumerate(rows, 1)]]
    if target == "code":
        if dims & MOVES:
            out.append("【触发方式】{触发方式：打开时、点击或滚动，还没定}。如果选滚动，动作要跟着滚动进度走，往回滚也能还原。")
            out.append("【减弱动态】用户开了“减弱动态效果”时，直接显示动作结束后的样子。")
        out.append("【沿用】现有的字体、颜色和间距，不另起一套。")
    if target == "video" and dims & MOVES:
        out.append("【先后】先给一眼能看懂的起始画面，再开始动作，动作结束后完全停稳，留出看清的时间。")
    if target == "edit":
        out.append("【需要的素材】先列出要用到的原片或图层、每段的入点和出点。缺的先说，不要自己编。")
    if swap:
        out.append(f"【可以换掉】{'、'.join(swap)}。")
    if no:
        out.append(f"【不要】{'、'.join(no)}。")
    if bad := [say(r["failure"]) for r in rows if r.get("failure")]:
        out.append(f"【出现这些就是没做到】{'；'.join(bad)}。")
    out.append(f"【你来决定】{FREE[target]}")
    test = say(card.get("test") or "")
    out.append("【交付前自己检查】" + {"image": "放大看一遍，再缩小到手机上看一遍", "edit": "从头到尾看一遍，再逐帧看每个动作的开始和结束", "code": "在浏览器里从头操作一遍，再看手机宽度"}.get(target, "从头到尾看一遍，再停在关键画面上看")
               + f"，对照上面每一条，没做到就改好再交。{f'换题检验：{test}。' if test else ''}")
    text = "\n".join(out)
    whole = set(ids or [r["id"] for r in card["rules"]])
    drafts = [{"target": o["target"], "text": o["text"]} for o in card.get("outputs") or [] if o["target"] == target and set(o["ruleIds"]) <= whole]
    return {"target": target, "text": text, "used": [r["id"] for r in rows], "left": left, "open": re.findall(r"\{([^}：]+)(?:：[^}]*)?\}", text), "drafts": drafts, "version": card["version"], "sourceId": card["sourceId"],
            "note": "没有附带原作。需要参考原片时，请自己把素材一起给 AI。"}


def terms(card: dict[str, Any]) -> dict[str, Any]:
    """检索词：只给有出处的叫法，描述性的说法单独标出来。"""
    rows = [{"zh": n["zh"], "en": n.get("en") or "", "basis": n["basis"]} for n in card.get("names") or []]
    words = [w for n in rows for w in (n["zh"], n["en"]) if w]
    return {"names": rows, "text": "、".join(words), "note": "" if rows else "这条还没有通行的叫法，先用你自己的话搜"}


def _mine(root: Path, sid: str, owner: str) -> Path:
    return rs.folder(root, sid, owner) / "mine.json"


def mine(root: Path, sid: str, owner: str = rs.OWNER) -> list[dict[str, Any]]:
    """用户自己改过的说明。每次另存一份，系统重新生成时不动它们。"""
    return (lib.read_json(_mine(root, sid, owner), {}) or {}).get("items") or []


def keep(root: Path, sid: str, target: str, ids: list[str] | None, text: str, owner: str = rs.OWNER) -> list[dict[str, Any]]:
    card, text = rs.usable(root, sid, None, owner), str(text or "").strip()
    if target not in rs.TARGETS or not text:
        raise LookError("INVALID_INPUT", "没有可以保存的内容")
    if len(text) > 8000:
        raise LookError("INVALID_INPUT", "太长了，最多 8000 字")
    used = [r["id"] for r in _pick(card, ids)]
    with rs.lock(root, owner):
        rows = mine(root, sid, owner)
        if any(x["target"] == target and x["text"] == text for x in rows):
            return rows
        if len(rows) >= 20:
            raise LookError("TOO_MANY", "已经存了 20 份，先删掉不用的", 409)
        rows = [*rows, {"id": f"w{max([int(x['id'][1:]) for x in rows], default=0) + 1}", "target": target, "rules": used, "version": card["version"], "text": text, "at": rs.stamp()}]
        rs.write(_mine(root, sid, owner), {"items": rows})
    return rows


def forget(root: Path, sid: str, item: str, owner: str = rs.OWNER) -> list[dict[str, Any]]:
    with rs.lock(root, owner):
        rows = mine(root, sid, owner)
        rest = [x for x in rows if x["id"] != item]
        if len(rest) == len(rows):
            raise LookError("NOT_FOUND", "没有这一份", 404)
        rs.write(_mine(root, sid, owner), {"items": rest})
    return rest


def output(root: Path, sid: str, target: str = "general", ids: list[str] | None = None, subject: str = "", version: int | None = None, owner: str = rs.OWNER) -> dict[str, Any]:
    card = rs.usable(root, sid, version, owner)
    if target == "terms":
        return {"target": "terms", **terms(card)}
    return {**build(card, target, ids, subject), "mine": [x for x in mine(root, sid, owner) if x["target"] == target]}
