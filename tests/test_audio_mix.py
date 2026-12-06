import json
import subprocess

import pytest

from tools import audio_mix as am
from tools import sfx_lib as sl
from tools import sync_registry as sr


def _make_voice_wav(path, seconds=2.5):
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-f", "lavfi", "-i", f"sine=frequency=280:sample_rate=48000:duration={seconds}",
        "-filter:a", "volume=0.25",
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(path),
    ], check=True)
    return path


def test_sfx_lib_is_deterministic_and_syncs_registry(tmp_path):
    sfx_dir = tmp_path / "media/sfx"
    r1 = sl.generate_all(sfx_dir, root=tmp_path)
    assert r1.final_status() == "pass"
    sha1 = {p.name: json.loads(p.read_text(encoding="utf-8"))["sha256"] for p in sorted(sfx_dir.glob("*.meta.json"))}
    assert set(sha1) == {"SFX-whip.meta.json", "SFX-reveal.meta.json", "SFX-hit.meta.json", "SFX-draw.meta.json"}

    r2 = sl.generate_all(sfx_dir, root=tmp_path)
    assert r2.final_status() == "pass"
    sha2 = {p.name: json.loads(p.read_text(encoding="utf-8"))["sha256"] for p in sorted(sfx_dir.glob("*.meta.json"))}
    assert sha1 == sha2

    res, _, cat = sr.sync(tmp_path)
    assert res.final_status() == "pass", res.issues
    assert len(cat["assets"]) == 4
    assert all(a["license"] == "commercial-ok" and a["type"] == "sfx" for a in cat["assets"])


def test_resolve_sfx_cues_supports_frame_cue_and_catches_errors(tmp_path):
    sl.generate_all(tmp_path / "sfx", root=tmp_path)
    sb = {
        "fps": 30,
        "scenes": [{
            "sceneId": "SC-01",
            "sfxCues": [{"frame": 15, "sound": "SFX-whip", "gainDb": -10}],
            "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 90,
                       "cues": [{"name": "c1", "frame": 30, "anchor": {"token": 0, "edge": "start"}}],
                       "sfxCues": [{"cue": "c1", "offsetFrames": -3, "sound": "SFX-reveal"}]}],
        }],
    }
    ev, issues = am.resolve_sfx_cues(sb, tmp_path / "sfx")
    assert not issues
    assert [(e["sound"], e["frame"]) for e in ev] == [("SFX-whip", 15), ("SFX-reveal", 27)]

    bad = json.loads(json.dumps(sb))
    bad["scenes"][0]["sfxCues"] = [{"cue": "nope", "sound": "SFX-hit"}]
    bad["scenes"][0]["shots"][0]["sfxCues"] = [{"frame": 10, "sound": "SFX-none"}]
    _, errs = am.resolve_sfx_cues(bad, tmp_path / "sfx")
    assert {e["code"] for e in errs} == {"SFX_CUE_INVALID", "SFX_MISSING"}


def test_mix_audio_with_sfx_and_zero_sfx(tmp_path):
    sfx_dir = tmp_path / "sfx"
    sl.generate_all(sfx_dir, root=tmp_path)
    voice = _make_voice_wav(tmp_path / "voice.wav", seconds=2.5)

    out_with_sfx = tmp_path / "mix.wav"
    r1 = am.mix_audio(voice, out_with_sfx, total_sec=3.0, voice_offset_sec=0.2, sfx_events=[
        {"frame": 10, "timeSec": 0.333, "sound": "SFX-reveal", "path": str(sfx_dir / "SFX-reveal.wav"), "gainDb": -10.0},
        {"frame": 45, "timeSec": 1.5, "sound": "SFX-hit", "path": str(sfx_dir / "SFX-hit.wav"), "gainDb": -9.0},
    ])
    assert r1.final_status() == "pass", r1.issues
    assert r1.metrics["sampleRate"] == 48000 and r1.metrics["channels"] == 2
    assert r1.metrics["durationSec"] == pytest.approx(3.0, abs=0.05)
    assert abs(r1.metrics["lufsAfter"] - (-16.0)) <= 1.0
    assert r1.metrics["truePeakAfter"] <= -1.0

    # 零 SFX 场景同样平滑输出指定时长与响度
    out_plain = tmp_path / "plain.wav"
    r2 = am.mix_audio(voice, out_plain, total_sec=3.0, voice_offset_sec=0.2, sfx_events=[])
    assert r2.final_status() == "pass", r2.issues
    assert r2.metrics["durationSec"] == pytest.approx(3.0, abs=0.05)
