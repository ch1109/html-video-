"""kit/4 样例素材（asset）与 T09 声音试听台（sound_lab）校验与导入。"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_media as media, look_pages as pages
from tools.ft_intake.common import (
    ASSET_NAME_RE,
    BANNED_HTML,
    LookError,
    MAX_ASSET,
    MAX_HTML,
    MEDIA_ROLE_ZH,
    PAIR_HINTS,
    UNSTEADY_HTML,
    _atomic_write_text,
    _check_done_marker,
    _check_text_safety,
    _digest,
    _import_page_field_batch,
    _read_json_file,
    _safe_file,
    _save_ledger,
    _track_write,
    load_ledger,
)


# ---------------------------------------------------------------- 6B. kit/4 样例素材

def _scan_html_static(f: Path) -> list[str]:
    """HTML 无外链与静态安全扫描（拦截外链、网络请求、eval、iframe、非确定性时间/随机）。"""
    bad: list[str] = []
    if f.stat().st_size > MAX_HTML:
        return [f"{f.name} 超过 {MAX_HTML} 字节上限"]
    code = f.read_text("utf-8", errors="replace")
    stripped = re.sub(r"/\*.*?\*/|<!--.*?-->|(?<![:\"'])//[^\n]*", "", code, flags=re.S)
    if hit := sorted({m[0].strip() for m in BANNED_HTML.finditer(stripped)}):
        bad.append(f"{f.name} 含禁止外链或危险写法：{'、'.join(hit[:8])}")
    if hit := sorted({m[0].strip() for m in UNSTEADY_HTML.finditer(stripped)}):
        bad.append(f"{f.name} 含不稳定动画写法（须仅由时间决定）：{'、'.join(hit[:6])}")
    return bad


def scan_asset(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 kit/4 样例素材（条目.json + 素材文件）：命名正则、来源许可、前后图同尺寸对齐、HTML 无外链。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "asset", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "asset", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")

        if len(str(row.get("看完要明白") or "").strip()) < 6:
            ibad.append("「看完要明白」必填且 >=6 字")

        checks = row.get("必须看得到")
        if isinstance(checks, dict):
            if len(checks) < 3 or any(not str(v).strip() for v in checks.values()):
                ibad.append("「必须看得到」至少 3 条且每条须写自查结果")
        elif isinstance(checks, list):
            if len(checks) < 3:
                ibad.append("「必须看得到」至少 3 条")
        else:
            ibad.append("缺少「必须看得到」")

        if len(str(row.get("画面说明") or "").strip()) < 6:
            ibad.append("「画面说明」必填且 >=6 字")
        if not str(row.get("工具") or "").strip():
            ibad.append("「工具」必填")

        lic = row.get("来源和许可")
        if isinstance(lic, dict):
            src_txt = str(lic.get("来源") or "").strip()
            lic_txt = str(lic.get("许可") or "").strip()
            if not src_txt or not lic_txt:
                ibad.append("「来源和许可」必须写明来源和许可")
        elif not isinstance(lic, str) or len(lic.strip()) < 4:
            ibad.append("「来源和许可」必填（原创也须写“原创”和工具）")

        files_raw = row.get("文件")
        if isinstance(files_raw, str):
            files_raw = [{"文件名": files_raw}]
        if not isinstance(files_raw, list) or not files_raw:
            ibad.append("缺少「文件」列表")
            files_raw = []

        checked_files: list[dict[str, Any]] = []
        img_sizes: list[tuple[str, tuple[int, int], str]] = []
        need_pair_align = bool(row.get("对照") or row.get("aligned"))

        for fr in files_raw:
            fname = fr.strip() if isinstance(fr, str) else str((fr or {}).get("文件名") or "").strip()
            frole_raw = "" if isinstance(fr, str) else str((fr or {}).get("用途") or (fr or {}).get("role") or "").strip()
            if not ASSET_NAME_RE.fullmatch(fname):
                ibad.append(f"素材文件名不符合规范（须匹配 ^[A-Z]\\d{{2}}-\\d+-\\d{{2}}-[a-z0-9-]+\\.[a-z0-9]+$）：{fname}")
                continue
            f, ferr = _safe_file(folder, fname, 400_000_000)
            if ferr or f is None:
                ibad.append(ferr or f"缺少素材文件：{fname}")
                continue

            if any(h in frole_raw.lower() or h in fname.lower() for h in PAIR_HINTS):
                need_pair_align = True

            if f.suffix.lower() == ".html":
                ibad += _scan_html_static(f)
                checked_files.append({"name": fname, "path": str(f), "type": "html", "role": MEDIA_ROLE_ZH.get(frole_raw, "video")})
            else:
                try:
                    info = media.probe(f)
                except (LookError, subprocess.TimeoutExpired, ValueError) as e:
                    ibad.append(getattr(e, "message", f"{fname} 媒体探测失败"))
                    continue
                if f.stat().st_size > MAX_ASSET.get(info["type"], 40_000_000):
                    ibad.append(f"{fname} 超过体积上限")
                if info["type"] == "image":
                    w, h = int(info["width"]), int(info["height"])
                    if max(w, h) < 1024:
                        ibad.append(f"{fname} 尺寸 {w}x{h} 偏小，长边至少 1024")
                    img_sizes.append((fname, (w, h), frole_raw))
                checked_files.append({"name": fname, "path": str(f), "type": info["type"], "info": info, "role": MEDIA_ROLE_ZH.get(frole_raw, "example")})

        # 处理前后对照同尺寸像素对齐检查
        if need_pair_align and len(img_sizes) >= 2:
            dims_set = {sz for _, sz, _ in img_sizes}
            if len(dims_set) != 1:
                detail = " vs ".join(f"{n}({w}x{h})" for n, (w, h), _ in img_sizes)
                ibad.append(f"处理前后对照图尺寸不一致，未像素对齐：{detail}")

        inter_obj = None
        if row.get("interactive") is not None:
            try:
                inter_obj = pages._interactive(row["interactive"])
            except LookError as e:
                ibad.append(f"interactive 校验失败：{e.message}")

        gn_obj = None
        if row.get("gradeNotes") is not None:
            try:
                gn_obj = pages._grade_notes(row["gradeNotes"])
            except LookError as e:
                ibad.append(f"gradeNotes 校验失败：{e.message}")

        parsed.append({
            "id": aid, "bad": ibad, "files": checked_files, "raw": row,
            **({"interactive": inter_obj} if inter_obj is not None else {}),
            **({"gradeNotes": gn_obj} if gn_obj is not None else {}),
        })
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "asset", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_asset(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等导入校验通过的 kit/4 素材到 library/media/<id>/（支持快照撤回）。"""
    res = scan_asset(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"素材校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        file_hashes = {
            cf["name"]: hashlib.sha256(Path(cf["path"]).read_bytes()).hexdigest()
            for cf in item["files"]
        }
        digest = _digest({"raw": item["raw"], "files": file_hashes})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        media_dir_rel = f"library/media/{aid}"
        inter_obj = item.get("interactive")
        gn_obj = item.get("gradeNotes")
        page_rel = f"library/pages/{aid}.json"
        track_rels = [media_dir_rel, *([page_rel] if (inter_obj is not None or gn_obj is not None) else [])]
        lic = item["raw"].get("来源和许可")
        lic_str = f"{lic.get('来源', '')} / {lic.get('许可', '')}" if isinstance(lic, dict) else str(lic or "")
        src_kind = "own" if "原创" in lic_str else "ai"

        def _do() -> int:
            added = 0
            for idx, cf in enumerate(item["files"], 1):
                src = Path(cf["path"])
                if cf["type"] == "html":
                    dst_dir = Path(root) / media_dir_rel
                    dst_dir.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(src, dst_dir / f"{src.stem}.html.txt")
                    added += 1
                else:
                    media.add(
                        root, aid, src,
                        {
                            "role": cf["role"],
                            "subject": str(item["raw"].get("看完要明白") or "")[:40],
                            "alt": str(item["raw"].get("画面说明") or ""),
                            "prompt": str(item["raw"].get("生成提示词") or ""),
                            "tool": str(item["raw"].get("工具") or ""),
                            "source": src_kind,
                            "license": src_kind,
                            "sourceKey": f"{key}/{idx:02d}",
                        },
                    )
                    added += 1
            if inter_obj is not None or gn_obj is not None:
                cur = pages.load(root, aid)
                patch: dict[str, Any] = {}
                if inter_obj is not None:
                    patch["interactive"] = inter_obj
                if gn_obj is not None:
                    patch["gradeNotes"] = gn_obj
                merged = {**(cur or {"v": 1, "id": aid}), **patch}
                cleaned = pages.clean(root, merged)
                cleaned["by"] = (cur or {}).get("by") or "ft-intake"
                cleaned["at"] = lib.now()
                _atomic_write_text(Path(root) / page_rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")
            return added

        with lib.lock(root):
            count, files = _track_write(root, tid, track_rels, _do)
            led["items"][key] = {"task": tid, "kind": "asset", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "asset", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "count": count, "why": ""})
    return results


# ---------------------------------------------------------------- 6G. T09 声音试听台（soundLab）

def scan_sound_lab(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T09-1 声音试听台（soundLab）：复用 look_pages._sound_lab 校验引用、音轨与动作点。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "sound_lab", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "sound_lab", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []
    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
        raw_sl = row.get("soundLab")
        cleaned_sl = None
        if not raw_sl:
            ibad.append("缺少 soundLab 字段")
        else:
            try:
                cleaned_sl = pages._sound_lab(root, raw_sl, owner_id=aid if aid in all_ids else "")
                if aid in all_ids:
                    cur = pages.load(root, aid)
                    pages.clean(root, {**(cur or {"v": 1, "id": aid}), "soundLab": cleaned_sl})
            except LookError as e:
                ibad.append(f"soundLab 校验失败：{e.message}")
        parsed.append({"id": aid, "bad": ibad, "soundLab": cleaned_sl})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "sound_lab", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_sound_lab(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等增量合并 soundLab 到 library/pages/<id>.json（保留既有字段，支持快照撤回）。"""
    return _import_page_field_batch(
        root, folder, task_id=task_id, scan_fn=scan_sound_lab,
        default_tid="T09", kind="sound_lab", field="soundLab", err_prefix="声音试听台校验未通过",
    )
