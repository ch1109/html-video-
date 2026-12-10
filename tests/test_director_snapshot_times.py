"""S16-R2.3：导演工程预览截图在每幕中点之外，加首帧与末帧。"""
from __future__ import annotations

import json
from pathlib import Path

from tools.engines.html_director import snapshot_times


def _proj(tmp: Path, scenes: list[tuple[int, int]] | None, fps: int = 30) -> tuple[Path, dict]:
    proj = {"delivery": {"fps": fps, "durationSec": 4.0}}
    if scenes is not None:
        (tmp / "plan").mkdir(parents=True)
        sb = {"scenes": [{"shots": [{"startFrame": a, "endFrameExclusive": b}]} for a, b in scenes]}
        (tmp / "plan" / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    return tmp, proj


def test_scene_midpoints_plus_first_and_last_frame(tmp_path: Path) -> None:
    p, proj = _proj(tmp_path, [(0, 60), (60, 180), (180, 780)])
    assert snapshot_times(p, proj) == [0.0, 1.0, 4.0, 16.0, 25.97]


def test_without_storyboard_uses_even_points_and_ends(tmp_path: Path) -> None:
    p, proj = _proj(tmp_path, None)
    ts = snapshot_times(p, proj)
    assert ts[0] == 0.0 and ts[-1] == 3.97
    assert len(ts) == 8 and ts == sorted(ts)
