#!/usr/bin/env python3
"""项目时间线（S14-T1.3）：版本、镜头、旁白短句、cue、批注的统一只读视图。

审片页、分镜页、任务卡都从这里取「同一句话、同一个镜头、同一个版本」的对应关系：
- shots：优先 plan/storyboard.json；没有就用根目录 timing.json 的 acts（老导演项目），并标出来源；
- sentences：按标点把逐字对齐切成短句（和字幕同粒度），每句归属到它开始时所在的镜头；
- binding：所选版本的导出记录指纹与当前工程是否一致——「正在编辑 v002 对应工程」还是「已改动，尚未渲染」。

用法：
  .venv/bin/python tools/project_timeline.py --project P-TASK-20261208-01 [--version v002]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

_REPO = Path(__file__).resolve().parents[1]
if str(_REPO) not in sys.path:
    sys.path.insert(0, str(_REPO))

from tools import project_meta  # noqa: E402
from tools._fingerprint import director_fingerprint, director_fingerprint_pre_s14, file_sha256  # noqa: E402
from tools.emit_timing import read_timing  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402
from tools.export_srt import director_captions  # noqa: E402

PHRASE_PUNCT = set("，。！？；：,.!?;:")
MAX_PHRASE_CHARS = 22


class TimelineError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _read_json(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _shots_from_storyboard(sb: dict, fps: int) -> list[dict[str, Any]]:
    out = []
    for sc in sb.get("scenes") or []:
        if not isinstance(sc, dict):
            continue
        for sh in sc.get("shots") or []:
            if not isinstance(sh, dict):
                continue
            a, b = int(sh.get("startFrame") or 0), int(sh.get("endFrameExclusive") or 0)
            rr = sh.get("recipeRef") or {}
            out.append({
                "sceneId": sc.get("sceneId"), "shotId": sh.get("shotId"),
                "title": sc.get("title") or "", "intensity": sc.get("intensity"),
                "startFrame": a, "endFrameExclusive": b,
                "startSec": round(a / fps, 3), "endSec": round(b / fps, 3),
                "recipe": (f"{rr.get('id')}@{rr.get('version')}" if isinstance(rr, dict) and rr.get("id") else None),
                "cues": [{"name": c.get("name"), "frame": c.get("frame"),
                          "anchorText": (c.get("anchor") or {}).get("text")}
                         for c in sh.get("cues") or [] if isinstance(c, dict)],
            })
    return out


def _shots_from_acts(timing: dict, fps: int) -> list[dict[str, Any]]:
    """老导演项目的 timing.json：acts 为 [{id,label?,startSec,endSec}] 或边界秒数。"""
    out = []
    acts = timing.get("acts") or []
    for i, act in enumerate(acts):
        if not isinstance(act, dict):
            continue
        s = act.get("startSec", act.get("start"))
        e = act.get("endSec", act.get("end"))
        if not isinstance(s, (int, float)) or not isinstance(e, (int, float)):
            continue
        aid = str(act.get("id") or act.get("actId") or f"ACT{i + 1}")
        out.append({
            "sceneId": aid, "shotId": aid, "title": str(act.get("label") or act.get("title") or ""),
            "intensity": None, "startFrame": int(round(s * fps)), "endFrameExclusive": int(round(e * fps)),
            "startSec": round(float(s), 3), "endSec": round(float(e), 3), "recipe": None, "cues": [],
        })
    return out


def _locate(shots: list[dict[str, Any]], frame: int) -> dict[str, Any] | None:
    for sh in shots:
        if sh["startFrame"] <= frame < sh["endFrameExclusive"]:
            return sh
    return shots[-1] if shots and frame >= shots[-1]["endFrameExclusive"] else None


def phrases_from_tokens(tokens: list[dict[str, Any]], fps: int) -> list[dict[str, Any]]:
    """逐字时间 → 短句：遇标点断句；无标点的长串按 MAX_PHRASE_CHARS 断开。"""
    out: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []

    def flush() -> None:
        if not cur:
            return
        text = "".join(str(t.get("text") or "") + str(t.get("punct") or "") for t in cur).rstrip("，。！？；：,.!?;: ")
        st, en = float(cur[0].get("start") or 0), float(cur[-1].get("end") or 0)
        out.append({"index": len(out), "text": text, "startSec": round(st, 3), "endSec": round(en, 3),
                    "startFrame": int(cur[0].get("startFrame", int(st * fps))),
                    "endFrameExclusive": int(cur[-1].get("endFrameExclusive", int(en * fps) + 1))})
        cur.clear()

    for t in tokens:
        if not isinstance(t, dict):
            continue
        cur.append(t)
        punct = str(t.get("punct") or "")
        if (punct and any(ch in PHRASE_PUNCT for ch in punct)) or len(cur) >= MAX_PHRASE_CHARS:
            flush()
    flush()
    return out


def _sentences(proj_dir: Path, sb: dict | None, spec, fps: int) -> tuple[list[dict[str, Any]], str]:
    embedded = director_captions(proj_dir, fps) if spec.id == "html-director" else []
    if embedded:
        return [dict(c, index=i, startSec=round(c["startFrame"] / fps, 3),
                     endSec=round(c["endFrameExclusive"] / fps, 3))
                for i, c in enumerate(embedded)], "director-captions"
    ts_rel = (sb or {}).get("timestampsRef") or "plan/audio-timestamps.json"
    ts = _read_json(proj_dir / str(ts_rel))
    if isinstance(ts, dict) and isinstance(ts.get("tokens"), list) and ts["tokens"]:
        # 逐字时间相对原录音。分镜落点、已编译字幕都已经包含音轨偏移。
        phrases = phrases_from_tokens(ts["tokens"], fps)
        offset = int((sb or {}).get("audioOffsetFrames") or 0)
        if offset:
            for phrase in phrases:
                for key in ("startFrame", "endFrameExclusive"):
                    phrase[key] += offset
                phrase["startSec"] = round(phrase["startFrame"] / fps, 3)
                phrase["endSec"] = round(phrase["endFrameExclusive"] / fps, 3)
        return phrases, "audio-timestamps"
    tm = read_timing(proj_dir / spec.timing_file)
    if isinstance(tm, dict) and tm.get("captions"):
        out = []
        for i, c in enumerate(tm["captions"]):
            a, b = int(c.get("startFrame") or 0), int(c.get("endFrameExclusive") or 0)
            out.append({"index": i, "text": c.get("text") or "", "startFrame": a, "endFrameExclusive": b,
                        "startSec": round(a / fps, 3), "endSec": round(b / fps, 3)})
        return out, "timing-captions"
    return [], "none"


def _export_records(proj_dir: Path, cfg: dict[str, Any]) -> list[dict[str, Any]]:
    recs = [e for e in cfg.get("exports") or [] if isinstance(e, dict) and e.get("path")]
    if not recs and cfg.get("inferred"):
        recs = project_meta.scanned_exports(proj_dir)
    return [e for e in recs if (proj_dir / str(e["path"])).is_file()]


def _binding(proj_dir: Path, cfg: dict[str, Any], spec, rec: dict[str, Any] | None) -> dict[str, Any]:
    if rec is None:
        return {"version": None, "state": "no-export", "detail": "还没有导出版本，正在编辑的是草稿工程"}
    ver = rec.get("version")
    recorded = rec.get("compositionFingerprint")
    if not recorded:
        return {"version": ver, "state": "no-record",
                "detail": f"{ver} 没有工程指纹记录，无法确认当前工程是否就是这一版"}
    if (rec.get("render") or {}).get("engine") == "remotion-edit":
        from tools.edit_render import matches
        in_sync = matches(proj_dir, recorded)
    else:
        in_sync = spec.matches_fingerprint(proj_dir, recorded)
    # 旧算法（不含分镜）记下的版本：分镜在渲染之后又改过，也算改动
    if in_sync and spec.id == "html-director" and recorded != director_fingerprint(proj_dir) \
            and recorded == director_fingerprint_pre_s14(proj_dir):
        sb = proj_dir / "plan" / "storyboard.json"
        rendered = (proj_dir / str(rec["path"])).stat().st_mtime
        if sb.is_file() and sb.stat().st_mtime > rendered:
            in_sync = False
    if in_sync:
        return {"version": ver, "state": "in-sync", "detail": f"正在编辑 {ver} 对应的工程"}
    return {"version": ver, "state": "edited-since", "detail": f"工程在 {ver} 之后已改动，尚未渲染新版本"}


def timeline_content(proj_dir: Path, cfg: dict) -> dict[str, Any]:
    """仅采集渲染关联的分镜和台词，不含用户意见、任务或其他版本。"""
    delivery = cfg.get("delivery") or {}
    spec = engine_registry.for_project(cfg)

    sb = _read_json(proj_dir / "plan" / "storyboard.json")
    timing = _read_json(proj_dir / "plan" / "timing.json") or _read_json(proj_dir / "timing.json")
    fps = int((sb or {}).get("fps") or delivery.get("fps") or (timing or {}).get("fps") or 30)

    if isinstance(sb, dict) and sb.get("scenes"):
        shots, shot_source = _shots_from_storyboard(sb, fps), "storyboard"
    elif isinstance(timing, dict) and timing.get("acts"):
        shots, shot_source = _shots_from_acts(timing, fps), "timing-acts"
    else:
        shots, shot_source = [], "none"

    sentences, sent_source = _sentences(proj_dir, sb if isinstance(sb, dict) else None, spec, fps)
    for s in sentences:
        sh = _locate(shots, s["startFrame"])
        s["sceneId"], s["shotId"] = (sh["sceneId"], sh["shotId"]) if sh else (None, None)

    total_frames = int(delivery.get("frames") or 0)
    if shots:
        total_frames = max(total_frames, max(s["endFrameExclusive"] for s in shots))
    if not total_frames and isinstance(timing, dict) and timing.get("totalSec"):
        total_frames = int(round(float(timing["totalSec"]) * fps))

    return {
        "fps": fps,
        "width": int(delivery.get("width") or 1080),
        "height": int(delivery.get("height") or 1920),
        "totalFrames": total_frames,
        "durationSec": round(total_frames / fps, 3) if total_frames else None,
        "shotSource": shot_source,
        "shots": shots,
        "sentenceSource": sent_source,
        "sentences": sentences,
    }


def save_snapshot(proj_dir: Path, record: dict, content: dict) -> str:
    version = record["version"]
    if not re.fullmatch(r"v[0-9]{3,}", version) or (proj_dir / "exports").is_symlink():
        raise ValueError("无法确定快照保存位置")
    rel = f"exports/{version}.review.json"
    data = dict(content, version=version, videoSha256=record["sha256"])
    raw = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False).encode("utf-8")
    with (proj_dir / rel).open("xb") as out:
        out.write(raw)
    record["reviewTimelineSha256"] = hashlib.sha256(raw).hexdigest()
    record["reviewFormat"] = {k: content[k] for k in ("width", "height", "fps", "durationSec")}
    return rel


def read_snapshot(proj_dir: Path, record: dict, *, video_checked: bool = False) -> dict | None:
    """只有登记版本、快照及视频内容均匹配时才采用。"""
    version = str(record.get("version") or "")
    digest = record.get("reviewTimelineSha256")
    if not digest or not re.fullmatch(r"v[0-9]{3,}", version):
        return None
    try:
        video = (proj_dir / record["path"]).resolve()
        snapshot = (proj_dir / "exports" / f"{version}.review.json").resolve()
        if not all(p.is_relative_to(proj_dir.resolve()) and p.is_file() for p in (video, snapshot)):
            return None
        raw = snapshot.read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            return None
        data = json.loads(raw)
        if data["version"] != version or data["videoSha256"] != record["sha256"]:
            return None
        if not video_checked and file_sha256(video) != record["sha256"]:
            return None
        return data
    except (ValueError, OSError, KeyError, TypeError, RuntimeError):
        return None


def build(root: Path | str, project_id: str, version: str | None = None) -> dict[str, Any]:
    root_p = Path(root).resolve()
    proj_dir = (root_p / "projects" / project_id).resolve()
    if not proj_dir.is_relative_to(root_p / "projects") or not proj_dir.is_dir():
        raise TimelineError("PROJECT_NOT_FOUND", f"未找到项目：{project_id}", 404)
    cfg = project_meta.load_cfg(proj_dir)
    spec = engine_registry.for_project(cfg)
    content = timeline_content(proj_dir, cfg)
    recs = _export_records(proj_dir, cfg)
    exports = [{"version": e.get("version"), "path": e.get("path"),
                "reviewStatus": e.get("reviewStatus"), "renderedAt": e.get("renderedAt")} for e in recs]
    rec = None
    if version:
        rec = next((e for e in recs if e.get("version") == version), None)
        if rec is None:
            raise TimelineError("VERSION_NOT_FOUND", f"{project_id} 没有版本 {version}", 404)
    elif recs:
        rec = recs[-1]

    if rec and (rec.get("render") or {}).get("engine") == "remotion-edit":
        snap = read_snapshot(proj_dir, rec)
        if snap:
            content = {k: snap[k] for k in content}
    fb = _read_json(proj_dir / "review" / "feedback.json") or {}
    feedback = [{"id": f.get("id"), "timeSec": f.get("timeSec"), "comment": f.get("comment"),
                 "status": f.get("status"), "exportVersion": f.get("exportVersion"),
                 "sceneId": f.get("sceneId"), "shotId": f.get("shotId")}
                for f in (fb if isinstance(fb, list) else fb.get("items") or [])
                if isinstance(f, dict) and not f.get("draft")]

    audio_cfg = cfg.get("audio") or {}
    audio_rel = None
    for key in ("mix", "voice"):
        rel = audio_cfg.get(key)
        if isinstance(rel, str) and (proj_dir / rel).is_file():
            audio_rel = rel
            break
    if audio_rel is None and (proj_dir / "assets" / "audio" / "mix.wav").is_file():
        audio_rel = "assets/audio/mix.wav"

    readonly = project_meta.readonly_reason(proj_dir)
    return {
        "projectId": project_id,
        "title": cfg.get("title") or project_id,
        "engine": spec.id,
        "timingDriver": cfg.get("timingDriver"),
        **content,
        "readonly": readonly,
        "snapshot": read_snapshot(proj_dir, rec) if version and rec else None,
        "snapshotExpected": bool(version and rec and (rec.get("reviewTimelineSha256") or rec.get("reviewTimelineUnavailable"))),
        "exports": exports,
        "binding": _binding(proj_dir, cfg, spec, rec),
        "feedback": feedback,
        "audio": audio_rel,
        "hasDirectorHtml": (proj_dir / "output_video.html").is_file(),
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--version")
    ap.add_argument("--root", default=str(_REPO))
    a = ap.parse_args(argv)
    try:
        print(json.dumps(build(Path(a.root), a.project, a.version), ensure_ascii=False, indent=2))
    except TimelineError as exc:
        print(json.dumps({"error": exc.code, "message": exc.message}, ensure_ascii=False), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
