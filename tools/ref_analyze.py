#!/usr/bin/env python3
"""参考片本地解析（S1 R2）：镜头表、关键帧、事件、转写、声音、过程帧与定点测量。

读取参考内容的 HyperFrames 命令全部经 `_hf.run`（measure/audio/transcribe 在断网沙箱内运行）；
抽帧用 ffmpeg。每个产物 JSON 带 `inputs`（原片 sha256 + 参数），相同输入重跑直接命中缓存。
观察解读与基因归纳不在本工具内：由模型据这些证据撰写 motion.md。

用法：
  ref_analyze.py --ref references/REF-001 [--steps shots,keyframes,palette,events,transcript,audio,table] [--force]
  ref_analyze.py --ref R --process NAME --range a,b [--every-frame]      # 连续过程帧
  ref_analyze.py --ref R --measure NAME -- curve --from 1 --to 2 --roi x,y,w,h   # 定点测量（参数原样交给 measure）
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools import _local_tools as lt  # noqa: E402
from tools import palette as pal  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools.align_audio import parse_hf_transcribe_stdout  # noqa: E402

ALL_STEPS = ("shots", "keyframes", "palette", "events", "transcript", "audio", "table")
SECTION_MAX_SEC = 60.0   # HyperFrames measure probe 建议：长片按 cut 分段、每段 ≤ 60 s
THUMB_W = 270            # 入库研究帧宽度（仅本地学习授权，见 source.json）
OVERVIEW_COLS = 9
TRANSCRIBE_MODEL = "small"


# ---------- 纯函数 ----------

def sections(shots: list[dict], max_sec: float = SECTION_MAX_SEC) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for sh in shots:
        if out and sh["end"] - out[-1][0] <= max_sec:
            out[-1] = (out[-1][0], sh["end"])
        else:
            out.append((sh["start"], sh["end"]))
    return out


def assign_lines(shots: list[dict], lines: list[dict]) -> list[list[str]]:
    """每句归入重叠时长最大的镜头（跨镜句子只出现一次）。"""
    out: list[list[str]] = [[] for _ in shots]
    for ln in lines:
        overlaps = [max(0.0, min(ln["end"], sh["end"]) - max(ln["start"], sh["start"])) for sh in shots]
        if overlaps and max(overlaps) > 0:
            out[overlaps.index(max(overlaps))].append(ln["text"])
    return out


def merge_events(parts: list[dict]) -> dict:
    counts: dict[str, int] = {}
    windows, holds, onsets = [], [], []
    for p in parts:
        for k, v in (p.get("counts") or {}).items():
            counts[k] = counts.get(k, 0) + v
        windows += p.get("windows") or []
        holds += p.get("holds") or []
        onsets += (p.get("sound") or {}).get("strong_onsets") or []
    return {"sections": [[p["start"], p["end"]] for p in parts], "counts": counts,
            "windows": sorted(windows, key=lambda w: w["start"]), "holds": sorted(holds, key=lambda h: h["t"]),
            "strongOnsets": sorted(onsets)}


def clean_transcript(units: list[dict]) -> list[dict]:
    import zhconv  # whisper.cpp 对中文常输出繁体（S0 实测）
    return [{"text": zhconv.convert(u["text"].strip(), "zh-cn"), "start": float(u["start"]), "end": float(u["end"])}
            for u in units if u["text"].strip()]


LINE_GAP_SEC, LINE_MAX_CHARS = 0.35, 30


def group_lines(units: list[dict], gap: float = LINE_GAP_SEC, max_chars: int = LINE_MAX_CHARS) -> list[dict]:
    """逐字/逐词时间码 → 句级：相邻单元停顿 > gap 或累计超过 max_chars 时断句。"""
    lines: list[dict] = []
    for u in units:
        cur = lines[-1] if lines else None
        if cur and u["start"] - cur["end"] <= gap and len(cur["text"]) + len(u["text"]) <= max_chars:
            cur["text"] += u["text"]
            cur["end"] = u["end"]
        else:
            lines.append({"text": u["text"], "start": u["start"], "end": u["end"]})
    return lines


def fresh(path: Path, inputs: dict) -> bool:
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("inputs") == inputs
    except (OSError, json.JSONDecodeError):
        return False


def write_with_inputs(path: Path, data: dict, inputs: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"inputs": inputs, **data}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------- 运行 ----------

def _measure(args: list[str], cwd: Path, timeout: int = 1800) -> dict:
    p = _hf.run(["measure", *args], cwd=cwd, timeout=timeout)
    try:
        data = json.loads(p.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"measure {args[0]} 输出无法解析: {(p.stderr or p.stdout)[-600:]}") from e
    if not data.get("ok", True):
        raise RuntimeError(f"measure {args[0]} 失败: {json.dumps(data, ensure_ascii=False)[:600]}")
    data.pop("_meta", None)
    return data


def _ffmpeg_frame(src: Path, t: float, out: Path, width: int = THUMB_W) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(src), "-frames:v", "1",
                    "-vf", f"scale={width}:-2", "-q:v", "3", str(out)], check=True)


class Analyzer:
    def __init__(self, ref: Path, force: bool = False):
        self.ref = ref
        self.meta = json.loads((ref / "source.json").read_text(encoding="utf-8"))
        self.src = (ref / self.meta["path"]).resolve()
        self.sha = self.meta["sha256"]
        self.force = force
        self.an = ref / "analysis"
        self.work = ref / "analysis" / ".work"   # measure 的 .hyperframes 产物落在这里（不入 git）

    def _skip(self, out: Path, inputs: dict) -> bool:
        return not self.force and fresh(out, inputs)

    def _shots(self) -> list[dict]:
        return json.loads((self.an / "shots.json").read_text(encoding="utf-8"))["shots"]

    def shots(self) -> str:
        out, inputs = self.an / "shots.json", {"ref": self.sha, "step": "shots"}
        if self._skip(out, inputs):
            return "cached"
        self.work.mkdir(parents=True, exist_ok=True)
        d = _measure(["cuts", str(self.src)], self.work)
        fps = d["fps"]
        shots = [{"i": i, "start": s["start"], "end": s["end"], "seconds": s["seconds"],
                  "startFrame": round(s["start"] * fps), "endFrameExclusive": round(s["end"] * fps),
                  **({"continues": s["continues"]} if s.get("continues") is not None else {})}
                 for i, s in enumerate(d["shots"])]
        write_with_inputs(out, {"fps": fps, "duration": d["end"], "shots": shots, "notCuts": d.get("not_cuts", [])},
                          inputs)
        return f"{len(shots)} shots"

    def keyframes(self) -> str:
        shots = self._shots()
        out, inputs = self.ref / "keyframes" / "keyframes.json", {"ref": self.sha, "step": "keyframes", "w": THUMB_W,
                                                                   "n": len(shots)}
        if self._skip(out, inputs):
            return "cached"
        for old_shot in (self.ref / "keyframes").glob("shot-*.jpg"):
            old_shot.unlink(missing_ok=True)
        files = []
        for sh in shots:
            f = self.ref / "keyframes" / f"shot-{sh['i']:02d}.jpg"
            _ffmpeg_frame(self.src, (sh["start"] + sh["end"]) / 2, f)
            files.append({"i": sh["i"], "t": round((sh["start"] + sh["end"]) / 2, 3), "file": f.name})
        rows = -(-len(files) // OVERVIEW_COLS)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-pattern_type", "glob", "-i",
                        str(self.ref / "keyframes" / "shot-*.jpg"), "-filter_complex",
                        f"tile={OVERVIEW_COLS}x{rows}:padding=4", "-frames:v", "1", "-q:v", "3",
                        str(self.ref / "keyframes" / "overview.jpg")], check=True)
        write_with_inputs(out, {"frames": files, "overview": "overview.jpg"}, inputs)
        return f"{len(files)} keyframes"

    def palette(self) -> str:
        """关键帧全片主色候选（colorthief + culori，断网沙箱）。仅为证据，须人工剔除照片/肤色等非风格色。"""
        frames = json.loads((self.ref / "keyframes" / "keyframes.json").read_text(encoding="utf-8"))["frames"]
        out = self.an / "palette.json"
        inputs = {"ref": self.sha, "step": "palette", "n": len(frames), "params": pal.DEFAULTS, "versions": pal.versions()}
        if self._skip(out, inputs):
            return "cached"
        try:
            data = pal.extract([self.ref / "keyframes" / f["file"] for f in frames])
        except lt.ToolError as e:
            raise RuntimeError(str(e)) from e
        data.pop("params", None)
        data.pop("versions", None)
        write_with_inputs(out, {"source": "keyframes/shot-*.jpg", "note": "候选证据，非已批准色板", **data}, inputs)
        return f"{len(data['colors'])} colors / {data['frames']} frames"

    def events(self) -> str:
        secs = sections(self._shots())
        out, inputs = self.an / "events.json", {"ref": self.sha, "step": "events", "sections": secs}
        if self._skip(out, inputs):
            return "cached"
        self.work.mkdir(parents=True, exist_ok=True)
        parts = [_measure(["events", str(self.src), "--map", "--from", f"{a:g}", "--to", f"{b:g}"], self.work)
                 for a, b in secs]
        write_with_inputs(out, merge_events(parts), inputs)
        return f"{len(secs)} sections"

    def transcript(self) -> str:
        out = self.an / "transcript.json"
        inputs = {"ref": self.sha, "step": "transcript", "model": TRANSCRIBE_MODEL, "gap": LINE_GAP_SEC,
                  "maxChars": LINE_MAX_CHARS}
        if self._skip(out, inputs):
            return "cached"
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "ref.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(self.src), "-vn", "-ac", "1", "-ar", "16000",
                            str(wav)], check=True)
            p = _hf.run(["transcribe", str(wav), "--model", TRANSCRIBE_MODEL, "--language", "zh", "--json"],
                        cwd=tmp, timeout=3600)
            path = parse_hf_transcribe_stdout(p.stdout)
            if p.returncode != 0 or not path or not Path(path).exists():
                raise RuntimeError(f"transcribe 失败: {(p.stderr or p.stdout)[-600:]}")
            data = json.loads(Path(path).read_text(encoding="utf-8"))
        units = data if isinstance(data, list) else data.get("words", [])
        chars = clean_transcript(units)
        lines = group_lines(chars)
        write_with_inputs(out, {"engine": f"whisper-cpp/{TRANSCRIBE_MODEL}", "granularity": "逐字（chars）+ 按停顿聚合的句（lines）",
                                "lineRule": {"gapSec": LINE_GAP_SEC, "maxChars": LINE_MAX_CHARS},
                                "note": "转写仅供研究，可能有误；不作事实陈述", "chars": chars, "lines": lines}, inputs)
        return f"{len(chars)} chars / {len(lines)} lines"

    def audio(self) -> str:
        out, inputs = self.an / "audio.json", {"ref": self.sha, "step": "audio"}
        if self._skip(out, inputs):
            return "cached"
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "ref.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(self.src), "-vn", str(wav)], check=True)
            p = _hf.run(["audio", str(wav), "--only", "kind,onsets,loudness,silence,sections,bpm",
                         "--quality", "local", "--json"], cwd=tmp, timeout=1800)
        try:
            item = json.loads(p.stdout)["items"][0]
        except (json.JSONDecodeError, KeyError, IndexError) as e:
            raise RuntimeError(f"audio 输出无法解析: {(p.stderr or p.stdout)[-600:]}") from e
        for k in ("file", "ref", "element", "placement"):
            item.pop(k, None)
        write_with_inputs(out, {"quality": "local（未分轨：分轨需上传 HeyGen，按授权禁止）", **item}, inputs)
        return f"kind={item.get('kind', {}).get('value')}"

    def table(self) -> str:
        shots = self._shots()
        lines = json.loads((self.an / "transcript.json").read_text(encoding="utf-8"))["lines"]
        per = assign_lines(shots, lines)
        rows = [{**sh, "keyframe": f"keyframes/shot-{sh['i']:02d}.jpg", "lines": per[k]} for k, sh in enumerate(shots)]
        (self.an / "shot-table.json").write_text(json.dumps({"shots": rows}, ensure_ascii=False, indent=2) + "\n",
                                                 encoding="utf-8")
        return f"{len(rows)} rows"

    def process(self, name: str, rng: tuple[float, float], every_frame: bool) -> str:
        dest = self.ref / "process" / name
        if dest.exists() and not self.force:
            return "cached"
        shutil.rmtree(dest, ignore_errors=True)
        dest.mkdir(parents=True)
        a, b = rng
        if every_frame:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-i", str(self.src),
                            "-vf", f"scale={THUMB_W}:-2", "-q:v", "3", "-start_number", "0",
                            str(dest / "f%04d.jpg")], check=True)
        self.work.mkdir(parents=True, exist_ok=True)
        d = _measure(["frames", str(self.src), "--range", f"{a:g},{b:g}", "--max", "12", "--width", str(THUMB_W)],
                     self.work)
        shutil.copy2(d["strip"], dest / "strip.jpg")
        (dest / "range.json").write_text(json.dumps({"range": [a, b], "everyFrame": every_frame,
                                                     "fps": d.get("fps"), "everyNth": d.get("every_nth_frame")},
                                                    ensure_ascii=False) + "\n", encoding="utf-8")
        return f"{len(list(dest.glob('f*.jpg')))} frames + strip"

    def measure(self, name: str, args: list[str]) -> str:
        if not args:
            raise ValueError("--measure 需要在 -- 之后给出 measure 子命令与参数")
        self.work.mkdir(parents=True, exist_ok=True)
        d = _measure([args[0], str(self.src), *args[1:]], self.work)
        write_with_inputs(self.an / "measures" / f"{name}.json", d, {"ref": self.sha, "args": args})
        return args[0]


def analyze(ref: str | Path, steps: list[str] | None = None, force: bool = False) -> Result:
    ref = Path(ref)
    res = Result(tool="ref_analyze")
    az = Analyzer(ref, force)
    for step in steps or list(ALL_STEPS):
        if step not in ALL_STEPS:
            raise ValueError(f"未知步骤: {step}")
        try:
            res.add_check(Check(step, "pass", getattr(az, step)()))
        except (RuntimeError, subprocess.CalledProcessError, FileNotFoundError, KeyError) as e:
            res.add_check(Check(step, "fail", None, str(e)[-500:]))
            res.add_issue("STEP_FAILED", str(e)[-500:], location=step)
    res.artifacts.append(str(ref / "analysis"))
    res.nextAction = "据 analysis/ 与 keyframes/ 撰写 motion.md" if res.final_status() != "fail" else "修复失败步骤后重跑"
    return res


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    extra: list[str] = []
    if "--" in argv:
        i = argv.index("--")
        argv, extra = argv[:i], argv[i + 1:]
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ref", required=True)
    ap.add_argument("--steps")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--process")
    ap.add_argument("--range")
    ap.add_argument("--every-frame", action="store_true")
    ap.add_argument("--measure")
    a = ap.parse_args(argv)
    ref = Path(a.ref)
    if a.process or a.measure:
        res = Result(tool="ref_analyze")
        az = Analyzer(ref, a.force)
        try:
            if a.process:
                lo, hi = (float(x) for x in a.range.split(","))
                res.add_check(Check(f"process:{a.process}", "pass", az.process(a.process, (lo, hi), a.every_frame)))
            else:
                res.add_check(Check(f"measure:{a.measure}", "pass", az.measure(a.measure, extra)))
        except (RuntimeError, subprocess.CalledProcessError, ValueError, AttributeError) as e:
            res.add_issue("STEP_FAILED", str(e)[-500:])
        return res.emit()
    return analyze(ref, a.steps.split(",") if a.steps else None, a.force).emit()


if __name__ == "__main__":
    sys.exit(main())
