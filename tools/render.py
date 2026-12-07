#!/usr/bin/env python3
"""正式渲染入口：门禁通过才渲染，渲染后登记导出物并推进状态。

门禁 = 项目处于 checked + checked 门禁重新评估通过（含检查报告指纹 == 当前 composition 指纹）。
直接调用 `hyperframes render` 会绕过门禁，交付渲染一律走本脚本。

用法：render.py --project P [--changes "本版改动"] [--quality delivery]
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools import project_state as ps  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import composition_fingerprint, director_fingerprint, file_sha256  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HF_VERSION = "hyperframes@0.10.15"
DIRECTOR_EXPORTER = ROOT / "tools" / "export_html_video.mjs"


def next_version(exports: list[dict]) -> str:
    nums = [int(m.group(1)) for e in exports if (m := re.fullmatch(r"v(\d+)", e.get("version", "")))]
    return f"v{(max(nums) if nums else 0) + 1:03d}"


def preflight(project: Path, proj: dict) -> list[str]:
    if proj.get("status") != "checked":
        return [f"STATE_NOT_CHECKED:当前状态 {proj.get('status')}，须先通过 checked 门禁"]
    return ps._gate(project, "checked", proj)


def _director_duration_sec(project: Path, proj: dict) -> float:
    delivery = proj.get("delivery") or {}
    fps = float(delivery.get("fps", 30))
    sb_path = project / "plan" / "storyboard.json"
    if sb_path.exists():
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        total = max(sh["endFrameExclusive"] for sc in sb["scenes"] for sh in sc["shots"])
        return round(total / fps, 3)
    if "frames" in delivery:
        return round(float(delivery["frames"]) / fps, 3)
    if "durationSec" in delivery:
        return float(delivery["durationSec"])
    raise FileNotFoundError(f"{project} 缺少 storyboard.json 或 delivery.frames/durationSec")


def render(project: str | Path, changes: str | None = None, quality: str = "delivery") -> Result:
    p = Path(project)
    res = Result(tool="render")
    proj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    for problem in preflight(p, proj):
        code, msg = problem.split(":", 1)
        res.add_issue(code, msg, location=str(p))
    if res.issues:
        res.status = "blocked"
        res.nextAction = "修复后重跑检查并推进到 checked"
        return res
    exports = proj.setdefault("exports", [])
    ver = next_version(exports)
    out_rel = f"exports/{ver}.mp4"
    (p / "exports").mkdir(exist_ok=True)
    (p / "checks").mkdir(exist_ok=True)
    log = p / "checks" / f"render-{ver}.log"
    engine = proj.get("engine", "hyperframes")
    t0 = time.monotonic()

    if engine == "html-director":
        delivery = proj.get("delivery") or {}
        width = int(delivery.get("width", 1080))
        height = int(delivery.get("height", 1920))
        fps = int(delivery.get("fps", 30))
        dur_sec = _director_duration_sec(p, proj)
        audio_args: list[str] = []
        audio_mode = delivery.get("audio", "required")
        if audio_mode != "none":
            audio_rel = (proj.get("audio") or {}).get("mix") or "assets/audio/mix.wav"
            audio_file = p / audio_rel
            if audio_file.exists():
                audio_args = ["--audio", str(audio_file.resolve())]
            elif audio_mode == "required":
                res.add_issue("AUDIO_MISSING", f"delivery.audio=required 但缺少音频文件：{audio_rel}", location=str(p))
                res.status = "blocked"
                res.nextAction = "先生成或混音输出音频文件，再重新渲染"
                return res
        fmt_args: list[str] = []
        if delivery.get("exportFormat"):
            fmt_args = ["--format", str(delivery["exportFormat"])]
        cmd = [
            "node",
            str(DIRECTOR_EXPORTER),
            "--html", str((p / "output_video.html").resolve()),
            "--out", str((p / out_rel).resolve()),
            "--width", str(width),
            "--height", str(height),
            "--fps", str(fps),
            "--duration", str(dur_sec),
            *fmt_args,
            *audio_args,
        ]
        cp = subprocess.run(cmd, cwd=ROOT, env=privacy_env(), capture_output=True, text=True, timeout=1800)
        wall = round(time.monotonic() - t0, 2)
        log.write_text((cp.stdout or "") + "\n--- stderr ---\n" + (cp.stderr or ""), encoding="utf-8")
        if cp.returncode != 0 or not (p / out_rel).exists():
            res.add_issue("RENDER_FAILED", f"html-director 渲染失败（退出码 {cp.returncode}），见日志", location=str(log), retryable=True)
            return res
        fp = director_fingerprint(p)
        render_meta = {
            "command": f"node tools/export_html_video.mjs --html output_video.html --out {out_rel} --width {width} --height {height} --fps {fps} --duration {dur_sec}",
            "engine": "html-director",
            "reportedRenderSec": None,
            "wallSec": wall,
            "log": str(log.relative_to(p)),
        }
    else:
        cp = _hf.run(["render", "--quality", quality, "-o", f"../{out_rel}"], cwd=p / "composition", timeout=1800)
        wall = round(time.monotonic() - t0, 2)
        log.write_text(cp.stdout + "\n--- stderr ---\n" + cp.stderr, encoding="utf-8")
        if cp.returncode != 0 or not (p / out_rel).exists():
            res.add_issue("RENDER_FAILED", f"渲染失败（退出码 {cp.returncode}），见日志", location=str(log), retryable=True)
            return res
        m = re.search(r"rendered in ([0-9.]+)s", cp.stdout + cp.stderr)
        fp = composition_fingerprint(p / "composition")
        render_meta = {
            "command": f"hyperframes render --quality {quality} -o ../{out_rel}",
            "engine": HF_VERSION,
            "reportedRenderSec": float(m.group(1)) if m else None,
            "wallSec": wall,
            "log": str(log.relative_to(p)),
        }

    for e in exports:
        if e.get("reviewStatus") == "candidate-unreviewed":
            e["reviewStatus"] = "superseded"
            e.setdefault("supersededReason", f"被 {ver} 取代")
    exports.append({"version": ver, "path": out_rel, "sha256": file_sha256(p / out_rel),
                    "compositionFingerprint": fp,
                    "render": render_meta,
                    **({"changes": changes} if changes else {}),
                    "reviewStatus": "candidate-unreviewed"})
    (p / "project.json").write_text(json.dumps(proj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    adv = ps.advance(p, "rendered")
    res.issues += adv.issues
    res.artifacts += [out_rel, str(log)]
    res.metrics.update(version=ver, wallSec=wall)
    res.nextAction = "make_contact_sheet + check_output，然后推进 awaiting_review"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--changes")
    ap.add_argument("--quality", default="delivery")
    a = ap.parse_args(argv)
    return render(a.project, a.changes, a.quality).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
