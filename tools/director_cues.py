#!/usr/bin/env python3
"""导演直写工程的可调块（S14-T2.1）：`AVS:CUES`（时间点）与 `AVS:TEXT`（文字）。

导演在 output_video.html 里把「以后可能要微调」的时间点和文字集中声明成两个 JSON 块，
时间轴代码引用它们（`CUES.daysR_in.t`、`TEXT.noteR.v`）：

    /* AVS:CUES */
    const CUES = {
      "daysR_in": {"t": 20.15, "label": "右侧数字出现", "scene": "SC05"}
    };
    /* /AVS:CUES */
    /* AVS:TEXT */
    const TEXT = {
      "noteR": {"v": "≈ 一个月 · 卡住", "label": "右侧注释", "maxLen": 16}
    };
    /* /AVS:TEXT */

工作台只改这两块里的 `t` 和 `v`，块外字节保持不变（写回后逐字节自检）。
时间点必须落在所属镜头（scene）范围内，或条目自带的 min/max 内；文字不能超过 maxLen（默认 40）。

用法：
  .venv/bin/python tools/director_cues.py --project P-TASK-20261208-01            # 列出
  .venv/bin/python tools/director_cues.py --project P --set daysR_in=20.45 --text noteR="一个月"
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any

_REPO = Path(__file__).resolve().parents[1]
if str(_REPO) not in sys.path:
    sys.path.insert(0, str(_REPO))

HTML_NAME = "output_video.html"
EDITS_LOG = "review/local-edits.json"
TEXT_MAX_DEFAULT = 40
_BLOCK_RE = re.compile(
    r"/\* AVS:(?P<kind>CUES|TEXT) \*/(?P<pre>\s*const (?P=kind) = )(?P<body>\{.*?\})(?P<post>;\s*)/\* /AVS:(?P=kind) \*/",
    re.S,
)
_KEY_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]{0,63}$")


class CueError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code, self.message, self.status, self.details = code, message, status, details


def _blocks(html: str) -> dict[str, re.Match]:
    found: dict[str, re.Match] = {}
    for m in _BLOCK_RE.finditer(html):
        kind = m.group("kind")
        if kind in found:
            raise CueError("CUE_BLOCK_DUPLICATE", f"AVS:{kind} 块出现了不止一次")
        found[kind] = m
    return found


def parse(html: str) -> dict[str, Any]:
    """返回 {"cues": {...}, "text": {...}, "declared": bool}；块内 JSON 坏了报 CUE_BLOCK_INVALID。"""
    out: dict[str, Any] = {"cues": {}, "text": {}, "declared": False}
    for kind, m in _blocks(html).items():
        try:
            data = json.loads(m.group("body"))
        except json.JSONDecodeError as exc:
            raise CueError("CUE_BLOCK_INVALID", f"AVS:{kind} 块不是合法 JSON：{exc}") from exc
        if not isinstance(data, dict):
            raise CueError("CUE_BLOCK_INVALID", f"AVS:{kind} 块必须是对象")
        out["cues" if kind == "CUES" else "text"] = data
        out["declared"] = True
    return out


def _serialize(kind: str, data: dict[str, Any]) -> str:
    lines = []
    for k, v in data.items():
        js = json.dumps(v, ensure_ascii=False).replace("<", "\\u003c")  # 防止文字里出现 </script>
        lines.append(f"  {json.dumps(k)}: {js}")
    return "{\n" + ",\n".join(lines) + "\n}" if lines else "{}"


def _patch_body(body: str, kind: str, data: dict[str, Any], diff: list[dict[str, Any]]) -> str:
    """只替换改动的那几个值，保留作者原来的排版（diff 只有一行）；对不上时退回整块重排。"""
    field = "t" if kind == "CUES" else "v"
    value_re = r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?" if kind == "CUES" else r'"(?:[^"\\]|\\.)*"'
    out = body
    for d in diff:
        if d["kind"] != ("cue" if kind == "CUES" else "text"):
            continue
        k = d["key"]
        pat = re.compile(r'("' + re.escape(k) + r'"\s*:\s*\{[^{}]*?"' + field + r'"\s*:\s*)(' + value_re + r")")
        hits = pat.findall(out)
        if len(hits) != 1:
            return _serialize(kind, data)
        js = json.dumps(data[k][field], ensure_ascii=False).replace("<", "\\u003c")
        out = pat.sub(lambda m: m.group(1) + js, out, count=1)
    try:
        if json.loads(out) != data:
            return _serialize(kind, data)
    except json.JSONDecodeError:
        return _serialize(kind, data)
    return out


def _scene_ranges(proj_dir: Path) -> tuple[dict[str, tuple[float, float]], float | None]:
    sb_p = proj_dir / "plan" / "storyboard.json"
    pj_p = proj_dir / "project.json"
    ranges: dict[str, tuple[float, float]] = {}
    duration = None
    try:
        sb = json.loads(sb_p.read_text(encoding="utf-8")) if sb_p.is_file() else {}
    except (OSError, json.JSONDecodeError):
        sb = {}
    fps = int(sb.get("fps") or 30)
    for sc in sb.get("scenes") or []:
        shots = [s for s in sc.get("shots") or [] if isinstance(s, dict)]
        if shots and sc.get("sceneId"):
            ranges[str(sc["sceneId"])] = (shots[0]["startFrame"] / fps, shots[-1]["endFrameExclusive"] / fps)
    if ranges:
        duration = max(b for _, b in ranges.values())
    end_hold = (sb.get("endHold") or {}).get("frames") if isinstance(sb.get("endHold"), dict) else None
    if duration is not None and end_hold:
        duration += int(end_hold) / fps
    try:
        pj = json.loads(pj_p.read_text(encoding="utf-8")) if pj_p.is_file() else {}
        frames = (pj.get("delivery") or {}).get("frames")
        if frames:
            duration = max(duration or 0, int(frames) / int((pj.get("delivery") or {}).get("fps") or fps))
    except (OSError, json.JSONDecodeError):
        pass
    return ranges, duration


def _bounds(entry: dict[str, Any], ranges: dict[str, tuple[float, float]], duration: float | None) -> tuple[float, float]:
    lo, hi = 0.0, float(duration) if duration else float("inf")
    sc = entry.get("scene")
    if isinstance(sc, str) and sc in ranges:
        lo, hi = ranges[sc]
    if isinstance(entry.get("min"), (int, float)):
        lo = float(entry["min"])
    if isinstance(entry.get("max"), (int, float)):
        hi = float(entry["max"])
    return lo, hi


def describe(proj_dir: Path) -> dict[str, Any]:
    """供工作台与 Agent 读：每个 cue 带当前值与允许范围。"""
    html_p = proj_dir / HTML_NAME
    if not html_p.is_file():
        return {"declared": False, "cues": [], "text": [], "reason": "不是导演直写工程（没有 output_video.html）"}
    data = parse(html_p.read_text(encoding="utf-8"))
    ranges, duration = _scene_ranges(proj_dir)
    cues = []
    for k, e in data["cues"].items():
        if not isinstance(e, dict):
            continue
        lo, hi = _bounds(e, ranges, duration)
        cues.append({"key": k, "t": e.get("t"), "label": e.get("label") or k, "scene": e.get("scene"),
                     "min": round(lo, 3), "max": (round(hi, 3) if hi != float("inf") else None)})
    text = [{"key": k, "v": e.get("v"), "label": e.get("label") or k, "scene": e.get("scene"),
             "maxLen": int(e.get("maxLen") or TEXT_MAX_DEFAULT)}
            for k, e in data["text"].items() if isinstance(e, dict)]
    out: dict[str, Any] = {"declared": data["declared"], "cues": cues, "text": text}
    if not data["declared"]:
        out["reason"] = "这部片还没有声明可调块（AVS:CUES / AVS:TEXT），时间点写死在代码里；请让 Agent 按 director-craft.md 补上"
    return out


def apply(html: str, cue_changes: dict[str, Any] | None, text_changes: dict[str, Any] | None,
          ranges: dict[str, tuple[float, float]] | None = None, duration: float | None = None
          ) -> tuple[str, list[dict[str, Any]]]:
    """在内存里改两块，返回 (新文本, 改动列表)。不合法的改动整体拒绝（CUE_INVALID，details 列出每一条）。"""
    cue_changes, text_changes = cue_changes or {}, text_changes or {}
    ranges = ranges or {}
    blocks = _blocks(html)
    data = parse(html)
    errors: list[str] = []
    diff: list[dict[str, Any]] = []
    if (cue_changes and "CUES" not in blocks) or (text_changes and "TEXT" not in blocks):
        raise CueError("CUE_NOT_DECLARED", "这部片没有对应的可调块（AVS:CUES / AVS:TEXT）", 409)

    cues = data["cues"]
    for k, raw in cue_changes.items():
        e = cues.get(k)
        if not isinstance(e, dict):
            errors.append(f"{k}：没有这个时间点")
            continue
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            errors.append(f"{k}：时间必须是数字（秒）")
            continue
        t = round(float(raw), 3)
        lo, hi = _bounds(e, ranges, duration)
        if not (lo <= t <= hi):
            errors.append(f"{k}（{e.get('label') or k}）：{t}s 超出允许范围 {lo:.2f}–{hi:.2f}s")
            continue
        if e.get("t") != t:
            diff.append({"kind": "cue", "key": k, "label": e.get("label") or k, "from": e.get("t"), "to": t})
            e["t"] = t

    texts = data["text"]
    for k, raw in text_changes.items():
        e = texts.get(k)
        if not isinstance(e, dict):
            errors.append(f"{k}：没有这条文字")
            continue
        if not isinstance(raw, str) or not raw.strip():
            errors.append(f"{k}：文字不能为空")
            continue
        v = raw.strip()
        mx = int(e.get("maxLen") or TEXT_MAX_DEFAULT)
        if len(v) > mx:
            errors.append(f"{k}（{e.get('label') or k}）：{len(v)} 字超过上限 {mx}")
            continue
        if any(ord(ch) < 32 for ch in v):
            errors.append(f"{k}：文字里不能有换行或控制字符")
            continue
        if e.get("v") != v:
            diff.append({"kind": "text", "key": k, "label": e.get("label") or k, "from": e.get("v"), "to": v})
            e["v"] = v

    if errors:
        raise CueError("CUE_INVALID", f"可调块改动未通过（{len(errors)} 项）", 400, errors)

    # 从后往前替换，保证前面的偏移量不变
    new = html
    for kind in sorted(blocks, key=lambda k: blocks[k].start("body"), reverse=True):
        m = blocks[kind]
        body = _patch_body(m.group("body"), kind, cues if kind == "CUES" else texts, diff)
        new = new[:m.start("body")] + body + new[m.end("body"):]
    _assert_outside_unchanged(html, new)
    return new, diff


def _assert_outside_unchanged(old: str, new: str) -> None:
    """块外字节必须一模一样：把两边的块体都抹成占位后比较。"""
    def strip(s: str) -> str:
        return _BLOCK_RE.sub(lambda m: f"/* AVS:{m.group('kind')} */{m.group('pre')}#{m.group('post')}/* /AVS:{m.group('kind')} */", s)
    if strip(old) != strip(new):
        raise CueError("CUE_WRITE_UNSAFE", "写回会改动可调块以外的内容，已中止", 500)


def write(proj_dir: Path, cue_changes: dict[str, Any] | None, text_changes: dict[str, Any] | None,
          *, note: str = "", base_version: str | None = None, author: str = "workbench") -> dict[str, Any]:
    """原子写回 output_video.html，并把改动追加到 review/local-edits.json。没有实际变化时不写文件。"""
    html_p = proj_dir / HTML_NAME
    if not html_p.is_file():
        raise CueError("NOT_DIRECTOR_PROJECT", "不是导演直写工程（没有 output_video.html）", 409)
    old = html_p.read_text(encoding="utf-8")
    ranges, duration = _scene_ranges(proj_dir)
    new, diff = apply(old, cue_changes, text_changes, ranges, duration)
    if not diff:
        return {"changed": False, "diff": []}
    fd, tmp = tempfile.mkstemp(prefix=".cues-", suffix=".html", dir=str(proj_dir))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(new)
        os.replace(tmp, html_p)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    entry = {"at": datetime.now().isoformat(timespec="seconds"), "author": author,
             "baseVersion": base_version, "note": note, "changes": diff}
    log_p = proj_dir / EDITS_LOG
    log_p.parent.mkdir(parents=True, exist_ok=True)
    try:
        log = json.loads(log_p.read_text(encoding="utf-8")) if log_p.is_file() else {"items": []}
    except (OSError, json.JSONDecodeError):
        log = {"items": []}
    log.setdefault("items", []).append(entry)
    log_p.write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"changed": True, "diff": diff, "entry": entry}


def preview_html(proj_dir: Path, cue_changes: dict[str, Any] | None, text_changes: dict[str, Any] | None) -> str:
    """实时舞台用：在内存里套用改动（不写盘）；改动不合法时抛 CueError。"""
    html = (proj_dir / HTML_NAME).read_text(encoding="utf-8")
    if not cue_changes and not text_changes:
        return html
    ranges, duration = _scene_ranges(proj_dir)
    new, _ = apply(html, cue_changes, text_changes, ranges, duration)
    return new


def _kv(items: list[str], numeric: bool) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for it in items:
        if "=" not in it:
            raise SystemExit(f"参数格式应为 key=value：{it}")
        k, v = it.split("=", 1)
        out[k.strip()] = float(v) if numeric else v
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--root", default=str(_REPO))
    ap.add_argument("--set", action="append", default=[], help="时间点 key=秒")
    ap.add_argument("--text", action="append", default=[], help="文字 key=内容")
    ap.add_argument("--note", default="")
    a = ap.parse_args(argv)
    proj_dir = Path(a.root) / "projects" / a.project
    try:
        if a.set or a.text:
            res = write(proj_dir, _kv(a.set, True), _kv(a.text, False), note=a.note, author="cli")
        else:
            res = describe(proj_dir)
    except CueError as exc:
        print(json.dumps({"error": exc.code, "message": exc.message, "details": exc.details}, ensure_ascii=False), file=sys.stderr)
        return 1
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
