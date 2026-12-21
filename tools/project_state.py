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
from tools import asset_licenses  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402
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


def output_check_stale(proj: dict, co: dict) -> str | None:
    """成片终检报告（checks/output.json）是否对应最新导出版本；不对应时返回 issue 文本。"""
    exports = proj.get("exports") or []
    latest = (exports[-1] or {}) if exports else {}
    latest_sha = latest.get("sha256")
    metrics = co.get("metrics") or {}
    co_sha = metrics.get("sha256")
    if latest.get("versionedOutputCheck") and (not latest_sha or not latest.get("version")
            or metrics.get("exportVersion") != latest["version"] or co_sha != latest_sha):
        return "STALE_OUTPUT_CHECK:本版剪辑终检未完成或与版本不一致，请重新导出"
    if latest_sha and co_sha and latest_sha != co_sha:
        return "STALE_OUTPUT_CHECK:成片终检报告与最新导出版本 sha256 不一致，须重跑 check_output"
    return None


def stale_checks(p: Path, proj: dict) -> list[str]:
    """所有过期报告（门禁与质检面板共用，S6-W3b）：引擎检查指纹与当前工程不符，或终检不对应最新导出。"""
    latest = (proj.get("exports") or [{}])[-1]
    if (latest.get("render") or {}).get("engine") == "remotion-edit":
        from tools.edit_render import matches
        from tools import export_manifest
        out = []
        try:
            if "contentFingerprint" in latest:
                export_manifest.load(p, latest)
            if not matches(p, latest.get("compositionFingerprint")):
                out.append("STALE_CHECK:" + ("剪辑工程或素材已变化，请重新导出" if "contentFingerprint" in latest
                                             else "旧版未保存独立环境记录，无法核对工程，请在副本重新导出"))
        except (ValueError, OSError, KeyError, TypeError):
            out.append("STALE_CHECK:版本清单或审片快照不一致，请重新导出")
    else:
        out = [x for x in engine_registry.for_project(proj).gate_checked(p, proj) if x.startswith("STALE_CHECK:")]
    co = _json(p / "checks/output.json")
    if co is not None:
        stale = output_check_stale(proj, co)
        if stale:
            out.append(stale)
    return out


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
        registry = _json(p / "assets/assets.json")
        if not isinstance(registry, dict) or not isinstance(registry.get("assets"), list):
            return ["GATE_NOT_PASSED:素材登记表无法读取"]
        index = asset_licenses.collect_index(p.parent.parent, p)
        for a in registry["assets"]:
            if not isinstance(a, dict) or not isinstance(a.get("path"), str) or not a.get("id"):
                out.append("GATE_NOT_PASSED:素材缺少编号或路径")
                continue
            f = p / a["path"]
            if not f.is_file():
                out.append(f"ARTIFACT_MISSING:{a['path']}")
            elif a.get("sha256") and hashlib.sha256(f.read_bytes()).hexdigest() != a["sha256"]:
                out.append(f"GATE_NOT_PASSED:{a['id']} sha256 不符")
            elif proj.get("commercial") is not False:
                meta = index.get(str(a["id"]).strip(), {})
                if a["path"].startswith("references/") or not asset_licenses.eligible(meta, proj):
                    gaps = asset_licenses.import_gaps(meta, proj) if meta.get("provider") == "edit-upload" else []
                    reason = "、".join(gaps) or "项目和用途"
                    out.append(f"GATE_NOT_PASSED:{a['id']} {a['path']} 授权为 {meta.get('license')}，请核对{reason}")
            elif a.get("license") not in ("commercial-ok", "restricted"):
                out.append(f"GATE_NOT_PASSED:{a['id']} 授权为 {a.get('license')}")
        return out
    if state == "implemented":
        return engine_registry.for_project(proj).gate_implemented(p, proj)
    if state == "previewed":
        d = p / "checks/snapshots"
        snaps = [x for x in d.iterdir() if x.is_file() and not x.name.startswith(".") and x.stat().st_size > 0] if d.is_dir() else []
        if not snaps:
            return ["ARTIFACT_MISSING:checks/snapshots/"]
        return []
    if state == "checked":
        return engine_registry.for_project(proj).gate_checked(p, proj)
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
        stale = output_check_stale(proj, co)
        return [stale] if stale else []
    if state == "approved":
        from tools.export_manifest import verified_review
        approval = proj.get("approval") or {}
        latest = (proj.get("exports") or [{}])[-1]
        if latest.get("versionedOutputCheck"):
            problems = _gate(p, "awaiting_review", proj)
            if problems:
                return problems
        if not approval.get("approvedBy"):
            return ["GATE_NOT_PASSED:无用户批准记录"]
        if latest.get("reviewRequired") and not verified_review(p, latest, approval.get("reviewEvidence")):
            return ["GATE_NOT_PASSED:无本版复核记录"]
        return []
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
            res.nextAction = ("已批准的项目不能回退：用 project.clone 复制后再改" if cur == "approved" else
                              f"要回到 {target}：先用 project.revise（studio.py revise --reason <原因>）进入 revising，再重跑 {target} 这一步")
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
    from tools._atomic import write_json
    write_json(p / "project.json", proj)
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
