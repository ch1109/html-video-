#!/usr/bin/env python3
"""两个版本的逐帧差异，按镜头汇总（S14-T1.7）。

回答返修后最要紧的问题：「只改了这一处吗？其他镜头、动效保持原样吗？」
做法：两版各缩到 270 宽，用 ffmpeg ssim 逐帧比较；SSIM 低于阈值的帧连成区间，再对到时间线的镜头上。
确定性渲染下，没改的帧 SSIM 恒为 1.0；阈值留一点余量给编码噪声。声音按波形分段筛查，台词按版本记录比对。

用法：
  .venv/bin/python tools/version_diff.py --project P --a v001 --b v002
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

_REPO = Path(__file__).resolve().parents[1]
if str(_REPO) not in sys.path:
    sys.path.insert(0, str(_REPO))

from tools import project_timeline, project_meta, _media  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402

SSIM_THRESHOLD = 0.9995
SCALE_W = 270
_LINE_RE = re.compile(r"n:(\d+).*?All:([0-9.]+|inf)")


class DiffError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def frame_ssim(a: Path, b: Path, timeout: int = 600) -> list[float]:
    """逐帧 SSIM（All 通道），长度取两者较短的一方。"""
    graph = f"[0:v]scale={SCALE_W}:-2,format=yuv420p[a];[1:v]scale={SCALE_W}:-2,format=yuv420p[b];[a][b]ssim=stats_file=-:shortest=1"
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error", "-i", str(a), "-i", str(b),
           "-lavfi", graph, "-f", "null", "-"]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as exc:
        raise DiffError("DIFF_TIMEOUT", "逐帧比较超时", 504) from exc
    if proc.returncode != 0:
        raise DiffError("DIFF_FAILED", f"ffmpeg 比较失败：{proc.stderr.strip()[-300:]}", 500)
    out = []
    for line in proc.stdout.splitlines():
        m = _LINE_RE.search(line)
        if m:
            out.append(1.0 if m.group(2) == "inf" else float(m.group(2)))
    return out


def ranges_from(scores: list[float], threshold: float = SSIM_THRESHOLD) -> list[tuple[int, int]]:
    """SSIM 低于阈值的帧连成 [起, 止) 区间。"""
    out: list[tuple[int, int]] = []
    start = None
    for i, s in enumerate(scores):
        if s < threshold and start is None:
            start = i
        elif s >= threshold and start is not None:
            out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(scores)))
    return out


def summarize(scores: list[float], shots: list[dict[str, Any]], fps: int) -> dict[str, Any]:
    rngs = ranges_from(scores)
    by_shot = []
    for sh in shots:
        a, b = sh["startFrame"], sh["endFrameExclusive"]
        n = sum(1 for i in range(a, min(b, len(scores))) if scores[i] < SSIM_THRESHOLD)
        lo = min((scores[i] for i in range(a, min(b, len(scores)))), default=1.0)
        by_shot.append({"sceneId": sh["sceneId"], "shotId": sh["shotId"], "title": sh.get("title") or "",
                        "changedFrames": n, "minSsim": round(lo, 5)})
    changed = [s for s in by_shot if s["changedFrames"]]
    if not rngs:
        headline = "两版画面逐帧一致"
    elif changed:
        headline = "画面改动只在 " + "、".join(f"{s['sceneId']}（{s['changedFrames']} 帧）" for s in changed)
    else:
        headline = f"有 {sum(b - a for a, b in rngs)} 帧不同（不在任何镜头范围内）"
    return {
        "frames": len(scores),
        "changedFrames": sum(b - a for a, b in rngs),
        "ranges": [{"startFrame": a, "endFrameExclusive": b, "startSec": round(a / fps, 3),
                    "endSec": round(b / fps, 3)} for a, b in rngs],
        "byShot": by_shot,
        "headline": headline,
        "threshold": SSIM_THRESHOLD,
        "note": "只比较画面（缩到 270 宽逐帧 SSIM），不比较声音",
    }


def audio_changes(paths: list[Path], infos: list[dict]) -> dict:
    """两路解码到 48 kHz 立体声，相减后每 100ms 计算 RMS，保留显著变化区间。"""
    tracks = [_media.audio_stream(info) for info in infos]
    durations = [float((t or {}).get("duration") or i.get("format", {}).get("duration") or 0)
                 for t, i in zip(tracks, infos)]
    base = {"ranges": [], "durations": [round(d, 3) if t else None for d, t in zip(durations, tracks)]}
    if not any(tracks):
        return dict(base, state="silent", text="两版均无音轨")
    if not all(tracks):
        end = durations[0] if tracks[0] else durations[1]
        return dict(base, state="removed" if tracks[0] else "added", text="移除了音轨" if tracks[0] else "新增了音轨",
                    ranges=[{"startSec": 0, "endSec": round(end, 3)}])
    graph = ("[0:a:0]aresample=48000:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo[a];"
             "[1:a:0]aresample=48000:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-1[b];"
             "[a][b]amix=inputs=2:duration=longest:normalize=0,asetnsamples=n=4800:p=1,"
             "astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,"
             "ametadata=mode=print:key=lavfi.astats.Overall.RMS_level:file=-")
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-i", str(paths[0]), "-i", str(paths[1]),
           "-filter_complex", graph, "-vn", "-f", "null", "-"]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    levels = [float(line.split("=")[1]) for line in proc.stdout.splitlines()
              if line.startswith("lavfi.astats.Overall.RMS_level=")]
    if proc.returncode or proc.stderr.strip() or not levels:
        return dict(base, state="unknown", text="音轨解码失败，需回听核对")
    threshold = -48
    spans = ranges_from([0 if value > threshold else 1 for value in levels])
    ranges = [{"startSec": a / 10, "endSec": b / 10} for a, b in spans]
    delta = round(durations[1] - durations[0], 3)
    if abs(delta) >= 0.1:
        ranges.append({"startSec": round(min(durations), 3), "endSec": round(max(durations), 3), "durationOnly": True})
    return dict(base, state="changed" if ranges else "similar", ranges=ranges, thresholdDb=threshold,
                text=f"音轨有 {len(ranges)} 段变化" if ranges else "未检测到明显音轨变化")


def speech_changes(a: dict | None, b: dict | None) -> dict:
    if not a or not b or a.get("sentenceSource") == "none" or b.get("sentenceSource") == "none":
        return {"state": "unknown", "text": "缺少可核验的两版台词时间，需人工核对", "ranges": []}
    left, right = a["sentences"], b["sentences"]
    changes = []
    match = difflib.SequenceMatcher(None, [s["text"] for s in left], [s["text"] for s in right], autojunk=False)
    for kind, i, j, m, n in match.get_opcodes():
        if kind == "equal":
            for x, y in zip(left[i:j], right[m:n]):
                if (x["startSec"], x["endSec"]) == (y["startSec"], y["endSec"]):
                    continue
                changes.append({"kind": "timing", "startSec": min(x["startSec"], y["startSec"]),
                                "endSec": max(x["endSec"], y["endSec"]), "text": y["text"],
                                "startShiftMs": round(1000 * (y["startSec"] - x["startSec"])),
                                "endShiftMs": round(1000 * (y["endSec"] - x["endSec"]))})
        else:
            rows = left[i:j] + right[m:n]
            changes.append({"kind": kind, "startSec": min(r["startSec"] for r in rows),
                            "endSec": max(r["endSec"] for r in rows),
                            "before": " ".join(r["text"] for r in left[i:j]),
                            "after": " ".join(r["text"] for r in right[m:n])})
    return {"state": "changed" if changes else "same", "ranges": changes,
            "text": f"台词文本或时间有 {len(changes)} 处变化" if changes else "台词文本和时间一致"}


def diff_versions(root: Path | str, project_id: str, va: str, vb: str) -> dict[str, Any]:
    project = (Path(root).resolve() / "projects" / project_id).resolve()
    if not project.is_relative_to(Path(root).resolve() / "projects"):
        raise DiffError("PROJECT_NOT_FOUND", "未找到项目", 404)
    records = project_timeline._export_records(project, project_meta.load_cfg(project))
    paths, snapshots, verified = [], [], []
    for version in (va, vb):
        record = next((r for r in records if r.get("version") == version), None)
        if not record:
            raise DiffError("VERSION_NOT_FOUND", f"{project_id} 没有版本 {version}", 404)
        path = (project / record["path"]).resolve()
        if not path.is_relative_to(project):
            raise DiffError("INVALID_PATH", "成片须在本项目内", 403)
        if record.get("sha256") and file_sha256(path) != record["sha256"]:
            raise DiffError("VIDEO_MISMATCH", f"{version} 成片与登记记录不一致", 409)
        verified.append(bool(record.get("sha256")))
        paths.append(path)
        snapshots.append(project_timeline.read_snapshot(project, record, video_checked=True))
    try:
        infos = [_media.probe(path) for path in paths]
        streams = [_media.video_stream(info) or {} for info in infos]
        rates = [_media.fps_of(st) for st in streams]
        counts = [_media.frame_count(info) for info in infos]
        audio = audio_changes(paths, infos)
    except (ValueError, RuntimeError, OSError, ZeroDivisionError, subprocess.TimeoutExpired) as exc:
        raise DiffError("DIFF_FAILED", "无法读取两版成片，检查文件和本机解码工具", 409) from exc
    fps = rates[1]
    newer = snapshots[1]
    if not newer and verified[1] and not (record.get("reviewTimelineSha256") or record.get("reviewTimelineUnavailable")):
        live = project_timeline.build(root, project_id, vb)
        if live["binding"]["state"] == "in-sync":
            newer = live
    shots = newer["shots"] if newer and newer["fps"] == fps else []
    if fps <= 0 or rates[0] != rates[1] or any(st.get("width", 0) <= 0 for st in streams) or (
            streams[0]["width"] * streams[1]["height"] != streams[1]["width"] * streams[0]["height"]):
        out = {"state": "unknown", "headline": "两版画幅或帧率不同，跳过逐帧对比", "ranges": [], "byShot": [],
               "frames": None, "changedFrames": None}
    else:
        scores = frame_ssim(*paths)
        if not scores:
            raise DiffError("DIFF_FAILED", "没有可比较的视频帧", 409)
        if all(counts):
            scores = scores[:min(counts)]
            if len(scores) < min(counts):
                raise DiffError("DIFF_FAILED", "逐帧比较未覆盖完整的重叠区间", 409)
            scores.extend([0.0] * abs(counts[1] - counts[0]))
        out = summarize(scores, shots, fps)
        out["state"] = "changed" if out["changedFrames"] else "similar"
        out["headline"] = f'画面共 {out["changedFrames"]} 帧有变化' if out["changedFrames"] else "未检测到明显画面变化"
    speech = speech_changes(*snapshots)
    if not shots:
        out["byShot"] = []
    affected = []
    for sh in shots:
        kinds = [kind for kind, report in (("video", out), ("audio", audio), ("speech", speech))
                 if any(r["startSec"] < sh["endSec"] and r["endSec"] > sh["startSec"] for r in report["ranges"])]
        if kinds:
            affected.append({k: sh[k] for k in ("sceneId", "shotId", "title", "startSec", "endSec")} | {"kinds": kinds})
    out.update(projectId=project_id, a=va, b=vb, framesByVersion=counts, fpsByVersion=rates,
               videoVerified=verified, audio=audio, speech=speech, affectedShots=affected, shotsMatched=bool(shots),
               note="画面按缩略帧比较，声音按 0.1 秒波形差异筛查，台词取导出记录。需连续播放复核。")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--a", required=True)
    ap.add_argument("--b", required=True)
    ap.add_argument("--root", default=str(_REPO))
    a = ap.parse_args(argv)
    try:
        print(json.dumps(diff_versions(Path(a.root), a.project, a.a, a.b), ensure_ascii=False, indent=2))
    except (DiffError, project_timeline.TimelineError) as exc:
        print(json.dumps({"error": exc.code, "message": exc.message}, ensure_ascii=False), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
