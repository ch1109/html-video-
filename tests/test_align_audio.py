import pytest

from tools import align_audio as aa


def test_tokenize_script_cjk_latin_punct():
    toks = aa.tokenize_script("新政策第3条，支持AI企业。")
    assert [t["text"] for t in toks] == ["新", "政", "策", "第", "3", "条", "支", "持", "AI", "企", "业"]
    assert toks[5]["punct"] == "，"
    assert toks[-1]["punct"] == "。"


def test_frames_rounding():
    assert aa.to_frames(0.0, 0.1, 30) == (0, 3)
    assert aa.to_frames(1.01, 1.02, 30) == (30, 31)
    assert aa.to_frames(1.0, 1.0, 30) == (30, 31)  # 零长度至少 1 帧


def test_expand_units_spreads_time_by_chars():
    units = [{"text": "你好世界", "start": 0.0, "end": 4.0}]
    chars = aa.expand_units(units)
    assert [c["text"] for c in chars] == ["你", "好", "世", "界"]
    assert chars[1]["start"] == pytest.approx(1.0) and chars[1]["end"] == pytest.approx(2.0)


def test_project_uses_script_text_and_marks_diffs():
    script = "重点支持五类企业。"
    # 转写把"五"误识为"午"，且漏掉"业"
    units = [{"text": t, "start": i * 0.2, "end": i * 0.2 + 0.2}
             for i, t in enumerate(["重", "点", "支", "持", "午", "类", "企"])]
    out = aa.project(script, units, fps=30)
    texts = [t["text"] for t in out["tokens"]]
    assert texts == list("重点支持五类企业")          # 以原脚本为准（R3.4）
    five = out["tokens"][4]
    assert five["source"] == "interpolated"
    assert five["start"] == pytest.approx(0.8) and five["end"] == pytest.approx(1.0)
    last = out["tokens"][-1]
    assert last["source"] == "interpolated" and last["start"] >= out["tokens"][-2]["end"] - 1e-9
    assert out["coverage"] == pytest.approx(6 / 8)
    assert any(d["script"] == "五" and d["transcript"] == "午" for d in out["diffs"])
    for t in out["tokens"]:
        assert t["endFrameExclusive"] > t["startFrame"]


def test_sentences_split_and_frames():
    script = "第一句话。第二句！"
    units = [{"text": c, "start": i * 0.5, "end": i * 0.5 + 0.5} for i, c in enumerate("第一句话第二句")]
    out = aa.project(script, units, fps=30)
    s = out["sentences"]
    assert [x["text"] for x in s] == ["第一句话。", "第二句！"]
    assert s[0]["startFrame"] == 0 and s[0]["endFrameExclusive"] == 60
    assert s[1]["startFrame"] == 60


def test_status_by_coverage():
    assert aa.coverage_state(0.95) == "pass"
    assert aa.coverage_state(0.7) == "needs-review"
    assert aa.coverage_state(0.3) == "fail"


def test_traditional_simplified_equivalence():
    # Whisper 有时输出繁体：常见字按等价处理
    script = "这五类企业"
    units = [{"text": c, "start": i * 0.1, "end": i * 0.1 + 0.1} for i, c in enumerate("這五類企業")]
    out = aa.project(script, units, fps=30)
    assert out["coverage"] == 1.0


def test_parse_hf_transcribe_stdout():
    out = '{"type":"progress"}\n{"type":"words","words":[]}\n{"ok":true,"transcriptPath":"/x/transcript.json"}\n'
    assert aa.parse_hf_transcribe_stdout(out) == "/x/transcript.json"
    assert aa.parse_hf_transcribe_stdout("garbage") is None
