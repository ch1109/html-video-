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
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf, alpha as alpha_tool  # noqa: E402
from tools import project_timeline, project_state as ps  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools.engines import html_director as html_director_engine, hyperframes as hyperframes_engine  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HF_VERSION = hyperframes_engine.HF_VERSION
DIRECTOR_EXPORTER = html_director_engine.DIRECTOR_EXPORTER
_director_duration_sec = html_director_engine.duration_sec


def next_version(exports: list[dict]) -> str:
    nums = [int(m.group(1)) for e in exports if (m := re.fullmatch(r"v(\d+)", e.get("version", "")))]
    return f"v{(max(nums) if nums else 0) + 1:03d}"


def preflight(project: Path, proj: dict) -> list[str]:
    if proj.get("status") != "checked":
        return [f"STATE_NOT_CHECKED:当前状态 {proj.get('status')}，须先通过 checked 门禁"]
    return ps._gate(project, "checked", proj)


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
    from tools.export_manifest import available_version
    ver = available_version(p, exports)
    out_rel = f"exports/{ver}.mp4"
    (p / "exports").mkdir(exist_ok=True)
    (p / "checks").mkdir(exist_ok=True)
    log = p / "checks" / f"render-{ver}.log"
    engine = proj.get("engine", "hyperframes")
    t0 = time.monotonic()
    is_alpha = alpha_tool.is_alpha(proj)
    master_rel = f"exports/{ver}.mov" if is_alpha else None

    try:
        timeline = project_timeline.timeline_content(p, proj)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ArithmeticError) as exc:
        timeline = None
        res.metrics["snapshotWarning"] = f"无法采集审片时间线：{exc}"

    out = engine_registry.get(engine).render(p, proj, master_rel or out_rel, quality, log, res, t0)
    if out is None:
        return res
    fp, render_meta, wall = out
    alpha_meta = None
    if master_rel:  # S12-R2：母版叠在预览底色上派生审片版，两者出自同一次渲染
        bg = alpha_tool.preview_bg(proj)
        try:
            alpha_tool.derive_preview(p / master_rel, p / out_rel, bg,
                                      has_audio=(proj.get("delivery") or {}).get("audio", "required") != "none")
        except RuntimeError as exc:
            res.add_issue("ALPHA_PREVIEW_FAILED", str(exc), location=master_rel, retryable=True)
            return res
        mv = alpha_tool.video_stream(alpha_tool.probe(p / master_rel)) or {}
        alpha_meta = {"path": master_rel, "sha256": file_sha256(p / master_rel), "codec": mv.get("codec_name"),
                      "profile": mv.get("profile"), "pixFmt": mv.get("pix_fmt"), "previewBackground": bg}
        wall = round(time.monotonic() - t0, 2)

    return register_export(p, proj, res, ver, out_rel, master_rel, alpha_meta, log, fp, render_meta, wall, changes, timeline)


def omitted_edit(p: Path) -> dict | None:
    """引擎直接出片时，剪辑台里已有的修订不会进入成片；返回要写进导出记录的标记。"""
    f = p / "edit/timeline.json"
    if not f.is_file():
        return None
    try:
        revision = int(json.loads(f.read_text(encoding="utf-8")).get("revision") or 0)
    except (OSError, ValueError, TypeError, AttributeError):
        return {"revision": None}  # 读不出修订号时不能当作没剪过
    return {"revision": revision} if revision > 0 else None


def register_export(p, proj, res, ver, out_rel, master_rel, alpha_meta, log, fp, render_meta, wall, changes, timeline, *, editing=False, edit_inputs=None):
    if editing:
        from tools import edit, edit_render
        report = edit.read(p / f"edit/checks/{render_meta['editRevision']}.json")
        if report.get("status") != "pass" or report["metrics"]["compositionFingerprint"] != fp or not edit_render.matches(p, fp):
            res.add_issue("STALE_CHECK", "剪辑工程检查已过期，请重新导出")
            return res
    from tools import look_resolve
    omits = None if editing else omitted_edit(p)
    exports = proj.setdefault("exports", [])
    for e in exports:
        if e.get("reviewStatus") == "candidate-unreviewed":
            e["reviewStatus"] = "superseded"
            e.setdefault("supersededReason", f"被 {ver} 取代")
    exports.append({"reviewRequired": True, "version": ver, "path": out_rel, "sha256": file_sha256(p / out_rel),
                    "compositionFingerprint": fp,
                    "renderedAt": datetime.now().isoformat(timespec="seconds"),
                    "render": render_meta,
                    **({"alphaMaster": alpha_meta} if alpha_meta else {}),
                    **({"changes": changes} if changes else {}),
                    **({"omitsEdit": omits} if omits else {}),
                    **({"look": stamp} if (stamp := look_resolve.export_stamp(p)) else {}),
                    "reviewStatus": "candidate-unreviewed"})
    res.artifacts += [out_rel, *([master_rel] if master_rel else []), str(log)]
    if timeline is not None:
        try:
            if not editing and timeline != project_timeline.timeline_content(p, proj):
                raise ValueError("渲染期间分镜或台词发生变化")
            res.artifacts.append(project_timeline.save_snapshot(p, exports[-1], timeline))
        except (OSError, ValueError, KeyError, TypeError, AttributeError, ArithmeticError) as exc:
            res.metrics["snapshotWarning"] = f"未保存审片时间线：{exc}"
    if "snapshotWarning" in res.metrics:
        exports[-1]["reviewTimelineUnavailable"] = True
    if editing:
        from tools import export_manifest
        if not edit_inputs or "snapshotWarning" in res.metrics:
            res.add_issue("EDIT_SNAPSHOT_MISSING", "审片快照未保存，请重新导出")
            return res
        exports[-1]["contentFingerprint"] = fp
        exports[-1]["versionedOutputCheck"] = True
        export_manifest.save(p, exports[-1], *edit_inputs)
        if proj.get("status") not in ("created", "planned", "checked"):
            proj.setdefault("statusHistory", []).append(dict(status="revising", runId=res.runId,
                at=datetime.now().isoformat(timespec="seconds"), note="从剪辑台提交修订"))
        proj["status"] = "checked"
        proj.setdefault("statusHistory", []).append(dict(status="checked", runId=res.runId,
            at=datetime.now().isoformat(timespec="seconds"), note="剪辑素材、修订指纹及合成帧数已核对"))
    from tools._atomic import write_json
    write_json(p / "project.json", proj)
    look_resolve.note_export(p, ver)
    adv = ps.advance(p, "rendered")
    res.issues += adv.issues
    res.metrics.update(version=ver, wallSec=wall, **({"omitsEdit": omits} if omits else {}))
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
