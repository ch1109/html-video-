"""详情页内容（S35）：人写的解说放 `library/pages/<编号>.json`，和资产规格分开。

- 这里只写解说：定义、看点、案例说明、对照、关键段、提示词。画面只写引用，不写网址。
- 每个画面从哪来、能不能换内容、是原理演示还是实际应用，由 build() 按真实文件判断，写的人填不了。
- 没写的就是空，页面照实说缺什么；不用统一的客套话补位。
- 改这里不会产生资产新修订，已经用在作品里的选择不受影响。撤回只需删掉这份文件。

画面引用：sample:S056 样片，file:S056/example-xx.webp 示例文件，clip:WK-0001#c1 真实作品片段，sketch:E014 示意图。
"""
from __future__ import annotations

import math
import re
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_media as media, look_taxonomy as tax

LookError = lib.LookError
MEDIA = re.compile(r"(sample|file|clip|sketch):(\S{3,120})")
KEY = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
TEXTS = {"enName": 60, "definition": 200, "fitLimit": 120, "whyItWorks": 400, "generalPromptZh": 1200, "generalMotionZh": 600, "generalPromptEn": 2400}
LISTS = {"fitTasks": (6, 40), "howToMake": (8, 200), "commonPitfalls": (8, 160)}
CASE = {"title": 40, "shortTitle": 12, "topicTag": 12, "storyNote": 240, "highlights": 60, "variantLabel": 12, "diffSummary": 120}
COMPARE = {"title": 20, "subtitle": 40, "fixedNote": 200, "commonPoint": 200}
SYNC_MODES = ("independent", "same_start", "same_timeline", "anchor")
FIELDS = {"v", "id", "by", "at", "sourceKey", "coreTraits", "cases", "variants", "nearStyles", "comparisons", "soundLab", "views", "camera", "story", "layoutCompare", "gradeNotes", "interactive", "templateMeta", "recipeProof", *TEXTS, *LISTS}
RECIPE_MODES = ("multi-frame", "compare", "sequence")
RECIPE_INPUT_ROLES = ("ref", "prompt", "frame")
GRADE_ZONES = ("skin", "shadow", "highlight", "accent")
INTERACT_STATES = ("idle", "dragging", "hover", "dropped", "cancelled", "error")
# 机位示意画哪一种。只说明谁在动，不代表实测轨迹
CAMERAS = {"orbit": "机位绕着主体走", "push": "机位往前靠", "pull": "机位往后退", "truck": "机位平着移", "pan": "机位不动，镜头转向", "zoom": "机位不动，焦距在变", "focus": "机位不动，焦点在变", "static": "机位不动，动的是主体"}
# 写了等于没写的定义
HOLLOW = re.compile(r"通过.{0,12}(视觉语言|结构层次)|降低观众理解成本|商业科普与短片表达|可并排对比核心规律")
_CACHE: dict[str, tuple[Any, dict[str, dict[str, Any]]]] = {}


def _bad(text: str) -> LookError:
    return LookError("INVALID_INPUT", text, 400)


def folder(root: Path) -> Path:
    return lib.base(root) / "pages"


def load_all(root: Path) -> dict[str, dict[str, Any]]:
    d = folder(root)
    files = sorted(d.glob("*.json")) if d.is_dir() else []
    stamp = tuple((f.name, f.stat().st_mtime_ns) for f in files)
    if _CACHE.get(str(d), (None,))[0] != stamp:
        _CACHE[str(d)] = (stamp, {r["id"]: r for f in files if (r := lib.read_json(f))})
    return _CACHE[str(d)][1]


def load(root: Path, aid: str) -> dict[str, Any]:
    return load_all(root).get(aid) or {}


# ---------------------------------------------------------------- 检查和保存

def _str(v: Any, name: str, limit: int) -> str:
    s = str(v or "").strip()
    if len(s) > limit:
        raise _bad(f"{name}最多 {limit} 字，现在 {len(s)} 字")
    if hit := HOLLOW.search(s):
        raise _bad(f"{name}是套话：“{hit[0]}”。写这个风格独有的、看得见的东西")
    return s


def _case(root: Path, raw: Any, name: str) -> dict[str, Any]:
    if not isinstance(raw, dict) or not KEY.fullmatch(str(raw.get("id") or "")):
        raise _bad(f"{name}要有英文小写编号")
    out = {"id": raw["id"], "media": str(raw.get("media") or ""), **{k: _str(raw.get(k), f"{name}的 {k}", n) for k, n in CASE.items() if raw.get(k)}}
    if not MEDIA.fullmatch(out["media"]) or not _media(root, out["media"]):
        raise _bad(f"{name}的画面不存在：{out['media'] or '没写'}")
    segs = []
    for s in raw.get("segments") or []:
        if not all(isinstance(s.get(k), (int, float)) for k in ("start", "end")) or not 0 <= s["start"] <= s["end"]:
            raise _bad(f"{name}的关键段起止秒数不对")
        segs.append({"start": s["start"], "end": s["end"], "label": _str(s.get("label"), "关键段", 16)})
    if c := raw.get("cut"):
        if not isinstance(c, dict):
            raise _bad(f"{name}的切点格式不对")
        kind = c.get("kind") or "single"
        if kind not in ("single", "rhythm", "na"):
            raise _bad(f"{name}的切点类型只认 single、rhythm、na")
        total = (_media(root, out["media"]) or {}).get("duration") or 1e9
        note = _str(c.get("note"), "切点说明", 120)
        if kind == "na":
            if c.get("at") is not None or c.get("cuts") or c.get("sound") is not None:
                raise _bad(f"{name}标为不适用切点，不能同时写切点秒数")
            if not note:
                raise _bad(f"{name}标为不适用切点，必须写明原因")
            out["cut"] = {"kind": "na", "at": None, "sound": None, "hasAudio": bool(c.get("hasAudio", False)), "note": note}
        else:
            if "hasAudio" in c:
                has_audio = bool(c["hasAudio"])
                if not has_audio and c.get("sound") is not None:
                    raise _bad(f"{name}没有音轨，不能虚构声音切点")
                snd = c.get("sound") if has_audio else None
            else:
                snd = c["sound"] if "sound" in c else c.get("at")
                has_audio = snd is not None
            if kind == "single":
                at = c.get("at")
                if isinstance(at, bool) or not isinstance(at, (int, float)) or not 0 < at < total:
                    raise _bad(f"{name}的切点要在片子里面，不能在开头或结尾")
                if snd is not None and (isinstance(snd, bool) or not isinstance(snd, (int, float)) or not 0 < snd < total):
                    raise _bad(f"{name}的声音切点要在片子里面，不能在开头或结尾")
                if "kind" in c or "hasAudio" in c or snd is None:
                    out["cut"] = {"kind": "single", "at": at, "sound": snd, "hasAudio": has_audio, "note": note}
                else:
                    out["cut"] = {"at": at, "sound": snd, "note": note}
            else:
                raw_cuts = c.get("cuts")
                if not isinstance(raw_cuts, list) or len(raw_cuts) < 2 or not all(not isinstance(x, bool) and isinstance(x, (int, float)) and 0 < x < total for x in raw_cuts):
                    raise _bad(f"{name}的节奏多切点至少要 2 个在片内的秒数")
                if any(raw_cuts[i] >= raw_cuts[i + 1] for i in range(len(raw_cuts) - 1)):
                    raise _bad(f"{name}的节奏多切点必须按先后顺序递增")
                at = c.get("at", raw_cuts[0])
                if isinstance(at, bool) or not isinstance(at, (int, float)) or not 0 < at < total:
                    raise _bad(f"{name}的主切点要在片子里面，不能在开头或结尾")
                if snd is not None and (isinstance(snd, bool) or not isinstance(snd, (int, float)) or not 0 < snd < total):
                    raise _bad(f"{name}的声音切点要在片子里面，不能在开头或结尾")
                out["cut"] = {"kind": "rhythm", "at": at, "cuts": list(raw_cuts), "sound": snd, "hasAudio": has_audio, "note": note}
    traits = []
    for t in raw.get("traits") or []:
        if t.get("dim") not in lib.DIMS:
            raise _bad(f"{name}的特点维度只认：{'、'.join(lib.DIMS.values())}")
        traits.append({"dim": t["dim"], "label": _str(t.get("label"), "特点名", 20), "value": _str(t.get("value"), "特点说明", 160), "scope": _str(t.get("scope"), "适用范围", 30)})
    return {**out, "segments": segs, "traits": traits}


def _story(raw: dict[str, Any]) -> dict[str, Any]:
    """同一件事的几种讲法。事实只写一份，每种讲法只改先后，不许多出新事实。"""
    facts = {str(f.get("id") or ""): _str(f.get("text"), "事实", 80) for f in raw.get("facts") or []}
    rows = []
    for v in raw.get("versions") or []:
        beats = [{"fact": b.get("fact") or "", "role": _str(b.get("role"), "这一步的作用", 20), "say": _str(b.get("say"), "这一步怎么说", 100)} for b in v.get("beats") or []]
        if odd := [b["fact"] for b in beats if b["fact"] and b["fact"] not in facts]:
            raise _bad(f"讲法里有没列出的事实：{odd[0]}")
        if {b["fact"] for b in beats} - {""} != set(facts):
            raise _bad(f"讲法“{v.get('title')}”没有把同样的事实讲全，不能拿来比")
        if not KEY.fullmatch(str(v.get("id") or "")) or not beats:
            raise _bad("每种讲法要有英文小写编号和步骤")
        rows.append({"id": v["id"], "title": _str(v.get("title"), "讲法名", 16), "line": _str(v.get("line"), "讲法说明", 80), "beats": beats})
    if len(facts) < 2 or len(rows) < 2:
        raise _bad("叙事对照至少要两件事实、两种讲法")
    return {"topic": _str(raw.get("topic"), "题目", 40), "facts": [{"id": k, "text": t} for k, t in facts.items()], "versions": rows}


def _coord(v: Any, name: str) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not 0 <= float(v) <= 100:
        raise _bad(f"{name}须为 0 到 100 之间的有效百分比数字")
    return float(v)


def _layout_compare(raw: Any) -> dict[str, Any]:
    """T02 版式对照：同一份内容配至少两种真实排法及各自视线顺序坐标。"""
    if not isinstance(raw, dict):
        raise _bad("layoutCompare 须为对象")
    content_raw, modes_raw = raw.get("content"), raw.get("modes")
    if not isinstance(content_raw, dict):
        raise _bad("layoutCompare.content 须为对象")
    if not isinstance(modes_raw, list) or len(modes_raw) < 2:
        raise _bad("layoutCompare.modes 至少需要 2 种排法")
    items = []
    for it in (content_raw.get("items") or [])[:6]:
        if not isinstance(it, dict):
            raise _bad("layoutCompare.content.items 项须为对象")
        items.append({"label": _str(it.get("label"), "条目名", 24), "value": _str(it.get("value"), "条目值", 32)})
    content = {
        **{k: _str(content_raw.get(k), f"版式内容 {k}", n) for k, n in (("eyebrow", 40), ("title", 40), ("longTitle", 120), ("lead", 160), ("stat", 24), ("statLabel", 32), ("imageNote", 80)) if content_raw.get(k)},
        **({"items": items} if items else {}),
    }
    if not content.get("title") or not content.get("longTitle"):
        raise _bad("layoutCompare.content 须包含 title 与 longTitle")
    modes, seen_ids = [], set()
    for m in modes_raw[:4]:
        if not isinstance(m, dict) or not KEY.fullmatch(str(m.get("id") or "")):
            raise _bad("layoutCompare.modes 每项要有英文小写编号 id")
        if m["id"] in seen_ids:
            raise _bad(f"layoutCompare.modes 编号重复：{m['id']}")
        seen_ids.add(m["id"])
        order = []
        for s in (m.get("order") or [])[:8]:
            if not isinstance(s, dict) or isinstance(s.get("step"), bool) or not isinstance(s.get("step"), int) or s["step"] < 1:
                raise _bad(f"排法 {m['id']} 的视线顺序 step 须为正整数")
            order.append({"step": s["step"], "label": _str(s.get("label"), "视线节点", 20), "x": _coord(s.get("x"), "视线 x"), "y": _coord(s.get("y"), "视线 y")})
        modes.append({"id": m["id"], "name": _str(m.get("name"), "排法名", 24), "hint": _str(m.get("hint"), "排法说明", 100), "order": order})
    return {"content": content, "modes": modes}


def _grade_notes(raw: Any) -> dict[str, Any]:
    """T05 调色前后观测说明。"""
    if not isinstance(raw, dict):
        raise _bad("gradeNotes 须为对象")
    checks_raw = raw.get("checks")
    if not isinstance(checks_raw, list) or not checks_raw:
        raise _bad("gradeNotes.checks 至少需要 1 项观测")
    checks = []
    for c in checks_raw[:8]:
        if not isinstance(c, dict) or c.get("zone") not in GRADE_ZONES:
            raise _bad(f"gradeNotes.checks 的 zone 只认：{'、'.join(GRADE_ZONES)}")
        checks.append({
            "zone": c["zone"],
            "label": _str(c.get("label"), "观测部位", 24),
            "before": _str(c.get("before"), "调色前说明", 120),
            "after": _str(c.get("after"), "调色后说明", 120),
        })
    return {"summary": _str(raw.get("summary"), "调色总述", 200), "checks": checks}


INTERACT_KINDS = ("drag-snap", "card-expand", "inline-validate", "toggle-switch", "scroll-drive", "hover-focus", "compare-wipe", "skeleton-load")
SCROLL_AXES = ("vertical", "horizontal", "depth")
HOVER_VARIANTS = ("focus", "dock", "choreo", "breathe", "repel", "spotlight")
SKELETON_KINDS = ("hero", "card", "list", "stat")


def _interactive(raw: Any) -> dict[str, Any]:
    """T11 交互沙盒配置（支持原有 4 类及波次二扩展 scroll-drive / hover-focus / compare-wipe / skeleton-load）。"""
    if not isinstance(raw, dict):
        raise _bad("interactive 须为对象")
    kind = _str(raw.get("kind") or "drag-snap", "交互类型", 40)
    if kind not in INTERACT_KINDS:
        raise _bad(f"interactive.kind 只认：{'、'.join(INTERACT_KINDS)}")
    states_raw = raw.get("states")
    states = list(states_raw) if isinstance(states_raw, list) and states_raw else list(INTERACT_STATES)
    if bad_states := [s for s in states if s not in INTERACT_STATES]:
        raise _bad(f"interactive.states 含未知状态：{'、'.join(map(str, bad_states))}")
    base = {
        "kind": kind,
        "title": _str(raw.get("title"), "交互标题", 40),
        "guide": _str(raw.get("guide"), "操作指引", 160),
        "states": states,
    }
    if kind == "drag-snap":
        items_raw, zones_raw = raw.get("items"), raw.get("zones")
        if not isinstance(items_raw, list) or not items_raw or not isinstance(zones_raw, list) or not zones_raw:
            raise _bad("interactive 须包含非空 items 与 zones")
        items, item_ids = [], set()
        for it in items_raw[:8]:
            if not isinstance(it, dict) or not KEY.fullmatch(str(it.get("id") or "")) or it["id"] in item_ids:
                raise _bad("interactive.items 每项要有唯一英文小写编号 id")
            item_ids.add(it["id"])
            items.append({"id": it["id"], "label": _str(it.get("label"), "拖动物件名", 24), "group": _str(it.get("group"), "分组", 24)})
        zones, zone_ids = [], set()
        for z in zones_raw[:8]:
            if not isinstance(z, dict) or not KEY.fullmatch(str(z.get("id") or "")) or z["id"] in zone_ids:
                raise _bad("interactive.zones 每项要有唯一英文小写编号 id")
            zone_ids.add(z["id"])
            zones.append({"id": z["id"], "label": _str(z.get("label"), "目标区名", 24), "accept": _str(z.get("accept"), "接收分组", 24), "x": _coord(z.get("x"), "目标区 x"), "y": _coord(z.get("y"), "目标区 y")})
        return {**base, "items": items, "zones": zones}
    if kind == "card-expand":
        cards_raw = raw.get("cards")
        if not isinstance(cards_raw, list) or not cards_raw:
            raise _bad("interactive(card-expand) 须包含非空 cards 列表")
        cards, seen = [], set()
        for c in cards_raw[:8]:
            if not isinstance(c, dict) or not KEY.fullmatch(str(c.get("id") or "")) or c["id"] in seen:
                raise _bad("interactive.cards 每项要有唯一英文小写编号 id")
            seen.add(c["id"])
            cards.append({
                "id": c["id"],
                "title": _str(c.get("title"), "卡片标题", 32),
                "summary": _str(c.get("summary"), "卡片摘要", 160),
                "tag": _str(c.get("tag"), "卡片标签", 24),
                "locked": bool(c.get("locked", False)),
            })
        return {**base, "cards": cards}
    if kind == "inline-validate":
        fields_raw = raw.get("fields")
        if not isinstance(fields_raw, list) or not fields_raw:
            raise _bad("interactive(inline-validate) 须包含非空 fields 列表")
        fields, seen = [], set()
        for f in fields_raw[:8]:
            if not isinstance(f, dict) or not KEY.fullmatch(str(f.get("id") or "")) or f["id"] in seen:
                raise _bad("interactive.fields 每项要有唯一英文小写编号 id")
            seen.add(f["id"])
            fields.append({
                "id": f["id"],
                "label": _str(f.get("label"), "字段名", 24),
                "rule": _str(f.get("rule"), "校验规则", 80),
                "placeholder": _str(f.get("placeholder"), "占位提示", 60),
                "example": _str(f.get("example"), "正确示例", 60),
                "errorHint": _str(f.get("errorHint"), "错误提示", 120),
            })
        return {**base, "fields": fields}
    if kind == "toggle-switch":
        modes_raw = raw.get("modes")
        if not isinstance(modes_raw, list) or len(modes_raw) != 2:
            raise _bad("interactive(toggle-switch) 的 modes 须恰有 2 项")
        modes, seen = [], set()
        for m in modes_raw:
            if not isinstance(m, dict) or not KEY.fullmatch(str(m.get("id") or "")) or m["id"] in seen:
                raise _bad("interactive.modes 每项要有唯一英文小写编号 id")
            seen.add(m["id"])
            modes.append({
                "id": m["id"],
                "label": _str(m.get("label"), "模式名", 24),
                "theme": _str(m.get("theme"), "主题标识", 24),
                "summary": _str(m.get("summary"), "模式说明", 120),
            })
        out = {**base, "modes": modes}
        if locked := raw.get("lockedOption"):
            if isinstance(locked, str):
                out["lockedOption"] = _str(locked, "禁用项", 80)
            elif isinstance(locked, dict):
                out["lockedOption"] = {
                    "label": _str(locked.get("label"), "禁用项名称", 32),
                    **({"hint": _str(locked.get("hint"), "禁用原因", 80)} if locked.get("hint") else {}),
                }
            else:
                raise _bad("interactive.lockedOption 须为字符串或对象")
        return out
    if kind == "scroll-drive":
        axis = _str(raw.get("axis") or "vertical", "滚动轴向", 20)
        if axis not in SCROLL_AXES:
            raise _bad(f"interactive(scroll-drive).axis 只认：{'、'.join(SCROLL_AXES)}")
        stops_raw = raw.get("stops")
        if not isinstance(stops_raw, list) or len(stops_raw) < 3:
            raise _bad("interactive(scroll-drive).stops 至少需要 3 个停靠节点")
        stops, seen = [], set()
        for s in stops_raw[:8]:
            if not isinstance(s, dict) or not KEY.fullmatch(str(s.get("id") or "")) or s["id"] in seen:
                raise _bad("interactive.stops 每项要有唯一英文小写编号 id")
            seen.add(s["id"])
            stops.append({
                "id": s["id"],
                "label": _str(s.get("label"), "停靠标题", 24),
                "at": _coord(s.get("at"), "停靠位置 at"),
                "detail": _str(s.get("detail"), "停靠说明", 140),
                "locked": bool(s.get("locked", False)),
            })
        out = {**base, "axis": axis, "stops": stops}
        if raw.get("subject"):
            out["subject"] = _str(raw.get("subject"), "主体短名", 24)
        return out
    if kind == "hover-focus":
        variant = _str(raw.get("variant") or "", "聚焦变体", 24)
        if variant not in HOVER_VARIANTS:
            raise _bad(f"interactive(hover-focus).variant 只认：{'、'.join(HOVER_VARIANTS)}")
        items_raw = raw.get("items")
        if not isinstance(items_raw, list) or len(items_raw) < 3:
            raise _bad("interactive(hover-focus).items 至少需要 3 项")
        items, seen = [], set()
        for it in items_raw[:8]:
            if not isinstance(it, dict) or not KEY.fullmatch(str(it.get("id") or "")) or it["id"] in seen:
                raise _bad("interactive.items 每项要有唯一英文小写编号 id")
            seen.add(it["id"])
            items.append({
                "id": it["id"],
                "label": _str(it.get("label"), "物件标题", 24),
                **({"tag": _str(it.get("tag"), "短标签", 16)} if it.get("tag") else {}),
                "detail": _str(it.get("detail"), "聚焦说明", 140),
                "disabled": bool(it.get("disabled", False)),
            })
        return {**base, "variant": variant, "items": items}
    if kind == "compare-wipe":
        before_label = _str(raw.get("beforeLabel"), "左侧标签", 16)
        after_label = _str(raw.get("afterLabel"), "右侧标签", 16)
        if not before_label or not after_label:
            raise _bad("interactive(compare-wipe) 须提供 beforeLabel 与 afterLabel")
        stops_raw = raw.get("stops")
        if not isinstance(stops_raw, list) or len(stops_raw) < 2:
            raise _bad("interactive(compare-wipe).stops 至少需要 2 个对比要点")
        stops, seen = [], set()
        for s in stops_raw[:8]:
            if not isinstance(s, dict) or not KEY.fullmatch(str(s.get("id") or "")) or s["id"] in seen:
                raise _bad("interactive.stops 每项要有唯一英文小写编号 id")
            seen.add(s["id"])
            stops.append({
                "id": s["id"],
                "label": _str(s.get("label"), "对比要点", 24),
                "at": _coord(s.get("at"), "对比位置 at"),
                "before": _str(s.get("before"), "前态描述", 120),
                "after": _str(s.get("after"), "后态描述", 120),
                "locked": bool(s.get("locked", False)),
            })
        return {**base, "beforeLabel": before_label, "afterLabel": after_label, "stops": stops}
    # skeleton-load
    blocks_raw = raw.get("blocks")
    if not isinstance(blocks_raw, list) or len(blocks_raw) < 3:
        raise _bad("interactive(skeleton-load).blocks 至少需要 3 块")
    blocks, seen_b = [], set()
    for b in blocks_raw[:8]:
        if not isinstance(b, dict) or not KEY.fullmatch(str(b.get("id") or "")) or b["id"] in seen_b:
            raise _bad("interactive.blocks 每项要有唯一英文小写编号 id")
        seen_b.add(b["id"])
        bkind = _str(b.get("kind") or "card", "区块类型", 16)
        if bkind not in SKELETON_KINDS:
            raise _bad(f"interactive(skeleton-load).blocks[].kind 只认：{'、'.join(SKELETON_KINDS)}")
        blocks.append({
            "id": b["id"],
            "kind": bkind,
            "title": _str(b.get("title"), "区块标题", 28),
            "meta": _str(b.get("meta"), "区块副文案", 80),
            "fail": bool(b.get("fail", False)),
        })
    modes_raw = raw.get("modes")
    if not isinstance(modes_raw, list) or len(modes_raw) < 2:
        raise _bad("interactive(skeleton-load).modes 至少需要 2 种加载模式")
    modes, seen_m = [], set()
    for m in modes_raw[:4]:
        if not isinstance(m, dict) or not KEY.fullmatch(str(m.get("id") or "")) or m["id"] in seen_m:
            raise _bad("interactive.modes 每项要有唯一英文小写编号 id")
        seen_m.add(m["id"])
        modes.append({"id": m["id"], "label": _str(m.get("label"), "模式名", 24)})
    return {**base, "blocks": blocks, "modes": modes}


def _template_meta(raw: Any) -> dict[str, Any]:
    """T12 模板试换元数据：可替换槽位、锁定项、依赖与输出边界。"""
    if not isinstance(raw, dict):
        raise _bad("templateMeta 须为对象")
    slots_raw = raw.get("slots")
    if not isinstance(slots_raw, list) or not slots_raw:
        raise _bad("templateMeta.slots 至少需要 1 个槽位")
    slots = []
    for s in slots_raw[:16]:
        if not isinstance(s, dict) or not str(s.get("key") or "").strip():
            raise _bad("templateMeta.slots 每项要有 key")
        slots.append({
            "key": _str(s.get("key"), "槽位 key", 40),
            "label": _str(s.get("label"), "槽位名", 24),
            "effect": _str(s.get("effect"), "影响范围", 100),
            "example": _str(s.get("example"), "示例值", 80),
        })
    return {
        "slots": slots,
        "locked": [_str(x, "锁定项", 120) for x in (raw.get("locked") or [])[:10]],
        "deps": [_str(x, "依赖项", 120) for x in (raw.get("deps") or [])[:10]],
        "outputNote": _str(raw.get("outputNote"), "输出边界说明", 200),
    }


def _recipe_proof(root: Path, raw: Any) -> dict[str, Any]:
    """X04 只读 AI 配方对照证据校验（不伪造可调滑杆）。"""
    if not isinstance(raw, dict):
        raise _bad("recipeProof 须为对象")
    mode = _str(raw.get("mode") or "", "配方模式", 24)
    if mode not in RECIPE_MODES:
        raise _bad(f"recipeProof.mode 只认：{'、'.join(RECIPE_MODES)}")
    tool = _str(raw.get("tool"), "工具说明", 80)
    if not tool:
        raise _bad("recipeProof.tool 必填")
    inputs_raw = raw.get("inputs")
    if not isinstance(inputs_raw, list) or not (1 <= len(inputs_raw) <= 4):
        raise _bad("recipeProof.inputs 须为 1–4 项")
    inputs = []
    for it in inputs_raw:
        if not isinstance(it, dict):
            raise _bad("recipeProof.inputs 每项须为对象")
        role = _str(it.get("role") or "", "输入类型", 16)
        if role not in RECIPE_INPUT_ROLES:
            raise _bad(f"recipeProof.inputs[].role 只认：{'、'.join(RECIPE_INPUT_ROLES)}")
        label = _str(it.get("label"), "输入标题", 24)
        ref = str(it.get("media") or "").strip()
        text = _str(it.get("text"), "输入说明", 300) if it.get("text") else ""
        if not ref and not text:
            raise _bad("recipeProof.inputs 每项至少须提供 media 或 text 之一")
        if ref and (not MEDIA.fullmatch(ref) or not _media(root, ref)):
            raise _bad(f"recipeProof.inputs 的画面不存在：{ref}")
        inputs.append({"role": role, "label": label, **({"media": ref} if ref else {}), **({"text": text} if text else {})})

    outputs_raw = raw.get("outputs")
    if not isinstance(outputs_raw, list) or not (2 <= len(outputs_raw) <= 6):
        raise _bad("recipeProof.outputs 须为 2–6 项")
    outputs = []
    for it in outputs_raw:
        if not isinstance(it, dict):
            raise _bad("recipeProof.outputs 每项须为对象")
        ref = str(it.get("media") or "").strip()
        if not ref or not MEDIA.fullmatch(ref) or not _media(root, ref):
            raise _bad(f"recipeProof.outputs 的画面不存在：{ref or '空'}")
        check_txt = _str(it.get("check"), "输出核对要点", 140)
        if not check_txt:
            raise _bad("recipeProof.outputs 每项须写明 check 核对要点")
        outputs.append({"label": _str(it.get("label"), "输出标题", 24), "media": ref, "check": check_txt})

    locks_raw, free_raw = raw.get("locks"), raw.get("freeVars")
    if not isinstance(locks_raw, list) or not (1 <= len(locks_raw) <= 8):
        raise _bad("recipeProof.locks 须为 1–8 项")
    if not isinstance(free_raw, list) or not (1 <= len(free_raw) <= 8):
        raise _bad("recipeProof.freeVars 须为 1–8 项")
    out: dict[str, Any] = {
        "mode": mode,
        "tool": tool,
        **({"modelNote": _str(raw.get("modelNote"), "模型说明", 200)} if raw.get("modelNote") else {}),
        **({"outputNote": _str(raw.get("outputNote"), "输出边界说明", 200)} if raw.get("outputNote") else {}),
        "inputs": inputs,
        "outputs": outputs,
        "locks": [_str(x, "锁定约束", 100) for x in locks_raw],
        "freeVars": [_str(x, "允许变化", 100) for x in free_raw],
    }
    if fail := raw.get("failureExample"):
        if not isinstance(fail, dict):
            raise _bad("recipeProof.failureExample 须为对象")
        fref = str(fail.get("media") or "").strip()
        if not fref or not MEDIA.fullmatch(fref) or not _media(root, fref):
            raise _bad(f"recipeProof.failureExample 的画面不存在：{fref or '空'}")
        fnote = _str(fail.get("note"), "失败原因", 180)
        if not fnote:
            raise _bad("recipeProof.failureExample.note 必填")
        out["failureExample"] = {"media": fref, "note": fnote}
    if rels := raw.get("relatedAssets"):
        if not isinstance(rels, list) or len(rels) > 6:
            raise _bad("recipeProof.relatedAssets 最多 6 项")
        known = set(lib.all_ids(root))
        bad_rels = [str(x) for x in rels if str(x) not in known]
        if bad_rels:
            raise _bad(f"recipeProof.relatedAssets 含未知编号：{'、'.join(bad_rels)}")
        out["relatedAssets"] = [str(x) for x in rels]
    return out


def _fill_recipe_proof(root: Path, raw: dict[str, Any] | None, *, sk_idx: dict[str, Any] | None = None, s_idx: dict[str, Any] | None = None, every: dict[str, dict[str, Any]] | None = None) -> dict[str, Any] | None:
    """将 recipeProof 中的媒体引用解析为前端可用的 imageUrl/posterUrl，并补齐关联资产名称。"""
    if not raw:
        return None
    all_assets = every if every is not None else lib.load_all(root)

    def _pic(ref: str) -> dict[str, str]:
        m = _media(root, ref, sk_idx=sk_idx, s_idx=s_idx, every=all_assets) if ref else None
        if not m:
            return {}
        img_url = m.get("imageUrl") or m.get("posterUrl") or ""
        return {"imageUrl": img_url, "posterUrl": m.get("posterUrl") or img_url}

    inputs = [{**it, **(_pic(it["media"]) if it.get("media") else {})} for it in raw.get("inputs") or []]
    outputs = [{**it, **_pic(it["media"])} for it in raw.get("outputs") or []]
    out: dict[str, Any] = {**raw, "inputs": inputs, "outputs": outputs}
    if fail := raw.get("failureExample"):
        out["failureExample"] = {**fail, **_pic(fail["media"])}
    if rels := raw.get("relatedAssets"):
        out["relatedAssets"] = [{"id": aid, "name": all_assets[aid]["name"]} for aid in rels if aid in all_assets]
    return out


def _views(raw: dict[str, Any], ids: list[str]) -> dict[str, Any]:
    """另外能从哪些角度看，每个角度先看哪个画面、哪一段、注意什么。"""
    from tools import look_views
    out = {}
    for k, x in raw.items():
        if k not in look_views.TYPES or x.get("case") and x["case"] not in ids:
            raise _bad(f"角度 {k} 写错了，或者指向的画面不存在")
        out[k] = {"case": x.get("case") or "", **({"seg": int(x["seg"])} if x.get("seg") is not None else {}), "line": _str(x.get("line"), "这个角度看什么", 80)}
    return out


def _finite_nonneg(v: Any) -> bool:
    return not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v) and v >= 0


def _clean_anchors(raw: Any, cid: str, pic_a: dict[str, Any], pic_b: dict[str, Any]) -> dict[str, float]:
    """校验对照台双路锚点秒数，排除 bool、负数与超出已知视频时长的值。"""
    if not isinstance(raw, dict) or set(raw) != {"a", "b"}:
        raise _bad(f"对照 {cid} 的 anchors 必须包含且仅包含 a、b 两个秒数字段")
    out: dict[str, float] = {}
    for key, pic in (("a", pic_a), ("b", pic_b)):
        val = raw[key]
        if not _finite_nonneg(val):
            raise _bad(f"对照 {cid} 的锚点 {key} 必须是非负有效数字")
        fval = float(val)
        dur = (pic or {}).get("duration")
        if not isinstance(dur, bool) and isinstance(dur, (int, float)) and math.isfinite(dur) and dur > 0 and fval > float(dur):
            raise _bad(f"对照 {cid} 的锚点 {key}={fval:g} 超出视频时长 {float(dur):g} 秒")
        out[key] = fval
    return out


def _sound_lab(root: Path, lab: Any, *, owner_id: str = "") -> dict[str, Any]:
    """校验试听台配置（scenes / tracks / hits），供 pages.clean 与 ft 入库复用。"""
    if not isinstance(lab, dict):
        raise _bad("soundLab 须为对象")
    scenes = [str(x).strip() for x in (lab.get("scenes") or [])]
    if not scenes:
        raise _bad("soundLab.scenes 至少需要 1 个画面引用")
    if lost := [x for x in scenes if not MEDIA.fullmatch(x) or not _media(root, x)]:
        raise _bad(f"配声音的画面不存在：{lost[0]}")
    raw_tracks = lab.get("tracks") or []
    if not isinstance(raw_tracks, list) or not raw_tracks:
        raise _bad("soundLab.tracks 至少需要 1 条音轨")
    tracks: list[dict[str, str]] = []
    seen_ids: set[str] = set()
    for t in raw_tracks:
        if not isinstance(t, dict):
            raise _bad("soundLab.tracks 每项须为对象")
        tid = lib.get(root, t.get("id"))["id"]
        if tid in seen_ids:
            raise _bad(f"soundLab.tracks 音轨 ID 重复：{tid}")
        seen_ids.add(tid)
        tracks.append({"id": tid, "note": _str(t.get("note"), "声音说明", 40)})
    if owner_id and owner_id not in seen_ids:
        raise _bad(f"soundLab.tracks 必须包含本条音轨自身：{owner_id}")
    out: dict[str, Any] = {"scenes": scenes, "tracks": tracks}
    if lab.get("hits") is not None:
        if not isinstance(lab.get("hits"), dict):
            raise _bad("soundLab.hits 须为对象")
        hits = {str(k): v for k, v in lab["hits"].items()}
        if hits:
            if set(hits) - set(scenes) or not all(_finite_nonneg(v) for v in hits.values()):
                raise _bad("动作点要写在配声音的画面上，用非负秒数")
            out["hits"] = hits
    return out


def clean(root: Path, raw: dict[str, Any]) -> dict[str, Any]:
    a = lib.get(root, raw.get("id"))
    if odd := set(raw) - FIELDS:
        raise _bad(f"不认识的内容：{'、'.join(sorted(odd))}")
    out: dict[str, Any] = {"v": 1, "id": a["id"], **{k: _str(raw.get(k), k, n) for k, n in TEXTS.items() if raw.get(k)}}
    for k, (n, size) in LISTS.items():
        if raw.get(k):
            out[k] = [_str(x, k, size) for x in raw[k][:n]]
    if raw.get("coreTraits"):
        out["coreTraits"] = [{"label": _str(t.get("label"), "看点名", 12), "text": _str(t.get("text"), "看点", 80)} for t in raw["coreTraits"][:5]]
    for k, name in (("cases", "案例"), ("variants", "变体")):
        if raw.get(k):
            out[k] = [_case(root, c, f"{name} {c.get('id')}") for c in raw[k]]
    if raw.get("nearStyles"):
        out["nearStyles"] = [{**_case(root, c, f"相近风格 {c.get('id')}"), "styleId": lib.get(root, c.get("styleId"))["id"]} for c in raw["nearStyles"]]
    ids = [c["id"] for k in ("cases", "variants", "nearStyles") for c in out.get(k) or []]
    if len(set(ids)) != len(ids):
        raise _bad("案例编号有重复")
    pics = {c["id"]: _media(root, c["media"]) for k in ("cases", "variants", "nearStyles") for c in out.get(k) or []}
    rows = []
    for c in raw.get("comparisons") or []:
        near = [c.get("defaultA"), c.get("defaultB"), *(c.get("candidatesB") or [])]
        if not KEY.fullmatch(str(c.get("id") or "")) or set(near) - set(ids) or c["defaultB"] not in (c.get("candidatesB") or [c["defaultB"]]):
            raise _bad(f"对照 {c.get('id')} 里有不存在的案例")
        size = {(pics[i].get("width"), pics[i].get("height")) for i in near}
        if c.get("aligned") and (len(size) != 1 or any(pics[i]["mediaType"] != "image" for i in near)):
            raise _bad(f"对照 {c['id']} 说是像素对齐，但几张图尺寸不同")
        row = {"id": c["id"], **{k: _str(c.get(k), f"对照的 {k}", n) for k, n in COMPARE.items() if c.get(k)}, "defaultA": c["defaultA"], "defaultB": c["defaultB"], "aligned": bool(c.get("aligned")),
               "diffPoints": [_str(x, "差异", 120) for x in (c.get("diffPoints") or [])[:4]], "candidatesB": c.get("candidatesB") or [c["defaultB"]]}
        if "syncMode" in c and c.get("syncMode") is not None:
            mode = c.get("syncMode")
            if mode not in SYNC_MODES:
                raise _bad(f"对照 {c['id']} 的 syncMode 只认：{'、'.join(SYNC_MODES)}")
            row["syncMode"] = mode
        if "anchors" in c and c.get("anchors") is not None:
            row["anchors"] = _clean_anchors(c.get("anchors"), c["id"], pics[c["defaultA"]], pics[c["defaultB"]])
        if row.get("syncMode") == "anchor" and "anchors" not in row:
            raise _bad(f"对照 {c['id']} 使用 anchor 模式，必须提供 anchors（a、b 秒数）")
        rows.append(row)
    if rows:
        out["comparisons"] = rows
    if lab := raw.get("soundLab"):
        out["soundLab"] = _sound_lab(root, lab)
    if x := raw.get("camera"):
        if x.get("kind") not in CAMERAS:
            raise _bad(f"机位只认：{'、'.join(CAMERAS)}")
        out["camera"] = {"kind": x["kind"], "note": _str(x.get("note"), "机位说明", 120)}
        if x.get("moving"):  # 从第几秒走到第几秒；不写就按整段画
            a, b = x["moving"]
            if not 0 <= a < b:
                raise _bad("机位移动的起止秒数不对")
            out["camera"]["moving"] = [a, b]
    if x := raw.get("story"):
        out["story"] = _story(x)
    if x := raw.get("views"):
        out["views"] = _views(x, ids)
    if x := raw.get("layoutCompare"):
        out["layoutCompare"] = _layout_compare(x)
    if x := raw.get("gradeNotes"):
        out["gradeNotes"] = _grade_notes(x)
    if x := raw.get("interactive"):
        out["interactive"] = _interactive(x)
    if x := raw.get("templateMeta"):
        out["templateMeta"] = _template_meta(x)
    if x := raw.get("recipeProof"):
        out["recipeProof"] = _recipe_proof(root, x)
    return {**out, **{k: raw[k] for k in ("by", "at", "sourceKey") if raw.get(k)}}


def save(root: Path, raw: dict[str, Any], *, by: str = "library") -> dict[str, Any]:
    d = clean(root, raw) | {"by": raw.get("by") or by, "at": lib.now()}
    with lib.lock(root):
        folder(root).mkdir(parents=True, exist_ok=True)
        lib._cache._atomic_write_json(folder(root) / f"{d['id']}.json", d)
    return d


def remove(root: Path, aid: str) -> None:
    with lib.lock(root):
        (folder(root) / f"{lib._check_id(aid)}.json").unlink(missing_ok=True)


def check(root: Path) -> list[str]:
    out = []
    for i, d in load_all(root).items():
        try:
            if clean(root, d)["id"] != i or not (folder(root) / f"{i}.json").is_file():
                out.append(f"{i} 的编号和文件名对不上")
        except LookError as e:
            out.append(f"{i} {e}")
    return out


# ---------------------------------------------------------------- 画面

def _media(
    root: Path,
    ref: str,
    *,
    sk_idx: dict[str, Any] | None = None,
    s_idx: dict[str, Any] | None = None,
    shows_idx: dict[str, Any] | None = None,
    works_idx: dict[str, dict[str, Any]] | None = None,
    every: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """一个画面的地址、来路、能不能换内容。文件不在就返回空。"""
    from tools import look_api, look_slots as slots, look_works as works
    m = MEDIA.fullmatch(ref)
    if not m:
        return None
    kind, key = m[1], m[2]
    if kind == "sample":
        s = (s_idx if s_idx is not None else lib.samples(root)).get(key) or (shows_idx if shows_idx is not None else lib.shows(root)).get(key)
        w = look_api._wall(root, s) if s else None
        if not w or not w["loop"]:
            return None
        origin = "open" if (s.get("source") or {}).get("open") else "own"
        return {"mediaType": "live_video", "styleId": key.split("-")[0], "videoUrl": w["loop"], "posterUrl": w["poster"], "stageUrl": f"/looks/stage/{key}.html", "audioUrl": w["audio"] or "", "duration": w["duration"], "aspects": w["aspects"],
                "origin": origin, "grade": slots.sample_grade(root, s), "rights": "own", "rightsName": "能换成你的内容", "params": len(w["params"]), **({"sample": w} if "-" in key else {})}
    if kind == "file":
        aid, _, name = key.partition("/")
        x = next((x for x in media.view(root, aid) if x["file"] == name and not x["missing"]), None) if lib.ID_RE.fullmatch(aid) else None
        return x and _file(aid, x)
    if kind == "clip":
        hit = works.CLIP.fullmatch(key)
        w = (works_idx if works_idx is not None else works.load_all(root)).get(hit[1]) if hit else None
        c = next((c for c in w["clips"] if c["id"] == hit[2]), None) if w else None
        return c and _film(works.clip(w, c))
    a = (every if every is not None else lib.load_all(root)).get(key)
    k = lib.sketch(root, a, sk_idx, s_idx) if a else None
    return k and {"mediaType": "video", "styleId": key, "videoUrl": k["loop"], "posterUrl": k.get("poster") or "", "duration": None, "aspects": ["16:9"], "origin": "sketch", "grade": "principle", "rights": "reference", "rightsName": "只看个大概"}


def _file(aid: str, x: dict[str, Any]) -> dict[str, Any]:
    from tools import look_slots as slots
    is_html = x["type"] == "html"
    return {
        "mediaType": "html_demo" if is_html else x["type"],
        "styleId": aid,
        "videoUrl": x["url"] if x["type"] == "video" else "",
        "imageUrl": x["url"] if x["type"] == "image" else "",
        "audioUrl": x["url"] if x["type"] == "audio" else "",
        **({"htmlUrl": x["url"]} if is_html else {}),
        "posterUrl": x["poster"] or (x["url"] if x["type"] == "image" else ""),
        "duration": x.get("seconds"), "aspects": [], "width": x.get("width"), "height": x.get("height"),
        "origin": slots.file_origin(x), "grade": slots.file_grade(x), "rights": x.get("license") or "unknown", "rightsName": x["licenseName"],
    }


def _film(c: dict[str, Any]) -> dict[str, Any]:
    return {"mediaType": "film", "styleId": "", "work": c["work"], "player": c["player"], "url": c["url"], "posterUrl": "", "from": c["from"], "to": c["to"], "duration": round(c["to"] - c["from"], 1), "aspects": [],
            "origin": "work", "grade": "film", "rights": "reference", "rightsName": "仅供参考，不能放进作品", "checked": c["checked"]}


def _show(row: dict[str, Any]) -> dict[str, Any]:
    from tools import look_slots as slots
    sec = row.get("duration")
    return {"segments": [], "traits": [], "storyNote": "", **row, "originName": slots.ORIGINS[row["origin"]], "gradeName": slots.GRADES[row["grade"]], "durationLabel": f"{sec:g} 秒" if sec else ""}


# ---------------------------------------------------------------- 拼成一页

def _auto(
    root: Path,
    a: dict[str, Any],
    used: set[str],
    clips: list[dict[str, Any]],
    *,
    s_idx: dict[str, Any] | None = None,
    shows_idx: dict[str, Any] | None = None,
    sk_idx: dict[str, Any] | None = None,
    every: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """还没人写解说的画面也要能看：标题用文件自己的说明，不编。"""
    all_assets = every if every is not None else lib.load_all(root)
    aid, out = a["id"], []
    for c in clips:
        if (ref := f"clip:{c['ref']}") not in used:
            out.append({"id": f"film-{c['ref'].lower().replace('#', '-')}", "media": ref, **_film(c), "title": c["title"], "shortTitle": c["title"][:8], "storyNote": c["see"], "highlights": c["why"], "by": f"{c['author']}《{c['workTitle']}》"})
    s = (s_idx if s_idx is not None else lib.samples(root)).get(aid)
    if s and f"sample:{aid}" not in used and (m := _media(root, f"sample:{aid}", sk_idx=sk_idx, s_idx=s_idx, shows_idx=shows_idx, every=all_assets)):
        dur, spec = s["duration"], a.get("spec") or {}
        out.append({"id": "sample", "media": f"sample:{aid}", **m, "title": s.get("title") or a["name"], "shortTitle": "样片", "storyNote": s.get("note") or "",
                    "segments": [{"start": round(p["from"] * dur, 2), "end": round(p["to"] * dur, 2), "label": re.split(r"[，。；,;]", p["action"])[0][:14]} for p in (spec.get("phases") or [])[:5]]})
    aid_shows = {i: m for i, m in shows_idx.items() if i.startswith(f"{aid}-")} if shows_idx is not None else lib.shows(root, aid)
    for i, x in aid_shows.items():
        if f"sample:{i}" not in used and (m := _media(root, f"sample:{i}", sk_idx=sk_idx, s_idx=s_idx, shows_idx=shows_idx, every=all_assets)):
            out.append({"id": f"show-{i[-1]}", "media": f"sample:{i}", **m, "title": x["title"], "shortTitle": x["title"][:8], "storyNote": x.get("note") or ""})
    all_files = [x for x in media.view(root, aid) if not x["missing"]]
    files = [x for x in all_files if not x.get("superseded")] or all_files
    by = {x["role"]: x for x in files}
    if by.get("before", {}).get("type") == by.get("after", {}).get("type") == "image":
        x, y = by["before"], by["after"]
        out.append({"id": "pair", "media": "", **_file(aid, y), "mediaType": "before_after", "beforeUrl": x["url"], "afterUrl": y["url"], "beforeLabel": x.get("subject") or "处理前", "afterLabel": y.get("subject") or "处理后", "title": "前后对照", "shortTitle": "前后对照", "storyNote": y.get("alt") or ""})
        files = [f for f in files if f not in (x, y)]
    if by.get("a", {}).get("type") == by.get("b", {}).get("type") == "video":
        x, y = by["a"], by["b"]
        out.append({"id": "cut", "media": "", **_file(aid, x), "mediaType": "ab_video", "shotAUrl": x["url"], "shotAPoster": x["poster"], "shotALabel": x.get("subject") or "前一个镜头", "shotBUrl": y["url"], "shotBPoster": y["poster"], "shotBLabel": y.get("subject") or "后一个镜头", "title": "前后两个镜头", "shortTitle": "前后镜头", "storyNote": x.get("alt") or ""})
        files = [f for f in files if f not in (x, y)]
    for n, x in enumerate(files, 1):
        if x["role"] != "variant" and (ref := f"file:{aid}/{x['file']}") not in used:
            out.append({"id": f"file-{n}", "media": ref, **_file(aid, x), "title": x.get("subject") or f"示例 {n}", "shortTitle": (x.get("subject") or f"示例 {n}")[:8], "storyNote": x.get("alt") or ""})
    if not s and a["kind"] != "tech" and f"sketch:{aid}" not in used and (m := _media(root, f"sketch:{aid}", sk_idx=sk_idx, s_idx=s_idx, shows_idx=shows_idx, every=all_assets)):
        out.append({"id": "sketch", "media": f"sketch:{aid}", **m, "title": "动作示意", "shortTitle": "示意"})
    for n, x in enumerate(lib.tech_demos(root, a) if a["kind"] == "tech" else [], 1):
        if x.get("loop"):
            out.append({"id": f"demo-{n}", "media": "", "mediaType": "video", "styleId": aid, "videoUrl": x["loop"], "posterUrl": x.get("poster") or "", "duration": None, "aspects": [], "origin": "demo", "grade": "principle", "rights": "reference", "rightsName": f"授权：{x['license']}" if x.get("license") else "",
                        "title": x["name"], "shortTitle": x["name"][:8], "storyNote": x.get("text") or "", "demo": x["id"]})
    return out


def _picture(root: Path, aid: str) -> dict[str, Any] | None:
    """代表这一条的一张画面：样片、示例（优先非 audio/html；前后对照优先展示处理后），都没有才用含 poster 的 html 或示意。"""
    if m := _media(root, f"sample:{aid}"):
        return m
    all_rows = [x for x in media.view(root, aid) if not x["missing"]]
    active = [x for x in all_rows if not x.get("superseded")] or all_rows
    visual = [x for x in active if x["type"] not in ("audio", "html")]
    x = next((r for r in visual if r.get("role") == "after"), visual[0] if visual else None)
    if x is None:
        x = next((r for r in active if r["type"] == "html" and r.get("poster")), None)
    return _file(aid, x) if x else _media(root, f"sketch:{aid}")


def near(root: Path, a: dict[str, Any], used: set[str], count: int = 4, *, every: dict[str, dict[str, Any]] | None = None, places: dict[str, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """同一个专业库里相近的几条，要有画面。宁可少，不跨库凑数。"""
    from tools import look_recommend as rec
    every = every if every is not None else lib.load_all(root)
    places = places if places is not None else {i: tax.place(root, x) for i, x in every.items()}
    me, out = places[a["id"]], []
    where = {i: p for i, x in every.items() if i != a["id"] and i not in used and (p := places[i])["lib"] == me["lib"] and (me["lib"] or x["kind"] == a["kind"])}
    order = [r["id"] for r in rec.similar(root, a["id"], count=24) if r["id"] in where]
    order.sort(key=lambda i: where[i]["sub"] != me["sub"])
    if me["lib"]:
        order += sorted((i for i, p in where.items() if i not in order), key=lambda i: (where[i]["sub"] != me["sub"], i))
    for i in order:
        if len(out) >= count:
            break
        x = every[i]
        m = _picture(root, i)
        if m:
            out.append(_show({"id": f"near-{i.lower()}", **m, "styleId": i, "styleName": x["name"], "title": x["name"], "shortTitle": x["name"][:8], "diffSummary": lib.line(x)}))
    return out


def sound(root: Path, a: dict[str, Any], plan: dict[str, Any] | None, *, every: dict[str, dict[str, Any]] | None = None) -> dict[str, Any] | None:
    """声音条目的试听台：自己和同类的几条，按实测响度算出一样响时各该开多大。配什么画面要有人指定，不自动借一段。"""
    every = every if every is not None else lib.load_all(root)
    first = lambda i: next((x for x in media.view(root, i) if x["type"] == "audio" and not x["missing"]), None)  # noqa: E731
    if not first(a["id"]):
        return None
    if plan:
        ask = [(t["id"], t.get("note") or "") for t in plan.get("tracks") or []]
    else:
        me = tax.place(root, a)
        same = sorted((i for i, x in every.items() if i != a["id"] and x["kind"] == a["kind"] and tax.place(root, x)["lib"] == me["lib"] and first(i)), key=lambda i: (tax.place(root, every[i])["sub"] != me["sub"], i))
        ask = [(i, lib.line(every[i])) for i in [a["id"], *same[:3]]]
    rows = [(i, note, x) for i, note in ask if i in every and (x := first(i))]
    loud = [x.get("lufs") for _, _, x in rows]
    low = min(loud) if all(v is not None for v in loud) else None
    tracks = [{"id": i, "title": every[i]["name"], "url": x["url"], "duration": x.get("seconds") or 0, "note": note, "lufs": x.get("lufs"), "gain": round(10 ** ((low - x["lufs"]) / 20), 3) if low is not None else None} for i, note, x in rows]
    scenes = []
    for ref in (plan or {}).get("scenes") or []:
        if m := _media(root, ref):
            sid = m["styleId"]
            hit = (plan.get("hits") or {}).get(ref)
            scenes.append({"id": sid, "name": every[sid]["name"], "url": m["videoUrl"], "poster": m["posterUrl"], "duration": m["duration"], **({"hit": hit} if hit is not None else {})})
    return {"tracks": tracks, "scenes": scenes}


def words(a: dict[str, Any], spec: dict[str, Any], names: dict[str, str]) -> dict[str, Any]:
    """没有画面的条目，把做法写清楚，不放空播放器。"""
    return {"plain": spec.get("plain") or spec.get("oneLine") or lib.line(a), "steps": [p["action"] for p in (spec.get("phases") or [])[:5] if p.get("action")] or (spec.get("steps") or [])[:5],
            "detail": [[names.get(k, k), v] for k, v in (spec.get("detail") or {}).items()][:6]}


def build(root: Path, aid: str, every: dict[str, dict[str, Any]] | None = None, *, view: str = "", entry: str = "", with_near: bool = True, box: dict[str, Any] | None = None) -> dict[str, Any]:
    from tools import look_resolve, look_slots as slots, look_views as views, look_works as works
    all_assets = every if every is not None else lib.load_all(root)
    a = all_assets[aid]
    s_idx = box["samples"] if box else None
    sk_idx = box["sketches"] if box else None
    shows_idx = box["shows"] if box else None
    m_own = (s_idx if s_idx is not None else lib.samples(root)).get(aid)
    if s_idx is not None and not m_own and a["kind"] != "tech":
        k = lib.sketch(root, a, sk_idx, s_idx)
        shown = k["from"] if k else aid
        from tools import look_sketch
        m_own = s_idx.get(shown) or look_sketch.live_manifest(root, shown)
    spec = look_resolve.filled(root, a, manifest=m_own if s_idx is not None else None).get("spec") or {}
    p = (box["pages"].get(aid) or {}) if box else load(root, aid)
    place = tax.place(root, a)
    libs = tax.libs(root)
    works_idx: dict[str, dict[str, Any]] | None = None

    def _works() -> dict[str, dict[str, Any]]:
        nonlocal works_idx
        if works_idx is None:
            works_idx = works.load_all(root)
        return works_idx

    def fill(rows: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
        filled_rows = []
        for c in rows or []:
            w_idx = _works() if c["media"].startswith("clip:") else None
            m = _media(root, c["media"], sk_idx=sk_idx, s_idx=s_idx, shows_idx=shows_idx, works_idx=w_idx, every=all_assets)
            if m:
                extra = {"by": "《{}》".format(_works()[m["work"]]["title"])} if m["mediaType"] == "film" else {}
                filled_rows.append(_show({**c, **m, **extra, "styleId": c.get("styleId") or m["styleId"]}))
        return filled_rows

    cases, variants, close = fill(p.get("cases")), fill(p.get("variants")), fill(p.get("nearStyles"))
    for c in close:
        c["styleName"] = all_assets[c["styleId"]]["name"]
    used = {c["media"] for c in [*(p.get("cases") or []), *(p.get("variants") or [])]}
    clips = (box["clips"] if box else works.by_ref(root)).get(aid, [])
    auto = [_show(c) for c in _auto(root, a, used, clips, s_idx=s_idx, shows_idx=shows_idx, sk_idx=sk_idx, every=all_assets)]
    films = [c for c in [*cases, *auto] if c["grade"] == "film"]
    rank = {"applied": 0, "principle": 1}
    cases = [*films, *[c for c in cases if c["grade"] != "film"], *sorted((c for c in auto if c["grade"] != "film"), key=lambda c: rank[c["grade"]])]
    close = close or (near(root, a, {c["styleId"] for c in cases}, every=all_assets) if with_near else [])
    known = {c["id"] for c in [*cases, *variants, *close]}
    compare = [c for c in p.get("comparisons") or [] if {c["defaultA"], c["defaultB"]} <= known]
    seen = [c for c in cases if c["mediaType"] in ("live_video", "video", "image")]
    if len(seen) > 1 and not compare:
        compare.append({"id": "cases", "title": "换个题材看", "subtitle": "同一条，不同画面", "defaultA": seen[0]["id"], "defaultB": seen[1]["id"], "aligned": False, "diffPoints": [], "candidatesB": [c["id"] for c in seen[1:]]})
    if seen and close and not any(set(c["candidatesB"]) & {x["id"] for x in close} for c in compare):
        compare.append({"id": "near", "title": "和相近的比", "subtitle": close[0]["styleName"], "defaultA": seen[0]["id"], "defaultB": close[0]["id"], "aligned": False, "diffPoints": [], "candidatesB": [c["id"] for c in close]})
    tech, fit = spec.get("tech") or {}, spec.get("fit") or {}
    split = lambda v: [x.strip() for x in (re.split(r"[、,，;；/]", v) if isinstance(v, str) else v or []) if x and x.strip()]  # noqa: E731
    kinds = {c["mediaType"] for c in cases}
    lab = sound(root, a, p.get("soundLab"), every=all_assets)
    place_name = (libs.get(place["lib"]) or {}).get("name") or ("实现技术" if a["kind"] == "tech" else "待整理")
    out = {
        "id": aid, "name": a["name"], "kind": a["kind"], "revision": a["revision"], "written": bool(p), "category": place_name, "sub": place.get("sub") or "",
        "mode": "text" if not kinds else "sound" if kinds == {"audio"} else "still" if kinds <= {"image", "before_after"} else "motion",
        "enName": p.get("enName") or (spec.get("en") or {}).get("name") or "",
        "definition": p.get("definition") or spec.get("oneLine") or lib.line(a),
        "coreTraits": p.get("coreTraits") or [{"label": "", "text": x} for x in (spec.get("core") or [])[:3]],
        "fitTasks": p.get("fitTasks") or (split(a.get("use")) or split(fit.get("types")))[:4],
        "fitLimit": p.get("fitLimit") or (spec.get("unfit") or [""])[0],
        "whyItWorks": p.get("whyItWorks") or spec.get("principle") or spec.get("why") or tech.get("principle") or "",
        "howToMake": p.get("howToMake") or (tech.get("when") if a["kind"] == "tech" else spec.get("build") or list((spec.get("detail") or {}).values()) or spec.get("steps")) or [],
        "commonPitfalls": p.get("commonPitfalls") or ([f"{x['wrong']}。改法：{x['fix']}" for x in tech.get("pitfalls") or []] if a["kind"] == "tech" else spec.get("mistakes")) or [],
        "techParams": tech.get("params") or [],
        "traits": [{"dim": d, "label": lib.DIMS[d], "value": x, "scope": ""} for d, x in (spec.get("dims") or {}).items()],
        "cases": cases, "variants": variants, "nearStyles": close, "comparisons": compare,
        "soundLab": lab, "text": None if cases else words(a, spec, (libs.get(place["lib"]) or {}).get("detail") or {}),
        "slots": slots.of(root, aid, box), "views": p.get("views") or {}, "story": p.get("story"), "camera": {**p["camera"], "name": CAMERAS[p["camera"]["kind"]]} if p.get("camera") else None,
        "layoutCompare": p.get("layoutCompare"), "gradeNotes": p.get("gradeNotes"), "interactive": p.get("interactive"), "templateMeta": p.get("templateMeta"),
        "recipeProof": _fill_recipe_proof(root, p.get("recipeProof"), sk_idx=sk_idx, s_idx=s_idx, every=all_assets),
    }
    out["view"] = views.resolve(root, a, out, (s_idx if s_idx is not None else lib.samples(root)).get(aid), view=view, entry=entry)
    need = {"definition": "一句话定义", "coreTraits": "看得出的特点", "whyItWorks": "为什么有效", "howToMake": "怎么做", "commonPitfalls": "常见失败"}
    out["blank"] = [n for k, n in need.items() if not out[k]]
    return out


DEFERRED_LIBS = {"A03", "A04", "X03"}


def quality_report(root: Path) -> dict[str, Any]:
    """只读输出详情页 v2 四档质量分层报告与 S 风格双语完整度快照。"""
    from collections import Counter
    from tools import look_views as views

    every = lib.load_all(root)
    pages_map = load_all(root)
    samples = lib.samples(root)
    box = {"pages": pages_map, "samples": samples, "works": {}, "clips": {}, "sketches": lib.sketch_index(root), "every": every}
    rows = views.ledger(root)
    view_by_id = {r["id"]: r for r in rows}

    tiers = Counter()
    deferred = 0
    s_bilingual = Counter()
    s_total = 0

    for aid, a in every.items():
        if a["kind"] == "style":
            s_total += 1
            p = pages_map.get(aid) or {}
            for k in ("enName", "definition", "whyItWorks", "generalPromptZh", "generalPromptEn"):
                if p.get(k):
                    s_bilingual[k] += 1
        place_lib = tax.place(root, a).get("lib") or ""
        if place_lib in DEFERRED_LIBS:
            deferred += 1
            continue
        p = pages_map.get(aid) or {}
        vr = view_by_id.get(aid)
        vstate = vr["state"] if vr else ""
        has_core = bool(p.get("definition") and p.get("whyItWorks") and p.get("howToMake") and p.get("commonPitfalls"))
        has_special = bool(
            p.get("layoutCompare") or p.get("gradeNotes") or p.get("camera")
            or p.get("story") or p.get("interactive") or p.get("recipeProof")
            or p.get("soundLab") or (aid in samples)
        )
        has_any_text = bool(p.get("definition") or p.get("whyItWorks") or (a.get("spec") or {}).get("oneLine"))
        if vstate == "full" and has_core and has_special:
            tiers["S"] += 1
        elif vstate == "full" and has_any_text:
            tiers["A"] += 1
        elif vstate in ("full", "part") or aid in samples or bool(p.get("cases")):
            tiers["B"] += 1
        else:
            tiers["C"] += 1

    active = sum(tiers.values())
    by_view: dict[str, dict[str, int]] = {}
    for r in rows:
        t = by_view.setdefault(r["type"], {"total": 0, "full": 0, "part": 0, "none": 0})
        t["total"] += 1
        t[r["state"]] = t.get(r["state"], 0) + 1

    return {
        "totalAssets": len(every),
        "activeAssets": active,
        "deferredAssets": deferred,
        "tiers": {k: tiers[k] for k in ("S", "A", "B", "C")},
        "sTotal": s_total,
        "sBilingual": dict(s_bilingual),
        "views": by_view,
    }


def main(argv: list[str] | None = None) -> int:
    import json
    import sys
    args = argv if argv is not None else sys.argv[1:]
    cmd = args[0] if args else "check"
    root = Path(__file__).resolve().parents[1]
    if cmd == "check":
        bad = check(root)
        print("\n".join(bad) or f"{len(load_all(root))} 份详情页校验通过，没有问题")
        return 1 if bad else 0
    if cmd == "tier":
        rep = quality_report(root)
        t = rep["tiers"]
        print(f"资产总计 {rep['totalAssets']}（纳管 {rep['activeAssets']}，暂缓库 {rep['deferredAssets']}）")
        print(f"四档分布：S={t['S']} | A={t['A']} | B={t['B']} | C={t['C']}")
        print(f"S 风格双语（共 {rep['sTotal']}）：{json.dumps(rep['sBilingual'], ensure_ascii=False)}")
        for k in sorted(rep["views"]):
            v = rep["views"][k]
            print(f"  {k}: full {v['full']}/{v['total']} (part={v['part']}, none={v['none']})")
        return 0
    print("用法：python -m tools.look_pages [check|tier]")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
