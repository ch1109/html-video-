#!/usr/bin/env python3
"""审片抽帧：按时间点从项目成片抽帧（可前后对照），只写入 `projects/<PID>/review/frames/`。

供工作台 Agent 修订（S6-W1）核查画面用：Agent 被禁止直接调用 ffmpeg（它能写任意路径），
统一经本工具抽帧，输出路径在代码里被限定。

用法：
  workbench_frames.py --project projects/<PID> --times 3.2,5.0 [--version v005]
                      [--compare v004] [--around 6] [--tag REV-001]

- 每个时间点输出 1 张 PNG：`--around N` 时为 f-N / f / f+N 三帧横排；
  `--compare` 时上排旧版、下排新版，便于一眼看出改动。
- 标准输出为 JSON（Result 契约），`artifacts` 列出生成的图片路径，Agent 再用 Read 看图。
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._media import fps_of, frame_count, probe, video_stream  # noqa: E402
from tools.make_contact_sheet import LABEL_FONT, timecode  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TAG_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
VERSION_RE = re.compile(r"^v\d{1,4}$")
MAX_TIMES = 24


class FramesError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def resolve_project(root: Path, project: str) -> Path:
    """项目目录必须是 `<root>/projects/<一级目录>`，否则拒绝。"""
    projects = (root / "projects").resolve()
    cand = Path(project)
    p = (cand if cand.is_absolute() else root / cand).resolve()
    if p.parent != projects or not p.is_dir():
        raise FramesError("PROJECT_OUT_OF_SCOPE", f"项目路径必须是 projects/<项目ID>：{project}")
    return p


def resolve_export(proj: Path, version: str | None) -> tuple[str, Path]:
    """按版本号找成片；未指定时取最新导出。"""
    cfg = {}
    pj = proj / "project.json"
    if pj.is_file():
        cfg = json.loads(pj.read_text(encoding="utf-8"))
    recorded: list[tuple[str, Path]] = []
    for exp in cfg.get("exports") or []:
        rel = str(exp.get("path") or "")
        ver = str(exp.get("version") or "")
        p = proj / rel
        if rel and ver and p.is_file():
            recorded.append((ver.lower(), p))
    on_disk = sorted((proj / "exports").glob("*.mp4"), key=lambda x: x.stat().st_mtime) if (proj / "exports").is_dir() else []

    if version:
        version = version.lower()
        if not VERSION_RE.match(version):
            raise FramesError("INVALID_VERSION", f"版本号格式应为 vNNN：{version}")
        for ver, p in recorded:
            if ver == version:
                return ver, p
        direct = proj / "exports" / f"{version}.mp4"
        if direct.is_file():
            return version, direct
        raise FramesError("EXPORT_NOT_FOUND", f"找不到版本 {version} 的成片")
    if recorded:
        return recorded[-1]
    if on_disk:
        p = on_disk[-1]
        m = re.search(r"(v\d+)", p.stem, re.IGNORECASE)
        return (m.group(1).lower() if m else p.stem), p
    raise FramesError("EXPORT_NOT_FOUND", "项目还没有导出成片")


def parse_times(text: str) -> list[float]:
    vals: list[float] = []
    for part in text.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            v = float(part)
        except ValueError as exc:
            raise FramesError("INVALID_TIMES", f"时间点必须是秒数：{part}") from exc
        if v < 0:
            raise FramesError("INVALID_TIMES", f"时间点不能为负：{part}")
        vals.append(v)
    if not vals:
        raise FramesError("INVALID_TIMES", "至少提供 1 个时间点")
    if len(vals) > MAX_TIMES:
        raise FramesError("INVALID_TIMES", f"一次最多 {MAX_TIMES} 个时间点")
    return vals


def _grab(video: Path, frame: int, fps: float, label: str, width: int, out: Path, tmp: Path) -> None:
    label_file = tmp / f"{out.stem}.txt"
    label_file.write_text(label, encoding="utf-8")
    font = f"fontfile='{LABEL_FONT}':" if LABEL_FONT.exists() else ""
    fs = max(12, round(width / 26))
    bar = round(fs * 1.8)
    vf = (f"scale={width}:-2,drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black@0.7:t=fill,"
          f"drawtext={font}textfile='{label_file}':fontcolor=white:fontsize={fs}:x=8:y=h-{round(fs * 1.4)}")
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", f"{frame / fps:.6f}", "-i", str(video),
                    "-frames:v", "1", "-vf", vf, str(out)], check=True)


def _stack(inputs: list[Path], cols: int, out: Path, gap: int = 6) -> None:
    if len(inputs) == 1:
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(inputs[0]), str(out)], check=True)
        return
    vs = video_stream(probe(inputs[0])) or {}
    tw, th = int(vs.get("width") or 0), int(vs.get("height") or 0)
    layout = "|".join(f"{(i % cols) * (tw + gap)}_{(i // cols) * (th + gap)}" for i in range(len(inputs)))
    args = ["ffmpeg", "-v", "error", "-nostdin", "-y"]
    for p in inputs:
        args += ["-i", str(p)]
    fc = f"{''.join(f'[{i}:v]' for i in range(len(inputs)))}xstack=inputs={len(inputs)}:layout={layout}:fill=0x1a1a1a"
    subprocess.run(args + ["-filter_complex", fc, "-frames:v", "1", str(out)], check=True)


def grab(root: Path, project: str, times: list[float], *, version: str | None = None,
         compare: str | None = None, around: int = 0, tag: str = "adhoc") -> Result:
    res = Result(tool="workbench_frames")
    if not TAG_RE.match(tag):
        raise FramesError("INVALID_TAG", f"tag 只能包含字母、数字、- 和 _：{tag}")
    if around < 0 or around > 60:
        raise FramesError("INVALID_AROUND", "--around 取值 0–60 帧")
    proj = resolve_project(root, project)
    new_ver, new_video = resolve_export(proj, version)
    rows: list[tuple[str, Path]] = []
    if compare:
        old_ver, old_video = resolve_export(proj, compare)
        rows.append((old_ver, old_video))
    rows.append((new_ver, new_video))

    info = probe(new_video)
    vs = video_stream(info) or {}
    fps = fps_of(vs) or 30.0
    total = frame_count(info)
    width = 360 if int(vs.get("height") or 0) > int(vs.get("width") or 0) else 640

    out_dir = proj / "review" / "frames" / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    offsets = [-around, 0, around] if around else [0]
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for t in times:
            center = min(round(t * fps), max(total - 1, 0))
            tiles: list[Path] = []
            for ver, video in rows:
                for off in offsets:
                    f = min(max(center + off, 0), max(total - 1, 0))
                    tile = tmp / f"{ver}_{t:08.3f}_{f}.png"
                    _grab(video, f, fps, f"{ver}  F{f}  {timecode(f, fps)}", width, tile, tmp)
                    tiles.append(tile)
            out = out_dir / f"t{t:08.3f}_{new_ver}{'_vs_' + rows[0][0] if compare else ''}.png"
            _stack(tiles, len(offsets), out)
            res.artifacts.append(out.relative_to(root).as_posix())
    res.metrics.update({"fps": fps, "totalFrames": total, "version": new_ver, "compare": rows[0][0] if compare else None})
    res.add_check(Check("frames", "pass", len(times), f"{len(times)} 个时间点 → {out_dir.relative_to(root).as_posix()}"))
    res.nextAction = "用 Read 逐张看图核查" + ("（上排旧版、下排新版）" if compare else "")
    return res


def grab_cover(root: Path, project: str, version: str, frame: int) -> dict:
    """设为封面（S6-W3b R5）：从指定版本精确抽取第 frame 帧的原尺寸 PNG，写 review/covers/ 与 review/cover.json。

    只接受导出记录里登记过的版本，并记下成片 sha256，交付时据此判断封面是否属于交付的那一版。
    """
    proj = resolve_project(root, project)
    ver = str(version or "").lower()
    if not VERSION_RE.match(ver):
        raise FramesError("INVALID_VERSION", f"版本号格式应为 vNNN：{version}")
    cfg = json.loads((proj / "project.json").read_text(encoding="utf-8")) if (proj / "project.json").is_file() else {}
    exp = next((e for e in reversed(cfg.get("exports") or [])
                if isinstance(e, dict) and str(e.get("version") or "").lower() == ver), None)
    video = (proj / str((exp or {}).get("path") or "")).resolve()
    if exp is None or not video.is_relative_to(proj) or not video.is_file():
        raise FramesError("EXPORT_NOT_FOUND", f"导出记录中找不到版本 {ver} 的成片")
    if exp.get("sha256") and file_sha256(video) != exp["sha256"]:
        raise FramesError("VIDEO_MISMATCH", "成片与导出记录不一致，无法设置封面。")
    total = frame_count(probe(video))
    if isinstance(frame, bool) or not isinstance(frame, int) or not 0 <= frame < max(total, 1):
        raise FramesError("INVALID_FRAME", f"帧号应在 0–{max(total - 1, 0)} 之间：{frame}")
    out_dir = proj / "review" / "covers"
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{ver}-f{frame}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(video), "-vf", f"select=eq(n\\,{frame})",
                    "-fps_mode", "passthrough", "-frames:v", "1", str(out)], check=True)
    if not out.is_file() or out.stat().st_size == 0:
        raise FramesError("COVER_FAILED", f"没有抽到第 {frame} 帧")
    vs = video_stream(probe(out)) or {}
    rec = {
        "version": ver, "frame": frame, "timeSec": round(frame / (fps_of(video_stream(probe(video)) or {}) or 30.0), 3),
        "path": out.relative_to(proj).as_posix(), "videoSha256": exp.get("sha256"),
        "width": vs.get("width"), "height": vs.get("height"),
        "setAt": datetime.now().isoformat(timespec="seconds"),
    }
    cj = proj / "review" / "cover.json"
    try:
        data = json.loads(cj.read_text(encoding="utf-8")) if cj.is_file() else {}
    except json.JSONDecodeError:
        data = {}
    history = [h for h in (data.get("history") or []) if isinstance(h, dict)] + [rec]
    cj.write_text(json.dumps({"current": rec, "history": history[-50:]}, ensure_ascii=False, indent=2) + "\n",
                  encoding="utf-8")
    return rec


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True, help="projects/<项目ID>")
    ap.add_argument("--times", required=True, help="逗号分隔的秒数，如 3.2,5.0")
    ap.add_argument("--version", help="要看的成片版本，缺省为最新导出")
    ap.add_argument("--compare", help="对照的旧版本（上排旧版、下排新版）")
    ap.add_argument("--around", type=int, default=0, help="同时抽取前后 N 帧（0 表示只抽该帧）")
    ap.add_argument("--tag", default="adhoc", help="输出子目录名，如 REV-001")
    a = ap.parse_args(argv)
    try:
        res = grab(ROOT, a.project, parse_times(a.times), version=a.version,
                   compare=a.compare, around=a.around, tag=a.tag)
    except FramesError as exc:
        res = Result(tool="workbench_frames")
        res.add_issue(exc.code, str(exc))
    except subprocess.CalledProcessError as exc:
        res = Result(tool="workbench_frames")
        res.add_issue("FFMPEG_FAILED", f"ffmpeg 抽帧失败：{exc}")
    return res.emit()


if __name__ == "__main__":
    sys.exit(main())
