#!/usr/bin/env python3
"""Sound-First 对齐：把 ASR 引擎的时间投射到**原脚本**字符序列，输出整数帧时间戳。

原则（PRD §9.4 / editing-grammar §1）：
- 只借用时间，不用转写改写脚本；差异写入 diffs。
- 中文按字、拉丁/数字按词为单位；标点挂在前一个单位的 punct 上。
- 帧换算：startFrame = floor(start*fps)；endFrameExclusive = max(ceil(end*fps), startFrame+1)。

用法：
  align_audio.py --audio A.wav --script S.txt --fps 30 --engine funasr|whisperx|hf-transcribe \
                 --out plan/audio-timestamps.json [--project P]
"""
from __future__ import annotations

import argparse
import difflib
import json
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from zhconv import convert

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools._contract import Check, Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ROUNDING = "startFrame=floor(start*fps); endFrameExclusive=max(ceil(end*fps), startFrame+1)"
SENTENCE_END = set("。！？；!?;")
_UNIT = re.compile(r"[A-Za-z0-9]+(?:[.'’][A-Za-z0-9]+)*|[㐀-鿿豈-﫿]|\S")
_WORDLIKE = re.compile(r"[A-Za-z0-9㐀-鿿豈-﫿]")
EPS = 1e-6


# ---------- 纯函数 ----------
def _is_word(s: str) -> bool:
    return bool(_WORDLIKE.match(s))


def tokenize_script(script: str) -> list[dict]:
    tokens: list[dict] = []
    lead = ""
    for m in _UNIT.finditer(script):
        u = m.group(0)
        if _is_word(u):
            tokens.append({"text": u, "punct": "", "lead": lead})
            lead = ""
        elif tokens:
            tokens[-1]["punct"] += u
        else:
            lead += u
    return tokens


def to_frames(start: float, end: float, fps: float) -> tuple[int, int]:
    s = math.floor(start * fps + EPS)
    e = max(math.ceil(end * fps - EPS), s + 1)
    return s, e


def _norm(s: str) -> str:
    return convert(s, "zh-cn").lower()


def expand_units(units: list[dict]) -> list[dict]:
    """把引擎单元（字/词/整句）展开为与脚本同粒度的单元，按单元数均分时间。"""
    out: list[dict] = []
    for u in units:
        parts = [p for p in _UNIT.findall(u["text"]) if _is_word(p)]
        if not parts:
            continue
        step = (u["end"] - u["start"]) / len(parts)
        for i, p in enumerate(parts):
            out.append({"text": p, "start": u["start"] + i * step, "end": u["start"] + (i + 1) * step})
    return out


def _spread(tokens: list[dict], idxs: range, start: float, end: float, source: str) -> None:
    n = len(idxs)
    step = max(end - start, 0.0) / n if n else 0.0
    for k, i in enumerate(idxs):
        tokens[i].update(start=start + k * step, end=start + (k + 1) * step, source=source)


def coverage_state(cov: float) -> str:
    if cov >= 0.9:
        return "pass"
    if cov >= 0.6:
        return "needs-review"
    return "fail"


def project(script: str, units: list[dict], fps: float, audio_duration: float | None = None) -> dict:
    tokens = tokenize_script(script)
    chars = expand_units(units)
    a = [_norm(t["text"]) for t in tokens]
    b = [_norm(c["text"]) for c in chars]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    diffs: list[dict] = []
    matched = 0
    pending: list[tuple[int, int, int]] = []  # delete 段：(i1, i2, j1) 待相邻时间确定后补
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                c = chars[j1 + k]
                tokens[i1 + k].update(start=c["start"], end=c["end"], source="aligned")
            matched += i2 - i1
        elif op == "replace":
            _spread(tokens, range(i1, i2), chars[j1]["start"], chars[j2 - 1]["end"], "interpolated")
            diffs.append({"op": op, "script": "".join(t["text"] for t in tokens[i1:i2]),
                          "transcript": "".join(c["text"] for c in chars[j1:j2])})
        elif op == "delete":
            pending.append((i1, i2, j1))
            diffs.append({"op": op, "script": "".join(t["text"] for t in tokens[i1:i2]), "transcript": ""})
        else:  # insert：转写多出的内容，仅记录
            diffs.append({"op": op, "script": "", "transcript": "".join(c["text"] for c in chars[j1:j2])})
    for i1, i2, j1 in pending:
        prev_end = tokens[i1 - 1]["end"] if i1 > 0 and "end" in tokens[i1 - 1] else 0.0
        if j1 < len(chars):
            nxt = chars[j1]["start"]
        elif audio_duration is not None:
            nxt = audio_duration
        else:
            nxt = prev_end + 0.15 * (i2 - i1)
        _spread(tokens, range(i1, i2), prev_end, max(nxt, prev_end), "interpolated")
    for t in tokens:
        t["startFrame"], t["endFrameExclusive"] = to_frames(t["start"], t["end"], fps)
    cov = matched / len(tokens) if tokens else 0.0
    return {"fps": fps, "rounding": ROUNDING, "tokens": tokens, "sentences": _sentences(tokens),
            "diffs": diffs, "coverage": round(cov, 4)}


def _sentences(tokens: list[dict]) -> list[dict]:
    out: list[dict] = []
    cur: list[int] = []
    for i, t in enumerate(tokens):
        cur.append(i)
        if any(ch in SENTENCE_END for ch in t["punct"]) or i == len(tokens) - 1:
            text = tokens[cur[0]]["lead"] + "".join(tokens[k]["text"] + tokens[k]["punct"] for k in cur)
            text = re.sub(r"(?<=[A-Za-z0-9])(?=[A-Za-z0-9])", "", text)
            out.append({"text": text.strip(), "tokenRange": [cur[0], cur[-1] + 1],
                        "start": tokens[cur[0]]["start"], "end": tokens[cur[-1]]["end"],
                        "startFrame": tokens[cur[0]]["startFrame"],
                        "endFrameExclusive": tokens[cur[-1]]["endFrameExclusive"]})
            cur = []
    return out


# ---------- 引擎 ----------
class EngineUnavailable(RuntimeError):
    pass


def engine_funasr(audio: Path) -> tuple[list[dict], str]:
    try:
        from funasr import AutoModel
    except ImportError as e:  # pragma: no cover - 依赖环境
        raise EngineUnavailable(f"funasr 未安装: {e}") from e
    # 走 HuggingFace 源（S0 实测 ModelScope 下载在本机网络下长期停滞）
    model_name = "funasr/paraformer-zh"
    model = AutoModel(model=model_name, vad_model="funasr/fsmn-vad", hub="hf",
                      disable_update=True, disable_pbar=True)
    res = model.generate(input=str(audio))
    units: list[dict] = []
    for seg in res:
        parts = seg["text"].split()
        stamps = seg.get("timestamp") or []
        if len(parts) != len(stamps):  # 文本未按空格分词时退化为逐字
            parts = [p for p in _UNIT.findall(seg["text"]) if _is_word(p)]
        if len(parts) != len(stamps):
            raise EngineUnavailable(f"funasr 时间戳数量({len(stamps)})与文本单元({len(parts)})不一致")
        units += [{"text": p, "start": s / 1000, "end": e / 1000} for p, (s, e) in zip(parts, stamps)]
    return units, model_name


def engine_whisperx(audio: Path) -> tuple[list[dict], str]:
    py = ROOT / ".venv-whisperx" / "bin" / "python"
    if not py.exists():
        raise EngineUnavailable("未找到 .venv-whisperx 环境")
    runner = ROOT / "tools" / "engines" / "whisperx_runner.py"
    p = subprocess.run([str(py), "-I", str(runner), str(audio)], capture_output=True, text=True, timeout=1800)
    if p.returncode != 0:
        raise EngineUnavailable(f"whisperx 运行失败: {p.stderr[-800:]}")
    data = json.loads(p.stdout)
    return data["units"], data["model"]


def parse_hf_transcribe_stdout(stdout: str) -> str | None:
    """hyperframes transcribe --json 逐行输出 JSON；最后的结果行含 transcriptPath。"""
    for line in reversed(stdout.strip().splitlines()):
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(d, dict) and d.get("transcriptPath"):
            return d["transcriptPath"]
    return None


def engine_hf_transcribe(audio: Path) -> tuple[list[dict], str]:
    """S0 实测：transcript.json 写在音频同目录，故复制到临时目录运行，避免污染项目输入区。"""
    model = "small"
    with tempfile.TemporaryDirectory() as tmp:
        local = Path(tmp) / audio.name
        local.write_bytes(audio.read_bytes())
        p = _hf.run(["transcribe", str(local), "--model", model, "--language", "zh", "--json"], cwd=tmp)
        path = parse_hf_transcribe_stdout(p.stdout)
        if p.returncode != 0 or not path or not Path(path).exists():
            raise EngineUnavailable(f"hyperframes transcribe 失败: {(p.stderr or p.stdout)[-800:]}")
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    words = data if isinstance(data, list) else data.get("words", [])
    return [{"text": w["text"], "start": float(w["start"]), "end": float(w["end"])} for w in words], f"whisper-cpp/{model}"


ENGINES = {"funasr": engine_funasr, "whisperx": engine_whisperx, "hf-transcribe": engine_hf_transcribe}


def probe_duration(audio: Path) -> float | None:
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(audio)],
                       capture_output=True, text=True)
    try:
        return float(json.loads(p.stdout)["format"]["duration"])
    except (KeyError, ValueError, json.JSONDecodeError):
        return None


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--audio", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--fps", type=float, required=True)
    ap.add_argument("--engine", choices=sorted(ENGINES), required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--project")
    a = ap.parse_args(argv)
    res = Result(tool=f"align_audio.{a.engine}")
    audio = Path(a.audio)
    if not audio.exists():
        res.add_issue("AUDIO_MISSING", "音频文件不存在", location=str(audio))
        return res.emit(a.project)
    script = Path(a.script).read_text(encoding="utf-8").strip()
    try:
        units, model = ENGINES[a.engine](audio)
    except EngineUnavailable as e:
        res.status = "blocked"
        res.add_issue("ENGINE_UNAVAILABLE", str(e), location=a.engine, retryable=True)
        res.nextAction = "安装/修复该引擎或改用其他 --engine"
        return res.emit(a.project)
    dur = probe_duration(audio)
    out = project(script, units, a.fps, dur)
    out = {"engine": a.engine, "model": model, "audio": str(audio), "audioDurationSec": dur,
           "rawUnits": units, **out}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts.append(a.out)
    res.add_check(Check("coverage", coverage_state(out["coverage"]), out["coverage"],
                        f"{len(out['diffs'])} 处转写差异，已以原脚本为准"))
    res.metrics.update(rawUnits=len(units), tokens=len(out["tokens"]),
                       interpolated=sum(t["source"] == "interpolated" for t in out["tokens"]))
    res.nextAction = "据 sentences/tokens 帧区间编排 storyboard"
    return res.emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
