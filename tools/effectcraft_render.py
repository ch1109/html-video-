#!/usr/bin/env python3
"""S8-J4d EffectCraft（0.26.0，headless CLI，断网沙箱）：项目内 JSX 脚本建合成 → 渲染成素材。

用法：.venv/bin/python tools/effectcraft_render.py --project projects/<PID> --script assets/effectcraft/x.jsx --name x \
          [--comp Main] [--format prores|h264|webm] [--opaque]
- 脚本是 After Effects 风格 ExtendScript（app.project / comps / layers / properties）。封装在脚本前注入
  `var AVS_OUT = "<产物目录>/<名>.ecproj";`，脚本必须 `app.project.save(new File(AVS_OUT))`；
- 字体只从仓库 media/fonts（OFL）加载：EFFECTCRAFT_FONT_DIRS；
- 脚本对象模型含 Socket 等联网能力，一律在 sandbox-exec 断网环境内运行（实测外连被拒）；
- 默认 ProRes 4444 带透明（--channels rgba），登记 effectcraft-<名>（commercial-ok），工程文件 .ecproj 一并保留可再编辑。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
COMP_RE = re.compile(r"^[A-Za-z0-9_\- ]{1,64}$")
FORMATS = {"prores": ".mov", "h264": ".mp4", "webm": ".webm"}


def render(project: str | Path, script: str, name: str, *, comp: str = "Main", fmt: str = "prores",
           transparent: bool = True, timeout: int = 1800) -> Result:
    res = Result(tool="effectcraft_render")
    p = Path(project).resolve()  # 相对路径会被子进程（cwd=项目目录）二次拼接
    try:
        exe = lt.require("effectcraft")
        sp = lt.inside(p, script)
        if not sp.is_file() or sp.suffix != ".jsx":
            raise lt.ToolError("SCRIPT_MISSING", f"{script} 不存在或不是 .jsx")
        if not COMP_RE.match(comp):
            raise lt.ToolError("COMP_INVALID", f"合成名 {comp!r} 非法")
        if fmt not in FORMATS:
            raise lt.ToolError("FORMAT_INVALID", f"格式只能是 {sorted(FORMATS)}")
        if transparent and fmt == "h264":
            raise lt.ToolError("FORMAT_INVALID", "h264 不支持透明通道：透明请用 prores 或 webm，或加 --opaque")
        out = lt.out_dir(p, "effectcraft", name)
    except lt.ToolError as exc:
        res.add_issue(exc.code, str(exc), location=str(p))
        return res
    for old in out.iterdir():
        if old.is_file():
            old.unlink()
    ecproj = out / f"{name}.ecproj"
    runner = out / "_run.jsx"
    runner.write_text(f"var AVS_OUT = {json.dumps(str(ecproj))};\n" + sp.read_text(encoding="utf-8"), encoding="utf-8")
    env = {"EFFECTCRAFT_FONT_DIRS": str(ROOT / "media" / "fonts")}
    cp = lt.run([str(exe), "script", str(runner)], cwd=p, timeout=timeout, extra_env=env)
    runner.unlink(missing_ok=True)
    if cp.returncode != 0 or not ecproj.is_file():
        res.add_issue("SCRIPT_FAILED", f"脚本退出码 {cp.returncode}，未生成工程（需 app.project.save(new File(AVS_OUT))）：{lt.tail(cp)}",
                      location=script)
        return res
    video = out / f"{name}{FORMATS[fmt]}"
    cmd = [str(exe), "render", "--comp", comp, "--out", str(video), "--format", fmt,
           "--channels", "rgba" if transparent else "rgb", "--audio", "off", str(ecproj)]
    cp = lt.run(cmd, cwd=p, timeout=timeout, extra_env=env)
    res.metrics["command"] = ["effectcraft-cli", "render", "--comp", comp, "--format", fmt,
                              "--channels", "rgba" if transparent else "rgb", ecproj.relative_to(p).as_posix()]
    if cp.returncode != 0 or not video.is_file():
        res.add_issue("RENDER_FAILED", f"EffectCraft 退出码 {cp.returncode}：{lt.tail(cp)}", location=script)
        return res
    stored = lt.register(p, asset_id=f"effectcraft-{name}", path=video, tool="effectcraft", license="commercial-ok",
                         params={"script": script, "comp": comp, "format": fmt, "transparent": transparent,
                                 "project": ecproj.relative_to(p).as_posix()})
    res.artifacts += [stored["path"], ecproj.relative_to(p).as_posix()]
    res.metrics.update(assetId=stored["id"], version=lt.TOOLS["effectcraft"][0])
    res.nextAction = f"在分镜/合成中引用素材 {stored['id']}；可编辑工程 {ecproj.relative_to(p).as_posix()}"
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--comp", default="Main")
    ap.add_argument("--format", default="prores", choices=sorted(FORMATS))
    ap.add_argument("--opaque", action="store_true")
    a = ap.parse_args()
    return render(a.project, a.script, a.name, comp=a.comp, fmt=a.format, transparent=not a.opaque).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
