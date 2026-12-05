import json
import shutil
import subprocess

import pytest

from tools import ref_analyze as ra


def test_sections_split_at_cuts_and_cap_length():
    shots = [{"start": 0, "end": 21}, {"start": 21, "end": 50}, {"start": 50, "end": 70}, {"start": 70, "end": 200}]
    # 不跨越上限合并相邻镜头；单个超长镜头独占一段
    assert ra.sections(shots, max_sec=60) == [(0, 50), (50, 70), (70, 200)]


def test_assign_lines_by_overlap():
    shots = [{"start": 0, "end": 10}, {"start": 10, "end": 20}]
    lines = [{"text": "第一句", "start": 1, "end": 4}, {"text": "跨镜", "start": 8, "end": 13},
             {"text": "第三句", "start": 15, "end": 19}]
    assert ra.assign_lines(shots, lines) == [["第一句"], ["跨镜", "第三句"]]


def test_merge_events_keeps_absolute_times_and_sums_counts():
    a = {"start": 0, "end": 50, "counts": {"cut": 1, "appear": 2}, "windows": [{"start": 1, "end": 2, "what": ["x"]}],
         "holds": [{"t": 3, "seconds": 1}], "sound": {"strong_onsets": [0.5]}}
    b = {"start": 50, "end": 70, "counts": {"cut": 2}, "windows": [{"start": 55, "end": 56, "what": ["y"]}],
         "holds": [], "sound": {"strong_onsets": [60.1]}}
    m = ra.merge_events([a, b])
    assert m["counts"] == {"cut": 3, "appear": 2}
    assert [w["start"] for w in m["windows"]] == [1, 55] and m["strongOnsets"] == [0.5, 60.1]
    assert m["sections"] == [[0, 50], [50, 70]]


def test_clean_transcript_to_simplified_and_drops_empty():
    units = [{"text": " 創始人張一鳴 ", "start": 0.0, "end": 2.0}, {"text": "  ", "start": 2.0, "end": 2.5}]
    assert ra.clean_transcript(units) == [{"text": "创始人张一鸣", "start": 0.0, "end": 2.0}]


def test_cache_fresh_only_when_inputs_match(tmp_path):
    out = tmp_path / "x.json"
    assert not ra.fresh(out, {"a": 1})
    ra.write_with_inputs(out, {"v": 1}, {"a": 1})
    assert ra.fresh(out, {"a": 1}) and not ra.fresh(out, {"a": 2})
    assert json.loads(out.read_text(encoding="utf-8"))["v"] == 1


@pytest.mark.skipif(shutil.which("sandbox-exec") is None, reason="measure 在 macOS 沙箱中运行")
def test_shots_and_keyframes_on_synthetic_cut(tmp_path):
    # 两段纯色硬切：应测出 2 个镜头、生成 2 张关键帧与总览
    ref = tmp_path / "REF-T"
    (ref / "source").mkdir(parents=True)
    src = ref / "source" / "ref.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=160x284:r=25:d=2",
                    "-f", "lavfi", "-i", "color=c=blue:s=160x284:r=25:d=2", "-filter_complex",
                    "[0][1]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p", str(src)], check=True)
    (ref / "source.json").write_text(json.dumps({"id": "REF-T", "path": "source/ref.mp4", "sha256": "t"}),
                                     encoding="utf-8")
    res = ra.analyze(ref, steps=["shots", "keyframes"])
    assert res.final_status() == "pass", res.issues
    shots = json.loads((ref / "analysis" / "shots.json").read_text(encoding="utf-8"))["shots"]
    assert len(shots) == 2 and abs(shots[1]["start"] - 2.0) < 0.1
    assert shots[1]["startFrame"] == round(shots[1]["start"] * 25)
    assert len(list((ref / "keyframes").glob("shot-*.jpg"))) == 2 and (ref / "keyframes" / "overview.jpg").exists()


def test_group_lines_by_pause_and_length():
    chars = [{"text": c, "start": i * 0.2, "end": i * 0.2 + 0.18} for i, c in enumerate("今年五月")]
    chars += [{"text": c, "start": 2.0 + i * 0.2, "end": 2.0 + i * 0.2 + 0.18} for i, c in enumerate("他拒绝了")]
    lines = ra.group_lines(chars, gap=0.35, max_chars=30)
    assert [ln["text"] for ln in lines] == ["今年五月", "他拒绝了"]
    assert lines[1]["start"] == 2.0 and abs(lines[1]["end"] - 2.78) < 1e-9
    long = [{"text": "字", "start": i * 0.1, "end": i * 0.1 + 0.09} for i in range(10)]
    assert [len(ln["text"]) for ln in ra.group_lines(long, gap=0.35, max_chars=4)] == [4, 4, 2]
