"""Local media references, legacy shot adapters and rebuildable preview data."""

from __future__ import annotations

import array
import hashlib
import json
import os
import re
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

from tools._atomic import write_json
from tools import _media, asset_licenses, project_meta, project_timeline
from tools import workbench_api as api

TYPES = {
    ext: kind
    for kind, exts in {
        "image": "png jpg jpeg webp svg gif avif",
        "audio": "wav mp3 aac ogg flac m4a",
        "video": "mp4 webm mov m4v",
        "font": "ttf otf woff woff2",
    }.items()
    for ext in exts.split()
}
TRACKS = {
    "title": "文字",
    "caption": "字幕",
    "motion": "动效",
    "overlay": "叠加",
    "video": "画面",
    "voice": "配音",
    "music": "音乐",
    "sfx": "音效",
}


def kind(path):
    return TYPES.get(Path(path).suffix.lower()[1:])


def source(p, ref):
    if not isinstance(ref, str) or not kind(ref):
        raise api.WorkbenchError("EDIT_MEDIA", "不支持的素材类型")
    root = p.parent.parent
    if ref.startswith("media/"):
        return api.safe_resolve(root / "media", ref[6:])
    prefix = f"projects/{p.name}/"
    if not ref.startswith(prefix):
        raise api.WorkbenchError("EDIT_MEDIA", "只允许当前项目或共享库素材", 403)
    return api.safe_resolve(p, ref[len(prefix) :])


def reference(p, path):
    return path.resolve().relative_to(p.parent.parent.resolve()).as_posix()


@lru_cache(256)
def metadata(path, mtime, size):
    info = _media.probe(path)
    v = _media.video_stream(info) or {}
    return dict(
        seconds=float(v.get("duration") or info["format"].get("duration") or 0),
        audio=bool(_media.audio_stream(info)),
        width=v.get("width"),
        height=v.get("height"),
    )


def meta(f):
    st = f.stat()
    return metadata(f, st.st_mtime_ns, st.st_size)


UPLOAD_LICENSES = ("unknown", "commercial-ok", "restricted", "reference-only", "forbidden")


def thumbnail_path(p, ref):
    f = source(p,ref)
    st = f.stat()
    key = hashlib.sha256(f'thumb1:{ref}:{st.st_mtime_ns}:{st.st_size}'.encode()).hexdigest()[:24]
    return api.safe_resolve(p, f'edit/cache/{key}.jpg')


def import_item(p, path, row, cfg):
    ref = reference(p,path)
    thumb = thumbnail_path(p,ref)
    return dict(tags=row.get('tags',[]), seconds=row.get('seconds'),
                thumbnail=reference(p,thumb) if thumb.is_file() else None,
                previewError=row.get('previewError'), src=reference(p, path), kind=kind(path), name=path.name, group="导入",
                assetId=row.get("id"), source=row.get("source", ""), purpose=row.get("purpose", ""),
                license=row.get("license", "unknown"), sha256=row.get("sha256", ""),
                missingFields=asset_licenses.import_gaps(row, cfg))


def catalog(p):
    out = []
    cfg = project_meta.load_cfg(p)
    index = asset_licenses.collect_index(p.parent.parent, p)
    for folder in [
        "assets",
        "inputs",
        "exports",
        "edit/imports",
        "edit/generated",
        "previews/storyboard",
        "remotion/public",
        "../../media",
    ]:
        base = (p / folder).resolve()
        for f in sorted(base.rglob("*")):
            if (
                not kind(f)
                or not f.is_file()
                or "vendor" in f.parts
                or "thumbs" in f.parts
            ):
                continue
            try:
                ref = reference(p, f)
                source(p, ref)
            except (ValueError, api.WorkbenchError):
                continue
            group = (
                "共享"
                if folder == "../../media"
                else "导入"
                if "imports" in folder
                else "AI"
                if "generated" in f.parts or "storyboard" in f.parts
                else "项目"
            )
            if group == "导入":
                out.append(import_item(p, f, index.get(ref, {}), cfg))
            else:
                item = dict(src=ref, kind=kind(f), name=f.name, group=group)
                if row := index.get(ref):
                    item['assetId'] = row.get('assetId') or row.get('id')
                    if isinstance(row.get('tags'),list):
                        item['tags'] = [tag for tag in row['tags'] if isinstance(tag,str)]
                out.append(item)
    return sorted(
        out,
        key=lambda a: (
            0 if a["kind"] == "video" else 1 if a["kind"] == "image" else 2,
            "/takes/" in a["src"],
        ),
    )


@lru_cache(64)
def _canvas_file(path, mtime, size):
    raw = Path(path).read_bytes()
    text = raw.decode("utf-8")
    m = re.search(
        r"/\* AVS independent canvas v1 \*/(.*?)/\* end AVS shots \*/", text, re.S
    )
    found = bool(m) and "window.seekTo" in text
    return hashlib.sha256(raw).hexdigest(), text if found else "", json.loads(m[1]) if found else []


def _read_canvas(f):
    if not f.is_file():
        return "", "", []
    st = f.stat()
    return _canvas_file(f, st.st_mtime_ns, st.st_size)


def canvas_path(p, sha):
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{64}", sha):
        raise api.WorkbenchError("EDIT_MEDIA", "画布版本编号无效")
    return api.safe_resolve(p, f"edit/canvas/{sha}.html")


def canvas(p, sha=None):
    """Read the project's live page, or the immutable copy a clip is pinned to."""
    live = _read_canvas(p / "output_video.html")
    if sha is None:
        return live[1:]
    path = canvas_path(p, sha)
    if path.is_file():
        pinned = _read_canvas(path)
        if pinned[0] != sha:
            raise api.WorkbenchError("EDIT_MEDIA", "固定的画布文件已变化，请先恢复原件", 409)
        return pinned[1:]
    if live[0] == sha:  # Referenced in memory, not yet persisted by a write.
        return live[1:]
    raise api.WorkbenchError("EDIT_MEDIA", "固定的画布文件已丢失，请先恢复原件", 404)


def live_canvas(p):
    sha, text, _ = _read_canvas(p / "output_video.html")
    return sha if text else None


def canvas_ids(t):
    """Pinned page digests in use. None stands for clips still following the live page."""
    return {c.get("canvasSrc") for c in t["clips"] if c["kind"] == "canvas"}


def pin_canvas(p, t, *, legacy=False):
    """Bind unpinned canvas clips in memory. Old revisions use the page recorded at migration."""
    if None not in canvas_ids(t):
        return False
    base = api.safe_resolve(p, "edit/canvas/base.json")
    sha = json.loads(base.read_text())["sha256"] if legacy and base.is_file() else live_canvas(p)
    if not sha:
        return False
    for c in t["clips"]:
        if c["kind"] == "canvas":
            c.setdefault("canvasSrc", sha)
    return True


def save_canvas(p, t, *, source=None, migrated=False):
    """Persist every page the timeline is pinned to, before the timeline itself is written."""
    ids = canvas_ids(t) - {None}
    for sha in ids:
        dest = canvas_path(p, sha)
        if dest.is_file():
            continue
        origin = canvas_path(source, sha) if source else p / "output_video.html"
        if source and not origin.is_file():
            origin = source / "output_video.html"
        raw = origin.read_bytes()
        if hashlib.sha256(raw).hexdigest() != sha:
            raise api.WorkbenchError("EDIT_CONFLICT", "保存期间动画源文件已变化，请重试", 409)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=dest.parent, suffix=".tmp", delete=False) as tmp:
            tmp.write(raw)
        os.replace(tmp.name, dest)
    base = api.safe_resolve(p, "edit/canvas/base.json")
    if migrated and len(ids) == 1 and not base.exists():
        write_json(base, dict(sha256=next(iter(ids))))


def canvas_props(p, t, *, strict=True):
    ids = canvas_ids(t)
    pages = {}
    for sha in ids - {None}:
        try:
            pages[sha] = canvas(p, sha)[0]
        except api.WorkbenchError:
            if strict:
                raise
    return dict(canvas=canvas(p)[0] if None in ids else "", canvases=pages)


def canvas_upgrade(p, t, c, shots=None):
    """Map one pinned clip to the live page. Return (status, reason, patch)."""
    _, old = canvas(p, c["canvasSrc"])
    sha = live_canvas(p)
    _, new = canvas(p)
    if not sha:
        return "missing", "当前动画源文件不可用", None
    ids = shots if shots is not None else shot_ids(p)
    if c.get("shotId") and len(ids) == len(new):
        i = ids.index(c["shotId"]) if ids.count(c["shotId"]) == 1 else None
    else:
        i = c["cue"] if len(old) == len(new) else None
    if i is None:
        return "missing", "新版动画里找不到这一镜", None
    was, cue = old[c["cue"]], new[i]
    inside = c["offset"] - sum(q["frames"] for q in old[: c["cue"]])
    if inside + c["duration"] > cue["frames"]:
        room = max(0, cue["frames"] - inside)
        return "short", (f"新镜头从当前入点起只有 {room} 帧，这一段需要 {c['duration']} 帧，请先缩短"
                         if room else "新镜头短于当前入点，请先调整入点"), None
    params = {k: v for k, v in cue.items() if isinstance(v, str)}
    for k, v in c.get("params", {}).items():
        if v == was.get(k):
            continue
        if k not in params:
            return "text", f"新镜头没有「{k}」字段，人工改过的文字放不进去", None
        params[k] = v
    patch = dict(canvasSrc=sha, cue=i, params=params,
                 offset=sum(q["frames"] for q in new[:i]) + inside)
    locks = c.get("fieldLocks", [])
    track = next(tr for tr in t["tracks"] if tr["id"] == c["track"])
    if (c.get("locked") or track.get("locked") or ("text" in locks and params != c.get("params", {}))
            or ("timing" in locks and patch["offset"] != c["offset"])):
        return "locked", "片段、轨道或相关属性已锁定", None
    return "ready", "", patch


def shot_ids(p):
    try:
        return [s["shotId"] for s in project_timeline.timeline_content(p, project_meta.load_cfg(p))["shots"]]
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ArithmeticError):
        return []


def canvas_change(p, t):
    """List clips pinned to an older page, with the reason when one cannot be upgraded yet."""
    sha = live_canvas(p)
    stale = [c for c in t["clips"] if c["kind"] == "canvas" and c.get("canvasSrc") not in (None, sha)]
    if not sha or not stale:
        return None
    shots = shot_ids(p)
    items = []
    for c in sorted(stale, key=lambda c: c["start"]):
        try:
            status, reason, _ = canvas_upgrade(p, t, c, shots)
        except (api.WorkbenchError, IndexError, KeyError) as exc:
            status, reason = "missing", getattr(exc, "message", None) or "旧画面无法读取"
        items.append(dict(id=c["id"], name=c.get("name") or c["id"], start=c["start"], status=status, reason=reason))
    return dict(src=sha, items=items)


def seed(p, cfg):
    d = cfg.get("delivery", {})
    fps = int(d.get("fps") or 30)
    content = project_timeline.timeline_content(p, cfg)
    shots = content["shots"]
    total = content["totalFrames"]
    clips = []
    latest = (cfg.get("exports") or [{}])[-1].get("path")
    if not latest:
        latest = next(
            (
                str(f.relative_to(p))
                for f in sorted((p / "exports").glob("*.mp4"), reverse=True)
            ),
            None,
        )
    video = api.safe_resolve(p, latest) if latest else None
    src = reference(p, video) if video else None
    info = meta(video) if video and video.exists() else {}
    length = (
        round(info.get("seconds", 0) * fps)
        or total
        or round(d.get("durationSec", 5) * fps)
    )
    _, cues = canvas(p)
    native = (
        len(cues) == len(shots)
        and bool(cues)
        and sum(x["frames"] for x in cues) == length
    )
    pos = 0

    def add_shot(start, end, name, shot=None, i=0):
        if end <= start:
            return
        c = dict(
            id=f"shot-{start}",
            track="video",
            start=start,
            duration=end - start,
            offset=start,
            name=name,
            kind="video" if src else "pending",
            muted=True,
        )
        if src:
            c["src"] = src
        if shot:
            c.update(shotId=shot["shotId"], sceneId=shot["sceneId"])
        if native and shot:
            c.update(
                kind="canvas",
                cue=i,
                params={k: v for k, v in cues[i].items() if isinstance(v, str)},
            )
        clips.append(c)

    for i, sh in enumerate(shots):
        lo, hi = max(pos, sh["startFrame"]), min(length, sh["endFrameExclusive"])
        if hi <= lo:
            continue
        add_shot(pos, lo, "过场")
        add_shot(lo, hi, sh["title"] or sh["shotId"] or f"镜头 {i + 1}", sh, i)
        pos = hi
    if src or shots:
        add_shot(pos, length, "成片" if not shots else "片尾")
    mix = next(
        (
            x
            for x in (p / "assets/audio/mix.wav", p / "remotion/public/audio/mix.wav")
            if x.is_file() and abs(meta(x)["seconds"] * fps - length) <= 2
        ),
        None,
    )
    audio = reference(p, mix) if mix else src if info.get("audio") else None
    if audio:
        clips.append(
            dict(
                id="original-audio",
                track="voice",
                kind="audio",
                src=audio,
                name="原始混音" if mix else "成片原声",
                start=0,
                duration=length,
                offset=0,
            )
        )
    return dict(
        schema=1,
        revision=0,
        width=d.get("width") or info.get("width") or 1080,
        height=d.get("height") or info.get("height") or 1920,
        fps=fps,
        duration=length,
        background="transparent" if d.get("alpha") else "#101114",
        tracks=[dict(id=k, name=v) for k, v in TRACKS.items()],
        clips=clips,
        undo=[],
        redo=[],
        history=[],
    )


def describe_import(p, path, row):
    if kind(path)=='font' or path.suffix.lower()=='.svg':
        return
    try:
        preview = prepare(p,reference(p,path),'thumbnail')
        if preview.get('seconds'):
            row['seconds'] = preview['seconds']
        row.pop('previewError',None)
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError, api.WorkbenchError):
        row['previewError'] = '无法生成预览，请核对格式或文件内容'


def prepare(p, ref, mode):
    f = source(p, ref)
    typ = kind(f)
    if not f.is_file():
        raise api.WorkbenchError("MISSING_MEDIA", "素材已丢失", 404)
    if mode == 'thumbnail' and typ in ('audio','video'):
        raw = subprocess.check_output(['ffprobe','-v','error','-protocol_whitelist','file,pipe',
                                       '-show_entries','format=duration','-of','json',str(f)],
                                      timeout=20,stderr=subprocess.DEVNULL)
        info = dict(seconds=float(json.loads(raw)['format'].get('duration') or 0))
    else:
        info = meta(f) if typ in ("audio", "video") else {}
    if mode == "info":
        return info
    stamp = f"strip2:{ref}:{f.stat().st_mtime_ns}:{f.stat().st_size}:{mode}"
    key = hashlib.sha256(stamp.encode()).hexdigest()[:24]
    cfg = api._read_json_safe(p / "project.json") or {}
    readonly = cfg.get("status") == "approved" or cfg.get("archived") or not cfg
    cache = (
        api.safe_resolve(p, "edit/cache")
        if not readonly
        else api.safe_resolve(p.parent.parent, "previews/edit-cache/" + p.name)
    )
    cache.mkdir(parents=True, exist_ok=True)
    ext = {"wave": "json", "proxy": "mp4", "strip": "jpg", "thumbnail":"jpg"}.get(mode)
    if not ext:
        raise api.WorkbenchError("EDIT_MEDIA", "未知预览类型")
    dest = cache / f"{key}.{ext}"
    if mode == 'thumbnail':
        dest = cache / thumbnail_path(p,ref).name
    if not dest.exists():
        cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(f)]
        with tempfile.NamedTemporaryFile(
            dir=cache, suffix="." + ext, delete=False
        ) as tmp:
            temp = Path(tmp.name)
        try:
            if mode == 'thumbnail':
                if typ == 'font' or f.suffix.lower()=='.svg':
                    raise api.WorkbenchError('EDIT_MEDIA','字体和矢量图使用原生预览')
                args = (['-filter_complex','showwavespic=s=320x180:colors=0x57f3da'] if typ=='audio' else
                        ['-vf','scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2'])
                subprocess.run(cmd[:5]+['-protocol_whitelist','file,pipe']+cmd[5:]+args+
                               ['-frames:v','1','-q:v','4',str(temp)],check=True,timeout=60,capture_output=True)
                if not temp.stat().st_size:
                    raise api.WorkbenchError('EDIT_MEDIA','未解码出预览画面')
            elif mode == "wave":
                if not info.get("audio"):
                    return {"peaks": []}
                data = subprocess.check_output(
                    cmd + ["-vn", "-ac", "1", "-ar", "4000", "-f", "s16le", "-"],
                    timeout=90,
                )
                pcm = array.array("h", data)
                step = max(64, len(pcm) // 6000)
                peak = max(map(abs, pcm), default=1) or 1
                temp.write_text(
                    json.dumps(
                        [
                            round(100 * max(map(abs, pcm[i : i + step])) / peak)
                            for i in range(0, len(pcm), step)
                        ]
                    )
                )
            else:
                if typ != "video":
                    raise api.WorkbenchError("EDIT_MEDIA", "请选择视频素材")
                if mode == "proxy":
                    args = [
                        "-vf",
                        "scale='min(960,iw)':'min(960,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                        "-c:v",
                        "libx264",
                        "-preset",
                        "veryfast",
                        "-g",
                        "12",
                        "-pix_fmt",
                        "yuv420p",
                        "-c:a",
                        "aac",
                        "-movflags",
                        "+faststart",
                    ]
                else:
                    args = [
                        "-an",
                        "-vf",
                        f"fps={24 / max(0.001, info['seconds'])},scale=96:54:force_original_aspect_ratio=increase,crop=96:54,tile=24x1",
                        "-frames:v",
                        "1",
                    ]
                subprocess.run(cmd + args + [str(temp)], check=True, timeout=600)
            os.replace(temp, dest)
        finally:
            temp.unlink(missing_ok=True)
    return {
        **info,
        **(
            {"peaks": json.loads(dest.read_text())}
            if mode == "wave"
            else {"src": reference(p, dest)}
        ),
    }
