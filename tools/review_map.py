"""按实际导出版本汇总看片依据。只读，不作审美判断，不收集用户草稿。"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from tools import evidence, project_timeline, task_progress, tasks, workbench_feedback
from tools._fingerprint import file_sha256
from tools.workbench_frames import MAX_TIMES


def integrity(proj: Path, latest: dict, qc: dict) -> list[dict[str, str]]:
    """导出记录、实际文件、成片终检三方校验。交付和看片共用。"""
    errors = []

    def error(code, text):
        errors.append({"code": code, "text": text})

    if not latest:
        error("NO_EXPORT", "尚未登记成片。")
        return errors
    path = (proj / str(latest.get("path") or "")).resolve()
    sha = latest.get("sha256")
    try:
        if not path.is_relative_to(proj.resolve()) or not path.is_file() or not path.stat().st_size:
            error("VIDEO_MISSING", "最新一版的成片文件缺失或为空。")
        elif not sha or file_sha256(path) != sha:
            error("VIDEO_MISMATCH", "成片与导出记录对不上，请核对文件。")
    except OSError:
        error("VIDEO_UNREADABLE", "无法读取最新一版的成片。")
    try:
        report = json.loads((proj / "checks/output.json").read_text(encoding="utf-8"))
    except (ValueError, OSError):
        report = None
    if not isinstance(report, dict) or not sha or (report.get("metrics") or {}).get("sha256") != sha:
        error("REPORT_MISMATCH", "找不到这一版对应的终检报告，请重新检查。")
    elif report.get("status") not in ("pass", "needs-review") or qc["verdict"] == "blocked":
        error("CHECK_BLOCKED", "自动检查失败或已过期，请处理后重新检查。")
    return errors


def build(proj: Path, cfg: dict, tl: dict, qc: dict, audio: dict | None) -> dict[str, Any]:
    pid = proj.name
    root = proj.parent.parent
    latest = (cfg.get("exports") or [{}])[-1]
    version = latest.get("version")
    errors = integrity(proj, latest, qc)
    bound = tl["binding"]["state"] == "in-sync" and tl["binding"]["version"] == version
    warnings = []
    snapshot = None
    expected = latest.get("reviewTimelineSha256") or latest.get("reviewTimelineUnavailable")
    if expected:
        snapshot = project_timeline.read_snapshot(proj, latest, video_checked=not errors)
        if not snapshot:
            warnings.append("该版本的审片记录缺失或校验未通过，已隐藏镜头和台词定位。")
        elif not bound:
            warnings.append("工程已经变更，镜头和台词来自导出时保存的记录。")
    elif not bound:
        warnings.append("无法确认当前分镜与成片一致，已隐藏镜头和台词定位。")
    source = snapshot or tl
    fps = qc["fps"] if not errors else source["fps"]
    frames = (qc["frames"] if not errors else 0) or source["totalFrames"]
    trusted = not errors and (bool(snapshot) if expected else bound)
    if source["fps"] != fps:
        trusted = False
        warnings.append("分镜与成片帧率不一致，已隐藏镜头和台词定位。")
    if audio and audio["source"] == "tts-preview":
        warnings.append("工程使用占位配音，发布前请确认是否需要换成正式配音。")

    try:
        sources = evidence.inspect(proj)["summary"]
        if sources["flaggedWithoutSource"]:
            warnings.append(f'当前脚本有 {sources["flaggedWithoutSource"]} 句含数字或重点措辞，尚未登记依据。')
        if sources["assetsToCheck"] or sources["violations"]:
            warnings.append("分镜素材有来源或许可待核对，详见 project.evidence。")
        if sources["unmatched"]:
            warnings.append("有来源对应的原句已变更，请核对新稿。")
    except (OSError, ValueError):
        sources = None
        warnings.append("当前工程的来源记录读取失败。")

    shots = []
    points = set()
    if trusted:
        for sh in source["shots"]:
            a, b = sh["startFrame"], sh["endFrameExclusive"]
            if not 0 <= a < b <= frames:
                warnings.append(f"镜头 {sh['shotId']} 的时间超出成片范围，已跳过。")
                continue
            cues = [c for c in sh["cues"] if isinstance(c["frame"], int) and a <= c["frame"] < b]
            shots.append({k: v for k, v in sh.items() if k != "cues"} | {"cues": cues})
            points.update((a, (a + b - 1) // 2, b - 1))
            points.update(c["frame"] for c in cues)
    lines = [s for s in source["sentences"] if 0 <= s["startFrame"] < frames
             and s["endFrameExclusive"] > s["startFrame"]] if trusted else []
    if not errors and frames:
        points.update((0, frames - 1))

    attention = []
    for it in qc["items"]:
        if it["state"] not in ("fail", "needs-review") or it.get("acked"):
            continue
        jumps = [j["frame"] for j in it["jumps"] if 0 <= j["frame"] < frames] if not errors else []
        attention.append({"key": it["key"], "state": it["state"], "title": it["title"],
                          "text": it["text"], "frames": jumps})
        points.update(jumps)

    notes = []
    for f in workbench_feedback.load(proj):
        if f.get("draft") or f["status"] not in {"open", "reopened", "in_progress", "fixed"}:
            continue
        note = {k: f.get(k) for k in ("id", "status", "comment", "exportVersion", "fixedIn", "timeSec", "point", "line")}
        note["reopenNote"] = next((h.get("note") for h in reversed(f["history"]) if h.get("to") == "reopened"), None)
        notes.append(note)
        if not errors and version in (f.get("exportVersion"), f.get("fixedIn")):
            frame = round(float(f.get("timeSec") or 0) * fps)
            if 0 <= frame < frames:
                points.add(frame)

    linked = [t for t in tasks.list_tasks(root) if t.get("projectId") == pid and t["status"] != "cancelled"]
    task = max(linked, key=lambda t: t["createdAt"], default=None)
    brief = {k: task.get(k) for k in ("id", "title", "purpose", "delivery", "firstDeliverable",
                                       "status", "deliveredVersion")} if task else None
    jobs = task_progress.running_jobs(root, pid)
    if task and task.get("delivery", {}).get("targetSec") and not errors and frames:
        target = task["delivery"]["targetSec"]
        if task.get("firstDeliverable") != "sample" and abs(frames / fps - target) > 1 / fps:
            warnings.append(f"目标时长 {target:g} 秒，成片 {frames / fps:.2f} 秒，请核对节奏。")
    if cfg.get("status") == "approved":
        action = "已验收，保留原版。需要改动时先复制项目。"
    elif jobs:
        action = "等待后台任务完成，再重新读取审片清单。"
    elif any(f["status"] != "fixed" for f in notes):
        action = "先核对已提交意见和原版本，按反馈修订并复查相邻镜头。"
    elif errors:
        action = errors[0]["text"]
    elif task and task["status"] == "rejected":
        action = "用户已退回，先读取任务记录里的退回原因，再重新认领。"
    elif not trusted:
        action = "核对工程与导出版本，勿按当前分镜推断成片内容。"
    elif notes:
        action = "等待用户对照确认修改。"
    elif task and task["status"] == "delivered":
        action = "已交付，等待用户看片。"
    else:
        action = "检查关键动作和转场，完整播放核对声画与未决项，再决定是否交付。"

    times = [round(f / fps, 6) for f in sorted(points)]
    batches = [{"projectId": pid, "version": version, "times": times[i:i + MAX_TIMES]}
               for i in range(0, len(times), MAX_TIMES)]
    verdict = "blocked" if errors else "needs-review" if warnings or notes or attention else "pass"
    return {"verdict": verdict, "projectId": pid, "version": version, "projectStatus": cfg.get("status"), "task": brief,
            "nextAction": action, "runningJobIds": [j.get("id") for j in jobs],
            "errors": errors, "warnings": warnings, "binding": tl["binding"]["state"],
            "timelineMatched": trusted, "timelineSource": "snapshot" if snapshot else "project", "fps": fps, "totalFrames": frames,
            "shots": shots, "sentences": lines, "attention": attention, "feedback": notes,
            "frameBatches": batches, "evidence": sources,
            "reviewGuide": "抽帧核对首尾、镜头焦点与动作。连续播放核对转场衔接、口播同步、声音和结尾停留。抽帧不能替代完整观看。"}
