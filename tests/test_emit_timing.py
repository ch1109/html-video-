import json

import pytest

from tools import emit_timing as et

TS = {"fps": 30, "tokens": [
    {"text": "新", "punct": "", "startFrame": 0, "endFrameExclusive": 10},
    {"text": "政", "punct": "，", "startFrame": 10, "endFrameExclusive": 20},
    {"text": "五", "punct": "", "startFrame": 25, "endFrameExclusive": 30},
    {"text": "类", "punct": "。", "startFrame": 30, "endFrameExclusive": 40}]}


def sb(**over):
    d = {"fps": 30, "audioOffsetFrames": 5, "scenes": [{"sceneId": "SC-01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 25},
        {"shotId": "S002", "startFrame": 25, "endFrameExclusive": 60,
         "cues": [{"name": "hl", "frame": 30, "anchor": {"token": 2, "edge": "start"}}]}]}]}
    d.update(over)
    return d


def test_captions_group_by_punct_and_offset():
    caps = et.caption_groups(TS, offset=5)
    assert [c["text"] for c in caps] == ["新政", "五类"]
    assert caps[0]["startFrame"] == 5 and caps[0]["endFrameExclusive"] == 30
    assert caps[1]["startFrame"] == 30 and caps[1]["endFrameExclusive"] == 45


def test_valid_storyboard_has_no_issues():
    assert et.validate(sb(), TS) == []


def test_gap_overlap_and_short_coverage_detected():
    bad = sb()
    bad["scenes"][0]["shots"][1]["startFrame"] = 27
    bad["scenes"][0]["shots"][1]["endFrameExclusive"] = 40
    codes = {i["code"] for i in et.validate(bad, TS)}
    assert {"SHOT_GAP", "AUDIO_NOT_COVERED"} <= codes


def test_cue_drift_detected():
    bad = sb()
    bad["scenes"][0]["shots"][1]["cues"][0]["frame"] = 33
    issues = et.validate(bad, TS)
    assert issues[0]["code"] == "CUE_ANCHOR_DRIFT"


def test_fps_mismatch():
    assert et.validate(sb(fps=25), TS)[0]["code"] == "FPS_MISMATCH"


def test_emit_writes_timing_js(tmp_path):
    (tmp_path / "plan").mkdir()
    (tmp_path / "composition").mkdir()
    (tmp_path / "plan/storyboard.json").write_text(json.dumps(sb()))
    (tmp_path / "plan/audio-timestamps.json").write_text(json.dumps(TS))
    res = et.emit(tmp_path)
    assert res.final_status() == "pass", res.issues
    js = (tmp_path / "composition/timing.js").read_text()
    assert js.startswith("/* 自动生成") and "window.TIMING" in js
    data = json.loads(js[js.index("(") + 1: js.rindex(")")])
    assert data["totalFrames"] == 60 and data["cues"]["hl"] == 30
    assert data["shots"]["S002"] == [25, 60]


def test_cue_outside_shot():
    bad = sb()
    bad["scenes"][0]["shots"][0]["cues"] = bad["scenes"][0]["shots"][1].pop("cues")
    assert et.validate(bad, TS)[0]["code"] == "CUE_OUTSIDE_SHOT"


def test_motion_assertions_from_cues():
    s = sb()
    s["scenes"][0]["shots"][1]["cues"][0]["verify"] = [{"kind": "appearsBy", "selector": "#a", "slackSec": 0.5}]
    s["motionAssertions"] = [{"kind": "before", "a": "#a", "b": "#b"}, {"kind": "keepsMoving", "withinSelector": "#s"}]
    m = et.build_motion(s)
    assert m["duration"] == 2.0
    assert {"kind": "appearsBy", "selector": "#a", "bySec": 1.5} in m["assertions"]
    assert {"kind": "before", "a": "#a", "b": "#b"} in m["assertions"]


def test_emit_writes_motion_sidecar_only_when_declared(tmp_path):
    (tmp_path / "plan").mkdir()
    (tmp_path / "composition").mkdir()
    s = sb()
    (tmp_path / "plan/storyboard.json").write_text(json.dumps(s))
    (tmp_path / "plan/audio-timestamps.json").write_text(json.dumps(TS))
    et.emit(tmp_path)
    assert not (tmp_path / "composition/index.motion.json").exists()
    s["motionAssertions"] = [{"kind": "staysInFrame", "selector": "#x"}]
    (tmp_path / "plan/storyboard.json").write_text(json.dumps(s))
    et.emit(tmp_path)
    assert json.loads((tmp_path / "composition/index.motion.json").read_text())["assertions"]


def test_long_caption_split_balanced_with_own_timing():
    toks = [{"text": c, "punct": "", "startFrame": i * 10, "endFrameExclusive": i * 10 + 10}
            for i, c in enumerate("将获得专项资金和税收优惠")]
    toks[-1]["punct"] = "。"
    caps = et.caption_groups({"fps": 30, "tokens": toks}, offset=0, max_chars=11)
    assert [c["text"] for c in caps] == ["将获得专项资金", "和税收优惠"]  # 不拆开“专项资金”
    assert caps[1]["startFrame"] == 70 and caps[0]["endFrameExclusive"] == 70
    assert caps[1]["endFrameExclusive"] == 120


def test_max_chars_from_tokens():
    t = {"canvas": {"width": 1080}, "typography": {"scale": {"caption": 52}},
         "safeArea": {"left": 120, "right": 192, "captionBand": {"left": 120, "right": 300}}}
    assert et.max_caption_chars(t, padding=48) == 11


def test_split_falls_back_when_word_longer_than_limit():
    toks = [{"text": c, "punct": "", "startFrame": i, "endFrameExclusive": i + 1} for i, c in enumerate("中华人民共和国")]
    caps = et.caption_groups({"fps": 30, "tokens": toks}, offset=0, max_chars=3)
    assert all(len(c["text"]) <= 3 for c in caps) and "".join(c["text"] for c in caps) == "中华人民共和国"


def _moved_ts():
    ts = json.loads(json.dumps(TS))
    ts["tokens"][2].update(startFrame=22, endFrameExclusive=29)   # “五”提前 3 帧
    return ts


def test_rebase_moves_cues_and_anchored_shot_boundary():
    s = sb()
    s["scenes"][0]["shots"][1]["startAnchor"] = {"token": 2, "edge": "start", "text": "五"}
    s["scenes"][0]["shots"][1]["cues"][0]["frame"] = 30
    new, changes = et.rebase(s, _moved_ts())
    shots = new["scenes"][0]["shots"]
    assert shots[1]["cues"][0]["frame"] == 27
    assert shots[1]["startFrame"] == 27 and shots[0]["endFrameExclusive"] == 27
    assert {c["field"] for c in changes} == {"cue:hl", "shot:S002.startFrame"}
    assert et.validate(new, _moved_ts()) == []
    assert s["scenes"][0]["shots"][1]["cues"][0]["frame"] == 30   # 不改原对象


def test_shot_anchor_drift_and_anchor_text_mismatch():
    s = sb()
    s["scenes"][0]["shots"][1]["startAnchor"] = {"token": 2, "edge": "start", "text": "五"}
    codes = {i["code"] for i in et.validate(s, _moved_ts())}
    assert "SHOT_ANCHOR_DRIFT" in codes
    s["scenes"][0]["shots"][1]["cues"][0]["anchor"]["text"] = "类"
    codes = {i["code"] for i in et.validate(s, TS)}
    assert "ANCHOR_TEXT_MISMATCH" in codes
    with pytest.raises(et.TimingError):
        et.rebase(s, TS)


def test_tail_too_long_warns_unless_end_hold_declared():
    s = sb()
    s["scenes"][0]["shots"][1]["endFrameExclusive"] = 200   # 口播止于 45，尾留 155 帧
    got = [i for i in et.validate(s, TS) if i["code"] == "TAIL_TOO_LONG"]
    assert got and got[0]["severity"] == "warning"
    s["endHold"] = {"frames": 160, "reason": "落版：品牌标识停留"}
    assert not [i for i in et.validate(s, TS) if i["code"] == "TAIL_TOO_LONG"]


def test_caption_text_must_equal_script():
    caps = [{"text": "新政"}, {"text": "五类"}]
    assert et.caption_text_issue(caps, "新政，五类。") is None
    assert "新政五类" in et.caption_text_issue(caps, "新政策，五类。")["message"]


def test_composition_duration_must_match_timing():
    html = '<div id="main" data-duration="12.5"><video data-duration="12.5"></video></div>'
    assert et.composition_duration_issue(html, 375, 30) is None
    bad = et.composition_duration_issue(html, 333, 30)
    assert bad["code"] == "COMPOSITION_DURATION_MISMATCH" and "11.1" in bad["message"]


def _toks(text, end_punct="。"):
    toks = [{"text": c, "punct": "", "startFrame": i * 10, "endFrameExclusive": i * 10 + 10} for i, c in enumerate(text)]
    toks[-1]["punct"] = end_punct
    return toks


def test_caption_words_extend_dictionary():
    toks = _toks("在大厂某业务线工区的会议室")
    plain = et.caption_groups({"fps": 30, "tokens": toks}, offset=0, max_chars=12)
    assert plain[0]["text"] == "在大厂某业务"  # 默认词典把「业务线」拆开
    caps = et.caption_groups({"fps": 30, "tokens": toks}, offset=0, max_chars=12, words=["业务线", "工区"])
    assert [c["text"] for c in caps] == ["在大厂某业务线", "工区的会议室"]


def test_colon_breaks_caption_group():
    toks = _toks("问得很细为什么", "？")
    toks[3]["punct"] = "："
    caps = et.caption_groups({"fps": 30, "tokens": toks}, offset=0)
    assert [c["text"] for c in caps] == ["问得很细", "为什么"]


def test_composition_duration_truncates_so_render_frame_count_matches():
    # S1 C 段实测：710 帧写成 23.667 s（四舍五入）→ 710.01 帧，HyperFrames 向上取整渲出 711 帧
    html = '<div data-duration="{}"></div>'
    assert et.composition_duration_issue(html.format("23.666"), 710, 30) is None
    bad = et.composition_duration_issue(html.format("23.667"), 710, 30)
    assert bad and bad["code"] == "COMPOSITION_DURATION_MISMATCH"
    assert et.composition_duration_issue(html.format("21.533"), 646, 30) is None
    assert et.composition_duration_issue(html.format("14.0"), 420, 30) is None


def test_holds_for_passes_and_blocks_short_duration():
    s = sb()
    s["scenes"][0]["shots"][1]["endFrameExclusive"] = 90
    s["scenes"][0]["shots"][1]["cues"][0]["verify"] = [
        {"kind": "holdsFor", "selector": "#lbl-ok", "minSec": 1.0, "revealSec": 0.5}
    ]
    assert et.validate(s, TS) == []
    holds, issues = et.collect_label_holds(s)
    assert not issues and holds[0]["holdSec"] == pytest.approx(1.5)
    m = et.build_motion(s)
    assert m["assertions"] == [{"kind": "appearsBy", "selector": "#lbl-ok", "bySec": 1.7}]
    assert et.build_timing(s, TS)["labelHolds"] == holds

    # 扣除 revealSec=0.5 后仅剩 0.5s < 1.0s：阻断
    s["scenes"][0]["shots"][1]["endFrameExclusive"] = 60
    bad = et.validate(s, TS)
    assert len(bad) == 1 and bad[0]["code"] == "LABEL_HOLD_TOO_SHORT" and bad[0]["holdSec"] == pytest.approx(0.5)


def test_holds_for_until_cue_and_unknown_cue():
    s = sb()
    s["scenes"][0]["shots"][1]["endFrameExclusive"] = 80
    s["scenes"][0]["shots"][1]["cues"].append({"name": "exit", "frame": 45, "anchor": {"token": 3, "edge": "end"}})
    s["scenes"][0]["shots"][1]["cues"][0]["verify"] = [
        {"kind": "holdsFor", "selector": "#lbl-a", "minSec": 1.0, "untilCue": "exit"}
    ]
    # 30 -> 45 仅 0.5s < 1.0s
    assert et.validate(s, TS)[0]["code"] == "LABEL_HOLD_TOO_SHORT"

    s["scenes"][0]["shots"][1]["cues"][0]["verify"][0]["untilCue"] = "missing"
    assert et.validate(s, TS)[0]["code"] == "UNKNOWN_UNTIL_CUE"


def test_label_repeat_caption_warning_and_exemptions():
    toks = _toks("建立严格的隔离回避机制")
    ts = {"fps": 30, "tokens": toks}
    caps = et.caption_groups(ts, offset=0)
    s = {
        "fps": 30,
        "audioOffsetFrames": 0,
        "labelExempt": ["建立严格的隔离回避机制"],
        "scenes": [{"sceneId": "SC-01", "shots": [
            {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 110,
             "displayText": "隔离回避",  # <= 5 字短词自动豁免
             "cues": [{"name": "c1", "frame": 10, "anchor": {"token": 1, "edge": "start"},
                       "labelText": "建立严格的隔离回避机制"}]}]}],
    }
    assert et.label_repeat_issues(s, caps) == []  # 命中 labelExempt 白名单

    s.pop("labelExempt")
    got = et.label_repeat_issues(s, caps)
    assert len(got) == 1 and got[0]["code"] == "LABEL_REPEATS_CAPTION" and got[0]["severity"] == "warning"

    # 不重叠时段不误报
    caps_later = [{"text": "建立严格的隔离回避机制", "startFrame": 120, "endFrameExclusive": 200}]
    assert et.label_repeat_issues(s, caps_later) == []
