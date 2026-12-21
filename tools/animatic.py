"""从脚本或分镜生成节奏预演，按镜缓存。画幅适配只派生副本，不修改源片与验收状态。"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import _cache, _media, art_direction, cinema, continuity, first_cut, project_meta, project_timeline  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402

FORMATS = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080), "4:5": (1080, 1350)}


def _dimensions(width, height, edge=768):
    return [max(2, 2 * round(edge / 2 * n / max(width, height))) for n in (width, height)]


def _script_rows(script: str):
    return [t.strip() for t in re.split(r"(?<=[。！？；!?;])|\n+", script) if t.strip()]


def _audio(project: Path, cfg: dict):
    if (cfg.get("delivery") or {}).get("audio") == "none":
        return None
    path, _ = first_cut._resolve_audio_track(project, cfg)
    if path and path.resolve().is_relative_to(project.resolve()) and not any(
            part.startswith(".") for part in path.relative_to(project).parts):
        return path
    return None


def plan(project: Path) -> dict:
    project = project.resolve()
    cfg = project_meta.load_cfg(project)
    if not cfg:
        raise ValueError("找不到项目记录")
    _, script = project_meta.find_script(project)
    script_rows = _script_rows(script)
    sb = project_timeline._read_json(project / "plan/storyboard.json") or {}
    ts_path = (project / str(sb.get("timestampsRef") or "plan/audio-timestamps.json")).resolve()
    if not ts_path.is_relative_to(project):
        raise ValueError("口播时间文件必须位于当前项目内")
    tl = project_timeline.timeline_content(project, cfg)
    fps = tl["fps"]
    if not 1 <= fps <= 120 or min(tl["width"], tl["height"]) <= 0:
        raise ValueError("请检查分镜帧率和画幅")
    warnings = []
    audio = _audio(project, cfg)
    ts = project_timeline._read_json(ts_path) or {}
    lines = tl["sentences"]
    shots = sorted(tl["shots"], key=lambda s: s["startFrame"])
    source = tl["shotSource"]
    if tl["sentenceSource"] == "audio-timestamps" and not first_cut._matches_inputs(ts, audio, script, ts_path):
        lines = []
        warnings.append("现有口播时间与脚本或音轨不符，已停用旧时间，请重新对齐。")
    if not shots:
        source = "aligned" if lines else "estimated"
        if not lines:
            if not script_rows:
                raise ValueError("先保存一段脚本或至少一个镜头，再打开预演。")
            cursor = 0
            for text in script_rows:
                end = cursor + max(round(1.5 * fps), round(len(text) * fps / 4.5))
                lines.append({"text": text, "startFrame": cursor, "endFrameExclusive": end})
                cursor = end
            warnings.append("还没有分镜，按每秒约 4.5 个字估算节奏。")
        for i, line in enumerate(lines):
            start = int(line["startFrame"]) if i else 0
            end = int(lines[i + 1]["startFrame"] if i + 1 < len(lines) else line["endFrameExclusive"])
            if end > start:
                shots.append({"sceneId": "", "shotId": f"S{i + 1:03}", "title": line["text"],
                              "startFrame": start, "endFrameExclusive": end, "cues": []})
    if not shots:
        raise ValueError("时间线没有有效镜头")
    total = max(shots[-1]["endFrameExclusive"], tl["totalFrames"] if tl["shots"] else 0)
    if not lines and script_rows:
        warnings.append("脚本没有逐句时间，预演只按分镜呈现。")
    visuals = {}
    for scene in sb.get("scenes", []):
        for item in scene.get("shots", []):
            visuals[(scene.get("sceneId"), item.get("shotId"))] = item.get("visualIntent") or item.get("description") or scene.get("visualIntent")
    rows = []
    cursor = 0
    for i, shot in enumerate(shots):
        start, end = shot["startFrame"], shot["endFrameExclusive"]
        if start < cursor or end <= start:
            raise ValueError(f"第 {i + 1} 镜重叠或时长无效，请先检查分镜。")
        if start > cursor:
            rows.append(dict(startFrame=cursor, endFrameExclusive=start, title="未编排", gap=True, cues=[]))
            warnings.append(f"{cursor / fps:.2f} 至 {start / fps:.2f} 秒没有镜头。")
        intent = visuals.get((shot["sceneId"], shot["shotId"]))
        cues = [c for c in shot.get("cues", []) if type(c.get("frame")) is int and start <= c["frame"] < end]
        for cue in cues:
            anchor = str(cue.get("anchorText") or "")
            phrase = next((l["text"] for l in lines if l["startFrame"] <= cue["frame"] < l["endFrameExclusive"]), "")
            cue["label"] = phrase if len(anchor) == 1 and anchor in phrase else anchor
        rows.append({"startFrame": start, "endFrameExclusive": end, "title": shot["title"] or f"镜头 {i+1}",
                     "intent": intent if isinstance(intent, str) else "", "shotId": shot["shotId"],
                     "sceneId": shot["sceneId"], "intensity": shot.get("intensity"),
                     "cues": sorted(cues, key=lambda c: c["frame"])})
        cursor = end
    if total > cursor:
        rows.append(dict(startFrame=cursor, endFrameExclusive=total, title="片尾停留", gap=True, cues=[]))
    for i, row in enumerate(rows):
        row["index"] = i + 1
        row["lines"] = [{"startFrame": l["startFrame"], "endFrameExclusive": l["endFrameExclusive"], "text": l["text"]}
                        for l in lines if l["startFrame"] < row["endFrameExclusive"] and l["endFrameExclusive"] > row["startFrame"]]
    sound = None
    if audio:
        info = _media.probe(audio)
        length = float(info["format"]["duration"])
        offset = int(sb.get("audioOffsetFrames") or 0) if audio.name != "mix.wav" else 0
        sound = {"path": audio.relative_to(project).as_posix(), "sha256": file_sha256(audio),
                 "offsetFrames": offset, "durationSec": round(length, 3)}
        if length + offset / fps > total / fps + 0.1:
            warnings.append(f"录音超出分镜 {length + offset / fps - total / fps:.1f} 秒，预演会在分镜末尾停止。")
    elif (cfg.get("delivery") or {}).get("audio") != "none":
        warnings.append("没有可用配音，先看无声节奏。")
    art = art_direction.annotate(project, rows, sb, script, fps)
    if art["stale"]:
        warnings.append("分镜或脚本已变化，旧选稿暂不沿用，请重新核对美术方向。")
    result = {"art": art, "projectId": project.name, "source": source, "fps": fps, "totalFrames": total,
              "size": _dimensions(tl["width"], tl["height"]), "audio": sound, "shots": rows,
              "warnings": warnings, "readonly": project_meta.readonly_reason(project)}
    result["revision"] = _cache.hash_payload(result)
    return result


def _run(args):
    proc = subprocess.run(args, capture_output=True, text=True, timeout=850)
    if proc.returncode:
        raise RuntimeError(proc.stderr[-450:] or "转码失败")
    return proc.stdout


def _dir(project, sub):
    base = project / "previews" / sub
    if base.resolve() != base:
        raise ValueError("预演输出目录不可为符号链接")
    base.mkdir(parents=True, exist_ok=True)
    return base


def _publish(project, file, dest, size, frames, sound, **meta):
    info = _media.probe(file)
    stream = _media.video_stream(info) or {}
    if (stream.get("width"), stream.get("height")) != tuple(size) or _media.frame_count(info) != frames:
        raise ValueError("导出画幅或帧数不符，未发布副本")
    if bool(_media.audio_stream(info)) != sound or _media.decode_errors(file):
        raise ValueError("导出结果的音轨或解码检查未通过")
    digest = file_sha256(file)
    os.replace(file, dest)
    return {"url": "/files/projects/" + project.name + "/" + dest.relative_to(project).as_posix(),
            "sha256": digest, "frames": frames, "size": size, **meta}


def cinema_engine():
    build = ROOT / "node_modules/three/build"
    return [file_sha256(path) for path in (ROOT / "workbench/js/cinema.js", build / "three.core.js", build / "three.module.js")]


def art_frames(project: Path, frame: int, revision: str, focus=None, landing=None, *, route=None, prop=None, light=None, view=None, lens=None, world=None, space=None):
    """试稿只生成图，不修改用户选择和分镜。"""
    if project.resolve() != project or project_meta.readonly_reason(project):
        raise ValueError("只读工程请先复制")
    data = plan(project)
    if data["revision"] != revision:
        raise ValueError("分镜或选稿已变动，请重新读取")
    shot = next((r for r in data["shots"] if r["startFrame"] <= frame < r["endFrameExclusive"]), None)
    if not shot or shot.get("gap"):
        raise ValueError("该帧没有编排镜头")
    if focus is not None:
        if not isinstance(focus, str) or not 1 <= len(focus.strip()) <= 12:
            raise ValueError("试排主词限 1 至 12 字")
        shot["direction"]["focus"] = focus.strip()
    if landing is not None:
        if not shot["startFrame"] <= landing < shot["endFrameExclusive"]:
            raise ValueError("动作点必须在本镜内")
        shot["direction"]["landing"] = landing
    if route == "cinema":
        if world is not None:
            cinema.settings({"world":world},data["shots"])
            for row in data["shots"]:
                if row.get("studio"):
                    row["studio"]["world"]=world
        current = shot["studio"]
        if space is not None:
            cinema.settings({"spaces":{"0":space}},[shot])
            current["space"]=space
        if lens is not None:
            current["lens"]=cinema.lens(lens)
        config = {"light":current["light"] if light is None else light,
                  "view":current["view"] if view is None else view,
                  "props":{} if prop is None else {"0":prop}}
        cinema.settings(config,[shot])
        current.update(light=config["light"],view=config["view"],prop=config["props"].get("0",current["prop"]))
        for item in data["shots"]:
            if item.get("direction"):
                item["direction"]["route"]="cinema"
        continuity.bind(data["shots"],data["fps"],data["art"]["links"])
    elif route is not None or any(x is not None for x in [prop,light,view,lens,world,space]):
        raise ValueError("摄影棚试拍请指定 cinema")
    base = _dir(project, "art")
    payload = {"shots":[shot], "size":data["size"], "fps":data["fps"],
               "proof":{"cinema":route=="cinema","frame":frame, "routes":art_direction.ROUTES}}
    with tempfile.TemporaryDirectory(dir=base) as td:
        spec = Path(td) / "spec.json"
        spec.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        _run(["node", str(ROOT / "tools/render_animatic.mjs"), str(spec)])
        out = Path(td) / "sheet.png"
        if plan(project)["revision"] != revision:
            raise ValueError("制作期间工程发生变化，请重新读取分镜")
        digest = file_sha256(out)
        dest = base / f"frame-{frame}-{digest[:16]}.png"
        os.replace(out, dest)
    return {"path":dest.relative_to(project).as_posix(), "frame":frame, "revision":revision,
            "sha256":digest, "focus":shot["direction"]["focus"], "landing":shot["direction"]["landing"],
            "order":["cinema"] if route=="cinema" else list(art_direction.ROUTES)}


def export_board(project: Path, aspect="original", revision=None, *, trial_route=None, trial_links=None, quality="preview", studio=None):
    project = project.resolve()
    if project_meta.readonly_reason(project):
        raise ValueError("只读项目可实时预演，导出前请复制项目")
    data = plan(project)
    if revision and revision != data["revision"]:
        raise ValueError("预演内容已变更，请重新打开再导出")
    if studio is not None:
        if trial_route != "cinema" or not revision or not isinstance(studio, dict):
            raise ValueError("试拍设置需要三维方向和当前预演版本")
        base_config = data["art"]["studio"]["settings"]
        # 只覆盖传入的字段。显式提供 props 时，按整份逐镜清单预演。
        data["art"]["studio"] = cinema.annotate(data["shots"], {**base_config, **studio})
    proposal = data["art"]["studio"]["settings"] if trial_route=="cinema" and trial_links is None else None
    if trial_route:
        if trial_route not in art_direction.RENDER_ROUTES:
            raise ValueError("请核对美术方向")
        if trial_links is None:
            trial_links = data["art"]["links"]
        for shot in data["shots"]:
            if shot.get("direction"):
                shot["direction"]["route"] = trial_route
        continuity.bind(data["shots"],data["fps"],continuity.validate(data["art"], trial_links))
    if quality not in ("preview","hd"):
        raise ValueError("请指定预演或高清")
    if aspect != "original" or quality=="hd":
        dims = FORMATS[aspect] if aspect!="original" else data["size"]
        data["size"] = _dimensions(*dims, edge=1920 if quality=="hd" else 768)
    base = _dir(project, "animatic")
    cache = base / "clips"
    if cache.is_symlink():
        raise ValueError("缓存目录异常")
    cache.mkdir(exist_ok=True)
    renderer = ROOT / "tools/render_animatic.mjs"
    draw = ROOT / "workbench/js/draw-board.js"
    engine = [file_sha256(draw), file_sha256(renderer), file_sha256(draw.with_name("art-film.js"))]
    route = trial_route or data["art"]["route"]
    if route == "cinema":
        engine.extend(cinema_engine())
    key = _cache.hash_payload([engine, data["revision"], aspect, trial_route, trial_links, quality, proposal]).split(":")[1][:20]
    dest = base / f"board-{key}.mp4"
    with tempfile.TemporaryDirectory(dir=base) as td:
        tmp = Path(td)
        spec = tmp / "spec.json"
        spec.write_text(json.dumps({**data, "engine": engine}, ensure_ascii=False))
        result = json.loads(_run(["node", str(renderer), str(spec), str(cache)]))
        out = tmp / "preview.mp4"
        args = ["ffmpeg", "-v", "error", "-nostdin", "-i", str(tmp / "picture.mp4")]
        audio = data["audio"]
        if audio:
            offset = audio["offsetFrames"] / data["fps"]
            args += ["-i", str(project / audio["path"]), "-map", "0:v:0", "-map", "1:a:0",
                     "-af", f"atrim=start={max(0,-offset)},asetpts=PTS-STARTPTS,adelay={max(0,round(offset*1000))}:all=1,apad",
                     "-c:a", "aac", "-t", str(data["totalFrames"] / data["fps"])]
        _run(args + ["-c:v", "copy", "-movflags", "+faststart", str(out)])
        if plan(project)["revision"] != data["revision"]:
            raise ValueError("制作期间工程发生变化，请刷新预演")
        if route=="cinema":
            from tools import scene_audit, art_audit
            audit=scene_audit.inspect(out,data)
            rows=art_audit.inspect(out,data,result.pop("focusPoints",{}))
            warnings=[{"shot":row["shot"],"frame":row["frame"],"kind":"composition","detail":note}
                      for row in rows for note in row["notes"]]
            audit["total"]+=len(warnings)
            audit["issues"]=sorted(audit["issues"]+warnings,key=lambda x:x["frame"])[:60]
            audit["art"]=rows
            result["sceneAudit"]=audit
            if plan(project)["revision"] != data["revision"]:
                raise ValueError("审片期间工程发生变化，请刷新预演")
        return _publish(project, out, dest, data["size"], data["totalFrames"], bool(audio),
                        revision=data["revision"], warnings=data["warnings"], quality=quality, route=route,
                        **({"studioTrial":proposal} if proposal else {}), **result)


def reframe(project: Path, version: str, aspect: str):
    project = project.resolve()
    if project_meta.readonly_reason(project):
        raise ValueError("只读项目请先复制")
    if not re.fullmatch(r"v[0-9]{3,}", version):
        raise ValueError("请指定已登记的版本")
    cfg = project_meta.load_cfg(project)
    rec = next((r for r in cfg.get("exports", []) if r.get("version") == version), None)
    if not rec or not rec.get("sha256"):
        raise ValueError("找不到带校验记录的成片")
    src = (project / str(rec["path"])).resolve()
    if not src.is_relative_to(project) or not src.is_file() or file_sha256(src) != rec["sha256"]:
        raise ValueError("视频与登记记录不符")
    info = _media.probe(src)
    w, h = FORMATS[aspect]
    base = _dir(project, "formats")
    dest = base / f"{version}-{rec['sha256'][:14]}-{w}x{h}.mp4"
    with tempfile.TemporaryDirectory(dir=base) as td:
        out = Path(td) / "format.mp4"
        # 前景完整保留，裁切仅作用于模糊底层。
        graph = (f"[0:v:0]split=2[bg][fg];[bg]scale={w//4}:{h//4}:force_original_aspect_ratio=increase,"
                 f"crop={w//4}:{h//4},gblur=sigma=22,eq=brightness=-0.18:saturation=0.65,scale={w}:{h},setsar=1[base];"
                 f"[fg]scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[front];"
                 "[base][front]overlay=(W-w)/2:(H-h)/2:shortest=1,format=yuv420p[v]")
        _run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(src), "-filter_complex", graph, "-map", "[v]",
              "-map", "0:a:0?", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-c:a", "aac",
              "-b:a", "192k", "-movflags", "+faststart", str(out)])
        if file_sha256(src) != rec["sha256"]:
            raise ValueError("制作期间源片发生变化，请重新选择")
        return _publish(project, out, dest, (w, h), _media.frame_count(info), bool(_media.audio_stream(info)),
                        sourceVersion=version, sourceSha256=rec["sha256"], aspect=aspect)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, required=True)
    parser.add_argument("--aspect", choices=["original", *FORMATS], default="original")
    parser.add_argument("--revision")
    parser.add_argument("--version")
    parser.add_argument("--repair",choices=art_direction.RENDER_ROUTES)
    parser.add_argument("--quality",choices=("preview","hd"),default="preview")
    parser.add_argument("--cinema",action="store_true")
    parser.add_argument("--studio",type=json.loads)
    parser.add_argument("--cut",type=int)
    parser.add_argument("--director-trials",action="store_true")
    args = parser.parse_args()
    result = Result(tool="director_trials" if args.director_trials else "repair_preview" if args.repair else "reframe" if args.version else "export_animatic")
    try:
        if args.director_trials:
            from tools import director_trials
            data=director_trials.run(args.project.resolve(),args.revision)
            result.artifacts.extend(data[k][len("/files/"):] for k in ("reportUrl","suggestionUrl"))
        elif args.repair:
            from tools import cut_trial
            data = (cut_trial.run(args.project.resolve(),args.cut,args.revision,args.repair) if args.cut is not None else
                    cut_trial.repair(args.project.resolve(),args.revision,args.repair))
        else:
            data = (reframe(args.project, args.version, args.aspect) if args.version else
                    export_board(args.project, args.aspect, args.revision, trial_route="cinema" if args.cinema else None, quality=args.quality, studio=args.studio))
        result.artifacts.append(data["url"][len("/files/"):])
        result.metrics.update(data)
        print("AVS_OUTPUT " + json.dumps(data, ensure_ascii=False))
    except (ValueError, KeyError, OSError, RuntimeError, subprocess.SubprocessError) as exc:
        result.add_issue("PREVIEW_FAILED", str(exc))
    return result.emit()


if __name__ == "__main__":
    sys.exit(main())
