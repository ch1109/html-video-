import json
from pathlib import Path

from tools import emit_timing as et
from tools import export_srt as es
from tools._fingerprint import composition_fingerprint

TS = {"fps": 30, "tokens": [
    {"text": "新", "punct": "", "startFrame": 0, "endFrameExclusive": 10},
    {"text": "政", "punct": "，", "startFrame": 10, "endFrameExclusive": 20},
    {"text": "五", "punct": "", "startFrame": 25, "endFrameExclusive": 30},
    {"text": "类", "punct": "。", "startFrame": 30, "endFrameExclusive": 40}]}
SB = {"fps": 30, "audioOffsetFrames": 5, "scenes": [{"sceneId": "SC-01", "shots": [
    {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 25},
    {"shotId": "S002", "startFrame": 25, "endFrameExclusive": 60}]}]}


def _speech_project(tmp_path: Path, *, driver: str = "speech") -> Path:
    p = tmp_path / "P"
    for d in ("plan", "composition", "exports"):
        (p / d).mkdir(parents=True)
    (p / "plan/storyboard.json").write_text(json.dumps(SB), encoding="utf-8")
    (p / "plan/audio-timestamps.json").write_text(json.dumps(TS), encoding="utf-8")
    (p / "composition/index.html").write_text("<html></html>", encoding="utf-8")
    (p / "project.json").write_text(json.dumps({"projectId": "P", "engine": "hyperframes", "timingDriver": driver}))
    assert et.emit(p).final_status() == "pass"
    (p / "exports/v001.mp4").write_bytes(b"x")
    pj = json.loads((p / "project.json").read_text())
    pj["exports"] = [{"version": "v001", "path": "exports/v001.mp4",
                      "compositionFingerprint": composition_fingerprint(p / "composition")}]
    (p / "project.json").write_text(json.dumps(pj))
    return p


def _parse_srt(text: str) -> list[tuple[str, str, str]]:
    out = []
    for block in text.strip().split("\n\n"):
        _, times, body = block.split("\n", 2)
        a, b = times.split(" --> ")
        out.append((a, b, body))
    return out


def test_srt_matches_timing_js_captions(tmp_path):
    p = _speech_project(tmp_path)
    res = es.build_srt(p)
    assert res.final_status() == "pass", res.issues
    srt = (p / "exports/v001.srt").read_text(encoding="utf-8")
    caps = et.read_timing(p / "composition/timing.js")["captions"]
    assert caps == et.build_timing(SB, TS)["captions"]   # 读回的就是 emit 写入的分组
    rows = _parse_srt(srt)
    assert [r[2] for r in rows] == [c["text"] for c in caps] == ["新政", "五类"]
    assert [(r[0], r[1]) for r in rows] == [(es.srt_time(c["startFrame"], 30), es.srt_time(c["endFrameExclusive"], 30))
                                            for c in caps]
    assert rows[0][:2] == ("00:00:00,167", "00:00:01,000") and rows[1][:2] == ("00:00:01,000", "00:00:01,500")
    assert not srt.startswith("﻿")


def test_srt_refuses_when_project_changed_after_render(tmp_path):
    p = _speech_project(tmp_path)
    (p / "composition/index.html").write_text("<html>改过</html>", encoding="utf-8")
    res = es.build_srt(p)
    assert res.metrics["state"] == "skipped" and "错位" in res.metrics["reason"]
    assert not (p / "exports/v001.srt").exists()


def test_srt_not_applicable_cases(tmp_path):
    p = _speech_project(tmp_path / "music", driver="music")
    assert es.build_srt(p).metrics["state"] == "not-applicable"
    p2 = _speech_project(tmp_path / "nofile")
    (p2 / "composition/timing.js").unlink()
    assert es.build_srt(p2).metrics["state"] == "not-applicable"


def test_read_timing_both_formats(tmp_path):
    js = tmp_path / "t.js"
    js.write_text(et.HEADER + 'window.TIMING = Object.freeze({\n  "fps": 30, "captions": []\n});\n', encoding="utf-8")
    ts = tmp_path / "t.ts"
    ts.write_text(et.HEADER + 'export const TIMING = {\n  "fps": 25\n} as const;\n', encoding="utf-8")
    assert et.read_timing(js) == {"fps": 30, "captions": []}
    assert et.read_timing(ts) == {"fps": 25}
    (tmp_path / "bad.js").write_text("window.X = 1;")
    assert et.read_timing(tmp_path / "bad.js") is None


def test_srt_time_rounding():
    assert es.srt_time(0, 30) == "00:00:00,000"
    assert es.srt_time(1, 30) == "00:00:00,033"
    assert es.srt_time(30 * 3725 + 15, 30) == "01:02:05,500"


def test_cli_version_selection(tmp_path, capsys):
    p = _speech_project(tmp_path)
    assert es.main(["--project", str(p), "--version", "v009"]) == 1
    assert es.main(["--project", str(p), "--version", "v001", "--out", str(tmp_path / "o.srt")]) == 0
    assert (tmp_path / "o.srt").read_text(encoding="utf-8").startswith("1\n00:00:00,167")


def _set_index(p: Path, html: str) -> None:
    """改工程后同步导出指纹，模拟「成片就是用这份工程渲染的」。"""
    (p / "composition/index.html").write_text(html, encoding="utf-8")
    pj = json.loads((p / "project.json").read_text())
    pj["exports"][0]["compositionFingerprint"] = composition_fingerprint(p / "composition")
    (p / "project.json").write_text(json.dumps(pj))


def test_srt_note_does_not_claim_burned_captions_without_caption_layer(tmp_path):
    p = _speech_project(tmp_path)          # 工程里没有字幕层
    res = es.build_srt(p)
    assert res.metrics["state"] == "written"
    assert res.metrics["burned"] is None
    assert "成片已烧录字幕" not in res.metrics["note"]


def test_srt_note_claims_burned_captions_when_caption_layer_rendered(tmp_path):
    p = _speech_project(tmp_path)
    _set_index(p, '<html><div id="captions" class="clip"></div></html>')
    res = es.build_srt(p)
    assert res.metrics["burned"] is True
    assert "成片已烧录字幕" in res.metrics["note"]


def test_srt_accepts_director_version_recorded_by_previous_fingerprint_algorithm(tmp_path):
    from tools._fingerprint import director_fingerprint_legacy
    p = _speech_project(tmp_path)
    (p / "output_video.html").write_text("<html>导演</html>", encoding="utf-8")
    pj = json.loads((p / "project.json").read_text())
    pj["engine"] = "html-director"
    pj["exports"][0]["compositionFingerprint"] = director_fingerprint_legacy(p)
    (p / "project.json").write_text(json.dumps(pj))
    assert es.build_srt(p).metrics["state"] == "written"


def test_director_embedded_subtitles_match_chapter_frames(tmp_path):
    from tools._fingerprint import director_fingerprint
    from tools import project_timeline

    p = _speech_project(tmp_path)
    (p / "composition/timing.js").unlink()
    page = p / "output_video.html"
    page.write_text('<script>\nconst SUBTITLES = [\n  [0.09, 1.01, "等一个月。"],\n];\n</script>')
    pj = json.loads((p / "project.json").read_text())
    pj["engine"] = "html-director"
    pj["exports"][0]["compositionFingerprint"] = director_fingerprint(p)
    (p / "project.json").write_text(json.dumps(pj))
    assert es.build_srt(p).metrics["count"] == 1
    assert _parse_srt((p / "exports/v001.srt").read_text()) == [("00:00:00,100", "00:00:01,033", "等一个月。")]
    lines, _ = project_timeline._sentences(p, SB, es.engine_registry.for_project(pj), 30)
    assert [(c["startFrame"], c["endFrameExclusive"], c["text"]) for c in lines] == [(3, 31, "等一个月。")]
    page.write_text(page.read_text().replace("一个月", "两个月"))
    assert es.build_srt(p).metrics["state"] == "skipped"
    assert "等一个月。" in (p / "exports/v001.srt").read_text()


def test_director_rejects_ambiguous_or_dynamic_subtitles(tmp_path):
    for table in ['[[0,1,"甲"], [0.5,2,"乙"]]', '[[0,1,getText()]]', '[[1,1,"甲"]]', '[[0,1,""]]']:
        (tmp_path / "output_video.html").write_text(f"const SUBTITLES = {table};")
        assert es.director_captions(tmp_path, 30) == []
