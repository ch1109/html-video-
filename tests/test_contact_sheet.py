import json
import subprocess

from tests.media import make_video
from tools import make_contact_sheet as mcs


def test_sample_frames_even_and_inclusive():
    assert mcs.sample_frames(0, 90, 3) == [0, 44, 89]
    assert mcs.sample_frames(10, 12, 5) == [10, 11]
    assert mcs.sample_frames(0, 1, 3) == [0]


def test_timecode():
    assert mcs.timecode(123, 30) == "00:04:03"  # SMPTE MM:SS:FF


def test_plan_uses_intensity_and_override():
    sb = {"fps": 30, "scenes": [{"sceneId": "SC-01", "intensity": "high", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 60},
        {"shotId": "S002", "startFrame": 60, "endFrameExclusive": 120, "contactSamples": 2}]},
        {"sceneId": "SC-02", "shots": [{"shotId": "S003", "startFrame": 120, "endFrameExclusive": 150}]}]}
    plan = mcs.plan_samples(sb)
    by = {}
    for p in plan:
        by.setdefault(p["shotId"], []).append(p["frame"])
    assert len(by["S001"]) == 7 and len(by["S002"]) == 2 and len(by["S003"]) == 3


def test_make_sheet_end_to_end(tmp_path):
    video = make_video(tmp_path / "v.mp4")
    sb = {"fps": 30, "scenes": [{"sceneId": "SC-01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 30},
        {"shotId": "S002", "startFrame": 30, "endFrameExclusive": 60}]}]}
    sbp = tmp_path / "storyboard.json"
    sbp.write_text(json.dumps(sb))
    res = mcs.make(video, sbp, tmp_path / "sheet.png", columns=3, thumb_width=180)
    assert res.final_status() == "pass", res.issues
    out = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-of", "json",
                                     str(tmp_path / "sheet.png")], capture_output=True, text=True).stdout)
    assert out["streams"][0]["width"] > 180 * 3
    side = json.loads((tmp_path / "sheet.json").read_text())
    assert [s["frame"] for s in side["samples"]] == [0, 14, 29, 30, 44, 59]


def test_frame_beyond_video_is_reported(tmp_path):
    video = make_video(tmp_path / "v.mp4", seconds=1.0)
    sb = {"fps": 30, "scenes": [{"sceneId": "SC-01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 90}]}]}
    sbp = tmp_path / "sb.json"
    sbp.write_text(json.dumps(sb))
    res = mcs.make(video, sbp, tmp_path / "s.png")
    assert res.final_status() == "fail"
    assert res.issues[0]["code"] == "FRAME_BEYOND_VIDEO"


def test_dense_cue_window_adds_transition_samples():
    sb = {"fps": 30, "scenes": [{"sceneId": "SC-01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 300, "contactSamples": 3,
         "cues": [{"name": "x", "frame": 100, "contact": "dense"}, {"name": "y", "frame": 200}]}]}]}
    frames = [p["frame"] for p in mcs.plan_samples(sb)]
    assert frames == sorted(frames)
    assert {100, 105, 110, 115, 120, 125} <= set(frames)   # 1 秒窗口（30 帧）内 6 帧，步长 5
    assert 200 not in frames                                # 非 dense cue 不加密
    assert len(frames) == len(set(frames))


def test_dense_window_clipped_to_shot():
    sb = {"fps": 30, "scenes": [{"sceneId": "SC-01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 110, "contactSamples": 2,
         "cues": [{"name": "x", "frame": 100, "contact": "dense"}]}]}]}
    assert max(p["frame"] for p in mcs.plan_samples(sb)) == 109


def test_label_font_scales_with_thumb():
    assert mcs.label_font_size(216) == 15
    assert mcs.label_font_size(480) == 34
