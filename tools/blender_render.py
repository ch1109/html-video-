#!/usr/bin/env python3
"""S8-J4a Blender 命令行渲染素材（断网沙箱、项目内脚本）。

用法：
  .venv/bin/python tools/blender_render.py --project projects/<PID> --script assets/blender/hero.py --name hero \
      [--encode mov|webm|none] [--fps 30] [--args k=v ...]
脚本约定：从 sys.argv 的 "--" 之后读取 `--out <目录>` 与可选参数，把 PNG（单帧或序列，带透明通道）写进该目录。
产物：assets/generated/blender/<name>/（序列帧 + 可选 ProRes 4444 / VP9 带透明视频），登记 assets.json（commercial-ok）。
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Result  # noqa: E402

ENCODERS = {
    "mov": ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le"],
    "webm": ["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24"],
}


def render(project: str | Path, script: str, name: str, *, encode: str = "mov", fps: int = 30,
           args: list[str] | None = None, timeout: int = 3600) -> Result:
    res = Result(tool="blender_render")
    p = Path(project).resolve()  # 相对路径会被子进程（cwd=项目目录）二次拼接
    try:
        blender = lt.require("blender")
        sp = lt.inside(p, script)
        if not sp.is_file() or sp.suffix != ".py":
            raise lt.ToolError("SCRIPT_MISSING", f"{script} 不存在或不是 .py")
        out = lt.out_dir(p, "blender", name)
    except lt.ToolError as exc:
        res.add_issue(exc.code, str(exc), location=str(p))
        return res
    for old in out.glob("*"):
        if old.is_file():
            old.unlink()
    extra = []
    for kv in args or []:
        k, _, v = kv.partition("=")
        if not lt.NAME_RE.match(k):
            res.add_issue("ARG_INVALID", f"参数名 {k!r} 非法", location=script)
            return res
        extra += [f"--{k}", v]
    cmd = [str(blender), "-b", "--factory-startup", "--offline-mode", "--python-exit-code", "1",
           "--python", str(sp), "--", "--out", str(out), *extra]
    cp = lt.run(cmd, cwd=p, timeout=timeout)
    res.metrics["command"] = ["blender", "-b", "--factory-startup", "--offline-mode", "--python", script, "--", "--out",
                              str(out.relative_to(p)), *extra]
    if cp.returncode != 0:
        res.add_issue("BLENDER_FAILED", f"Blender 退出码 {cp.returncode}：{lt.tail(cp)}", location=script)
        return res
    frames = sorted(out.glob("*.png"))
    if not frames:
        res.add_issue("NO_OUTPUT", f"脚本没有在 --out 目录写出 PNG：{lt.tail(cp, 300)}", location=script)
        return res
    params = {"script": script, "args": args or [], "fps": fps}
    if len(frames) > 1 and encode != "none":
        video = out / f"{name}.{encode}"
        pattern = _sequence_pattern(frames)
        if pattern is None:
            res.add_issue("SEQUENCE_INVALID", "PNG 序列文件名须为同一前缀 + 连续编号（如 f0001.png）", location=str(out))
            return res
        ff = subprocess.run(["ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-start_number", pattern[1],
                             "-i", str(out / pattern[0]), *ENCODERS[encode], str(video)], capture_output=True, text=True)
        if ff.returncode != 0:
            res.add_issue("ENCODE_FAILED", ff.stderr[-400:], location=str(video))
            return res
        stored = lt.register(p, asset_id=f"blender-{name}", path=video, tool="blender", license="commercial-ok", params=params)
    else:
        stored = lt.register(p, asset_id=f"blender-{name}", path=frames[0], tool="blender", license="commercial-ok",
                             params=params)
    res.artifacts.append(stored["path"])
    res.metrics.update(frames=len(frames), assetId=stored["id"], version=lt.TOOLS["blender"][0])
    res.nextAction = f"在分镜/合成中引用素材 {stored['id']}（{stored['path']}）"
    return res


def _sequence_pattern(frames: list[Path]) -> tuple[str, str] | None:
    import re
    m = [re.match(r"^(.*?)(\d+)\.png$", f.name) for f in frames]
    if not all(m) or len({x.group(1) for x in m}) != 1 or len({len(x.group(2)) for x in m}) != 1:
        return None
    nums = sorted(int(x.group(2)) for x in m)
    if nums != list(range(nums[0], nums[0] + len(nums))):
        return None
    width = len(m[0].group(2))
    return f"{m[0].group(1)}%0{width}d.png", str(nums[0])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--encode", default="mov", choices=["mov", "webm", "none"])
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--args", nargs="*", default=[])
    a = ap.parse_args()
    return render(a.project, a.script, a.name, encode=a.encode, fps=a.fps, args=a.args).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
