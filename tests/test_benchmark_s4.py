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


def test_benchmark_median_max_grouping_and_quality_veto(tmp_path: Path):
    root = tmp_path / "ws2"
    (root / "specs/S4-efficiency").mkdir(parents=True)
    (root / "specs/S4-efficiency/baselines.json").write_text(json.dumps({
        "cohorts": {"s2-coldstart-hf-9x16": {"metrics": {"medianLatestRenderWallSec": 16.96}}},
        "externalHumanBaseline": {"status": "unknown", "humanMinutesMedian": None},
    }), encoding="utf-8")

    # 一个达标 S4 项目 + 一个未过五维门槛（weighted 3.4 < 4.0）负样本
    for pid, wall, weighted in (("PROJECT-S4-A", 14.0, 4.4), ("PROJECT-S4-BAD", 9.0, 3.4)):
        pd = root / "projects" / pid
        (pd / "exports").mkdir(parents=True)
        (pd / "runs").mkdir()
        (pd / "checks").mkdir()
        (pd / "project.json").write_text(json.dumps({
            "projectId": pid, "engine": "hyperframes", "delivery": {"width": 1080, "height": 1920},
            "exports": [{"version": "v001", "path": "exports/v001.mp4", "render": {"wallSec": wall}}],
        }), encoding="utf-8")
        (pd / "exports/v001.mp4").write_bytes(b"ok")
        (pd / "checks/output.json").write_text(json.dumps({"status": "pass", "checks": []}), encoding="utf-8")
        (pd / "runs/effort-ledger.json").write_text(json.dumps({
            "cohort": "s4-reuse", "creativeMode": "faithful", "modelTokens": "unknown",
            "unrelatedReruns": 0, "failedRuns": 1 if pid == "PROJECT-S4-BAD" else 0,
            "reviewerScore": {"weighted": weighted, "minDim": weighted},
        }), encoding="utf-8")

    bm = benchmark_s4.collect_benchmark(root)
    assert bm["summary"]["medianRenderWallSec"] == 11.5
    assert bm["summary"]["maxRenderWallSec"] == 14.0
    assert bm["summary"]["failedRunsTotal"] == 1
    assert bm["summary"]["qualityQualifiedCount"] == 1
    # 存在未达标负样本 -> 禁止宣告通过提效
    assert bm["baselineComparison"]["efficiencyClaim"] == "unverified-quality-gap"
    assert bm["baselineComparison"]["qualityRejectedIds"] == ["PROJECT-S4-BAD"]
    assert bm["baselineComparison"]["externalHumanBaseline"]["status"] == "unknown"
