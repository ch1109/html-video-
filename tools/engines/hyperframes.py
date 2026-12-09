"""HyperFrames 引擎（默认）：composition/ 下的 HTML + GSAP 合成工程，经 tools/_hf.py 调用 CLI。"""
from __future__ import annotations

import json
import re
import shutil
import time
from pathlib import Path
from typing import Any

from tools import _cache, _hf, hf_check
from tools._contract import Result
from tools._fingerprint import composition_fingerprint
from tools._project import tokens_path
from tools.compile_tokens import lint as lint_tokens, load_tokens
from tools.engines._common import need, read_json
from tools.engines.base import EngineSpec

HF_VERSION = "hyperframes@0.10.15"


def fingerprint(p: Path) -> str:
    return composition_fingerprint(p / "composition")


def gate_implemented(p: Path, proj: dict) -> list[str]:
    return need(p, "composition/index.html", "composition/tokens.css")


def gate_checked(p: Path, proj: dict) -> list[str]:
    miss = need(p, "checks/hf-check.result.json", "checks/tokens-lint.json")
    if miss:
        return miss
    hf, tl = read_json(p / "checks/hf-check.result.json") or {}, read_json(p / "checks/tokens-lint.json") or {}
    out = []
    if hf.get("status") not in ("pass", "needs-review"):
        out.append("GATE_NOT_PASSED:hyperframes check 未通过")
    if tl.get("status") not in ("pass", "needs-review"):
        out.append("GATE_NOT_PASSED:tokens lint 未通过")
    cur = composition_fingerprint(p / "composition")
    for name, rep in (("hyperframes check", hf), ("tokens lint", tl)):
        if (rep.get("metrics") or {}).get("fingerprint") != cur:
            out.append(f"STALE_CHECK:{name} 报告与当前 composition 不一致（检查后工程被改动），须重跑")
    return out


def make_snapshots(p: Path, snap_dir: Path, res: Result) -> bool | None:
    if not (p / "composition/index.html").is_file():
        return None
    for old_dir in snap_dir.iterdir():
        if old_dir.is_dir():
            shutil.rmtree(old_dir, ignore_errors=True)
    cp = _hf.run(["snapshot", "--at", "0", "--no-end", "--out", str(snap_dir.resolve())], cwd=p / "composition", timeout=120)
    generated = [x for x in snap_dir.iterdir() if x.is_file() and not x.name.startswith(".") and x.stat().st_size > 0]
    if cp.returncode != 0 or not generated:
        res.add_issue("PREVIEW_SNAPSHOT_FAILED", (cp.stderr or cp.stdout)[-300:], location=str(snap_dir))
        return False
    return True


def check(p: Path, proj: dict, root: Path, res: Result) -> bool:
    comp = p / "composition"
    tp = tokens_path(p)
    tl = lint_tokens(load_tokens(tp), comp)
    tl.metrics["fingerprint"] = composition_fingerprint(comp)
    tl_path = p / "checks" / "tokens-lint.json"
    tl_path.parent.mkdir(parents=True, exist_ok=True)
    tl_path.write_text(json.dumps(tl.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.issues.extend(tl.issues)
    if tl.final_status() not in ("pass", "needs-review"):
        return False

    hc = hf_check.run(p, tp, brand_zones=False)
    res.issues.extend(hc.issues)
    if hc.final_status() not in ("pass", "needs-review"):
        return False
    _cache.record_step(p, "check", composition_fingerprint(comp), [tl_path, p / "checks/hf-check.result.json"])
    return True


def render(p: Path, proj: dict, out_rel: str, quality: str, log: Path, res: Result,
           t0: float) -> tuple[str, dict[str, Any], float] | None:
    fmt = ["--format", "mov"] if out_rel.endswith(".mov") else []  # S12：MOV 默认 ProRes 4444 带透明
    cp = _hf.run(["render", *fmt, "--quality", quality, "-o", f"../{out_rel}"], cwd=p / "composition", timeout=1800)
    wall = round(time.monotonic() - t0, 2)
    log.write_text(cp.stdout + "\n--- stderr ---\n" + cp.stderr, encoding="utf-8")
    if cp.returncode != 0 or not (p / out_rel).exists():
        res.add_issue("RENDER_FAILED", f"渲染失败（退出码 {cp.returncode}），见日志", location=str(log), retryable=True)
        return None
    m = re.search(r"rendered in ([0-9.]+)s", cp.stdout + cp.stderr)
    meta = {
        "command": " ".join(["hyperframes render", *fmt, f"--quality {quality} -o ../{out_rel}"]),
        "engine": HF_VERSION,
        "reportedRenderSec": float(m.group(1)) if m else None,
        "wallSec": wall,
        "log": str(log.relative_to(p)),
    }
    return composition_fingerprint(p / "composition"), meta, wall


SPEC = EngineSpec(
    id="hyperframes",
    label="HyperFrames",
    description="HTML + GSAP 合成工程（composition/），可绑定 scenes/ 配方装配",
    fingerprint=fingerprint,
    clone_sources=("composition",),
    gate_implemented=gate_implemented,
    gate_checked=gate_checked,
    make_snapshots=make_snapshots,
    check=check,
    render=render,
    supports={"recipes": True, "assemble": True},
    studio_label="HyperFrames 预览",
)
