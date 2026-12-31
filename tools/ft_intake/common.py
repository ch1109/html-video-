"""F/T 校验与导入公共基础设施：常量、正则、安全防线、目录定位、台账与快照撤回。"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import (  # noqa: E402
    _cache,
    look_atlas as atlas,
    look_library as lib,
    look_media as media,
    look_pages as pages,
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
IMAGE_AXES_NAMES = {a["name"] for a in atlas.AXES.values()} | {
    "流派", "媒介", "形态", "造型语言", "技法", "气质", "地域", "时代", "视觉特性",
}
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

KINDS = (
    "research", "terms", "classify", "blind", "story", "cut_camera", "page",
    "asset", "layout_compare", "grade_notes", "template_meta", "works", "sound_lab",
)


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

        for tid in list(led["tasks"]):
            if not any(v.get("task") == tid for v in led["items"].values()):
                del led["tasks"][tid]
        _save_ledger(root, led)
    return out


# ---------------------------------------------------------------- 通用 ID 与单字段页面导入辅助

def _all_known_ids(root: Path) -> set[str]:
    ids = set(lib.all_ids(root))
    cat_file = lib.base(root) / "catalog/2.1.json"
    if cat_file.is_file():
        d = lib.read_json(cat_file, {}) or {}
        ids |= {e["id"] for e in d.get("entries") or [] if isinstance(e, dict) and e.get("id")}
    return ids


def _import_page_field_batch(
    root: Path,
    folder: Path,
    *,
    task_id: str,
    scan_fn: Callable[..., dict[str, Any]],
    default_tid: str,
    kind: str,
    field: str,
    err_prefix: str,
) -> list[dict[str, Any]]:
    """幂等增量合并单个页面字段到 library/pages/<id>.json（保留既有字段不覆盖，支持 rollback）。"""
    res = scan_fn(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"{err_prefix}：{'；'.join(res['bad'])}")
    tid = res["task"] or default_tid
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        aid, val = item["id"], item[field]
        key = f"{tid}/{aid}"
        digest = _digest({field: val})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> None:
            cur = pages.load(root, aid)
            merged = {**(cur or {"v": 1, "id": aid}), field: val}
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")

        with lib.lock(root):
            _, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": kind, "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": kind, "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "why": ""})
    return results
