#!/usr/bin/env python3
"""S14-M3：配方卡片（中文名、成片出处、预览片段）与「套到一镜试试」参数校验。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from tools import recipe_cards, workbench_api as api


def _recipe_project(root: Path, pid: str, engine: str, ref: str, *, archived: bool = False) -> Path:
    p = root / "projects" / pid
    (p / "plan").mkdir(parents=True)
    (p / "exports").mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-f", "lavfi", "-i", "color=c=gray:s=180x320:d=4:r=30",
                    "-pix_fmt", "yuv420p", str(p / "exports" / "v001.mp4")], check=True)
    sb = {"fps": 30, "scenes": [{"sceneId": "SC01", "recipeRef": ref, "shots": [{"shotId": "S001", "startFrame": 30, "endFrameExclusive": 90}]}]}
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    cfg = {"projectId": pid, "engine": engine, "status": "archived" if archived else "awaiting_review",
           "exports": [{"version": "v001", "path": "exports/v001.mp4"}], "delivery": {"fps": 30}}
    if archived:
        cfg["archived"] = True
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    return p


@pytest.fixture()
def root(tmp_path: Path) -> Path:
    r = tmp_path / "ws"
    (r / "system" / "registry").mkdir(parents=True)
    (r / recipe_cards.CARDS_REL).write_text(json.dumps({"cards": {
        "SCN-a": {"title": "两组数字对比", "intent": "左右对照"}, "SCN-b": {"title": "没用过的", "intent": ""}}},
        ensure_ascii=False), encoding="utf-8")
    return r


def test_previews_cut_from_real_projects_and_skip_remotion(root: Path):
    _recipe_project(root, "P-REMOTION", "remotion", "SCN-a@0.1.0")
    _recipe_project(root, "P-HF", "hyperframes", "SCN-a@0.1.0")
    out = recipe_cards.build_previews(root)
    assert out["built"] == ["SCN-a"] and out["withoutUse"] == ["SCN-b"]
    idx = recipe_cards.load_index(root)["SCN-a"]
    assert idx["source"]["projectId"] == "P-HF"          # remotion 是另一套实现，排最后
    assert idx["source"]["startSec"] == 1.0 and idx["usedIn"] == 2
    assert (root / idx["clip"]).is_file()
    card = recipe_cards.card_for(root, "SCN-a")
    assert card["title"] == "两组数字对比" and card["previewClipUrl"].endswith("SCN-a.mp4")
    assert recipe_cards.build_previews(root)["skipped"] == ["SCN-a"]  # 来源没变不重裁
    assert recipe_cards.card_for(root, "SCN-b")["previewClipUrl"] is None


def test_try_recipe_param_validation(root: Path):
    _recipe_project(root, "P-HF", "hyperframes", "SCN-a@0.1.0")
    runner = api.JobManager(root)
    with pytest.raises(api.WorkbenchError) as e:
        runner._run_draft_preview("P-HF", {"sceneId": "SC01", "tryRecipeRef": "../../etc"})
    assert e.value.code == "INVALID_PARAM"
    with pytest.raises(api.WorkbenchError) as e:
        runner._run_draft_preview("P-HF", {"sceneId": "SC01", "tryRecipeRef": "SCN-a@0.1.0", "tryParams": [1]})
    assert e.value.code == "INVALID_PARAM"


def test_references_carry_video_and_shot_table(root: Path):
    """T3.3：参考片带原片地址和逐镜时间段；范例按 referenceRef 解析到原片或项目成片。"""
    ref = root / "references" / "REF-X"
    (ref / "source").mkdir(parents=True)
    (ref / "analysis").mkdir()
    (ref / "keyframes").mkdir()
    (ref / "source" / "ref.mp4").write_bytes(b"x")
    (ref / "keyframes" / "shot-00.jpg").write_bytes(b"x")
    (ref / "source.json").write_text(json.dumps({"path": "source/ref.mp4", "license": "study-only"}), encoding="utf-8")
    (ref / "analysis" / "shot-table.json").write_text(json.dumps({"shots": [
        {"i": 0, "start": 0, "end": 2.5, "keyframe": "keyframes/shot-00.jpg", "lines": ["第一句", "第二句"]}]}, ensure_ascii=False), encoding="utf-8")
    _recipe_project(root, "P-HF", "hyperframes", "SCN-a@0.1.0")
    (root / "golden-examples").mkdir()
    (root / "golden-examples" / "index.json").write_text(json.dumps({"examples": [
        {"id": "GEX-1", "referenceRef": "references/REF-X/source.json", "timeRange": {"startSec": 0, "endSec": 2}},
        {"id": "GEX-2", "referenceRef": "projects/P-HF/project.json", "timeRange": {"startSec": 1, "endSec": 3}},
        {"id": "GEX-3", "referenceRef": "../../etc/passwd"}]}), encoding="utf-8")
    out = api.list_references_and_examples(root)
    r = out["references"][0]
    assert r["videoUrl"] == "/files/references/REF-X/source/ref.mp4"
    assert r["shots"] == [{"i": 0, "startSec": 0, "endSec": 2.5, "keyframeUrl": "/files/references/REF-X/keyframes/shot-00.jpg", "text": "第一句第二句"}]
    urls = {e["id"]: e["videoUrl"] for e in out["examples"]}
    assert urls == {"GEX-1": "/files/references/REF-X/source/ref.mp4", "GEX-2": "/files/projects/P-HF/exports/v001.mp4", "GEX-3": None}
