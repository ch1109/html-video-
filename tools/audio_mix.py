#!/usr/bin/env python3
"""帧级混音工具（S2 T1.4，R1.5）：按 storyboard sfxCues[] 将音效与口播混音，并做两遍 EBU R128 loudnorm。

用法：audio_mix.py --project P [--sfx-dir media/sfx] [--out composition/assets/mix.wav] [--bgm path]
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools._contract import Check, Result  # noqa: E402
from tools._media import audio_stream, probe  # noqa: E402
from tools.tts_preview import LRA, LUFS, TP_MAX, parse_loudnorm, second_pass_filter  # noqa: E402


def _cue_frames(sb: dict) -> dict[str, int]:
    return {c["name"]: c["frame"] for sc in sb.get("scenes", []) for sh in sc.get("shots", [])
            for c in sh.get("cues", []) if "name" in c and "frame" in c}


def resolve_sfx_cues(sb: dict, sfx_dir: str | Path, project_dir: str | Path | None = None) -> tuple[list[dict], list[dict]]:
    """收集并解析 scene/shot 中的 sfxCues[]，支持直接 frame 或绑定 cue + offsetFrames。"""
    fps = sb["fps"]
    cue_map = _cue_frames(sb)
    sdir = Path(sfx_dir)
    pdir = Path(project_dir) if project_dir else None
    resolved: list[dict] = []
    issues: list[dict] = []

    items = []
    for sc in sb.get("scenes", []):
        for item in sc.get("sfxCues", []):
            items.append((sc.get("sceneId"), None, item))
        for sh in sc.get("shots", []):
            for item in sh.get("sfxCues", []):
                items.append((sc.get("sceneId"), sh.get("shotId"), item))

    for sc_id, sh_id, item in items:
        loc = f"{sc_id}/{sh_id}" if sh_id else str(sc_id)
        if "frame" in item:
            frame = int(item["frame"])
        elif "cue" in item:
            cname = item["cue"]
            if cname not in cue_map:
                issues.append({"code": "SFX_CUE_INVALID", "location": loc,
                               "message": f"sfxCues 引用的 cue「{cname}」不存在"})
                continue
            frame = cue_map[cname] + int(item.get("offsetFrames", 0))
        else:
            issues.append({"code": "SFX_CUE_INVALID", "location": loc,
                           "message": "sfxCues 项必须提供 frame 或 cue"})
            continue

        if frame < 0:
            issues.append({"code": "SFX_CUE_INVALID", "location": loc,
                           "message": f"音效帧号不能为负: {frame}"})
            continue

        sound = item.get("sound")
        if not sound:
            issues.append({"code": "SFX_MISSING", "location": loc, "message": "sfxCues 缺少 sound 名称"})
            continue

        cand = Path(sound)
        if not cand.exists():
            cand = (sdir / f"{sound}.wav") if not str(sound).endswith(".wav") else (sdir / sound)
        if not cand.exists() and pdir is not None:
            cand2 = pdir / sound
            if cand2.exists():
                cand = cand2
        if not cand.exists():
            issues.append({"code": "SFX_MISSING", "location": loc,
                           "message": f"音效文件不存在: {sound}（检索目录 {sdir}）"})
            continue

        resolved.append({
            "frame": frame,
            "timeSec": round(frame / fps, 4),
            "sound": sound,
            "path": str(cand),
            "gainDb": float(item.get("gainDb", -12.0)),
        })

    resolved.sort(key=lambda x: x["frame"])
    return resolved, issues


def _ffmpeg(args: list[str]) -> str:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip()[-800:])
    return p.stderr


def mix_audio(voice: str | Path, out: str | Path, *, total_sec: float, voice_offset_sec: float = 0.0,
              sfx_events: list[dict] | None = None, bgm: str | Path | None = None,
              bgm_gain_db: float = -22.0) -> Result:
    res = Result(tool="audio_mix")
    voice = Path(voice)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    events = sfx_events or []

    with tempfile.TemporaryDirectory() as tmp:
        pre_mix = Path(tmp) / "pre_mix.wav"
        cmd = ["-i", str(voice)]
        v_delay_ms = max(0, int(round(voice_offset_sec * 1000)))
        filters = [
            f"[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay={v_delay_ms}:all=1,"
            f"apad=whole_dur={total_sec:.3f},atrim=0:{total_sec:.3f}[v0]"
        ]
        mix_labels = ["[v0]"]
        idx = 1

        if bgm is not None:
            cmd += ["-stream_loop", "-1", "-i", str(bgm)]
            filters.append(
                f"[{idx}:a]aresample=48000,aformat=channel_layouts=stereo,"
                f"atrim=0:{total_sec:.3f},volume={bgm_gain_db}dB[bgm0]"
            )
            mix_labels.append("[bgm0]")
            idx += 1

        for ev in events:
            cmd += ["-i", ev["path"]]
            ms = max(0, int(round(ev["timeSec"] * 1000)))
            filters.append(
                f"[{idx}:a]aresample=48000,aformat=channel_layouts=stereo,"
                f"volume={ev['gainDb']}dB,adelay={ms}:all=1,apad=whole_dur={total_sec:.3f},atrim=0:{total_sec:.3f}[s{idx}]"
            )
            mix_labels.append(f"[s{idx}]")
            idx += 1

        if len(mix_labels) == 1:
            flt = filters[0].replace("[v0]", "[mix]")
        else:
            flt = ";".join(filters) + f";{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=0:normalize=0[mix]"

        _ffmpeg([*cmd, "-filter_complex", flt, "-map", "[mix]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(pre_mix)])

        first = parse_loudnorm(_ffmpeg([
            "-i", str(pre_mix), "-af", f"loudnorm=I={LUFS}:TP={TP_MAX}:LRA={LRA}:print_format=json", "-f", "null", "-"
        ]))
        after = parse_loudnorm(_ffmpeg([
            "-i", str(pre_mix), "-af", second_pass_filter(first), "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(out)
        ]))

    a = audio_stream(probe(out)) or {}
    dur = float(a.get("duration", 0))
    lufs_after = float(after["output_i"])
    tp_after = float(after["output_tp"])
    res.metrics.update({
        "durationSec": dur,
        "targetSec": round(total_sec, 3),
        "sampleRate": int(a.get("sample_rate", 0)),
        "channels": int(a.get("channels", 0)),
        "sfxCount": len(events),
        "lufsAfter": lufs_after,
        "truePeakAfter": tp_after,
    })
    ok_spec = int(a.get("sample_rate", 0)) == 48000 and int(a.get("channels", 0)) == 2 and abs(dur - total_sec) <= 0.05
    ok_loud = abs(lufs_after - LUFS) <= 1.0 and tp_after <= -1.0
    res.add_check(Check("spec", "pass" if ok_spec else "fail", {"sr": a.get("sample_rate"), "ch": a.get("channels"), "dur": dur}))
    res.add_check(Check("loudness", "pass" if ok_loud else "fail", {"lufs": lufs_after, "tp": tp_after}))
    res.artifacts.append(str(out))
    return res


def mix_project(project: str | Path, *, sfx_dir: str | Path = "media/sfx",
                out: str | Path | None = None, bgm: str | Path | None = None) -> Result:
    p = Path(project)
    pj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    sb = json.loads((p / "plan/storyboard.json").read_text(encoding="utf-8"))
    voice_rel = ((pj.get("audio") or {}).get("voice")) or "inputs/voice-tts.wav"
    voice = p / voice_rel
    if not voice.exists():
        res = Result(tool="audio_mix")
        res.add_issue("ARTIFACT_MISSING", f"口播音轨不存在: {voice_rel}", location=str(p))
        return res

    events, issues = resolve_sfx_cues(sb, sfx_dir, project_dir=p)
    if issues:
        res = Result(tool="audio_mix")
        for i in issues:
            res.add_issue(i.pop("code"), i.pop("message"), **i)
        return res

    shots = [sh for sc in sb["scenes"] for sh in sc["shots"]]
    total_sec = shots[-1]["endFrameExclusive"] / sb["fps"]
    offset_sec = sb.get("audioOffsetFrames", 0) / sb["fps"]
    out_path = Path(out) if out else (p / "composition/assets/mix.wav")
    return mix_audio(voice, out_path, total_sec=total_sec, voice_offset_sec=offset_sec,
                     sfx_events=events, bgm=bgm)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--sfx-dir", default="media/sfx")
    ap.add_argument("--out")
    ap.add_argument("--bgm")
    a = ap.parse_args(argv)
    return mix_project(a.project, sfx_dir=a.sfx_dir, out=a.out, bgm=a.bgm).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
