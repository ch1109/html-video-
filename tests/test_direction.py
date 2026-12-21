"""只用临时工作区验证用户偏好、分镜预演、缓存和派生画幅。"""
import json
from pathlib import Path

import pytest

from tools import animatic, brief, ops_registry as ops, workbench_api as api, _media
from tools._fingerprint import file_sha256
from tests.test_creator import export


@pytest.fixture
def proj(tmp_path):
    p = tmp_path / "projects" / "DEMO"
    for d in ("inputs", "plan", "exports"):
        (p / d).mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": p.name, "title": "预演测试", "exports": [],
        "styleRef": "STYLE-DEMO@1", "delivery": {"fps": 30, "width": 1080, "height": 1920}}))
    (p / "inputs/script.txt").write_text("一条河。两座桥。")
    return p


def test_memories_only_follow_explicit_user_scope(tmp_path, proj):
    (tmp_path / "system").symlink_to(Path(__file__).resolve().parents[1] / "system")
    export(proj, "v001")
    ctx = ops.Ctx(root=tmp_path)
    assert api.preferences_api(tmp_path)["items"] == []
    body = {"revision": api.preferences_api(tmp_path)["revision"], "action": "add", "category": "节奏",
            "projectId": proj.name, "version": "v001", "scope": "style", "direction": "keep",
            "timeSec": .5, "sha256": file_sha256(proj / "exports/v001.mp4"), "note": "慢半拍再揭晓"}
    with pytest.raises(ops.OpError) as err:
        ops.call("studio.edit_preferences", body, ctx)
    assert err.value.code == "HUMAN_ONLY"
    saved = api.preferences_api(tmp_path, body, write=True)
    with pytest.raises(api.WorkbenchError) as err:
        api.preferences_api(tmp_path, body, write=True)
    assert err.value.code == "PREFERENCES_CHANGED"
    assert "慢半拍再揭晓" in brief.build(tmp_path, project_id=proj.name)["text"]
    assert "慢半拍再揭晓" not in brief.build(tmp_path)["text"]
    assert len(ops.call("studio.preferences", {"projectId": proj.name}, ctx)["result"]["items"]) == 1
    item = saved["items"][0]
    for action in ("pause", "resume", "remove"):
        saved = api.preferences_api(tmp_path, {"action": action, "id": item["id"], "revision": saved["revision"]}, write=True)
        assert ("慢半拍再揭晓" in brief.build(tmp_path, project_id=proj.name)["text"]) == (action == "resume")
    (proj / "exports/v001.mp4").write_bytes(b"replaced")
    with pytest.raises(api.WorkbenchError, match="不符"):
        api.preferences_api(tmp_path, {**body, "revision": saved["revision"]}, write=True)


def test_no_board_estimated_without_writes_and_gap_review(tmp_path, proj):
    out = api.animatic_api(tmp_path, proj.name)
    assert out["source"] == "estimated" and len(out["shots"]) == 2
    assert not list((proj / "plan").iterdir()) and not (proj / "previews").exists()
    path = proj / "plan/storyboard.json"
    board = {"scenes": [{"title": "桥", "shots": [{"startFrame": 5, "endFrameExclusive": 24}]}]}
    path.write_text(json.dumps(board))
    assert api.animatic_api(tmp_path, proj.name)["shots"][0]["gap"]
    board["scenes"][0]["shots"].append({"startFrame": 20, "endFrameExclusive": 29})
    path.write_text(json.dumps(board))
    with pytest.raises(api.WorkbenchError, match="重叠"):
        api.animatic_api(tmp_path, proj.name)


def test_captions_follow_delayed_voice_once(proj):
    from tests.test_workbench import _make_wav_bytes
    (proj / "inputs/voice.wav").write_bytes(_make_wav_bytes(.8))
    board = {"fps": 30, "audioOffsetFrames": 12, "scenes": [{"title": "河岸", "shots": [
        {"startFrame": 0, "endFrameExclusive": 36, "cues": [{"frame": 12, "anchor": {"text": "一"}}]}]}]}
    (proj / "plan/storyboard.json").write_text(json.dumps(board))
    ts = {"tokens": [{"text": "一", "startFrame": 0, "endFrameExclusive": 4},
                     {"text": "条河", "startFrame": 4, "endFrameExclusive": 18}]}
    (proj / "plan/audio-timestamps.json").write_text(json.dumps(ts))
    data = animatic.plan(proj)
    assert data["audio"]["offsetFrames"] == 12
    assert data["shots"][0]["lines"] == [{"text": "一条河", "startFrame": 12, "endFrameExclusive": 30}]
    cue = data["shots"][0]["cues"][0]
    assert cue["frame"] == 12 and cue["label"] == "一条河"


def test_export_reuses_unaffected_shot_and_never_approves(tmp_path, proj):
    (tmp_path / "tools").symlink_to(Path(__file__).resolve().parents[1] / "tools")
    from tests.test_workbench import _make_wav_bytes
    (proj / "inputs/voice.wav").write_bytes(_make_wav_bytes(.8))
    path = proj / "plan/storyboard.json"
    board = {"fps": 30, "scenes": [{"title": text, "shots": [{"startFrame": i * 15, "endFrameExclusive": i * 15 + 15}]}
                                     for i, text in enumerate(("河岸", "桥"))]}
    path.write_text(json.dumps(board))
    before = (proj / "project.json").read_bytes()
    rev = animatic.plan(proj)["revision"]
    first = animatic.export_board(proj, revision=rev)
    assert first["frames"] == 30 and first["rendered"] == 2
    assert _media.audio_stream(_media.probe(tmp_path / first["url"].removeprefix("/files/")))
    board["scenes"][1]["title"] = "桥下"
    path.write_text(json.dumps(board))
    with pytest.raises(ValueError, match="变更"):
        animatic.export_board(proj, revision=rev)
    second = animatic.export_board(proj)
    assert second["reused"] == 1 and first["sha256"] != second["sha256"]
    ctx = ops.Ctx(root=tmp_path)
    job = ops.call("project.export_animatic", {"projectId": proj.name}, ctx)["result"]
    done = ops.wait_job(ctx, job["id"], timeout=30)
    assert done["status"] == "done" and done["metrics"]["reused"] == 2
    assert done["artifactUrl"] == second["url"]
    assert (proj / "project.json").read_bytes() == before and not list((proj / "exports").iterdir())


@pytest.mark.parametrize("aspect", ["9:16", "16:9", "4:5", "1:1"])
def test_format_preserves_registered_original(tmp_path, proj, aspect):
    export(proj, "v001", duration=.5)
    original = file_sha256(proj / "exports/v001.mp4")
    cfg = (proj / "project.json").read_bytes()
    result = animatic.reframe(proj, "v001", aspect)
    assert result["frames"] == 15 and result["size"] == animatic.FORMATS[aspect]
    assert (tmp_path / result["url"].removeprefix("/files/")).is_file()
    assert result["sourceSha256"] == file_sha256(proj / "exports/v001.mp4") == original
    assert (proj / "project.json").read_bytes() == cfg
    (proj / "exports/v001.mp4").write_bytes(b"replaced")
    with pytest.raises(ValueError, match="不符"):
        animatic.reframe(proj, "v001", aspect)
