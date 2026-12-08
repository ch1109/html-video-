"""S8-J5 工作台工具箱：/api/toolbox 数据与 toolbox_run 参数白名单。"""
from __future__ import annotations

from pathlib import Path

import pytest

from tools import workbench_api as api

ROOT = Path(__file__).resolve().parent.parent


def _proj(tmp: Path) -> Path:
    p = tmp / "projects" / "PROJECT-TBX"
    (p / "assets/raw").mkdir(parents=True)
    (p / "assets/raw/a.png").write_bytes(b"\x89PNG")
    (p / "assets/blender").mkdir()
    (p / "assets/blender/s.py").write_text("", encoding="utf-8")
    (p / "assets/blender/t.jsx").write_text("", encoding="utf-8")
    return p


def test_get_toolbox_shape():
    d = api.get_toolbox(ROOT)
    assert len(d["items"]) >= 60 and {"blender", "manim", "rembg", "realesrgan"} <= set(d["localTools"])
    ids = {r["id"] for r in d["runners"]}
    assert ids == set(api.TOOLBOX_RUNNERS)
    assert all({"installed", "options", "installer"} <= set(r) for r in d["runners"])
    assert "toolbox_run" in api.ALLOWED_JOB_ACTIONS and "toolbox_run" in api.PROJECT_WRITE_ACTIONS


def test_toolbox_cli_valid(tmp_path):
    p = _proj(tmp_path)
    cmd = api._toolbox_cli(ROOT, p, {"tool": "upscale", "input": "assets/raw/a.png", "name": "a1", "model": "anime", "scale": 4})
    assert cmd[1].endswith("tools/upscale.py") and cmd[cmd.index("--input") + 1] == "assets/raw/a.png"
    assert cmd[-4:] == ["--model", "anime", "--scale", "4"]
    cmd = api._toolbox_cli(ROOT, p, {"tool": "manim", "input": "assets/blender/s.py", "name": "m", "scene": "Formula"})
    assert "--script" in cmd and cmd[-2:] == ["--scene", "Formula"]
    cmd = api._toolbox_cli(ROOT, p, {"tool": "effectcraft", "input": "assets/blender/t.jsx", "name": "t", "format": "webm"})
    assert cmd[1].endswith("tools/effectcraft_render.py") and cmd[-2:] == ["--format", "webm"]


@pytest.mark.parametrize("params,code", [
    ({"tool": "rm", "input": "assets/raw/a.png", "name": "x"}, "INVALID_PARAM"),
    ({"tool": "matte", "input": "../../etc/passwd", "name": "x"}, "PATH_FORBIDDEN"),
    ({"tool": "matte", "input": "assets/raw/a.png", "name": "../x"}, "INVALID_PARAM"),
    ({"tool": "matte", "input": "-rf", "name": "x"}, "INVALID_PARAM"),
    ({"tool": "matte", "input": "assets/raw/a.png", "name": "x", "model": "cloud"}, "INVALID_PARAM"),
    ({"tool": "matte", "input": "assets/blender/s.py", "name": "x"}, "INVALID_PARAM"),
    ({"tool": "blender", "input": "assets/raw/a.png", "name": "x"}, "INVALID_PARAM"),
    ({"tool": "effectcraft", "input": "assets/blender/s.py", "name": "x"}, "INVALID_PARAM"),
    ({"tool": "effectcraft", "input": "assets/blender/t.jsx", "name": "x", "format": "h264"}, "INVALID_PARAM"),
    ({"tool": "manim", "input": "assets/blender/s.py", "name": "x", "scene": "A;rm"}, "INVALID_PARAM"),
    ({"tool": "upscale", "input": "assets/raw/a.png", "name": "x", "scale": "4; rm"}, "INVALID_PARAM"),
])
def test_toolbox_cli_rejects(tmp_path, params, code):
    with pytest.raises(api.WorkbenchError) as e:
        api._toolbox_cli(ROOT, _proj(tmp_path), params)
    assert e.value.code == code
