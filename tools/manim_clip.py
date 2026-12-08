#!/usr/bin/env python3
"""S8-J4b Manim CE 数理图解镜头 → 带透明通道视频素材（断网沙箱、项目内脚本）。

用法：
  .venv/bin/python tools/manim_clip.py --project projects/<PID> --script assets/manim/x.py --scene Formula --name eq \
      [--quality l|m|h|p|k] [--fps 30] [--opaque]
- 走 ~/.avs-tools/manim（0.22.1）与 TinyTeX（latex / xelatex+ctex，中文公式用 TexTemplate(tex_compiler="xelatex")）；
- 固定 --silent（关闭每次渲染后的 PyPI 新版本检查）、--disable_caching，在 sandbox-exec 断网环境内运行；
- 中文正文用 Text + register_font(AVS_FONTS_DIR 下的 OFL 字体)，不依赖系统字体；
- 产物 assets/generated/manim/<name>/<name>.mov（透明为 ProRes 4444），登记 manim-<name>（commercial-ok）。
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCENE_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
PRORES = ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le"]


def render(project: str | Path, script: str, scene: str, name: str, *, quality: str = "h", fps: int = 30,
           transparent: bool = True, timeout: int = 1800) -> Result:
    res = Result(tool="manim_clip")
    p = Path(project).resolve()  # 相对路径会被子进程（cwd=项目目录）二次拼接
    try:
        manim = lt.require("manim")
        tex_bin = lt.TOOLS_HOME / "tinytex" / "bin"
        if not (tex_bin / "latex").exists():
            raise lt.ToolError("TOOL_MISSING", f"TinyTeX 未安装（{tex_bin}）；运行 scripts/install/manim.sh")
        sp = lt.inside(p, script)
        if not sp.is_file() or sp.suffix != ".py":
            raise lt.ToolError("SCRIPT_MISSING", f"{script} 不存在或不是 .py")
        if not SCENE_RE.match(scene):
            raise lt.ToolError("SCENE_INVALID", f"场景类名 {scene!r} 非法")
        if quality not in "lmhpk" or len(quality) != 1:
            raise lt.ToolError("QUALITY_INVALID", "quality 只能是 l/m/h/p/k")
        out = lt.out_dir(p, "manim", name)
    except lt.ToolError as exc:
        res.add_issue(exc.code, str(exc), location=str(p))
        return res
    for old in out.iterdir():
        shutil.rmtree(old) if old.is_dir() else old.unlink()
    media = out / "_media"
    cmd = [str(manim), "render", "--silent", "--disable_caching", "--progress_bar", "none", "-v", "WARNING",
           "-q", quality, "--fps", str(fps), "--format", "mov" if transparent else "mp4",
           *(["-t"] if transparent else []), "--media_dir", str(media), "-o", name, str(sp), scene]
    import os
    env = {"PATH": f"{tex_bin}:{Path(manim).parent}:{os.environ.get('PATH', '')}", "AVS_FONTS_DIR": str(ROOT / "media" / "fonts")}
    cp = lt.run(cmd, cwd=p, timeout=timeout, extra_env=env)
    res.metrics["command"] = ["manim", "render", "--silent", "-q", quality, "--fps", str(fps),
                              *(["-t", "--format", "mov"] if transparent else ["--format", "mp4"]), script, scene]
    produced = sorted(media.glob(f"videos/**/{name}.mov" if transparent else f"videos/**/{name}.mp4"))
    if cp.returncode != 0 or not produced:
        res.add_issue("MANIM_FAILED", f"Manim 退出码 {cp.returncode}：{lt.tail(cp, 900)}", location=script)
        return res
    final = out / produced[0].name
    if transparent:
        # Manim 透明输出为 qtrle/png 编码，体积大且部分剪辑软件不认；统一转 ProRes 4444（保留 alpha）
        ff = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(produced[0]), *PRORES, str(final)],
                            capture_output=True, text=True)
        if ff.returncode != 0:
            res.add_issue("ENCODE_FAILED", ff.stderr[-400:], location=str(final))
            return res
    else:
        shutil.move(produced[0], final)
    shutil.rmtree(media, ignore_errors=True)
    stored = lt.register(p, asset_id=f"manim-{name}", path=final, tool="manim", license="commercial-ok",
                         params={"script": script, "scene": scene, "quality": quality, "fps": fps, "transparent": transparent})
    res.artifacts.append(stored["path"])
    res.metrics.update(assetId=stored["id"], version=lt.TOOLS["manim"][0])
    res.nextAction = f"在分镜/合成中引用素材 {stored['id']}（{stored['path']}）"
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--scene", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--quality", default="h")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--opaque", action="store_true", help="不要透明通道，输出 mp4")
    a = ap.parse_args()
    return render(a.project, a.script, a.scene, a.name, quality=a.quality, fps=a.fps, transparent=not a.opaque).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
