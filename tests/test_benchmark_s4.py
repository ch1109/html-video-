#!/usr/bin/env python3
"""S4 效率与复用基线工具测试（PRD §19.3 / AT-23）。"""
from __future__ import annotations

import json
from pathlib import Path

from tools import benchmark_s4


def test_collect_benchmark_metrics_and_honest_unknowns(tmp_path: Path):
    root = tmp_path / "ws"
    p1 = root / "projects" / "P-HF"
    (p1 / "exports").mkdir(parents=True)
    (p1 / "plan").mkdir()
    (p1 / "runs").mkdir()
    (p1 / "checks").mkdir()

    (p1 / "project.json").write_text(json.dumps({
        "projectId": "P-HF",
        "title": "配方项目",
        "engine": "hyperframes",
        "timingDriver": "speech",
        "delivery": {"width": 1080, "height": 1920, "fps": 30},
        "exports": [{"version": "v001", "path": "exports/v001.mp4", "render": {"wallSec": 18.5}}],
    }), encoding="utf-8")
    (p1 / "exports" / "v001.mp4").write_bytes(b"mp4")
    (p1 / "plan" / "storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [
            {
                "sceneId": "SC01",
                "shots": [
                    {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 60, "recipeRef": "SCN-lightbox-dossier"},
                    {"shotId": "S002", "startFrame": 60, "endFrameExclusive": 120},
                ],
            }
        ],
    }), encoding="utf-8")
    (p1 / "runs" / "RUN-1.json").write_text(json.dumps({
        "runId": "RUN-1", "tool": "assemble", "status": "pass", "metrics": {"durationMs": 42}
    }), encoding="utf-8")
    (p1 / "runs" / "cache-index.json").write_text(json.dumps({
        "version": 1,
        "steps": {
            "emit_timing": {"valid": True},
            "scene:SC01": {"valid": False},
        },
    }), encoding="utf-8")
    (p1 / "checks" / "output.json").write_text(json.dumps({"tool": "check_output", "status": "pass"}), encoding="utf-8")

    # 另一个无账本/无壁钟数据的项目，应如实标注 null 与 unknown
    p2 = root / "projects" / "P-DIR"
    p2.mkdir(parents=True)
    (p2 / "output_video.html").write_text("<title>导演项目</title>", encoding="utf-8")

    res = benchmark_s4.collect_benchmark(root)
    assert res["summary"]["projectCount"] == 2
    assert res["summary"]["totalRecipeShots"] == 1
    assert res["summary"]["totalOriginalShots"] == 1
    assert res["summary"]["totalCacheEntries"] == 2
    assert res["summary"]["totalCacheValidEntries"] == 1
    assert res["summary"]["avgRenderWallSec"] == 18.5

    by_id = {r["projectId"]: r for r in res["projects"]}
    assert by_id["P-HF"]["latestRenderWallSec"] == 18.5
    assert by_id["P-HF"]["externalSpend"] == "unknown"
    assert by_id["P-DIR"]["latestRenderWallSec"] is None

    md = benchmark_s4.render_markdown(res)
    assert "P-HF" in md
    assert "unknown" in md
