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
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Result  # noqa: E402

BREAKS = set("，。！？；,.!?;")
HEADER = "/* 自动生成：tools/emit_timing.py ← plan/storyboard.json + plan/audio-timestamps.json。禁止手改。 */\n"


def caption_groups(ts: dict, offset: int) -> list[dict]:
    groups, cur = [], []
    toks = ts["tokens"]
    for i, t in enumerate(toks):
        cur.append(t)
        if any(ch in BREAKS for ch in t.get("punct", "")) or i == len(toks) - 1:
            text = "".join(x.get("lead", "") * (k == 0) + x["text"] + x.get("punct", "") for k, x in enumerate(cur))
            groups.append({"text": text.rstrip("".join(BREAKS)), "startFrame": cur[0]["startFrame"] + offset,
                           "lastEnd": cur[-1]["endFrameExclusive"] + offset})
            cur = []
    for i, g in enumerate(groups):
        g["endFrameExclusive"] = groups[i + 1]["startFrame"] if i + 1 < len(groups) else g["lastEnd"]
        del g["lastEnd"]
    return groups


def _shots(sb: dict) -> list[dict]:
    return [sh for sc in sb["scenes"] for sh in sc["shots"]]


def validate(sb: dict, ts: dict) -> list[dict]:
    issues: list[dict] = []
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
        for cue in sh.get("cues", []):
            a = cue.get("anchor")
            if not a:
                issues.append({"code": "CUE_UNANCHORED", "shotId": sid, "message": f"cue {cue['name']} 未绑定 token"})
                continue
            tok = ts["tokens"][a["token"]]
            want = (tok["startFrame"] if a.get("edge", "start") == "start" else tok["endFrameExclusive"]) + offset
            if cue["frame"] != want:
                issues.append({"code": "CUE_ANCHOR_DRIFT", "shotId": sid,
                               "message": f"cue {cue['name']} 帧 {cue['frame']} ≠ token「{tok['text']}」{want}"})
            elif not sh["startFrame"] <= cue["frame"] < sh["endFrameExclusive"]:
                issues.append({"code": "CUE_OUTSIDE_SHOT", "shotId": sid, "message": f"cue {cue['name']} 不在镜头区间"})
    audio_end = max(t["endFrameExclusive"] for t in ts["tokens"]) + offset
    if expect < audio_end:
        issues.append({"code": "AUDIO_NOT_COVERED", "message": f"镜头总长 {expect} < 口播结束 {audio_end}"})
    return issues


def build_timing(sb: dict, ts: dict) -> dict:
    offset = sb.get("audioOffsetFrames", 0)
    shots = _shots(sb)
    return {
        "fps": sb["fps"],
        "audioOffsetFrames": offset,
        "totalFrames": shots[-1]["endFrameExclusive"],
        "scenes": {sc["sceneId"]: [sc["shots"][0]["startFrame"], sc["shots"][-1]["endFrameExclusive"]]
                   for sc in sb["scenes"]},
        "shots": {sh["shotId"]: [sh["startFrame"], sh["endFrameExclusive"]] for sh in shots},
        "cues": {c["name"]: c["frame"] for sh in shots for c in sh.get("cues", [])},
        "captions": caption_groups(ts, offset),
        "tokens": [{"text": t["text"], "startFrame": t["startFrame"] + offset,
                    "endFrameExclusive": t["endFrameExclusive"] + offset} for t in ts["tokens"]],
    }


def emit(project: str | Path) -> Result:
    project = Path(project)
    res = Result(tool="emit_timing")
    sb = json.loads((project / "plan/storyboard.json").read_text(encoding="utf-8"))
    ts = json.loads((project / "plan/audio-timestamps.json").read_text(encoding="utf-8"))
    for i in validate(sb, ts):
        res.add_issue(i.pop("code"), i.pop("message"), location="plan/storyboard.json", **i)
    if res.issues:
        res.nextAction = "按时间戳修正 storyboard 帧区间/cue 后重试"
        return res
    out = project / "composition" / "timing.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(HEADER + "window.TIMING = Object.freeze(" +
                   json.dumps(build_timing(sb, ts), ensure_ascii=False, indent=2) + ");\n", encoding="utf-8")
    res.artifacts.append(str(out))
    res.nextAction = "composition 中以 TIMING.cues / TIMING.shots 帧值 ÷ fps 安排时间轴"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    a = ap.parse_args(argv)
    return emit(a.project).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
