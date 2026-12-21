"""项目级美术意向和逐镜导演提示。选择仅用于预演与简报，不改成片和共享风格。"""
from __future__ import annotations

import json
import re
from pathlib import Path

from tools import _cache, continuity, cinema

ROUTES = {
    "optics": {"name": "暗房光圈", "motion": "光圈打开，红线扫过焦点", "use": "核验、揭示、寻找差异", "risk": "连续使用容易让每一镜都像在核验"},
    "ridge": {"name": "纸上远山", "motion": "前后纸层错移，日轮升起", "use": "空间、时间、回忆", "risk": "写意景物可能削弱具体的因果关系"},
    "fold": {"name": "蓝调折面", "motion": "折面扭转，在重音处回弹", "use": "结构、循环、抽象变化", "risk": "抽象运动可能抢走数字的注意力"},
}


RENDER_ROUTES = (*ROUTES, "cinema")
BLOCKING = {"solo": "单一焦点", "split": "错位切分", "pair": "双向对照", "join": "聚拢成组"}


def _blocking(title):
    if re.search(r"对不上|分歧|错位|撕裂|断开|破碎|失衡|缺口", title):
        return "split"
    if re.search(r"对比|[vV][sS]|差距|前后|两种|比较", title):
        return "pair"
    if re.search(r"证据链|收束|汇合|整合|关联|合并|闭环|串联|连接|聚合", title):
        return "join"
    return "solo"


def _path(project: Path):
    path = project / "review/art-direction.json"
    if path.resolve() != path:
        raise ValueError("选稿文件路径异常")
    return path


def selection(project: Path):
    path = _path(project)
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("route") not in (*RENDER_ROUTES, "board"):
        raise ValueError("无法识别已存的选稿，原记录已保留")
    return data


def _focus(title):
    parts = [x.strip() for x in re.split(r"[·｜|]", title) if x.strip()]
    lead = parts[0] if len(parts) > 1 else ""
    main = parts[-1] if parts else title
    if len(main) > 12:
        clauses = re.split(r"[，。！？、；：,!?;:\n]", main)
        main = next((s for s in clauses if 2 <= len(s) <= 12), main)
    return lead, main


def annotate(project: Path, rows: list, sb: dict, script: str, fps: int):
    saved = selection(project)
    route = saved.get("route", "board")
    basis = _cache.hash_payload([script, rows, fps, sb.get("memoryDevice")])
    stale = bool(saved and saved.get("basis") != basis)
    active = "board" if stale else route
    choices = {} if stale else saved.get("overrides", {})
    for i, row in enumerate(rows):
        if row.get("gap"):
            continue
        start, end = row["startFrame"], row["endFrameExclusive"]
        lead, focus = _focus(row["title"])
        if lead in ("钩子", "收束", "结尾", "片头", "片尾", "铺垫", "开场", "转折", "引入"):
            lead = ""
        blocking = _blocking(row["title"])
        options = choices.get(str(i), {})
        base_focus = focus
        focus = options.get("focus") or focus
        cues = row["cues"]
        target = start + int((end-start)*.48)
        # 有锚字落在主词内时优先用它。没有就回到明确的原分镜动作点。
        hit = [c for c in cues if c.get("anchorText") and c["anchorText"] in base_focus]
        cue = min(hit or cues, key=lambda c: abs(c["frame"]-target), default=None)
        default = cue["frame"] if cue else target
        landing = options.get("landing", default)
        cue = next((c for c in cues if c["frame"] == landing), None)
        row["direction"] = {"route": active, "focus": focus, "lead": lead, "landing": landing,
                            "motif": continuity.motif(row["title"]),
                            "anchor": (cue.get("label") or cue.get("anchorText") or "") if cue else "",
                            "blocking": options.get("blocking", blocking),
                            "defaults": {"focus": base_focus, "landing": default, "blocking": blocking},
                            "custom": bool(options)}
    cards = []
    for i, row in enumerate(rows):
        if row.get("gap"):
            continue
        d = row["direction"]
        words = d["focus"] + "".join(l["text"] for l in row["lines"])
        if re.search(r"合同|材料|证据|调查|核对|真假|风险|票据|真相|查验|实质|留痕", words):
            best, why = "optics", "核对信息时，让视线跟随扫描线停在差异处。"
        elif re.search(r"山|水|风|四季|记忆|远方|时间|过去|回忆|自然|旅|日落", words):
            best, why = "ridge", "可以用远近层次拉开时间或空间距离。"
        elif re.search(r"对比|差别|分成|拆|循环|结构|增长|变化|比例|[0-9%]|vs", words):
            best, why = "fold", "用折面展开提示结构变化，数量关系仍需准确绘制。"
        else:
            best, why = "", "本镜缺少明显的题材线索，先核对主角和叙事目的。"
        warnings = []
        if len(re.sub(r"\s+", "", d["focus"])) > 8:
            warnings.append("主词偏长，提炼一个关键词，把完整句留给口播。")
        if row["endFrameExclusive"]-d["landing"] < .55*fps:
            warnings.append("动作后留给观众的时间不足 0.55 秒，核对是否读得完。")
        if i > 1 and all(len(x["cues"]) == len(row["cues"]) and
                         abs((x["endFrameExclusive"]-x["startFrame"]) -
                             (row["endFrameExclusive"]-row["startFrame"])) <= .1*fps for x in rows[i-2:i]):
            warnings.append("连续三段时长与动作数相近，听一遍是否需要停顿或改变景别。")
        nxt = rows[i+1].get("direction") if i+1 < len(rows) else None
        bridge = (f'从「{d["focus"]}」转到「{nxt["focus"]}」，让同一物件改变用途，或在重音处切断。'
                  if nxt else "动作收住后留出辨认主词的时间，检查最后一帧。")
        if nxt and nxt["blocking"] == "pair":
            bridge = f'保留「{d["focus"]}」作共同起点，再沿中轴分出「{nxt["focus"]}」的两条路径。'
        elif nxt and nxt["blocking"] == "join":
            bridge = f'让「{d["focus"]}」的元素逐个靠拢，把最后一次扣合留给「{nxt["focus"]}」。'
        elif nxt and d["blocking"] == "split":
            bridge = f'先让「{d["focus"]}」错开，下一镜沿同一条切线对齐「{nxt["focus"]}」。'
        # 相同题材可以由不同的镜头任务驱动，不根据喜好给样式打分。
        if re.search(r"对比|[vV][sS]|差距", d["focus"]):
            best, why = "fold", "本镜需要对照，试着用折面的两侧组织差异，让两个结果先后落定。"
        cards.append({"index": i, "suggestion": best, "why": why, "bridge": bridge, "checks": warnings})
    studio = cinema.annotate(rows, {} if stale else saved.get("studio", {}))
    links = {} if stale else saved.get("links", {})
    joins = continuity.bind(rows, fps, links)
    return {"studio":studio, "links": links, "joins": joins, "modes": continuity.MODES, "route": active, "routes": ROUTES, "blocking": BLOCKING, "basis": basis, "memory": sb.get("memoryDevice") or "",
            "note": "" if stale else saved.get("note", ""), "stale": stale, "cards": cards,
            "overrides": choices, "saved": saved if stale else None}


def save(project, current, body):
    if current["readonly"]:
        raise PermissionError(current["readonly"])
    if not isinstance(body, dict) or body.get("revision") != current["revision"]:
        raise FileExistsError("工程或选稿已变化，请重新打开后核对")
    route, note = body.get("route"), body.get("note", "")
    if route not in (*RENDER_ROUTES, "board") or not isinstance(note, str) or len(note) > 400:
        raise ValueError("请选择美术方向，说明限 400 字")
    overrides = body.get("overrides", {})
    if not isinstance(overrides, dict):
        raise ValueError("请检查各镜的主词和重音")
    valid = {}
    for k, v in overrides.items():
        if not re.fullmatch(r"0|[1-9][0-9]{0,5}", str(k)) or int(k) >= len(current["shots"]) or not isinstance(v, dict):
            raise ValueError("镜头不存在")
        shot = current["shots"][int(k)]
        if shot.get("gap"):
            raise ValueError("空档不能选稿")
        entry = {}
        if "focus" in v:
            text = v["focus"]
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 12:
                raise ValueError("主词限 1 至 12 字")
            entry["focus"] = text.strip()
        if "blocking" in v:
            if not isinstance(v["blocking"], str) or v["blocking"] not in BLOCKING:
                raise ValueError("请选择镜头动作")
            entry["blocking"] = v["blocking"]
        if "landing" in v:
            frame = v["landing"]
            if type(frame) is not int or not shot["startFrame"] <= frame < shot["endFrameExclusive"]:
                raise ValueError("动作落点必须在本镜内")
            entry["landing"] = frame
        if entry:
            valid[k] = entry
    links = continuity.validate(current["art"], body.get("links", current["art"]["links"]))
    studio = cinema.settings(body.get("studio",current["art"]["studio"]["settings"]),current["shots"])
    _cache._atomic_write_json(_path(project), {"studio":studio, "links":links, "basis": current["art"]["basis"], "route": route,
                                               "note": " ".join(note.split()), "overrides": valid})
