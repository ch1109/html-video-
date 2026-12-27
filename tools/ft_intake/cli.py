"""F/T 新格式统一入口（scan / accept）与命令行界面（main）。"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from tools.ft_intake import atlas, content, media
from tools.ft_intake.common import KINDS, LookError, ROOT, WORK, infer_kind, locate, rollback

_SCANNERS = {
    "research": (atlas.scan_research, True),
    "terms": (atlas.scan_terms, True),
    "classify": (atlas.scan_classify, True),
    "blind": (atlas.scan_blind, True),
    "story": (content.scan_story, False),
    "cut_camera": (content.scan_cut_camera, False),
    "page": (content.scan_page, False),
    "layout_compare": (content.scan_layout_compare, False),
    "grade_notes": (content.scan_grade_notes, False),
    "template_meta": (content.scan_template_meta, False),
    "works": (content.scan_works, False),
    "sound_lab": (media.scan_sound_lab, False),
    "asset": (media.scan_asset, False),
}

_IMPORTERS = {
    "research": (atlas.import_research, True),
    "terms": (atlas.import_terms, True),
    "classify": (atlas.import_classify, True),
    "blind": (atlas.import_blind, True),
    "story": (content.import_story, False),
    "cut_camera": (content.import_cut_camera, False),
    "page": (content.import_page, False),
    "layout_compare": (content.import_layout_compare, False),
    "grade_notes": (content.import_grade_notes, False),
    "template_meta": (content.import_template_meta, False),
    "works": (content.import_works, False),
    "sound_lab": (media.import_sound_lab, False),
    "asset": (media.import_asset, False),
}


def scan(root: Path, work: Path, target: str, *, kind: str = "", field_id: str = "") -> dict[str, Any]:
    folder = locate(work, target)
    task_hint = "" if Path(target).exists() else target
    k = kind or infer_kind(folder, task_hint)
    if k not in KINDS:
        raise LookError("UNKNOWN_KIND", f"无法识别交付格式，请通过 --kind 指定（可选：{', '.join(KINDS)}）")
    fn, need_field = _SCANNERS[k]
    return fn(root, folder, field_id=field_id, task_id=task_hint) if need_field else fn(root, folder, task_id=task_hint)


def accept(root: Path, work: Path, target: str, *, kind: str = "", field_id: str = "") -> Any:
    folder = locate(work, target)
    task_hint = "" if Path(target).exists() else target
    k = kind or infer_kind(folder, task_hint)
    if k not in KINDS:
        raise LookError("UNKNOWN_KIND", f"无法识别交付格式，请通过 --kind 指定（可选：{', '.join(KINDS)}）")
    fn, need_field = _IMPORTERS[k]
    return fn(root, folder, field_id=field_id, task_id=task_hint) if need_field else fn(root, folder, task_id=task_hint)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="F/T 新格式自动校验、对账、导入与撤回（M3）")
    ap.add_argument("cmd", choices=("scan", "accept", "reconcile", "rollback"))
    ap.add_argument("target", help="任务号（如 F09-1 / T10-1）或交付目录路径；rollback 为任务号/导入键")
    ap.add_argument("target_b", nargs="?", default="", help="reconcile 时的第二份交付目录")
    ap.add_argument("--kind", default="", choices=("", *KINDS), help="显式指定新格式类型")
    ap.add_argument("--field", default="", help="两位领域编号（如 09 / 18）")
    ap.add_argument("--threshold", type=float, default=0.80, help="reconcile 一致率门禁，默认 0.80")
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--work", default="", help=f"生产目录，默认在仓库旁边的「{WORK}」")
    a = ap.parse_args(argv)
    root = Path(a.root).resolve()
    work = Path(a.work).resolve() if a.work else root.parent / WORK
    try:
        if a.cmd == "scan":
            r = scan(root, work, a.target, kind=a.kind, field_id=a.field)
            print(json.dumps({k: v for k, v in r.items() if k not in ("data", "byId")}, ensure_ascii=False, indent=2))
            return 0 if r["ok"] else 1
        if a.cmd == "accept":
            r = accept(root, work, a.target, kind=a.kind, field_id=a.field)
            print(json.dumps(r, ensure_ascii=False, indent=2))
            return 0
        if a.cmd == "reconcile":
            if not a.target_b:
                ap.error("reconcile 需要提供两份交付目录")
            fa, fb = locate(work, a.target), locate(work, a.target_b)
            r = atlas.reconcile_classify(root, fa, fb, field_id=a.field, threshold=a.threshold)
            print(r["markdown"] or json.dumps(r, ensure_ascii=False, indent=2))
            return 0 if r["passed"] else 1
        r = rollback(root, a.target)
        print(json.dumps(r, ensure_ascii=False, indent=2))
        return 0 if all(x["done"] for x in r) else 1
    except LookError as e:
        print(e.message, file=sys.stderr)
        return 1
