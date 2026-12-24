#!/usr/bin/env python3
"""技术示例（S30）：每项技术 5 条、每条 5 秒，由对应的库真实运行出来，另附可复制的提示词。与效果示意、完整样片分开。

用法：
    .venv/bin/python tools/look_tech.py build [T017 T025-2 …] [--all]    # 只重做源码变过的
    .venv/bin/python tools/look_tech.py sheet T017 … --out a.jpg         # 联系表，每条一行五个时刻
    .venv/bin/python tools/look_tech.py check
    .venv/bin/python tools/look_tech.py twice T017-1 …                   # 渲染两次逐帧比对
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
SEC, MAX_BYTES = 5, 500_000
HEAD = re.compile(r"^(?:export (?:const|function|async function) d|/\* d|def d)(\d+)\b", re.M)  # 名字冲突时可用注释 /* d3 */ 起头


def folder(root: Path) -> Path:
    return lib.base(root) / "techdemos"


def blocks(root: Path) -> dict[str, dict[str, str]]:
    """按 `export const d1` 切出每条示例。文件开头的公用部分改了，同文件的示例都要重做。"""
    out: dict[str, dict[str, str]] = {}
    for f in sorted((folder(root) / "src").glob("T*.*")):
        s = f.read_text(encoding="utf-8")
        marks = list(HEAD.finditer(s))
        head = s[:marks[0].start()] if marks else s
        for m, end in zip(marks, [*(x.start() for x in marks[1:]), len(s)]):
            out[f"{f.stem}-{m[1]}"] = {"file": f.name, "sha": hashlib.sha256((head + s[m.start():end]).encode()).hexdigest()[:16]}
    return out


def pick(root: Path, names: list[str]) -> list[str]:
    src = blocks(root)
    got = [i for i in src if not names or i in names or i.split("-")[0] in names]
    if missing := [n for n in names if not any(i == n or i.split("-")[0] == n for i in got)]:
        raise LookError("DEMO_NOT_FOUND", f"没有示例代码：{'、'.join(missing)}", 404)
    return got


def _blender(i: str, out: Path, *extra: str) -> dict[str, Any]:
    """T070 不走浏览器：由本机 Blender 逐帧渲染，编码参数与 look_tech_render.mjs 一致。"""
    exe = next((x for x in (shutil.which("blender"), "/Applications/Blender.app/Contents/MacOS/Blender") if x and Path(x).is_file()), None)
    if not exe:
        return {"id": i, "ok": False, "error": "没有找到 Blender，请先安装"}
    stem, n = i.split("-")
    out.mkdir(parents=True, exist_ok=True)
    times = [float(x) for x in extra[1].split(",")] if extra[:1] == ("--times",) else None
    with tempfile.TemporaryDirectory(prefix="look-blender-") as tmp:
        arg = json.dumps({"fn": f"d{n}", "out": tmp, "times": times})
        cp = subprocess.run([exe, "-b", "--factory-startup", "--offline-mode", "--python-exit-code", "1", "--python", str(folder(ROOT) / "src" / f"{stem}.py"), "--", arg],
                            env=privacy_env(), capture_output=True, text=True, timeout=3600)
        fr = sorted(Path(tmp).glob("f*.png"))
        if cp.returncode or len(fr) != len(times or range(SEC * 24)):
            return {"id": i, "ok": False, "error": (cp.stderr or cp.stdout)[-1500:]}
        if times:
            for k, f in enumerate(fr):
                shutil.move(f, out / f"{i}@{k}.png")
        elif "--hash" in extra:
            (out / f"{i}.json").write_text(json.dumps([hashlib.sha256(subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout).hexdigest()[:16] for f in fr]))
        else:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "24", "-i", f"{tmp}/f%04d.png", "-an", "-vf", "format=yuv420p", "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "520k", "-row-mt", "1", "-cpu-used", "2", str(out / f"{i}.webm")], check=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(fr[72]), "-vf", "scale=480:-2", "-q:v", "4", str(out / f"{i}.jpg")], check=True)
    return {"id": i, "ok": True}


def _render(ids: list[str], out: Path, *extra: str) -> list[dict[str, Any]]:
    if native := [i for i in ids if i.startswith("T070-")]:
        rest = [i for i in ids if i not in native]
        done = _render(rest, out, *extra) if rest else []
        with ThreadPoolExecutor(2) as pool:  # 同时开太多会抢显卡
            return [*done, *pool.map(lambda i: _blender(i, out, *extra), native)]
    cp = subprocess.run(["node", "tools/look_tech_render.mjs", "--ids", ",".join(ids), "--out", str(out), *extra], cwd=ROOT, env=privacy_env(), capture_output=True, text=True, timeout=1800)
    try:
        return json.loads(cp.stdout.strip().splitlines()[-1])["rows"]
    except (ValueError, IndexError, KeyError):
        raise LookError("EXPORT_FAILED", (cp.stderr or cp.stdout)[-900:], 500) from None


def build(root: Path, names: list[str], *, everything: bool = False) -> dict[str, Any]:
    src, old, media = blocks(root), lib.tech_index(root), folder(root) / "media"
    todo = [i for i in pick(root, names) if everything or (old.get(i) or {}).get("sha") != src[i]["sha"] or not (media / f"{i}.webm").is_file()]
    media.mkdir(parents=True, exist_ok=True)
    failed = []
    with tempfile.TemporaryDirectory(prefix="look-tech-") as tmp:
        for r in _render(todo, Path(tmp)) if todo else []:
            i = r["id"]
            if not r["ok"]:
                failed.append(r)
                continue
            for x in ("webm", "jpg"):
                shutil.move(Path(tmp) / f"{i}.{x}", media / f"{i}.{x}")
            old[i] = {**src[i], "bytes": (media / f"{i}.webm").stat().st_size}
    lib._cache._atomic_write_json(folder(root) / "index.json", {k: old[k] for k in sorted(old) if k in src})
    return {"built": [i for i in todo if i not in {r["id"] for r in failed}], "failed": failed}


def sheet(root: Path, names: list[str], out: Path, times: str = "0.3,1.3,2.3,3.4,4.7") -> dict[str, Any]:
    ids, n = pick(root, names), len(times.split(","))
    with tempfile.TemporaryDirectory(prefix="look-tech-") as tmp:
        t = Path(tmp)
        rows = _render(ids, t, "--times", times)
        good = [r["id"] for r in rows if r["ok"]]
        if good:
            for k, f in enumerate(t / f"{i}@{j}.png" for i in good for j in range(n)):
                f.rename(t / f"f{k:04}.png")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(t / "f%04d.png"), "-vf", f"scale=384:-2,tile={n}x{len(good)}:padding=4:color=white", "-frames:v", "1", "-q:v", "3", str(out)], check=True)
    return {"sheet": str(out), "rows": good, "failed": [r for r in rows if not r["ok"]]}


def twice(root: Path, names: list[str]) -> dict[str, Any]:
    ids = pick(root, names)
    with tempfile.TemporaryDirectory(prefix="look-tech-") as tmp:
        runs = [Path(tmp) / x for x in "ab"]
        bad = [r for d in runs for r in _render(ids, d, "--hash") if not r["ok"]]
        if bad:
            return {"failed": bad}
        a, b = ({i: json.loads((d / f"{i}.json").read_text()) for i in ids} for d in runs)
    return {i: {"frames": len(a[i]), "different": sum(x != y for x, y in zip(a[i], b[i]))} for i in ids}


def check(root: Path) -> dict[str, Any]:
    """只查客观项：缺漏、过期、时长、空白、静止、体积、有没有真的引用对应的库。"""
    data, idx, src, media = lib.read_json(folder(root) / "demos.json", {}), lib.tech_index(root), blocks(root), folder(root) / "media"
    demos = {d["id"]: d for d in data["demos"]}
    problems = [f"{t} 的示例不足 5 条" for t in data["techs"] if sum(d["tech"] == t for d in data["demos"]) < 5]
    problems += [f"{i} 没有对应的文字" for i in src if i not in demos]

    def one(i: str) -> list[str]:
        f, bad, tech = media / f"{i}.webm", [], data["techs"][demos[i]["tech"]]
        if not f.is_file() or (idx.get(i) or {}).get("sha") != src[i]["sha"]:
            return [f"{i} 需要重做"]
        if f.stat().st_size > MAX_BYTES:
            bad.append(f"{i} 体积 {f.stat().st_size // 1000} KB")
        code = (folder(root) / "src" / src[i]["file"]).read_text(encoding="utf-8")
        if demos[i]["basis"] != "simulated" and tech["version"] and tech["package"] not in code:
            bad.append(f"{i} 标为真实运行，但源码没有引用 {tech['package']}")
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vf", "fps=4,scale=64:36", "-pix_fmt", "gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
        fr = [raw[k:k + 2304] for k in range(0, len(raw), 2304)]
        if not SEC * 4 - 1 <= len(fr) <= SEC * 4 + 1:
            bad.append(f"{i} 时长不对（{len(fr) / 4} 秒）")
        if max(max(x) - min(x) for x in fr) < 24:
            bad.append(f"{i} 画面近乎空白")
        if max(sum(abs(p - q) for p, q in zip(fr[0], x)) / 2304 for x in fr[1:]) < 0.6:
            bad.append(f"{i} 几乎不动")
        return bad
    with ThreadPoolExecutor(6) as pool:
        for bad in pool.map(one, [i for i in src if i in demos]):
            problems += bad
    size = sum(f.stat().st_size for f in media.glob("*")) if media.is_dir() else 0
    return {"pass": not problems, "text": len(demos), "videos": len(idx), "megabytes": round(size / 1e6, 1), "problems": problems}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="技术示例")
    ap.add_argument("cmd", choices=("build", "sheet", "check", "twice"))
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", default="")
    ap.add_argument("--times", default="0.3,1.3,2.3,3.4,4.7")
    a = ap.parse_args(argv)
    try:
        r = (build(ROOT, a.ids, everything=a.all) if a.cmd == "build" else sheet(ROOT, a.ids, Path(a.out).resolve(), a.times) if a.cmd == "sheet"
             else twice(ROOT, a.ids) if a.cmd == "twice" else check(ROOT))
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    print(json.dumps(r, ensure_ascii=False, indent=1))
    return 1 if r.get("failed") or r.get("problems") else 0


if __name__ == "__main__":
    raise SystemExit(main())
