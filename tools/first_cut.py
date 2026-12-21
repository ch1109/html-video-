#!/usr/bin/env python3
"""S6-W2「从脚本到首版」独立后端引擎（PRD §9.4 / §11.4 / AT-10）。

完全脱离工作台与 HTTP 服务运行，禁止导入 workbench.py / workbench_api.py：
- get_project_pipeline_status：7 步流水线只读诊断（script/audio/align/storyboard/assemble/check/render）
- draft_storyboard_from_script：脚本分段、时间戳/字数帧区间切分、风格兼容配方筛选与参数合规回填
- run_first_cut：串联 TTS 占位、语音对齐、分镜草拟、plan/assemble/preview/check/render 的门禁式出片编排

CLI 独立用法：
  python tools/first_cut.py status --project projects/PROJECT-01
  python tools/first_cut.py draft --project projects/PROJECT-01
  python tools/first_cut.py run --project projects/PROJECT-01 [--auto-tts] [--auto-draft]
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import io
import json
import math
import re
import sys
from pathlib import Path
from typing import Any, Callable

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _recipe, align_audio, compile_tokens, promote, project_state as ps, tts_local, tts_preview, voice_prepare  # noqa: E402
from tools import brief as brief_tool  # noqa: E402
from tools import project_meta, voice_book  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import composition_fingerprint, director_fingerprint_matches  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
VALID_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
ALLOWED_AUDIO_EXTS = frozenset({".wav", ".mp3", ".m4a", ".aac", ".aiff"})
VALID_STOP_AFTER = ("plan", "assemble", "preview", "check", "render")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[。！？!?；;])\s*")
CLAUSE_SPLIT_RE = re.compile(r"[，,。！？!?；;、：:\n]+")
NON_TEXT_RE = re.compile(r"[\s\u3000，。！？；：、,.!?;:\"'“”‘’（）()《》【】—…·-]")

# 语义文本参数优先级映射：高优先级承载主标题，次优先级承载副注/说明
TITLE_PARAM_KEYS = (
    "headline",
    "sectionTitle",
    "cardTitle",
    "docHeading",
    "calloutText",
    "calloutLabel",
    "anchorLabel",
    "labelText",
    "roleTitle",
    "verdictText",
    "exhibitLabel",
    "highlightClause",
    "leftTitle",
)
SUBNOTE_PARAM_KEYS = (
    "subnote",
    "accentNote",
    "metricCaption",
    "fieldBadge",
    "docTag",
    "sectionTag",
    "anchorTitle",
    "sourceTag",
    "rightTitle",
)
LIST_PARAM_KEYS = ("points", "steps", "nodes")

# S11-T2.1：配方示例只提供参数结构，文案一律来自脚本；填不出来的显式标占位，交给 Agent 导演补写
PLACEHOLDER = "〔待填〕"
VALUE_KEY_RE = re.compile(r"(Value|Metric)$|^metricValue$|^highlightMetric$")
NUMERIC_CONTENT_KEY_RE = re.compile(r"(Number|pct)$")
MEDIA_KEY_RE = re.compile(r"^(media|frame)")
NUMBER_RE = re.compile(r"\d+(?:\.\d+)?\s*(?:%|％|倍|万|亿|元|年|个|项|天|秒|帧)?")
TURN_WORDS = ("却", "但是", "但", "然而", "不过", "可是", "反而", "而是")


class FirstCutError(Exception):
    """首版引擎可预期校验或状态异常，附带错误码与 HTTP 兼容状态码。"""

    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"ok": False, "code": self.code, "error": self.message}
        if self.details is not None:
            out["details"] = self.details
        return out


def _validate_project_id(project_id: str) -> str:
    if not isinstance(project_id, str) or not VALID_ID_RE.match(project_id):
        raise FirstCutError("INVALID_ID", f"非法 projectId：{project_id!r}（仅允许字母数字与 . _ -）", 400)
    return project_id


def _read_json_safe(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _resolve_project_dir(root: Path, project_id: str) -> tuple[Path, str, Path]:
    root_p = Path(root).resolve()
    pid = _validate_project_id(project_id)
    proj_dir = (root_p / "projects" / pid).resolve()
    if not proj_dir.is_relative_to(root_p / "projects") or not proj_dir.is_dir():
        raise FirstCutError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
    return root_p, pid, proj_dir


def _load_project_cfg(proj_dir: Path, pid: str) -> dict[str, Any]:
    """project.json；导演手工项目按 tools/project_meta.py 的统一口径推断（S14-T1.1，不再硬写 silent）。"""
    cfg = project_meta.load_cfg(proj_dir)
    if cfg:
        return cfg
    return {
        "projectId": pid,
        "title": pid,
        "status": "created",
        "engine": "hyperframes",
        "timingDriver": "speech",
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "required"},
    }


def _find_script_file(proj_dir: Path) -> tuple[Path | None, str]:
    return project_meta.find_script(proj_dir)


def _resolve_audio_track(proj_dir: Path, cfg: dict[str, Any]) -> tuple[Path | None, str | None]:
    """按优先级解析音轨：inputs/voice.* > project.audio.{voice,mix} > assets/audio/mix.wav > inputs/voice-tts.*。"""
    up_path, up_kind = voice_prepare.pick_uploaded(proj_dir)  # 有新鲜的 voice-norm 派生版则用它（S13-P2）
    _, tts_voices = voice_prepare.classify(proj_dir)
    if up_path is not None:
        return up_path, up_kind

    audio_cfg = cfg.get("audio") or {}
    for key in ("voice", "mix"):
        rel = audio_cfg.get(key)
        if isinstance(rel, str) and rel.strip():
            cand = (proj_dir / rel.strip()).resolve()
            if cand.is_relative_to(proj_dir.resolve()) and cand.is_file() and cand.suffix.lower() in ALLOWED_AUDIO_EXTS:
                kind = voice_prepare.tts_kind(proj_dir) if cand.stem.startswith("voice-tts") else "uploaded"
                return cand, kind

    mix_wav = proj_dir / "assets" / "audio" / "mix.wav"
    if mix_wav.is_file():
        return mix_wav, "uploaded"

    if tts_voices:
        return tts_voices[0], voice_prepare.tts_kind(proj_dir)
    return None, None


def _matches_inputs(ts, audio: Path | None, script: str, path: Path) -> bool:
    if not _has_valid_timestamps(ts):
        return False
    if ts.get("scriptSha256") and ts["scriptSha256"] != voice_book.script_hash(script):
        return False
    if ts.get("audioSha256"):
        return bool(audio and audio.is_file() and voice_book.file_sha256(audio) == ts["audioSha256"])
    if audio and audio.stem in ("voice", "voice-norm") and audio.is_file():
        return audio.stat().st_mtime_ns <= path.stat().st_mtime_ns and (
            not ts.get("audio") or Path(str(ts["audio"])).name == audio.name)
    return True


def _has_valid_timestamps(ts: Any) -> bool:
    if not isinstance(ts, dict):
        return False
    dur = ts.get("durationSec") if ts.get("durationSec") is not None else ts.get("audioDurationSec")
    if isinstance(dur, (int, float)) and not isinstance(dur, bool) and dur > 0:
        return True
    for key in ("tokens", "words", "segments", "sentences"):
        val = ts.get(key)
        if isinstance(val, list) and len(val) > 0:
            return True
    return False


def get_project_pipeline_status(root: Path | str, project_id: str) -> dict[str, Any]:
    """只读汇总项目 7 步首版流水线状态、音频优先级识别与下一步引导。"""
    _, pid, proj_dir = _resolve_project_dir(Path(root), project_id)
    cfg = _load_project_cfg(proj_dir, pid)

    status = str(cfg.get("status") or "created")
    engine = str(cfg.get("engine") or "hyperframes")
    driver = str(cfg.get("timingDriver") or "speech")
    delivery = cfg.get("delivery") or {}
    audio_policy = str(delivery.get("audio") or ("required" if driver == "speech" else "none"))

    is_speech = driver == "speech"
    audio_optional = (not is_speech) or (audio_policy == "none")

    # 1. script
    script_path, script_text = _find_script_file(proj_dir)
    if script_path is not None:
        char_cnt = len(re.sub(r"\s+", "", script_text))
        script_state = "done"
        script_detail = f"{script_path.name}（{char_cnt} 字）"
    elif is_speech:
        script_state = "pending"
        script_detail = "缺少口播脚本 inputs/script.txt"
    else:
        script_state = "optional"
        script_detail = "非口播项目可按标题自动构建三幕结构"

    # 2. audio（inputs/voice.* 优先于 inputs/voice-tts.*）
    audio_path, audio_kind = _resolve_audio_track(proj_dir, cfg)
    if audio_path is not None:
        audio_state = "done"
        rel_audio = audio_path.relative_to(proj_dir).as_posix()
        kind_tag = "真实配音" if audio_kind == "uploaded" else "占位 TTS"
        audio_detail = f"{kind_tag}：{rel_audio}"
    elif audio_optional:
        audio_state = "optional"
        audio_detail = "非口播或静音项目，无需配音"
    elif audio_policy == "optional":
        audio_state = "optional"
        audio_detail = "配音可选（可上传 voice.* 或生成 TTS 占位）"
    else:
        audio_state = "pending"
        audio_detail = "缺少配音音轨（请上传 inputs/voice.* 或启用自动 TTS）"

    # 3. align
    sb = _read_json_safe(proj_dir / "plan" / "storyboard.json")
    ts_rel = sb.get("timestampsRef", "plan/audio-timestamps.json") if isinstance(sb, dict) else "plan/audio-timestamps.json"
    ts_path = proj_dir / str(ts_rel)
    ts_data = _read_json_safe(ts_path)
    if audio_optional:
        if _has_valid_timestamps(ts_data):
            align_state = "done"
            align_detail = f"已生成时间戳 {ts_rel}"
        else:
            align_state = "optional"
            align_detail = "非口播或静音项目，无需语音对齐"
    elif _matches_inputs(ts_data, audio_path, script_text, ts_path):
        tok_n = len(ts_data.get("tokens") or ts_data.get("words") or ts_data.get("segments") or [])
        align_state = "done"
        align_detail = f"已对齐 {tok_n} 个时间单元（{ts_data.get('engine', 'timestamps')}）"
    else:
        align_state = "pending"
        align_detail = "配音或脚本已变更，请重新对齐" if ts_data else "缺少 plan/audio-timestamps.json"

    # 4. storyboard
    if isinstance(sb, dict) and isinstance(sb.get("scenes"), list) and len(sb["scenes"]) > 0:
        shot_n = sum(len(sc.get("shots") or []) for sc in sb["scenes"] if isinstance(sc, dict))
        storyboard_state = "done"
        storyboard_detail = f"已规划 {len(sb['scenes'])} 幕 / {shot_n} 镜头"
    else:
        storyboard_state = "pending"
        storyboard_detail = "缺少 plan/storyboard.json"

    # 5. assemble
    if engine == "remotion":
        gen = proj_dir / "remotion" / "src" / "generated"
        need_gen = [n for n in ("timing.ts", "tokens.ts", "project.ts", "scenes.ts") if not (gen / n).is_file()]
        if not need_gen:
            assemble_state = "done"
            assemble_detail = "已装配 Remotion 工程（remotion/src/generated）"
        else:
            assemble_state = "pending"
            assemble_detail = "Remotion 工程缺少 " + "、".join(need_gen) + ("，请执行 plan" if "timing.ts" in need_gen else "，请执行 assemble")
    elif engine == "html-director":
        if (proj_dir / "output_video.html").is_file():
            assemble_state = "done"
            assemble_detail = "已就绪 output_video.html（html-director）"
        else:
            assemble_state = "pending"
            assemble_detail = "缺少导演入口 output_video.html"
    else:
        comp_html = proj_dir / "composition" / "index.html"
        timing_js = proj_dir / "composition" / "timing.js"
        if comp_html.is_file() and timing_js.is_file():
            assemble_state = "done"
            assemble_detail = "已装配 composition/index.html 与 timing.js"
        elif comp_html.is_file():
            assemble_state = "pending"
            assemble_detail = "缺少 composition/timing.js，请执行 plan"
        else:
            assemble_state = "pending"
            assemble_detail = "尚未装配 composition/index.html"

    # 6. check
    if engine == "remotion":
        rc = _read_json_safe(proj_dir / "checks" / "remotion-check.json")
        tl = _read_json_safe(proj_dir / "checks" / "tokens-lint.json")
        if isinstance(rc, dict) and isinstance(tl, dict):
            rc_st, tl_st = rc.get("status"), tl.get("status")
            stale = [x for x in engine_registry.get("remotion").gate_checked(proj_dir, cfg) if x.startswith("STALE_CHECK:")]
            if rc_st == "fail" or tl_st == "fail":
                check_state = "failed"
                check_detail = f"检查未通过（remotion={rc_st}, tokens={tl_st}）"
            elif stale:
                check_state = "pending"
                check_detail = "工程已改动，质量检查需重跑"
            else:
                check_state = "done"
                check_detail = f"质量检查通过（remotion={rc_st}, tokens={tl_st}）"
        else:
            check_state = "pending"
            check_detail = "尚未执行质量检查"
    elif engine == "html-director":
        dc = _read_json_safe(proj_dir / "checks" / "director-check.json")
        if isinstance(dc, dict) and dc.get("status") in ("pass", "needs-review"):
            if (proj_dir / "output_video.html").is_file() and \
                    director_fingerprint_matches(proj_dir, (dc.get("metrics") or {}).get("fingerprint")):
                check_state = "done"
                check_detail = f"导演检查通过（{dc.get('status')}）"
            else:
                check_state = "pending"
                check_detail = "导演检查报告已过期，需重新检查"
        elif isinstance(dc, dict) and dc.get("status") == "fail":
            check_state = "failed"
            check_detail = "导演检查未通过"
        else:
            check_state = "pending"
            check_detail = "尚未执行质量检查"
    else:
        hf_rep = _read_json_safe(proj_dir / "checks" / "hf-check.result.json")
        tl_rep = _read_json_safe(proj_dir / "checks" / "tokens-lint.json")
        comp_dir = proj_dir / "composition"
        if isinstance(hf_rep, dict) and isinstance(tl_rep, dict):
            hf_st, tl_st = hf_rep.get("status"), tl_rep.get("status")
            if hf_st == "fail" or tl_st == "fail":
                check_state = "failed"
                check_detail = f"检查未通过（hf={hf_st}, tokens={tl_st}）"
            elif hf_st in ("pass", "needs-review") and tl_st in ("pass", "needs-review") and comp_dir.is_dir():
                cur_fp = composition_fingerprint(comp_dir)
                if (hf_rep.get("metrics") or {}).get("fingerprint") == cur_fp and (tl_rep.get("metrics") or {}).get("fingerprint") == cur_fp:
                    check_state = "done"
                    check_detail = f"质量检查通过（hf={hf_st}, tokens={tl_st}）"
                else:
                    check_state = "pending"
                    check_detail = "工程已改动，质量检查需重跑"
            else:
                check_state = "pending"
                check_detail = "尚未完成有效质量检查"
        else:
            check_state = "pending"
            check_detail = "尚未执行质量检查"

    # 7. render
    exports = cfg.get("exports") or (project_meta.scanned_exports(proj_dir) if cfg.get("inferred") else [])
    latest_export = exports[-1] if exports else None
    export_rel = latest_export.get("path") or latest_export.get("file") if isinstance(latest_export, dict) else None
    if export_rel and (proj_dir / export_rel).is_file():
        render_state = "done"
        render_detail = f"已导出 {latest_export.get('version', 'latest')}（{export_rel}）"
    else:
        render_state = "pending"
        render_detail = "尚未导出成片"

    steps = [
        {"key": "script", "label": "脚本文案", "state": script_state, "detail": script_detail},
        {"key": "audio", "label": "口播配音", "state": audio_state, "detail": audio_detail},
        {"key": "align", "label": "语音对齐", "state": align_state, "detail": align_detail},
        {"key": "storyboard", "label": "分镜草稿", "state": storyboard_state, "detail": storyboard_detail},
        {"key": "assemble", "label": "工程装配", "state": assemble_state, "detail": assemble_detail},
        {"key": "check", "label": "质量检查", "state": check_state, "detail": check_detail},
        {"key": "render", "label": "首版渲染", "state": render_state, "detail": render_detail},
    ]

    next_map = {
        "script": ("write_script", "录入或上传口播脚本"),
        "audio": ("prepare_audio", "上传真实配音或启用占位 TTS"),
        "align": ("align_audio", "执行语音时间戳对齐"),
        "storyboard": ("draft_storyboard", "自动生成或编辑分镜草稿"),
        "assemble": ("assemble", "准备导演入口 HTML" if engine == "html-director" else "装配合成工程"),
        "check": ("check", "运行质量检查门禁"),
        "render": ("render", "渲染导出首版成片"),
    }
    next_action, next_label = ("review", "首版已就绪，进入审片阶段")
    for st in steps:
        if st["state"] not in ("done", "optional"):
            next_action, next_label = next_map[st["key"]]
            break

    ready_for_first_cut = (not is_speech) or (script_state == "done")

    return {
        "projectId": pid,
        "status": status,
        "engine": engine,
        "timingDriver": driver,
        "audioPolicy": audio_policy,
        "steps": steps,
        "nextAction": next_action,
        "nextLabel": next_label,
        "readyForFirstCut": ready_for_first_cut,
    }


def _merge_segments_to_limit(segments: list[str], limit: int) -> list[str]:
    if len(segments) <= limit:
        return segments
    out: list[str] = []
    n = len(segments)
    for i in range(limit):
        s_idx = round(i * n / limit)
        e_idx = round((i + 1) * n / limit)
        chunk = " ".join(segments[s_idx:e_idx]).strip()
        if chunk:
            out.append(chunk)
    return out


def _split_script_segments(script_text: str, *, title: str, driver: str, max_scenes: int) -> list[str]:
    limit = max(1, int(max_scenes))
    text = script_text.strip()
    if not text:
        if driver != "speech":
            clean_title = (title or "项目主题").strip()
            acts = [
                f"开篇引题：{clean_title}",
                f"核心展开：{clean_title}关键脉络",
                f"总结落版：{clean_title}行动锚点",
            ]
            return acts[:limit]
        raise FirstCutError("SCRIPT_MISSING", "speech 模式缺少有效口播脚本 inputs/script.txt", 400)

    # 先按空行或换行分段
    blocks = [b.strip() for b in re.split(r"\n\s*\n+", text) if b.strip()]
    if len(blocks) < 2:
        blocks = [line.strip() for line in text.splitlines() if line.strip()]
    if len(blocks) < 2:
        sents = [s.strip() for s in SENTENCE_SPLIT_RE.split(text) if s.strip()]
        if len(sents) >= 2:
            blocks = sents
    if len(blocks) < limit:
        blocks = [part for b in blocks for part in _split_on_turn(b)]
    if len(blocks) > limit:
        blocks = _merge_segments_to_limit(blocks, limit)
    return blocks


def _split_on_turn(sentence: str) -> list[str]:
    """一句里有转折（却 / 但 / 然而…）时，从转折所在的分句处拆成两幕；两段都要有实际内容。"""
    pieces = re.split(r"(?<=[，,；;：:])", sentence)
    for i, piece in enumerate(pieces[1:], start=1):
        if any(w in piece for w in TURN_WORDS):
            head, tail = "".join(pieces[:i]).strip(), "".join(pieces[i:]).strip()
            if len(NON_TEXT_RE.sub("", head)) >= 4 and len(NON_TEXT_RE.sub("", tail)) >= 4:
                return [head.rstrip("，,；;：:"), tail]
            break
    return [sentence]


def _extract_ts_total_frames(ts: dict[str, Any], fps: float) -> tuple[int, int]:
    """返回 (目标总帧数, token 最大结束帧)。"""
    max_token_end = 0
    for key in ("tokens", "words"):
        arr = ts.get(key)
        if isinstance(arr, list):
            for item in arr:
                if not isinstance(item, dict):
                    continue
                if isinstance(item.get("endFrameExclusive"), int):
                    max_token_end = max(max_token_end, item["endFrameExclusive"])
                elif isinstance(item.get("end"), (int, float)):
                    max_token_end = max(max_token_end, math.ceil(float(item["end"]) * fps))

    max_seg_end = 0
    for key in ("segments", "sentences"):
        arr = ts.get(key)
        if isinstance(arr, list):
            for item in arr:
                if not isinstance(item, dict):
                    continue
                if isinstance(item.get("endFrameExclusive"), int):
                    max_seg_end = max(max_seg_end, item["endFrameExclusive"])
                elif isinstance(item.get("end"), (int, float)):
                    max_seg_end = max(max_seg_end, math.ceil(float(item["end"]) * fps))

    dur = ts.get("durationSec") if ts.get("durationSec") is not None else ts.get("audioDurationSec")
    dur_frames = 0
    if isinstance(dur, (int, float)) and not isinstance(dur, bool) and dur > 0:
        dur_frames = max(1, round(float(dur) * fps))

    total = max(dur_frames, max_token_end, max_seg_end)
    return total, max_token_end


def _allocate_proportional_ranges(segments: list[str], total_frames: int) -> list[tuple[int, int]]:
    """按段落字数比例切分 [0, total_frames) 左闭右开整数帧区间，保证首帧 0、零缺口、零重叠。"""
    n = len(segments)
    total = max(total_frames, n)
    weights = [max(1, len(NON_TEXT_RE.sub("", seg)) or len(seg.strip()) or 1) for seg in segments]
    total_w = sum(weights)

    ranges: list[tuple[int, int]] = []
    prev_end = 0
    cum_w = 0
    for idx, w in enumerate(weights):
        cum_w += w
        if idx == n - 1:
            end = total
        else:
            raw_end = round(total * cum_w / total_w)
            min_end = prev_end + 1
            max_end = total - (n - 1 - idx)
            end = max(min_end, min(max_end, raw_end))
        ranges.append((prev_end, end))
        prev_end = end
    return ranges


def _allocate_token_aligned_ranges(
    segments: list[str], tokens: list[Any], total_frames: int,
) -> list[tuple[int, int]] | None:
    """按对齐 token 切幕：第 i 幕从它第一个字的 startFrame 开始（首幕从 0 开始，末幕到 total_frames）。

    要求对齐文字与脚本逐字一致（强制对齐）；字数对不上、帧号缺失或切点不递增时返回 None，由调用方退回按比例切。
    """
    tok_lens: list[int] = []
    for tok in tokens:
        if not isinstance(tok, dict) or not isinstance(tok.get("startFrame"), int):
            return None
        tok_lens.append(len(NON_TEXT_RE.sub("", str(tok.get("text") or ""))))
    seg_lens = [len(NON_TEXT_RE.sub("", seg)) for seg in segments]
    if not tokens or sum(tok_lens) != sum(seg_lens) or 0 in seg_lens:
        return None

    starts = [0]
    char_pos, tidx, consumed = 0, 0, 0
    for seg_len in seg_lens[:-1]:
        char_pos += seg_len
        while tidx < len(tokens) and consumed < char_pos:   # 跳到累计字数到达本幕末尾的下一个 token
            consumed += tok_lens[tidx]
            tidx += 1
        if consumed != char_pos or tidx >= len(tokens):      # 幕边界落在一个多字 token 中间
            return None
        starts.append(int(tokens[tidx]["startFrame"]))
    if any(b <= a for a, b in zip(starts, starts[1:])) or starts[-1] >= total_frames:
        return None
    return list(zip(starts, starts[1:] + [total_frames]))


def _aspect_label(width: int, height: int) -> str:
    g = math.gcd(width, height) or 1
    return f"{width // g}:{height // g}"


def _check_tokens_vars_compatible(entry_path: Path, tokens_file: Path) -> bool:
    try:
        tokens = compile_tokens.load_tokens(tokens_file)
        css_text = compile_tokens.render_css(tokens)
    except Exception:
        return True
    target_vars = set(promote.VAR_DEF_RE.findall(css_text))
    html_src = entry_path.read_text(encoding="utf-8", errors="replace")
    required_vars = {var for var, fb in promote.VAR_USE_RE.findall(html_src) if not (fb and fb.strip())}
    return not bool(required_vars - target_vars)


def _select_compatible_recipes(
    root_p: Path,
    proj_dir: Path,
    cfg: dict[str, Any],
    aspect: str,
    prefer_recipes: list[str] | None,
) -> list[dict[str, Any]]:
    """筛选支持目标画幅且通过风格兼容性检查的配方候选。"""
    scenes_root = root_p / "scenes"
    if not scenes_root.is_dir():
        return []

    style_ref = str(cfg.get("styleRef") or "").strip()
    use_plate = (proj_dir / "style/plate.js").is_file() and not cfg.get("delivery", {}).get("alpha")
    has_resolved_style = bool(style_ref and promote.resolve_style_dir(root_p, style_ref) is not None)
    local_tokens = proj_dir / "style" / "tokens.json"
    resolved_tokens: Path | None = None
    if not has_resolved_style and (local_tokens.is_file() or cfg.get("tokensPath")):
        try:
            resolved_tokens = tokens_path(proj_dir, root=root_p)
        except ValueError:
            resolved_tokens = local_tokens if local_tokens.is_file() else None

    prefer_order = [str(r).split("@", 1)[0].strip() for r in (prefer_recipes or []) if str(r).strip()]
    candidates: list[tuple[int, int, str, dict[str, Any]]] = []

    for mf_path in sorted(scenes_root.glob("SCN-*/manifest.json")):
        manifest = _read_json_safe(mf_path)
        if not isinstance(manifest, dict):
            continue
        rid = str(manifest.get("id") or mf_path.parent.name)
        if rid == "SCN-style-plate" and (not use_plate or style_ref not in manifest.get("compatibleStyles", [])):
            continue
        ratios = manifest.get("aspectRatios") or []
        if ratios and aspect not in ratios:
            continue

        compat_rank = 0
        if has_resolved_style:
            cres = promote.check_recipe_compatibility(root_p, rid, style_ref)
            if any(i.get("code") == "STYLE_INCOMPATIBLE_VARS" or i.get("code") == "RECIPE_ENTRY_MISSING" for i in cres.issues):
                continue
            compat_rank = 0 if cres.metrics.get("verdict") == "compatible" else 1
        elif resolved_tokens is not None and resolved_tokens.is_file():
            entry_path = mf_path.parent / str(manifest.get("entry") or "scene.html")
            if not entry_path.is_file() or not _check_tokens_vars_compatible(entry_path, resolved_tokens):
                continue

        pref_rank = prefer_order.index(rid) if rid in prefer_order else len(prefer_order)
        candidates.append((pref_rank, compat_rank, rid, {"dir": mf_path.parent, "manifest": manifest}))

    candidates.sort(key=lambda item: (item[0], item[1], item[2]))
    if use_plate and not prefer_order:
        plates = [c[-1] for c in candidates if c[2] == "SCN-style-plate"]
        if plates:
            return plates
    return [item[3] for item in candidates]


def _load_short_base_params(recipe_dir: Path, manifest: dict[str, Any]) -> dict[str, Any]:
    ex_short = (manifest.get("examples") or {}).get("short")
    if isinstance(ex_short, dict):
        if isinstance(ex_short.get("params"), dict):
            return copy.deepcopy(ex_short["params"])
        return copy.deepcopy(ex_short)

    ex_file = recipe_dir / "examples" / "short.json"
    data = _read_json_safe(ex_file)
    if isinstance(data, dict):
        if isinstance(data.get("params"), dict):
            return copy.deepcopy(data["params"])
        return copy.deepcopy(data)
    return {}


def _fit_string(candidate: str, prop_schema: dict[str, Any], fallback: str) -> str:
    if "enum" in prop_schema:
        return fallback
    text = re.sub(r"\s+", " ", candidate).strip(" \t\r\n，。！？!?；;、：:")
    if not text:
        return fallback
    min_len = int(prop_schema.get("minLength") or 0)
    max_len = prop_schema.get("maxLength")
    if max_len is not None and len(text) > int(max_len):
        text = text[: int(max_len)].strip()
    if len(text) < min_len:
        return fallback
    return text


def _placeholder_for(prop_schema: dict[str, Any]) -> str:
    lo, hi = int(prop_schema.get("minLength") or 0), prop_schema.get("maxLength")
    for cand in (PLACEHOLDER, "待填", "待"):
        if len(cand) >= lo and (hi is None or len(cand) <= int(hi)):
            return cand
    return "待" * max(lo, 1)


class _ParamFiller:
    """按脚本分句依次填文字字段、按脚本数字填数值字段；不够就标占位。"""

    def __init__(self, seg_text: str, scene_id: str):
        self.clauses = [c.strip() for c in CLAUSE_SPLIT_RE.split(seg_text) if c.strip()] or [seg_text.strip()]
        self.numbers = [n.replace(" ", "") for n in NUMBER_RE.findall(seg_text)]
        self.used: set[int] = set()
        self.scene_id = scene_id
        self.placeholders: list[str] = []

    def clause(self, prop: dict[str, Any]) -> str:
        for i, c in enumerate(self.clauses):
            if i in self.used:
                continue
            fitted = _fit_string(c, prop, "")
            if fitted:
                self.used.add(i)
                return fitted
        return ""

    def fill(self, prop: dict[str, Any], base_val: Any, path: str) -> Any:
        key = path.rsplit(".", 1)[-1].split("[")[0]
        if "enum" in prop or "pattern" in prop:
            return base_val
        t = prop.get("type")
        if t == "string":
            if MEDIA_KEY_RE.match(key):
                return "" if int(prop.get("minLength") or 0) == 0 else base_val
            if VALUE_KEY_RE.search(key):
                for n in list(self.numbers):
                    fitted = _fit_string(n, prop, "")
                    if fitted:
                        self.numbers.remove(n)
                        return fitted
            else:
                text = self.clause(prop)
                if text:
                    return text
            self.placeholders.append(path)
            return _placeholder_for(prop)
        if t == "integer" and NUMERIC_CONTENT_KEY_RE.search(key):
            for n in list(self.numbers):
                digits = re.match(r"\d+", n)
                if digits:
                    self.numbers.remove(n)
                    return int(digits.group(0))
            self.placeholders.append(path)
            return base_val
        if t == "array" and isinstance(base_val, list):
            items = prop.get("items") or {}
            lo, hi = int(prop.get("minItems") or 1), int(prop.get("maxItems") or max(len(base_val), 1))
            if items.get("type") == "string":
                out = [x for x in (self.clause(items) for _ in range(hi)) if x]
                while len(out) < lo:
                    self.placeholders.append(f"{path}[{len(out)}]")
                    out.append(_placeholder_for(items))
                return out
            return [self.fill(items, v, f"{path}[{k}]") for k, v in enumerate(base_val[:hi])]
        if t == "object" and isinstance(base_val, dict):
            props = prop.get("properties") or {}
            return {k: (self.fill(props[k], v, f"{path}.{k}") if k in props else v) for k, v in base_val.items()}
        return base_val


def _build_scene_params(
    recipe_info: dict[str, Any],
    seg_text: str,
    scene_id: str,
) -> tuple[dict[str, Any], list[str]]:
    """返回 (参数, 需要导演补写的占位字段)。配方示例只借结构，不借文案（A7 卡点 K2）。"""
    manifest = recipe_info["manifest"]
    if manifest.get("id") == "SCN-style-plate":
        from tools import style_plates
        return style_plates.params(seg_text), []
    schema = manifest.get("paramsSchema") or {}
    props = schema.get("properties") or {}
    base = _load_short_base_params(recipe_info["dir"], manifest)

    title_key = next((k for k in TITLE_PARAM_KEYS if k in base and props.get(k, {}).get("type") == "string"), None)
    sub_key = next((k for k in SUBNOTE_PARAM_KEYS if k in base and props.get(k, {}).get("type") == "string"), None)
    order = [k for k in (title_key, sub_key) if k] + [k for k in props if k in base and k not in (title_key, sub_key)]

    filler = _ParamFiller(seg_text, scene_id)
    params = {k: filler.fill(props[k], base[k], f"{scene_id}.params.{k}") for k in order}
    params |= {k: v for k, v in base.items() if k not in params}

    errs = _recipe.validate_params(params, schema, prefix=f"{scene_id}.params")
    if errs:
        raise FirstCutError(
            "RECIPE_PARAM_INVALID",
            f"配方 {manifest.get('id')} 由脚本生成的参数不合规：{'; '.join(errs)}",
            400,
            errs,
        )
    return params, filler.placeholders


def _extract_concise_title(seg_text: str, idx: int) -> str:
    clauses = [c.strip() for c in CLAUSE_SPLIT_RE.split(seg_text) if c.strip()]
    head = clauses[0] if clauses else seg_text.strip()
    if len(head) > 16:
        head = head[:16].rstrip()
    return head or f"第 {idx} 幕"


def _find_anchor_cue(
    tokens: list[dict[str, Any]],
    start_f: int,
    end_f: int,
    scene_idx: int,
) -> list[dict[str, Any]]:
    for tidx, tok in enumerate(tokens):
        sf = tok.get("startFrame")
        txt = tok.get("text")
        if isinstance(sf, int) and start_f <= sf < end_f and isinstance(txt, str) and txt:
            return [{
                "name": f"sc{scene_idx:02d}-enter",
                "frame": sf,
                "anchor": {"token": tidx, "edge": "start", "text": txt},
            }]
    return []


def draft_storyboard_from_script(
    root: Path | str,
    project_id: str,
    *,
    max_scenes: int = 6,
    overwrite: bool = False,
    prefer_recipes: list[str] | None = None,
    write: bool = True,
) -> dict[str, Any]:
    """由脚本文案与（可选）语音时间戳自动生成并校验 plan/storyboard.json。"""
    root_p, pid, proj_dir = _resolve_project_dir(Path(root), project_id)
    cfg = _load_project_cfg(proj_dir, pid)

    sb_path = proj_dir / "plan" / "storyboard.json"
    if write and not overwrite and sb_path.is_file():
        existing = _read_json_safe(sb_path)
        if isinstance(existing, dict) and isinstance(existing.get("scenes"), list) and len(existing["scenes"]) > 0:
            raise FirstCutError(
                "STORYBOARD_EXISTS",
                "plan/storyboard.json 已存在非空分镜，传入 overwrite=True 才允许覆盖",
                409,
            )

    engine = str(cfg.get("engine") or "hyperframes")
    driver = str(cfg.get("timingDriver") or "speech")
    delivery = cfg.get("delivery") or {}
    width = int(delivery.get("width") or 1080)
    height = int(delivery.get("height") or 1920)
    fps_raw = delivery.get("fps") or 30

    _, script_text = _find_script_file(proj_dir)
    segments = _split_script_segments(
        script_text,
        title=str(cfg.get("title") or pid),
        driver=driver,
        max_scenes=max_scenes,
    )

    ts_path = proj_dir / "plan" / "audio-timestamps.json"
    ts_data = _read_json_safe(ts_path)
    used_ts = _matches_inputs(ts_data, _resolve_audio_track(proj_dir, cfg)[0], script_text, ts_path)
    warnings: list[str] = []

    if used_ts and isinstance(ts_data, dict):
        ts_fps = ts_data.get("fps")
        if isinstance(ts_fps, (int, float)) and not isinstance(ts_fps, bool) and ts_fps > 0:
            fps_num = int(ts_fps) if float(ts_fps).is_integer() else float(ts_fps)
        else:
            fps_num = int(fps_raw) if float(fps_raw).is_integer() else float(fps_raw)
        total_audio_frames, max_token_end = _extract_ts_total_frames(ts_data, float(fps_num))
        if total_audio_frames <= 0:
            used_ts = False
            ranges = []
        else:
            tok_arr = ts_data.get("tokens") if isinstance(ts_data.get("tokens"), list) else []
            ranges = _allocate_token_aligned_ranges(segments, tok_arr, total_audio_frames) or []
            if not ranges:
                ranges = _allocate_proportional_ranges(segments, total_audio_frames)
                warnings.append("对齐文字与脚本对不上，幕切点按字数比例估算，可能落在句子中间，请核对")
    else:
        fps_num = int(fps_raw) if float(fps_raw).is_integer() else float(fps_raw)
        max_token_end = 0
        ranges = []

    if not used_ts:
        cur = 0
        for seg in segments:
            chars = len(re.sub(r"\s+", "", seg))
            dur_f = max(75, round(chars / 4.5 * float(fps_num)))
            ranges.append((cur, cur + dur_f))
            cur += dur_f

    total_frames = ranges[-1][1] if ranges else 0

    aspect = _aspect_label(width, height)
    recipes: list[dict[str, Any]] = []
    if engine_registry.get(engine).supports.get("recipes"):
        recipes = _select_compatible_recipes(root_p, proj_dir, cfg, aspect, prefer_recipes)
        if not recipes:
            warnings.append(f"未找到适配画幅 {aspect} 与当前风格的配方，已生成纯时间轴分镜")

    tokens_list = ts_data.get("tokens") if (used_ts and isinstance(ts_data, dict) and isinstance(ts_data.get("tokens"), list)) else []
    scenes: list[dict[str, Any]] = []
    for idx, (seg_text, (s_f, e_f)) in enumerate(zip(segments, ranges), start=1):
        sc_id = f"SC{idx:02d}"
        sh_id = f"S{idx:03d}"
        title = _extract_concise_title(seg_text, idx)

        cues = _find_anchor_cue(tokens_list, s_f, e_f, idx) if (driver == "speech" and tokens_list) else []
        shot_obj: dict[str, Any] = {
            "shotId": sh_id,
            "startFrame": int(s_f),
            "endFrameExclusive": int(e_f),
            "purpose": f"第 {idx} 幕：{title}",
            "displayText": title,
            "cues": cues,
        }
        if script_text:
            shot_obj["scriptText"] = seg_text
            shot_obj["subtitle"] = seg_text

        scene_obj: dict[str, Any] = {
            "sceneId": sc_id,
            "title": title,
            "intensity": "high" if idx in (1, len(segments)) else "medium",
            "shots": [shot_obj],
        }
        if recipes:
            # 轮换保证多样性；但优先选脚本内容填得满的配方（占位最少），避免硬塞文字字段多的配方
            # 有能用脚本填满的配方就在其中按语义挑；都填不满（反正要导演补写）就挑语义最贴切的
            rotated = recipes[(idx - 1) % len(recipes):] + recipes[:(idx - 1) % len(recipes)]
            terms = brief_tool.query_terms(seg_text)
            options = []
            for order, cand in enumerate(rotated):
                try:
                    cand_params, cand_holes = _build_scene_params(cand, seg_text, sc_id)
                except FirstCutError:
                    continue
                mf_c = cand["manifest"]
                sem = brief_tool._hits(terms, mf_c.get("id"), " ".join(mf_c.get("semanticTags") or []))
                options.append((bool(cand_holes), -sem, len(cand_holes), order, cand, cand_params, cand_holes))
            if not options:
                raise FirstCutError("RECIPE_PARAM_INVALID", f"{sc_id} 没有能由脚本生成合规参数的配方", 400)
            if not any(o[0] is False for o in options):
                options.sort(key=lambda o: (o[1], o[2], o[3]))
            else:
                options.sort(key=lambda o: (o[0], o[1], o[3]))
            *_, chosen, params, holes = options[0]
            mf = chosen["manifest"]
            scene_obj["recipeRef"] = f"{mf['id']}@{mf['version']}"
            scene_obj["params"] = params
            if holes:
                warnings.append(f"PARAM_PLACEHOLDER：{sc_id} 有 {len(holes)} 个配方参数脚本里没有对应内容，"
                                f"已标「{PLACEHOLDER}」，须导演补写后再渲染（{', '.join(h.split('.params.')[-1] for h in holes)}）")

        scenes.append(scene_obj)

    sb: dict[str, Any] = {
        "projectId": pid,
        "fps": fps_num,
        "timingDriver": driver,
        "audioOffsetFrames": 0,
        "scenes": scenes,
    }
    if driver == "speech":
        sb["timestampsRef"] = "plan/audio-timestamps.json"
        sb["timingSource"] = "audio-aligned" if used_ts else "script-estimated"
        tail_frames = total_frames - max_token_end
        if used_ts and max_token_end > 0 and tail_frames > round(1.5 * float(fps_num)):
            sb["endHold"] = {"frames": int(tail_frames), "reason": "覆盖音频尾音并自然落版"}
    elif driver == "music":
        bpm = 120
        step = max(1, round(float(fps_num) * 60 / bpm))
        sb["bpm"] = bpm
        sb["beats"] = [
            {"frame": f, "kind": "bar" if (bi % 4 == 0) else "beat", "bar": (bi // 4) + 1, "beat": (bi % 4) + 1}
            for bi, f in enumerate(range(0, total_frames, step))
        ]

    if write:
        sb_path.parent.mkdir(parents=True, exist_ok=True)
        sb_path.write_text(json.dumps(sb, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    return {
        "ok": True,
        "projectId": pid,
        "written": write,
        "sceneCount": len(scenes),
        "shotCount": sum(len(sc["shots"]) for sc in scenes),
        "totalFrames": total_frames,
        "usedAudioTimestamps": used_ts,
        "warnings": warnings,
        "storyboard": sb,
    }


def _step_has_blocking(step_res: Result) -> bool:
    return (
        step_res.status in ("blocked", "fail")
        or step_res.final_status() in ("blocked", "fail")
        or any(i.get("severity") == "blocking" for i in step_res.issues)
    )


def _merge_step(
    agg: Result,
    step_name: str,
    step_res: Result,
    *,
    fail_next_action: str,
) -> bool:
    """将子步骤输出并入总 Result；若存在阻断问题则置状态并返回 True。"""
    agg.metrics.setdefault("executedSteps", []).append(step_name)
    agg.issues.extend(step_res.issues)
    agg.checks.extend(step_res.checks)
    for art in step_res.artifacts:
        if art not in agg.artifacts:
            agg.artifacts.append(art)
    if _step_has_blocking(step_res):
        agg.status = "blocked" if (step_res.status == "blocked" or step_res.final_status() == "blocked") else "fail"
        agg.nextAction = step_res.nextAction or fail_next_action
        return True
    return False


def run_first_cut(
    root: Path | str,
    project_id: str,
    *,
    auto_tts: bool = False,
    align_engine: str = "funasr",
    auto_draft: bool = False,
    overwrite_storyboard: bool = False,
    stop_after: str = "render",
    changes: str = "S6-W2 首版自动出片",
    log_cb: Callable[[str], None] | None = None,
) -> Result:
    """按门禁顺序执行从脚本到首版的完整出片流程。"""
    from tools import studio  # 延迟导入避免与 studio.py 循环依赖

    res = Result(tool="first_cut")
    res.metrics["executedSteps"] = []

    def _log(msg: str) -> None:
        if log_cb is not None:
            log_cb(msg)

    if stop_after not in VALID_STOP_AFTER:
        res.status = "fail"
        res.add_issue("INVALID_PARAM", f"stop_after 须为 {VALID_STOP_AFTER} 之一：{stop_after!r}")
        res.nextAction = f"将 stop_after 设为 {VALID_STOP_AFTER} 之一"
        return res

    try:
        root_p, pid, proj_dir = _resolve_project_dir(Path(root), project_id)
    except FirstCutError as exc:
        res.status = "blocked"
        res.add_issue("PROJECT_MISSING" if exc.code == "PROJECT_NOT_FOUND" else exc.code, exc.message, location=str(root))
        res.nextAction = "请先创建目标项目目录与 project.json"
        return res

    pj_path = proj_dir / "project.json"
    if not pj_path.is_file():
        res.status = "blocked"
        res.add_issue("PROJECT_MISSING", f"缺少 {pj_path}", location=str(proj_dir))
        res.nextAction = "请先通过 studio.py init 初始化项目"
        return res

    cfg = _load_project_cfg(proj_dir, pid)
    engine = str(cfg.get("engine") or "hyperframes")
    driver = str(cfg.get("timingDriver") or "speech")
    delivery = cfg.get("delivery") or {}
    audio_policy = str(delivery.get("audio") or ("required" if driver == "speech" else "none"))
    fps = int(delivery.get("fps") or 30)

    # 1. 口播模式校验脚本与配音门禁
    script_path, script_text = _find_script_file(proj_dir)
    if driver == "speech" and script_path is None:
        res.status = "blocked"
        res.add_issue("SCRIPT_MISSING", "speech 模式缺少有效口播脚本 inputs/script.txt", location=str(proj_dir / "inputs"))
        res.nextAction = "编写 inputs/script.txt 后重试"
        return res

    audio_path, audio_kind = _resolve_audio_track(proj_dir, cfg)
    if driver == "speech" and audio_policy != "none":
        # S13-P2：用户上传的原始录音先派生响度归一版并与脚本核对，原件不改；对不上就停下，不强行对齐
        if audio_kind == "uploaded" and audio_path is not None and audio_path.parent == proj_dir / "inputs" \
                and audio_path.name != voice_prepare.NORM_NAME and audio_path.stem.startswith("voice"):
            _log(f"正在为上传配音生成响度归一版并核对脚本：{audio_path.name}...")
            prep = voice_prepare.prepare(proj_dir)
            if _merge_step(res, "voice_prepare", prep, fail_next_action="核对录音与脚本是否一致，改脚本或重录后重试"):
                return res
            audio_path = voice_prepare.fresh_norm(proj_dir, audio_path) or audio_path
        if audio_path is None:
            if not auto_tts:
                res.status = "blocked"
                res.add_issue(
                    "AUDIO_MISSING",
                    "speech 模式缺少配音音轨（未找到 inputs/voice.* 或 inputs/voice-tts.*），且未开启 auto_tts",
                    location=str(proj_dir / "inputs"),
                )
                res.nextAction = "上传 inputs/voice.* 或传入 auto_tts=True 生成占位配音"
                return res
            tts_out = proj_dir / "inputs" / "voice-tts.wav"
            use_local = tts_local.installed().get(tts_local.DEFAULT_ENGINE, False)
            step = "tts_local" if use_local else "tts_preview"
            _log(f"正在生成{'本机 AI' if use_local else '占位'}配音 inputs/voice-tts.wav...")
            try:
                if use_local:  # S13-P2：本机中文 TTS 已安装时优先，否则退回 macOS say 占位
                    tts_res = tts_local.synthesize(proj_dir)
                else:
                    tts_res = tts_preview.make_voice(script_path, tts_out, voice="Tingting", rate=200)
            except Exception as exc:
                res.status = "blocked"
                res.add_issue("TTS_FAILED", f"配音生成失败：{exc}", location=str(tts_out))
                res.nextAction = "检查本机 TTS / say / ffmpeg 环境或直接上传 inputs/voice.* 配音"
                return res
            if _merge_step(res, step, tts_res, fail_next_action="修复 TTS 环境或上传真实配音"):
                return res
            if not tts_out.is_file():
                res.status = "blocked"
                res.add_issue("AUDIO_MISSING", "TTS 未产出 inputs/voice-tts.wav", location=str(tts_out))
                res.nextAction = "检查 TTS 输出路径或上传真实配音"
                return res
            audio_path = tts_out
            if "inputs/voice-tts.wav" not in res.artifacts:
                res.artifacts.append("inputs/voice-tts.wav")

        # 2. 缺时间戳时优先用真实音轨（否则 voice-tts.wav）运行 align_audio
        ts_path = proj_dir / "plan" / "audio-timestamps.json"
        if not _matches_inputs(_read_json_safe(ts_path), audio_path, script_text, ts_path):
            if audio_path is None:
                res.status = "blocked"
                res.add_issue("AUDIO_MISSING", "缺少可用于对齐的音频文件", location=str(proj_dir / "inputs"))
                res.nextAction = "上传 inputs/voice.* 或开启 auto_tts"
                return res
            _log(f"正在运行语音对齐 ({align_engine})：{audio_path.name}...")
            buf = io.StringIO()
            try:
                with contextlib.redirect_stdout(buf):
                    rc = align_audio.main([
                        "--audio", str(audio_path),
                        "--script", str(script_path),
                        "--fps", str(fps),
                        "--engine", align_engine,
                        "--out", str(ts_path),
                        "--project", str(proj_dir),
                    ])
            except Exception as exc:
                res.status = "blocked"
                res.add_issue("ALIGN_FAILED", f"语音对齐异常：{exc}", location=str(ts_path))
                res.nextAction = "检查对齐引擎可用性后重试"
                return res

            res.metrics["executedSteps"].append("align_audio")
            align_payload = None
            raw_out = buf.getvalue().strip()
            if raw_out:
                try:
                    align_payload = json.loads(raw_out)
                except json.JSONDecodeError:
                    align_payload = None
            if isinstance(align_payload, dict):
                res.issues.extend(align_payload.get("issues") or [])
                for c in align_payload.get("checks") or []:
                    res.add_check(Check(c["name"], c["state"], c.get("value"), c.get("detail")))
            if rc != 0 or not _has_valid_timestamps(_read_json_safe(ts_path)):
                res.status = "blocked" if rc == 2 else "fail"
                if not any(i.get("severity") == "blocking" for i in res.issues):
                    res.add_issue("ALIGN_FAILED", "align_audio 未生成有效时间戳", location=str(ts_path))
                res.nextAction = (align_payload or {}).get("nextAction") or "修复或切换对齐引擎后重试"
                return res
            if "plan/audio-timestamps.json" not in res.artifacts:
                res.artifacts.append("plan/audio-timestamps.json")

    # 3. 缺分镜或 auto_draft=True 时生成分镜
    sb_path = proj_dir / "plan" / "storyboard.json"
    sb_data = _read_json_safe(sb_path)
    has_sb = isinstance(sb_data, dict) and isinstance(sb_data.get("scenes"), list) and len(sb_data["scenes"]) > 0
    draft_info: dict[str, Any] | None = None
    if (not has_sb) or auto_draft:
        _log("正在由脚本自动草拟分镜 plan/storyboard.json...")
        try:
            draft_info = draft_storyboard_from_script(
                root_p,
                pid,
                overwrite=overwrite_storyboard,
                write=True,
            )
        except FirstCutError as exc:
            res.status = "blocked" if exc.status in (404, 409) else "fail"
            res.add_issue(exc.code, exc.message, location=str(sb_path))
            res.nextAction = "传入 overwrite_storyboard=True 覆盖分镜，或手工编辑后关闭 auto_draft"
            return res
        res.metrics["executedSteps"].append("draft_storyboard")
        res.metrics["draftSummary"] = {
            "sceneCount": draft_info["sceneCount"],
            "shotCount": draft_info["shotCount"],
            "totalFrames": draft_info["totalFrames"],
            "usedAudioTimestamps": draft_info["usedAudioTimestamps"],
        }
        for w in draft_info.get("warnings") or []:
            res.add_issue("DRAFT_WARNING", w, severity="warning", location=str(sb_path))
        if "plan/storyboard.json" not in res.artifacts:
            res.artifacts.append("plan/storyboard.json")

    # 若项目已进入更后主线状态（且未 approved）但需重跑首版，先通过 revising 旁路保证状态机审计完整
    cur_status = str(_load_project_cfg(proj_dir, pid).get("status") or "created")
    if cur_status == "approved":
        res.status = "blocked"
        res.add_issue("PROJECT_APPROVED", "项目已签收批准（approved），禁止通过 first-cut 覆盖", location=str(pj_path))
        res.nextAction = "请先创建新项目或基于副本推进"
        return res
    if cur_status in ps.ORDER and ps.ORDER.index(cur_status) > ps.ORDER.index("planned"):
        adv = ps.advance(proj_dir, "revising", note=changes)
        if _step_has_blocking(adv):
            res.issues.extend(adv.issues)
            res.status = "blocked"
            res.nextAction = adv.nextAction or "回退项目状态失败"
            return res

    # 4. plan
    _log("正在规划时间轴与生成 timing.js...")
    r_plan = studio.plan_project(proj_dir, rebase=(driver == "speech"))
    if _merge_step(res, "plan", r_plan, fail_next_action="修正 storyboard 时间轴或对齐锚点后重试"):
        return res
    holes = [w for w in (draft_info or {}).get("warnings") or [] if w.startswith("PARAM_PLACEHOLDER")]
    if holes:  # S11-T2.1：草拟分镜留了占位，装配会阻断；停在 plan，交给导演补写
        res.status = "needs-review"
        res.metrics["finalStatus"] = _load_project_cfg(proj_dir, pid).get("status")
        res.metrics["placeholderScenes"] = len(holes)
        res.nextAction = ("分镜里有「〔待填〕」参数（见 DRAFT_WARNING）：用 project.save_storyboard 补写后，"
                          "以 autoDraft=false 再跑 project.first_cut（或 assemble → check）")
        return res
    if stop_after == "plan":
        res.metrics["finalStatus"] = _load_project_cfg(proj_dir, pid).get("status")
        res.nextAction = "已完成到 plan 阶段"
        return res

    # 5. assemble（仅需要装配的引擎）
    if engine_registry.get(engine).supports.get("assemble"):
        _log(f"正在装配 {engine_registry.get(engine).label} 工程...")
        r_asm = studio.assemble_cmd(proj_dir, root=root_p)
        if _merge_step(res, "assemble", r_asm, fail_next_action="修正配方兼容性、参数或 tokens 后重试"):
            return res
    if stop_after == "assemble":
        res.metrics["finalStatus"] = _load_project_cfg(proj_dir, pid).get("status")
        res.nextAction = "已完成到 assemble 阶段"
        return res

    # 6. preview
    _log("正在生成关键帧预览快照...")
    r_prev = studio.preview_project(proj_dir)
    if _merge_step(res, "preview", r_prev, fail_next_action="检查预览快照生成条件后重试"):
        return res
    if stop_after == "preview":
        res.metrics["finalStatus"] = _load_project_cfg(proj_dir, pid).get("status")
        res.nextAction = "已完成到 preview 阶段"
        return res

    # 7. check
    _log("正在运行质量检查门禁...")
    r_chk = studio.check_project(proj_dir, root=root_p)
    if _merge_step(res, "check", r_chk, fail_next_action="修复质量检查阻断项后重试"):
        return res
    if stop_after == "check":
        res.metrics["finalStatus"] = _load_project_cfg(proj_dir, pid).get("status")
        res.nextAction = "已完成到 check 阶段"
        return res

    # 8. render
    _log("正在渲染首版成片并执行终检...")
    r_rnd = studio.render_project(proj_dir, changes=changes)
    if _merge_step(res, "render", r_rnd, fail_next_action="排查渲染或成片终检失败原因后重试"):
        return res

    final_cfg = _load_project_cfg(proj_dir, pid)
    exports = final_cfg.get("exports") or []
    res.metrics["finalStatus"] = final_cfg.get("status")
    if exports:
        res.metrics["latestExport"] = exports[-1].get("version")
        res.metrics["exportPath"] = exports[-1].get("path")
    res.add_check(Check("first_cut", "pass", res.metrics.get("latestExport") or res.metrics["finalStatus"], "首版自动化流程完成"))
    res.nextAction = r_rnd.nextAction or "首版出片完成，进入审片阶段"
    return res


def _resolve_cli_project(project_arg: str, root_arg: str | None) -> tuple[Path, str, Path]:
    p = Path(project_arg)
    if root_arg is not None:
        root_p = Path(root_arg).resolve()
        pid = p.name if p.parent.name == "projects" or "/" in project_arg or "\\" in project_arg else project_arg
        return root_p, pid, root_p / "projects" / pid

    p_abs = p.resolve() if p.exists() else (ROOT / p).resolve()
    if p_abs.is_dir() and p_abs.parent.name == "projects":
        return p_abs.parent.parent, p_abs.name, p_abs
    if (ROOT / "projects" / project_arg).is_dir():
        return ROOT, project_arg, ROOT / "projects" / project_arg
    if p.parent.name == "projects":
        return p_abs.parent.parent, p_abs.name, p_abs
    return ROOT, p.name, ROOT / "projects" / p.name


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    for name in ("status", "draft", "run"):
        sp = sub.add_parser(name)
        sp.add_argument("--project", required=True)
        sp.add_argument("--root", default=None)
        if name == "draft":
            sp.add_argument("--max-scenes", type=int, default=6)
            sp.add_argument("--overwrite", action="store_true")
            sp.add_argument("--prefer-recipe", action="append", dest="prefer_recipes", default=None)
            sp.add_argument("--dry-run", action="store_true")
        elif name == "run":
            sp.add_argument("--auto-tts", action="store_true")
            sp.add_argument("--align-engine", default="funasr", choices=["funasr", "whisperx", "hf-transcribe"])
            sp.add_argument("--auto-draft", action="store_true")
            sp.add_argument("--overwrite-storyboard", action="store_true")
            sp.add_argument("--stop-after", default="render", choices=list(VALID_STOP_AFTER))
            sp.add_argument("--changes", default="S6-W2 首版自动出片")

    a = ap.parse_args(argv)
    root_p, pid, proj_dir = _resolve_cli_project(a.project, a.root)
    if a.cmd == "status":
        print(json.dumps(get_project_pipeline_status(root_p, pid), ensure_ascii=False, indent=2))
        return 0
    if a.cmd == "draft":
        out = draft_storyboard_from_script(
            root_p,
            pid,
            max_scenes=a.max_scenes,
            overwrite=a.overwrite,
            prefer_recipes=a.prefer_recipes,
            write=not a.dry_run,
        )
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0
    res = run_first_cut(
        root_p,
        pid,
        auto_tts=a.auto_tts,
        align_engine=a.align_engine,
        auto_draft=a.auto_draft,
        overwrite_storyboard=a.overwrite_storyboard,
        stop_after=a.stop_after,
        changes=a.changes,
    )
    return res.emit(proj_dir if proj_dir.is_dir() else None)


if __name__ == "__main__":
    sys.exit(main())
