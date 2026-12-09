"""W3b 测试夹具：造一个各项报告都对得上的 HyperFrames 项目（awaiting_review）。"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from tools._fingerprint import composition_fingerprint


def _w(p: Path, data) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, bytes):
        p.write_bytes(data)
    else:
        p.write_text(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def output_checks(*, first_frame: str = "pass", blank: list | None = None, fail: str | None = None,
                  loudness: str | None = None) -> list[dict]:
    blank = blank or []
    checks = [
        {"name": "spec", "state": "pass", "value": {"width": 270, "height": 480, "fps": 30.0, "codec": "h264", "pixFmt": "yuv420p"}},
        {"name": "duration", "state": "pass", "value": {"frames": 300}},
        {"name": "audio-present", "state": "not-applicable", "value": False},
        {"name": "decode", "state": "pass", "value": None},
        {"name": "first-frame", "state": first_frame, "value": 0.0 if first_frame != "pass" else 0.4},
        {"name": "static-run", "state": "pass", "value": {"startFrame": 0, "endFrame": 3, "sec": 0.1}},
        {"name": "blank-run", "state": "needs-review" if blank else "pass", "value": blank},
    ]
    if loudness:
        checks.append({"name": "loudness", "state": loudness, "value": {"I": -19.1, "LRA": 6.0, "TP": -3.2}})
    if fail:
        for c in checks:
            if c["name"] == fail:
                c["state"] = "fail"
    return checks


def make_review_project(root: Path, pid: str = "PROJECT-W3B", *, video: bytes | Path = b"fake-mp4-v001",
                        status: str = "awaiting_review", **out_kw) -> Path:
    """造项目：composition、导出 v001、终检 / hf-check / tokens-lint 报告指纹与 sha 全部一致。"""
    proj = root / "projects" / pid
    _w(proj / "composition" / "index.html", "<html><body>comp</body></html>")
    _w(proj / "composition" / "tokens.css", ":root{}")
    data = video.read_bytes() if isinstance(video, Path) else video
    _w(proj / "exports" / "v001.mp4", data)
    sha = hashlib.sha256(data).hexdigest()
    fp = composition_fingerprint(proj / "composition")
    checks = output_checks(**out_kw)
    states = [c["state"] for c in checks]
    st = "fail" if "fail" in states else ("needs-review" if "needs-review" in states else "pass")
    _w(proj / "checks" / "output.json", {"tool": "check_output", "status": st, "checks": checks,
                                         "metrics": {"sha256": sha, "frames": 300}})
    _w(proj / "checks" / "hf-check.result.json", {"tool": "hf_check", "status": "pass", "metrics": {"fingerprint": fp},
                                                  "checks": [{"name": "lint", "state": "pass",
                                                              "value": {"errors": 0, "warnings": 0, "escalated": 0}}]})
    _w(proj / "checks" / "tokens-lint.json", {"tool": "tokens_lint", "status": "pass", "metrics": {"fingerprint": fp},
                                              "checks": [{"name": "font-family", "state": "pass", "value": 0}]})
    _w(proj / "previews" / "contact-sheet.png", b"png")
    _w(proj / "project.json", {
        "projectId": pid, "title": "W3b 测试", "status": status, "engine": "hyperframes", "timingDriver": "visual",
        "delivery": {"width": 270, "height": 480, "fps": 30, "audio": "none"},
        "exports": [{"version": "v001", "path": "exports/v001.mp4", "sha256": sha, "compositionFingerprint": fp,
                     "reviewStatus": "awaiting_review"}],
        "statusHistory": [],
    })
    return proj
