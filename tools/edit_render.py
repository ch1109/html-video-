"""Offline Remotion job. Stage immutable inputs and publish only a matching revision."""

from __future__ import annotations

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
    edit,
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


def fingerprint(p, t):
    h = hashlib.sha256(json.dumps(edit.snapshot(t), sort_keys=True).encode())
    for path in [
        ENTRY,
        ENTRY.with_name("composition.tsx"),
        ENTRY.with_name("motion.tsx"),
        ENTRY.with_name("motion.json"),
        *(media.source(p, ref) for ref in sorted(edit.refs(t))),
    ]:
        h.update(file_sha256(path).encode())
    if any(c["kind"] == "canvas" for c in t["clips"]):
        h.update(file_sha256(p / "output_video.html").encode())
    return "sha256:" + h.hexdigest()


def matches(p, recorded):
    try:
        return fingerprint(p, edit.get(p)) == recorded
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


def run(p, action, rev, start, end):
    began = time.monotonic()
    edit.require(action in ("preview", "render"))
    preview = action == "preview"
    with project_lock(p):
        edit.writable(p)
        cfg = edit.read(p / "project.json")
        t = edit.get(p)
        edit.require(t["revision"] == rev, "修订号已变化")
        edit.validate(p, t)
        edit.require(
            0 <= start < end <= t["duration"]
            and (preview or (start == 0 and end == t["duration"])),
            "渲染范围无效",
        )
        edit.require(
            all(cfg["delivery"].get(k) == t[k] for k in ("width", "height", "fps")),
            "工程与交付规格不一致",
        )
        edit.require(not edit.missing(p, t), f"素材丢失 {edit.missing(p, t)}")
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
        fp = fingerprint(p, t)
        if not preview:
            visible = {tr["id"] for tr in t["tracks"] if not tr.get("hidden")}
            edit.require(
                any(c["kind"] != "audio" and c["track"] in visible for c in t["clips"]),
                "没有可见画面",
            )
            from tools import deliver

            refs = [
                dict(shotId=str(i), src=r) for i, r in enumerate(sorted(edit.refs(t)))
            ]
            _, violations = deliver._scan_storyboard_assets(
                {"scenes": [{"shots": refs}]},
                cfg,
                deliver._collect_license_index(p.parent.parent, p),
            )
            edit.require(not violations, "素材授权未通过 " + str(violations))
            report = Result(tool="edit.check")
            report.metrics.update(
                revision=rev,
                compositionFingerprint=fp,
                frames=t["duration"],
                assetCount=len(refs),
            )
            edit.write(
                edit.api.safe_resolve(p, f"edit/checks/{rev}.json"), report.to_dict()
            )
        ver = render.next_version(cfg.get("exports", []))
    for d in ("checks", "exports", "previews", "edit/cache"):
        edit.api.safe_resolve(p, d).mkdir(parents=True, exist_ok=True)
    is_alpha = alpha.is_alpha(cfg) and not preview
    rel = (
        f"previews/edit-{rev}-{start}-{end}-{fp[7:15]}.mp4"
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
            canvas=media.canvas(p)[0]
            if any(c["kind"] == "canvas" for c in t["clips"])
            else "",
        )
        edit.write(tmp / "props.json", props)
        for ref, filename in files.items():
            edit.require(
                file_sha256(public / filename) == file_sha256(media.source(p, ref)),
                "复制期间素材变化",
            )
        edit.require(matches(p, fp), "准备期间剪辑工程已变化")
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
            os.replace(target, p / rel)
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
                    cfg == edit.read(p / "project.json") and matches(p, fp),
                    "渲染期间工程有变化，请重新导出",
                )
                edit.require(
                    not any(
                        (p / "exports" / f"{ver}.{ext}").exists()
                        for ext in ("mov", "mp4", "review.json")
                    ),
                    "版本文件已存在，已停止覆盖",
                )
                sb, content = review(t)
                sb_path = edit.api.safe_resolve(p, f"edit/exports/{ver}.json")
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
                    editing=True,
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
            )
        )
    )


if __name__ == "__main__":
    run(Path(sys.argv[1]), sys.argv[2], *map(int, sys.argv[3:]))
