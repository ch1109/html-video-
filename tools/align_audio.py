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
import contextlib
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
from tools import _hf, _privacy, voice_book  # noqa: E402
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
            "diffs": diffs, "coverage": round(cov, 4),
            "diffTokenRanges": [[i, j] for op, i, j, _, _ in sm.get_opcodes() if op != "equal"]}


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


PAUSE_TOL_FRAMES = 3      # 停顿边界误差 ≤ 3 帧视为一致
PAUSE_SEARCH_SEC = 0.8    # 标点断点与静音区间配对的最大距离


def pause_agreement(tokens: list[dict], silences: list[tuple[float, float]], fps: float) -> dict:
    """引擎无关的对齐自检：带标点的字之后若音频确有停顿，字尾应≈静音起点、下一字首应≈静音终点。

    S0 实测用它区分了 hf-transcribe（最大 18 帧）与 FunASR fa-zh（最大 2.4 帧）。
    说话人没停顿的逗号不配对（不算错）。
    """
    errs: list[dict] = []
    for i, t in enumerate(tokens):
        if not t.get("punct"):
            continue
        nxt = tokens[i + 1]["start"] if i + 1 < len(tokens) else t["end"]
        mid = (t["end"] + nxt) / 2
        near = [x for x in silences if x[0] - PAUSE_SEARCH_SEC <= mid <= x[1] + PAUSE_SEARCH_SEC]
        if not near:
            continue
        s0, s1 = min(near, key=lambda x: abs((x[0] + x[1]) / 2 - mid))
        e = [abs(t["end"] - s0)] + ([abs(nxt - s1)] if i + 1 < len(tokens) else [])
        errs.append({"token": i, "text": t["text"] + t["punct"], "silence": [s0, s1], "errorSec": max(e)})
    if not errs:
        return {"state": "not-tested", "pairs": 0, "maxErrorSec": None, "meanErrorSec": None, "details": []}
    mx = max(x["errorSec"] for x in errs)
    return {"state": "pass" if mx * fps <= PAUSE_TOL_FRAMES else "needs-review", "pairs": len(errs),
            "maxErrorSec": mx, "meanErrorSec": sum(x["errorSec"] for x in errs) / len(errs), "details": errs}


def detect_silences(audio: Path, noise_db: int = -40, min_sec: float = 0.06) -> list[tuple[float, float]]:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(audio), "-af",
                        f"silencedetect=n={noise_db}dB:d={min_sec}", "-f", "null", "-"],
                       capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", p.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", p.stderr)]
    return list(zip(starts, ends))


# ---------- 引擎 ----------
class EngineUnavailable(RuntimeError):
    pass


def _quiet_stdout():
    """funasr 在 import/推理时向 stdout 打印，会污染统一契约 JSON：转到 stderr。"""
    return contextlib.redirect_stdout(sys.stderr)


def fa_text_line(script: str) -> str:
    """fa-zh 文本输入格式：首列为 key，其后为空格分隔的单元（S0 实测：缺 key 时首字被吞作 key）。"""
    return "utt " + " ".join(t["text"] for t in tokenize_script(script))


ALLOW_DOWNLOAD = False  # 由 --allow-download 打开；默认离线，模型未缓存则 blocked


def engine_funasr(audio: Path, script: str) -> tuple[list[dict], str]:
    """FunASR fa-zh（MonotonicAligner）强制对齐：用原脚本对音频求逐字时间戳。

    S0 实测：HF 上 funasr/paraformer-zh 为不带时间戳预测器的普通 Paraformer，不能出字级时间；
    ModelScope 的带时间戳版本在本机网络下载停滞。故 FunASR 路线改用 fa-zh（38M）。
    """
    _privacy.apply_in_process(offline=not ALLOW_DOWNLOAD)
    try:
        with _quiet_stdout():
            from funasr import AutoModel
    except ImportError as e:  # pragma: no cover - 依赖环境
        raise EngineUnavailable(f"funasr 未安装: {e}") from e
    model_name = "funasr/fa-zh"
    with tempfile.TemporaryDirectory() as tmp, _quiet_stdout():
        tp = Path(tmp) / "text.txt"
        tp.write_text(fa_text_line(script), encoding="utf-8")
        model = AutoModel(model=model_name, hub="hf", device="cpu", disable_update=True, disable_pbar=True)
        res = model.generate(input=(str(audio), str(tp)), data_type=("sound", "text"))
    units: list[dict] = []
    for seg in res:
        parts = seg["text"].split()
        stamps = seg.get("timestamp") or []
        if len(parts) != len(stamps):
            raise EngineUnavailable(f"funasr 时间戳数量({len(stamps)})与文本单元({len(parts)})不一致")
        units += [{"text": p, "start": a / 1000, "end": b / 1000} for p, (a, b) in zip(parts, stamps)]
    return units, model_name


def engine_whisperx(audio: Path, script: str) -> tuple[list[dict], str]:
    py = ROOT / ".venv-whisperx" / "bin" / "python"
    if not py.exists():
        raise EngineUnavailable("未找到 .venv-whisperx 环境")
    runner = ROOT / "tools" / "engines" / "whisperx_runner.py"
    p = subprocess.run([str(py), "-I", str(runner), str(audio)], capture_output=True, text=True, timeout=1800,
                       env=_privacy.privacy_env(offline=not ALLOW_DOWNLOAD))
    if p.returncode != 0:
        raise EngineUnavailable(f"whisperx 运行失败: {p.stderr[-800:]}")
    try:
        data = json.loads(p.stdout)
    except json.JSONDecodeError as e:
        raise EngineUnavailable(f"whisperx 输出非 JSON: {p.stdout[:200]!r}") from e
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


def engine_hf_transcribe(audio: Path, script: str) -> tuple[list[dict], str]:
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


# 强制对齐引擎以脚本为输入，覆盖率恒为 1、无法发现念错/漏念：须另配 ASR 引擎做内容核对
FORCED_ENGINES = frozenset({"funasr"})
CONTENT_ENGINE = "hf-transcribe"


def content_check(script: str, asr_units: list[dict], fps: float) -> dict:
    """用 ASR 转写核对音频实际内容与脚本是否一致（只看文字，不用其时间）。"""
    r = project(script, asr_units, fps)
    real = [d for d in r["diffs"] if d["op"] != "insert" or d["transcript"].strip()]
    # 内容差异不按比例放行：一个数字念错就是事实错误（S0 实测 37 字错 1 字覆盖率仍 0.97）
    state = "pass" if not real else ("fail" if coverage_state(r["coverage"]) == "fail" else "needs-review")
    return {"state": state, "coverage": r["coverage"], "diffs": real,
            "diffTokenRanges": [span for d, span in zip(r["diffs"], r["diffTokenRanges"])
                                if d["op"] != "insert" or d["transcript"].strip()]}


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
    ap.add_argument("--allow-download", action="store_true", help="允许引擎联网下载缺失模型（遥测仍关闭）")
    a = ap.parse_args(argv)
    global ALLOW_DOWNLOAD
    ALLOW_DOWNLOAD = a.allow_download
    res = Result(tool=f"align_audio.{a.engine}")
    audio = Path(a.audio)
    if not audio.exists():
        res.add_issue("AUDIO_MISSING", "音频文件不存在", location=str(audio))
        return res.emit(a.project)
    audio_hash = voice_book.file_sha256(audio)
    script = Path(a.script).read_text(encoding="utf-8").strip()
    try:
        units, model = ENGINES[a.engine](audio, script)
    except EngineUnavailable as e:
        res.status = "blocked"
        res.add_issue("ENGINE_UNAVAILABLE", str(e), location=a.engine, retryable=True)
        res.nextAction = "安装/修复该引擎或改用其他 --engine"
        return res.emit(a.project)
    dur = probe_duration(audio)
    out = project(script, units, a.fps, dur)
    out = {"engine": a.engine, "model": model, "audio": str(audio), "audioDurationSec": dur,
           "rawUnits": units, "audioSha256": audio_hash, "scriptSha256": voice_book.script_hash(script), **out}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    res.artifacts.append(a.out)
    res.add_check(Check("coverage", coverage_state(out["coverage"]), out["coverage"],
                        f"{len(out['diffs'])} 处转写差异，已以原脚本为准"))
    if a.engine in FORCED_ENGINES:
        try:
            asr_units, asr_model = ENGINES[CONTENT_ENGINE](audio, script)
            cc = content_check(script, asr_units, a.fps)
            cc["engine"] = asr_model
            out["contentCheck"] = cc
            res.add_check(Check("content-match", cc["state"], len(cc["diffs"]),
                                f"{asr_model} 转写与脚本差异数；强制对齐本身无法发现念错"))
        except EngineUnavailable as e:
            res.add_check(Check("content-match", "not-tested", None, f"{CONTENT_ENGINE} 不可用: {e}"))
    pa = pause_agreement(out["tokens"], detect_silences(audio), a.fps)
    if voice_book.file_sha256(audio) != audio_hash:
        res.add_issue("AUDIO_CHANGED", "对齐期间录音被替换，请重新对齐")
        return res.emit(a.project)
    out["pauseAgreement"] = pa
    if a.project and audio.resolve().is_relative_to(Path(a.project).resolve()):
        try:
            voice_book.archive(Path(a.project), audio, out)
        except (OSError, ValueError) as exc:
            res.metrics["archiveWarning"] = str(exc)
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.add_check(Check("pause-agreement", pa["state"],
                        None if pa["maxErrorSec"] is None else round(pa["maxErrorSec"] * a.fps, 1),
                        f"{pa['pairs']} 处标点停顿；最大边界误差（帧），容差 {PAUSE_TOL_FRAMES} 帧"))
    res.metrics.update(rawUnits=len(units), tokens=len(out["tokens"]),
                       interpolated=sum(t["source"] == "interpolated" for t in out["tokens"]))
    res.nextAction = "据 sentences/tokens 帧区间编排 storyboard"
    return res.emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
