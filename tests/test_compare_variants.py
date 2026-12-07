import json
import subprocess

import pytest

from tests.media import make_video
from tools import compare_variants as cv


def _setup_project(root, pid, *, mode, hold_sec, static_sec, blanks, video_dur=2.0):
    p = root / pid
    (p / "exports").mkdir(parents=True)
    (p / "checks").mkdir(parents=True)
    (p / "composition").mkdir(parents=True)
    vid = p / "exports/v001.mp4"
    make_video(vid, seconds=video_dur)
    (p / "project.json").write_text(json.dumps({
        "projectId": pid,
        "creativeMode": mode,
        "exports": [{"version": "v001", "path": "exports/v001.mp4"}],
    }), encoding="utf-8")
    (p / "checks/output.json").write_text(json.dumps({
        "status": "pass",
        "checks": [
            {"name": "static-run", "state": "pass", "value": {"sec": static_sec, "frames": round(static_sec * 30)}},
            {"name": "blank-run", "state": "pass", "value": blanks},
            {"name": "loudness", "state": "pass", "value": {"I": -16.1, "TP": -3.2, "LRA": 4.1}},
        ],
    }), encoding="utf-8")
    timing = {"labelHolds": [{"cue": "c1", "holdSec": hold_sec}]}
    (p / "composition/timing.js").write_text(f"window.TIMING = Object.freeze({json.dumps(timing)});\n", encoding="utf-8")
    return p


def test_blind_assign_is_deterministic_and_flips():
    a = cv.blind_assign(42, "MIG", "EVOLVE")
    b = cv.blind_assign(42, "MIG", "EVOLVE")
    assert a == b
    assert {a["X"]["slot"], a["Y"]["slot"]} == {"a", "b"}
    # 找到能产生相反映射的种子
    flipped = next(cv.blind_assign(s, "MIG", "EVOLVE") for s in range(100)
                   if cv.blind_assign(s, "MIG", "EVOLVE")["order"] != a["order"])
    assert flipped["order"] != a["order"]


def test_extract_project_metrics_reads_output_and_timing(tmp_path):
    p = _setup_project(tmp_path, "PROJECT-S2-MIG-3", mode="faithful", hold_sec=1.25, static_sec=0.9, blanks=[])
    m = cv.extract_project_metrics(p)
    assert m["projectId"] == "PROJECT-S2-MIG-3"
    assert m["staticRunSec"] == 0.9
    assert m["loudnessLufs"] == -16.1
    assert m["blankRunCount"] == 0
    assert m["labelHoldMinSec"] == 1.25
    assert m["durationSec"] == pytest.approx(2.0, abs=0.2)


def test_compare_variants_blind_isolates_identity_and_renders_media(tmp_path, monkeypatch):
    pa = _setup_project(tmp_path, "PROJECT-S2-MIG-3", mode="faithful", hold_sec=1.1, static_sec=1.2, blanks=[])
    pb = _setup_project(tmp_path, "PROJECT-S2-EVOLVE", mode="evolve", hold_sec=1.6, static_sec=0.8, blanks=[])
    out = tmp_path / "compare-out"

    def fake_measure(args, cache, key_inputs, cwd):
        if args[0] == "events":
            return {"duration": 2.0, "windows": [{"start": 0.4, "end": 0.8, "what": ["appear r1c1"]}],
                    "holds": [{"t": 1.0, "seconds": 0.8}]}
        return {"luma_ratio": 1.0, "contrast_ratio": 1.0, "saturation_ratio": 1.0, "warmth_diff": 0.0, "same_look": True}

    monkeypatch.setattr(cv, "measure_cached", fake_measure)
    res = cv.compare_variants(pa, pb, out, blind=True, seed=7, video=True)
    assert res.final_status() == "pass", res.issues

    local = out / "local"
    assert (out / "compare.json").exists() and (out / "compare.md").exists()
    assert (local / "blind-key.json").exists()
    assert (local / "blind-side-by-side.mp4").exists()
    assert (local / "blind-pairs.png").exists()

    # 盲序文件严禁泄露真实项目名与模式关键词
    blind_text = (local / "blind-compare.json").read_text(encoding="utf-8") + "\n" + (local / "blind-compare.md").read_text(encoding="utf-8")
    for leak in ("PROJECT-S2-MIG-3", "PROJECT-S2-EVOLVE", "faithful", "evolve"):
        assert leak not in blind_text
    assert "Version X" in blind_text and "Version Y" in blind_text
    # ffprobe 确认盲序视频可读
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                                str(local / "blind-side-by-side.mp4")], capture_output=True, text=True, check=True).stdout)
    assert dur == pytest.approx(2.0, abs=0.25)
