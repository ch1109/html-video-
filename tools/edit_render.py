"""Offline Remotion job. Stage immutable inputs and publish only a matching revision."""

from __future__ import annotations

import base64
import copy
import re
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import (
    _media,
    _remotion,
    alpha,
    asset_licenses,
    edit,
    export_manifest,
    project_timeline,
    render,
    studio,
)
from tools import edit_media as media
from tools._contract import Result
from tools._fingerprint import file_sha256
from tools.workbench_feedback import project_lock

ROOT = Path(__file__).resolve().parents[1]
ENTRY = ROOT / "workbench/editor/render.tsx"


def fingerprint(p, t, *, legacy=False):
    pages = media.canvas_ids(t)
    doc = edit.snapshot(t)
    if len(pages) == 1:
        # Pinning a whole timeline to one page does not change its content.
        doc = dict(doc, clips=[{k: v for k, v in c.items() if k != "canvasSrc"} for c in t["clips"]])
    h = hashlib.sha256(json.dumps(doc, sort_keys=True).encode())
    sources = [
        ENTRY,
        ENTRY.with_name("composition.tsx"),
        ENTRY.with_name("motion.tsx"),
        ENTRY.with_name("motion.json"),
    ] if legacy else []
    for path in sources + [media.source(p, ref) for ref in sorted(edit.refs(t))]:
        h.update(file_sha256(path).encode())
    for sha in sorted(pages, key=str):
        if sha:
            media.canvas(p, sha)  # Reject a missing or altered pinned page.
        h.update((sha or file_sha256(p / "output_video.html")).encode())
    return ("sha256:" if legacy else "edit-v2:") + h.hexdigest()


def matches(p, recorded):
    try:
        return fingerprint(p, edit.get(p), legacy=str(recorded).startswith("sha256:")) == recorded
    except (OSError, ValueError, KeyError, edit.Error):
        return False


def review(t):
    fps = t["fps"]
    length = t["duration"]
    clips = sorted(t["clips"], key=lambda c: c["start"])
    scenes = []
    sentences = []
    hidden = {tr["id"] for tr in t["tracks"] if tr.get("hidden")}
    for c in clips:
        if c["track"] in hidden:
            continue
        start = c["start"]
        end = start + c["duration"]
        if c["track"] == "video":
            scenes.append(
                dict(
                    sceneId=c.get("sceneId") or c["id"],
                    title=c.get("name", ""),
                    shots=[
                        dict(shotId=c["id"], startFrame=start, endFrameExclusive=end)
                    ],
                )
            )
        text = c.get("params", {}).get("sub") or (
            c.get("text") if c["track"] == "caption" else ""
        )
        if text:
            sentences.append(
                dict(
                    index=len(sentences),
                    text=text,
                    startFrame=start,
                    endFrameExclusive=end,
                    startSec=start / fps,
                    endSec=end / fps,
                    sceneId=c.get("sceneId"),
                    shotId=c["id"],
                )
            )
    if not scenes:
        scenes = [
            dict(
                sceneId="edit",
                title="全片",
                shots=[dict(shotId="edit", startFrame=0, endFrameExclusive=length)],
            )
        ]
    sb = dict(fps=fps, scenes=scenes)
    content = dict(
        fps=fps,
        width=t["width"],
        height=t["height"],
        totalFrames=length,
        durationSec=round(length / fps, 3),
        shots=project_timeline._shots_from_storyboard(sb, fps),
        shotSource="edit",
        sentenceSource="edit",
        sentences=sentences,
    )
    return sb, content


def text_layout(p, t, cfg):
    visible = {tr['id'] for tr in t['tracks'] if not tr.get('hidden')}
    clips = [c for c in t['clips'] if c['track'] in visible]
    texts = [c for c in clips if c.get('graphic') in ('ring', 'callout') or
             (c['kind'] == 'text' and c.get('text') and not c.get('graphic'))]
    canvas = [c['id'] for c in clips if c['kind'] == 'canvas']
    result = dict(samples=[], failures=[], measured={})
    if texts:
        fonts = {c['fontSrc'] for c in texts if c.get('fontSrc')}
        request = dict(timeline={**edit.snapshot(t), 'clips': texts}, policy=cfg.get('editPolicy') or {},
                       fonts={r: base64.b64encode(media.source(p, r).read_bytes()).decode() for r in fonts})
        cp = subprocess.run(['node', 'tools/edit_layout.mjs'], input=json.dumps(request), text=True,
                            capture_output=True, cwd=ROOT, env=_remotion.env(), timeout=90, check=True)
        result = json.loads(cp.stdout)
    measured = result.pop('measured')
    failed = {r['id'] for r in result['failures']}
    transitions = {cid for c in clips if c.get('transitionFrames') for cid in (c['id'], c.get('previous'))}
    for key in ('native', 'graphic'):
        group = [c for c in texts if bool(c.get('graphic')) == (key == 'graphic')]
        ids = [c['id'] for c in group]
        frames = sum(measured.get(cid, 0) for cid in ids)
        expected = sum(c['duration'] for c in group)
        state = ('not-applicable' if not ids else 'fail' if failed.intersection(ids) else
                 'not-tested' if not frames else 'partial' if frames != expected else 'pass')
        result[key] = dict(state=state, ids=ids, frames=frames, expected=expected)
    result['canvas'] = dict(state='not-tested' if canvas else 'not-applicable', ids=canvas,
                            reason='独立画布内部文字需人工复核' if canvas else '')
    result['transition'] = dict(state='not-tested' if transitions else 'not-applicable',
                                ids=sorted(transitions - {None}))
    states = {result[k]['state'] for k in ('native', 'graphic', 'canvas', 'transition')} - {'not-applicable'}
    result['state'] = ('fail' if 'fail' in states else 'partial' if 'partial' in states or len(states)>1
                       else next(iter(states), 'not-applicable'))
    return result


def preview_window(t, start, end):
    visible = {tr["id"] for tr in t["tracks"] if not tr.get("hidden")}
    clips = [c for c in t["clips"] if c["track"] in visible and c["start"] < end
             and c["start"] + c["duration"] > start]
    previous = {c.get("previous") for c in clips if c.get("transitionFrames")}
    ids = previous | {c["id"] for c in clips}
    # A preceding clip may itself carry an earlier transition. It is only
    # sampled as an outgoing layer here, never as a new incoming transition.
    selected = []
    for c in t["clips"]:
        if c["id"] in ids:
            if c["start"] + c["duration"] <= start:
                c = {k:v for k,v in c.items() if k not in ("previous", "transition", "transitionMode", "transitionFrames")}
            selected.append(c)
    return dict(t, clips=selected)


def preview_key(p, window, start, end, environment):
    # Keep interpolation endpoints, track order, transitions and media digests.
    t = copy.deepcopy(edit.snapshot(window))
    for field in ('revision', 'duration'):
        t.pop(field,None)
    tracks = {c['track'] for c in t['clips']}
    t['tracks'] = [tr for tr in t['tracks'] if tr['id'] in tracks]
    for clip in t['clips']:
        lo,hi = start-clip['start'], end-clip['start']
        if lo < clip['duration']:
            edit.crop_ranges(clip,lo,hi)
    key = [start,end,fingerprint(p,t),environment]
    return hashlib.sha256(json.dumps(key,sort_keys=True).encode()).hexdigest()


def cached_preview(p,receipt,key):
    try:
        item = edit.read(receipt)
        rel = item['path']
        if not re.fullmatch(r'previews/edit-\d+-\d+-\d+-'+key+r'\.mp4',rel):
            return None
        path = edit.api.safe_resolve(p,rel)
        if path == p/rel and file_sha256(path)==item['sha256']:
            return rel
    except (OSError, ValueError, TypeError, KeyError, edit.Error):
        return None


def check_assets(p, cfg, refs):
    # An edit export is for review. Recheck approved commercial delivery against live registrations.
    shots = [dict(shotId=str(i), src=r) for i, r in enumerate(sorted(refs))]
    return asset_licenses.scan_assets(
        {"scenes": [{"shots": shots}]}, cfg, asset_licenses.collect_index(p.parent.parent, p)
    )


def run(p, action, rev, start, end, *, publish_gate=None, use_cache=True):
    if publish_gate and publish_gate.exists():
        raise edit.Error('EDIT_CANCELLED','已取消导出')
    began = time.monotonic()
    edit.require(action in ("preview", "render"))
    preview = action == "preview"
    with project_lock(p):
        edit.writable(p)
        cfg = edit.read(p / "project.json")
        t = edit.get(p)
        edit.require(t["revision"] == rev, "修订号已变化")
        edit.require(
            0 <= start < end <= t["duration"]
            and (preview or (start == 0 and end == t["duration"])),
            "渲染范围无效",
        )
        edit.require(
            all(cfg["delivery"].get(k) == t[k] for k in ("width", "height", "fps")),
            "工程与交付规格不一致",
        )
        if preview:
            t = preview_window(t, start, end)
            # The player needs the original length even if this window ends earlier.
            duration = t["duration"]
            edit.validate(p, t)
            t["duration"] = duration
        else:
            edit.validate(p, t)
        missing = edit.missing(p, t)
        if missing:
            clip = next(c for c in t["clips"] if any(c.get(k) in missing for k in ("src", "fontSrc")))
            raise edit.Error("EDIT_INVALID", f"{clip['id']} 第 {clip['start']} 帧 · 缺少素材 {missing}")
        edit.require(
            bool(t["clips"])
            and not any(
                c["kind"] == "pending"
                and c["start"] < end
                and c["start"] + c["duration"] > start
                for c in t["clips"]
            ),
            "仍有未制作的镜头",
        )
        env_files = export_manifest.environment()
        fp = fingerprint(p, t)
        if not preview:
            visible = {tr["id"] for tr in t["tracks"] if not tr.get("hidden")}
            edit.require(
                any(c["kind"] != "audio" and c["track"] in visible for c in t["clips"]),
                "没有可见画面",
            )
            refs = edit.refs(t)
            inventory, violations = check_assets(p, cfg, refs)
            edit.require(not violations, "素材授权未通过 " + str(violations))
            report = Result(tool="edit.check")
            report.metrics.update(
                revision=rev,
                compositionFingerprint=fp,
                frames=t["duration"],
                assetCount=len(refs),
                licenseInventory=inventory,
                pendingCommercialRefs=[r["ref"] for r in inventory if not r["commercialEligible"]],
            )

        ver = export_manifest.available_version(p, cfg.get("exports", []))
    if not preview:
        layout = text_layout(p, t, cfg)
        report.metrics["layout"] = layout
        for problem in layout["failures"]:
            report.add_issue("EDIT_LAYOUT", problem["reason"], location=problem["id"], frame=problem["frame"],
                             end=problem["end"], track=problem["track"])
        edit.write(edit.api.safe_resolve(p, f"edit/checks/{rev}.json"), report.to_dict())
        if report.issues:
            issue = report.issues[0]
            raise edit.Error("EDIT_LAYOUT", f"{issue['location']} 第 {issue['frame']} 帧 · {issue['message']}")
    for d in ("checks", "exports", "previews", "edit/cache"):
        edit.api.safe_resolve(p, d).mkdir(parents=True, exist_ok=True)
    is_alpha = alpha.is_alpha(cfg) and not preview
    if preview:
        key = preview_key(p,t,start,end,env_files)
        receipt = edit.api.safe_resolve(p,f'edit/cache/preview-{key}.json')
        if use_cache and (hit := cached_preview(p,receipt,key)):
            with project_lock(p):
                edit.writable(p)
                live = preview_window(edit.get(p),start,end)
                edit.require(fingerprint(p,live)==fp and export_manifest.environment()==env_files,
                             '预览期间工程已变化')
                print('AVS_OUTPUT '+json.dumps(dict(url=f'/files/projects/{p.name}/{hit}',
                       revision=rev,version=None,frames=end-start,cacheHit=True)))
                return
    rel = (
        f"previews/edit-{rev}-{start}-{end}-{key}.mp4"
        if preview
        else f"exports/{ver}.mp4"
    )
    log = p / "checks" / ("edit-preview.log" if preview else f"render-{ver}.log")
    with tempfile.TemporaryDirectory(dir=p / "edit/cache") as scratch:
        tmp = Path(scratch)
        public = tmp / "public"
        public.mkdir()
        files = {}
        for i, ref in enumerate(sorted(edit.refs(t))):
            f = media.source(p, ref)
            files[ref] = f"asset{i}{f.suffix.lower()}"
            shutil.copyfile(f, public / files[ref])
        props = dict(
            timeline=edit.snapshot(t),
            files=files,
            **media.canvas_props(p, t),
        )
        edit.write(tmp / "props.json", props)
        for ref, filename in files.items():
            edit.require(
                file_sha256(public / filename) == file_sha256(media.source(p, ref)),
                "复制期间素材变化",
            )
        def unchanged():
            live = edit.get(p)
            return fingerprint(p, preview_window(live, start, end) if preview else live) == fp and export_manifest.environment() == env_files
        edit.require(unchanged(), "准备期间剪辑工程已变化")
        target = tmp / ("master.mov" if is_alpha else "output.mp4")
        args = [
            "render",
            str(ENTRY),
            "Edit",
            str(target),
            f"--props={tmp}/props.json",
            f"--public-dir={public}",
            f"--frames={start}-{end - 1}",
            "--concurrency=4",
            "--image-format=png",
        ]
        args += (
            ["--codec=prores", "--prores-profile=4444", "--pixel-format=yuva444p10le"]
            if is_alpha
            else ["--codec=h264", "--crf=16"]
        )
        with (
            log.open("w") as out,
            subprocess.Popen(
                _remotion.build_cmd(args),
                env=_remotion.env(),
                cwd=ROOT,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            ) as proc,
        ):
            for line in proc.stdout:
                out.write(line)
                print(line, end="", flush=True)
            if proc.wait():
                raise RuntimeError("Remotion 渲染失败，详见 " + str(log))
        edit.require(
            _media.frame_count(_media.probe(target)) == end - start,
            "渲染帧数与选区不一致",
        )
        if preview:
            edit.require(unchanged(), "预览期间工程已变化")
            digest = file_sha256(target)
            os.replace(target, p / rel)
            edit.write(receipt,dict(path=rel,sha256=digest))
        else:
            master = None
            alpha_meta = None
            if is_alpha:
                master = f"exports/{ver}.mov"
                bg = alpha.preview_bg(cfg)
                alpha.derive_preview(
                    target,
                    tmp / "output.mp4",
                    bg,
                    has_audio=cfg["delivery"].get("audio") != "none",
                )
                v = _media.video_stream(_media.probe(target))
                alpha_meta = dict(
                    path=master,
                    sha256=file_sha256(target),
                    codec=v["codec_name"],
                    pixFmt=v["pix_fmt"],
                    previewBackground=bg,
                )
            with project_lock(p):
                edit.writable(p)
                edit.require(
                    cfg == edit.read(p / "project.json") and unchanged(),
                    "渲染期间工程有变化，请重新导出",
                )
                edit.require(
                    not any(
                        (p / "exports" / f"{ver}.{ext}").exists()
                        for ext in ("mov", "mp4", "review.json")
                    ),
                    "版本文件已存在，已停止覆盖",
                )
                if publish_gate:
                    # Cancellation and publication compete for the same exclusive file.
                    with publish_gate.open('x') as gate:
                        gate.write('publishing')
                sb, content = review(t)
                sb_path = edit.api.safe_resolve(p, f"edit/exports/{ver}.json")
                edit.require(not sb_path.exists(), "版本分镜已存在")
                edit.write(sb_path, sb)
                if master:
                    os.replace(target, p / master)
                os.replace(tmp / "output.mp4", p / rel)
                wall = round(time.monotonic() - began, 2)
                meta = dict(
                    engine="remotion-edit",
                    editRevision=rev,
                    wallSec=wall,
                    log=log.relative_to(p).as_posix(),
                )
                res = render.register_export(
                    p,
                    cfg,
                    Result(tool="edit.render"),
                    ver,
                    rel,
                    master,
                    alpha_meta,
                    log,
                    fp,
                    meta,
                    wall,
                    f"剪辑台第 {rev} 次修订",
                    content,
                    editing=True, edit_inputs=(t, sb, env_files, report.to_dict()),
                )
                edit.require(not res.issues, str(res.issues))
                res = studio.finish_render(
                    p, res, edit_board=sb_path, frames=t["duration"]
                )
            print(json.dumps(res.to_dict(), ensure_ascii=False))
            edit.require(
                res.final_status() not in ("blocked", "fail"),
                "成片终检未通过，请查看检查报告",
            )
    print(
        "AVS_OUTPUT "
        + json.dumps(
            dict(
                url=f"/files/projects/{p.name}/{rel}",
                revision=rev,
                version=None if preview else ver,
                frames=end - start,
                cacheHit=False,
            )
        )
    )


if __name__ == "__main__":
    if len(sys.argv)>6:
        import signal
        def cancelled(*_):
            raise SystemExit(143)
        signal.signal(signal.SIGTERM,cancelled)
    run(Path(sys.argv[1]), sys.argv[2], *map(int, sys.argv[3:6]),
        publish_gate=Path(sys.argv[6]) if len(sys.argv)>6 else None)
