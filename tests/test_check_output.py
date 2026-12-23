import json

from tests.media import make_video
from tools import check_output as co

EBUR = """[Parsed_ebur128_0 @ 0x1]   Summary:

  Integrated loudness:
    I:         -18.3 LUFS
    Threshold: -28.4 LUFS

  Loudness range:
    LRA:         2.1 LU
    Threshold: -38.4 LUFS
    LRA low:   -19.6 LUFS
    LRA high:  -17.5 LUFS

  True peak:
    Peak:       -3.2 dBFS"""

SIL = """[silencedetect @ 0x1] silence_start: 1.5
[silencedetect @ 0x1] silence_end: 3.25 | silence_duration: 1.75
[silencedetect @ 0x1] silence_start: 9.0"""


def test_parse_ebur128():
    assert co.parse_ebur128(EBUR) == {"I": -18.3, "LRA": 2.1, "TP": -3.2}


def test_parse_silence_with_open_tail():
    assert co.parse_silence(SIL, 10.0) == [[1.5, 3.25], [9.0, 10.0]]


def test_loudness_states():
    assert co.loudness_state({"I": -16.0, "TP": -1.5}) == "pass"
    assert co.loudness_state({"I": -25.0, "TP": -1.5}) == "needs-review"
    assert co.loudness_state({"I": -16.0, "TP": 0.2}) == "fail"


def _expect(**kw):
    e = {"width": 270, "height": 480, "fps": 30, "frames": 60, "audio": "required"}
    e.update(kw)
    return e


def test_good_video_passes(tmp_path):
    v = make_video(tmp_path / "v.mp4")
    res = co.inspect(v, _expect())
    states = {c.name: c.state for c in res.checks}
    assert states["spec"] == "pass" and states["duration"] == "pass" and states["decode"] == "pass"
    assert states["audio-present"] == "pass"
    assert "loudness" in states and "clipping" in states


def test_wrong_resolution_and_duration_fail(tmp_path):
    v = make_video(tmp_path / "v.mp4")
    res = co.inspect(v, _expect(width=1080, frames=90))
    states = {c.name: c.state for c in res.checks}
    assert states["spec"] == "fail" and states["duration"] == "fail"
    assert res.final_status() == "fail"


def test_silent_project_marks_audio_not_applicable(tmp_path):
    v = make_video(tmp_path / "v.mp4", audio=None)
    res = co.inspect(v, _expect(audio="none"))
    states = {c.name: c.state for c in res.checks}
    assert states["audio-present"] == "not-applicable"
    assert states["loudness"] == "not-applicable"


def test_missing_required_audio_fails(tmp_path):
    v = make_video(tmp_path / "v.mp4", audio=None)
    res = co.inspect(v, _expect())
    assert {c.name: c.state for c in res.checks}["audio-present"] == "fail"


def test_clipping_detected(tmp_path):
    v = make_video(tmp_path / "v.mp4", volume=20)
    res = co.inspect(v, _expect())
    assert {c.name: c.state for c in res.checks}["clipping"] == "fail"


def test_expect_from_project(tmp_path):
    proj = {"delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "required"}}
    sb = {"fps": 30, "scenes": [{"shots": [{"startFrame": 0, "endFrameExclusive": 45},
                                           {"startFrame": 45, "endFrameExclusive": 372}]}]}
    (tmp_path / "project.json").write_text(json.dumps(proj))
    (tmp_path / "plan").mkdir()
    (tmp_path / "plan" / "storyboard.json").write_text(json.dumps(sb))
    e = co.expect_from_project(tmp_path)
    assert e == {"width": 1080, "height": 1920, "fps": 30, "frames": 372, "audio": "required"}


def _lavfi(path, vsrc, asrc, seconds=3.0):
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"{vsrc}:s=270x480:r=30:d={seconds}",
                    "-f", "lavfi", "-i", f"{asrc}", "-t", str(seconds), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-ac", "2", "-shortest", str(path)], check=True)
    return path


def _states(res):
    return {c["name"]: c["state"] for c in res.to_dict()["checks"]}


def test_tail_silence_and_blank_first_frame_flagged(tmp_path):
    v = _lavfi(tmp_path / "t.mp4", "color=c=0x0E1116", "aevalsrc=0.3*sin(2*PI*440*t)*lt(t\\,0.6):s=48000:c=stereo")
    res = co.inspect(v, {**_expect(), "frames": 90})
    st = _states(res)
    assert st["edge-silence"] == "needs-review"
    assert st["first-frame"] == "needs-review"
    assert res.metrics["sha256"] and len(res.metrics["sha256"]) == 64


def test_edge_silence_pass_when_audio_runs_to_end(tmp_path):
    v = make_video(tmp_path / "g.mp4", seconds=2.0)
    st = _states(co.inspect(v, {**_expect(), "frames": 60}))
    assert st["edge-silence"] == "pass" and st["first-frame"] == "pass"


def test_bright_fraction():
    assert co.bright_fraction(bytes([10] * 100)) == 0
    assert co.bright_fraction(bytes([10] * 90 + [200] * 10)) == 0.1


def test_edge_silence_measures_short_head_gap(tmp_path):
    v = _lavfi(tmp_path / "h.mp4", "color=c=0xF4EFE6", "aevalsrc=0.3*sin(2*PI*440*t)*gte(t\\,0.5):s=48000:c=stereo", seconds=2.0)
    res = co.inspect(v, {**_expect(), "frames": 60})
    val = next(c.value for c in res.checks if c.name == "edge-silence")
    assert 0.4 <= val["headSec"] <= 0.6 and val["tailSec"] < 0.1


def test_longest_static_run():
    # diffs[i] 为第 i+1 帧相对第 i 帧的变化占比；全 0 段 [a,b] 表示 a..b 帧画面不变
    diffs = [0.1, 0, 0, 0.2, 0, 0, 0, 0]  # 帧 0..8：静止段 1–3（3 帧）与 4–8（5 帧）
    assert co.longest_static(diffs, fps=30) == {"startFrame": 4, "endFrame": 8, "sec": round(5 / 30, 3)}
    assert co.longest_static([0.1, 0.2], fps=30)["sec"] == round(1 / 30, 3)


def test_static_run_ignores_grain_and_flags_long_freeze(tmp_path):
    # 3 s 纯色 + 轻噪点（模拟背景颗粒）：freezedetect 检不出，此检查应判为整段静止
    v = _lavfi(tmp_path / "s.mp4", "color=c=0x0E1116", "sine=frequency=440:sample_rate=48000", seconds=3.0)
    grain = tmp_path / "g.mp4"
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v), "-vf", "noise=alls=6:allf=t", "-c:a", "copy", str(grain)],
                   check=True)
    res = co.inspect(grain, {**_expect(), "frames": 90})
    val = next(c for c in res.checks if c.name == "static-run")
    assert val.state == "needs-review" and val.value["sec"] >= 2.9


def test_static_run_passes_for_moving_video(tmp_path):
    v = make_video(tmp_path / "m.mp4", seconds=2.0)
    st = _states(co.inspect(v, {**_expect(), "frames": 60}))
    assert st["static-run"] == "pass"


def test_blank_runs_pure():
    vals = [0.1, 0.0, 0.0, 0.0, 0.1, 0.01, 0.1, 0.0, 0.0, 0.0, 0.0]
    runs = co.blank_runs(vals, fps=30, thr=0.025, min_frames=3)
    assert runs == [{"startFrame": 1, "endFrame": 3, "sec": 0.1, "minFrame": 1},
                    {"startFrame": 7, "endFrame": 10, "sec": 0.133, "minFrame": 7}]
    # 段首是上一镜头正在退场（内容少但不为零），minFrame 指向段内最空的一帧
    fade = co.blank_runs([0.1, 0.02, 0.01, 0.0, 0.005, 0.1], fps=30, thr=0.025, min_frames=3)
    assert fade == [{"startFrame": 1, "endFrame": 4, "sec": 0.133, "minFrame": 3}]
    assert co.blank_runs([0.1, 0.0, 0.0, 0.1], fps=30, thr=0.025, min_frames=3) == []


def test_blank_run_flags_empty_frames_between_states(tmp_path):
    # S1 Reviewer：转场中旧画面已出、新画面未入，只剩底色（A 段 17.53 s），原有检查均未覆盖
    v = _lavfi(tmp_path / "b.mp4", "color=c=0xC2C5C9", "sine=frequency=440:sample_rate=48000", seconds=2.0)
    boxed = tmp_path / "bb.mp4"
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v), "-vf",
                    "drawbox=x=40:y=60:w=180:h=160:color=0x2136D3:t=fill:enable='not(between(t,1,1.3))'",
                    "-c:a", "copy", str(boxed)], check=True)
    res = co.inspect(boxed, {**_expect(), "bgLuma": 197, "captionBand": [0.708, 0.776]})
    chk = next(c for c in res.checks if c.name == "blank-run")
    assert chk.state == "needs-review"
    assert 28 <= chk.value[0]["startFrame"] <= 31 and chk.value[0]["sec"] >= 0.2


def test_static_run_ignores_caption_band_changes(tmp_path):
    # S1 Reviewer：B 段尾部 3.5 s 只有字幕换句，static-run 却报 1.47 s（字幕变化被算作画面变化）
    v = _lavfi(tmp_path / "c.mp4", "color=c=0xC2C5C9", "sine=frequency=440:sample_rate=48000", seconds=3.0)
    cap = tmp_path / "cc.mp4"
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v), "-vf",
                    "drawbox=x=40:y=345:w=190:h=24:color=white:t=fill:enable='lt(mod(t\\,1)\\,0.5)',"
                    "drawbox=x=60:y=60:w=150:h=150:color=0x2136D3:t=fill",
                    "-c:a", "copy", str(cap)], check=True)
    masked = _states(co.inspect(cap, {**_expect(), "frames": 90, "bgLuma": 197, "captionBand": [0.708, 0.776]}))
    unmasked = _states(co.inspect(cap, {**_expect(), "frames": 90}))
    assert masked["static-run"] == "needs-review" and unmasked["static-run"] == "pass"


def test_expect_reads_caption_band_and_bg_luma_from_shared_tokens():
    e = co.expect_from_project("projects/PROJECT-S1-REPRO-B")
    assert e["bgLuma"] == 197 and abs(e["captionBand"][0] - 1360 / 1920) < 1e-6


def test_frame_events_across_timestamp_gap(tmp_path):
    import subprocess
    video = tmp_path/'gap.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=270x480:rate=30:duration=4',
                    '-vf',"drawbox=c=black:t=fill:enable='eq(n,15)',select='not(eq(n,20))',tpad=stop_mode=clone:stop=80",
                    '-fps_mode','vfr','-c:v','libx264',str(video)],check=True)
    result = co.inspect(video, _expect(frames=200, audio='none', cuts=[15]))
    checks = {c.name:c for c in result.checks}
    assert checks['frame-events'].state == 'fail'
    events = checks['frame-events'].value
    assert [(e['kind'],e['frame'],e['end']) for e in events if e['kind']!='freeze'] == [
        ('black',15,16),('missing',20,21)]
    assert events[0]['cut']==15
    assert any(e['kind']=='freeze' and e['frame']==119 and e['end']==200 for e in events)
    assert checks['audio-events'].state=='not-applicable'


def test_audio_events_and_cut_mapping(tmp_path):
    from tools import qc_explain
    video = _lavfi(tmp_path/'cut.mp4','testsrc2=size=270x480',
                   'aevalsrc=if(lt(t\\,1)\\,0.025*sin(2*PI*440*t)\\,if(lt(t\\,2)\\,0.85*cos(2*PI*440*t)\\,2.0*sin(2*PI*440*t))):s=48000')
    timeline = dict(background='#000000',duration=90,tracks=[dict(id='voice'),dict(id='title')],clips=[
        dict(id='one',kind='audio',track='voice',start=0,duration=30),
        dict(id='two',kind='audio',track='voice',start=30,duration=60),
        dict(id='t',kind='text',track='title',start=15,duration=30)])
    expect = co.edit_expectation(_expect(),timeline)
    assert expect['audioCuts']==[30]
    result = co.inspect(video,expect)
    checks = {c.name:c for c in result.checks}
    assert checks['clipping'].state=='fail'
    events = checks['audio-events'].value
    assert any(e['kind']=='peak' and 57<=e['frame']<=63 for e in events)
    assert any(e['kind']=='level' and abs(e['frame']-30)<=2 for e in events)
    assert any(e['kind']=='click' and e['frame']==30 for e in events)
    _, jumps = qc_explain.DICT['output.json']['audio-events'][2](events,dict(fps=30))
    assert len(jumps)==len(events) and all(j['listenFrom']<=j['frame']/30<j['listenTo'] for j in jumps)


def test_clean_output_and_muted_boundaries(tmp_path):
    from tools.output_events import boundaries
    assert boundaries(dict(duration=60,tracks=[dict(id='music',muted=True),dict(id='video',hidden=True)],
                           clips=[dict(track='music',kind='audio',start=7,duration=20),
                                  dict(track='video',kind='video',start=5,duration=12)])) == dict(cuts=[],audioCuts=[])
    states = _states(co.inspect(make_video(tmp_path/'clean.mp4'),_expect(audioCuts=[10,30])))
    assert states['frame-events']==states['audio-events']=='pass'


def _talk(tmp_path, name, change=None):
    """合成一段像说话的声轨：每 0.25 秒一个音节，隔几个字停顿一下，底下有很轻的底噪。"""
    import math
    import random
    import wave
    from array import array
    rng = random.Random(29)
    rate, total = 48000, 15 * 48000
    pcm = [0.004 * math.sin(i * 0.05) for i in range(total)]
    for n in range(2, 56):
        if n % 7 == 0:
            continue
        gain, tone = rng.uniform(0.16, 0.24), rng.uniform(0.02, 0.05)
        start = n * rate // 4
        for i in range(int(rate * 0.19)):
            pcm[start + i] += gain * min(1, i / 480, (rate * 0.19 - i) / 480) * math.sin(i * tone)
    if change:
        change(pcm)
    path = tmp_path / name
    with wave.open(str(path), 'wb') as w:
        w.setparams((1, 2, rate, 0, 'NONE', ''))
        w.writeframes(array('h', [round(max(-1, min(1, x)) * 32767) for x in pcm]).tobytes())
    return path


def _sound(path):
    from tools import output_events
    return output_events.sound(path, dict(fps=30, frames=450), '', 0)


def test_normal_speech_is_reference_only(tmp_path):
    events = _sound(_talk(tmp_path, 'ok.wav'))
    assert len(events) > 20 and {e['tier'] for e in events} == {'info'}


def test_injected_sound_faults_are_always_judged(tmp_path):
    def gain(at, ratio):
        def f(pcm):
            for i in range(int(at * 48000), int((at + 2.5) * 48000)):
                pcm[i] *= ratio
        return f

    def pop(at):
        def f(pcm):
            for i in range(int(at * 48000), int(at * 48000) + 480):
                pcm[i] = 0.7 if i % 2 else -0.7
        return f

    for at in (3.1, 5.6, 8.35):
        for name, change, kind, sign in (('down', gain(at, 0.2), 'level', -1), ('up', gain(at, 4), 'level', 1), ('pop', pop(at), 'click', 0)):
            found = [e for e in _sound(_talk(tmp_path, f'{name}{at}.wav', change)) if e['tier'] == 'judge' and e['kind'] == kind]
            assert any(abs(e['frame'] / 30 - at) <= 1 and (not sign or e['db'] * sign > 0) for e in found), (name, at, found)


def test_injected_clipping_is_must(tmp_path):
    for at in (1, 2, 3):
        video = _lavfi(tmp_path / f'clip{at}.mp4', 'testsrc2=size=270x480',
                       f'aevalsrc=if(between(t\\,{at - .5}\\,{at - .3})\\,2.0\\,0.1)*sin(2*PI*440*t):s=48000')
        checks = {c.name: c for c in co.inspect(video, _expect()).checks}
        assert checks['clipping'].state == checks['audio-events'].state == 'fail'
        assert any(e['kind'] == 'peak' and e['tier'] == 'must' for e in checks['audio-events'].value)
