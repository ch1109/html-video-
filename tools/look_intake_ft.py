#!/usr/bin/env python3
"""F/T 新格式自动校验、双模型对账、幂等导入与快照撤回（S38 M3）。

支持 6 类新交付格式（对齐 specs/S38-outsourcing/kit/* 与 6-delivery.md）：
1. research   (Fxx-1)     领域研究（研究.json + 说明.md）→ 生成 library/atlas/<field>.json + 冻结 asks-<field>.json
2. classify   (Fxx-3)     重新归类（归类.json）+ 双模型对账（一致率门禁 >= 80%）→ library/atlas/classify-<field>.json
3. blind      (Fxx-5)     盲测（盲测.json，强核对冻结题库防篡改 + 自动跑分）→ library/atlas/blind-<field>.json
4. story      (T10-x)     同一件事两种讲法（条目.json）→ 增量合并写入 library/pages/<id>.json
5. cut_camera (M4/T06)    切点与机位批量标注（条目.json）→ 增量合并写入 library/pages/<id>.json
6. page/asset (kit/3,4)   新详情文案与样例素材（条目.json + 素材文件）→ 校验命名/对齐/无外链并增量导入

所有写盘均经过安全检查、幂等摘要比对与底稿快照备份（library/production/ft_ledger.json），
支持一键 rollback 完全还原。

用法：
    .venv/bin/python tools/look_intake.py ft scan <任务号或交付目录> [--kind ...] [--field 09]
    .venv/bin/python tools/look_intake.py ft accept <任务号或交付目录> [--kind ...] [--field 09]
    .venv/bin/python tools/look_intake.py ft reconcile <目录A> <目录B> --field 09 [--threshold 0.8]
    .venv/bin/python tools/look_intake.py ft rollback <任务号或导入键>
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import (  # noqa: E402
    _cache,
    look_atlas as atlas,
    look_library as lib,
    look_media as media,
    look_pages as pages,
    look_taxonomy as tax,
)
from tools.look_prompts import VAGUE  # noqa: E402

LookError = lib.LookError
WORK = "灵感库内容生产"
MAX_JSON = 1_000_000
MAX_MD = 300_000
MAX_HTML = 300_000
MAX_ASSET = {"image": 40_000_000, "video": 400_000_000, "audio": 80_000_000}

# 路径与编号规则
F_TASK_RE = re.compile(r"^F(\d{2})-([1-5])$")
T_TASK_RE = re.compile(r"^(?:T(\d{2})-[a-z0-9-]+|P-[a-z0-9-]+|M4(?:-[a-z0-9-]+)?|A01-[a-z0-9-]+)$", re.I)
ASSET_NAME_RE = re.compile(r"^[A-Z]\d{2}-\d+-\d{2}-[a-z0-9-]+\.[a-z0-9]+$")
URL_RE = re.compile(r"^https?://[^\s<>\"…]+$")
VAR_RE = re.compile(r"【[^【】\s][^【】]*】")
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")

# 安全防线：代码注入、未填模板、空话套话、HTML 外链与非确定性写法
CODE_RE = re.compile(
    r"<script|</|javascript:|\bon\w+\s*=|```|忽略(以上|之前|前面)|ignore (all|previous)",
    re.I,
)
PLACEHOLDER_RE = re.compile(r"\b(?:TODO|FIXME|TBD|XXX)\b|待补充|待填写|占位符", re.I)
FLUFF = (
    "高级感", "质感拉满", "视觉冲击力", "氛围感拉满", "赋能", "打造", "极致",
    "完美呈现", "引人入胜", "令人惊叹", "淋漓尽致", "独特魅力", "无缝衔接",
    "沉浸式体验", "震撼", "赏心悦目",
)
BANNED_HTML = re.compile(
    r"https?:(?!//www\.w3\.org/)|(?<![:\"'\w])//[a-z0-9.-]+\.[a-z]{2,}|\bfetch\s*\(|XMLHttpRequest|"
    r"WebSocket|EventSource|sendBeacon|importScripts|\bimport\s*[({'\"]|\beval\s*\(|new\s+Function|"
    r"(?:local|session)Storage|indexedDB|document\.cookie|window\.open|\blocation\s*[.=]|"
    r"postMessage|\bWorker\s*\(|@import|<\s*(?:iframe|object|embed|form|link|base)\b",
    re.I,
)
UNSTEADY_HTML = re.compile(
    r"Math\.random|Date\.now|new\s+Date|setTimeout|setInterval|@keyframes|\btransition\s*:",
    re.I,
)
IMAGE_AXES_NAMES = {a["name"] for a in atlas.AXES.values()}
CAMERA_ZH_MAP = {
    "机位绕着主体走": "orbit", "环绕": "orbit",
    "机位往前靠": "push", "推镜": "push", "推进": "push",
    "机位往后退": "pull", "拉镜": "pull", "拉远": "pull",
    "机位平着移": "truck", "横移": "truck",
    "机位不动，镜头转向": "pan", "摇镜": "pan",
    "机位不动，焦距在变": "zoom", "变焦": "zoom",
    "机位不动，焦点在变": "focus", "移焦": "focus", "跟焦": "focus",
    "机位不动，动的是主体": "static", "固定机位": "static",
}
MEDIA_ROLE_ZH = {v: k for k, v in media.ROLES.items()} | {
    "处理前": "before", "处理后": "after", "前": "before", "后": "after",
    "示例": "example", "对照": "example", "示范": "example",
    "A画面": "a", "B画面": "b", "前段": "a", "后段": "b",
}
PAIR_HINTS = ("处理前", "处理后", "before", "after", "前后", "对照", "调色前", "调色后", "原图")

KINDS = ("research", "terms", "classify", "blind", "story", "cut_camera", "page", "asset", "layout_compare", "grade_notes", "template_meta", "works", "sound_lab")


# ---------------------------------------------------------------- 通用工具与安全检查

def _strings(v: Any) -> list[str]:
    if isinstance(v, str):
        return [v]
    if isinstance(v, dict):
        return [y for x in v.values() for y in _strings(x)]
    if isinstance(v, list):
        return [y for x in v for y in _strings(x)]
    return []


def count_vars(text: Any) -> int:
    """统计通用提示词中的有效【变量】数量。"""
    if not isinstance(text, str):
        return 0
    return len(VAR_RE.findall(text))


def _check_text_safety(data: Any, *, allow_urls: bool = True) -> tuple[list[str], list[str]]:
    """统一文本安全与质量检查：拦截代码注入、残留模板/TODO、空泛套话。"""
    bad: list[str] = []
    warn: list[str] = []
    texts = _strings(data)
    if any(CODE_RE.search(x) for x in texts):
        bad.append("文字里夹了代码或提示词注入指令，已拒绝")
    if any("……" in re.sub(r"“[^”]*”", "", x) for x in texts):
        bad.append("还留着模板里的“……”未填写")
    if hit := sorted({m[0] for x in texts for m in PLACEHOLDER_RE.finditer(x)}):
        bad.append(f"还留着未填占位符：{'、'.join(hit)}")
    if hit := sorted({m[0] for x in texts for m in VAGUE.finditer(x)}):
        bad.append(f"空泛说法：{'、'.join(hit)}，请换成看得见或听得见的描述")
    if hit := sorted({m[0] for x in texts for m in pages.HOLLOW.finditer(x)}):
        bad.append(f"空洞套话：{'、'.join(hit)}，请写这个做法独有的特征")
    if hit := [w for w in FLUFF if any(w in x for x in texts)]:
        bad.append(f"禁止空话：{'、'.join(hit)}，请改成可指着画面判断的描述")
    return bad, warn


def _url_host(url: Any) -> str:
    s = str(url or "").strip()
    if not URL_RE.fullmatch(s):
        return ""
    host = (urlparse(s).hostname or "").lower()
    return re.sub(r"^www\.", "", host)


def _ensure_not_symlink_chain(path: Path, boundary: Path | None = None) -> None:
    """拒绝任何软链接与路径越界。"""
    cur = path
    checked: list[Path] = []
    while True:
        if cur.is_symlink():
            raise LookError("UNSAFE_PATH", f"拒绝访问软链接路径：{cur.name}", 400)
        checked.append(cur)
        if boundary is not None and cur == boundary:
            break
        if cur.parent == cur:
            break
        cur = cur.parent
        if boundary is None and len(checked) >= 2:
            break
    if boundary is not None:
        try:
            path.resolve().relative_to(boundary.resolve())
        except ValueError as e:
            raise LookError("UNSAFE_PATH", f"路径越界，不在允许目录内：{path}", 400) from e


def _safe_file(folder: Path, name: Any, max_bytes: int = MAX_JSON) -> tuple[Path | None, str]:
    """仅读取交付目录内的普通文件：拒绝绝对路径、..、隐藏文件、symlink、超大文件。"""
    if not isinstance(name, str) or not name or name != Path(name).name or name.startswith(".") or "/" in name or "\\" in name:
        return None, f"非法文件名：{str(name)[:60]}"
    f = folder / name
    if f.is_symlink():
        return None, f"拒绝读取软链接文件：{name}"
    if not f.is_file():
        return None, f"缺少文件：{name}"
    try:
        f.resolve().relative_to(folder.resolve())
    except ValueError:
        return None, f"文件越界：{name}"
    if f.stat().st_size > max_bytes:
        return None, f"文件过大，不正常：{name}"
    return f, ""


def _read_json_file(folder: Path, name: str) -> tuple[dict[str, Any] | None, str]:
    f, err = _safe_file(folder, name, MAX_JSON)
    if err or f is None:
        return None, err
    try:
        d = json.loads(f.read_text("utf-8-sig"))
    except (ValueError, UnicodeDecodeError) as e:
        return None, f"{name} JSON 解析失败：{e}"
    if not isinstance(d, dict):
        return None, f"{name} 顶层必须是 JSON 对象"
    return d, ""


def _check_done_marker(folder: Path) -> list[str]:
    """强校验交付目录自身安全与 完成.txt 存在。"""
    if folder.is_symlink():
        return [f"交付目录不能是软链接：{folder.name}"]
    if not folder.is_dir():
        return [f"交付目录不存在：{folder}"]
    f, err = _safe_file(folder, "完成.txt", 20_000)
    if err or f is None:
        return ["缺少 完成.txt（按规范全部完成后最后新建 完成.txt，缺失视为未完成）"]
    return []


# ---------------------------------------------------------------- 目录发现与类型识别

def locate(work: Path, target: str) -> Path:
    """按任务号或目录路径定位交付目录。

    支持：
    - 直接传入交付目录路径（或含 交付/ 子目录的任务文件夹）
    - Fxx-k 任务号 → 生产目录/任务/Fxx_<领域>/<k>/交付/
    - Txx-x / P-x / M4 / A01-x 任务号 → 生产目录/任务/<任务号>[_*]/交付/
    """
    raw = Path(target)
    if raw.exists() or raw.is_symlink():
        _ensure_not_symlink_chain(raw)
        if raw.is_dir():
            sub = raw / "交付"
            if sub.is_symlink():
                raise LookError("UNSAFE_PATH", "交付目录不能是软链接", 400)
            return sub if sub.is_dir() else raw
        raise LookError("NOT_FOUND", f"路径不是目录：{target}", 400)

    if ".." in target or "/" in target or "\\" in target:
        raise LookError("UNSAFE_PATH", f"非法任务号或路径：{target}", 400)

    tasks_dir = work / "任务"
    if not tasks_dir.is_dir():
        raise LookError("NOT_FOUND", f"生产目录下未找到任务目录：{tasks_dir}", 404)

    if m := F_TASK_RE.fullmatch(target):
        fid, step = m[1], m[2]
        hits = [
            p / step / "交付"
            for p in sorted(tasks_dir.glob(f"F{fid}_*"))
            if p.is_dir() and not p.is_symlink() and (p / step / "交付").exists()
        ]
        if not hits:
            hits = [
                p / "交付"
                for p in sorted(tasks_dir.glob(f"F{fid}-{step}*"))
                if p.is_dir() and not p.is_symlink() and (p / "交付").exists()
            ]
        if hits:
            _ensure_not_symlink_chain(hits[0], work)
            return hits[0]
        raise LookError("NOT_FOUND", f"未找到任务 {target} 的交付目录（预期：任务/F{fid}_*/{step}/交付/）", 404)

    if T_TASK_RE.fullmatch(target):
        exact = tasks_dir / target / "交付"
        if exact.exists() or exact.is_symlink():
            _ensure_not_symlink_chain(exact, work)
            return exact
        hits = [
            p / "交付"
            for p in sorted(tasks_dir.glob(f"{target}_*"))
            if p.is_dir() and not p.is_symlink() and (p / "交付").exists()
        ]
        if hits:
            _ensure_not_symlink_chain(hits[0], work)
            return hits[0]
        raise LookError("NOT_FOUND", f"未找到任务 {target} 的交付目录（预期：任务/{target}/交付/）", 404)

    raise LookError("INVALID_ID", f"不认识的新格式任务号：{target}", 400)


def infer_kind(folder: Path, task_hint: str = "") -> str:
    """根据任务号或交付文件名自动识别新格式类型。"""
    if m := F_TASK_RE.fullmatch(task_hint):
        return {"1": "research", "2": "terms", "3": "classify", "5": "blind"}.get(m[2], "")
    if task_hint.startswith("T10"):
        return "story"
    if task_hint.startswith(("M4", "T06", "T07")):
        return "cut_camera"
    if task_hint.startswith("P-"):
        return "page"
    if task_hint.startswith("T02"):
        return "layout_compare"
    th_low = task_hint.lower()
    if th_low.startswith("t05-notes"):
        return "grade_notes"
    if th_low.startswith("t12-meta"):
        return "template_meta"
    if th_low.startswith("t09-"):
        return "sound_lab"
    if th_low.startswith("t08-"):
        return "works"

    if (folder / "研究.json").is_file():
        return "research"
    if (folder / "词条.json").is_file():
        return "terms"
    if (folder / "归类.json").is_file():
        return "classify"
    if (folder / "盲测.json").is_file():
        return "blind"
    if (folder / "条目.json").is_file():
        d, _ = _read_json_file(folder, "条目.json")
        if d:
            if isinstance(d.get("作品"), list):
                return "works"
            rows = d.get("条目")
            if isinstance(rows, list) and rows and isinstance(rows[0], dict):
                r0 = rows[0]
                if "讲法" in r0 or "事实" in r0:
                    return "story"
                if any(k in r0 for k in ("切点", "cut", "机位", "camera")):
                    return "cut_camera"
                if "定义" in r0 or "看点" in r0:
                    return "page"
                if "layoutCompare" in r0:
                    return "layout_compare"
                if "gradeNotes" in r0 and "文件" not in r0:
                    return "grade_notes"
                if "templateMeta" in r0:
                    return "template_meta"
                if "soundLab" in r0:
                    return "sound_lab"
                if "文件" in r0 or "来源和许可" in r0 or "必须看得到" in r0:
                    return "asset"
    return ""


def _infer_field(folder: Path, task_hint: str = "", data: dict[str, Any] | None = None) -> str:
    if m := F_TASK_RE.fullmatch(task_hint):
        return m[1]
    for p in (folder, *folder.parents):
        if m := re.match(r"^F(\d{2})(?:_|-)", p.name):
            return m[1]
    if data and isinstance(data.get("任务"), str):
        if m := F_TASK_RE.fullmatch(data["任务"].strip()):
            return m[1]
    return ""


# ---------------------------------------------------------------- 台账、幂等与底稿快照撤回

def ledger_path(root: Path) -> Path:
    return lib.base(root) / "production/ft_ledger.json"


def load_ledger(root: Path) -> dict[str, Any]:
    d = lib.read_json(ledger_path(root), {}) or {}
    return {"tasks": d.get("tasks") or {}, "items": d.get("items") or {}}


def _save_ledger(root: Path, d: dict[str, Any]) -> None:
    ledger_path(root).parent.mkdir(parents=True, exist_ok=True)
    _cache._atomic_write_json(ledger_path(root), d)


def _digest(obj: Any) -> str:
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def _snapshot_files(root: Path, rels: list[str]) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    for rel in rels:
        p = Path(root) / rel
        if p.is_file():
            out[rel] = p.read_bytes()
        elif p.is_dir():
            for f in sorted(x for x in p.rglob("*") if x.is_file()):
                out[str(f.relative_to(root))] = f.read_bytes()
    return out


def _atomic_write_text(f: Path, text: str) -> None:
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(f".{f.name}.tmp")
    tmp.write_text(text, "utf-8")
    tmp.replace(f)


def _track_write(root: Path, task_id: str, rels: list[str], do: Any) -> tuple[Any, list[dict[str, str]]]:
    """拍底稿、执行写入、出错自动还原；成功则把旧版本留存在 rolled-back 目录下。"""
    before = _snapshot_files(root, rels)
    keep = lib.base(root) / "production/rolled-back" / f"ft-{re.sub(r'[^0-9A-Za-z_-]+', '-', task_id)}-{re.sub(r'[^0-9]', '', lib.now())[:14]}"

    def _diff() -> dict[str, bytes]:
        after = _snapshot_files(root, rels)
        return {k: after.get(k, b"") for k in {*before, *after} if before.get(k) != after.get(k)}

    try:
        res = do()
    except BaseException:
        for rel in _diff():
            p = Path(root) / rel
            if rel in before:
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(before[rel])
            else:
                p.unlink(missing_ok=True)
        raise

    changed = _diff()
    records: list[dict[str, str]] = []
    for rel, now in sorted(changed.items()):
        rec = {"path": rel, "sha": hashlib.sha256(now).hexdigest(), "before": ""}
        if rel in before:
            bak = keep / rel
            bak.parent.mkdir(parents=True, exist_ok=True)
            bak.write_bytes(before[rel])
            rec["before"] = str(bak.relative_to(root))
        records.append(rec)
    return res, records


def rollback(root: Path, which: str) -> list[dict[str, Any]]:
    """按任务号或完整导入键撤回，完全还原底稿并删除新建文件。入库后被人工修改过的拒绝硬撤。"""
    led = load_ledger(root)
    keys = [
        k for k in reversed(list(led["items"]))
        if k == which or led["items"][k].get("task") == which or k.split("/")[0] == which
    ]
    if not keys:
        raise LookError("NOT_FOUND", f"台账里没有找到可撤回的记录：{which}", 404)

    out: list[dict[str, Any]] = []
    with lib.lock(root):
        for key in keys:
            rec = led["items"][key]
            files = rec.get("files") or []
            conflict = ""
            for f in files:
                p = Path(root) / f["path"]
                if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() != f["sha"]:
                    conflict = f"文件 {f['path']} 在入库后被改动过，请先人工核对"
                    break
            if conflict:
                out.append({"key": key, "done": False, "why": conflict})
                continue
            for f in reversed(files):
                p = Path(root) / f["path"]
                if f.get("before"):
                    p.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(Path(root) / f["before"], p)
                else:
                    p.unlink(missing_ok=True)
                    if p.parent.is_dir() and p.parent.name not in ("library", "atlas", "pages", "media") and not any(p.parent.iterdir()):
                        p.parent.rmdir()
            del led["items"][key]
            out.append({"key": key, "done": True, "why": ""})

        # 清理没有剩余条目的任务状态
        for tid in list(led["tasks"]):
            if not any(v.get("task") == tid for v in led["items"].values()):
                del led["tasks"][tid]
        _save_ledger(root, led)
    return out


# ---------------------------------------------------------------- 1. Fxx-1 领域研究

def _all_known_ids(root: Path) -> set[str]:
    ids = set(lib.all_ids(root))
    cat_file = lib.base(root) / "catalog/2.1.json"
    if cat_file.is_file():
        d = lib.read_json(cat_file, {}) or {}
        ids |= {e["id"] for e in d.get("entries") or [] if isinstance(e, dict) and e.get("id")}
    return ids


def _field_existing_ids(root: Path, field_id: str) -> set[str]:
    """收集某领域现有的资产 ID 与做法条目 ID。"""
    f = next((x for x in atlas.fields(root) if x["id"] == field_id), None)
    if not f:
        return set()
    lib_codes = set(f.get("libs") or [])
    if not lib_codes:
        return set()
    ids = {
        aid for aid, a in lib.load_all(root).items()
        if a.get("kind") != "tech" and tax.place(root, a).get("lib") in lib_codes
    }
    cat_file = lib.base(root) / "catalog/2.1.json"
    if cat_file.is_file():
        d = lib.read_json(cat_file, {}) or {}
        ids |= {e["id"] for e in d.get("entries") or [] if e.get("lib") in lib_codes}
    return ids


def scan_research(root: Path, folder: Path, *, field_id: str = "", task_id: str = "") -> dict[str, Any]:
    """校验 Fxx-1 领域研究（研究.json + 说明.md）。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    md_file, md_err = _safe_file(folder, "说明.md", MAX_MD)
    if md_err:
        bad.append(md_err)
    elif md_file is not None:
        md_text = md_file.read_text("utf-8-sig").strip()
        if len(md_text) < 30:
            bad.append("说明.md 内容太短（至少 30 字，须写清分类思路与拿不准的三件事）")
        tb, tw = _check_text_safety(md_text)
        bad += tb
        warn += tw

    d, err = _read_json_file(folder, "研究.json")
    if err or d is None:
        bad.append(err or "无法读取 研究.json")
        return {"kind": "research", "task": task_id, "field": field_id, "ok": False, "bad": bad, "warn": warn, "data": None}

    fid = field_id or _infer_field(folder, task_id, d)
    tid = task_id or str(d.get("任务") or (f"F{fid}-1" if fid else "")).strip()

    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    if not str(d.get("领域") or "").strip():
        bad.append("研究.json 缺少「领域」")
    one_line = str(d.get("一句话") or "").strip()
    if not one_line or len(one_line) > 40:
        bad.append("「一句话」必填且不能超过 40 字")

    # 专业资料 >= 4 条且含合法 URL
    refs = d.get("专业资料")
    if not isinstance(refs, list) or len(refs) < 4:
        bad.append("「专业资料」至少需要 4 份可靠资料")
    else:
        for idx, r in enumerate(refs, 1):
            if not isinstance(r, dict):
                bad.append(f"专业资料第 {idx} 条格式不对")
                continue
            if not _url_host(r.get("链接")):
                bad.append(f"专业资料第 {idx} 条链接不合法：{str(r.get('链接') or '')[:60]}")
            for k in ("标题", "它怎么分", "我们用了什么", "没用什么和原因"):
                if not str(r.get(k) or "").strip():
                    bad.append(f"专业资料第 {idx} 条缺少「{k}」")

    # 大白话问法恰好 20 条
    asks = d.get("大白话问法")
    if not isinstance(asks, list) or len(asks) != 20:
        bad.append(f"「大白话问法」必须恰好 20 条（当前 {len(asks) if isinstance(asks, list) else 0} 条）")
    else:
        seen_q: set[str] = set()
        for idx, a in enumerate(asks, 1):
            q = str((a or {}).get("问") or "").strip() if isinstance(a, dict) else ""
            want = str((a or {}).get("该找到") or "").strip() if isinstance(a, dict) else ""
            if not q or not want:
                bad.append(f"大白话问法第 {idx} 条缺少「问」或「该找到」")
            elif q in seen_q:
                bad.append(f"大白话问法有重复：「{q}」")
            seen_q.add(q)

    # 边界含判断句与正反例
    bounds = d.get("边界")
    if not isinstance(bounds, list) or not bounds:
        bad.append("「边界」至少需要写 1 条相邻领域分界规则")
    else:
        for idx, b in enumerate(bounds, 1):
            if not isinstance(b, dict):
                bad.append(f"边界第 {idx} 条格式不对")
                continue
            for k in ("相邻领域", "怎么判断", "归这边的例子", "归那边的例子"):
                if not str(b.get(k) or "").strip():
                    bad.append(f"边界第 {idx} 条缺少「{k}」")
            if len(str(b.get("怎么判断") or "").strip()) < 10:
                bad.append(f"边界第 {idx} 条「怎么判断」太笼统，须写成可照着判断的规则")

    # 维度 3-6 个，单/多选明确，拦截照搬图片风格 01 九维度
    dims = d.get("维度")
    dim_names: set[str] = set()
    if not isinstance(dims, list) or not (3 <= len(dims) <= 6):
        bad.append(f"「维度」必须为 3–6 个（当前 {len(dims) if isinstance(dims, list) else 0} 个）")
    else:
        for idx, dm in enumerate(dims, 1):
            if not isinstance(dm, dict):
                bad.append(f"维度第 {idx} 条格式不对")
                continue
            name = str(dm.get("名称") or "").strip()
            if not name:
                bad.append(f"维度第 {idx} 条缺少名称")
            elif name in dim_names:
                bad.append(f"维度重名：{name}")
            else:
                dim_names.add(name)
            if not str(dm.get("回答什么问题") or "").strip():
                bad.append(f"维度「{name or idx}」缺少「回答什么问题」")
            if str(dm.get("可选") or "").strip() not in ("一个", "多个"):
                bad.append(f"维度「{name or idx}」的「可选」只能写“一个”或“多个”")
            vals = dm.get("取值")
            if not isinstance(vals, list) or len([v for v in vals if str(v).strip()]) < 2:
                bad.append(f"维度「{name or idx}」的「取值」至少需要 2 个")
        # 检测是否照搬领域 01（图片风格）九维度
        if fid != "01" and dim_names:
            overlap = dim_names & IMAGE_AXES_NAMES
            if len(overlap) >= 3 and len(overlap) / len(dim_names) >= 0.6:
                bad.append(
                    f"维度疑似照搬图片风格 01 维度（重合：{'、'.join(sorted(overlap))}），请按本领域重设"
                )

    # 大类 3-8 个，小类合计 1-25 个
    groups = d.get("大类")
    sub_ids: set[str] = set()
    group_ids: set[str] = set()
    if not isinstance(groups, list) or not (3 <= len(groups) <= 8):
        bad.append(f"「大类」必须为 3–8 个（当前 {len(groups) if isinstance(groups, list) else 0} 个）")
    else:
        for idx, g in enumerate(groups, 1):
            if not isinstance(g, dict):
                bad.append(f"大类第 {idx} 条格式不对")
                continue
            gid = str(g.get("编号") or "").strip()
            gname = str(g.get("名称") or "").strip()
            if not re.fullmatch(r"[A-Z]", gid) or not gname:
                bad.append(f"大类第 {idx} 条编号应为单个大写字母且名称非空")
            elif gid in group_ids:
                bad.append(f"大类编号重复：{gid}")
            else:
                group_ids.add(gid)
            subs = g.get("小类")
            if not isinstance(subs, list) or not subs:
                bad.append(f"大类「{gname or gid}」下缺少小类")
                continue
            for s in subs:
                if not isinstance(s, dict):
                    bad.append(f"大类「{gid}」下有格式错误的小类")
                    continue
                sid = str(s.get("编号") or "").strip()
                if not sid or (gid and not sid.startswith(gid)):
                    bad.append(f"小类编号「{sid}」须以大类字母 {gid} 开头")
                elif sid in sub_ids:
                    bad.append(f"小类编号重复：{sid}")
                else:
                    sub_ids.add(sid)
                if not str(s.get("名称") or "").strip() or not str(s.get("说明") or "").strip():
                    bad.append(f"小类「{sid}」缺少名称或说明")
                est = s.get("预计词数")
                if not isinstance(est, int) or est < 3:
                    bad.append(f"小类「{sid}」预计词数应为 >=3 的整数（少于 3 个须合并）")
        if not (1 <= len(sub_ids) <= 25):
            bad.append(f"小类总数不能超过 25 个（当前 {len(sub_ids)} 个）")

    # 锚点词 12-20 个
    anchors = d.get("锚点词")
    if not isinstance(anchors, list) or not (12 <= len(anchors) <= 20):
        bad.append(f"「锚点词」必须为 12–20 个（当前 {len(anchors) if isinstance(anchors, list) else 0} 个）")
    else:
        anchor_names: set[str] = set()
        says_list: list[tuple[str, str]] = []
        for idx, t in enumerate(anchors, 1):
            if not isinstance(t, dict):
                bad.append(f"锚点词第 {idx} 条格式不对")
                continue
            name = str(t.get("名称") or "").strip()
            if not name:
                bad.append(f"锚点词第 {idx} 条缺少名称")
            elif name in anchor_names:
                bad.append(f"锚点词重名：{name}")
            else:
                anchor_names.add(name)
            sub = str(t.get("小类") or "").strip()
            if sub_ids and sub not in sub_ids:
                bad.append(f"锚点词「{name or idx}」的小类「{sub}」不在已定义小类中")
            dv = t.get("维度取值")
            if not isinstance(dv, dict) or not dv:
                bad.append(f"锚点词「{name or idx}」缺少「维度取值」")
            elif dim_names and (odd := set(dv) - dim_names):
                bad.append(f"锚点词「{name or idx}」使用了未定义维度：{'、'.join(sorted(odd))}")
            plain = t.get("大白话说法")
            if not isinstance(plain, list) or not [x for x in plain if str(x).strip()]:
                bad.append(f"锚点词「{name or idx}」缺少「大白话说法」")
            say = str(t.get("一句话") or "").strip()
            if not say or len(say) > 60:
                bad.append(f"锚点词「{name or idx}」的一句话必填且 <=60 字")
            else:
                for prev_name, prev_say in says_list:
                    if SequenceMatcher(None, say, prev_say).ratio() > 0.85:
                        bad.append(f"锚点词「{name}」与「{prev_name}」的一句话几乎相同，疑似换名重复")
                says_list.append((name, say))
            signs = t.get("可辨认的特征")
            if not isinstance(signs, list) or not (3 <= len(signs) <= 5):
                bad.append(f"锚点词「{name or idx}」的「可辨认的特征」必须为 3–5 条")
            else:
                for s_idx, sg in enumerate(signs, 1):
                    sgt = str(sg or "").strip()
                    if not sgt or len(sgt) > 25:
                        bad.append(f"锚点词「{name or idx}」第 {s_idx} 条特征为空或超过 25 字")
            near = t.get("容易混")
            if not isinstance(near, list) or not near:
                bad.append(f"锚点词「{name or idx}」缺少「容易混」对照")
            else:
                for n in near:
                    if not isinstance(n, dict) or not str(n.get("词") or "").strip() or len(str(n.get("差在哪") or "").strip()) < 6:
                        bad.append(f"锚点词「{name or idx}」的「容易混」须写清词名和差在哪（>=6 字）")
            if count_vars(t.get("通用提示词")) < 2:
                bad.append(f"锚点词「{name or idx}」的「通用提示词」至少需要 2 个【变量】")
            srcs = t.get("来源")
            if not isinstance(srcs, list) or len(srcs) < 2:
                bad.append(f"锚点词「{name or idx}」至少需要 2 个不同网站的来源")
            else:
                hosts: set[str] = set()
                for s in srcs:
                    h = _url_host(s.get("链接") if isinstance(s, dict) else "")
                    says = str((s or {}).get("它怎么说") or "").strip() if isinstance(s, dict) else ""
                    if not h or len(says) < 6:
                        bad.append(f"锚点词「{name or idx}」存在不合法来源或「它怎么说」过短")
                    else:
                        hosts.add(h)
                if len(hosts) < 2:
                    bad.append(f"锚点词「{name or idx}」的来源域名不足 2 个不同网站")

    # 试放条目编号合法
    known_ids = _all_known_ids(root)
    trials = d.get("试放")
    if not isinstance(trials, list):
        bad.append("「试放」必须是列表")
    else:
        for idx, tr in enumerate(trials, 1):
            if not isinstance(tr, dict):
                bad.append(f"试放第 {idx} 条格式不对")
                continue
            aid = str(tr.get("编号") or "").strip()
            if not aid or aid not in known_ids:
                bad.append(f"试放第 {idx} 条编号不在仓库中：{aid or '空'}")
            put = str(tr.get("放到") or "").strip()
            if not tr.get("拿不准") and sub_ids and put not in sub_ids:
                bad.append(f"试放「{aid}」放到了不存在的小类：{put}")
            if not str(tr.get("凭什么") or "").strip():
                bad.append(f"试放「{aid}」缺少「凭什么」")

    sample = d.get("样例形式")
    if not isinstance(sample, dict) or not all(str(sample.get(k) or "").strip() for k in ("主要用什么", "统一题目", "怎么算证明了")):
        bad.append("「样例形式」须包含 主要用什么、统一题目、怎么算证明了")

    return {"kind": "research", "task": tid, "field": fid, "ok": not bad, "bad": bad, "warn": warn, "data": d}


def _next_wid(root: Path) -> int:
    """获取当前全库最大的 Wxxxx 序号，保证新领域锚点词编号全局唯一。"""
    mx = 0
    folder = atlas.folder(root)
    if folder.is_dir():
        for f in folder.glob("[0-9][0-9].json"):
            d = lib.read_json(f, {}) or {}
            for t in d.get("terms") or []:
                m = re.fullmatch(r"W(\d{4,})", str(t.get("id") or ""))
                if m:
                    mx = max(mx, int(m[1]))
    return mx + 1


def import_research(root: Path, folder: Path, *, field_id: str = "", task_id: str = "") -> dict[str, Any]:
    """导入校验通过的 Fxx-1 领域研究：生成 library/atlas/<field>.json 与冻结 asks-<field>.json。"""
    res = scan_research(root, folder, field_id=field_id, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"领域研究校验未通过：{'；'.join(res['bad'])}")
    fid = res["field"]
    if not re.fullmatch(r"\d{2}", fid):
        raise LookError("INVALID_FIELD", f"请指定两位领域编号 --field（当前：{fid or '空'}）")
    tid = res["task"] or f"F{fid}-1"
    d = res["data"]
    key = f"{tid}/{fid}"
    digest = _digest(d)

    led = load_ledger(root)
    if old := led["items"].get(key):
        if old.get("digest") == digest:
            return {"task": tid, "key": key, "done": True, "same": True, "field": fid, "why": "与已导入内容一致，已跳过"}
        raise LookError("ALREADY_IMPORTED", f"{key} 已导入过不同版本，请先 rollback 再导入新版", 409)

    atlas_rel = f"library/atlas/{fid}.json"
    asks_rel = f"library/atlas/asks-{fid}.json"
    existing_atlas = Path(root) / atlas_rel
    existing_asks = Path(root) / asks_rel

    def _do() -> dict[str, Any]:
        # 构造领域专属 axes（维度字典）
        axes: dict[str, dict[str, Any]] = {}
        name_to_key: dict[str, str] = {}
        for idx, dm in enumerate(d["维度"], 1):
            akey = f"dim{idx}"
            name_to_key[dm["名称"].strip()] = akey
            axes[akey] = {
                "name": dm["名称"].strip(),
                "ask": dm["回答什么问题"].strip(),
                "one": dm["可选"].strip() == "一个",
                "values": [str(v).strip() for v in dm["取值"] if str(v).strip()],
                "conflicts": str(dm.get("和谁会打架") or "").strip(),
            }
        groups = [{"id": g["编号"].strip(), "name": g["名称"].strip()} for g in d["大类"]]
        subs = [
            {"id": s["编号"].strip(), "name": s["名称"].strip(), "say": s["说明"].strip(), "est": s["预计词数"]}
            for g in d["大类"] for s in g["小类"]
        ]
        # 分配唯一 W 编号
        start_num = _next_wid(root)
        terms = []
        for offset, t in enumerate(d["锚点词"]):
            wid = f"W{start_num + offset:04d}"
            first_dim = next(iter(t["维度取值"]))
            terms.append({
                "id": wid,
                "name": t["名称"].strip(),
                **({"en": t["英文名"].strip()} if str(t.get("英文名") or "").strip() else {}),
                "sub": t["小类"].strip(),
                "axis": name_to_key[first_dim],
                "dimValues": {
                    name_to_key[k]: ([str(x).strip() for x in v if str(x).strip()] if isinstance(v, list) else str(v).strip())
                    for k, v in t["维度取值"].items() if k in name_to_key
                },
                "state": "own",
                "rev": 1,
                "say": t["一句话"].strip(),
                "signs": [str(x).strip() for x in t["可辨认的特征"]],
                "aliases": [str(x).strip() for x in (t.get("别名") or []) if str(x).strip()],
                "plain": [str(x).strip() for x in t["大白话说法"] if str(x).strip()],
                "near": [{"name": n["词"].strip(), "diff": n["差在哪"].strip()} for n in t["容易混"]],
                "when": str(t.get("什么时候用") or "").strip(),
                "avoid": str(t.get("什么时候别用") or "").strip(),
                "params": t.get("可以调的") or [],
                "prompt": t["通用提示词"].strip(),
                "sources": [{"title": str(s.get("标题") or "").strip(), "url": str(s.get("链接") or "").strip(), "says": str(s.get("它怎么说") or "").strip()} for s in t["来源"]],
                "sourceKey": key,
            })

        atlas_doc = {
            "v": 1,
            "field": fid,
            "name": d["领域"].strip(),
            "say": d["一句话"].strip(),
            "source": tid,
            "axes": axes,
            "groups": groups,
            "subs": subs,
            "boundaries": d["边界"],
            "sample": d["样例形式"],
            "terms": terms,
        }
        # 若文件已存在则禁止静默覆写非本任务生成的文件
        if existing_atlas.is_file():
            prev = lib.read_json(existing_atlas, {}) or {}
            if prev.get("source") != tid:
                raise LookError("CONFLICT", f"{atlas_rel} 已存在且来源不是 {tid}，拒绝覆盖", 409)
        head = json.dumps({k: v for k, v in atlas_doc.items() if k != "terms"}, ensure_ascii=False, indent=1)[:-2]
        text = head + ',\n "terms": [\n' + ",\n".join("  " + json.dumps(t, ensure_ascii=False) for t in terms) + "\n ]\n}\n"
        _atomic_write_text(existing_atlas, text)

        # 冻结盲测题库：若尚未冻结则写入，已有则保留原冻结题不覆盖
        asks_written = False
        if not existing_asks.is_file():
            asks_doc = {
                "note": f"领域 {fid}（{d['领域']}）20 句大白话盲测题，在 F-2 考据前由 {tid} 冻结，之后不照结果改题。目标 Top-5 命中 >=16/20。",
                "field": fid,
                "task": tid,
                "frozenAt": lib.now()[:10],
                "items": [{"say": a["问"].strip(), "want": [a["该找到"].strip()]} for a in d["大白话问法"]],
            }
            _atomic_write_text(existing_asks, json.dumps(asks_doc, ensure_ascii=False, indent=1) + "\n")
            asks_written = True
        return {"terms": len(terms), "asksFrozen": asks_written}

    with lib.lock(root):
        meta, files = _track_write(root, tid, [atlas_rel, asks_rel], _do)
        led["items"][key] = {"task": tid, "kind": "research", "field": fid, "digest": digest, "files": files, "at": lib.now()}
        led["tasks"][tid] = {"state": "accepted", "kind": "research", "at": lib.now()}
        _save_ledger(root, led)
    return {"task": tid, "key": key, "done": True, "same": False, "field": fid, **meta}


# ---------------------------------------------------------------- 1B. Fxx-2 补全核心词条（词条.json）

TERMS_STATE_MAP = {"独立": "own", "变体": "variant", "别名": "alias"}


def scan_terms(root: Path, folder: Path, *, field_id: str = "", task_id: str = "") -> dict[str, Any]:
    """校验 Fxx-2 补全核心词条（词条.json + 完成.txt）。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "词条.json")
    if err or d is None:
        bad.append(err or "无法读取 词条.json")
        return {"kind": "terms", "task": task_id, "field": field_id, "ok": False, "bad": bad, "warn": warn, "data": None}

    fid = field_id or _infer_field(folder, task_id, d)
    tid = task_id or str(d.get("任务") or (f"F{fid}-2" if fid else "")).strip()

    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    if not re.fullmatch(r"\d{2}", fid):
        bad.append(f"无法识别两位领域编号，请通过 --field 指定（当前：{fid or '空'}）")
        return {"kind": "terms", "task": tid, "field": fid, "ok": False, "bad": bad, "warn": warn, "data": d}

    atlas_doc = atlas.load(root, fid)
    if not atlas_doc or not atlas_doc.get("subs"):
        bad.append(f"领域 {fid} 的 library/atlas/{fid}.json 尚不存在，请先完成并导入 F{fid}-1")
        return {"kind": "terms", "task": tid, "field": fid, "ok": False, "bad": bad, "warn": warn, "data": d}

    rows = d.get("词条")
    if not isinstance(rows, list) or not rows:
        bad.append("词条.json 里缺少非空「词条」列表")
        return {"kind": "terms", "task": tid, "field": fid, "ok": False, "bad": bad, "warn": warn, "data": d}

    valid_subs = {s["id"] for s in atlas_doc.get("subs") or [] if s.get("id")}
    ax_map = atlas.axes_of(root, fid)
    valid_dims = {a["name"]: {str(v) for v in (a.get("values") or [])} for a in ax_map.values()}
    existing_names = {t["name"] for t in atlas_doc.get("terms") or [] if t.get("name")}
    batch_own_names = {
        str(r.get("名称") or "").strip()
        for r in rows
        if isinstance(r, dict) and str(r.get("结论") or "独立").strip() == "独立" and str(r.get("名称") or "").strip()
    }
    seen_names: set[str] = set()
    says_list: list[tuple[str, str]] = []

    for idx, t in enumerate(rows, 1):
        if not isinstance(t, dict):
            bad.append(f"词条第 {idx} 条格式不对")
            continue
        name = str(t.get("名称") or "").strip()
        if not name:
            bad.append(f"词条第 {idx} 条缺少名称")
        elif name in existing_names:
            bad.append(f"词条「{name}」与领域 {fid} 已有词表重名")
        elif name in seen_names:
            bad.append(f"词条「{name}」在本批交付内重复")
        else:
            seen_names.add(name)

        verdict = str(t.get("结论") or "独立").strip()
        if verdict not in TERMS_STATE_MAP:
            bad.append(f"词条「{name or idx}」的结论只能是 独立 / 变体 / 别名（收到：{verdict}）")

        sub = str(t.get("小类") or "").strip()
        if sub not in valid_subs:
            bad.append(f"词条「{name or idx}」的小类「{sub}」不在领域 {fid} 已确认小类中")

        dv = t.get("维度取值")
        if not isinstance(dv, dict) or not dv:
            bad.append(f"词条「{name or idx}」缺少「维度取值」")
        else:
            for dk, val in dv.items():
                if dk not in valid_dims:
                    bad.append(f"词条「{name or idx}」使用了未定义维度「{dk}」")
                elif valid_dims[dk]:
                    vals = val if isinstance(val, list) else [val]
                    if not vals or any(str(v) not in valid_dims[dk] for v in vals):
                        bad.append(f"词条「{name or idx}」维度「{dk}」取值非法：{val}")

        plain = t.get("大白话说法")
        if not isinstance(plain, list) or not [x for x in plain if str(x).strip()]:
            bad.append(f"词条「{name or idx}」缺少「大白话说法」")

        if verdict in ("变体", "别名"):
            to_name = str(t.get("归到") or "").strip()
            if not to_name or to_name == name or to_name not in (existing_names | batch_own_names):
                bad.append(f"词条「{name or idx}」为{verdict}，须在「归到」写明已存在的本名词条")
            if len(str(t.get("理由") or "").strip()) < 8:
                bad.append(f"词条「{name or idx}」为{verdict}，须写明理由（>=8 字）")

        if verdict == "别名":
            srcs = t.get("来源")
            if not isinstance(srcs, list) or not srcs:
                bad.append(f"别名词条「{name or idx}」至少需要 1 个合法来源")
            else:
                hosts = {
                    _url_host(s.get("链接"))
                    for s in srcs
                    if isinstance(s, dict) and _url_host(s.get("链接")) and len(str(s.get("它怎么说") or "").strip()) >= 6
                }
                if not hosts:
                    bad.append(f"别名词条「{name or idx}」缺少合法链接或「它怎么说」过短")
            continue

        say = str(t.get("一句话") or "").strip()
        if not say or len(say) > 60:
            bad.append(f"词条「{name or idx}」的一句话必填且 <=60 字")
        else:
            for prev_name, prev_say in says_list:
                if SequenceMatcher(None, say, prev_say).ratio() > 0.85:
                    bad.append(f"词条「{name}」与「{prev_name}」的一句话几乎相同，疑似换名重复")
            says_list.append((name, say))

        signs = t.get("可辨认的特征")
        if not isinstance(signs, list) or not (3 <= len(signs) <= 5):
            bad.append(f"词条「{name or idx}」的「可辨认的特征」必须为 3–5 条")
        else:
            for s_idx, sg in enumerate(signs, 1):
                sgt = str(sg or "").strip()
                if not sgt or len(sgt) > 25:
                    bad.append(f"词条「{name or idx}」第 {s_idx} 条特征为空或超过 25 字")

        near = t.get("容易混")
        if not isinstance(near, list) or not near:
            bad.append(f"词条「{name or idx}」缺少「容易混」对照")
        else:
            for n in near:
                if not isinstance(n, dict) or not str(n.get("词") or "").strip() or len(str(n.get("差在哪") or "").strip()) < 6:
                    bad.append(f"词条「{name or idx}」的「容易混」须写清词名和差在哪（>=6 字）")

        if count_vars(t.get("通用提示词")) < 2:
            bad.append(f"词条「{name or idx}」的「通用提示词」至少需要 2 个【变量】")

        srcs = t.get("来源")
        if not isinstance(srcs, list) or len(srcs) < 2:
            bad.append(f"词条「{name or idx}」至少需要 2 个不同网站的来源")
        else:
            hosts: set[str] = set()
            for s in srcs:
                h = _url_host(s.get("链接") if isinstance(s, dict) else "")
                says = str((s or {}).get("它怎么说") or "").strip() if isinstance(s, dict) else ""
                if not h or len(says) < 6:
                    bad.append(f"词条「{name or idx}」存在不合法来源或「它怎么说」过短")
                else:
                    hosts.add(h)
            if len(hosts) < 2:
                bad.append(f"词条「{name or idx}」的来源域名不足 2 个不同网站")

    return {"kind": "terms", "task": tid, "field": fid, "ok": not bad, "bad": bad, "warn": warn, "data": d}


def import_terms(root: Path, folder: Path, *, field_id: str = "", task_id: str = "") -> dict[str, Any]:
    """导入 Fxx-2 补全核心词条：顺序分配全局唯一 Wxxxx，幂等追加写入 library/atlas/<field>.json 并支持 rollback。"""
    # 先快速检查是否幂等（已导入后再次 scan 会触发重名，故在 scan 前先按原始 JSON 判幂等）
    d_peek, err_peek = _read_json_file(folder, "词条.json")
    fid_peek = field_id or _infer_field(folder, task_id, d_peek)
    tid_peek = task_id or str((d_peek or {}).get("任务") or (f"F{fid_peek}-2" if fid_peek else "")).strip()
    key_peek = f"{tid_peek}/{fid_peek}"
    led = load_ledger(root)
    if d_peek is not None and not err_peek and (old := led["items"].get(key_peek)):
        if old.get("digest") == _digest(d_peek):
            return {"task": tid_peek, "key": key_peek, "done": True, "same": True, "field": fid_peek, "why": "与已导入内容一致，已跳过"}
        raise LookError("ALREADY_IMPORTED", f"{key_peek} 已导入过不同版本，请先 rollback 再导入新版", 409)

    res = scan_terms(root, folder, field_id=field_id, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"词条校验未通过：{'；'.join(res['bad'])}")
    fid = res["field"]
    tid = res["task"] or f"F{fid}-2"
    d = res["data"]
    key = f"{tid}/{fid}"
    digest = _digest(d)
    atlas_rel = f"library/atlas/{fid}.json"
    atlas_path = Path(root) / atlas_rel

    def _do() -> int:
        cur = json.loads(atlas_path.read_text("utf-8"))
        ax_map = atlas.axes_of(root, fid)
        name_to_key = {a["name"]: k for k, a in ax_map.items()}
        name_to_wid = {t["name"]: t["id"] for t in cur.get("terms") or [] if t.get("name") and t.get("id")}
        start_num = _next_wid(root)

        # 第一遍预分配 ID，确保同批内变体/别名也能指向同批新建独立词
        new_ids: list[str] = []
        for offset, t in enumerate(d["词条"]):
            wid = f"W{start_num + offset:04d}"
            new_ids.append(wid)
            name_to_wid[t["名称"].strip()] = wid

        added_terms = []
        for wid, t in zip(new_ids, d["词条"]):
            verdict = str(t.get("结论") or "独立").strip()
            state = TERMS_STATE_MAP[verdict]
            dv_raw = t["维度取值"]
            first_dim = next(iter(dv_raw))
            term_obj: dict[str, Any] = {
                "id": wid,
                "name": t["名称"].strip(),
                **({"en": t["英文名"].strip()} if str(t.get("英文名") or "").strip() else {}),
                "sub": t["小类"].strip(),
                "axis": name_to_key[first_dim],
                "dimValues": {
                    name_to_key[k]: ([str(x).strip() for x in v] if isinstance(v, list) else str(v).strip())
                    for k, v in dv_raw.items() if k in name_to_key
                },
                "state": state,
                "rev": 1,
                "aliases": [str(x).strip() for x in (t.get("别名") or []) if str(x).strip()],
                "plain": [str(x).strip() for x in t["大白话说法"] if str(x).strip()],
                "sources": [
                    {"title": str(s.get("标题") or "").strip(), "url": str(s.get("链接") or "").strip(), "says": str(s.get("它怎么说") or "").strip()}
                    for s in (t.get("来源") or [])
                ],
                "sourceKey": key,
            }
            if state in ("own", "variant"):
                term_obj |= {
                    "say": t["一句话"].strip(),
                    "signs": [str(x).strip() for x in t["可辨认的特征"]],
                    "near": [
                        {
                            **({"id": name_to_wid[n["词"].strip()]} if n["词"].strip() in name_to_wid else {}),
                            "name": n["词"].strip(),
                            "diff": n["差在哪"].strip(),
                        }
                        for n in t["容易混"]
                    ],
                    "when": str(t.get("什么时候用") or "").strip(),
                    "avoid": str(t.get("什么时候别用") or "").strip(),
                    "params": t.get("可以调的") or [],
                    "prompt": t["通用提示词"].strip(),
                }
            if state in ("variant", "alias"):
                to_name = str(t.get("归到") or "").strip()
                term_obj["to"] = name_to_wid[to_name]
                term_obj["why"] = str(t.get("理由") or "").strip()
            added_terms.append(term_obj)

        all_terms = [*(cur.get("terms") or []), *added_terms]
        head = json.dumps({k: v for k, v in cur.items() if k != "terms"}, ensure_ascii=False, indent=1)[:-2]
        text = head + ',\n "terms": [\n' + ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in all_terms) + "\n ]\n}\n"
        _atomic_write_text(atlas_path, text)
        return len(added_terms)

    with lib.lock(root):
        added, files = _track_write(root, tid, [atlas_rel], _do)
        led["items"][key] = {"task": tid, "kind": "terms", "field": fid, "digest": digest, "files": files, "at": lib.now()}
        led["tasks"][tid] = {"state": "accepted", "kind": "terms", "at": lib.now()}
        _save_ledger(root, led)
    return {"task": tid, "key": key, "done": True, "same": False, "field": fid, "added": added}


# ---------------------------------------------------------------- 2. Fxx-3 重新归类与双模型对账

def _load_field_schema(root: Path, field_id: str) -> tuple[set[str], dict[str, set[str]]]:
    """加载某领域已确认的小类集合与维度取值字典。"""
    if not field_id:
        return set(), {}
    d = atlas.load(root, field_id)
    if not d:
        return set(), {}
    subs = {s["id"] for s in d.get("subs") or [] if s.get("id")}
    dims: dict[str, set[str]] = {}
    if isinstance(d.get("axes"), dict):
        for a in d["axes"].values():
            dims[a["name"]] = {str(v) for v in (a.get("values") or [])}
    elif field_id == "01":
        for a in atlas.AXES.values():
            dims[a["name"]] = set()
    return subs, dims


def scan_classify(
    root: Path,
    folder: Path,
    *,
    field_id: str = "",
    task_id: str = "",
    expected_ids: set[str] | None = None,
    valid_subs: set[str] | None = None,
    valid_dims: dict[str, set[str]] | None = None,
) -> dict[str, Any]:
    """校验单份 Fxx-3 重新归类（归类.json），强制检查 ID 集合 100% 守恒。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "归类.json")
    if err or d is None:
        bad.append(err or "无法读取 归类.json")
        return {"kind": "classify", "task": task_id, "field": field_id, "ok": False, "bad": bad, "warn": warn, "data": None}

    fid = field_id or _infer_field(folder, task_id, d)
    tid = task_id or str(d.get("任务") or (f"F{fid}-3" if fid else "")).strip()

    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("归类")
    if not isinstance(rows, list) or not rows:
        bad.append("「归类」必须是非空列表")
        return {"kind": "classify", "task": tid, "field": fid, "ok": False, "bad": bad, "warn": warn, "data": d}

    schema_subs, schema_dims = _load_field_schema(root, fid)
    subs = valid_subs if valid_subs is not None else schema_subs
    dims = valid_dims if valid_dims is not None else schema_dims
    expect = expected_ids if expected_ids is not None else (_field_existing_ids(root, fid) if fid else None)

    seen_ids: list[str] = []
    by_id: dict[str, dict[str, Any]] = {}
    for idx, r in enumerate(rows, 1):
        if not isinstance(r, dict):
            bad.append(f"归类第 {idx} 条格式不对")
            continue
        aid = str(r.get("编号") or "").strip()
        if not aid:
            bad.append(f"归类第 {idx} 条缺少「编号」")
            continue
        seen_ids.append(aid)
        if aid in by_id:
            bad.append(f"编号重复：{aid}")
        by_id[aid] = r

        main_pos = str(r.get("主位置") or "").strip()
        uncertain = bool(r.get("拿不准"))
        if not main_pos:
            bad.append(f"{aid} 缺少「主位置」")
        elif subs and main_pos not in subs and not uncertain:
            bad.append(f"{aid} 的主位置「{main_pos}」不在已确认小类中")

        also = r.get("也算")
        if also is None:
            also = []
        if not isinstance(also, list) or len(also) > 2:
            bad.append(f"{aid} 的「也算」最多 2 个")
        else:
            for a in also:
                s = str(a or "").strip()
                if not s:
                    bad.append(f"{aid} 的「也算」包含空项")
                elif s == main_pos:
                    bad.append(f"{aid} 的「也算」不能与主位置重复")
                elif subs and s not in subs:
                    bad.append(f"{aid} 的「也算」小类「{s}」不在已确认小类中")

        dv = r.get("维度取值")
        if not isinstance(dv, dict):
            bad.append(f"{aid} 缺少「维度取值」字典")
        elif dims:
            for dk, val in dv.items():
                if dk not in dims:
                    bad.append(f"{aid} 使用了未定义维度「{dk}」")
                elif dims[dk]:
                    vals = val if isinstance(val, list) else [val]
                    if odd := [str(v) for v in vals if str(v) not in dims[dk]]:
                        bad.append(f"{aid} 维度「{dk}」取值非法：{'、'.join(odd)}")

        why = str(r.get("凭什么") or "").strip()
        if not why:
            bad.append(f"{aid} 缺少「凭什么」")
        elif len(why) > 30:
            bad.append(f"{aid} 的「凭什么」超过 30 字（当前 {len(why)} 字）")

    # 100% ID 集合守恒校验（不丢、不增、不改号）
    if expect:
        got_set = set(seen_ids)
        missing = sorted(expect - got_set)
        extra = sorted(got_set - expect)
        if missing:
            bad.append(f"遗漏编号（{len(missing)} 条）：{'、'.join(missing[:10])}")
        if extra:
            bad.append(f"多出或篡改编号（{len(extra)} 条）：{'、'.join(extra[:10])}")

    if "方案放不下的" in d and not isinstance(d["方案放不下的"], list):
        bad.append("「方案放不下的」必须是列表")

    return {"kind": "classify", "task": tid, "field": fid, "ok": not bad, "bad": bad, "warn": warn, "data": d, "byId": by_id}


def reconcile_classify(
    root: Path,
    folder_a: Path,
    folder_b: Path,
    *,
    field_id: str = "",
    expected_ids: set[str] | None = None,
    valid_subs: set[str] | None = None,
    valid_dims: dict[str, set[str]] | None = None,
    threshold: float = 0.80,
) -> dict[str, Any]:
    """双模型独立归类对账：两份均须单份合格，计算主位置一致率（门禁 >= 80%）并生成审定报告。"""
    ra = scan_classify(root, folder_a, field_id=field_id, expected_ids=expected_ids, valid_subs=valid_subs, valid_dims=valid_dims)
    rb = scan_classify(root, folder_b, field_id=field_id, expected_ids=expected_ids, valid_subs=valid_subs, valid_dims=valid_dims)
    fid = field_id or ra["field"] or rb["field"]

    bad: list[str] = []
    if not ra["ok"]:
        bad.append(f"模型 A 交付不合格：{'；'.join(ra['bad'])}")
    if not rb["ok"]:
        bad.append(f"模型 B 交付不合格：{'；'.join(rb['bad'])}")
    if bad:
        return {"ok": False, "passed": False, "field": fid, "agreementRate": 0.0, "bad": bad, "conflicts": [], "uncertain": [], "unfit": [], "renames": [], "markdown": ""}

    map_a, map_b = ra["byId"], rb["byId"]
    ids_a, ids_b = set(map_a), set(map_b)
    if ids_a != ids_b:
        only_a = sorted(ids_a - ids_b)
        only_b = sorted(ids_b - ids_a)
        bad.append(f"两份归类编号集合不一致（仅 A 有：{only_a[:5]}；仅 B 有：{only_b[:5]}）")
        return {"ok": False, "passed": False, "field": fid, "agreementRate": 0.0, "bad": bad, "conflicts": [], "uncertain": [], "unfit": [], "renames": [], "markdown": ""}

    agreed = 0
    conflicts: list[dict[str, Any]] = []
    uncertain: list[dict[str, Any]] = []
    renames: list[dict[str, Any]] = []
    for aid in sorted(ids_a):
        a, b = map_a[aid], map_b[aid]
        if a["主位置"] == b["主位置"]:
            agreed += 1
        else:
            conflicts.append({
                "id": aid,
                "modelA": {"主位置": a["主位置"], "凭什么": a["凭什么"], "拿不准": bool(a.get("拿不准"))},
                "modelB": {"主位置": b["主位置"], "凭什么": b["凭什么"], "拿不准": bool(b.get("拿不准"))},
            })
        if a.get("拿不准") or b.get("拿不准"):
            uncertain.append({
                "id": aid,
                "a": a["主位置"], "aWhy": a["凭什么"], "aUncertain": bool(a.get("拿不准")),
                "b": b["主位置"], "bWhy": b["凭什么"], "bUncertain": bool(b.get("拿不准")),
            })
        rn_a = str(a.get("建议改名") or "").strip()
        rn_b = str(b.get("建议改名") or "").strip()
        if rn_a or rn_b:
            renames.append({"id": aid, "modelA": rn_a, "modelB": rn_b})

    unfit = [*(ra["data"].get("方案放不下的") or []), *(rb["data"].get("方案放不下的") or [])]
    total = len(ids_a)
    rate = round(agreed / total, 4) if total else 0.0
    passed = rate >= threshold
    if not passed:
        bad.append(f"双模型一致率 {rate:.1%} 低于门禁 {threshold:.0%}（一致 {agreed}/{total}），请先改分类规则再重跑")

    lines = [
        f"# 双模型归类对账报告（领域 {fid or '未知'}）",
        f"- 总条数：{total}，一致：{agreed}，分歧：{len(conflicts)}，一致率：**{rate:.1%}**（门禁 {threshold:.0%}，{'通过' if passed else '未通过，先改规则'}）",
        f"- 拿不准：{len(uncertain)} 条；方案放不下的：{len(unfit)} 条；建议改名：{len(renames)} 条",
        "",
        "## 分歧清单",
        *([f"- {c['id']}：A→`{c['modelA']['主位置']}`（{c['modelA']['凭什么']}） vs B→`{c['modelB']['主位置']}`（{c['modelB']['凭什么']}）" for c in conflicts] or ["- 无"]),
        "",
        "## 拿不准清单",
        *([f"- {u['id']}：A={u['a']}({u['aWhy']}) / B={u['b']}({u['bWhy']})" for u in uncertain] or ["- 无"]),
        "",
        "## 建议改名",
        *([f"- {r['id']}：A「{r['modelA']}」 / B「{r['modelB']}」" for r in renames] or ["- 无"]),
    ]
    return {
        "ok": True,
        "passed": passed,
        "field": fid,
        "total": total,
        "agreed": agreed,
        "agreementRate": rate,
        "threshold": threshold,
        "bad": bad,
        "conflicts": conflicts,
        "uncertain": uncertain,
        "unfit": unfit,
        "renames": renames,
        "markdown": "\n".join(lines) + "\n",
    }


def import_classify(
    root: Path,
    folder: Path,
    *,
    field_id: str = "",
    task_id: str = "",
    expected_ids: set[str] | None = None,
) -> dict[str, Any]:
    """导入审定后的归类结果至 library/atlas/classify-<field>.json（幂等 + 快照可撤回）。"""
    res = scan_classify(root, folder, field_id=field_id, expected_ids=expected_ids)
    if not res["ok"]:
        raise LookError("NOT_READY", f"归类校验未通过：{'；'.join(res['bad'])}")
    fid = res["field"]
    if not re.fullmatch(r"\d{2}", fid):
        raise LookError("INVALID_FIELD", f"请指定两位领域编号 --field（当前：{fid or '空'}）")
    tid = res["task"] or f"F{fid}-3"
    key = f"{tid}/{fid}"
    digest = _digest(res["data"])

    led = load_ledger(root)
    if old := led["items"].get(key):
        if old.get("digest") == digest:
            return {"task": tid, "key": key, "done": True, "same": True, "field": fid, "why": "与已导入内容一致，已跳过"}
        raise LookError("ALREADY_IMPORTED", f"{key} 已导入过不同版本，请先 rollback 再导入新版", 409)

    rel = f"library/atlas/classify-{fid}.json"

    def _do() -> int:
        doc = {
            "v": 1,
            "field": fid,
            "task": tid,
            "sourceKey": key,
            "at": lib.now(),
            "items": res["data"]["归类"],
            "unfit": res["data"].get("方案放不下的") or [],
        }
        _atomic_write_text(Path(root) / rel, json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
        return len(doc["items"])

    with lib.lock(root):
        count, files = _track_write(root, tid, [rel], _do)
        led["items"][key] = {"task": tid, "kind": "classify", "field": fid, "digest": digest, "files": files, "at": lib.now()}
        led["tasks"][tid] = {"state": "accepted", "kind": "classify", "at": lib.now()}
        _save_ledger(root, led)
    return {"task": tid, "key": key, "done": True, "same": False, "field": fid, "count": count}


# ---------------------------------------------------------------- 3. Fxx-5 盲测

def _frozen_asks_path(root: Path, field_id: str) -> Path:
    if field_id == "01":
        return atlas.folder(root) / "asks.json"
    return atlas.folder(root) / f"asks-{field_id}.json"


def _search_field_terms(root: Path, field_id: str, query: str, limit: int = 5) -> list[dict[str, Any]]:
    """按领域在词条中检索前 limit 条（覆盖名称、英文名、别名、大白话说法、小类名称、一句话与特征）。"""
    d = atlas.load(root, field_id)
    if not d:
        return []
    q = re.sub(r"[\s,，、。；?!？！]+", "", str(query or "").lower())
    if not q:
        return []
    sub_names = {s["id"]: str(s.get("name") or "") for s in d.get("subs") or [] if s.get("id")}
    bigrams = {q[i:i + 2] for i in range(len(q) - 1)} if len(q) >= 2 else {q}
    words = [w.lower() for w in re.split(r"[\s,，、。；?!？！]+", str(query or "").strip()) if w]
    scored: list[tuple[float, dict[str, Any]]] = []
    for t in d.get("terms") or []:
        if t.get("state") in ("alias", "moved"):
            continue
        sub_name = sub_names.get(t.get("sub") or "", "")
        names = [str(x).lower() for x in (t.get("name"), t.get("en"), *(t.get("aliases") or []), *(t.get("plain") or [])) if x]
        body = " ".join([str(t.get("say") or ""), *(str(x) for x in t.get("signs") or []), *(str(x) for x in t.get("plain") or []), sub_name]).lower()
        body_clean = re.sub(r"[\s,，、。；?!？！]+", "", body)
        score = 0.0
        for w in words:
            if any(w == n for n in names):
                score += 40
            elif any(w in n or (len(n) > 1 and n in w) for n in names):
                score += 18
            elif sub_name and (w in sub_name.lower() or sub_name.lower() in w):
                score += 12
            elif len(w) > 1 and w in body:
                score += 8
        for n in names:
            nc = re.sub(r"[\s,，、。；]+", "", n)
            if nc and (nc in q or q in nc):
                score += 24
        if sub_name:
            sc = re.sub(r"[\s,，、。；]+", "", sub_name.lower())
            if sc and (sc in q or q in sc):
                score += 10
        if body_clean:
            b_bg = {body_clean[i:i + 2] for i in range(len(body_clean) - 1)} if len(body_clean) >= 2 else {body_clean}
            score += 2.0 * len(bigrams & b_bg)
        if score > 0:
            scored.append((score, t))
    scored.sort(key=lambda r: (-r[0], r[1]["id"]))
    return [t for _, t in scored[:limit]]


def scan_blind(
    root: Path,
    folder: Path,
    *,
    field_id: str = "",
    task_id: str = "",
    answer_key: dict[int, list[str]] | None = None,
) -> dict[str, Any]:
    """校验 Fxx-5 盲测（盲测.json）：严防篡改冻结题库，并自动计算 Top-5 命中率与辨认正确率。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "盲测.json")
    if err or d is None:
        bad.append(err or "无法读取 盲测.json")
        return {"kind": "blind", "task": task_id, "field": field_id, "ok": False, "bad": bad, "warn": warn, "data": None}

    fid = field_id or _infer_field(folder, task_id, d)
    tid = task_id or str(d.get("任务") or (f"F{fid}-5" if fid else "")).strip()

    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    # 甲组：出题 20 句 + 冻结题库一致性校验
    prompts = d.get("出题")
    if not isinstance(prompts, list) or len(prompts) != 20:
        bad.append(f"甲组「出题」必须恰好 20 题（当前 {len(prompts) if isinstance(prompts, list) else 0} 题）")
    else:
        for idx, p in enumerate(prompts, 1):
            if not isinstance(p, dict) or not str(p.get("问") or "").strip() or not str(p.get("期待") or "").strip():
                bad.append(f"出题第 {idx} 题缺少「问」或「期待」")

    frozen_path = _frozen_asks_path(root, fid) if fid else None
    frozen_doc = lib.read_json(frozen_path, {}) if frozen_path and frozen_path.is_file() else {}
    frozen_items = frozen_doc.get("items") or []
    if frozen_items and isinstance(prompts, list):
        frozen_qs = [str(x.get("say") or "").strip() for x in frozen_items]
        got_qs = [str((x or {}).get("问") or "").strip() for x in prompts if isinstance(x, dict)]
        if Counter(got_qs) != Counter(frozen_qs):
            diff_missing = [q for q in frozen_qs if q not in got_qs]
            diff_added = [q for q in got_qs if q not in frozen_qs]
            bad.append(
                f"盲测题目与冻结题库 {frozen_path.name} 不一致，严禁改题凑分"
                f"（缺失 {len(diff_missing)} 题，新增/篡改 {len(diff_added)} 题）"
            )

    # 乙组：辨认 10 组
    checks = d.get("辨认")
    if not isinstance(checks, list) or len(checks) != 10:
        bad.append(f"乙组「辨认」必须恰好 10 组（当前 {len(checks) if isinstance(checks, list) else 0} 组）")
    else:
        seen_groups: set[int] = set()
        for idx, c in enumerate(checks, 1):
            if not isinstance(c, dict):
                bad.append(f"辨认第 {idx} 组格式不对")
                continue
            gno = c.get("组")
            if not isinstance(gno, int) or not (1 <= gno <= 10) or gno in seen_groups:
                bad.append(f"辨认组号不合法或重复：{gno}")
            else:
                seen_groups.add(gno)
            ans = c.get("答案")
            if not isinstance(ans, list) or len(ans) != 2 or not all(str(x or "").strip() for x in ans):
                bad.append(f"辨认第 {gno or idx} 组「答案」必须为 2 个非空名称")
            if not str(c.get("凭什么") or "").strip():
                bad.append(f"辨认第 {gno or idx} 组缺少「凭什么」")
            if not isinstance(c.get("猜的"), bool):
                bad.append(f"辨认第 {gno or idx} 组「猜的」必须是布尔值 true/false")

    # 自动跑分
    top5_hits = 0
    top5_total = 0
    top5_detail: list[dict[str, Any]] = []
    if fid and (atlas_doc := atlas.load(root, fid)) and isinstance(prompts, list) and len(prompts) == 20:
        sub_names = {s["id"]: str(s.get("name") or "") for s in atlas_doc.get("subs") or [] if s.get("id")}
        want_by_q = {str(x.get("say") or "").strip(): [str(w).strip() for w in (x.get("want") or [])] for x in frozen_items}
        for p in prompts:
            if not isinstance(p, dict):
                continue
            q = str(p.get("问") or "").strip()
            expected = want_by_q.get(q) or [str(p.get("期待") or "").strip()]
            top5 = _search_field_terms(root, fid, q, limit=5)
            hit = any(
                t["id"] in expected
                or t["name"] in expected
                or (t.get("sub") in expected)
                or (sub_names.get(t.get("sub") or "") in expected)
                or any(
                    w in t["name"] or t["name"] in w
                    or (t.get("sub") and w == t["sub"])
                    or (sub_names.get(t.get("sub") or "") and (w in sub_names[t["sub"]] or sub_names[t["sub"]] in w))
                    for w in expected if w
                )
                for t in top5
            )
            top5_total += 1
            top5_hits += int(hit)
            top5_detail.append({"say": q, "want": expected, "top5": [f"{t['id']}:{t['name']}" for t in top5], "hit": hit})

    dis_hits: int | None = None
    dis_guessed = 0
    if answer_key and isinstance(checks, list) and len(checks) == 10:
        dis_hits = 0
        for c in checks:
            if not isinstance(c, dict):
                continue
            gno = c.get("组")
            want = answer_key.get(gno)
            got = [str(x).strip() for x in (c.get("答案") or [])]
            if want and got == [str(x).strip() for x in want]:
                dis_hits += 1
                if c.get("猜的"):
                    dis_guessed += 1

    scores = {
        "top5Hits": top5_hits,
        "top5Total": top5_total,
        "top5Pass": top5_hits >= 16 if top5_total == 20 else None,
        "discriminateHits": dis_hits,
        "discriminateTotal": 10 if dis_hits is not None else 0,
        "discriminatePass": dis_hits >= 8 if dis_hits is not None else None,
        "guessedRight": dis_guessed,
        "top5Detail": top5_detail,
    }
    return {"kind": "blind", "task": tid, "field": fid, "ok": not bad, "bad": bad, "warn": warn, "data": d, "scores": scores}


def import_blind(
    root: Path,
    folder: Path,
    *,
    field_id: str = "",
    task_id: str = "",
    answer_key: dict[int, list[str]] | None = None,
) -> dict[str, Any]:
    """导入盲测记录与自动跑分结果到 library/atlas/blind-<field>.json（幂等 + 可撤回）。"""
    res = scan_blind(root, folder, field_id=field_id, task_id=task_id, answer_key=answer_key)
    if not res["ok"]:
        raise LookError("NOT_READY", f"盲测校验未通过：{'；'.join(res['bad'])}")
    fid = res["field"]
    if not re.fullmatch(r"\d{2}", fid):
        raise LookError("INVALID_FIELD", f"请指定两位领域编号 --field（当前：{fid or '空'}）")
    tid = res["task"] or f"F{fid}-5"
    key = f"{tid}/{fid}"
    digest = _digest(res["data"])

    led = load_ledger(root)
    if old := led["items"].get(key):
        if old.get("digest") == digest:
            return {"task": tid, "key": key, "done": True, "same": True, "field": fid, "scores": res["scores"], "why": "与已导入内容一致，已跳过"}
        raise LookError("ALREADY_IMPORTED", f"{key} 已导入过不同版本，请先 rollback 再导入新版", 409)

    rel = f"library/atlas/blind-{fid}.json"

    def _do() -> None:
        doc = {"v": 1, "field": fid, "task": tid, "sourceKey": key, "at": lib.now(), "scores": res["scores"], "raw": res["data"]}
        _atomic_write_text(Path(root) / rel, json.dumps(doc, ensure_ascii=False, indent=1) + "\n")

    with lib.lock(root):
        _, files = _track_write(root, tid, [rel], _do)
        led["items"][key] = {"task": tid, "kind": "blind", "field": fid, "digest": digest, "files": files, "at": lib.now()}
        led["tasks"][tid] = {"state": "accepted", "kind": "blind", "at": lib.now()}
        _save_ledger(root, led)
    return {"task": tid, "key": key, "done": True, "same": False, "field": fid, "scores": res["scores"]}


# ---------------------------------------------------------------- 4. T10 同一件事两种讲法

def scan_story(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T10 两种讲法（条目.json），严格检查字数上限、事实 100% 守恒与 >=2 个【变量】。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "story", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "story", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    seen_ids: set[str] = set()
    seen_topics: set[str] = set()
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
        elif aid in seen_ids:
            ibad.append(f"同一交付中编号重复：{aid}")
        else:
            seen_ids.add(aid)

        topic = str(row.get("题目") or "").strip()
        if not topic:
            ibad.append("缺少「题目」")
        elif len(topic) > 40:
            ibad.append(f"「题目」超过 40 字（当前 {len(topic)} 字）")
        elif topic in seen_topics:
            ibad.append(f"不同条目的题目重复：「{topic}」")
        else:
            seen_topics.add(topic)

        facts_raw = row.get("事实")
        fact_ids: list[str] = []
        facts_out: list[dict[str, str]] = []
        if not isinstance(facts_raw, list) or len(facts_raw) < 2:
            ibad.append("「事实」至少需要 2 条（建议 4–6 条）")
        else:
            for fi, f in enumerate(facts_raw, 1):
                if not isinstance(f, dict):
                    ibad.append(f"第 {fi} 条事实格式不对")
                    continue
                fid = str(f.get("id") or "").strip()
                ftext = str(f.get("内容") or "").strip()
                if not SLUG_RE.fullmatch(fid):
                    ibad.append(f"事实 id「{fid}」必须是英文小写和短横线")
                elif fid in fact_ids:
                    ibad.append(f"事实 id 重复：{fid}")
                else:
                    fact_ids.append(fid)
                if not ftext or len(ftext) > 80:
                    ibad.append(f"事实「{fid or fi}」内容必填且 <=80 字")
                else:
                    facts_out.append({"id": fid, "text": ftext})

        fact_set = set(fact_ids)
        vers_raw = row.get("讲法")
        versions_out: list[dict[str, Any]] = []
        if not isinstance(vers_raw, list) or len(vers_raw) < 2:
            ibad.append("「讲法」至少需要 2 种")
        else:
            seen_vid: set[str] = set()
            for vi, v in enumerate(vers_raw, 1):
                if not isinstance(v, dict):
                    ibad.append(f"第 {vi} 种讲法格式不对")
                    continue
                vid = str(v.get("id") or "").strip()
                vname = str(v.get("名称") or "").strip()
                vline = str(v.get("一句话") or "").strip()
                if not SLUG_RE.fullmatch(vid) or vid in seen_vid:
                    ibad.append(f"讲法 id 不合法或重复：{vid}")
                else:
                    seen_vid.add(vid)
                if not vname or len(vname) > 16:
                    ibad.append(f"讲法「{vid or vi}」名称必填且 <=16 字")
                if not vline or len(vline) > 80:
                    ibad.append(f"讲法「{vname or vi}」一句话必填且 <=80 字")

                steps = v.get("步骤")
                beats_out: list[dict[str, str]] = []
                used_facts: set[str] = set()
                if not isinstance(steps, list) or not steps:
                    ibad.append(f"讲法「{vname or vi}」缺少步骤")
                else:
                    for si, st in enumerate(steps, 1):
                        if not isinstance(st, dict):
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步格式不对")
                            continue
                        sfact = str(st.get("事实") or "").strip()
                        srole = str(st.get("作用") or "").strip()
                        ssay = str(st.get("怎么说") or "").strip()
                        if not sfact or sfact not in fact_set:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步引用了未列出的事实：{sfact or '空'}")
                        else:
                            used_facts.add(sfact)
                        if not srole or len(srole) > 20:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步「作用」必填且 <=20 字")
                        if not ssay or len(ssay) > 100:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步「怎么说」必填且 <=100 字")
                        beats_out.append({"fact": sfact, "role": srole, "say": ssay})
                    if fact_set and used_facts != fact_set:
                        miss = sorted(fact_set - used_facts)
                        ibad.append(f"讲法「{vname or vi}」与事实清单不一致，漏讲事实：{'、'.join(miss)}")
                versions_out.append({"id": vid, "title": vname, "line": vline, "beats": beats_out})

        prompt = str(row.get("通用提示词") or "").strip()
        if count_vars(prompt) < 2:
            ibad.append("「通用提示词」至少需要 2 个【变量】")

        parsed.append({
            "id": aid,
            "bad": ibad,
            "story": {"topic": topic, "facts": facts_out, "versions": versions_out},
            "generalPromptZh": prompt,
            "raw": row,
        })
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "story", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def _merge_page_fields(root: Path, aid: str, patch: dict[str, Any], source_key: str) -> tuple[dict[str, Any], list[str]]:
    """增量合并 library/pages/<aid>.json：只填补空缺字段，绝不覆盖已有非空字段。"""
    cur = dict(pages.load(root, aid) or {})
    if not cur:
        cur = {"v": 1, "id": aid}
    skipped: list[str] = []
    merged = dict(cur)
    for k, v in patch.items():
        if v is None:
            continue
        existing = merged.get(k)
        if existing and merged.get("sourceKey") != source_key:
            skipped.append(k)
            continue
        merged[k] = v
    merged["sourceKey"] = merged.get("sourceKey") or source_key
    return merged, skipped


def import_story(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """把校验通过的两种讲法增量合并写入 library/pages/<id>.json（保留既有字段不覆盖，幂等 + 可撤回）。"""
    res = scan_story(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"两种讲法校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T10"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest({"story": item["story"], "generalPromptZh": item["generalPromptZh"]})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        cur = pages.load(root, aid)
        if cur and cur.get("story") and cur.get("sourceKey") != key:
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "该条目已有非本任务写入的 story，不覆盖"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            merged, skipped = _merge_page_fields(
                root, aid,
                {"story": item["story"], "generalPromptZh": item["generalPromptZh"]},
                key,
            )
            cleaned = pages.clean(root, merged)
            cleaned["by"] = cur.get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "story", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "story", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


# ---------------------------------------------------------------- 5. M4/T06 切点与机位批量校验导入

def _resolve_media_duration(root: Path, aid: str, media_ref: str = "") -> tuple[str, float | None]:
    """解析目标条目的主视频媒体引用及其时长（秒）。"""
    if media_ref:
        info = pages._media(root, media_ref)
        return media_ref, (info.get("duration") if info else None)
    cur = pages.load(root, aid)
    if cur and cur.get("cases"):
        mref = cur["cases"][0].get("media") or ""
        info = pages._media(root, mref) if mref else None
        return mref, (info.get("duration") if info else None)
    if m := pages._media(root, f"sample:{aid}"):
        return f"sample:{aid}", m.get("duration")
    for x in media.view(root, aid):
        if x["type"] == "video" and not x["missing"]:
            ref = f"file:{aid}/{x['file']}"
            return ref, x.get("seconds")
    return "", None


def _normalize_camera_kind(raw: Any) -> str:
    s = str(raw or "").strip()
    if s in pages.CAMERAS:
        return s
    return CAMERA_ZH_MAP.get(s, "")


def scan_cut_camera(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 M4 切点（兼容 sound: null、hasAudio、cuts 多切点、na）与 T06 机位批量标注。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "cut_camera", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "cut_camera", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or row.get("id") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
            bad.append(f"第 {idx} 条：{ibad[-1]}")
            continue

        mref = str(row.get("画面") or row.get("media") or "").strip()
        resolved_ref, dur = _resolve_media_duration(root, aid, mref)
        if mref and not pages._media(root, mref):
            ibad.append(f"画面引用不存在：{mref}")
        if isinstance(row.get("片长"), (int, float)) and row["片长"] > 0:
            dur = float(row["片长"])

        cut_raw = row.get("切点") if "切点" in row else row.get("cut")
        cam_raw = row.get("机位") if "机位" in row else row.get("camera")
        if cut_raw is None and cam_raw is None:
            ibad.append("至少需要提供「切点」或「机位」之一")

        cut_out: dict[str, Any] | None = None
        if cut_raw is not None:
            if not isinstance(cut_raw, dict):
                ibad.append("切点格式必须是对象")
            else:
                ckind = str(cut_raw.get("kind") or cut_raw.get("类型") or "single").strip()
                if ckind not in ("single", "rhythm", "na"):
                    ibad.append(f"切点类型只允许 single/rhythm/na（收到：{ckind}）")
                note = str(cut_raw.get("note") or cut_raw.get("说明") or "").strip()
                if not note or len(note) > 120:
                    ibad.append("切点说明必填且 <=120 字")
                has_audio = cut_raw.get("hasAudio")
                if has_audio is not None and not isinstance(has_audio, bool):
                    ibad.append("hasAudio 必须是布尔值")

                at = cut_raw.get("at") if "at" in cut_raw else cut_raw.get("画面切点")
                sound = cut_raw.get("sound") if "sound" in cut_raw else cut_raw.get("声音切点")
                cuts_list = cut_raw.get("cuts") if "cuts" in cut_raw else cut_raw.get("多切点")

                if ckind == "na":
                    if at is not None or cuts_list or sound is not None:
                        ibad.append("标为不适用切点（na），不能同时写切点秒数（at/cuts/sound）")
                    cut_out = {
                        "kind": "na",
                        "at": None,
                        "sound": None,
                        "hasAudio": bool(has_audio) if has_audio is not None else False,
                        "note": note,
                    }
                else:
                    limit = dur if (dur is not None and dur > 0) else 1e9
                    if has_audio is False and sound is not None:
                        ibad.append("无音轨（hasAudio=false）禁止虚构声音切点 sound")
                    if sound is not None:
                        if not isinstance(sound, (int, float)) or isinstance(sound, bool) or not (0 < float(sound) < limit):
                            ibad.append(f"声音切点 sound={sound} 不合法或超出片长范围（0 < sound < {limit:g}）")

                    if ckind == "rhythm":
                        if not isinstance(cuts_list, list) or len(cuts_list) < 2:
                            ibad.append("节奏多切点（rhythm）必填 cuts 且至少需要 2 个严格递增的秒数")
                        else:
                            prev = 0.0
                            for ct in cuts_list:
                                if not isinstance(ct, (int, float)) or isinstance(ct, bool) or not (prev < float(ct) < limit):
                                    ibad.append(f"多切点 cuts={cuts_list} 须严格递增且全部在片长内（0 < t < {limit:g}）")
                                    break
                                prev = float(ct)
                        if at is None and isinstance(cuts_list, list) and cuts_list and isinstance(cuts_list[0], (int, float)) and not isinstance(cuts_list[0], bool):
                            at = cuts_list[0]
                        if not isinstance(at, (int, float)) or isinstance(at, bool) or not (0 < float(at) < limit):
                            ibad.append(f"画面切点 at={at} 不合法或超出片长范围（0 < at < {limit:g}）")
                    else:
                        if not isinstance(at, (int, float)) or isinstance(at, bool) or not (0 < float(at) < limit):
                            ibad.append(f"画面切点 at={at} 不合法或超出片长范围（0 < at < {limit:g}）")
                        if cuts_list is not None:
                            if not isinstance(cuts_list, list) or not cuts_list:
                                ibad.append("多切点 cuts 必须是非空数字列表")
                            else:
                                prev = 0.0
                                for ct in cuts_list:
                                    if not isinstance(ct, (int, float)) or isinstance(ct, bool) or not (prev < float(ct) < limit):
                                        ibad.append(f"多切点 cuts={cuts_list} 须严格递增且全部在片长内（0 < t < {limit:g}）")
                                        break
                                    prev = float(ct)

                    cut_out = {
                        "at": round(float(at), 3) if isinstance(at, (int, float)) and not isinstance(at, bool) else None,
                        "sound": round(float(sound), 3) if isinstance(sound, (int, float)) and not isinstance(sound, bool) else None,
                        "note": note,
                        **({"kind": ckind} if ckind != "single" or "kind" in cut_raw or "类型" in cut_raw else {}),
                        **({"hasAudio": has_audio} if has_audio is not None else {}),
                        **({"cuts": [round(float(x), 3) for x in cuts_list]} if isinstance(cuts_list, list) and cuts_list and not ibad else {}),
                    }

        cam_out: dict[str, Any] | None = None
        if cam_raw is not None:
            if not isinstance(cam_raw, dict):
                ibad.append("机位格式必须是对象")
            else:
                ck = _normalize_camera_kind(cam_raw.get("kind") or cam_raw.get("类型"))
                if not ck:
                    ibad.append(f"机位类型不在允许枚举中：{', '.join(pages.CAMERAS)}")
                cnote = str(cam_raw.get("note") or cam_raw.get("说明") or "").strip()
                if not cnote or len(cnote) > 120:
                    ibad.append("机位说明必填且 <=120 字")
                moving = cam_raw.get("moving") if "moving" in cam_raw else cam_raw.get("起止秒")
                cam_obj: dict[str, Any] = {"kind": ck, "note": cnote}
                if moving is not None:
                    if (
                        not isinstance(moving, list)
                        or len(moving) != 2
                        or not all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in moving)
                        or not (0 <= float(moving[0]) < float(moving[1]))
                        or (dur is not None and dur > 0 and float(moving[1]) > dur + 0.05)
                    ):
                        ibad.append(f"机位起止秒数 moving={moving} 不合法或超出片长")
                    else:
                        cam_obj["moving"] = [round(float(moving[0]), 3), round(float(moving[1]), 3)]
                cam_out = cam_obj

        parsed.append({
            "id": aid,
            "media": resolved_ref,
            "caseId": str(row.get("caseId") or row.get("案例编号") or "").strip(),
            "cut": cut_out,
            "camera": cam_out,
            "bad": ibad,
        })
        if ibad:
            bad.append(f"{aid}：{'；'.join(ibad)}")

    return {"kind": "cut_camera", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_cut_camera(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """增量合并切点与机位标注到 library/pages/<id>.json（不覆盖既有非空字段，幂等 + 可撤回）。"""
    res = scan_cut_camera(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"切点/机位校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "M4"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest({"media": item["media"], "cut": item["cut"], "camera": item["camera"]})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            cur = dict(pages.load(root, aid) or {"v": 1, "id": aid})
            skipped: list[str] = []
            if item["camera"]:
                if cur.get("camera") and cur.get("sourceKey") != key:
                    skipped.append("camera")
                else:
                    cur["camera"] = item["camera"]
            if item["cut"]:
                cases = [dict(c) for c in (cur.get("cases") or [])]
                target_case = None
                if item["caseId"]:
                    target_case = next((c for c in cases if c.get("id") == item["caseId"]), None)
                if target_case is None and cases:
                    target_case = cases[0]
                if target_case is None:
                    if not item["media"]:
                        raise LookError("NO_MEDIA", f"{aid} 缺少可挂载切点的画面引用")
                    target_case = {"id": "main", "media": item["media"], "title": lib.get(root, aid)["name"][:40], "segments": [], "traits": []}
                    cases.append(target_case)
                if target_case.get("cut") and cur.get("sourceKey") != key:
                    skipped.append("cut")
                else:
                    target_case["cut"] = item["cut"]
                cur["cases"] = cases
            cur["sourceKey"] = cur.get("sourceKey") or key
            cur["by"] = cur.get("by") or "ft-intake"
            cur["at"] = lib.now()
            cur = pages.clean(root, cur) | {"by": cur["by"], "at": cur["at"]}
            _atomic_write_text(Path(root) / rel, json.dumps(cur, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "cut_camera", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "cut_camera", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


# ---------------------------------------------------------------- 6A. kit/3 新详情文案

KIT3_KEYS = {
    "编号", "定义", "看点", "为什么有效", "适合", "不适合", "怎么做", "容易做错",
    "通用提示词", "动效提示词", "英文提示词", "在哪看到的", "有没有试过", "没做到的",
}


def scan_page(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 kit/3 新详情文案（条目.json）：新中文键名、>=2 个【变量】、无套话空话与案例混入。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "page", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "page", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []
    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        if odd := set(row) - KIT3_KEYS:
            warn.append(f"第 {idx} 条包含未定义键将被忽略：{'、'.join(sorted(odd))}")
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")

        defn = str(row.get("定义") or "").strip()
        if not defn or len(defn) > 200:
            ibad.append("「定义」必填且 <=200 字")

        traits_raw = row.get("看点")
        core_traits: list[dict[str, str]] = []
        if not isinstance(traits_raw, list) or not (3 <= len(traits_raw) <= 5):
            ibad.append("「看点」必须为 3–5 条")
        else:
            for ti, tr in enumerate(traits_raw, 1):
                if isinstance(tr, dict):
                    lb = str(tr.get("名") or tr.get("短名") or tr.get("label") or "").strip()
                    tx = str(tr.get("说明") or tr.get("text") or "").strip()
                elif isinstance(tr, str) and "：" in tr:
                    lb, tx = [x.strip() for x in tr.split("：", 1)]
                else:
                    lb, tx = "", ""
                if not lb or len(lb) > 12 or not tx or len(tx) > 80:
                    ibad.append(f"第 {ti} 条看点须含短名(<=12字)与说明(<=80字)")
                else:
                    core_traits.append({"label": lb, "text": tx})

        why = str(row.get("为什么有效") or "").strip()
        if len(why) < 8 or len(why) > 400:
            ibad.append("「为什么有效」必填（8–400 字）")

        fit = row.get("适合")
        if not isinstance(fit, list) or not (3 <= len(fit) <= 6) or any(not str(x).strip() or len(str(x).strip()) > 40 for x in fit):
            ibad.append("「适合」必须为 3–6 个具体场合（每条 <=40 字）")

        unfit_raw = row.get("不适合")
        unfit = "；".join(str(x).strip() for x in unfit_raw if str(x).strip()) if isinstance(unfit_raw, list) else str(unfit_raw or "").strip()
        if len(unfit) < 6 or len(unfit) > 120:
            ibad.append("「不适合」必填至少一种并写明后果（6–120 字）")

        how = row.get("怎么做")
        if not isinstance(how, list) or not (3 <= len(how) <= 8) or any(not str(x).strip() or len(str(x).strip()) > 200 for x in how):
            ibad.append("「怎么做」必须为 3–8 步（每步 <=200 字）")

        pitfalls = row.get("容易做错")
        if not isinstance(pitfalls, list) or not (3 <= len(pitfalls) <= 6) or any(not str(x).strip() or len(str(x).strip()) > 160 for x in pitfalls):
            ibad.append("「容易做错」必须为 3–6 条（每条 <=160 字）")

        prompt = str(row.get("通用提示词") or "").strip()
        if count_vars(prompt) < 2:
            ibad.append("「通用提示词」至少需要 2 个【变量】")

        where_seen = row.get("在哪看到的")
        seen_texts = _strings(where_seen)
        if not any(len(s.strip()) >= 4 for s in seen_texts):
            ibad.append("「在哪看到的」必填，须写明每个看点在画面的具体位置")

        patch = {
            "definition": defn,
            "coreTraits": core_traits,
            "whyItWorks": why,
            "fitTasks": [str(x).strip() for x in fit] if isinstance(fit, list) else [],
            "fitLimit": unfit,
            "howToMake": [str(x).strip() for x in how] if isinstance(how, list) else [],
            "commonPitfalls": [str(x).strip() for x in pitfalls] if isinstance(pitfalls, list) else [],
            "generalPromptZh": prompt,
            **({"generalMotionZh": str(row["动效提示词"]).strip()} if str(row.get("动效提示词") or "").strip() else {}),
            **({"generalPromptEn": str(row["英文提示词"]).strip()} if str(row.get("英文提示词") or "").strip() else {}),
        }
        parsed.append({"id": aid, "bad": ibad, "patch": patch, "raw": row})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "page", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_page(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """增量合并 kit/3 详情文案到 library/pages/<id>.json（保留既有字段不覆盖，幂等 + 可撤回）。"""
    res = scan_page(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"详情文案校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "P"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest(item["patch"])
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            cur = pages.load(root, aid)
            merged, skipped = _merge_page_fields(root, aid, item["patch"], key)
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "page", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "page", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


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


# ---------------------------------------------------------------- 6C. T02 版式对照

def scan_layout_compare(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T02 版式对照（layoutCompare）：复用 pages._layout_compare 并强制 longTitle >= 24 字。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "layout_compare", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "layout_compare", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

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
        raw_lc = row.get("layoutCompare")
        cleaned_lc = None
        if not raw_lc:
            ibad.append("缺少 layoutCompare 字段")
        else:
            try:
                cleaned_lc = pages._layout_compare(raw_lc)
                if len(cleaned_lc["content"]["longTitle"]) < 24:
                    ibad.append(f"layoutCompare.content.longTitle 长度须 >= 24 字（当前 {len(cleaned_lc['content']['longTitle'])} 字）")
            except LookError as e:
                ibad.append(f"layoutCompare 校验失败：{e.message}")
        parsed.append({"id": aid, "bad": ibad, "layoutCompare": cleaned_lc})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "layout_compare", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_layout_compare(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等写入 T02 版式对照到 library/pages/<id>.json（保留既有字段，支持快照撤回）。"""
    res = scan_layout_compare(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"版式对照校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T02"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        aid, lc = item["id"], item["layoutCompare"]
        key = f"{tid}/{aid}"
        digest = _digest({"layoutCompare": lc})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> None:
            cur = pages.load(root, aid)
            merged = {**(cur or {"v": 1, "id": aid}), "layoutCompare": lc}
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")

        with lib.lock(root):
            _, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "layout_compare", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "layout_compare", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "why": ""})
    return results


# ---------------------------------------------------------------- 6D. T05 调色观测说明（gradeNotes）

def scan_grade_notes(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T05-notes 调色观测说明：复用 pages._grade_notes 并检查文本安全。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "grade_notes", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "grade_notes", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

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
        raw_gn = row.get("gradeNotes")
        cleaned_gn = None
        if not raw_gn:
            ibad.append("缺少 gradeNotes 字段")
        else:
            try:
                cleaned_gn = pages._grade_notes(raw_gn)
            except LookError as e:
                ibad.append(f"gradeNotes 校验失败：{e.message}")
        parsed.append({"id": aid, "bad": ibad, "gradeNotes": cleaned_gn})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "grade_notes", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_grade_notes(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等增量合并 gradeNotes 到 library/pages/<id>.json（保留既有字段不覆盖，支持 rollback）。"""
    res = scan_grade_notes(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"调色观测校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T05-notes"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        aid, gn = item["id"], item["gradeNotes"]
        key = f"{tid}/{aid}"
        digest = _digest({"gradeNotes": gn})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> None:
            cur = pages.load(root, aid)
            merged = {**(cur or {"v": 1, "id": aid}), "gradeNotes": gn}
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")

        with lib.lock(root):
            _, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "grade_notes", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "grade_notes", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "why": ""})
    return results


# ---------------------------------------------------------------- 6E. T12 模板元数据（templateMeta）

def scan_template_meta(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T12-meta 模板元数据：目标须有 live 样片且 slots[].key 真实存在于 sample.params 且无重复。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "template_meta", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "template_meta", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    smp_map = lib.samples(root)
    parsed: list[dict[str, Any]] = []
    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
        sample = smp_map.get(aid)
        if aid in all_ids and not sample:
            ibad.append(f"{aid} 没有对应的 live 样片")
        raw_tm = row.get("templateMeta")
        cleaned_tm = None
        if not raw_tm:
            ibad.append("缺少 templateMeta 字段")
        else:
            try:
                cleaned_tm = pages._template_meta(raw_tm)
                if sample:
                    param_keys = {str(p.get("key") or "") for p in (sample.get("params") or [])}
                    seen_keys: set[str] = set()
                    for s in cleaned_tm["slots"]:
                        sk = s["key"]
                        if sk in seen_keys:
                            ibad.append(f"slots[].key 重复：{sk}")
                        elif sk not in param_keys:
                            ibad.append(f"slots[].key 不在样片 params 中：{sk}")
                        seen_keys.add(sk)
            except LookError as e:
                ibad.append(f"templateMeta 校验失败：{e.message}")
        parsed.append({"id": aid, "bad": ibad, "templateMeta": cleaned_tm})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "template_meta", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_template_meta(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等增量合并 templateMeta 到 library/pages/<id>.json（保留既有字段不覆盖，支持 rollback）。"""
    res = scan_template_meta(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"模板元数据校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T12-meta"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        aid, tm = item["id"], item["templateMeta"]
        key = f"{tid}/{aid}"
        digest = _digest({"templateMeta": tm})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> None:
            cur = pages.load(root, aid)
            merged = {**(cur or {"v": 1, "id": aid}), "templateMeta": tm}
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")

        with lib.lock(root):
            _, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "template_meta", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "template_meta", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "why": ""})
    return results


# ---------------------------------------------------------------- 6F. T08 真实作品（works）

def scan_works(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T08 真实作品中文交付包（对齐 T08-1/交付/条目.json），支持截图查重与 look_works.clean 校验。"""
    from tools import look_works as works
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "works", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("作品")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「作品」列表")
        return {"kind": "works", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    kind_map = {v: k for k, v in works.KINDS.items()}
    seen_map = {v: k for k, v in works.SEEN.items()}
    dim_map = {v: k for k, v in lib.DIMS.items()}
    shot_shas: dict[str, str] = {}
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 件作品格式不对")
            continue
        title = str(row.get("片名") or "").strip()
        url = str(row.get("链接") or "").strip()
        if not title:
            ibad.append("缺少片名")
        if not URL_RE.fullmatch(url):
            ibad.append(f"链接格式不合法：{url or '空'}")

        raw_kinds = row.get("类型") or []
        kinds: list[str] = []
        if not isinstance(raw_kinds, list):
            ibad.append("类型须为列表")
        else:
            for rk in raw_kinds:
                if rk in works.KINDS:
                    kinds.append(rk)
                elif rk in kind_map:
                    kinds.append(kind_map[rk])
                else:
                    ibad.append(f"不认识的作品类型：{rk}")

        seen_raw = str(row.get("怎么看的") or "").strip()
        seen = seen_raw if seen_raw in works.SEEN else seen_map.get(seen_raw, "")
        if seen_raw and not seen:
            ibad.append(f"不认识的观看方式：{seen_raw}")

        heat_rows: list[dict[str, Any]] = []
        for h in row.get("热度") or []:
            if not isinstance(h, dict):
                ibad.append("热度项须为对象")
                continue
            heat_rows.append({
                "metric": h.get("指标"),
                "value": h.get("数值"),
                "at": h.get("看到的日期") or "",
                "basis": h.get("在哪看到") or "",
                "url": url,
            })

        clips: list[dict[str, Any]] = []
        for cidx, c in enumerate(row.get("片段") or [], 1):
            if not isinstance(c, dict):
                ibad.append(f"第 {cidx} 段格式不对")
                continue
            dims: list[str] = []
            for dm in c.get("维度") or []:
                if dm in lib.DIMS:
                    dims.append(dm)
                elif dm in dim_map:
                    dims.append(dim_map[dm])
                else:
                    ibad.append(f"第 {cidx} 段维度不认识：{dm}")
            for sn in c.get("截图") or []:
                sf, serr = _safe_file(folder, str(sn), 20_000_000)
                if serr or sf is None:
                    ibad.append(serr or f"缺少截图：{sn}")
                    continue
                sha = hashlib.sha256(sf.read_bytes()).hexdigest()
                if prev := shot_shas.get(sha):
                    ibad.append(f"截图重复（{sn} 与 {prev} 字节完全一致）")
                else:
                    shot_shas[sha] = str(sn)
            clips.append({
                "from": c.get("从"),
                "to": c.get("到"),
                "title": c.get("看哪里") or "",
                "see": c.get("看到了什么") or "",
                "why": c.get("为什么好") or "",
                "how": c.get("怎么做") or "",
                "refs": list(c.get("对应编号") or []),
                "dims": dims,
            })

        work_raw: dict[str, Any] = {
            "title": title,
            "author": str(row.get("作者") or "").strip(),
            "links": [{"url": url}] if url else [],
            "kinds": kinds,
            "published": str(row.get("发布日期") or "").strip(),
            "seconds": row.get("片长秒"),
            "seen": seen,
            "access": "ok" if seen == "page" else "",
            "say": str(row.get("讲了什么") or "").strip(),
            "take": str(row.get("最值得学") or "").strip(),
            "limits": str(row.get("不足") or "").strip(),
            "tools": str(row.get("用了什么工具") or "").strip(),
            "heat": heat_rows,
            "clips": clips,
            "sourceKey": f"{tid}/{idx:02d}",
        }
        cleaned = None
        if not ibad:
            try:
                cleaned = works.clean(root, work_raw)
                old, why = works.twin(root, cleaned)
                if old:
                    warn.append(f"{title[:20]} 与既有作品 {old['id']} 重复（{why}），导入时将合并")
            except LookError as e:
                ibad.append(e.message)

        parsed.append({"id": title[:24] or f"work-{idx}", "bad": ibad, "raw": work_raw, "cleaned": cleaned, "index": idx})
        if ibad:
            bad.append(f"{title[:24] or f'第{idx}件'}：{'；'.join(ibad)}")

    return {"kind": "works", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_works(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等导入 T08 真实作品到 library/works/WK-*.json（支持快照撤回）。"""
    from tools import look_works as works
    res = scan_works(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"作品校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T08"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        idx = item["index"]
        key = f"{tid}/w{idx:02d}"
        digest = _digest(item["raw"])
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": old.get("id") or key, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": old.get("id") or key, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        def _do() -> dict[str, Any]:
            return works.save(root, item["raw"], by="ft-intake")

        with lib.lock(root):
            saved, files = _track_write(root, tid, ["library/works"], _do)
            led["items"][key] = {"task": tid, "kind": "works", "id": saved["id"], "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "works", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": saved["id"], "key": key, "done": True, "same": False, "why": ""})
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
    res = scan_sound_lab(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"声音试听台校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T09"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        aid, sl = item["id"], item["soundLab"]
        key = f"{tid}/{aid}"
        digest = _digest({"soundLab": sl})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> None:
            cur = pages.load(root, aid)
            merged = {**(cur or {"v": 1, "id": aid}), "soundLab": sl}
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")

        with lib.lock(root):
            _, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "sound_lab", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "sound_lab", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "why": ""})
    return results


# ---------------------------------------------------------------- 统一入口与 CLI

def scan(root: Path, work: Path, target: str, *, kind: str = "", field_id: str = "") -> dict[str, Any]:
    folder = locate(work, target)
    task_hint = "" if Path(target).exists() else target
    k = kind or infer_kind(folder, task_hint)
    if k not in KINDS:
        raise LookError("UNKNOWN_KIND", f"无法识别交付格式，请通过 --kind 指定（可选：{', '.join(KINDS)}）")
    if k == "research":
        return scan_research(root, folder, field_id=field_id, task_id=task_hint)
    if k == "terms":
        return scan_terms(root, folder, field_id=field_id, task_id=task_hint)
    if k == "classify":
        return scan_classify(root, folder, field_id=field_id, task_id=task_hint)
    if k == "blind":
        return scan_blind(root, folder, field_id=field_id, task_id=task_hint)
    if k == "story":
        return scan_story(root, folder, task_id=task_hint)
    if k == "cut_camera":
        return scan_cut_camera(root, folder, task_id=task_hint)
    if k == "page":
        return scan_page(root, folder, task_id=task_hint)
    if k == "layout_compare":
        return scan_layout_compare(root, folder, task_id=task_hint)
    if k == "grade_notes":
        return scan_grade_notes(root, folder, task_id=task_hint)
    if k == "template_meta":
        return scan_template_meta(root, folder, task_id=task_hint)
    if k == "works":
        return scan_works(root, folder, task_id=task_hint)
    if k == "sound_lab":
        return scan_sound_lab(root, folder, task_id=task_hint)
    return scan_asset(root, folder, task_id=task_hint)


def accept(root: Path, work: Path, target: str, *, kind: str = "", field_id: str = "") -> Any:
    folder = locate(work, target)
    task_hint = "" if Path(target).exists() else target
    k = kind or infer_kind(folder, task_hint)
    if k not in KINDS:
        raise LookError("UNKNOWN_KIND", f"无法识别交付格式，请通过 --kind 指定（可选：{', '.join(KINDS)}）")
    if k == "research":
        return import_research(root, folder, field_id=field_id, task_id=task_hint)
    if k == "terms":
        return import_terms(root, folder, field_id=field_id, task_id=task_hint)
    if k == "classify":
        return import_classify(root, folder, field_id=field_id, task_id=task_hint)
    if k == "blind":
        return import_blind(root, folder, field_id=field_id, task_id=task_hint)
    if k == "story":
        return import_story(root, folder, task_id=task_hint)
    if k == "cut_camera":
        return import_cut_camera(root, folder, task_id=task_hint)
    if k == "page":
        return import_page(root, folder, task_id=task_hint)
    if k == "layout_compare":
        return import_layout_compare(root, folder, task_id=task_hint)
    if k == "grade_notes":
        return import_grade_notes(root, folder, task_id=task_hint)
    if k == "template_meta":
        return import_template_meta(root, folder, task_id=task_hint)
    if k == "works":
        return import_works(root, folder, task_id=task_hint)
    if k == "sound_lab":
        return import_sound_lab(root, folder, task_id=task_hint)
    return import_asset(root, folder, task_id=task_hint)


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
            r = reconcile_classify(root, fa, fb, field_id=a.field, threshold=a.threshold)
            print(r["markdown"] or json.dumps(r, ensure_ascii=False, indent=2))
            return 0 if r["passed"] else 1
        r = rollback(root, a.target)
        print(json.dumps(r, ensure_ascii=False, indent=2))
        return 0 if all(x["done"] for x in r) else 1
    except LookError as e:
        print(e.message, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
