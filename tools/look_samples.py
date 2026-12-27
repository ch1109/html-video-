#!/usr/bin/env python3
"""样片装配与导出（S30）。预览页和导出页由同一个函数拼成，只有字体与素材的前缀不同。

用法：
    .venv/bin/python tools/look_samples.py sheet S203 --size 1920x1080          # 逐帧联系表
    .venv/bin/python tools/look_samples.py render S203 --size 1080x1920 --out a.mp4 [--params '{…}']
    .venv/bin/python tools/look_samples.py loops [S203 …]                        # 重做放映墙用的循环预览
"""
from __future__ import annotations

import argparse
import base64
import functools
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402

LookError = lib.LookError
SIZES = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080)}
# 预览与导出允许的差别：字形边缘抗锯齿受浏览器栅格缓存影响，色差超过 16/255 的像素最多占千分之一
TOLERANCE = 0.001
VENDOR = {"matter": "node_modules/matter-js/build/matter.min.js", "three": "library/samples/_runtime/three.min.js", "draw": "library/samples/_runtime/draw.js", "gl": "library/samples/_runtime/gl.js"}
MAX_IMAGE = 6_000_000  # 一张替换图片的上限（data URL 字数）
# 样片页：没有网络、没有表单、没有同源身份；图片、字体、音频只能取自本机工作台
CSP = ("sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
       "img-src {origin} data: blob:; font-src {origin}; media-src {origin}; connect-src 'none'; form-action 'none'; "
       "base-uri 'none'; frame-src 'none'; worker-src 'none'; frame-ancestors 'self'")
# 用户粘贴的代码更严：不能取任何地址，包括本机
CSP_UNTRUSTED = ("sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
                 "font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; "
                 "worker-src 'none'; frame-ancestors 'self'")


def manifest(root: Path, sample_id: str) -> dict[str, Any]:
    from tools import look_sketch
    m = lib.samples(root).get(sample_id) or lib.shows(root).get(sample_id) or look_sketch.live_manifest(root, sample_id)
    if not m:
        raise LookError("SAMPLE_NOT_FOUND", f"{sample_id} 还没有样片", 404)
    return m


@functools.lru_cache(maxsize=64)
def _data_url_cached(path_str: str, mtime_ns: int, size: int) -> str:
    path = Path(path_str)
    mime = "jpeg" if path.suffix == ".jpg" else path.suffix[1:]
    return f"data:image/{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def data_url(rel: str, root: Path = ROOT) -> str:
    """样片自带的默认画面。样片页没有网络也没有同源身份，画布要读像素，只能写进页面里。"""
    path = (root / rel).resolve()
    if not path.is_relative_to((root / "library").resolve()) or path.suffix not in (".webp", ".jpg", ".png") or not path.is_file():
        raise LookError("INVALID_PARAM", f"找不到默认画面 {rel}", 500)
    st = path.stat()
    return _data_url_cached(str(path), st.st_mtime_ns, st.st_size)


def clean_params(m: dict[str, Any], raw: dict[str, Any] | None, root: Path = ROOT) -> dict[str, Any]:
    raw = raw or {}
    if not isinstance(raw, dict):
        raise LookError("INVALID_PARAM", "参数须为对象")
    known = {p["key"]: p for p in m.get("params") or []}
    if bad := set(raw) - set(known):
        raise LookError("INVALID_PARAM", f"样片没有参数 {'、'.join(sorted(bad))}")
    out = {}
    for k, p in known.items():
        v = raw.get(k, p.get("default"))
        if p["type"] == "text":
            if not isinstance(v, str) or len(v) > p.get("max", 200):
                raise LookError("INVALID_PARAM", f"「{p['label']}」最多 {p.get('max', 200)} 字")
        elif p["type"] == "color":
            if not isinstance(v, str) or not re.fullmatch(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})", v):
                raise LookError("INVALID_PARAM", f"「{p['label']}」须为 #RRGGBB 颜色")
        elif p["type"] == "image":
            if v and (not isinstance(v, str) or len(v) > MAX_IMAGE or not re.fullmatch(r"data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+", v)):
                raise LookError("INVALID_PARAM", f"「{p['label']}」须为 PNG、JPG 或 WebP 图片，且不超过 4 MB")
            v = v or (data_url(p["file"], root) if p.get("file") else "")
        elif p["type"] == "choice":
            if v not in p["options"]:
                raise LookError("INVALID_PARAM", f"「{p['label']}」没有这个选项")
        elif p["type"] == "number":
            if type(v) not in (int, float) or not p["min"] <= v <= p["max"]:
                raise LookError("INVALID_PARAM", f"「{p['label']}」须在 {p['min']} 到 {p['max']} 之间")
        out[k] = v
    return out


def test_params(root: Path, m: dict[str, Any], test: dict[str, Any]) -> dict[str, Any]:
    """把统一测试内容按角色填进样片参数；样片没有的角色忽略，样片独有的参数保持默认。"""
    out = {}
    for p in m.get("params") or []:
        v = (test.get("text") or {}).get(p.get("role") or "")
        if isinstance(v, str) and v and p["type"] == "text":
            out[p["key"]] = v[: p.get("max", 200)]
        elif p["type"] == "number" and p.get("role") and "max" in p:
            # 测试内容没给数字就归零，样片据此不显示数量；不能让示例数字配上别的文案
            out[p["key"]] = min(p["max"], max(p["min"], v if type(v) in (int, float) else 0))
    if (test.get("text") or {}).get("quote") and "quote" in out:
        for k in ("before", "after"):  # 换了原句，默认的上下文就不再属于同一份文件
            if any(p["key"] == k for p in m["params"]):
                out[k] = test["text"].get(k, "")
    return out


def _json(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")


def html(root: Path, sample_id: str, *, params: dict | None = None, width: int = 1920, height: int = 1080,
         fps: int = 30, duration: float | None = None, fonts: str = "/files/media/fonts/", assets: str | None = None) -> str:
    m = manifest(root, sample_id)
    if not (200 <= width <= 3840 and 200 <= height <= 3840):
        raise LookError("INVALID_PARAM", "画幅尺寸超出范围")
    if duration is not None and not 1 <= duration <= 60:
        raise LookError("INVALID_PARAM", "时长须在 1 到 60 秒之间")
    folder = lib.base(root) / "samples"
    m_params = clean_params(m, params, root)
    files = [] if m.get("sketch") else ([ROOT / VENDOR[v] for v in m.get("vendor") or []] + [folder / "_runtime/runtime.js"]
             + [folder / u / "effect.js" for u in m.get("uses") or []] + [folder / sample_id / "sample.js"])
    if m.get("sketch"):
        from tools import look_sketch
        code = look_sketch.live_scripts(root, m, m_params)
    else:
        code = [f.read_text(encoding="utf-8") for f in files]
    code = [c.replace("</script", "<\\/script") for c in code]
    scripts = "\n".join(f"<script>{c}</script>" for c in code)
    cfg = {"id": sample_id, "width": width, "height": height, "fps": fps, "params": m_params,
           "duration": duration, "assetBase": assets if assets is not None else f"/files/library/samples/{sample_id}/assets/"}
    page = (folder / "_runtime/stage.html").read_text(encoding="utf-8")
    if m.get("fonts"):
        from tools import open_fonts
        page = page.replace("*{box-sizing", open_fonts.faces(ROOT, m["fonts"], fonts) + "\n*{box-sizing", 1)
    for k, v in {"__FONTS__": fonts, "__W__": str(width), "__H__": str(height), "__CONFIG__": _json(cfg), "__SCRIPTS__": scripts}.items():
        page = page.replace(k, v)
    return page


def wait_images(page: str) -> str:
    """图片太大不能放进网址：先装好页面，等工作台把图片递进来再启动。只改启动顺序，画面代码不动。"""
    a, b = page.index('<script type="application/json" id="look-config">'), page.index("</body>")
    conf = page[a:page.index("</script>", a) + 9]
    scripts = page[page.index("</script>", a) + 9:b]
    late = scripts.replace("<script>", '<script type="text/plain" data-late>')
    boot = """<script>addEventListener("message", function on(e) { if (e.source !== parent || !e.data || e.data.avs !== "images") return; removeEventListener("message", on);
const n = document.getElementById("look-config"), c = JSON.parse(n.textContent); for (const [k, v] of Object.entries(e.data.images || {})) if (k in c.params && /^data:image\\/(png|jpeg|webp);base64,/.test(v)) c.params[k] = v; n.textContent = JSON.stringify(c);
document.querySelectorAll("[data-late]").forEach((s) => { const x = document.createElement("script"); x.textContent = s.textContent; document.body.append(x); }); });
addEventListener("DOMContentLoaded", () => parent.postMessage({ avs: "images?" }, "*"));</script>"""
    return page[:a] + conf + late + boot + page[b:]


def write_page(root: Path, sample_id: str, out: Path, **kw: Any) -> dict[str, Any]:
    """写成自带素材的导出目录，交给现有逐帧导出器。"""
    m = manifest(root, sample_id)
    out.mkdir(parents=True, exist_ok=True)
    (out / "fonts").mkdir(exist_ok=True)
    for f in ("NotoSansSC-Regular.otf", "NotoSansSC-Black.otf"):
        if not (out / "fonts" / f).exists():
            shutil.copyfile(ROOT / "media/fonts" / f, out / "fonts" / f)
    if m.get("fonts"):
        from tools import open_fonts
        (out / "fonts/open").mkdir(exist_ok=True)
        for r in open_fonts.pick(ROOT, m["fonts"]):
            if not (out / "fonts/open" / r["file"]).exists():
                shutil.copyfile(ROOT / open_fonts.FOLDER / r["file"], out / "fonts/open" / r["file"])
    src = lib.base(root) / "samples" / sample_id / "assets"
    if src.is_dir():
        shutil.copytree(src, out / "assets", dirs_exist_ok=True)
    (out / "index.html").write_text(html(root, sample_id, fonts="fonts/", assets="assets/", **kw), encoding="utf-8")
    return m


def _export(page: Path, args: list[str], timeout: int = 600) -> None:
    cp = subprocess.run(["node", str(ROOT / "tools/export_html_video.mjs"), "--html", str(page), *args],
                        cwd=ROOT, env=privacy_env(), capture_output=True, text=True, timeout=timeout)
    if cp.returncode:
        raise LookError("EXPORT_FAILED", (cp.stderr or cp.stdout)[-600:], 500)


def render(root: Path, sample_id: str, out: Path, *, params: dict | None = None, width: int = 1920, height: int = 1080,
           fps: int = 30, duration: float | None = None, lossless: bool = False, workers: str = "auto") -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="look-") as tmp:
        m = write_page(root, sample_id, Path(tmp), params=params, width=width, height=height, fps=fps, duration=duration)
        dur = duration or m["duration"]
        audio = lib.base(root) / "samples" / sample_id / "assets" / str(m.get("audio") or "")
        extra = ["--lossless"] if lossless else (["--audio", str(audio)] if m.get("audio") and duration in (None, m["duration"]) else [])
        _export(Path(tmp) / "index.html", ["--out", str(out), "--width", str(width), "--height", str(height), "--fps", str(fps),
                                           "--duration", str(dur), "--workers", workers, *extra])
    return {"sample": sample_id, "out": str(out), "width": width, "height": height, "fps": fps, "duration": dur,
            "sampleSha": lib.sample_sha(root, sample_id)}


def snapshots(root: Path, sample_id: str, folder: Path, times: list[float], **kw: Any) -> list[Path]:
    with tempfile.TemporaryDirectory(prefix="look-") as tmp:
        write_page(root, sample_id, Path(tmp), **kw)
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("snap-*.png"):
            old.unlink()
        _export(Path(tmp) / "index.html", ["--snapshots", str(folder), "--times", ",".join(f"{t:.9f}" for t in times),
                                           "--width", str(kw.get("width", 1920)), "--height", str(kw.get("height", 1080))])
    return sorted(folder.glob("snap-*.png"))


def sheet(root: Path, sample_id: str, out: Path, *, count: int = 12, times: list[float] | None = None, cols: int = 4, tile: int = 480, **kw: Any) -> Path:
    dur = kw.get("duration") or manifest(root, sample_id)["duration"]
    times = times or [round(dur * (i + 0.5) / count, 3) for i in range(count)]
    with tempfile.TemporaryDirectory(prefix="look-sheet-") as tmp:
        shots = snapshots(root, sample_id, Path(tmp), times, **kw)
        for i, s in enumerate(shots):
            s.rename(Path(tmp) / f"f{i:03}.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{tmp}/f%03d.png", "-vf",
                        f"scale={tile}:-2,tile={cols}x{-(-len(shots) // cols)}:padding=6:color=white", "-frames:v", "1", str(out)], check=True)
    return out


def failed(message: str) -> str:
    """舞台没能生成时给外层页面的回话，外层会显示原因并保留上一个画面。"""
    say = json.dumps({"avs": "error", "message": message}, ensure_ascii=False).replace("<", "\\u003c")
    return f"<!doctype html><meta charset=utf-8><title>没能打开</title><script>parent.postMessage({say},'*')</script>"


def loops(root: Path, ids: list[str] | None = None) -> list[dict[str, Any]]:
    """放映墙用的轻量循环：样片真实渲染后压成 640 宽 WebM，附一张海报帧。"""
    rows = []
    for sid in ids or sorted(lib.samples(root)):
        m = manifest(root, sid)
        aspect = m.get("wall") or "16:9"
        w, h = SIZES[aspect]
        folder = lib.base(root) / "samples" / sid
        with tempfile.TemporaryDirectory(prefix="look-loop-") as tmp:
            raw = Path(tmp) / "raw.mkv"
            render(root, sid, raw, width=w, height=h, lossless=True)
            size = "640:-2" if w >= h else "480:-2"
            for crf in ("34", "41", "48"):  # 画面太碎的多压一档，预览不超过 0.9 MB
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-an", "-vf", f"scale={size}:flags=lanczos,format=yuv420p",
                                "-c:v", "libvpx-vp9", "-crf", crf, "-b:v", "0", "-row-mt", "1", str(folder / "loop.webm")], check=True)
                if (folder / "loop.webm").stat().st_size <= 900_000:
                    break
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(m.get("poster", m["duration"] / 2)), "-i", str(raw), "-frames:v", "1",
                            "-vf", f"scale={size}", "-q:v", "4", str(folder / "poster.jpg")], check=True)
        lib._cache._atomic_write_json(folder / "loop.json", {"sampleSha": lib.sample_sha(root, sid), "aspect": aspect})
        rows.append({"id": sid, "bytes": (folder / "loop.webm").stat().st_size})
    return rows


def verify(root: Path, sample_id: str, *, aspect: str = "16:9") -> dict[str, Any]:
    """真实导出核对：乱序跳播的截图，与顺序无损导出的同一帧逐像素比较（容差见 TOLERANCE）。通过才记“真实导出已验证”。"""
    m = manifest(root, sample_id)
    w, h = SIZES[aspect]
    fps, n = 30, round(m["duration"] * 30)
    picks = [round(n * k) for k in (0.12, 0.27, 0.41, 0.58, 0.73, 0.94)]
    shuffled = [picks[i] for i in (4, 1, 5, 0, 3, 2)]
    worst, exact = 0.0, True
    with tempfile.TemporaryDirectory(prefix="look-verify-") as tmp:
        t = Path(tmp)
        shots = snapshots(root, sample_id, t / "s", [f / fps for f in shuffled], width=w, height=h)
        render(root, sample_id, t / "v.mkv", width=w, height=h, lossless=True)
        got = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(t / "v.mkv")],
                             capture_output=True, text=True, check=True).stdout.strip().strip(",")
        order = {f: i for i, f in enumerate(sorted(shuffled))}
        expr = "+".join(f"eq(n\\,{f})" for f in sorted(shuffled))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(t / "v.mkv"), "-vf", f"select={expr}", "-fps_mode", "passthrough", str(t / "e%02d.png")], check=True)
        by_time = _snap_times(shots, [f / fps for f in shuffled])
        for f in shuffled:
            a, b = _rgb(by_time[f / fps]), _rgb(t / f"e{order[f] + 1:02}.png")
            if a != b:
                off = len(a) if len(a) != len(b) else sum(abs(x - y) > 16 for x, y in zip(a, b)) / 3
                worst, exact = max(worst, off / (w * h)), False
    ok = int(got) == n and worst <= TOLERANCE
    row = {"id": sample_id, "aspect": aspect, "frames": int(got), "expected": n, "exact": exact, "offShare": round(worst, 6), "pass": ok}
    if ok and lib.ID_RE.fullmatch(sample_id):  # 证据记在资产名下；挂在下面的样片只看结果
        lib.add_evidence(root, sample_id, {"type": "export", **{k: row[k] for k in ("aspect", "frames", "exact", "offShare")}, "fps": fps})
    return row


def _rgb(path: Path) -> bytes:
    return subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout


def _snap_times(shots: list[Path], times: list[float]) -> dict[float, Path]:
    """导出器按传入次序编号截图。"""
    if len(shots) != len(times):
        raise LookError("EXPORT_FAILED", f"应有 {len(times)} 张截图，实际 {len(shots)} 张", 500)
    return dict(zip(times, shots))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="样片装配与导出")
    ap.add_argument("cmd", choices=("sheet", "render", "loops", "verify"))
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--size", default="1920x1080")
    ap.add_argument("--out", default="")
    ap.add_argument("--params", default="{}")
    ap.add_argument("--times", default="")
    ap.add_argument("--duration", type=float)
    ap.add_argument("--lossless", action="store_true")
    a = ap.parse_args(argv)
    w, h = map(int, a.size.split("x"))
    kw = {"params": json.loads(a.params), "width": w, "height": h, "duration": a.duration}
    try:
        if a.cmd == "loops":
            print(json.dumps(loops(ROOT, a.ids or None), ensure_ascii=False))
        elif a.cmd == "verify":
            rows = [verify(ROOT, i, aspect="9:16" if h > w else "1:1" if h == w else "16:9") for i in a.ids or sorted(lib.samples(ROOT))]
            print(json.dumps(rows, ensure_ascii=False))
            return 0 if all(r["pass"] for r in rows) else 1
        elif a.cmd == "render":
            print(json.dumps(render(ROOT, a.ids[0], Path(a.out).resolve(), lossless=a.lossless, **kw), ensure_ascii=False))
        else:
            t = [float(x) for x in a.times.split(",") if x] or None
            print(sheet(ROOT, a.ids[0], Path(a.out).resolve(), times=t, **kw))
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
