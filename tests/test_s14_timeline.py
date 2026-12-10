#!/usr/bin/env python3
"""S14-M1：元数据推断统一、只读保护、项目时间线与版本绑定。全部在 tmp_path 沙箱里跑。"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

import pytest

from tools import first_cut, project_meta, project_timeline, workbench_api as api
from tools._fingerprint import director_fingerprint, director_fingerprint_matches, director_fingerprint_pre_s14


def _legacy_director(root: Path) -> Path:
    """无 project.json 的老导演项目（CRS 形态）：根目录 script.txt + timing.json acts。"""
    p = root / "projects" / "PROJECT-OLD-DIR"
    (p / "exports").mkdir(parents=True)
    (p / "output_video.html").write_text("<title>老导演片</title>", encoding="utf-8")
    (p / "script.txt").write_text("第一句旁白。第二句旁白。\n", encoding="utf-8")
    (p / "timing.json").write_text(json.dumps({"fps": 30, "totalSec": 10, "acts": [
        {"id": "ACT1", "startSec": 0, "endSec": 4}, {"id": "ACT2", "startSec": 4, "endSec": 10}]}), encoding="utf-8")
    (p / "exports" / "old-v003.mp4").write_bytes(b"x" * 64)
    return p


def _tokens(text: str, start: float, step: float, fps: int = 30) -> list[dict]:
    out, t = [], start
    for ch in text:
        if ch in "，。":
            out[-1]["punct"] = ch
            continue
        out.append({"text": ch, "punct": "", "start": round(t, 3), "end": round(t + step, 3),
                    "startFrame": int(t * fps), "endFrameExclusive": int((t + step) * fps) + 1})
        t += step
    return out


def _director_project(root: Path) -> Path:
    p = root / "projects" / "P-NEW-DIR"
    (p / "plan").mkdir(parents=True)
    (p / "exports").mkdir()
    (p / "output_video.html").write_text("<title>新导演片</title><script>/*v1*/</script>", encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("STYLE-002@1.0.0", encoding="utf-8")
    sb = {"fps": 30, "timingDriver": "speech", "scenes": [
        {"sceneId": "SC01", "title": "开场", "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 60}]},
        {"sceneId": "SC02", "title": "对比", "shots": [{"shotId": "S002", "startFrame": 60, "endFrameExclusive": 150,
                                                       "cues": [{"name": "right-in", "frame": 90}]}]}]}
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    ts = {"tokens": _tokens("同一笔钱，三天付出。卡了一个月。", 0.5, 0.3)}
    (p / "plan" / "audio-timestamps.json").write_text(json.dumps(ts, ensure_ascii=False), encoding="utf-8")
    (p / "exports" / "v001.mp4").write_bytes(b"y" * 64)
    cfg = {"projectId": "P-NEW-DIR", "title": "新导演片", "engine": "html-director", "timingDriver": "speech",
           "status": "awaiting_review", "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "required"},
           "exports": [{"version": "v001", "path": "exports/v001.mp4", "compositionFingerprint": director_fingerprint(p)}]}
    (p / "project.json").write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
    return p


@pytest.fixture()
def root(tmp_path: Path) -> Path:
    r = tmp_path / "ws"
    (r / "projects").mkdir(parents=True)
    return r


def test_legacy_director_inferred_once(root: Path):
    p = _legacy_director(root)
    detail_cfg = project_meta.load_cfg(p)
    pipe = first_cut.get_project_pipeline_status(root, "PROJECT-OLD-DIR")
    assert detail_cfg["timingDriver"] == pipe["timingDriver"] == "speech"
    steps = {s["key"]: s for s in pipe["steps"]}
    assert steps["script"]["state"] == "done"          # 根目录 script.txt 也算
    assert steps["render"]["state"] == "done"          # 扫描到 exports/*.mp4


def test_readonly_guards(root: Path):
    p = _legacy_director(root)
    with pytest.raises(api.WorkbenchError) as ei:
        api.save_storyboard(root, "PROJECT-OLD-DIR", {"fps": 30, "scenes": []})
    assert ei.value.status == 409 and ei.value.code == "PROJECT_READONLY"
    assert not (p / "plan" / "storyboard.json").exists()
    with pytest.raises(api.WorkbenchError) as ei:
        api.draft_storyboard_api(root, "PROJECT-OLD-DIR", {})
    assert ei.value.code == "PROJECT_READONLY"
    # 归档的正式项目也只读
    q = _director_project(root)
    cfg = json.loads((q / "project.json").read_text(encoding="utf-8"))
    cfg["archived"] = True
    (q / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    assert "归档" in (project_meta.readonly_reason(q) or "")


def test_timeline_from_acts_for_legacy(root: Path):
    _legacy_director(root)
    tl = project_timeline.build(root, "PROJECT-OLD-DIR")
    assert tl["shotSource"] == "timing-acts"
    assert [s["sceneId"] for s in tl["shots"]] == ["ACT1", "ACT2"]
    assert tl["binding"]["state"] == "no-record"
    assert tl["readonly"]


def test_timeline_sentences_and_binding(root: Path):
    p = _director_project(root)
    tl = project_timeline.build(root, "P-NEW-DIR")
    assert tl["shotSource"] == "storyboard" and tl["sentenceSource"] == "audio-timestamps"
    assert [s["text"] for s in tl["sentences"]] == ["同一笔钱", "三天付出", "卡了一个月"]
    assert tl["sentences"][0]["sceneId"] == "SC01" and tl["sentences"][2]["sceneId"] == "SC02"
    assert tl["binding"] == {"version": "v001", "state": "in-sync", "detail": "正在编辑 v001 对应的工程"}
    assert tl["shots"][1]["cues"][0]["name"] == "right-in"
    # 改分镜 → 已改动
    sb_path = p / "plan" / "storyboard.json"
    sb = json.loads(sb_path.read_text(encoding="utf-8"))
    sb["scenes"][1]["shots"][0]["cues"][0]["frame"] = 99
    sb_path.write_text(json.dumps(sb), encoding="utf-8")
    assert project_timeline.build(root, "P-NEW-DIR")["binding"]["state"] == "edited-since"
    with pytest.raises(project_timeline.TimelineError):
        project_timeline.build(root, "P-NEW-DIR", "v009")


def test_pre_s14_fingerprint_still_matches_but_storyboard_edit_detected(root: Path):
    p = _director_project(root)
    old_fp = director_fingerprint_pre_s14(p)
    assert old_fp != director_fingerprint(p)
    assert director_fingerprint_matches(p, old_fp)
    cfg = json.loads((p / "project.json").read_text(encoding="utf-8"))
    cfg["exports"][0]["compositionFingerprint"] = old_fp
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    assert project_timeline.build(root, "P-NEW-DIR")["binding"]["state"] == "in-sync"
    later = time.time() + 5
    os.utime(p / "plan" / "storyboard.json", (later, later))
    assert project_timeline.build(root, "P-NEW-DIR")["binding"]["state"] == "edited-since"


def test_version_diff_ranges_and_summary():
    from tools import version_diff as vd
    scores = [1.0] * 10 + [0.98, 0.97] + [1.0] * 8 + [0.999] * 3
    assert vd.ranges_from(scores) == [(10, 12), (20, 23)]
    shots = [{"sceneId": "SC01", "shotId": "S1", "startFrame": 0, "endFrameExclusive": 15},
             {"sceneId": "SC02", "shotId": "S2", "startFrame": 15, "endFrameExclusive": 23}]
    s = vd.summarize(scores, shots, 30)
    assert s["changedFrames"] == 5
    assert [x["changedFrames"] for x in s["byShot"]] == [2, 3]
    assert s["headline"].startswith("画面改动只在 SC01")
    assert vd.summarize([1.0] * 5, shots, 30)["headline"] == "两版画面逐帧一致"


def test_feedback_carries_point_line_and_prompt(root: Path):
    """T1.6：批注自动带上画面位置与所在旁白句；位置越界丢弃；修订指令里能看到它们。截图失败（假 mp4）不影响记录。"""
    _director_project(root)
    out = api.add_feedback(root, "P-NEW-DIR", {"timeSec": 2.0, "fps": 30, "comment": "右侧晚半拍",
                                               "exportVersion": "v001", "point": {"x": 0.72, "y": 0.55}})
    it = out["item"]
    assert it["point"] == {"x": 0.72, "y": 0.55}
    assert it["line"] == "三天付出"
    assert "screenshot" not in it
    assert "旁白「三天付出」" in out["agentPrompt"] and "横 72%、纵 55%" in out["agentPrompt"]
    bad = api.add_feedback(root, "P-NEW-DIR", {"timeSec": 0.1, "fps": 30, "comment": "x", "point": {"x": 3, "y": 0.2}})["item"]
    assert "point" not in bad


def test_task_first_deliverable_and_sample_range(tmp_path: Path):
    """T4.1：第一步交付三选一；小样时长校验；Agent 的提示里写明第一步做什么。"""
    from tools import tasks
    t = tasks.create(tmp_path, {"title": "小样", "firstDeliverable": "sample", "sampleRange": "20–30"}, by="user", source="workbench")
    assert t["firstDeliverable"] == "sample" and t["sampleRange"] == {"minSec": 20.0, "maxSec": 30.0}
    assert "20–30 秒小样" in tasks.first_step_text(t)
    d = tasks.create(tmp_path, {"title": "默认"}, by="user", source="workbench")
    assert d["firstDeliverable"] == "full" and "sampleRange" not in d
    assert tasks.create(tmp_path, {"title": "分镜", "firstDeliverable": "storyboard"}, by="user", source="workbench")["firstDeliverable"] == "storyboard"
    for bad in ({"firstDeliverable": "x"}, {"firstDeliverable": "sample", "sampleRange": "30-20"},
                {"firstDeliverable": "sample", "sampleRange": "abc"}, {"firstDeliverable": "full", "sampleRange": "20-30"}):
        with pytest.raises(tasks.TaskError):
            tasks.create(tmp_path, {"title": "坏", **bad}, by="user", source="workbench")


def test_style_display_name():
    assert api.style_display_name("# STYLE-002《暗房审片台 · Obsidian Lightbox》设计规范") == "暗房审片台"
    assert api.style_display_name("# STYLE-001「冷灰钴蓝·图谱解说」— 候选 0.1.0") == "冷灰钴蓝"
    assert api.style_display_name("# STYLE-003@1.0.0 · 精密光学实验室（Chrono Optics Lab）") == "精密光学实验室"
    assert api.style_display_name("no heading") == ""


def test_style_of_falls_back_to_style_name(tmp_path: Path):
    """没有 styleRef、风格包里也没写编号时，按风格中文名认出用的是哪个风格（「参考它的风格」要用）。"""
    from tools import style_showcase as ss
    d = tmp_path / "styles" / "STYLE-002" / "versions" / "1.0.0"
    d.mkdir(parents=True)
    (d / "design.md").write_text("# STYLE-002《暗房审片台 · Obsidian Lightbox》设计规范\n", encoding="utf-8")
    proj = tmp_path / "projects" / "P-M3"
    proj.mkdir(parents=True)
    (proj / "STYLE_PACK.md").write_text("# STYLE_PACK — M3《暗房审片台：离岸穿透》原创短片风格规范\n", encoding="utf-8")
    assert ss._style_of({}, proj) == "STYLE-002"
    assert ss._style_of({"styleRef": "STYLE-003@1.0.0"}, proj) == "STYLE-003"
    (proj / "STYLE_PACK.md").write_text("# 无关风格\n", encoding="utf-8")
    assert ss._style_of({}, proj) == ""
