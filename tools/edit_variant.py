"""Derive a no-subtitle or no-voice file from one exported version. The version itself never changes."""
import copy
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import _media, alpha, edit, edit_media as media, edit_render, export_manifest
from tools._fingerprint import file_sha256
from tools.workbench_feedback import project_lock

LABELS = {"no-subtitle": "无字幕版", "no-voice": "无配音版"}


def _record(p, version):
    cfg = edit.read(p / "project.json")
    record = next((e for e in cfg.get("exports") or [] if e.get("version") == version), None)
    edit.require(record, f"找不到版本 {version}")
    edit.require((record.get("render") or {}).get("engine") == "remotion-edit" and record.get("contentFingerprint"),
                 "只有剪辑台导出的版本能另存，请先从剪辑台导出")
    return cfg, record


def _film(p, ref):
    """A finished picture or mix, where subtitles or voice can no longer be told apart."""
    parts = Path(ref).parts
    return (parts[:2] == ("projects", p.name) and (parts[2] == "exports" or parts[2:5] == ("edit", "imports", "original"))
            or Path(ref).stem == "mix")


def plan(p, version, kind):
    """Return the derived timeline, or refuse when the result would not be what its name says."""
    edit.require(kind in LABELS, "未知的另存类型")
    cfg, record = _record(p, version)
    edit.require(not alpha.is_alpha(cfg), "透明底项目暂不支持另存")
    try:
        data = export_manifest.load(p, record)
    except (OSError, KeyError, ValueError) as exc:
        raise edit.Error("VARIANT_SOURCE", f"{version} 的导出清单无法核对，请重新导出后再另存", 409) from exc
    t = copy.deepcopy(data["timeline"])
    edit.require(file_sha256(p / record["path"]) == record["sha256"], f"{version} 的成片已变化，请先核对文件")
    edit.require(edit_render.fingerprint(p, t) == record["contentFingerprint"], "这一版用到的素材已变化，请重新导出后再另存")
    edit.require(data["environment"] == export_manifest.environment(), "渲染组件在这一版之后有更新，请重新导出后再另存")
    tracks = edit.index(t["tracks"])
    shown = [c for c in t["clips"] if not tracks[c["track"]].get("hidden")]
    name = lambda c: c.get("name") or c["id"]
    if kind == "no-subtitle":
        for c in shown:
            edit.require(c["kind"] != "canvas" or not (c.get("params") or {}).get("sub"),
                         f"「{name(c)}」的字幕画在动画里，去不掉，请在动画源文件里关闭字幕后重新导出")
            edit.require(c["kind"] != "video" or not _film(p, c["src"]),
                         f"「{name(c)}」用的是成片，可能已烧录字幕，无法确认能去干净")
        edit.require(any(c["track"] == "caption" and c["kind"] == "text" for c in shown), "这一版没有独立字幕，不需要另存")
        tracks["caption"]["hidden"] = True
    else:
        heard = [c for c in shown if c["kind"] in ("audio", "video")
                 and not c.get("muted") and not tracks[c["track"]].get("muted")]
        heard = [c for c in heard if c["kind"] == "audio" or _media.audio_stream(_media.probe(media.source(p, c["src"])))]
        voice = [c for c in heard if c["track"] == "voice"]
        for c in heard:
            edit.require(not _film(p, c["src"]), f"「{name(c)}」是混好的音轨，配音和音乐分不开")
            edit.require(c["kind"] != "video", f"「{name(c)}」的视频原声可能含人声，请先分离原声并放到对应音轨，再重新导出")
        edit.require(voice, "这一版没有配音，不需要另存")
        tracks["voice"]["muted"] = True
    return cfg, record, t


def run(p, version, kind):
    with project_lock(p):
        edit.api._ensure_writable(p)
        _, record, t = plan(p, version, kind)
    folder = edit.api.safe_resolve(p, "exports/variants")
    for d in (folder, p / "edit/cache", p / "checks"):
        d.mkdir(parents=True, exist_ok=True)
    rel = f"exports/variants/{version}-{kind}.mp4"
    with tempfile.TemporaryDirectory(dir=p / "edit/cache") as scratch:
        tmp = Path(scratch)
        target = tmp / "output.mp4"
        edit_render.stage(p, t, tmp)
        edit_render.encode(tmp, target, 0, t["duration"], p / f"checks/render-{version}-{kind}.log",
                           ["--codec=h264", "--crf=16", "--enforce-audio-track"])
        info = _media.probe(target)
        edit.require(_media.frame_count(info) == t["duration"], "渲染帧数与主版本不一致")
        digest = file_sha256(target)
        with project_lock(p):
            edit.api._ensure_writable(p)
            cfg, live, _ = plan(p, version, kind)
            edit.require(live["sha256"] == record["sha256"], "渲染期间主版本已变化，请重试")
            os.replace(target, p / rel)
            item = dict(kind=kind, path=rel, sha256=digest, sourceSha256=live["sha256"], frames=t["duration"],
                        createdAt=datetime.now().isoformat(timespec="seconds"))
            live["variants"] = [v for v in live.get("variants") or [] if v.get("kind") != kind] + [item]
            edit.write(p / "project.json", cfg)
    print("AVS_OUTPUT " + json.dumps(dict(url=f"/files/projects/{p.name}/{rel}", version=version, kind=kind,
                                          frames=t["duration"], cacheHit=False)))


if __name__ == "__main__":
    run(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
