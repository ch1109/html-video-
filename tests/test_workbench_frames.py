#!/usr/bin/env python3
"""审片抽帧工具：路径边界、版本解析、对照拼图（S6-W1 T2.1）。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tests.media import make_video
from tools import workbench_frames as wf
from tools._media import probe, video_stream


def _project(root: Path, pid: str = "PROJECT-T") -> Path:
    proj = root / "projects" / pid
    (proj / "exports").mkdir(parents=True)
    make_video(proj / "exports" / "v001.mp4", seconds=2.0)
    make_video(proj / "exports" / "v002.mp4", seconds=2.0)
    (proj / "project.json").write_text(json.dumps({"exports": [
        {"version": "v001", "path": "exports/v001.mp4"},
        {"version": "v002", "path": "exports/v002.mp4"},
    ]}), encoding="utf-8")
    return proj


def _size(p: Path) -> tuple[int, int]:
    vs = video_stream(probe(p)) or {}
    return int(vs["width"]), int(vs["height"])


@pytest.mark.parametrize("bad", ["projects", "projects/PROJECT-T/..", "projects/PROJECT-T/exports",
                                 "styles/STYLE-002", "../outside", "/etc"])
def test_project_path_must_be_direct_child_of_projects(tmp_path: Path, bad: str):
    _project(tmp_path)
    with pytest.raises(wf.FramesError) as ei:
        wf.resolve_project(tmp_path, bad)
    assert ei.value.code == "PROJECT_OUT_OF_SCOPE"


def test_resolve_export_latest_and_explicit(tmp_path: Path):
    proj = _project(tmp_path)
    assert wf.resolve_export(proj, None)[0] == "v002"
    assert wf.resolve_export(proj, "V001")[0] == "v001"
    with pytest.raises(wf.FramesError):
        wf.resolve_export(proj, "v009")
    with pytest.raises(wf.FramesError):
        wf.resolve_export(proj, "../x")


def test_parse_times_validation():
    assert wf.parse_times("0.5, 1,") == [0.5, 1.0]
    for bad in ("", "abc", "-1", ",".join(["1"] * (wf.MAX_TIMES + 1))):
        with pytest.raises(wf.FramesError):
            wf.parse_times(bad)


def test_grab_compare_around_writes_only_into_review_frames(tmp_path: Path):
    proj = _project(tmp_path)
    before = {p for p in tmp_path.rglob("*") if p.is_file()}
    res = wf.grab(tmp_path, "projects/PROJECT-T", [0.5, 1.9], compare="v001", around=3, tag="REV-001")
    assert res.final_status() == "pass"
    created = {p for p in tmp_path.rglob("*") if p.is_file()} - before
    assert created and all(p.is_relative_to(proj / "review" / "frames" / "REV-001") for p in created)
    assert res.artifacts == [
        "projects/PROJECT-T/review/frames/REV-001/t0000.500_v002_vs_v001.png",
        "projects/PROJECT-T/review/frames/REV-001/t0001.900_v002_vs_v001.png",
    ]
    # 竖屏缩略宽 360：3 列 × 2 行（旧版在上、新版在下）
    w, h = _size(tmp_path / res.artifacts[0])
    assert w == 360 * 3 + 6 * 2
    assert h > 2 * 360  # 两行竖屏缩略图


def test_grab_single_frame_and_bad_tag(tmp_path: Path):
    _project(tmp_path)
    res = wf.grab(tmp_path, "projects/PROJECT-T", [1.0])
    assert res.artifacts == ["projects/PROJECT-T/review/frames/adhoc/t0001.000_v002.png"]
    assert _size(tmp_path / res.artifacts[0])[0] == 360
    with pytest.raises(wf.FramesError):
        wf.grab(tmp_path, "projects/PROJECT-T", [1.0], tag="../../x")


def test_cli_reports_issue_instead_of_crashing(tmp_path: Path, capsys, monkeypatch):
    _project(tmp_path)
    monkeypatch.setattr(wf, "ROOT", tmp_path)
    rc = wf.main(["--project", "styles/X", "--times", "1"])
    out = json.loads(capsys.readouterr().out)
    assert rc != 0 and out["issues"][0]["code"] == "PROJECT_OUT_OF_SCOPE"
