#!/usr/bin/env python3
"""效果示意（S30）：每条 4 秒的轻量循环，只求看出风格特征。与完整样片分开，不能换文案，也不算导出验证。

用法：
    .venv/bin/python tools/look_sketch.py build [S001 …] [--all]     # 只重做代码变过的；--all 连工具箱改动一起重做
    .venv/bin/python tools/look_sketch.py sheet S001 S002 … --out a.jpg
    .venv/bin/python tools/look_sketch.py check
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402

LookError = lib.LookError
W, H, FPS, SEC = 640, 360, 24, 4
MAX_BYTES = 400_000
BATCH, PARALLEL = 12, 3
HEAD = re.compile(r'^S(3?)\("(S\d{3,5})"', re.M)


def folder(root: Path) -> Path:
    return lib.base(root) / "sketches"


_BLOCKS_CACHE: dict[str, tuple[Any, dict[str, dict[str, Any]]]] = {}


def blocks(root: Path) -> dict[str, dict[str, Any]]:
    """按行首的 S("编号" / S3("编号" 切出每条示意的源码。"""
    d = folder(root)
    files = sorted(d.glob("g*.js")) if d.is_dir() else []
    stamp = tuple((f.name, f.stat().st_mtime_ns) for f in files)
    key = str(d)
    if _BLOCKS_CACHE.get(key, (None,))[0] != stamp:
        out: dict[str, dict[str, Any]] = {}
        for f in files:
            s = f.read_text(encoding="utf-8")
            marks = list(HEAD.finditer(s))
            for m, end in zip(marks, [*(x.start() for x in marks[1:]), len(s)]):
                if m[2] in out:
                    raise LookError("DUPLICATE_SKETCH", f"{m[2]} 写了两次")
                code = s[m.start():end].strip()
                out[m[2]] = {"code": code, "sha": hashlib.sha256(code.encode()).hexdigest()[:16], "file": f.name, "three": bool(m[1])}
        _BLOCKS_CACHE[key] = (stamp, out)
    return _BLOCKS_CACHE[key][1]


# ---------------------------------------------------------------- 实时运行

STRING = re.compile(r'"((?:[^"\\\n]|\\.)*)"')
HEX = re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})")
CJK = re.compile(r"[\u3400-\u9fff]")
LIVE_K = 3


def literals(code: str) -> list[dict[str, Any]]:
    """源码里能换的东西：画面上的文字和颜色。同一个字面量出现几次就一起换，保证前后一致。"""
    found: dict[tuple[str, str], dict[str, Any]] = {}
    for m in STRING.finditer(code):
        raw, before = m[1], code[max(0, m.start() - 60):m.start()]
        if re.search(r"S3?\($", before) and re.fullmatch(r"S\d{3,5}", raw):
            continue
        if HEX.fullmatch(raw):
            kind = "color"
        elif raw and (CJK.search(raw) or re.search(r"(?:txt|typed)\($", before)):
            kind = "text"
        else:
            continue
        row = found.setdefault((kind, raw), {"type": kind, "default": json.loads(f'"{raw}"'), "raw": raw, "count": 0, "use": set()})
        row["count"] += 1
        if kind == "color":
            call = re.findall(r"([A-Za-z_.]+)\((?:[^()]|\([^()]*\))*$", before)
            row["use"].add("bg" if call[-1:] == ["bg"] or before.rstrip().endswith("s.bg = [") else "text" if call[-1:] and call[-1].endswith("txt") else "shape")
    n = {"text": 0, "color": 0}
    out = []
    for row in found.values():
        n[row["type"]] += 1
        use = row.pop("use")
        if row["type"] == "color":
            row |= {"key": f"c{n['color']}", "label": "底色" if "bg" in use else "文字颜色" if use == {"text"} else "图形颜色"}
        else:
            size = len(row["default"])
            row |= {"key": f"x{n['text']}", "label": f"文字「{row['default'][:8]}」", "max": max(size + 2, round(size * 1.6))}
        out.append(row)
    return out


def live_manifest(root: Path, sid: str) -> dict[str, Any] | None:
    """把一条示意当作可运行的样片来用。只列出逐条试改过、画面确实会变的参数。"""
    b = blocks(root).get(sid)
    if not b:
        return None
    f = (lib.facts(root).get(sid) or {})
    fresh = f.get("sha") == b["sha"]
    ok = set(f.get("params") or []) if fresh else set()
    a = lib.baseline(root).get(sid) or {}
    return {"id": sid, "title": a.get("name", sid), "kind": "style", "sketch": True, "duration": SEC, "poster": 2.4, "mode": "sketch", "seekable": True, "aspects": ["16:9"],
            "scale": LIVE_K if fresh and f.get("sharp") else 1, "three": b["three"], "tech": ["Three.js"] if b["three"] else ["Canvas 2D"], "sha": b["sha"],
            "params": [{k: v for k, v in p.items() if k in ("key", "label", "type", "default", "max")} for p in literals(b["code"]) if p["key"] in ok]}


def live_scripts(root: Path, m: dict[str, Any], params: dict[str, Any], scale: int | None = None) -> list[str]:
    """实时页要按顺序装入的脚本。换文案和颜色是在源码里替换字面量，不做运行时猜测。"""
    code, changed = blocks(root)[m["id"]]["code"], []
    swap = {p["raw"]: json.dumps(params[p["key"]], ensure_ascii=False)[1:-1] for p in literals(code) if p["key"] in params and params[p["key"]] != p["default"]}
    changed = [params[p["key"]] for p in literals(code) if p["type"] == "text" and p["key"] in params and params[p["key"]] != p["default"]]
    if swap:
        code = STRING.sub(lambda q: f'"{swap[q[1]]}"' if q[1] in swap else q[0], code)
    three = [(lib.base(root) / "samples/_runtime/three.min.js").read_text(encoding="utf-8")] if m["three"] else []
    init = f"window.AVS_K = {scale or m['scale']}; window.AVS_ID = {json.dumps(m['id'])}; window.AVS_CHANGED = {json.dumps(changed, ensure_ascii=False)};"
    return [*three, (lib.base(root) / "samples/_runtime/runtime.js").read_text(encoding="utf-8"),
            init + (folder(root) / "kit.js").read_text(encoding="utf-8") + "\n" + code, (folder(root) / "live.js").read_text(encoding="utf-8")]


def page(root: Path, ids: list[str], out: Path) -> None:
    src = blocks(root)
    if missing := [i for i in ids if i not in src]:
        raise LookError("SKETCH_NOT_FOUND", f"没有示意代码：{'、'.join(missing)}", 404)
    out.mkdir(parents=True, exist_ok=True)
    for f in ("NotoSansSC-Regular.otf", "NotoSansSC-Black.otf"):
        shutil.copyfile(ROOT / "media/fonts" / f, out / f)
    need3 = any(src[i]["three"] for i in ids)
    if need3:
        for f in ("three.module.js", "three.core.js"):
            shutil.copyfile(ROOT / "node_modules/three/build" / f, out / f)
    runtime = (lib.base(root) / "samples/_runtime/runtime.js").read_text(encoding="utf-8")
    code = "\n".join([(folder(root) / "kit.js").read_text(encoding="utf-8"), *(src[i]["code"] for i in ids)])
    (out / "index.html").write_text(f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>效果示意</title><style>
@font-face{{font-family:"Noto Sans SC";src:url("NotoSansSC-Regular.otf");font-weight:400}}@font-face{{font-family:"Noto Sans SC";src:url("NotoSansSC-Black.otf");font-weight:900}}
body{{margin:0;overflow:hidden;background:#000}}canvas{{display:block}}</style></head><body><canvas width="{W}" height="{H}"></canvas>
<script>{runtime}</script><script>{code}
const IDS = {json.dumps(ids)}, MAIN = document.querySelector("canvas").getContext("2d");
window.seekTo = (x) => {{ const k = min(IDS.length - 1, floor(x / D + 1e-6)), t = max(0, x - k * D); c = MAIN; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = "none"; c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, W, H); c.save(); try {{ SK[IDS[k]](t); }} catch (e) {{ throw new Error(IDS[k] + "：" + e.message); }} c.restore(); }};
</script><script type="module">{'import * as T from "./three.module.js"; window.THREE = T;' if need3 else ''}
await Promise.all([400, 900].map((w) => document.fonts.load(`${{w}} 40px "Noto Sans SC"`, "字Aa1"))); IDS.forEach((_, k) => window.seekTo(k * D)); window.seekTo(0); window.__ready = true;</script></body></html>""", encoding="utf-8")


def _run(cmd: list[str], timeout: int = 900) -> str:
    cp = subprocess.run(cmd, cwd=ROOT, env=privacy_env(), capture_output=True, text=True, timeout=timeout)
    if cp.returncode:
        raise LookError("EXPORT_FAILED", (cp.stderr or cp.stdout)[-900:], 500)
    return cp.stdout


def _batch(root: Path, ids: list[str], src: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """一次渲染多条，再按 4 秒切开，省去反复启动浏览器。"""
    media, rows = folder(root) / "media", {}
    media.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="look-sketch-") as tmp:
        t = Path(tmp)
        page(root, ids, t / "p")
        raw = t / "raw.mkv"
        _run(["node", "tools/export_html_video.mjs", "--html", str(t / "p/index.html"), "--out", str(raw), "--width", str(W), "--height", str(H),
              "--fps", str(FPS), "--duration", str(SEC * len(ids)), "--workers", "2", "--lossless"])
        for k, i in enumerate(ids):
            cut = ["ffmpeg", "-v", "error", "-y", "-ss", str(k * SEC), "-t", str(SEC), "-i", str(raw)]
            _run([*cut, "-an", "-vf", "format=yuv420p", "-c:v", "libvpx-vp9", "-crf", "38", "-b:v", "260k", "-row-mt", "1", "-cpu-used", "2", str(t / "v.webm")])
            _run(["ffmpeg", "-v", "error", "-y", "-ss", str(k * SEC + 2.4), "-i", str(raw), "-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "5", str(t / "p.jpg")])
            shutil.move(t / "v.webm", media / f"{i}.webm")
            shutil.move(t / "p.jpg", media / f"{i}.jpg")
            rows[i] = {"sha": src[i]["sha"], "file": src[i]["file"], "bytes": (media / f"{i}.webm").stat().st_size}
    return rows


def build(root: Path, ids: list[str] | None = None, *, everything: bool = False) -> list[str]:
    done = lib.samples(root)  # 已经做成完整样片的不再出示意
    src, old = {i: b for i, b in blocks(root).items() if i not in done}, lib.sketch_index(root)
    todo = [i for i in ids or src if everything or ids or (old.get(i) or {}).get("sha") != src[i]["sha"] or not (folder(root) / "media" / f"{i}.webm").is_file()]
    todo.sort(key=lambda i: (src[i]["three"], i))
    with ThreadPoolExecutor(PARALLEL) as pool:
        for rows in pool.map(lambda b: _batch(root, b, src), [todo[k:k + BATCH] for k in range(0, len(todo), BATCH)]):
            old.update(rows)
            lib._cache._atomic_write_json(folder(root) / "index.json", {k: old[k] for k in sorted(old) if k in src})
    return todo


def sheet(root: Path, ids: list[str], out: Path, times: tuple[float, ...] = (0.7, 1.9, 3.1), cols: int = 6, tile: int = 300) -> Path:
    """每条取三个时刻并排，一张图看一批。"""
    with tempfile.TemporaryDirectory(prefix="look-sheet-") as tmp:
        t = Path(tmp)
        page(root, ids, t / "p")
        _run(["node", "tools/export_html_video.mjs", "--html", str(t / "p/index.html"), "--snapshots", str(t / "s"), "--width", str(W), "--height", str(H),
              "--times", ",".join(str(k * SEC + x) for k in range(len(ids)) for x in times)])
        for n, f in enumerate(sorted((t / "s").glob("snap-*.png"))):
            f.rename(t / f"f{n:04}.png")
        n = len(ids) * len(times)
        _run(["ffmpeg", "-v", "error", "-y", "-i", str(t / "f%04d.png"), "-vf", f"scale={tile}:-2,tile={cols}x{-(-n // cols)}:padding=3:color=white", "-frames:v", "1", "-q:v", "4", str(out)])
    return out


def check(root: Path) -> dict[str, Any]:
    """缺漏、过期、空白、静止、超时长、超体积。只查客观项，好不好看要人看。"""
    src, idx, smp, every = blocks(root), lib.sketch_index(root), lib.samples(root), lib.load_all(root)
    problems: list[str] = []
    for i, a in every.items():
        if a.get("origin") and a["kind"] in ("style", "effect") and i not in smp and not lib.sketch(root, a, idx, smp):
            problems.append(f"{i} 没有可看的画面")
    def one(i: str) -> list[str]:
        f, bad = folder(root) / "media" / f"{i}.webm", []
        if i not in src:
            return [f"{i} 有记录但没有源码"]
        if not f.is_file() or idx[i]["sha"] != src[i]["sha"]:
            return [f"{i} 需要重做"]
        if f.stat().st_size > MAX_BYTES:
            bad.append(f"{i} 体积 {f.stat().st_size // 1000} KB")
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vf", "fps=4,scale=64:36", "-pix_fmt", "gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
        fr = [raw[k:k + 2304] for k in range(0, len(raw), 2304)]
        if not 12 <= len(fr) <= SEC * 4 + 1:
            bad.append(f"{i} 时长不对（{len(fr) / 4} 秒）")
        if max(max(x) - min(x) for x in fr) < 24:
            bad.append(f"{i} 画面近乎空白")
        if max(sum(abs(p - q) for p, q in zip(fr[0], x)) / 2304 for x in fr[1:]) < 0.6:
            bad.append(f"{i} 几乎不动")
        return bad
    with ThreadPoolExecutor(6) as pool:
        for bad in pool.map(one, sorted(idx)):
            problems += bad
    size = sum(f.stat().st_size for f in (folder(root) / "media").glob("*"))
    return {"pass": not problems, "sketches": len(idx), "megabytes": round(size / 1e6, 1), "problems": problems}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="效果示意")
    ap.add_argument("cmd", choices=("build", "sheet", "check"))
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", default="")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "build":
            print(json.dumps({"built": build(ROOT, a.ids or None, everything=a.all)}, ensure_ascii=False))
        elif a.cmd == "sheet":
            print(sheet(ROOT, a.ids, Path(a.out).resolve()))
        else:
            r = check(ROOT)
            print(json.dumps(r, ensure_ascii=False, indent=1))
            return 0 if r["pass"] else 1
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
