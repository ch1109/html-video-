"""S8-J4 本机重依赖工具封装：路径限定、缺工具报错、序列命名、断网沙箱；已安装时做真实渲染。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import _local_tools as lt
from tools import blender_render, effectcraft_render, manim_clip, matte, studio, upscale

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


@pytest.mark.skipif(not lt.tool_path("blender").exists(), reason="Blender 未安装（scripts/install/blender.sh）")
def test_blender_render_relative_project(tmp_path, monkeypatch):
    """CLI 常用相对路径 --project projects/<PID>：工具以项目目录为 cwd 运行，--out 必须是绝对路径，否则产物写进项目内的嵌套目录。"""
    p = _proj(tmp_path)
    (p / "assets/blender").mkdir()
    shutil.copy2(FIX / "blender_spin.py", p / "assets/blender/spin.py")
    monkeypatch.chdir(tmp_path)
    res = blender_render.render(p.name, "assets/blender/spin.py", "spin", args=["frames=2", "size=64"])
    assert res.final_status() == "pass", res.issues
    assert (p / "assets/generated/blender/spin/spin.mov").is_file()
    assert not (p / p.name).exists()


@pytest.mark.skipif(not lt.tool_path("manim").exists() or not (lt.TOOLS_HOME / "tinytex/bin/xelatex").exists(),
                    reason="Manim/TinyTeX 未安装（scripts/install/manim.sh）")
def test_manim_clip_real(tmp_path):
    """真实渲染（约 5 秒）：中文 Text + LaTeX 公式 + ctex 中文，断网沙箱 → 透明 ProRes 4444，末帧含不透明像素。"""
    p = _proj(tmp_path)
    (p / "assets/manim").mkdir()
    shutil.copy2(FIX / "manim_formula.py", p / "assets/manim/eq.py")
    res = manim_clip.render(p, "assets/manim/eq.py", "Formula", "eq", quality="l")
    assert res.final_status() == "pass", res.issues
    mov = p / "assets/generated/manim/eq/eq.mov"
    s = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,pix_fmt", "-of", "json", str(mov)],
                                  capture_output=True, text=True, check=True).stdout)["streams"][0]
    assert s["codec_name"] == "prores" and s["pix_fmt"].startswith("yuva")
    alpha = subprocess.run(["ffmpeg", "-v", "error", "-sseof", "-0.1", "-i", str(mov), "-vf", "alphaextract,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-",
                            "-frames:v", "1", "-f", "null", "-"], capture_output=True, text=True).stdout
    assert "YMAX=" in alpha and int(alpha.split("YMAX=")[1].split()[0]) > 200
    assert not (p / "assets/generated/manim/eq/_media").exists()
    row = json.loads((p / "assets/assets.json").read_text(encoding="utf-8"))["assets"][0]
    assert row["id"] == "manim-eq" and row["provider"] == "local:manim@0.22.1"
    assert manim_clip.render(p, "assets/manim/eq.py", "Bad;rm", "x").issues[0]["code"] == "SCENE_INVALID"


def _alpha_range(path: Path) -> tuple[int, int]:
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf",
                          "alphaextract,signalstats,metadata=print:file=-", "-frames:v", "1", "-f", "null", "-"],
                         capture_output=True, text=True).stdout
    val = lambda k: int(float(out.split(f"lavfi.signalstats.{k}=")[1].split()[0]))  # noqa: E731
    return val("YMIN"), val("YMAX")


def _synthetic(p: Path, name: str = "card.png") -> str:
    """深色纹理底上的一张浅色卡片（有明确主体，供抠图/超分实测）。"""
    dst = p / "assets/raw" / name
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "gradients=s=256x256:c0=0x2b2523:c1=0x14110f:seed=3",
                    "-vf", "drawbox=x=72:y=56:w=112:h=144:color=0xf3efe4:t=fill,drawbox=x=72:y=56:w=112:h=22:color=0xc83226:t=fill",
                    "-frames:v", "1", str(dst)], check=True)
    return dst.relative_to(p).as_posix()


def test_source_license_inherits(tmp_path):
    p = _proj(tmp_path)
    rel = _synthetic(p)
    assert lt.source_license(p, (p / rel).resolve()) == ("unverified", None)
    (p / "assets/assets.json").write_text(json.dumps({"assets": [{"id": "AST-1", "path": rel, "license": "commercial-ok"}]}),
                                          encoding="utf-8")
    assert lt.source_license(p, (p / rel).resolve()) == ("commercial-ok", "AST-1")


def test_matte_upscale_param_validation(tmp_path):
    p = _proj(tmp_path)
    rel = _synthetic(p)
    assert matte.matte(p, rel, "x", model="cloud").issues[0]["code"] in {"MODEL_INVALID", "TOOL_MISSING"}
    assert upscale.upscale(p, rel, "x", model="photo", scale=2).issues[0]["code"] in {"MODEL_INVALID", "TOOL_MISSING"}
    assert matte.matte(p, "../x.png", "x").issues[0]["code"] in {"PATH_OUTSIDE_PROJECT", "TOOL_MISSING"}


@pytest.mark.skipif(not (lt.TOOLS_HOME / "rembg/models/isnet-general-use.onnx").exists(), reason="rembg 未安装（scripts/install/rembg.sh）")
def test_matte_real(tmp_path):
    """真实抠图：断网沙箱内 isnet 模型，结果同时含全透明与不透明像素；未登记源 → unverified + 警告。"""
    p = _proj(tmp_path)
    res = matte.matte(p, _synthetic(p), "card")
    assert res.final_status() == "pass", res.issues
    assert _alpha_range(p / "assets/generated/matte/card/card.png") == (0, 255)
    assert res.metrics["license"] == "unverified" and any(i["code"] == "DERIVED_LICENSE" for i in res.issues)


@pytest.mark.skipif(not lt.tool_path("realesrgan").exists(), reason="Real-ESRGAN 未安装（scripts/install/realesrgan.sh）")
def test_upscale_real(tmp_path):
    """真实超分：256 → 1024（GPU / MoltenVK，断网沙箱）；继承 commercial-ok 授权并记录 derivedFrom。"""
    p = _proj(tmp_path)
    rel = _synthetic(p)
    (p / "assets/assets.json").write_text(json.dumps({"assets": [{"id": "AST-1", "path": rel, "license": "commercial-ok", "sha256": "x"}]}),
                                          encoding="utf-8")
    res = upscale.upscale(p, rel, "card", model="anime")
    assert res.final_status() == "pass", res.issues
    w = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width", "-of", "csv=p=0",
                        str(p / "assets/generated/upscale/card/card.png")], capture_output=True, text=True).stdout.strip()
    assert w == "1024"
    row = next(a for a in json.loads((p / "assets/assets.json").read_text(encoding="utf-8"))["assets"] if a["id"] == "upscale-card")
    assert row["license"] == "commercial-ok" and row["params"]["derivedFrom"] == "AST-1"


@pytest.mark.skipif(not lt.tool_path("effectcraft").exists(), reason="EffectCraft 未安装（scripts/install/effectcraft.sh）")
def test_effectcraft_real(tmp_path):
    """真实渲染（<1 秒）：JSX 建中文标题合成（OFL 字体）→ 断网沙箱 → 透明 ProRes 4444；两次渲染逐帧一致；工程文件保留。"""
    p = _proj(tmp_path)
    (p / "assets/effectcraft").mkdir()
    shutil.copy2(FIX / "effectcraft_title.jsx", p / "assets/effectcraft/title.jsx")
    digests = []
    for _ in range(2):
        res = effectcraft_render.render(p, "assets/effectcraft/title.jsx", "title")
        assert res.final_status() == "pass", res.issues
        mov = p / "assets/generated/effectcraft/title/title.mov"
        digests.append(subprocess.run(["ffmpeg", "-v", "error", "-i", str(mov), "-f", "framemd5", "-"],
                                      capture_output=True, text=True, check=True).stdout.split("\n", 4)[-1])
    assert digests[0] == digests[1]
    s = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,pix_fmt,nb_frames", "-of", "json",
                                   str(mov)], capture_output=True, text=True, check=True).stdout)["streams"][0]
    assert s["codec_name"] == "prores" and s["pix_fmt"].startswith("yuva") and int(s["nb_frames"]) == 30
    png = tmp_path / "f.png"  # ProRes alpha 为有限范围高位深，先抽成 8 位 RGBA PNG 再看
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "0.9", "-i", str(mov), "-frames:v", "1", "-pix_fmt", "rgba", str(png)], check=True)
    assert _alpha_range(png) == (0, 255)
    assert (p / "assets/generated/effectcraft/title/title.ecproj").is_file()
    assert not (p / "assets/generated/effectcraft/title/_run.jsx").exists()
    assert effectcraft_render.render(p, "assets/effectcraft/title.jsx", "x", fmt="h264").issues[0]["code"] == "FORMAT_INVALID"
    (p / "assets/effectcraft/nosave.jsx").write_text('app.project.items.addComp("Main", 64, 64, 1, 1, 30);', encoding="utf-8")
    assert effectcraft_render.render(p, "assets/effectcraft/nosave.jsx", "n").issues[0]["code"] == "SCRIPT_FAILED"

