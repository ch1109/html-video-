#!/usr/bin/env python3
"""S8-J4c 本地抠图（rembg 2.0.89，CPU，断网沙箱）：图片 → 透明 PNG；视频 → 逐帧抠像 → ProRes 4444 带透明。

用法：.venv/bin/python tools/matte.py --project projects/<PID> --input assets/raw/x.mp4 --name x [--model general|human] [--alpha-matting]
- 模型仅限本地两个：general=isnet-general-use、human=u2net_human_seg（rembg 的云端 session 不可用）；
- 授权继承源素材（未登记 → unverified，商用成片会被拦截）；登记 matte-<名>，derivedFrom 记录源素材。
"""
from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _local_tools as lt  # noqa: E402
from tools._contract import Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MODELS = {"general": "isnet-general-use", "human": "u2net_human_seg"}


def matte(project: str | Path, input: str, name: str, *, model: str = "general", alpha_matting: bool = False,
          timeout: int = 7200) -> Result:
    res = Result(tool="matte")
    p = Path(project).resolve()  # 相对路径会被子进程（cwd=项目目录）二次拼接
    try:
        py = lt.require("rembg")
        if model not in MODELS:
            raise lt.ToolError("MODEL_INVALID", f"模型只能是 {sorted(MODELS)}")
        src = lt.inside(p, input)
        if not src.is_file() or src.suffix.lower() not in lt.IMAGE_EXT | lt.VIDEO_EXT:
            raise lt.ToolError("INPUT_INVALID", f"{input} 不存在或不是图片/视频")
        out = lt.out_dir(p, "matte", name)
    except lt.ToolError as exc:
        res.add_issue(exc.code, str(exc), location=str(p))
        return res
    for old in out.iterdir():
        shutil.rmtree(old) if old.is_dir() else old.unlink()
    is_video = src.suffix.lower() in lt.VIDEO_EXT
    work_in, work_out = out / "_in", (out / "_out" if is_video else out)
    work_in.mkdir()
    work_out.mkdir(exist_ok=True)
    fps = lt.extract_frames(src, work_in) if is_video else None
    if not is_video:
        shutil.copy2(src, work_in / src.name)
    home = lt.TOOLS_HOME / "rembg" / "models"
    cmd = [str(py), "-I", str(ROOT / "tools/runtime/rembg_run.py"), MODELS[model], str(work_in), str(work_out),
           *(["--alpha-matting"] if alpha_matting else [])]
    cp = lt.run(cmd, cwd=p, timeout=timeout, extra_env={"U2NET_HOME": str(home), "OMP_NUM_THREADS": "4"})
    if cp.returncode != 0:
        res.add_issue("MATTE_FAILED", f"rembg 退出码 {cp.returncode}：{lt.tail(cp)}", location=input)
        return res
    if is_video:
        final = out / f"{name}.mov"
        ff = lt.encode_frames(work_out, fps, final, lt.PRORES_4444)
        if ff.returncode != 0:
            res.add_issue("ENCODE_FAILED", ff.stderr[-400:], location=str(final))
            return res
        shutil.rmtree(work_out)
        res.metrics["frames"] = len(list(work_in.glob("*.png")))
    else:
        final = out / f"{src.stem}.png"
        final.rename(out / f"{name}.png")
        final = out / f"{name}.png"
    shutil.rmtree(work_in)
    lic, origin = lt.source_license(p, src)
    stored = lt.register(p, asset_id=f"matte-{name}", path=final, tool="rembg", license=lic,
                         params={"input": input, "model": MODELS[model], "alphaMatting": alpha_matting, "derivedFrom": origin})
    res.artifacts.append(stored["path"])
    res.metrics.update(assetId=stored["id"], license=lic, model=MODELS[model])
    if lic != "commercial-ok":
        res.add_issue("DERIVED_LICENSE", f"源素材授权为 {lic}，抠图结果同样不能用于商用成片", severity="warning", location=input)
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--input", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--model", default="general", choices=sorted(MODELS))
    ap.add_argument("--alpha-matting", action="store_true")
    a = ap.parse_args()
    return matte(a.project, a.input, a.name, model=a.model, alpha_matting=a.alpha_matting).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
