#!/usr/bin/env python3
"""S13-P2 本机中文 TTS：按句合成 → 语速微调 → 句间停顿拼接 → 两遍 loudnorm → 逐句回听质检。

- 引擎装在 ~/.avs-tools（scripts/install/qwen3tts.sh、cosyvoice3.sh），worker 在 tools/runtime/ 下，
  一律经 _local_tools.run 断网沙箱运行；只用预置音色或合成参考声，不克隆真人（S13 决策 P2-Q3）。
- 产物：inputs/voice-tts.wav + 旁挂 inputs/voice-tts.json（引擎、模型、版本、授权、音色、语速、逐句时间、质检）。
  来源标记由 voice_source_kind 判定：engine 不是 say 即 tts-local（AI 合成），否则 tts-preview（占位）。
- 读音词表：项目 inputs/pronounce.json（{"原文": "读法"}），只改送去合成的文字，字幕仍按原脚本。

用法：tts_local.py --project P [--engine qwen3-tts|cosyvoice3] [--voice serena] [--rate 4.5] [--instruct "…"]
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._media import audio_stream, probe  # noqa: E402
from tools.tts_preview import LRA, LUFS, TP_MAX, parse_loudnorm, second_pass_filter  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SENTENCE_SPLIT_RE = re.compile(r"(?<=[。！？!?；;])\s*")
PUNCT_RE = re.compile(r"[\s　，。！？；：、,.!?;:\"'“”‘’（）()《》【】—…·\-]")
LATIN_RE = re.compile(r"[A-Za-z0-9]+")
TEMPO_MIN, TEMPO_MAX, TEMPO_DEADBAND = 0.85, 1.15, 0.02
GAP_SEC, PARA_GAP_SEC = 0.25, 0.5
CER_REVIEW = 0.02

# 引擎 → 本机工具、worker、模型目录与授权（版本与 revision 由安装脚本锁定，见 scripts/install/）
ENGINES: dict[str, dict[str, str]] = {
    "qwen3-tts": {"tool": "qwen3tts", "worker": "tools/runtime/tts_worker_qwen3.py",
                  "model": "qwen3tts/models/Qwen3-TTS-12Hz-1.7B-CustomVoice",
                  "modelId": "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice@0c0e3051f131929182e2c023b9537f8b1c68adfe",
                  "license": "Apache-2.0"},
    "cosyvoice3": {"tool": "cosyvoice3", "worker": "tools/runtime/tts_worker_cosyvoice3.py",
                   "model": "cosyvoice3/models/Fun-CosyVoice3-0.5B",
                   "modelId": "FunAudioLLM/Fun-CosyVoice3-0.5B-2512@29e01c4e8d000f4bcd70751be16fa94bf3d85a18",
                   "license": "Apache-2.0"},
}
DEFAULT_ENGINE, DEFAULT_VOICE, DEFAULT_RATE = "cosyvoice3", "serena", 4.5


class TTSError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


# ---------------------------------------------------------------- 纯函数
def split_script(text: str) -> list[dict[str, Any]]:
    """按句末标点切句；空行或换行分段，段尾句 paragraphEnd=True（拼接时停顿更长）。"""
    rows: list[dict[str, Any]] = []
    for para in (p.strip() for p in text.splitlines()):
        if not para:
            continue
        sents = [s.strip() for s in SENTENCE_SPLIT_RE.split(para) if s.strip()]
        rows += [{"text": s, "paragraphEnd": i == len(sents) - 1} for i, s in enumerate(sents)]
    if not rows:
        raise TTSError("SCRIPT_EMPTY", "脚本为空，无法合成")
    return rows


def load_pronounce(project: Path) -> dict[str, str]:
    f = project / "inputs" / "pronounce.json"
    if not f.is_file():
        return {}
    try:
        data = json.loads(f.read_text(encoding="utf-8"))
    except ValueError as exc:
        raise TTSError("PRONOUNCE_INVALID", f"inputs/pronounce.json 不是合法 JSON：{exc}") from exc
    if not isinstance(data, dict) or not all(isinstance(k, str) and k and isinstance(v, str) for k, v in data.items()):
        raise TTSError("PRONOUNCE_INVALID", 'inputs/pronounce.json 须为 {"原文": "读法"} 的字符串映射')
    return data


def apply_pronounce(text: str, table: dict[str, str]) -> tuple[str, list[str]]:
    """长词优先替换，避免「US」先吃掉「USD」；返回送去合成的文字与命中的词条。"""
    if not table:
        return text, []
    keys = sorted(table, key=len, reverse=True)
    hits: list[str] = []

    def sub(m: re.Match) -> str:
        hits.append(m.group(0))
        return table[m.group(0)]

    return re.sub("|".join(re.escape(k) for k in keys), sub, text), hits


def count_spoken_chars(text: str) -> int:
    """语速口径：汉字按字、连续拉丁字母或数字按一个词，标点空白不计。"""
    latin = LATIN_RE.findall(text)
    rest = LATIN_RE.sub("", PUNCT_RE.sub("", text))
    return len(rest) + len(latin)


def tempo_factor(measured_cps: float, target_cps: float) -> float:
    """atempo 系数（>1 加速）；差距在 2% 内不动，夹在 0.85–1.15，避免变声。"""
    if measured_cps <= 0 or target_cps <= 0:
        return 1.0
    f = target_cps / measured_cps
    if abs(f - 1) < TEMPO_DEADBAND:
        return 1.0
    return round(min(TEMPO_MAX, max(TEMPO_MIN, f)), 4)


def layout(durations: list[float], sents: list[dict[str, Any]], gap: float = GAP_SEC,
           para_gap: float = PARA_GAP_SEC) -> tuple[list[tuple[float, float]], float]:
    """逐句时间：句间 gap，段间 para_gap；返回每句 (start, end) 与总时长（末句后不留停顿）。"""
    spans: list[tuple[float, float]] = []
    t = 0.0
    for i, d in enumerate(durations):
        spans.append((round(t, 3), round(t + d, 3)))
        t += d
        if i < len(durations) - 1:
            t += para_gap if sents[i].get("paragraphEnd") else gap
    return spans, round(spans[-1][1], 3) if spans else 0.0


def voice_source_kind(meta: dict[str, Any] | None) -> str:
    if isinstance(meta, dict) and meta.get("engine") and meta.get("engine") != "say":
        return "tts-local"
    return "tts-preview"


def read_meta(project: Path) -> dict[str, Any] | None:
    f = project / "inputs" / "voice-tts.json"
    try:
        data = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


INSTALLED_MARK = ".avs-installed"  # 安装脚本在 sha256 校验通过后写入，下载到一半的模型不算已安装


def installed() -> dict[str, bool]:
    return {name: (lt.TOOLS_HOME / spec["model"] / INSTALLED_MARK).is_file() and lt.tool_path(spec["tool"]).exists()
            for name, spec in ENGINES.items()}


def pick_engine(voice: str = "", instruct: str = "") -> str:
    """未指定引擎时的选择：语气指令和其他预置音色只有 Qwen3 支持；默认引擎没装就用另一个。"""
    if instruct or (voice and voice != DEFAULT_VOICE):
        return "qwen3-tts"
    have = installed()
    return next((e for e in (DEFAULT_ENGINE, *ENGINES) if have.get(e)), DEFAULT_ENGINE)


def _lev(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def cer(ref: str, hyp: str) -> float:
    r, h = PUNCT_RE.sub("", ref), PUNCT_RE.sub("", hyp)
    return _lev(r, h) / len(r) if r else 0.0


# ---------------------------------------------------------------- 媒体
def _ffmpeg(args: list[str]) -> str:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise TTSError("FFMPEG_FAILED", p.stderr.strip()[-600:])
    return p.stderr


def _duration(f: Path) -> float:
    a = audio_stream(probe(f)) or {}
    return float(a.get("duration") or 0)


def _render(sent_files: list[Path], sents: list[dict[str, Any]], tempo: float, out: Path, tmp: Path) -> tuple[list[tuple[float, float]], dict]:
    """每句转 48 kHz 立体声（按需 atempo）→ 按 layout 插静音拼接 → 两遍 loudnorm。"""
    norm: list[Path] = []
    for f in sent_files:
        g = tmp / f"{f.stem}-48k.wav"
        af = ["-af", f"atempo={tempo}"] if tempo != 1.0 else []
        _ffmpeg(["-i", str(f), *af, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(g)])
        norm.append(g)
    spans, _ = layout([_duration(g) for g in norm], sents)
    parts: list[str] = []
    for i, g in enumerate(norm):
        parts.append(f"file '{g}'\n")
        if i < len(norm) - 1:
            gap = PARA_GAP_SEC if sents[i].get("paragraphEnd") else GAP_SEC
            s = tmp / f"gap-{i:04d}.wav"
            _ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", f"{gap}", "-c:a", "pcm_s16le", str(s)])
            parts.append(f"file '{s}'\n")
    lst = tmp / "concat.txt"
    lst.write_text("".join(parts), encoding="utf-8")
    raw = tmp / "raw.wav"
    _ffmpeg(["-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(raw)])
    first = parse_loudnorm(_ffmpeg(["-i", str(raw), "-af", f"loudnorm=I={LUFS}:TP={TP_MAX}:LRA={LRA}:print_format=json",
                                    "-f", "null", "-"]))
    after = parse_loudnorm(_ffmpeg(["-i", str(raw), "-af", second_pass_filter(first), "-ar", "48000", "-ac", "2",
                                    "-c:a", "pcm_s16le", str(out)]))
    return spans, {"lufsAfter": float(after["output_i"]), "truePeakAfter": float(after["output_tp"])}


def asr_texts(files: list[Path]) -> list[str]:
    """逐句回听（FunASR paraformer-zh，本机缓存、离线、关遥测）。"""
    from tools._privacy import apply_in_process
    apply_in_process(offline=True)
    from funasr import AutoModel
    model = AutoModel(model="paraformer-zh", hub="hf", device="cpu", disable_update=True, disable_pbar=True)
    return ["".join(r.get("text", "") for r in model.generate(input=str(f))).replace(" ", "") for f in files]


# ---------------------------------------------------------------- 主流程
def _script_text(project: Path) -> str:
    for rel in ("inputs/script.txt", "script.txt"):
        f = project / rel
        if f.is_file():
            return f.read_text(encoding="utf-8")
    raise TTSError("SCRIPT_MISSING", "项目缺少 inputs/script.txt")


def _worker_job(engine: str, voice: str, instruct: str, out_dir: Path, spoken: list[str]) -> dict[str, Any]:
    spec = ENGINES[engine]
    job: dict[str, Any] = {"outDir": str(out_dir), "sentences": spoken, "seed": 1234,
                           "modelDir": str(lt.TOOLS_HOME / spec["model"])}
    if engine == "qwen3-tts":
        job |= {"speaker": voice, "language": "Chinese", "instruct": instruct}
    else:  # cosyvoice3：voice 是安装脚本生成的合成参考声名称（prompts/<voice>.wav + .txt），不接受外部人声
        pdir = lt.TOOLS_HOME / "cosyvoice3" / "prompts"
        wav, txt = pdir / f"{voice}.wav", pdir / f"{voice}.txt"
        if not (lt.NAME_RE.match(voice) and wav.is_file() and txt.is_file()):
            raise TTSError("VOICE_UNKNOWN", f"cosyvoice3 没有合成参考声 {voice!r}（见 {pdir}）")
        job |= {"srcDir": str(lt.TOOLS_HOME / "cosyvoice3" / "src"), "promptWav": str(wav),
                "promptText": txt.read_text(encoding="utf-8").strip()}
    return job


def synthesize(project: str | Path, *, engine: str = "", voice: str = DEFAULT_VOICE,
               rate: float = DEFAULT_RATE, instruct: str = "", qc: bool = True) -> Result:
    engine = engine or pick_engine(voice, instruct)
    res = Result(tool="tts_local")
    proj = Path(project).resolve()
    try:
        if engine not in ENGINES:
            raise TTSError("ENGINE_UNKNOWN", f"engine 须为 {'/'.join(ENGINES)} 之一")
        if not 3.0 <= rate <= 6.5:
            raise TTSError("RATE_INVALID", "目标语速须在 3.0–6.5 字/秒")
        spec = ENGINES[engine]
        if not installed()[engine]:
            raise TTSError("TOOL_MISSING", f"{engine} 未安装；运行 scripts/install/{spec['tool']}.sh，或改用 project.tts_preview 占位")
        sents = split_script(_script_text(proj))
        table = load_pronounce(proj)
        spoken, hits = [], []
        for s in sents:
            sp, h = apply_pronounce(s["text"], table)
            spoken.append(sp)
            hits += h
        out = proj / "inputs" / "voice-tts.wav"
        out.parent.mkdir(parents=True, exist_ok=True)
        t0 = time.time()
        with tempfile.TemporaryDirectory(dir=proj / "inputs", prefix=".tts-") as td:
            tmp = Path(td)
            job_f = tmp / "job.json"
            job_f.write_text(json.dumps(_worker_job(engine, voice, instruct, tmp / "sent", spoken), ensure_ascii=False),
                             encoding="utf-8")
            cp = lt.run([str(lt.tool_path(spec["tool"])), "-I", str(ROOT / spec["worker"]), str(job_f)], cwd=tmp,
                        timeout=3600, extra_env={"PYTORCH_ENABLE_MPS_FALLBACK": "1"})
            if cp.returncode != 0:
                raise TTSError("WORKER_FAILED", f"{engine} 合成失败：{lt.tail(cp)}")
            man = json.loads((tmp / "sent" / "manifest.json").read_text(encoding="utf-8"))
            files = [tmp / "sent" / r["file"] for r in man["sentences"]]
            speech = sum(r["durationSec"] for r in man["sentences"])
            measured = sum(count_spoken_chars(s) for s in spoken) / speech if speech else 0.0
            tempo = tempo_factor(measured, rate)
            spans, loud = _render(files, sents, tempo, out, tmp)
            texts = asr_texts(files) if qc else []
        wall = round(time.time() - t0, 1)
        rows = []
        for i, (s, sp, (st, en)) in enumerate(zip(sents, spoken, spans)):
            row = {"index": i + 1, "text": s["text"], "start": st, "end": en, "paragraphEnd": s["paragraphEnd"]}
            if sp != s["text"]:
                row["spoken"] = sp
            if texts:
                row["asr"], row["cer"] = texts[i], round(cer(sp, texts[i]), 4)
            rows.append(row)
        total_cer = (round(cer("".join(spoken), "".join(texts)), 4) if texts else None)
        meta = {"engine": engine, "model": spec["modelId"], "license": spec["license"],
                "toolVersion": lt.TOOLS[spec["tool"]][0], "voice": voice, "instruct": instruct,
                "device": man.get("device"), "rate": {"target": rate, "measured": round(measured, 2), "tempo": tempo},
                "gapSec": GAP_SEC, "paragraphGapSec": PARA_GAP_SEC, "pronounceHits": sorted(set(hits)),
                "synthesizedAt": datetime.now().isoformat(timespec="seconds"), "wallSec": wall,
                "cer": total_cer, "sentences": rows, **loud}
        (proj / "inputs" / "voice-tts.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
                                                        encoding="utf-8")
        res.metrics.update({"kind": "tts-local", "engine": engine, "voice": voice, "durationSec": _duration(out),
                            "wallSec": wall, "charsPerSec": round(measured * tempo, 2), "tempo": tempo, "cer": total_cer,
                            **loud})
        ok = abs(loud["lufsAfter"] - LUFS) <= 1 and loud["truePeakAfter"] <= TP_MAX + 0.5
        res.add_check(Check("loudness", "pass" if ok else "fail", loud["lufsAfter"], f"目标 {LUFS} LUFS / TP ≤ {TP_MAX}"))
        if texts:
            bad = [r for r in rows if r["cer"] > CER_REVIEW]
            res.add_check(Check("asr-cer", "pass" if total_cer <= CER_REVIEW else "needs-review", total_cer,
                                f"逐句回听字错率 ≤ {CER_REVIEW}" + (f"；待复核：{'、'.join(str(r['index']) for r in bad)} 句" if bad else "")))
        else:
            res.add_check(Check("asr-cer", "not-tested", None, "已跳过回听"))
        res.artifacts += [str(out), str(proj / "inputs" / "voice-tts.json")]
        res.nextAction = "运行 project.align_audio 对齐，再 project.plan"
    except TTSError as exc:
        res.add_issue(exc.code, str(exc))
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--engine", default="", choices=["", *sorted(ENGINES)], help="不填则自动选择，优先 cosyvoice3")
    ap.add_argument("--voice", default=DEFAULT_VOICE)
    ap.add_argument("--rate", type=float, default=DEFAULT_RATE, help="目标语速（字/秒）")
    ap.add_argument("--instruct", default="", help="语气指令（仅 qwen3-tts）")
    ap.add_argument("--no-qc", action="store_true", help="跳过逐句回听")
    a = ap.parse_args(argv)
    return synthesize(a.project, engine=a.engine, voice=a.voice, rate=a.rate, instruct=a.instruct,
                      qc=not a.no_qc).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
