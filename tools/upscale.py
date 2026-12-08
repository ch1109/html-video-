#!/usr/bin/env python3
"""S8-J4c 本地超分（Real-ESRGAN ncnn-vulkan 20220424，Apple GPU，断网沙箱）：图片或视频放大 2–4 倍。

用法：.venv/bin/python tools/upscale.py --project projects/<PID> --input assets/raw/x.png --name x [--model photo|anime|animevideo] [--scale 4]
- photo=realesrgan-x4plus（实拍，仅 4×）、anime=realesrgan-x4plus-anime（插画，仅 4×）、animevideo=realesr-animevideov3（动画视频，2/3/4×）；
- 视频逐帧放大后按原帧率编码 H.264（保留原音轨）；透明 PNG 保留 alpha；
- 授权继承源素材；登记 upscale-<名>。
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

MODELS = {"photo": ("realesrgan-x4plus", (4,)), "anime": ("realesrgan-x4plus-anime", (4,)),
          "animevideo": ("realesr-animevideov3", (2, 3, 4))}
H264 = ["-c:v", "libx264", "-crf", "16", "-preset", "slow", "-pix_fmt", "yuv420p"]


def upscale(project: str | Path, input: str, name: str, *, model: str = "photo", scale: int = 4,
            timeout: int = 7200) -> Result:
    res = Result(tool="upscale")
    p = Path(project).resolve()  # 相对路径会被子进程（cwd=项目目录）二次拼接
    try:
        exe = lt.require("realesrgan")
        if model not in MODELS or scale not in MODELS[model][1]:
            raise lt.ToolError("MODEL_INVALID", f"可选：{ {k: v[1] for k, v in MODELS.items()} }")
        src = lt.inside(p, input)
        if not src.is_file() or src.suffix.lower() not in lt.IMAGE_EXT | lt.VIDEO_EXT:
            raise lt.ToolError("INPUT_INVALID", f"{input} 不存在或不是图片/视频")
        out = lt.out_dir(p, "upscale", name)
    except lt.ToolError as exc:
        res.add_issue(exc.code, str(exc), location=str(p))
        return res
    for old in out.iterdir():
        shutil.rmtree(old) if old.is_dir() else old.unlink()
    is_video = src.suffix.lower() in lt.VIDEO_EXT
    mname = MODELS[model][0] + (f"-x{scale}" if model == "animevideo" else "")
    base = [str(exe), "-m", str(exe.parent / "models"), "-n", mname, "-s", str(scale), "-f", "png"]
    if is_video:
        fin, fout = out / "_in", out / "_out"
        fps = lt.extract_frames(src, fin)
        fout.mkdir()
        cp = lt.run([*base, "-i", str(fin), "-o", str(fout)], cwd=p, timeout=timeout)
        final = out / f"{name}.mp4"
    else:
        final = out / f"{name}.png"
        cp = lt.run([*base, "-i", str(src), "-o", str(final)], cwd=p, timeout=timeout)
    if cp.returncode != 0 or (not is_video and not final.is_file()):
        res.add_issue("UPSCALE_FAILED", f"Real-ESRGAN 退出码 {cp.returncode}：{lt.tail(cp)}", location=input)
        return res
    if is_video:
        ff = lt.encode_frames(fout, fps, final, H264, audio_from=src)
        if ff.returncode != 0:
            res.add_issue("ENCODE_FAILED", ff.stderr[-400:], location=str(final))
            return res
        res.metrics["frames"] = len(list(fout.glob("*.png")))
        shutil.rmtree(fin)
        shutil.rmtree(fout)
    lic, origin = lt.source_license(p, src)
    stored = lt.register(p, asset_id=f"upscale-{name}", path=final, tool="realesrgan", license=lic,
                         params={"input": input, "model": mname, "scale": scale, "derivedFrom": origin})
    res.artifacts.append(stored["path"])
    res.metrics.update(assetId=stored["id"], license=lic, model=mname)
    if lic != "commercial-ok":
        res.add_issue("DERIVED_LICENSE", f"源素材授权为 {lic}，超分结果同样不能用于商用成片", severity="warning", location=input)
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--input", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--model", default="photo", choices=sorted(MODELS))
    ap.add_argument("--scale", type=int, default=4)
    a = ap.parse_args()
    return upscale(a.project, a.input, a.name, model=a.model, scale=a.scale).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
