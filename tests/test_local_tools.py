"""S8-J4 本机重依赖工具封装：路径限定、缺工具报错、序列命名、断网沙箱；已安装时做真实渲染。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import _local_tools as lt
from tools import blender_render, studio

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "tests" / "fixtures"


def _proj(tmp: Path) -> Path:
    p = tmp / "PROJECT-LT"
    (p / "assets").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": p.name}), encoding="utf-8")
    return p


def test_inside_rejects_escape(tmp_path):
    p = _proj(tmp_path)
    assert lt.inside(p, "assets/x.py") == (p / "assets/x.py").resolve()
    for bad in ("../x.py", "/etc/passwd", "assets/../../x.py"):
        with pytest.raises(lt.ToolError) as e:
            lt.inside(p, bad)
        assert e.value.code == "PATH_OUTSIDE_PROJECT"
    (p / "assets/link").symlink_to(tmp_path)
    with pytest.raises(lt.ToolError):
        lt.inside(p, "assets/link/x.py")


def test_out_dir_name_validation(tmp_path):
    p = _proj(tmp_path)
    assert lt.out_dir(p, "blender", "hero_1").is_dir()
    for bad in ("../x", "a b", "", "x/y"):
        with pytest.raises(lt.ToolError):
            lt.out_dir(p, "blender", bad)


def test_sandboxed_blocks_network():
    cmd = lt.sandboxed(["/usr/bin/true"])
    assert cmd[:2] == ["sandbox-exec", "-p"] and "deny network-outbound" in cmd[2]
    cp = lt.run(["/usr/bin/curl", "-sS", "-m", "3", "https://example.com"], cwd=ROOT, timeout=30)
    assert cp.returncode != 0


def test_missing_tool_reports_installer(tmp_path, monkeypatch):
    monkeypatch.setattr(lt, "TOOLS_HOME", tmp_path / "none")
    p = _proj(tmp_path)
    (p / "assets/s.py").write_text("", encoding="utf-8")
    res = blender_render.render(p, "assets/s.py", "x")
    assert res.issues[0]["code"] == "TOOL_MISSING" and "scripts/install/blender.sh" in res.issues[0]["message"]


def test_sequence_pattern():
    f = lambda *n: [Path(x) for x in n]  # noqa: E731
    assert blender_render._sequence_pattern(f("f0001.png", "f0002.png", "f0003.png")) == ("f%04d.png", "1")
    assert blender_render._sequence_pattern(f("f0001.png", "f0003.png")) is None
    assert blender_render._sequence_pattern(f("a1.png", "b2.png")) is None


def test_doctor_reports_local_tools():
    res = studio.doctor()
    assert set(res.metrics["localTools"]) == set(lt.TOOLS)


@pytest.mark.skipif(not lt.tool_path("blender").exists(), reason="Blender 未安装（scripts/install/blender.sh）")
def test_blender_render_real(tmp_path):
    """真实渲染（约 3 秒）：断网沙箱内 6 帧透明 PNG → ProRes 4444，登记 assets.json。"""
    p = _proj(tmp_path)
    (p / "assets/blender").mkdir()
    shutil.copy2(FIX / "blender_spin.py", p / "assets/blender/spin.py")
    res = blender_render.render(p, "assets/blender/spin.py", "spin", args=["frames=6", "size=128"])
    assert res.final_status() == "pass", res.issues
    mov = p / "assets/generated/blender/spin/spin.mov"
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,pix_fmt,width,nb_frames", "-of", "json",
                          str(mov)], capture_output=True, text=True, check=True).stdout
    s = json.loads(out)["streams"][0]
    assert s["codec_name"] == "prores" and s["pix_fmt"].startswith("yuva") and s["width"] == 128 and int(s["nb_frames"]) == 6
    row = json.loads((p / "assets/assets.json").read_text(encoding="utf-8"))["assets"][0]
    assert row["id"] == "blender-spin" and row["license"] == "commercial-ok" and row["provider"] == "local:blender@5.3.0"
    bad = blender_render.render(p, "../escape.py", "x")
    assert bad.issues[0]["code"] == "PATH_OUTSIDE_PROJECT"
