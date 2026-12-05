#!/usr/bin/env python3
"""AI Video Studio 统一入口（PRD §11.4）。S0 仅实现 doctor；plan/assemble/render/resume/revise 在 S3 实现。

用法：studio.py doctor
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools._contract import Check, Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MIN_NODE = (22, 19, 0)


def parse_version(text: str) -> tuple[int, ...] | None:
    m = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?", text)
    return tuple(int(x or 0) for x in m.groups()) if m else None


def version_ge(a: tuple[int, ...], b: tuple[int, ...]) -> bool:
    return tuple(a) >= tuple(b)


def _cmd_version(cmd: list[str]) -> str | None:
    if not shutil.which(cmd[0]) and not Path(cmd[0]).exists():
        return None
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    return (p.stdout or p.stderr).strip().splitlines()[0] if p.returncode == 0 else None


def check_fonts(root: Path) -> list[Check]:
    manifest = root / "media" / "fonts" / "fonts.json"
    if not manifest.exists():
        return [Check("fonts", "fail", None, "缺少 media/fonts/fonts.json")]
    out = []
    for f in json.loads(manifest.read_text(encoding="utf-8")).get("fonts", []):
        p = root / f["path"]
        if not p.exists():
            out.append(Check(f"font:{f['id']}", "fail", None, f"文件缺失 {f['path']}"))
            continue
        ok = hashlib.sha256(p.read_bytes()).hexdigest() == f.get("sha256")
        out.append(Check(f"font:{f['id']}", "pass" if ok else "fail", f.get("licenseName"),
                         "sha256 一致" if ok else "sha256 不一致"))
    return out


def doctor() -> Result:
    res = Result(tool="studio.doctor")
    node = _cmd_version(["node", "--version"])
    nv = parse_version(node or "")
    res.add_check(Check("node", "pass" if nv and version_ge(nv, MIN_NODE) else "fail", node, "需 ≥ 22.19"))
    for tool in ("ffmpeg", "ffprobe"):
        v = _cmd_version([tool, "-version"])
        res.add_check(Check(tool, "pass" if v else "fail", v))
    res.add_check(Check("python", "pass" if sys.version_info[:2] == (3, 11) else "fail", sys.version.split()[0]))

    locked = json.loads((ROOT / "package.json").read_text())["devDependencies"]["hyperframes"]
    hv = _cmd_version([str(_hf.HF_BIN), "--version"]) if _hf.HF_BIN.exists() else None
    res.add_check(Check("hyperframes", "pass" if hv == locked else "fail", hv, f"锁定 {locked}"))
    if hv:
        p = _hf.run(["doctor", "--json"], cwd=ROOT, timeout=300)
        try:
            d = json.loads(p.stdout)
            chrome = next((c for c in d.get("checks", []) if c.get("name") == "Chrome"), {})
            res.add_check(Check("chrome", "pass" if chrome.get("ok") else "fail", chrome.get("detail")))
        except json.JSONDecodeError:
            res.add_check(Check("chrome", "not-tested", None, "hyperframes doctor 输出无法解析"))
        t = _hf.run(["telemetry", "status"], cwd=ROOT, timeout=60)
        disabled = "disabled" in (t.stdout + t.stderr).lower()
        res.add_check(Check("hf-telemetry", "pass" if disabled else "fail", None, "须为 disabled"))

    res.add_check(Check("align:funasr", "pass" if importlib.util.find_spec("funasr") else "not-tested",
                        None, "可选：中文字级对齐"))
    wx = ROOT / ".venv-whisperx" / "bin" / "python"
    res.add_check(Check("align:whisperx", "pass" if wx.exists() else "not-tested", None, "可选：独立环境"))
    res.add_check(Check("align:whisper-cli", "pass" if shutil.which("whisper-cli") else "not-tested",
                        None, "可选：hyperframes transcribe 依赖"))
    for c in check_fonts(ROOT):
        res.add_check(c)
    res.nextAction = "环境就绪" if res.final_status() == "pass" else "按 fail/not-tested 项补齐环境"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("doctor", help="环境与工具链自检")
    a = ap.parse_args(argv)
    if a.cmd == "doctor":
        return doctor().emit()
    return 2


if __name__ == "__main__":
    sys.exit(main())
