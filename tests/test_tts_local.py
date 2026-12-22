"""S13-P2-T1：本机 TTS 合成流水线的纯函数部分（不依赖模型）。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import tts_local as tl


def test_split_script_sentences_and_paragraphs() -> None:
    text = "第一步看合同，金额要一致。第二步看实质！\n\n同一笔钱，三天付出？差别在证据链"
    rows = tl.split_script(text)
    assert [r["text"] for r in rows] == ["第一步看合同，金额要一致。", "第二步看实质！", "同一笔钱，三天付出？", "差别在证据链"]
    assert [r["paragraphEnd"] for r in rows] == [False, True, False, True]


def test_split_script_rejects_empty() -> None:
    with pytest.raises(tl.TTSError) as e:
        tl.split_script(" \n \n")
    assert e.value.code == "SCRIPT_EMPTY"


def test_apply_pronounce_longest_first_and_reports_hits() -> None:
    table = {"USD": "美元", "US": "美国", "3天": "三天"}
    spoken, hits = tl.apply_pronounce("付 USD 1 万，3天到账；US 客户", table)
    assert spoken == "付 美元 1 万，三天到账；美国 客户"
    assert hits == ["USD", "3天", "US"]
    assert tl.apply_pronounce("无替换", {}) == ("无替换", [])


def test_load_pronounce_validates(tmp_path: Path) -> None:
    assert tl.load_pronounce(tmp_path) == {}
    f = tmp_path / "inputs" / "pronounce.json"
    f.parent.mkdir()
    f.write_text(json.dumps({"USD": "美元"}), encoding="utf-8")
    assert tl.load_pronounce(tmp_path) == {"USD": "美元"}
    f.write_text(json.dumps({"USD": 1}), encoding="utf-8")
    with pytest.raises(tl.TTSError) as e:
        tl.load_pronounce(tmp_path)
    assert e.value.code == "PRONOUNCE_INVALID"


@pytest.mark.parametrize("measured,target,expect", [
    (4.5, 4.5, 1.0),       # 已达标
    (4.0, 4.5, 1.125),     # 偏慢 → 加速
    (3.0, 4.5, 1.15),      # 过慢 → 夹到上限
    (6.0, 4.5, 0.85),      # 过快 → 夹到下限
    (4.47, 4.5, 1.0),      # 差距 < 2% 不动，避免无谓重采样
])
def test_tempo_factor_clamped(measured: float, target: float, expect: float) -> None:
    assert tl.tempo_factor(measured, target) == pytest.approx(expect, abs=1e-3)


def test_count_spoken_chars_ignores_punct_and_counts_latin_words() -> None:
    assert tl.count_spoken_chars("付 USD 1 万，三天！") == 6  # 付 / USD / 1 / 万 / 三 / 天


def test_layout_gaps_and_paragraphs() -> None:
    sents = [{"paragraphEnd": False}, {"paragraphEnd": True}, {"paragraphEnd": True}]
    spans, total = tl.layout([1.0, 2.0, 1.5], sents, gap=0.25, para_gap=0.5)
    assert spans == [(0.0, 1.0), (1.25, 3.25), (3.75, 5.25)]
    assert total == pytest.approx(5.25)


def test_voice_source_kind() -> None:
    assert tl.voice_source_kind({"engine": "qwen3-tts"}) == "tts-local"
    assert tl.voice_source_kind({"engine": "cosyvoice3"}) == "tts-local"
    assert tl.voice_source_kind({"engine": "say"}) == "tts-preview"
    assert tl.voice_source_kind(None) == "tts-preview"  # 没有旁挂说明的历史 voice-tts 一律按占位


def test_pick_engine_prefers_default_and_falls_back(monkeypatch):
    both = {"qwen3-tts": True, "cosyvoice3": True}
    monkeypatch.setattr(tl, "installed", lambda: both)
    assert tl.pick_engine() == tl.pick_engine("serena") == "cosyvoice3"
    assert tl.pick_engine("vivian") == tl.pick_engine("serena", "语气平静") == "qwen3-tts"
    monkeypatch.setattr(tl, "installed", lambda: both | {"cosyvoice3": False})
    assert tl.pick_engine() == "qwen3-tts"
