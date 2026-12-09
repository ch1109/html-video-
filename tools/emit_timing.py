#!/usr/bin/env python3
"""校验 storyboard 帧区间并由 audio-timestamps 生成 composition/timing.js（R4.4/R4.5）。

- Shot 必须从 0 开始左闭右开连续、不重叠，总长覆盖口播结束（含 audioOffsetFrames）。
- cue 以 anchor 绑定对齐 token；帧值与时间戳不一致即报 CUE_ANCHOR_DRIFT（防止重对齐后漂移）。
- 字幕按中文标点分组，忠实原文（只去掉句末标点），组间无重叠。
用法：emit_timing.py --project P
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import logging
import re
from pathlib import Path

import jieba

jieba.setLogLevel(logging.WARNING)

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._project import tokens_path  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

BREAKS = set("，。！？；：,.!?;:")
HEADER = "/* 自动生成：tools/emit_timing.py ← plan/storyboard.json + plan/audio-timestamps.json。禁止手改。 */\n"


def max_caption_chars(tokens: dict, padding: int = 48) -> int:
    """字幕带可容纳的单行最大字数 = (带宽 − 内边距) ÷ 字幕字号（中文等宽近似）。"""
    sa, w = tokens["safeArea"], tokens["canvas"]["width"]
    cb = sa.get("captionBand", {})
    width = w - cb.get("left", sa["left"]) - cb.get("right", sa["right"]) - padding
    return max(1, int(width // tokens["typography"]["scale"]["caption"]))


def _tokenizer(words: list[str] | None):
    """storyboard.captionWords 补充词（如「业务线」）：用独立分词器，不污染全局词典。"""
    if not words:
        return jieba
    tk = jieba.Tokenizer()
    for w in words:
        tk.add_word(w)
    return tk


def _word_breaks(group: list[dict], tk=jieba) -> set[int]:
    """可断点：既是 jieba 词边界又是 token 边界的 token 下标（中文断句按语义，editing-grammar §3）。"""
    text = "".join(t["text"] for t in group)
    ends, pos = set(), 0
    for w in tk.cut(text, HMM=False):
        pos += len(w)
        ends.add(pos)
    out, pos = set(), 0
    for i, t in enumerate(group):
        pos += len(t["text"])
        if pos in ends:
            out.add(i + 1)
    return out


def _chunks(group: list[dict], max_chars: int | None, tk=jieba) -> list[list[dict]]:
    lens = [len(t["text"]) for t in group]
    total = sum(lens)
    if not max_chars or total <= max_chars:
        return [group]
    breaks = _word_breaks(group, tk)
    out, start = [], 0
    while start < len(group):
        remain = sum(lens[start:])
        if remain <= max_chars:
            out.append(group[start:])
            break
        parts = -(-remain // max_chars)
        ideal = remain / parts
        best, acc = None, 0
        for j in range(start, len(group)):
            acc += lens[j]
            if acc > max_chars:
                break
            if (j + 1) in breaks and (best is None or abs(acc - ideal) < abs(best[1] - ideal)):
                best = (j + 1, acc)
        if best is None:  # 单个词超过上限：退化为按字数截断
            acc, j = 0, start
            while j < len(group) and acc + lens[j] <= max_chars:
                acc += lens[j]
                j += 1
            best = (max(j, start + 1), acc)
        out.append(group[start:best[0]])
        start = best[0]
    return out


def caption_groups(ts: dict, offset: int, max_chars: int | None = None, words: list[str] | None = None) -> list[dict]:
    tk = _tokenizer(words)
    sentences, cur = [], []
    toks = ts["tokens"]
    for i, t in enumerate(toks):
        cur.append(t)
        if any(ch in BREAKS for ch in t.get("punct", "")) or i == len(toks) - 1:
            sentences.append(cur)
            cur = []
    groups = []
    for sent in sentences:
        for chunk in _chunks(sent, max_chars, tk):
            text = "".join(x.get("lead", "") * (k == 0) + x["text"] + x.get("punct", "") for k, x in enumerate(chunk))
            groups.append({"text": text.rstrip("".join(BREAKS)), "startFrame": chunk[0]["startFrame"] + offset,
                           "lastEnd": chunk[-1]["endFrameExclusive"] + offset})
    for i, g in enumerate(groups):
        g["endFrameExclusive"] = groups[i + 1]["startFrame"] if i + 1 < len(groups) else g["lastEnd"]
        del g["lastEnd"]
    return groups


def _shots(sb: dict) -> list[dict]:
    return [sh for sc in sb["scenes"] for sh in sc["shots"]]


class TimingError(ValueError):
    pass


def anchor_frame(ts: dict, anchor: dict, offset: int) -> int:
    tok = ts["tokens"][anchor["token"]]
    return (tok["startFrame"] if anchor.get("edge", "start") == "start" else tok["endFrameExclusive"]) + offset


def _anchor_text_issue(ts: dict, anchor: dict, sid: str, what: str) -> dict | None:
    """锚点记录的文字须与该下标 token 一致：脚本改动后下标失效时宁可报错也不静默移位。"""
    if anchor["token"] >= len(ts["tokens"]):
        return {"code": "ANCHOR_TEXT_MISMATCH", "shotId": sid, "message": f"{what} token {anchor['token']} 越界"}
    tok = ts["tokens"][anchor["token"]]
    if "text" in anchor and anchor["text"] != tok["text"]:
        return {"code": "ANCHOR_TEXT_MISMATCH", "shotId": sid,
                "message": f"{what} 锚点文字「{anchor['text']}」≠ token {anchor['token']}「{tok['text']}」"}
    return None


def rebase(sb: dict, ts: dict) -> tuple[dict, list[dict]]:
    """重对齐后按锚点重新推导 cue 帧与带 startAnchor 的镜头边界（前镜 end 随之移动）。返回新对象与变更清单。"""
    new = json.loads(json.dumps(sb))
    offset = new.get("audioOffsetFrames", 0)
    shots = _shots(new)
    changes: list[dict] = []
    for k, sh in enumerate(shots):
        sa = sh.get("startAnchor")
        anchors = ([("shot", sa)] if sa else []) + [("cue", c["anchor"]) for c in sh.get("cues", []) if c.get("anchor")]
        for what, a in anchors:
            bad = _anchor_text_issue(ts, a, sh["shotId"], what)
            if bad:
                raise TimingError(bad["message"])
        if sa and k > 0:
            f = anchor_frame(ts, sa, offset)
            if f != sh["startFrame"]:
                changes.append({"field": f"shot:{sh['shotId']}.startFrame", "from": sh["startFrame"], "to": f})
                sh["startFrame"] = shots[k - 1]["endFrameExclusive"] = f
        for cue in sh.get("cues", []):
            if cue.get("anchor"):
                f = anchor_frame(ts, cue["anchor"], offset)
                if f != cue["frame"]:
                    changes.append({"field": f"cue:{cue['name']}", "from": cue["frame"], "to": f})
                    cue["frame"] = f
    return new, changes


def validate(sb: dict, ts: dict | None = None, *, timing_driver: str = "speech") -> list[dict]:
    issues: list[dict] = []
    speech_mode = timing_driver == "speech"
    if speech_mode:
        if ts is None:
            return [{"code": "AUDIO_TIMESTAMPS_MISSING", "message": "speech 主驱动缺少 plan/audio-timestamps.json"}]
        if sb["fps"] != ts["fps"]:
            return [{"code": "FPS_MISMATCH", "message": f"storyboard fps {sb['fps']} ≠ 时间戳 fps {ts['fps']}"}]
    offset = sb.get("audioOffsetFrames", 0)
    expect = 0
    for sh in _shots(sb):
        sid = sh["shotId"]
        if sh["endFrameExclusive"] <= sh["startFrame"]:
            issues.append({"code": "SHOT_EMPTY", "shotId": sid, "message": "区间为空"})
        if sh["startFrame"] > expect:
            issues.append({"code": "SHOT_GAP", "shotId": sid, "message": f"{expect}–{sh['startFrame']} 无镜头"})
        elif sh["startFrame"] < expect:
            issues.append({"code": "SHOT_OVERLAP", "shotId": sid, "message": f"与前镜重叠至 {expect}"})
        expect = sh["endFrameExclusive"]
        if speech_mode:
            sa = sh.get("startAnchor")
            if sa:
                bad = _anchor_text_issue(ts, sa, sid, "shot")
                if bad:
                    issues.append(bad)
                elif sh["startFrame"] != anchor_frame(ts, sa, offset):
                    issues.append({"code": "SHOT_ANCHOR_DRIFT", "shotId": sid,
                                   "message": f"镜头起点 {sh['startFrame']} ≠ 锚点 {anchor_frame(ts, sa, offset)}"})
        for cue in sh.get("cues", []):
            if not isinstance(cue, dict) or not isinstance(cue.get("name"), str) or not isinstance(cue.get("frame"), int):
                issues.append({"code": "CUE_INVALID", "shotId": sid,
                               "message": f"cue 须含字符串 name 与整数 frame（如 {{\"name\": \"beam-in\", \"frame\": 12}}），实际：{str(cue)[:80]}"})
                continue
            if speech_mode:
                a = cue.get("anchor")
                if not a:
                    issues.append({"code": "CUE_UNANCHORED", "shotId": sid, "message": f"cue {cue['name']} 未绑定 token"})
                    continue
                bad = _anchor_text_issue(ts, a, sid, f"cue {cue['name']}")
                if bad:
                    issues.append(bad)
                    continue
                tok = ts["tokens"][a["token"]]
                want = anchor_frame(ts, a, offset)
                if cue["frame"] != want:
                    issues.append({"code": "CUE_ANCHOR_DRIFT", "shotId": sid,
                                   "message": f"cue {cue['name']} 帧 {cue['frame']} ≠ token「{tok['text']}」{want}"})
                elif not sh["startFrame"] <= cue["frame"] < sh["endFrameExclusive"]:
                    issues.append({"code": "CUE_OUTSIDE_SHOT", "shotId": sid, "message": f"cue {cue['name']} 不在镜头区间"})
            else:
                f = cue.get("frame")
                if isinstance(f, bool) or not isinstance(f, int):
                    issues.append({"code": "CUE_FRAME_INVALID", "shotId": sid, "message": f"非口播 cue {cue.get('name')} 须提供整数 frame"})
                elif not sh["startFrame"] <= f < sh["endFrameExclusive"]:
                    issues.append({"code": "CUE_OUTSIDE_SHOT", "shotId": sid, "message": f"cue {cue.get('name')} 不在镜头区间"})
    if speech_mode and ts is not None:
        audio_end = max(t["endFrameExclusive"] for t in ts["tokens"]) + offset
        if expect < audio_end:
            issues.append({"code": "AUDIO_NOT_COVERED", "message": f"镜头总长 {expect} < 口播结束 {audio_end}"})
        hold = sb.get("endHold") or {}
        allowed = hold.get("frames", round(TAIL_MAX_SEC * sb["fps"]))
        if expect - audio_end > allowed:
            issues.append({"code": "TAIL_TOO_LONG", "severity": "warning",
                           "message": f"口播结束后尾留 {expect - audio_end} 帧 > {allowed} 帧；有意落版请在 endHold 写明 frames 与 reason"})
    _, hold_issues = collect_label_holds(sb)
    issues.extend(hold_issues)
    return issues


def _cue_frames(sb: dict) -> dict[str, int]:
    """收集分镜中所有 cue 的 name -> frame 映射。"""
    return {c["name"]: c["frame"] for sh in _shots(sb) for c in sh.get("cues", []) if "name" in c and "frame" in c}


def collect_label_holds(sb: dict) -> tuple[list[dict], list[dict]]:
    """检查 cue.verify 中的 holdsFor（LC-S1-10：关键标签在屏完整可读时长）。"""
    fps = sb["fps"]
    cue_map = _cue_frames(sb)
    holds: list[dict] = []
    issues: list[dict] = []
    for sh in _shots(sb):
        sid = sh["shotId"]
        for cue in sh.get("cues", []):
            for v in cue.get("verify", []):
                if v.get("kind") != "holdsFor":
                    continue
                min_sec = float(v.get("minSec", 1.0))
                reveal_sec = float(v.get("revealSec", 0.0))
                if "untilFrame" in v:
                    until_frame = int(v["untilFrame"])
                elif "untilCue" in v:
                    target = v["untilCue"]
                    if target not in cue_map:
                        issues.append({
                            "code": "UNKNOWN_UNTIL_CUE",
                            "shotId": sid,
                            "cue": cue["name"],
                            "message": f"cue {cue['name']} 引用的 untilCue「{target}」不存在",
                        })
                        continue
                    until_frame = cue_map[target]
                else:
                    until_frame = sh["endFrameExclusive"]
                hold_sec = (until_frame - cue["frame"]) / fps - reveal_sec
                rec = {
                    "cue": cue["name"],
                    "shotId": sid,
                    "selector": v.get("selector"),
                    "startFrame": cue["frame"],
                    "untilFrame": until_frame,
                    "revealSec": reveal_sec,
                    "holdSec": round(hold_sec, 3),
                    "minSec": min_sec,
                }
                holds.append(rec)
                if hold_sec < min_sec - 1e-6:
                    issues.append({
                        "code": "LABEL_HOLD_TOO_SHORT",
                        "shotId": sid,
                        "cue": cue["name"],
                        "selector": v.get("selector"),
                        "holdSec": round(hold_sec, 3),
                        "minSec": min_sec,
                        "message": f"cue {cue['name']}（{v.get('selector', '')}）完整在屏 {hold_sec:.2f}s < {min_sec:.2f}s",
                    })
    return holds, issues


def label_repeat_issues(sb: dict, captions: list[dict], exempt_max_chars: int = 5) -> list[dict]:
    """检测标签文字是否与同期字幕逐字重复（warning 级，短词默认豁免）。"""
    norm = lambda s: _NON_TEXT.sub("", s or "")
    exempt = {norm(w) for w in sb.get("labelExempt", []) if norm(w)}
    issues: list[dict] = []
    for sh in _shots(sb):
        sid = sh["shotId"]
        s0, s1 = sh["startFrame"], sh["endFrameExclusive"]
        for cue in sh.get("cues", []):
            label = cue.get("labelText")
            nl = norm(label)
            if not nl or len(nl) <= exempt_max_chars or nl in exempt:
                continue
            f = cue["frame"]
            if any(c["startFrame"] <= f < c["endFrameExclusive"] and norm(c["text"]) == nl for c in captions):
                issues.append({
                    "code": "LABEL_REPEATS_CAPTION",
                    "severity": "warning",
                    "shotId": sid,
                    "cue": cue["name"],
                    "label": label,
                    "message": f"标签「{label}」与同期字幕逐字重复，建议提炼关键词（短词豁免阈值 {exempt_max_chars} 字）",
                })
        disp = sh.get("displayText")
        nd = norm(disp)
        if nd and len(nd) > exempt_max_chars and nd not in exempt:
            if any(max(s0, c["startFrame"]) < min(s1, c["endFrameExclusive"]) and norm(c["text"]) == nd for c in captions):
                issues.append({
                    "code": "LABEL_REPEATS_CAPTION",
                    "severity": "warning",
                    "shotId": sid,
                    "cue": None,
                    "label": disp,
                    "message": f"标签「{disp}」与同期字幕逐字重复，建议提炼关键词（短词豁免阈值 {exempt_max_chars} 字）",
                })
    return issues


TAIL_MAX_SEC = 1.5
_NON_TEXT = re.compile(r"[\s\u3000，。！？；：、,.!?;:\"'“”‘’（）()《》【】—…·-]")


def caption_text_issue(captions: list[dict], script: str) -> dict | None:
    """屏幕字幕拼接后须与原脚本逐字一致（忽略标点空白）：字幕只断行，不改写。"""
    got, want = _NON_TEXT.sub("", "".join(c["text"] for c in captions)), _NON_TEXT.sub("", script)
    if got == want:
        return None
    return {"code": "CAPTION_TEXT_MISMATCH", "message": f"字幕「{got}」≠ 脚本「{want}」"}


def composition_duration_issue(index_html: str, total_frames: int, fps: float) -> dict | None:
    """index.html 中手写的 data-duration：根节点须等于时间轴总长，任何子轨不得超出。
    取 3 位小数时**截断**而非四舍五入：HyperFrames 渲染帧数向上取整，进位会多渲 1 帧（S1 C 段 23.667 s → 711 帧）。"""
    vals = [float(v) for v in re.findall(r'data-duration="([0-9.]+)"', index_html)]
    want = math.floor(total_frames / fps * 1000 + 1e-6) / 1000
    if not vals:
        return None
    if abs(vals[0] - want) > 1e-3 or any(v > want + 1e-3 for v in vals):
        return {"code": "COMPOSITION_DURATION_MISMATCH",
                "message": f"index.html data-duration {sorted(set(vals))} 与时间轴总长 {want}s（{total_frames} 帧）不一致"}
    return None


def build_timing(sb: dict, ts: dict | None = None, max_chars: int | None = None,
                 *, timing_driver: str = "speech") -> dict:
    offset = sb.get("audioOffsetFrames", 0)
    shots = _shots(sb)
    holds, _ = collect_label_holds(sb)
    out = {
        "fps": sb["fps"],
        "audioOffsetFrames": offset,
        "totalFrames": shots[-1]["endFrameExclusive"],
        "scenes": {sc["sceneId"]: [sc["shots"][0]["startFrame"], sc["shots"][-1]["endFrameExclusive"]]
                   for sc in sb["scenes"]},
        "shots": {sh["shotId"]: [sh["startFrame"], sh["endFrameExclusive"]] for sh in shots},
        "cues": {c["name"]: c["frame"] for sh in shots for c in sh.get("cues", [])},
        "labelHolds": holds,
        "captions": caption_groups(ts, offset, max_chars, sb.get("captionWords")) if ts else [],
        "captionMaxChars": max_chars,
        "tokens": ([{"text": t["text"], "startFrame": t["startFrame"] + offset,
                     "endFrameExclusive": t["endFrameExclusive"] + offset} for t in ts["tokens"]]
                   if ts else []),
    }
    if ts is None or timing_driver != "speech":
        out["timingDriver"] = timing_driver
        out["beats"] = sb.get("beats", [])
    return out


_TIMING_RE = re.compile(r"TIMING\s*=\s*(?:Object\.freeze\()?\s*(\{.*\})\s*\)?\s*(?:as\s+const)?\s*;?\s*$", re.S)


def read_timing(path: str | Path) -> dict | None:
    """读回 emit 写出的 timing.js / timing.ts（两种格式都是 JSON 字面量）；不是本工具格式时返回 None。"""
    try:
        m = _TIMING_RE.search(Path(path).read_text(encoding="utf-8"))
        return json.loads(m.group(1)) if m else None
    except (OSError, json.JSONDecodeError):
        return None


def build_motion(sb: dict) -> dict:
    """HyperFrames *.motion.json：仅输出 HyperFrames 支持的原生断言；holdsFor 同步生成 appearsBy 断言。"""
    fps = sb["fps"]
    shots = _shots(sb)
    out = []
    for sh in shots:
        for cue in sh.get("cues", []):
            for v in cue.get("verify", []):
                if v["kind"] == "appearsBy":
                    out.append({"kind": "appearsBy", "selector": v["selector"],
                                "bySec": round(cue["frame"] / fps + v.get("slackSec", 0.5), 3)})
                elif v["kind"] == "holdsFor" and v.get("selector"):
                    out.append({"kind": "appearsBy", "selector": v["selector"],
                                "bySec": round(cue["frame"] / fps + float(v.get("revealSec", 0.0)) + float(v.get("slackSec", 0.2)), 3)})
    out += sb.get("motionAssertions", [])
    return {"duration": round(shots[-1]["endFrameExclusive"] / fps, 3), "assertions": out}


def emit(project: str | Path) -> Result:
    project = Path(project)
    res = Result(tool="emit_timing")
    sb = json.loads((project / "plan/storyboard.json").read_text(encoding="utf-8"))
    pj_path = project / "project.json"
    pj = json.loads(pj_path.read_text(encoding="utf-8")) if pj_path.exists() else {}
    driver = pj.get("timingDriver") or sb.get("timingDriver") or "speech"
    ts_path = project / sb.get("timestampsRef", "plan/audio-timestamps.json")
    ts = json.loads(ts_path.read_text(encoding="utf-8")) if ts_path.exists() else None
    for i in validate(sb, ts, timing_driver=driver):
        res.add_issue(i.pop("code"), i.pop("message"), severity=i.pop("severity", "blocking"),
                      location="plan/storyboard.json", **i)
    if any(i["severity"] == "blocking" for i in res.issues):
        res.nextAction = "按时间戳修正 storyboard 帧区间/cue 后重试" if driver == "speech" else "修正非口播 storyboard 整数帧区间或 cue 后重试"
        return res
    spec = engine_registry.for_project(pj)
    out = project / spec.timing_file
    out.parent.mkdir(parents=True, exist_ok=True)
    tp = tokens_path(project)
    max_chars = None
    if tp.exists():
        max_chars = max_caption_chars(json.loads(tp.read_text(encoding="utf-8")))
    timing = build_timing(sb, ts, max_chars, timing_driver=driver)
    if driver == "speech":
        for rep in label_repeat_issues(sb, timing["captions"]):
            res.add_issue(rep.pop("code"), rep.pop("message"), severity=rep.pop("severity", "warning"),
                          location="plan/storyboard.json", **rep)
        script_path = project / "inputs" / "script.txt"
        if script_path.exists():
            bad = caption_text_issue(timing["captions"], script_path.read_text(encoding="utf-8"))
            if bad:
                res.add_issue(bad["code"], bad["message"], location=str(script_path))
    index = project / "composition" / "index.html"
    if index.exists():
        bad = composition_duration_issue(index.read_text(encoding="utf-8"), timing["totalFrames"], timing["fps"])
        if bad:
            res.add_issue(bad["code"], bad["message"], location=str(index))
    if any(i["severity"] == "blocking" for i in res.issues):
        res.nextAction = "修正字幕/工程时长后重试"
        return res
    if out.suffix == ".ts":
        out.write_text(HEADER + "export const TIMING = " + json.dumps(timing, ensure_ascii=False, indent=2) + " as const;\n",
                       encoding="utf-8")
    else:
        out.write_text(HEADER + "window.TIMING = Object.freeze(" +
                       json.dumps(timing, ensure_ascii=False, indent=2) + ");\n", encoding="utf-8")
    res.artifacts.append(str(out))
    motion = build_motion(sb)
    mpath = out.parent / "index.motion.json"
    if motion["assertions"] and out.suffix != ".ts":
        mpath.write_text(json.dumps(motion, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.artifacts.append(str(mpath))
    res.nextAction = "composition 中以 TIMING.cues / TIMING.shots 帧值 ÷ fps 安排时间轴"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--rebase", action="store_true", help="先按锚点重推 storyboard 帧值（重对齐后使用），变更写入运行日志")
    a = ap.parse_args(argv)
    if a.rebase:
        proj = Path(a.project)
        sbp = proj / "plan" / "storyboard.json"
        sb = json.loads(sbp.read_text(encoding="utf-8"))
        ts = json.loads((proj / sb.get("timestampsRef", "plan/audio-timestamps.json")).read_text(encoding="utf-8"))
        try:
            new, changes = rebase(sb, ts)
        except TimingError as e:
            res = Result(tool="emit_timing.rebase")
            res.add_issue("ANCHOR_TEXT_MISMATCH", str(e), location=str(sbp))
            res.nextAction = "脚本已改动：人工重绑锚点后再 rebase"
            return res.emit(a.project)
        sbp.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res = emit(a.project)
        res.metrics["rebaseChanges"] = changes
        return res.emit(a.project)
    return emit(a.project).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
