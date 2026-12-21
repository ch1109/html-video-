#!/usr/bin/env python3
"""S13-P2 用户配音一步到位：派生响度归一版 + 与脚本核对；原件一字节不改。

- 上传配音（inputs/voice.*，不含 voice-tts* / voice-norm*）→ 48 kHz 立体声 → 两遍 loudnorm → inputs/voice-norm.wav，
  旁挂 inputs/voice-norm.json 记 sourceSha256。用户换了录音，旧派生文件自动失效（fresh_norm 返回 None）。
- 内容核对：FunASR paraformer-zh 回听，与脚本的字错率 > 5% 时阻断（SCRIPT_MISMATCH），列出差异片段，不强行对齐。
- 音轨解析共用：pick_uploaded（有新鲜派生版就用它）、tts_kind（AI 合成 tts-local / 占位 tts-preview）。

用法：voice_prepare.py --project P [--no-content-check]
"""
from __future__ import annotations

import argparse
import difflib
import json
import math
import subprocess
import sys
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256 as sha256  # noqa: E402
from tools.tts_local import PUNCT_RE, cer, read_meta, voice_source_kind  # noqa: E402
from tools.tts_preview import LRA, LUFS, TP_MAX, parse_loudnorm, second_pass_filter  # noqa: E402

AUDIO_EXTS = frozenset({".wav", ".mp3", ".m4a", ".aac", ".aiff"})  # 与工作台上传白名单一致
DERIVED_PREFIXES = ("voice-tts", "voice-norm")
NORM_NAME, NORM_META = "voice-norm.wav", "voice-norm.json"
MISMATCH_CER = 0.05


def classify(project: Path) -> tuple[list[Path], list[Path]]:
    """返回（用户上传的配音, TTS 配音），都按文件名排序；派生归一版两边都不算。"""
    d = project / "inputs"
    files = sorted(p for p in d.glob("voice*") if p.is_file() and p.suffix.lower() in AUDIO_EXTS) if d.is_dir() else []
    uploaded = [p for p in files if not p.stem.startswith(DERIVED_PREFIXES)]
    tts = [p for p in files if p.stem.startswith("voice-tts")]
    uploaded.sort(key=lambda p: p.stem != "voice")
    return uploaded, tts


def fresh_norm(project: Path, src: Path) -> Path | None:
    norm, meta_f = project / "inputs" / NORM_NAME, project / "inputs" / NORM_META
    try:
        meta = json.loads(meta_f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if norm.is_file() and isinstance(meta, dict) and meta.get("sourceSha256") == sha256(src):
        return norm
    return None


def pick_uploaded(project: Path) -> tuple[Path, str] | tuple[None, None]:
    uploaded, _ = classify(project)
    if not uploaded:
        return None, None
    return fresh_norm(project, uploaded[0]) or uploaded[0], "uploaded"


def tts_kind(project: Path) -> str:
    return voice_source_kind(read_meta(project))


def describe_voice(project: Path) -> tuple[str | None, str | None]:
    """交付说明用：（配音一句话说明, 需写进「限制」的提醒或 None）。来源判定与音轨解析一致。"""
    up, _ = pick_uploaded(project)
    if up is not None:
        norm = "；对齐与成片使用响度归一派生版，原件未改" if up.name == NORM_NAME else ""
        return f"真人配音（用户提供{norm}）", None
    _, tts = classify(project)
    if not tts:
        return None, None
    meta = read_meta(project) or {}
    if voice_source_kind(meta) == "tts-local":
        return (f"AI 合成配音（{meta.get('engine')} · 音色 {meta.get('voice')} · 模型 `{meta.get('model')}` · "
                f"授权 {meta.get('license')}；本机离线合成，未克隆真人声音）。发布时按平台要求标注 AI 生成内容"), None
    return "占位配音（macOS 系统语音，仅供预览）", "配音为 macOS 系统语音占位，正式发布前须替换为 AI 合成配音或真人配音。"


def asr_text(audio: Path) -> str:
    from tools.tts_local import asr_texts
    return asr_texts([audio])[0]


def _ffmpeg(args: list[str]) -> str:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip()[-600:])
    return p.stderr


def _diffs(ref: str, hyp: str, limit: int = 8) -> list[dict[str, str]]:
    a, b = PUNCT_RE.sub("", ref), PUNCT_RE.sub("", hyp)
    out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != "equal":
            out.append({"op": op, "script": a[max(0, i1 - 4):i2 + 4], "heard": b[max(0, j1 - 4):j2 + 4]})
    return out[:limit]


def prepare(project: str | Path, *, check_content: bool = True) -> Result:
    res = Result(tool="voice_prepare")
    proj = Path(project).resolve()
    uploaded, _ = classify(proj)
    if not uploaded:
        res.add_issue("VOICE_MISSING", "inputs/ 下没有用户上传的配音（voice.*）", location=str(proj / "inputs"))
        res.nextAction = "上传配音，或改用 project.tts_local 生成 AI 配音"
        return res
    src = uploaded[0]
    norm, meta_f = proj / "inputs" / NORM_NAME, proj / "inputs" / NORM_META
    try:
        pre = ["-i", str(src), "-ar", "48000", "-ac", "2"]
        first = parse_loudnorm(_ffmpeg([*pre, "-af", f"loudnorm=I={LUFS}:TP={TP_MAX}:LRA={LRA}:print_format=json",
                                        "-f", "null", "-"]))
        measurable = math.isfinite(float(first["input_i"]))
        if measurable:
            after = parse_loudnorm(_ffmpeg([*pre, "-af", second_pass_filter(first), "-c:a", "pcm_s16le", str(norm)]))
        else:  # 全程静音或近乎无声：测不出响度，不加增益，只转格式，交给人看
            _ffmpeg([*pre, "-c:a", "pcm_s16le", str(norm)])
            after = {"output_i": first["input_i"], "output_tp": first["input_tp"]}
    except (RuntimeError, ValueError) as exc:
        res.add_issue("NORMALIZE_FAILED", f"响度归一失败：{exc}", location=str(src))
        return res

    def num(v: str) -> float | None:
        f = float(v)
        return f if math.isfinite(f) else None

    meta = {"source": src.relative_to(proj).as_posix(), "sourceSha256": sha256(src),
            "lufsBefore": num(first["input_i"]), "truePeakBefore": num(first["input_tp"]),
            "lufsAfter": num(after["output_i"]), "truePeakAfter": num(after["output_tp"]),
            "preparedAt": datetime.now().isoformat(timespec="seconds")}
    res.metrics.update(meta)
    if measurable:
        res.add_check(Check("loudness", "pass" if abs(meta["lufsAfter"] - LUFS) <= 1 else "needs-review",
                            meta["lufsAfter"], f"派生版目标 {LUFS} LUFS；原件 {meta['lufsBefore']} LUFS 未改动"))
    else:
        res.add_check(Check("loudness", "needs-review", None, "录音测不出响度（几乎无声），未做增益，请确认是否传错文件"))
    if check_content:
        script_f = proj / "inputs" / "script.txt"
        if not script_f.is_file():
            res.add_check(Check("content-match", "not-tested", None, "缺少 inputs/script.txt"))
        else:
            script = script_f.read_text(encoding="utf-8")
            heard = asr_text(norm)
            rate = round(cer(script, heard), 4)
            meta |= {"cer": rate, "asr": heard}
            res.metrics |= {"cer": rate, "diffs": _diffs(script, heard)}
            if rate > MISMATCH_CER:
                res.add_issue("SCRIPT_MISMATCH", f"录音与脚本差异过大（字错率 {rate:.1%} > {MISMATCH_CER:.0%}），不做对齐",
                              location=str(src))
                res.nextAction = "核对录音是否对应当前脚本；改脚本或重录后再处理"
            else:
                res.add_check(Check("content-match", "pass" if rate <= 0.02 else "needs-review", rate,
                                    "回听字错率（≤2% 通过；2%–5% 请看 metrics.diffs）"))
    else:
        res.add_check(Check("content-match", "not-tested", None, "已跳过内容核对"))
    meta_f.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts += [str(norm), str(meta_f)]
    if not res.nextAction:
        res.nextAction = "运行 project.align_audio（会自动使用 voice-norm.wav）"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--no-content-check", action="store_true")
    a = ap.parse_args(argv)
    return prepare(a.project, check_content=not a.no_content_check).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
