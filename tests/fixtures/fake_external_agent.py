#!/usr/bin/env python3
"""模拟用户自己的 Agent 会话按「修订指令」做完一轮（e2e 用，不调用任何模型，ADR-013）。

走与真实 Agent 相同的接口（tools/ops_registry）：
feedback.mark in_progress → 模拟 render 导出新版本（复制上一版并写 needs-review 终检）→ feedback.mark fixed。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools import ops_registry as reg  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--project", required=True)
    ap.add_argument("--ids", required=True, help="逗号分隔的批注编号")
    ap.add_argument("--change", help="改动区间 JSON，随 fixed 一起申报")
    a = ap.parse_args()
    extra = {"change": json.loads(a.change)} if a.change else {}
    root, pid, ids = Path(a.root), a.project, [x for x in a.ids.split(",") if x]
    ctx = reg.Ctx(root=root, caller="test")
    for fid in ids:
        reg.call("feedback.mark", {"projectId": pid, "feedbackId": fid, "status": "in_progress"}, ctx)

    proj = root / "projects" / pid
    cfg = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    n = len(cfg.get("exports") or [])
    ver = f"v{n + 1:03d}"
    mp4 = proj / "exports" / f"{ver}.mp4"
    mp4.write_bytes((proj / "exports" / f"v{n:03d}.mp4").read_bytes())
    sha = hashlib.sha256(mp4.read_bytes()).hexdigest()
    (proj / "checks").mkdir(exist_ok=True)
    (proj / "checks" / "output.json").write_text(json.dumps({
        "tool": "check_output", "status": "needs-review", "metrics": {"sha256": sha},
        "checks": [{"name": "spec", "state": "pass", "value": None, "detail": None},
                   {"name": "first-frame", "state": "needs-review", "value": 0.0, "detail": "首帧亮像素占比"},
                   {"name": "blank-run", "state": "needs-review",
                    "value": [{"startFrame": 110, "endFrame": 135, "sec": 0.867}], "detail": "转场空帧"}]}),
        encoding="utf-8")
    cfg.setdefault("exports", []).append({"version": ver, "path": f"exports/{ver}.mp4", "sha256": sha,
                                          "changes": "按批注修订"})
    cfg["status"] = "awaiting_review"
    (proj / "project.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")

    for fid in ids:
        reg.call("feedback.mark", {"projectId": pid, "feedbackId": fid, "status": "fixed", "version": ver,
                                   "note": "已提亮标题卡片", **extra}, ctx)
    print(json.dumps({"ok": True, "version": ver, "fixed": ids}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
