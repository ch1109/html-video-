"""本地合成的音视频与测试项目，覆盖换声、来源和返修范围。"""
import json
import subprocess
from pathlib import Path

import pytest

from tests.test_workbench import _make_wav_bytes
from tools import align_audio, first_cut, ops_registry, project_timeline, workbench_api as api
from tools._fingerprint import file_sha256


@pytest.fixture
def project(tmp_path):
    p = tmp_path / "projects" / "P-CREATOR"
    for sub in ("inputs", "plan", "exports"):
        (p / sub).mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": p.name, "status": "implemented",
        "delivery": {"fps": 30}, "timingDriver": "speech", "exports": []}))
    (p / "inputs/script.txt").write_text("第二天交付。")
    return p


def upload(p, data, name="take.wav"):
    return api.upload_project_audio(p.parent.parent, p.name, filename=name, data=data)


def test_bad_upload_and_format_change_preserve_original(tmp_path, project):
    orig = _make_wav_bytes(0.7)
    upload(project, orig)
    with pytest.raises(api.WorkbenchError) as err:
        upload(project, b"not audio")
    assert err.value.code == "INVALID_AUDIO"
    assert (project / "inputs/voice.wav").read_bytes() == orig
    mp3 = project / "alt.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=d=1", str(mp3)], check=True)
    upload(project, mp3.read_bytes(), "alt.mp3")
    assert not (project / "inputs/voice.wav").exists()
    tracks = api.voice_book_api(tmp_path, project.name)["tracks"]
    assert tracks[0]["name"] == "voice.mp3" and tracks[0]["current"]
    assert (project / tracks[1]["path"]).read_bytes() == orig
    (project / tracks[1]["path"]).write_bytes(b"tampered")
    assert len(api.voice_book_api(tmp_path, project.name)["tracks"]) == 1


def test_alignment_retains_both_voices_and_detects_stale_script(project, tmp_path, monkeypatch):
    script = project / "inputs/script.txt"
    audio = project / "inputs/voice.wav"
    timestamps = project / "plan/audio-timestamps.json"
    for i in range(2):
        upload(project, _make_wav_bytes(1 + i * 0.5))
        if i:
            assert not first_cut._matches_inputs(json.loads(timestamps.read_text()), audio, script.read_text(), timestamps)
        units = [{"text": c, "start": (n + i) * 0.1, "end": (n + i + 1) * 0.1}
                 for n, c in enumerate("第二天交付")]
        monkeypatch.setitem(align_audio.ENGINES, "test", lambda *_: (units, "local-test"))
        assert align_audio.main(["--project", str(project), "--engine", "test", "--audio", str(audio),
                                "--script", str(script), "--fps", "30", "--out", str(timestamps)]) == 0
    data = ops_registry.call("project.voice_book", {"projectId": project.name}, ops_registry.Ctx(root=tmp_path))["result"]
    current, prior = data["tracks"]
    assert current["alignment"] == "verified" and current["scriptMatches"]
    assert prior["sentences"][0]["startShiftMs"] == 100 and prior["sentences"][0]["endShiftMs"] == 100
    ts = json.loads(timestamps.read_text())
    assert first_cut._matches_inputs(ts, audio, script.read_text(), timestamps)
    script.write_text("第五天交付。")
    assert not first_cut._matches_inputs(ts, audio, script.read_text(), timestamps)
    assert api.voice_book_api(tmp_path, project.name)["tracks"][0]["scriptMatches"] is False


def test_evidence_follows_exact_text_and_rejects_stale_writes(tmp_path, project):
    ctx = ops_registry.Ctx(root=tmp_path)
    params = {"projectId": project.name}
    (project / "plan/storyboard.json").write_text(json.dumps({"scenes": [{"sceneId": "scene",
        "shots": [{"shotId": "S1", "assetRef": "photo", "license": "reference-only"}]}]}))
    data = ops_registry.call("project.evidence", params, ctx)["result"]
    assert data["summary"]["violations"] == 1 and data["summary"]["flaggedWithoutSource"] == 1
    assert data["assets"][0]["location"] == "S1.assetRef"
    payload = {**params, "revision": data["revision"], "scriptSha256": data["scriptSha256"],
               "lineId": data["lines"][0]["id"], "source": "演示稿第 1 页"}
    after = ops_registry.call("project.cite", payload, ctx)["result"]
    assert after["summary"]["flaggedWithoutSource"] == 0
    with pytest.raises(ops_registry.OpError) as exc:
        ops_registry.call("project.cite", payload, ctx)
    assert exc.value.code == "EVIDENCE_CHANGED"
    (project / "inputs/script.txt").write_text("第三天交付。")
    with pytest.raises(api.WorkbenchError) as err:
        api.evidence_api(tmp_path, project.name, dict(payload, revision=after["revision"]), write=True)
    assert err.value.code == "EVIDENCE_CHANGED"
    revised = api.evidence_api(tmp_path, project.name)
    assert revised["lines"][0]["source"] == "" and revised["unmatched"][0]["source"] == payload["source"]


def test_protects_locked_project_and_outside_target(project, tmp_path):
    (project / "project.json").write_text('{"status":"approved"}')
    with pytest.raises(api.WorkbenchError, match="已验收"):
        upload(project, _make_wav_bytes())
    with pytest.raises(api.WorkbenchError, match="已验收"):
        api.evidence_api(tmp_path, project.name, {}, write=True)
    (project / "plan/evidence.json").symlink_to(tmp_path / "outside")
    with pytest.raises(api.WorkbenchError, match="路径"):
        api.evidence_api(tmp_path, project.name)
    assert not (tmp_path / "outside").exists()


def export(p: Path, version, *, duration=1, tone=220, text="今天", start=0.1):
    path = p / "exports" / f"{version}.mp4"
    args = ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color=c=red:s=96x64:r=30:d={duration}"]
    if tone:
        args += ["-f", "lavfi", "-i", f"sine=frequency={tone}:duration={duration}", "-c:a", "aac"]
    subprocess.run(args + ["-c:v", "libx264", "-pix_fmt", "yuv420p", str(path)], check=True)
    rec = {"version": version, "path": f"exports/{version}.mp4", "sha256": file_sha256(path)}
    cfg = json.loads((p / "project.json").read_text())
    timeline = project_timeline.timeline_content(p, cfg)
    timeline.update(totalFrames=round(duration * 30), durationSec=duration,
                    shots=[{"shotId": "S1", "sceneId": "SC1", "title": "标题", "startSec": 0, "endSec": duration,
                            "startFrame": 0, "endFrameExclusive": round(duration * 30)}],
                    sentences=[{"text": text, "startSec": start, "endSec": 0.8}], sentenceSource="timing-captions")
    project_timeline.save_snapshot(p, rec, timeline)
    cfg["exports"].append(rec)
    (p / "project.json").write_text(json.dumps(cfg))


def test_diff_catches_audio_and_cues_without_visual_change(project, tmp_path):
    export(project, "v001")
    export(project, "v002", tone=660, start=0.25)
    result = api.version_diff_api(tmp_path, project.name, "v001", "v002")
    assert result["changedFrames"] == 0 and result["audio"]["state"] == "changed"
    assert result["speech"]["ranges"][0]["startShiftMs"] == 150
    assert result["affectedShots"][0]["kinds"] == ["audio", "speech"]
    (project / "exports/v002.review.json").unlink()
    assert api.version_diff_api(tmp_path, project.name, "v001", "v002")["speech"]["state"] == "unknown"
    (project / "exports/v002.mp4").write_bytes(b"replaced")
    with pytest.raises(api.WorkbenchError) as exc:
        api.version_diff_api(tmp_path, project.name, "v001", "v002")
    assert exc.value.code == "VIDEO_MISMATCH"


def test_diff_counts_trimmed_tail_and_missing_audio(project, tmp_path):
    export(project, "v001")
    export(project, "v002", duration=1.5, tone=None, text="明天")
    result = api.version_diff_api(tmp_path, project.name, "v001", "v002")
    assert result["framesByVersion"] == [30, 45]
    assert result["changedFrames"] == 15
    assert result["speech"]["ranges"][0]["after"] == "明天"
    assert result["audio"]["state"] == "removed"
