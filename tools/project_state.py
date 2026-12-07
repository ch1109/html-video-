#!/usr/bin/env python3
"""项目状态机（PRD §11.3）：只有对应真实产物/检查通过时才允许前进（R7.2）。

主线：created → preflight → timing_ready → planned → assets_ready → implemented → previewed
      → checked → rendered → awaiting_review → approved
旁路：blocked / failed / needs_review / revising 任何时候可进入（记录原因）。
用法：project_state.py --project P --to STATE [--note 文本]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._fingerprint import composition_fingerprint, director_fingerprint  # noqa: E402
from tools._contract import Result  # noqa: E402

ORDER = ["created", "preflight", "timing_ready", "planned", "assets_ready", "implemented", "previewed",
         "checked", "rendered", "awaiting_review", "approved"]
SIDE = {"blocked", "failed", "needs_review", "revising"}


def _json(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _need(p: Path, *rels: str) -> list[str]:
    return [f"ARTIFACT_MISSING:{r}" for r in rels if not (p / r).exists()]


def _gate(p: Path, state: str, proj: dict) -> list[str]:
    if state == "created":
        return _need(p, "project.json")
    if state == "preflight":
        if proj.get("timingDriver", "speech") == "speech":
            return _need(p, "project.json", "inputs/script.txt")
        return _need(p, "project.json")
    if state == "timing_ready":
        return _need(p, "plan/audio-timestamps.json") if proj.get("timingDriver") == "speech" else []
    if state == "planned":
        return _need(p, "plan/storyboard.json")
    if state == "assets_ready":
        miss = _need(p, "assets/assets.json")
        if miss:
            return miss
        out = []
        for a in (_json(p / "assets/assets.json") or {}).get("assets", []):
            f = p / a["path"]
            if not f.exists():
                out.append(f"ARTIFACT_MISSING:{a['path']}")
            elif a.get("sha256") and hashlib.sha256(f.read_bytes()).hexdigest() != a["sha256"]:
                out.append(f"GATE_NOT_PASSED:{a['id']} sha256 不符")
            elif a.get("license") not in ("commercial-ok", "restricted"):
                out.append(f"GATE_NOT_PASSED:{a['id']} 授权为 {a.get('license')}")
        return out
    if state == "implemented":
        if proj.get("engine") == "html-director":
            miss = _need(p, "output_video.html")
            if miss:
                return miss
            if not ((p / "STYLE_PACK.md").exists() or (p / "tokens.css").exists()):
                return ["ARTIFACT_MISSING:STYLE_PACK.md 或 tokens.css"]
            return []
        return _need(p, "composition/index.html", "composition/tokens.css")
    if state == "previewed":
        d = p / "checks/snapshots"
        snaps = [x for x in d.iterdir() if x.is_file() and not x.name.startswith(".") and x.stat().st_size > 0] if d.is_dir() else []
        if not snaps:
            return ["ARTIFACT_MISSING:checks/snapshots/"]
        return []
    if state == "checked":
        if proj.get("engine") == "html-director":
            miss = _need(p, "checks/director-check.json")
            if miss:
                return miss
            rep = _json(p / "checks/director-check.json") or {}
            out = []
            if rep.get("status") not in ("pass", "needs-review"):
                out.append("GATE_NOT_PASSED:director-check 未通过")
            cur = director_fingerprint(p)
            if (rep.get("metrics") or {}).get("fingerprint") != cur:
                out.append("STALE_CHECK:director-check 报告与当前导演工程不一致（检查后工程被改动），须重跑")
            return out
        miss = _need(p, "checks/hf-check.result.json", "checks/tokens-lint.json")
        if miss:
            return miss
        hf, tl = _json(p / "checks/hf-check.result.json") or {}, _json(p / "checks/tokens-lint.json") or {}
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
    if state == "rendered":
        exports = proj.get("exports") or []
        return _need(p, exports[-1]["path"]) if exports else ["ARTIFACT_MISSING:project.json exports[]"]
    if state == "awaiting_review":
        miss = _need(p, "checks/output.json", "previews/contact-sheet.png")
        if miss:
            return miss
        co = _json(p / "checks/output.json") or {}
        st = co.get("status")
        if st not in ("pass", "needs-review"):
            return [f"GATE_NOT_PASSED:成片终检 {st}"]
        exports = proj.get("exports") or []
        latest_sha = (exports[-1] or {}).get("sha256") if exports else None
        co_sha = (co.get("metrics") or {}).get("sha256")
        if latest_sha and co_sha and latest_sha != co_sha:
            return ["STALE_OUTPUT_CHECK:成片终检报告与最新导出版本 sha256 不一致，须重跑 check_output"]
        return []
    if state == "approved":
        return [] if (proj.get("approval") or {}).get("approvedBy") else ["GATE_NOT_PASSED:无用户批准记录"]
    raise ValueError(state)


def advance(project: str | Path, target: str, note: str | None = None) -> Result:
    if target not in ORDER and target not in SIDE:
        raise ValueError(f"未知状态: {target}")
    p = Path(project)
    res = Result(tool="project_state")
    proj = _json(p / "project.json")
    if proj is None:
        res.add_issue("ARTIFACT_MISSING", "project.json 不存在或无法解析", location=str(p))
        return res
    if target in SIDE and not note:
        res.add_issue("NOTE_REQUIRED", f"进入旁路状态 {target} 须写明原因（--note）", location=str(p))
        return res
    if target in ORDER:
        cur = proj.get("status", "created")
        if cur not in ORDER and cur not in SIDE:
            res.add_issue("UNKNOWN_STATUS", f"project.json 当前状态 {cur!r} 不在状态机内，应为 {ORDER[0]} 等主线或旁路状态",
                          location=str(p / "project.json"))
            return res
        if cur in ORDER and ORDER.index(target) < ORDER.index(cur):
            # 主线倒退须先进入 revising 等旁路并写明原因，保证审计链完整（S0 实测：曾被静默放行）
            res.add_issue("STATE_BACKWARD", f"{cur} → {target} 为倒退，先 --to revising --note <原因>", location=str(p))
            return res
        if cur in SIDE:  # 旁路状态回到主线：从起点全量核验至目标门禁，禁止跳过前置依赖门禁
            lo = 0
        else:
            lo = ORDER.index(cur) + 1 if ORDER.index(target) > ORDER.index(cur) else ORDER.index(target)
        for state in ORDER[lo:ORDER.index(target) + 1]:
            for problem in _gate(p, state, proj):
                code, msg = problem.split(":", 1)
                res.add_issue(code, f"[{state}] {msg}", location=str(p))
        if res.issues:
            res.nextAction = "先产出缺失产物或通过检查，再推进状态"
            return res
    proj["status"] = target
    proj.setdefault("statusHistory", []).append(
        {"status": target, "at": datetime.now().isoformat(timespec="seconds"), "runId": res.runId,
         **({"note": note} if note else {})})
    (p / "project.json").write_text(json.dumps(proj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts.append(str(p / "project.json"))
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--to", required=True)
    ap.add_argument("--note")
    a = ap.parse_args(argv)
    return advance(a.project, a.to, a.note).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
