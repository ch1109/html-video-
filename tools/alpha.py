#!/usr/bin/env python3
"""S12 透明成片公共件：渲染前抽帧判透明、由母版派生审片版、三底联系表、母版终检。

透明项目（project.json `delivery.alpha: true`）每个版本产出两份文件：
- exports/vNNN.mov：母版，ProRes 4444 带透明通道（straight alpha）；
- exports/vNNN.mp4：审片版，由母版叠在 delivery.previewBackground（默认中灰）上转码。

用法：
    alpha.py sheet --project P --version v003      # 重新生成三底联系表
    alpha.py probe --project P                     # 渲染前抽帧统计透明度（不推进状态）

坑（S12-T0）：ProRes 4444 解码为 12 位，alphaextract 直接统计是有限范围数值（透明显示为 256）；
必须先 format=rgba 再 alphaextract，才得到 0–255。
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._media import audio_stream, fps_of, frame_count, probe, video_stream  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PREVIEW_BG = "#808080"
OPAQUE_MIN = 250   # 抽查帧 alpha 最小值都高于它 → 全不透明（铺了底）
EMPTY_MAX = 5      # 抽查帧 alpha 最大值都低于它 → 全透明（没有内容）
PRORES_4444 = ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", "-vendor", "apl0"]
_STAT = re.compile(r"lavfi\.signalstats\.(YMIN|YMAX|YAVG)=([0-9.]+)")


# ---------------------------------------------------------------- 项目属性

def is_alpha(proj: dict) -> bool:
    return ((proj.get("delivery") or {}).get("alpha")) is True


def preview_bg(proj: dict) -> str:
    bg = (proj.get("delivery") or {}).get("previewBackground") or DEFAULT_PREVIEW_BG
    return bg if re.fullmatch(r"#[0-9A-Fa-f]{6}", bg) else DEFAULT_PREVIEW_BG


def luma(hex_color: str) -> int:
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    return round(0.299 * r + 0.587 * g + 0.114 * b)


# ---------------------------------------------------------------- 透明度统计

def alpha_stats(media: str | Path, frames: list[int] | None = None) -> list[dict[str, float]]:
    """返回每帧 alpha 的 {min,max,avg}（0–255）。frames 为空时统计输入里的全部帧（适用于单张 PNG）。"""
    vf = "format=rgba,alphaextract,signalstats,metadata=print:file=-"
    if frames:
        sel = "+".join(f"eq(n\\,{int(n)})" for n in frames)
        vf = f"select='{sel}'," + vf
    cp = subprocess.run(["ffmpeg", "-v", "error", "-i", str(media), "-vf", vf, "-f", "null", "-"],
                        capture_output=True, text=True)
    if cp.returncode != 0:
        raise RuntimeError(f"alpha 统计失败：{cp.stderr.strip()[-300:]}")
    out: list[dict[str, float]] = []
    cur: dict[str, float] = {}
    for key, val in _STAT.findall(cp.stdout):
        cur[{"YMIN": "min", "YMAX": "max", "YAVG": "avg"}[key]] = round(float(val), 2)
        if len(cur) == 3:
            out.append(cur)
            cur = {}
    return out


def coverage_verdict(stats: list[dict[str, float]]) -> str:
    """opaque：所有帧都完全不透明；empty：所有帧都完全透明；ok：既有透明区域也有内容。"""
    if not stats:
        return "unknown"
    if all(s["min"] > OPAQUE_MIN for s in stats):
        return "opaque"
    if all(s["max"] < EMPTY_MAX for s in stats):
        return "empty"
    return "ok"


# ---------------------------------------------------------------- 渲染前抽帧（各引擎）

def probe_times(p: Path, proj: dict) -> list[float]:
    from tools.engines import html_director
    return html_director.snapshot_times(p, proj)


def _probe_pngs(p: Path, proj: dict, out_dir: Path, times: list[float], *, keep_alpha: bool = True) -> list[Path]:
    """按引擎截图。keep_alpha=True 去背景（保留透明通道）；False 与该引擎渲染 MP4 时的截图方式一致（导演引擎不去背景）。"""
    from tools.engines import html_director
    from tools._privacy import privacy_env
    engine = proj.get("engine", "hyperframes")
    d = proj.get("delivery") or {}
    out_dir.mkdir(parents=True, exist_ok=True)
    if engine == "html-director":
        cp = subprocess.run(
            ["node", str(html_director.DIRECTOR_EXPORTER), "--html", str((p / "output_video.html").resolve()),
             "--snapshots", str(out_dir.resolve()), "--times", ",".join(f"{t:.6f}" for t in times),
             *(["--alpha"] if keep_alpha else []),
             "--width", str(int(d.get("width", 1080))), "--height", str(int(d.get("height", 1920)))],
            cwd=str(ROOT), env=privacy_env(), capture_output=True, text=True, timeout=300)
        if cp.returncode != 0:
            raise RuntimeError((cp.stderr or cp.stdout)[-300:])
    elif engine == "hyperframes":
        from tools import _hf
        cp = _hf.run(["snapshot", "--at", ",".join(f"{t:g}" for t in times), "--no-end", "--out", str(out_dir.resolve())],
                     cwd=p / "composition", timeout=600)
        if cp.returncode != 0:
            raise RuntimeError((cp.stderr or cp.stdout)[-300:])
    elif engine == "remotion":
        from tools import _remotion
        from tools.engines import remotion as rmt
        res = Result(tool="alpha.probe")
        bundle = rmt._bundle(p, res)
        if not bundle:
            raise RuntimeError(res.issues[0]["message"] if res.issues else "Remotion 打包失败")
        fps = float(d.get("fps", 30))
        for i, t in enumerate(times):
            out = out_dir.resolve() / f"probe-{i:02d}.png"
            cp = _remotion.run(["still", str(bundle), rmt.COMPOSITION_ID, str(out), f"--frame={int(t * fps)}",
                                "--image-format=png"], cwd=rmt.rdir(p), timeout=300)
            if cp.returncode != 0:
                raise RuntimeError(rmt._cli_error(cp))
    else:
        raise RuntimeError(f"未知引擎 {engine}")
    return sorted(x for x in out_dir.iterdir() if x.suffix == ".png" and x.stat().st_size > 0)


def probe_project(p: Path, proj: dict, res: Result) -> bool:
    """渲染前检查：透明项目抽帧判定。全不透明 → ALPHA_OPAQUE 阻断。写 checks/alpha-probe.json。"""
    times = probe_times(p, proj)
    snap_dir = p / "checks" / "alpha-probe"
    if snap_dir.exists():
        shutil.rmtree(snap_dir)
    try:
        pngs = _probe_pngs(p, proj, snap_dir, times)
        stats = [alpha_stats(x)[0] for x in pngs]
    except (RuntimeError, IndexError, subprocess.TimeoutExpired) as exc:
        res.add_issue("ALPHA_PROBE_FAILED", f"透明项目抽帧失败：{exc}", location=str(snap_dir))
        return False
    verdict = coverage_verdict(stats)
    rep = {"tool": "alpha_probe", "verdict": verdict, "times": times,
           "frames": [{"file": x.relative_to(p).as_posix(), **s} for x, s in zip(pngs, stats)]}
    (p / "checks" / "alpha-probe.json").write_text(json.dumps(rep, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts.append("checks/alpha-probe.json")
    res.metrics["alphaProbe"] = verdict
    if verdict == "opaque":
        res.add_issue("ALPHA_OPAQUE", "透明项目的抽查帧全部完全不透明：根节点或全屏层铺了底色、满屏纹理或暗角。"
                      "去掉全屏底层后重跑 check（阴影、发光、局部衬底可以保留）", location="checks/alpha-probe.json")
        return False
    if verdict == "empty":
        res.add_issue("ALPHA_EMPTY", "透明项目的抽查帧全部完全透明，画面里没有内容", severity="warning",
                      location="checks/alpha-probe.json")
    return True


# ---------------------------------------------------------------- 审片版与联系表

# sRGB 像素编码成 YUV 时用：BT.709 矩阵，并写明原色 bt709 / 传递 sRGB / 矩阵 bt709（Apple 解码可精确还原）
ENCODE_709 = ("scale=out_color_matrix=bt709:out_range=tv,{fmt},"
              "setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv")


def decode_rgba(stream: dict | None) -> str:
    """按视频自身的颜色标记把 YUV 解成 RGBA。ffmpeg 不会自动采用标记里的矩阵：bt709 标记的母版
    按默认 BT.601 解会把 #DF3628 解成 #CF2328。没有标记的旧母版沿用 BT.601（与当初编码一致）。"""
    cs = (stream or {}).get("color_space") or ""
    matrix = "bt709" if cs in ("bt709", "bt709nc") else "bt601"
    return f"scale=in_color_matrix={matrix}:in_range=tv,format=rgba"


def derive_preview(master: Path, out_mp4: Path, bg: str, *, has_audio: bool) -> None:
    """母版叠在纯色底上转成 H.264 审片版；帧数、时长与母版一致。在 RGB 下合成，颜色按母版标记解读。"""
    info = probe(master)
    v = video_stream(info) or {}
    w, h, fps = v["width"], v["height"], v.get("r_frame_rate", "30/1")
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c=0x{bg[1:]}:s={w}x{h}:r={fps}",
           "-i", str(master), "-filter_complex",
           f"[1:v]{decode_rgba(v)}[fg];[0:v]format=rgba[bg];"
           f"[bg][fg]overlay=shortest=1:format=rgb,{ENCODE_709.format(fmt='format=yuv420p')}[v]",
           "-map", "[v]"]
    if has_audio and audio_stream(info):
        cmd += ["-map", "1:a", "-c:a", "aac", "-b:a", "192k"]
    else:
        cmd += ["-an"]
    cmd += ["-c:v", "libx264", "-crf", "17", "-preset", "medium", "-movflags", "+faststart", str(out_mp4)]
    cp = subprocess.run(cmd, capture_output=True, text=True)
    if cp.returncode != 0:
        raise RuntimeError(f"派生审片版失败：{cp.stderr.strip()[-400:]}")


def sample_frames(master: Path, n: int = 6) -> list[int]:
    total = frame_count(probe(master))
    if total <= 0:
        return [0]
    return sorted({min(total - 1, round((i + 0.5) * total / n)) for i in range(n)})


def alpha_sheet(master: Path, out_png: Path, frames: list[int] | None = None, *, thumb_w: int = 360) -> list[int]:
    """三底联系表：每列一帧，三行依次叠在棋盘格、纯白、纯黑上，用来看半透明边缘有没有黑边或白边。"""
    frames = frames or sample_frames(master)
    v = video_stream(probe(master)) or {}
    th = max(2, round(thumb_w * v["height"] / v["width"] / 2) * 2)
    with tempfile.TemporaryDirectory(prefix="avs-alpha-") as tmp:
        tmp_p = Path(tmp)
        sel = "+".join(f"eq(n\\,{n})" for n in frames)
        cp = subprocess.run(["ffmpeg", "-v", "error", "-i", str(master), "-vf",
                             f"select='{sel}',{decode_rgba(v)},scale={thumb_w}:{th}:flags=lanczos", "-fps_mode", "passthrough",
                             str(tmp_p / "f-%02d.png")], capture_output=True, text=True)
        if cp.returncode != 0:
            raise RuntimeError(f"联系表抽帧失败：{cp.stderr.strip()[-300:]}")
        shots = sorted(tmp_p.glob("f-*.png"))
        if not shots:
            raise RuntimeError("联系表抽帧为空")
        cols = len(shots)
        checker = (f"color=c=0xCCCCCC:s={thumb_w}x{th},format=rgb24,"
                   f"geq=r='if(eq(mod(floor(X/16)+floor(Y/16)\\,2)\\,0)\\,204\\,153)':g='if(eq(mod(floor(X/16)+floor(Y/16)\\,2)\\,0)\\,204\\,153)':"
                   f"b='if(eq(mod(floor(X/16)+floor(Y/16)\\,2)\\,0)\\,204\\,153)'")
        bases = [checker, f"color=c=white:s={thumb_w}x{th}", f"color=c=black:s={thumb_w}x{th}"]
        inputs: list[str] = []
        for b in bases:
            inputs += ["-f", "lavfi", "-i", b + ",trim=end_frame=1"]
        for s in shots:
            inputs += ["-i", str(s)]
        parts: list[str] = []
        tiles: list[str] = []
        for r in range(3):
            parts.append(f"[{r}:v]split={cols}" + "".join(f"[b{r}_{c}]" for c in range(cols)) if cols > 1
                         else f"[{r}:v]null[b{r}_0]")
        for c in range(cols):
            parts.append(f"[{3 + c}:v]split=3[s{c}_0][s{c}_1][s{c}_2]")
        for r in range(3):
            for c in range(cols):
                parts.append(f"[b{r}_{c}][s{c}_{r}]overlay=format=auto[t{r}_{c}]")
                tiles.append(f"[t{r}_{c}]")
        layout = "|".join(f"{c * thumb_w}_{r * th}" for r in range(3) for c in range(cols))
        parts.append("".join(tiles) + f"xstack=inputs={3 * cols}:layout={layout}[out]")
        out_png.parent.mkdir(parents=True, exist_ok=True)
        cp = subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(parts),
                             "-map", "[out]", "-frames:v", "1", str(out_png)], capture_output=True, text=True)
        if cp.returncode != 0:
            raise RuntimeError(f"联系表合成失败：{cp.stderr.strip()[-400:]}")
    return frames


# ---------------------------------------------------------------- 母版终检

def inspect_master(master: Path, preview: Path, expect: dict, sheet_png: Path | None = None) -> list[Check]:
    """五项：alpha-spec / alpha-frames / alpha-audio / alpha-coverage / alpha-edges。"""
    checks: list[Check] = []
    try:
        info = probe(master)
    except RuntimeError as exc:
        return [Check("alpha-spec", "fail", None, f"母版无法读取：{exc}")]
    v, a = video_stream(info) or {}, audio_stream(info)
    got = {"codec": v.get("codec_name"), "profile": v.get("profile"), "pixFmt": v.get("pix_fmt"),
           "width": v.get("width"), "height": v.get("height"), "fps": round(fps_of(v), 3) if v else None}
    spec_ok = (got["codec"] == "prores" and "4444" in str(got["profile"]) and str(got["pixFmt"]).startswith("yuva")
               and (got["width"], got["height"]) == (expect["width"], expect["height"])
               and got["fps"] is not None and abs(got["fps"] - expect["fps"]) < 1e-3)
    checks.append(Check("alpha-spec", "pass" if spec_ok else "fail", got,
                        f"期望 ProRes 4444 + yuva 像素格式，{expect['width']}x{expect['height']}@{expect['fps']}"))
    try:
        pinfo = probe(preview)
    except RuntimeError:
        pinfo = {}
    mf, pf = frame_count(info), frame_count(pinfo) if pinfo else -1
    checks.append(Check("alpha-frames", "pass" if mf == pf and mf > 0 else "fail", {"master": mf, "preview": pf},
                        "母版与审片版帧数须一致"))
    want = expect.get("audio", "required")
    if want == "none":
        checks.append(Check("alpha-audio", "not-applicable", None, "无声项目"))
    else:
        pa = audio_stream(pinfo) if pinfo else None
        if a is None:
            checks.append(Check("alpha-audio", "fail" if want == "required" else "needs-review", None, "母版没有音频流"))
        else:
            fps = expect["fps"]
            md = float(a.get("duration") or info.get("format", {}).get("duration") or 0)
            pd = float((pa or {}).get("duration") or (pinfo.get("format") or {}).get("duration") or 0)
            ok = pa is not None and abs(md - pd) <= 1.0 / fps + 0.03
            checks.append(Check("alpha-audio", "pass" if ok else "fail",
                                {"codec": a.get("codec_name"), "masterSec": round(md, 3), "previewSec": round(pd, 3)},
                                "母版音轨时长与审片版相差不超过 1 帧（AAC 编码器补帧另留 30 ms）"))
    frames = sample_frames(master)
    try:
        stats = alpha_stats(master, frames)
    except RuntimeError as exc:
        checks.append(Check("alpha-coverage", "not-tested", None, str(exc)))
        stats = []
    if stats:
        verdict = coverage_verdict(stats)
        state = {"ok": "pass", "opaque": "fail", "empty": "fail"}.get(verdict, "not-tested")
        detail = {"ok": "抽查帧里既有透明区域也有内容", "opaque": "ALPHA_OPAQUE：抽查帧全部完全不透明",
                  "empty": "ALPHA_EMPTY：抽查帧全部完全透明"}.get(verdict, "")
        checks.append(Check("alpha-coverage", state, [{"frame": f, **s} for f, s in zip(frames, stats)], detail))
    if sheet_png is not None:
        try:
            alpha_sheet(master, sheet_png, frames)
            checks.append(Check("alpha-edges", "needs-review", str(sheet_png.name),
                                "看三底联系表（棋盘格 / 纯白 / 纯黑）：半透明边缘不能有黑边或白边，结论写进交付说明"))
        except RuntimeError as exc:
            checks.append(Check("alpha-edges", "not-tested", None, str(exc)))
    return checks


# ---------------------------------------------------------------- CLI

def _export_entry(proj: dict, version: str) -> dict[str, Any] | None:
    return next((e for e in proj.get("exports") or [] if e.get("version") == version), None)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s1 = sub.add_parser("sheet")
    s1.add_argument("--project", required=True)
    s1.add_argument("--version", required=True)
    s2 = sub.add_parser("probe")
    s2.add_argument("--project", required=True)
    a = ap.parse_args(argv)
    p = Path(a.project).resolve()
    proj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    if a.cmd == "probe":
        res = Result(tool="alpha.probe")
        if not is_alpha(proj):
            res.add_issue("NOT_ALPHA_PROJECT", "项目未声明 delivery.alpha", severity="warning")
        else:
            probe_project(p, proj, res)
        return res.emit(p)
    res = Result(tool="alpha.sheet")
    e = _export_entry(proj, a.version)
    master = p / ((e or {}).get("alphaMaster") or {}).get("path", "") if e else None
    if not e or not master or not master.is_file():
        res.add_issue("ALPHA_MASTER_MISSING", f"版本 {a.version} 没有透明母版", location=str(p / "exports"))
        return res.emit(p)
    out = p / "checks" / f"alpha-sheet-{a.version}.png"
    try:
        frames = alpha_sheet(master, out)
    except RuntimeError as exc:
        res.add_issue("ALPHA_SHEET_FAILED", str(exc), location=str(master))
        return res.emit(p)
    res.artifacts.append(out.relative_to(p).as_posix())
    res.metrics["frames"] = frames
    res.nextAction = "看图：棋盘格 / 纯白 / 纯黑三行里半透明边缘不能有黑边或白边"
    return res.emit(p)


if __name__ == "__main__":
    sys.exit(main())
