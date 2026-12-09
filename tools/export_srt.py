#!/usr/bin/env python3
"""SRT 字幕导出（S6-W3b R4）：从渲染所用的 timing 文件取字幕，与成片中烧录的字幕逐条一致。

- 字幕来源：引擎 timing 文件（HyperFrames 为 composition/timing.js，Remotion 为 remotion/src/generated/timing.ts）
  中的 captions，即 emit_timing.build_timing 的分组结果；
- **只在一致时生成**：要导出的那一版的 compositionFingerprint 必须等于当前工程指纹。
  不一致说明渲染后工程又改过，timing 可能已变，凭它出字幕会错位，所以跳过并说明原因；
- 非口播项目、没有 timing 文件或没有字幕时记为「不适用」。

用法：export_srt.py --project projects/<PID> [--version v003] [--out 路径.srt]
（默认写到 exports/<版本>.srt）
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools.emit_timing import read_timing  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

SRT_NOTE = "成片已烧录字幕，SRT 供平台字幕轨或检索用，上传时避免与平台自动字幕重复显示"
SRT_NOTE_UNVERIFIED = ("SRT 与渲染所用 timing 中的字幕逐条一致；工具无法确认成片画面里是否烧录了字幕，请看片确认，"
                       "若已烧录，上传时避免与平台自动字幕重复显示")


def burned_captions(proj_dir: Path, engine_id: str) -> bool | None:
    """成片是否烧录字幕：能确认时返回 True，确认不了返回 None（不做「未烧录」的断言）。

    调用前须已核对导出指纹等于当前工程指纹，此时当前工程就是渲染时的工程。
    目前只有 HyperFrames 配方装配的字幕层（composition/index.html 中 id="captions"）可确认。
    """
    if engine_id == "hyperframes":
        idx = proj_dir / "composition" / "index.html"
        if idx.is_file() and 'id="captions"' in idx.read_text(encoding="utf-8", errors="ignore"):
            return True
    return None


def srt_time(frame: int, fps: float) -> str:
    ms = round(frame / fps * 1000)
    h, rest = divmod(ms, 3_600_000)
    m, rest = divmod(rest, 60_000)
    s, ms = divmod(rest, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def render_srt(captions: list[dict], fps: float) -> str:
    blocks = []
    for i, c in enumerate(captions, 1):
        blocks.append(f"{i}\n{srt_time(int(c['startFrame']), fps)} --> {srt_time(int(c['endFrameExclusive']), fps)}\n"
                      f"{str(c['text']).strip()}\n")
    return "\n".join(blocks)


def _na(res: Result, why: str) -> Result:
    res.add_check(Check("srt", "not-applicable", None, why))
    res.metrics["state"] = "not-applicable"
    res.metrics["reason"] = why
    return res


def build_srt(proj_dir: str | Path, export: dict[str, Any] | None = None, out: str | Path | None = None) -> Result:
    """export 为 project.json 中的导出记录（缺省取最新）；成功时写 SRT 并在 artifacts 给出路径。"""
    p = Path(proj_dir)
    res = Result(tool="export_srt")
    try:
        proj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        res.add_issue("PROJECT_INVALID", "project.json 不存在或无法解析", location=str(p))
        return res
    exports = [e for e in proj.get("exports") or [] if isinstance(e, dict)]
    exp = export or (exports[-1] if exports else None)
    if (proj.get("timingDriver") or "speech") != "speech":
        return _na(res, f"非口播项目（timingDriver={proj.get('timingDriver')}），没有口播字幕")
    try:
        spec = engine_registry.for_project(proj)
    except ValueError as exc:
        return _na(res, str(exc))
    tf = p / spec.timing_file
    timing = read_timing(tf) if tf.is_file() else None
    if not timing or not timing.get("captions"):
        return _na(res, f"没有带字幕的 timing 文件（{spec.timing_file}）")
    if exp is None:
        res.add_issue("NO_EXPORT", "项目还没有登记导出成片", location=str(p / "project.json"))
        return res

    ver = exp.get("version") or "v?"
    want, cur = exp.get("compositionFingerprint"), spec.fingerprint(p)
    if not spec.matches_fingerprint(p, want):
        why = (f"{ver} 渲染后工程又改动过（指纹 {str(want)[:19]}… ≠ 当前 {cur[:19]}…），"
               "凭当前 timing 生成的字幕可能与成片错位，未生成 SRT") if want else f"{ver} 的导出记录没有工程指纹，无法确认字幕与成片一致，未生成 SRT"
        res.add_check(Check("srt", "not-tested", None, why))
        res.metrics.update({"state": "skipped", "reason": why, "version": ver})
        return res

    fps = float(timing.get("fps") or (proj.get("delivery") or {}).get("fps") or 30)
    text = render_srt(timing["captions"], fps)
    dst = Path(out) if out else p / "exports" / f"{ver}.srt"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text, encoding="utf-8")
    res.artifacts.append(str(dst))
    res.add_check(Check("srt", "pass", len(timing["captions"]), f"{len(timing['captions'])} 条字幕，来自 {spec.timing_file}"))
    burned = burned_captions(p, spec.id)
    note = SRT_NOTE if burned else SRT_NOTE_UNVERIFIED
    res.metrics.update({"state": "written", "version": ver, "count": len(timing["captions"]), "path": str(dst),
                        "burned": burned, "note": note})
    res.nextAction = note
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True, help="projects/<项目ID>")
    ap.add_argument("--version", help="导出版本，缺省为最新")
    ap.add_argument("--out", help="输出路径，缺省为 exports/<版本>.srt")
    a = ap.parse_args(argv)
    p = Path(a.project)
    exp = None
    if a.version:
        try:
            exps = json.loads((p / "project.json").read_text(encoding="utf-8")).get("exports") or []
        except (OSError, json.JSONDecodeError):
            exps = []
        exp = next((e for e in reversed(exps) if isinstance(e, dict) and e.get("version") == a.version), None)
        if exp is None:
            res = Result(tool="export_srt")
            res.add_issue("EXPORT_NOT_FOUND", f"找不到导出版本 {a.version}")
            return res.emit(p if p.is_dir() else None)
    return build_srt(p, exp, a.out).emit(p if p.is_dir() else None)


if __name__ == "__main__":
    sys.exit(main())
