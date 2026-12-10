"""S13-P2-T2/T3：配音来源区分（AI 合成 / 占位 / 真人）与用户配音一步到位（派生归一、原件不改、指纹失效）。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import voice_prepare as vp

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="需要 ffmpeg")


def _tone(path: Path, *, sec: float = 1.0, vol: float = 0.05) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"sine=frequency=300:duration={sec}:sample_rate=44100",
                    "-af", f"volume={vol}", str(path)], check=True)
    return path


def _proj(tmp_path: Path) -> Path:
    p = tmp_path / "PROJ-VOICE"
    (p / "inputs").mkdir(parents=True)
    (p / "inputs" / "script.txt").write_text("测试脚本。", encoding="utf-8")
    return p


def test_classify_excludes_tts_and_norm(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    for n in ("voice-norm.wav", "voice.m4a", "voice-tts.wav", "voice-tts.json"):
        (p / "inputs" / n).write_bytes(b"x")
    up, tts = vp.classify(p)
    assert [f.name for f in up] == ["voice.m4a"]
    assert [f.name for f in tts] == ["voice-tts.wav"]


def test_prepare_normalizes_derived_copy_and_keeps_original(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    src = _tone(p / "inputs" / "voice.wav", sec=2.0)
    before = src.read_bytes()
    res = vp.prepare(p, check_content=False)
    assert not [i for i in res.issues if i["severity"] == "blocking"], res.issues
    assert src.read_bytes() == before  # 原件一字节不改
    norm = p / "inputs" / "voice-norm.wav"
    meta = json.loads((p / "inputs" / "voice-norm.json").read_text(encoding="utf-8"))
    assert norm.is_file() and meta["source"] == "inputs/voice.wav"
    assert meta["sourceSha256"] == vp.sha256(src)
    assert abs(meta["lufsAfter"] - (-16)) <= 1.0
    assert vp.fresh_norm(p, src) == norm


def test_norm_goes_stale_when_user_replaces_recording(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    src = _tone(p / "inputs" / "voice.wav", sec=1.0)
    vp.prepare(p, check_content=False)
    _tone(src, sec=1.5, vol=0.2)  # 用户换了录音
    assert vp.fresh_norm(p, src) is None
    path, kind = vp.pick_uploaded(p)
    assert path == src and kind == "uploaded"


def test_pick_uploaded_prefers_fresh_norm(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    src = _tone(p / "inputs" / "voice.wav")
    assert vp.pick_uploaded(p) == (src, "uploaded")
    vp.prepare(p, check_content=False)
    assert vp.pick_uploaded(p) == (p / "inputs" / "voice-norm.wav", "uploaded")


def test_prepare_without_upload_is_blocked(tmp_path: Path) -> None:
    res = vp.prepare(_proj(tmp_path), check_content=False)
    assert [i["code"] for i in res.issues] == ["VOICE_MISSING"]


def test_content_mismatch_blocks(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    p = _proj(tmp_path)
    (p / "inputs" / "script.txt").write_text("一笔跨境服务费要付出去。差别不在税率，而在证据链。", encoding="utf-8")
    _tone(p / "inputs" / "voice.wav")
    monkeypatch.setattr(vp, "asr_text", lambda f: "今天天气很好我们去公园散步吧")
    res = vp.prepare(p)
    codes = [i["code"] for i in res.issues]
    assert codes == ["SCRIPT_MISMATCH"]
    assert res.metrics["cer"] > vp.MISMATCH_CER
    assert res.metrics["diffs"]  # 列出差异片段


def test_content_match_passes(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    p = _proj(tmp_path)
    (p / "inputs" / "script.txt").write_text("一笔跨境服务费要付出去。", encoding="utf-8")
    _tone(p / "inputs" / "voice.wav")
    monkeypatch.setattr(vp, "asr_text", lambda f: "一笔跨境服务费要付出去")
    res = vp.prepare(p)
    assert not res.issues
    assert {c["name"]: c["state"] for c in res.to_dict()["checks"]}["content-match"] == "pass"


def test_voice_kind_for_tts_meta(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    (p / "inputs" / "voice-tts.wav").write_bytes(b"x")
    assert vp.tts_kind(p) == "tts-preview"
    (p / "inputs" / "voice-tts.json").write_text(json.dumps({"engine": "qwen3-tts", "voice": "Serena"}), encoding="utf-8")
    assert vp.tts_kind(p) == "tts-local"


@pytest.mark.skipif(shutil.which("say") is None, reason="需要 macOS say")
def test_say_placeholder_drops_stale_local_meta(tmp_path: Path) -> None:
    from tools import tts_preview
    p = _proj(tmp_path)
    (p / "inputs" / "voice-tts.json").write_text(json.dumps({"engine": "qwen3-tts"}), encoding="utf-8")
    tts_preview.make_voice(p / "inputs" / "script.txt", p / "inputs" / "voice-tts.wav", "Tingting", 200)
    assert not (p / "inputs" / "voice-tts.json").exists()
    assert vp.tts_kind(p) == "tts-preview"


def test_describe_voice_for_delivery(tmp_path: Path) -> None:
    p = _proj(tmp_path)
    assert vp.describe_voice(p) == (None, None)
    (p / "inputs" / "voice-tts.wav").write_bytes(b"x")
    line, limit = vp.describe_voice(p)
    assert "占位" in line and "须替换" in limit
    (p / "inputs" / "voice-tts.json").write_text(json.dumps(
        {"engine": "qwen3-tts", "voice": "Serena", "model": "Qwen/Qwen3-TTS@abc", "license": "Apache-2.0"}), encoding="utf-8")
    line, limit = vp.describe_voice(p)
    assert line.startswith("AI 合成配音") and "Serena" in line and "Apache-2.0" in line and limit is None
    _tone(p / "inputs" / "voice.wav")
    line, limit = vp.describe_voice(p)
    assert line.startswith("真人配音") and limit is None
