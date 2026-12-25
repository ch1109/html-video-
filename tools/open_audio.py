#!/usr/bin/env python3
"""用开源合成库 mgaudio 给样片做配乐和音效（S35）。

    .venv/bin/python tools/open_audio.py S240                                  # 跑 library/open/audio/S240.py，写入样片的 assets/music.ogg
    .venv/bin/python tools/open_audio.py S240 --params '{…}' --out 作品/music.wav  # 内容换过，按新内容重做一份，音效才对得上

合成库和它的依赖都在仓库外的隔离区，断网运行。音效时间取自样片 sample.js 里 `const Q = {…}` 那一行，画面改了重跑一遍就对上。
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

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402
from tools import open_source  # noqa: E402
from tools._local_tools import run  # noqa: E402

LookError = lib.LookError


def cues(root: Path, sample_id: str) -> dict[str, Any]:
    m = re.search(r"const Q = (\{.*?\});", (root / "library/samples" / sample_id / "sample.js").read_text(encoding="utf-8"))
    if not m:
        raise LookError("NO_CUES", f"{sample_id} 的 sample.js 里没有时间表")
    return json.loads(m[1])


def counts(root: Path, sample_id: str, params: dict[str, Any]) -> list[int]:
    """账目类样片：每项各几枚硬币，最后一个是剩余。名称或金额空着的项不算。"""
    m = lib.read_json(root / "library/samples" / sample_id / "manifest.json", {})
    v = {p["key"]: p.get("default") for p in m.get("params") or []} | params
    parts = [int(v[f"v{i}"]) for i in range(1, 6) if str(v.get(f"n{i}") or "").strip() and int(v.get(f"v{i}") or 0) > 0]
    return [*parts, max(0, int(v["price"]) - sum(parts))] if "price" in v else []


def make(root: Path, sample_id: str, params: dict[str, Any] | None = None, dest: Path | None = None) -> dict[str, Any]:
    script, python = root / f"library/open/audio/{sample_id}.py", open_source.lab() / "envs/mgaudio/bin/python"
    found = sorted((open_source.lab() / "repos").glob("Vincentwei1021__mg-styles-15@*/lib/audio"))
    if not script.is_file() or not python.exists() or not found:
        raise LookError("AUDIO_NOT_READY", "缺配乐脚本、合成环境或 mg-styles-15 源码", 409)
    out = root / "library/samples" / sample_id / "assets/music.ogg"
    with tempfile.TemporaryDirectory(prefix="open-audio-") as tmp:
        wav = Path(tmp) / "music.wav"
        cp = run([str(python), str(script), json.dumps(cues(root, sample_id) | ({"counts": counts(root, sample_id, params)} if params else {})), str(wav)], cwd=Path(tmp), timeout=600,
                 extra_env={"PYTHONPATH": str(found[-1]), "PYTHONDONTWRITEBYTECODE": "1", "NUMBA_CACHE_DIR": str(open_source.lab() / "envs/numba-cache"), "MPLCONFIGDIR": tmp})
        if cp.returncode or not wav.is_file():
            raise LookError("AUDIO_FAILED", (cp.stderr or cp.stdout)[-900:], 500)
        if dest:
            shutil.copyfile(wav, dest)
            return {"sample": sample_id, "file": str(dest), "bytes": dest.stat().st_size, "log": cp.stdout.strip().splitlines()[-3:]}
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "libopus", "-b:a", "128k", "-f", "ogg", str(out) + ".tmp"], check=True)
        Path(str(out) + ".tmp").replace(out)
    return {"sample": sample_id, "file": out.relative_to(root).as_posix(), "bytes": out.stat().st_size, "log": cp.stdout.strip().splitlines()[-3:]}


if __name__ == "__main__":
    try:
        ap = argparse.ArgumentParser()
        ap.add_argument("ids", nargs="+")
        ap.add_argument("--params", type=json.loads)
        ap.add_argument("--out", type=Path)
        a = ap.parse_args()
        if (a.params or a.out) and not (a.params and a.out and len(a.ids) == 1):
            ap.error("--params 和 --out 要一起给，并且只对一条样片")
        for sid in a.ids:
            print(json.dumps(make(ROOT, sid, a.params, a.out), ensure_ascii=False, indent=1))
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        raise SystemExit(1) from None
