import json

from tests.media import make_video
from tools import ref_import as ri


def _states(res):
    return {c.name: c.state for c in res.checks}


def test_import_moves_file_and_writes_source_json(tmp_path):
    (tmp_path / "inbox").mkdir()
    src = make_video(tmp_path / "inbox" / "x.mp4", seconds=1.0)
    ref = tmp_path / "references" / "REF-001"
    res = ri.import_ref(src, ref, note="用户提供的标杆")
    assert res.final_status() == "pass", res.issues
    assert not src.exists() and (ref / "source" / "ref.mp4").exists()
    meta = json.loads((ref / "source.json").read_text(encoding="utf-8"))
    assert meta["id"] == "REF-001" and meta["license"] == "study-only"
    assert len(meta["sha256"]) == 64 and meta["originalName"] == "x.mp4"
    assert meta["video"]["width"] == 270 and meta["video"]["fps"] == 30 and meta["video"]["frames"] == 30
    assert meta["audio"]["present"] is True and meta["accessibility"] == "complete"
    assert meta["note"] == "用户提供的标杆" and meta["nonOriginal"] == []
    assert _states(res) == {"decode": "pass", "audio-present": "pass", "constant-frame-rate": "pass"}


def test_reimport_same_file_is_idempotent(tmp_path):
    src = make_video(tmp_path / "a.mp4", seconds=1.0)
    ref = tmp_path / "REF-001"
    ri.import_ref(src, ref)
    meta1 = json.loads((ref / "source.json").read_text(encoding="utf-8"))
    meta1["nonOriginal"] = [{"what": "频道角标", "region": [0, 0, 10, 10]}]
    (ref / "source.json").write_text(json.dumps(meta1, ensure_ascii=False), encoding="utf-8")
    res = ri.import_ref(None, ref)  # 原片已在档案中：只重新核验，不丢失人工登记
    assert res.final_status() == "pass"
    assert json.loads((ref / "source.json").read_text(encoding="utf-8"))["nonOriginal"] == meta1["nonOriginal"]


def test_conflicting_file_is_refused(tmp_path):
    ref = tmp_path / "REF-001"
    ri.import_ref(make_video(tmp_path / "a.mp4", seconds=1.0), ref)
    other = make_video(tmp_path / "b.mp4", seconds=2.0)
    res = ri.import_ref(other, ref)
    assert res.final_status() == "fail" and res.issues[0]["code"] == "ARTIFACT_CONFLICT"
    assert other.exists()


def test_missing_source_fails(tmp_path):
    res = ri.import_ref(tmp_path / "nope.mp4", tmp_path / "REF-001")
    assert res.final_status() == "fail" and res.issues[0]["code"] == "ARTIFACT_MISSING"


def test_silent_video_is_incomplete_but_imported(tmp_path):
    src = make_video(tmp_path / "s.mp4", seconds=1.0, audio=None)
    res = ri.import_ref(src, tmp_path / "REF-002")
    meta = json.loads((tmp_path / "REF-002" / "source.json").read_text(encoding="utf-8"))
    assert meta["audio"]["present"] is False
    assert _states(res)["audio-present"] == "needs-review"
