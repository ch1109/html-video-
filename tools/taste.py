"""用户明确保存的偏好。独立于验收、共享风格和项目的修订状态。"""
from __future__ import annotations

import hashlib
import json
import math
import re
import uuid
from datetime import datetime
from pathlib import Path

from tools import _cache, project_meta, workbench_feedback
from tools._fingerprint import file_sha256
from tools._media import probe

CATEGORIES = ("构图", "字体", "色彩", "节奏", "转场", "声音", "叙事", "其他")
SCOPES = ("global", "style", "aspect", "project")


def aspect(cfg):
    d = cfg.get("delivery") or {}
    w, h = d.get("width"), d.get("height")
    if type(w) is not int or type(h) is not int or min(w, h) <= 0:
        return ""
    scale = math.gcd(w, h)
    return f"{w // scale}:{h // scale}"


def _path(root: Path):
    p = root.resolve() / ".workbench" / "preferences.json"
    if p.resolve() != p:
        raise ValueError("偏好文件位置异常")
    return p


def load(root: Path) -> dict:
    p = _path(root)
    raw = p.read_bytes() if p.exists() else b"[]"
    items = json.loads(raw)
    if not isinstance(items, list) or any(not isinstance(row, dict) or not all(k in row for k in
            ("id", "category", "note", "scope", "target", "active", "projectId", "version", "timeSec", "direction"))
            for row in items):
        raise ValueError("偏好记录无法读取，原文件已保留")
    return {"items": items, "revision": hashlib.sha256(raw).hexdigest(), "categories": list(CATEGORIES)}


def applicable(root: Path, pid: str | None) -> list[dict]:
    cfg = project_meta.load_cfg(root / "projects" / pid) if pid else {}
    targets = {"global": "*", "project": pid, "aspect": aspect(cfg), "style": cfg.get("styleRef")}
    return [row for row in load(root)["items"] if row["active"] and row["target"]
            and row["target"] == targets.get(row["scope"])]


def _entry(root: Path, body: dict) -> dict:
    pid, version = str(body.get("projectId", "")), str(body.get("version", ""))
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,80}", pid) or not re.fullmatch(r"v[0-9]{3,}", version):
        raise ValueError("先选择已登记的成片版本")
    proj = root.resolve() / "projects" / pid
    if proj.resolve() != proj:
        raise ValueError("项目位置异常")
    cfg = project_meta.load_cfg(proj)
    exp = next((e for e in cfg.get("exports") or [] if e.get("version") == version), None)
    if not exp or not exp.get("sha256") or exp["sha256"] != body.get("sha256"):
        raise ValueError("成片版本已变化，请重新打开")
    path = (proj / str(exp.get("path") or "")).resolve()
    if not path.is_relative_to(proj) or not path.is_file() or file_sha256(path) != exp["sha256"]:
        raise ValueError("成片文件和导出记录不符")
    note, sec = body.get("note"), body.get("timeSec")
    if not isinstance(note, str) or not 1 <= len(note.strip()) <= 300:
        raise ValueError("请用 1 到 300 字写明想保留或避免的做法")
    if type(sec) not in (float, int) or not math.isfinite(sec) or not 0 <= sec <= float(probe(path)["format"]["duration"]):
        raise ValueError("请选择有效时间点")
    scope = body.get("scope")
    if scope not in SCOPES or body.get("category") not in CATEGORIES or body.get("direction") not in ("keep", "avoid"):
        raise ValueError("请选择偏好类别、意向和范围")
    fmt = exp.get("reviewFormat") or cfg.get("delivery") or {}
    target = {"global": "*", "style": cfg.get("styleRef"), "aspect": aspect({"delivery": fmt}), "project": pid}[scope]
    if not target:
        raise ValueError("当前项目没有该范围的信息")
    return {"id": uuid.uuid4().hex, "active": True, "savedAt": datetime.now().isoformat(timespec="seconds"),
            "projectId": pid, "title": cfg.get("title") or pid, "version": version, "sha256": exp["sha256"],
            "timeSec": round(sec, 3), "scope": scope, "target": target, "category": body["category"],
            "direction": body["direction"], "note": " ".join(note.split())}


def change(root: Path, body: dict) -> dict:
    if not isinstance(body, dict):
        raise ValueError("缺少偏好内容")
    with workbench_feedback.project_lock(root / "projects" / ".preferences"):
        state = load(root)
        if body.get("revision") != state["revision"]:
            raise FileExistsError("另一个窗口已更新偏好，请重新打开后核对")
        rows = state["items"]
        action = body.get("action")
        if action == "add":
            entry = _entry(root, body)
            if any(all(r[k] == entry[k] for k in ("note", "scope", "target", "category", "direction")) for r in rows):
                raise ValueError("已记过这条偏好，可以在列表中查看或恢复")
            rows.insert(0, entry)
        else:
            row = next((r for r in rows if r["id"] == body.get("id")), None)
            if not row or action not in ("pause", "resume", "remove", "edit"):
                raise ValueError("未找到对应偏好或操作无效")
            if action == "edit":
                note = body.get('note')
                if not isinstance(note, str) or not 1 <= len(note.strip()) <= 300:
                    raise ValueError("请输入 1 到 300 字的偏好说明")
                if any(other is not row and other['note'] == note.strip() and all(other[k] == row[k] for k in ('scope','target','category','direction')) for other in rows):
                    raise ValueError("已有相同的偏好")
                row["note"] = note.strip()
                row["updatedAt"] = datetime.now().isoformat(timespec="seconds")
            elif action == "remove":
                rows.remove(row)
            else:
                row["active"] = action == "resume"
        _cache._atomic_write_json(_path(root), rows)
        return load(root)


def lessons(root: Path, pid: str | None, terms=()):
    """Separate user-saved preferences and verified examples from suggestions."""
    rows=applicable(root,pid)
    key=lambda row:(row['scope']=='project',sum(term in row['note'] for term in terms),row.get('updatedAt',row.get('savedAt','')))
    saved=sorted(rows,key=key,reverse=True)
    if not pid:return saved,[]
    base=(root/'projects').resolve();target=project_meta.load_cfg(base/pid);style=target.get('styleRef');examples=[]
    for proj in sorted(base.glob('*')):
        if not proj.is_dir() or proj.resolve()!=proj or not (proj/'review/feedback.json').is_file():continue
        cfg=project_meta.load_cfg(proj)
        for row in workbench_feedback.load(proj):
            if row.get('draft') or row.get('author')=='agent' or row.get('status')!='verified':continue
            if proj.name!=pid and not (style and style==cfg.get('styleRef') and row.get('attribution')=='style-spec'):continue
            before=row.get('exportVersion');after=row.get('fixedIn')
            versions={e.get('version') for e in cfg.get('exports',[])}
            if not before or not after or not {before,after}<=versions:continue
            history=row.get('history',[]);change=next((ev.get('note') for ev in reversed(history) if ev.get('to')=='fixed' and ev.get('version')==after),'')
            examples.append(dict(projectId=proj.name,id=row.get('id'),note=row.get('comment',''),change=change or '',before=before,after=after,timeSec=row.get('timeSec',0),updatedAt=row.get('updatedAt','')))
    examples.sort(key=lambda e:(e['projectId']==pid,sum(t in e['note'] for t in terms),e['updatedAt']),reverse=True)
    return saved,examples[:5]
