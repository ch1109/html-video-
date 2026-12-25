#!/usr/bin/env python3
"""开放字体（S35）：按固定版本取回，核对摘要，供样片和作品使用。

    .venv/bin/python tools/open_fonts.py fetch [家族名 …]   # 取回缺的字体
    .venv/bin/python tools/open_fonts.py check              # 核对本机文件
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import shutil
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402
from tools import open_source  # noqa: E402

LookError = lib.LookError
TABLE, FOLDER, LOCK = "library/open/fonts.txt", "media/fonts/open", "media/fonts/open.json"


def rows(root: Path) -> list[dict[str, str]]:
    out, base = [], ["", "", ""]
    for line in (root / TABLE).read_text(encoding="utf-8").splitlines():
        if line.startswith("@"):
            base = line[1:].split()  # 仓库、提交号、仓库里的上级目录
        elif line.strip() and not line.startswith("#"):
            family, weight, file, path, mood, fit = (c.strip() for c in line.split("|"))
            out.append({"family": family, "weight": weight, "file": file, "repo": base[0], "commit": base[1], "path": f"{base[2]}/{path}", "mood": mood, "fit": fit})
    return out


def pick(root: Path, families: list[str]) -> list[dict[str, str]]:
    """样片声明要用的字体。缺文件就说清楚，不悄悄换成系统字体。"""
    all_rows, out = rows(root), []
    for name in families:
        got = [r for r in all_rows if r["family"] == name]
        if not got:
            raise LookError("FONT_UNKNOWN", f"字体表里没有 {name}", 500)
        if missing := [r["file"] for r in got if not (root / FOLDER / r["file"]).is_file()]:
            raise LookError("FONT_MISSING", f"缺字体文件 {'、'.join(missing)}，先运行 tools/open_fonts.py fetch", 500)
        out += got
    return out


def faces(root: Path, families: list[str], prefix: str) -> str:
    return "\n".join(f'@font-face{{font-family:"{r["family"]}";src:url("{prefix}open/{r["file"]}") format("truetype");font-weight:{r["weight"]}}}' for r in pick(root, families))


def used(root: Path) -> set[str]:
    """样片真正用到的字体。表里其余的只是目录，要用时再取。"""
    return {f for m in lib.samples(root).values() for f in m.get("fonts") or []}


def fetch(root: Path, only: list[str] | None = None) -> list[str]:
    lock: dict[str, Any] = lib.read_json(root / LOCK) or {"licence": "OFL-1.1", "files": {}}
    want = [r for r in rows(root) if r["family"] in (only or used(root)) and not (root / FOLDER / r["file"]).is_file()]
    if not want:
        return []
    need = sorted({x for r in want for x in (r["path"], str(Path(r["path"]).parent / "OFL.txt"))})
    got = open_source.fetch(want[0]["repo"], want[0]["commit"], need)
    src = open_source.lab() / "repos" / got["folder"]
    (root / FOLDER).mkdir(parents=True, exist_ok=True)
    for r in want:
        one = src / r["path"]
        if open_source.licence_kind("OFL.txt", (one.parent / "OFL.txt").read_text("utf-8")) != "OFL-1.1":
            raise LookError("FONT_LICENCE", f"{r['family']} 旁边没有标准的 OFL 授权文件", 500)
        sha = hashlib.sha256(one.read_bytes()).hexdigest()
        if (old := (lock["files"].get(r["file"]) or {}).get("sha256")) and old != sha:
            raise LookError("FONT_CHANGED", f"{r['file']} 和登记的摘要对不上，没有写入", 500)
        shutil.copyfile(one, root / FOLDER / r["file"])
        lock["files"][r["file"]] = {"family": r["family"], "sha256": sha, "source": f"{r['repo']}/blob/{r['commit']}/{r['path']}", "bytes": one.stat().st_size}
    lib._cache._atomic_write_json(root / LOCK, lock)
    return [r["file"] for r in want]


def check(root: Path) -> list[str]:
    lock = (lib.read_json(root / LOCK) or {}).get("files") or {}
    bad, need = [], used(root)
    for r in rows(root):
        if r["family"] not in need:
            continue
        p = root / FOLDER / r["file"]
        if not p.is_file():
            bad.append(f"缺 {r['file']}")
        elif hashlib.sha256(p.read_bytes()).hexdigest() != (lock.get(r["file"]) or {}).get("sha256"):
            bad.append(f"{r['file']} 摘要不一致")
    return bad


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="开放字体")
    ap.add_argument("cmd", choices=("fetch", "check"))
    ap.add_argument("families", nargs="*")
    a = ap.parse_args(argv)
    try:
        out = fetch(ROOT, a.families or None) if a.cmd == "fetch" else check(ROOT)
    except (LookError, OSError) as exc:
        print(exc, file=sys.stderr)
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 1 if a.cmd == "check" and out else 0


if __name__ == "__main__":
    raise SystemExit(main())
