#!/usr/bin/env python3
"""视频风格与动效库：资产层（S30）。

当前资产 = `library/source/` 的只读基线 + `library/revisions/<ID>/rNNN.json` 的只追加修订。
基线永远不改写，人工编辑和 AI 规格都落在修订里，因此重复导入、上游更新都不会覆盖用户内容。
七种完成状态由证据推算（`states`），不提供手填入口。

用法：
    .venv/bin/python tools/look_library.py verify            # 校验基线与双向引用
    .venv/bin/python tools/look_library.py import <文件.json> [--dry-run]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import _cache  # noqa: E402
from tools._workspace import WorkbenchError  # noqa: E402

ORDER = "SENT"
ID_RE = re.compile(rf"^[{ORDER}]\d{{3,5}}$")
# craft（N）收风格、动效、技术之外的一切：构图、灯光、运镜、叙事、声音、案例。归哪个库写在 lib 字段，不进编号，换库不换号
KINDS = {"style": "S", "effect": "E", "tech": "T", "craft": "N"}
FIRST_NEW = {"style": 240, "effect": 61, "tech": 71, "craft": 1}
KIND_NAMES = {"style": "风格", "effect": "动效", "tech": "技术", "craft": "手法"}
# 可以单独借用的设计维度
DIMS = {
    "layout": "构图网格", "type": "字体排版", "color": "色彩", "material": "材质光影", "motion": "运动规律",
    "camera": "镜头语言", "rhythm": "节奏停留", "transition": "转场衔接", "sound": "声画关系", "narrative": "叙事方式",
}
BASIS = {"source": "原库", "human": "人工确认", "ai": "AI 推断", "unverified": "尚未验证"}
# 规格五类内容，全部写了才算「规格完善」
SPEC_PARTS = ("core", "adaptable", "dims", "free", "limits")
# S31 规格的扩展部分。固定取值的特征用于检索、相近和冲突检查
TRAITS = {
    "dir": {"in": "向前推进", "out": "向后退远", "left": "向左", "right": "向右", "up": "向上", "down": "向下", "radial": "由中心向外", "converge": "向中心聚拢", "orbit": "环绕或转动", "path": "沿路线移动", "none": "没有主方向"},
    "space": {"flat": "平面", "layered": "分层平面", "axon": "等距或正交立体", "deep": "有透视纵深", "real": "实拍画面"},
    "focus": {"center": "居中", "left": "偏左", "right": "偏右", "top": "偏上", "bottom": "偏下", "split": "左右或上下对照", "full": "铺满全画面", "moving": "随主体移动"},
    "tone": {"light": "亮底", "dark": "暗底", "mid": "中间调"},
    "tempo": {"slow": "慢", "steady": "匀速", "burst": "快慢分明", "fast": "快"},
}
TEXTS = {"oneLine": 80, "plain": 700, "pro": 900, "principle": 600, "attention": 500, "mood": 300, "strategy": 800, "soundNote": 800, "shows": 300, "why": 120}  # shows：画面里能看到多少这个动作；why：看完示例要明白为什么用它
LISTS = ("core", "adaptable", "free", "limits", "avoid", "checks", "judge", "prompts", "build", "mistakes", "aliases", "unfit", "steps")
FIT = ("types", "topics", "stage", "seconds", "density", "assets", "pace")
CLAIMS = {"observed": "看画面得到", "source": "从源码提取", "inferred": "合理推断", "idea": "创意建议", "unverified": "待验证"}
TEXT_FIELDS = {
    "style": ("name", "category", "visual", "use", "prompt"),
    "effect": ("name", "action", "constraint", "prompt"),
    "tech": ("name", "category", "role"),
    "craft": ("name", "summary", "use", "prompt"),
}
REQUIRED = {"style": ("name", "visual"), "effect": ("name", "action"), "tech": ("name", "role"), "craft": ("name", "summary")}
MAIN = {"style": "visual", "effect": "action", "tech": "role", "craft": "summary"}  # 一句话说明存在哪个字段
LIST_FIELDS = {"style": ("tech", "effects"), "effect": ("tech",), "tech": (), "craft": ()}
COMMON_FIELDS = ("spec", "tags", "license", "origin", "links", "code", "notes", "exampleStyle", "lib", "sub", "also", "sourceKey")
MAX_TEXT = 4000
MAX_CODE = 200_000


class LookError(WorkbenchError, ValueError):
    """可预期的业务错误。沿用工作台异常，路由与操作接口按同一种方式返回。"""


def base(root: Path) -> Path:
    return Path(root) / "library"


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


@contextmanager
def lock(root: Path) -> Iterator[None]:
    """跨进程互斥，复用项目锁的 flock 实现。"""
    from tools import workbench_feedback
    with workbench_feedback.project_lock(Path(root) / "projects" / ".look-library"):
        yield


# ---------------------------------------------------------------- 基线

def _version_key(p: Path) -> int:
    return int(p.name[1:])


def source_file(root: Path) -> Path | None:
    dirs = [d for d in (base(root) / "source").glob("v*") if re.fullmatch(r"v\d+", d.name)]
    for d in sorted(dirs, key=_version_key, reverse=True):
        for f in sorted(d.glob("VideoStyleLibrary*.json")):
            return f
    return None


def check_source(data: Any) -> dict[str, Any]:
    """结构、编号唯一与双向引用。只报告，不修补。"""
    problems: list[str] = []
    if not isinstance(data, dict) or not all(isinstance(data.get(k), list) for k in ("styles", "effects", "technologies")):
        raise LookError("SOURCE_INVALID", "资料须包含 styles、effects、technologies 三个列表")
    styles = {s.get("id"): s for s in data["styles"]}
    effects = {e.get("id"): e for e in data["effects"]}
    techs = {t.get("name"): t for t in data["technologies"]}
    for name, rows, index in (("风格", data["styles"], styles), ("动效", data["effects"], effects), ("技术", data["technologies"], techs)):
        if len(rows) != len(index) or None in index:
            problems.append(f"{name}编号缺失或重复")
    for s in styles.values():
        for e in s.get("effects") or []:
            if e not in effects:
                problems.append(f"{s['id']} 引用了不存在的 {e}")
            elif effects[e].get("exampleStyle") != s["id"]:
                problems.append(f"{s['id']} 与 {e} 的示例风格不一致")
        for t in s.get("tech") or []:
            if s["id"] not in (techs.get(t) or {}).get("styles", []):
                problems.append(f"{s['id']} 与技术「{t}」缺少双向引用")
    for e in effects.values():
        if e.get("exampleStyle") and e["id"] not in (styles.get(e["exampleStyle"]) or {}).get("effects", []):
            problems.append(f"{e['id']} 的示例风格 {e['exampleStyle']} 没有回指")
        for t in e.get("tech") or []:
            if e["id"] not in (techs.get(t) or {}).get("effects", []):
                problems.append(f"{e['id']} 与技术「{t}」缺少双向引用")
    for t in techs.values():
        problems += [f"技术「{t['name']}」回指的 {s} 没有列出它" for s in t.get("styles") or [] if t["name"] not in (styles.get(s) or {}).get("tech", [])]
        problems += [f"技术「{t['name']}」回指的 {e} 没有列出它" for e in t.get("effects") or [] if t["name"] not in (effects.get(e) or {}).get("tech", [])]
    return {"styles": len(styles), "effects": len(effects), "technologies": len(techs), "problems": problems}


def _baseline(data: dict[str, Any]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for kind, rows in (("style", data["styles"]), ("effect", data["effects"])):
        for r in rows:
            out[r["id"]] = {**r, "kind": kind}
    # 原库的技术没有编号：按原顺序固定为 T001 起，名称保持原样
    for i, t in enumerate(data["technologies"], 1):
        out[f"T{i:03}"] = {"id": f"T{i:03}", **t, "kind": "tech", "revision": 1}
    return out


_SRC_CACHE: dict[tuple[str, int, int], dict[str, dict[str, Any]]] = {}


def baseline(root: Path) -> dict[str, dict[str, Any]]:
    f = source_file(root)
    if not f:
        return {}
    st = f.stat()
    key = (str(f), st.st_mtime_ns, st.st_size)
    if key not in _SRC_CACHE:
        _SRC_CACHE.clear()
        _SRC_CACHE[key] = _baseline(json.loads(f.read_text(encoding="utf-8")))
    return _SRC_CACHE[key]


# ---------------------------------------------------------------- 修订

def _check_id(aid: str) -> str:
    if not isinstance(aid, str) or not ID_RE.fullmatch(aid):
        raise LookError("INVALID_ID", f"资产编号无效：{aid!r}")
    return aid


def revisions(root: Path, aid: str) -> list[dict[str, Any]]:
    folder = base(root) / "revisions" / _check_id(aid)
    rows = [read_json(p) for p in sorted(folder.glob("r*.json"), key=lambda p: int(p.stem[1:]))]
    return [r for r in rows if isinstance(r, dict)]


def _merge(cur: dict[str, Any], rev: dict[str, Any]) -> dict[str, Any]:
    out = {**cur}
    prov = dict(cur.get("provenance") or {})
    for k, v in rev["patch"].items():
        if k == "spec" and isinstance(v, dict) and isinstance(cur.get("spec"), dict) and not rev.get("replace"):
            out["spec"] = {**cur["spec"], **v}
        elif v is None:
            out.pop(k, None)
        else:
            out[k] = v
        prov[k] = {"basis": rev["basis"], "by": rev["by"], "at": rev["at"], "revision": rev["revision"]}
    out["provenance"] = prov
    out["revision"] = rev["revision"]
    out["updatedAt"] = rev["at"]
    return out


def get(root: Path, aid: str, revision: int | None = None) -> dict[str, Any]:
    src = baseline(root).get(_check_id(aid))
    revs = revisions(root, aid)
    if src is None and not revs:
        raise LookError("ASSET_NOT_FOUND", f"没有找到 {aid}", 404)
    if src is not None:
        cur = {**src, "origin": "原库 2.0", "provenance": {}}
    else:
        cur = {"id": aid, "kind": revs[0]["kind"], "revision": 0, "provenance": {}}
    if revision == cur["revision"]:
        return cur
    for r in revs:
        if revision is not None and r["revision"] > revision:
            break
        cur = _merge(cur, r)
    if revision is not None and cur["revision"] != revision:
        raise LookError("REVISION_NOT_FOUND", f"{aid} 没有第 {revision} 版", 404)
    return cur


def all_ids(root: Path) -> list[str]:
    ids = set(baseline(root))
    folder = base(root) / "revisions"
    if folder.is_dir():
        ids |= {p.name for p in folder.iterdir() if ID_RE.fullmatch(p.name) and any(p.glob("r*.json"))}
    return sorted(ids, key=lambda x: (ORDER.index(x[0]), int(x[1:])))


_SNAP: dict[str, tuple[Any, dict[str, dict[str, Any]], dict[str, str]]] = {}


def _stamp(root: Path) -> Any:
    """整库有没有变过。修订只追加新文件，目录时间会跟着变，不必逐个打开。"""
    f, folder = source_file(root), base(root) / "revisions"
    st = f.stat() if f else None
    rows = [(e.name, e.stat().st_mtime_ns) for e in os.scandir(folder) if ID_RE.fullmatch(e.name)] if folder.is_dir() else []
    return (st.st_mtime_ns, st.st_size) if st else None, tuple(sorted(rows))


def _snapshot(root: Path) -> tuple[dict[str, dict[str, Any]], dict[str, str]]:
    key, stamp = str(Path(root).resolve()), _stamp(root)
    hit = _SNAP.get(key)
    if not hit or hit[0] != stamp:
        every = {i: get(root, i) for i in all_ids(root)}
        src = baseline(root)
        makers = {i: "source" if i in src else (revisions(root, i) or [{}])[0].get("by", "") for i in every}
        if len(_SNAP) > 4:
            _SNAP.clear()
        hit = _SNAP[key] = (stamp, every, makers)
    return hit[1], hit[2]


def load_all(root: Path) -> dict[str, dict[str, Any]]:
    """全部资产的当前版本。内容没变时用内存里的快照；每条都是新的外层副本，调用方可以加字段。"""
    return {i: {**a} for i, a in _snapshot(root)[0].items()}


def makers(root: Path) -> dict[str, str]:
    """每条资产最初是谁建的：source 原库、user 用户、agent 制作方。"""
    return _snapshot(root)[1]


def _text(v: Any, name: str, limit: int = MAX_TEXT) -> str:
    if not isinstance(v, str) or len(v) > limit:
        raise LookError("INVALID_FIELD", f"{name} 须为不超过 {limit} 字的文字")
    return v.strip()


def _rows(name: str, need: tuple[str, ...], more: tuple[str, ...] = ()):
    """一组对象：need 必填，more 可选，全部是文字。"""
    def run(v: Any) -> list[dict[str, str]]:
        if not isinstance(v, list) or len(v) > 24 or not all(isinstance(x, dict) and not set(x) - {*need, *more} and all(str(x.get(k) or "").strip() for k in need) for x in v):
            raise LookError("INVALID_FIELD", f"规格的 {name} 每条须写 {'、'.join(need)}")
        return [{k: _text(x[k], k, 700) for k in (*need, *more) if x.get(k)} for x in v]
    return run


def _traits(v: Any) -> dict[str, str]:
    if not isinstance(v, dict) or any(k not in TRAITS or x not in TRAITS[k] for k, x in v.items()):
        raise LookError("INVALID_FIELD", "特征取值不对：" + "；".join(f"{k} 只能是 {'、'.join(t)}" for k, t in TRAITS.items()))
    return dict(v)


def _fit(v: Any) -> dict[str, Any]:
    if not isinstance(v, dict) or set(v) - set(FIT):
        raise LookError("INVALID_FIELD", f"适用场景只能写 {'、'.join(FIT)}")
    return {k: [_text(y, k, 200) for y in x] if isinstance(x, list) else _text(x, k, 300) for k, x in v.items() if x}


def _claims(v: Any) -> dict[str, str]:
    if not isinstance(v, dict) or any(x not in CLAIMS for x in v.values()):
        raise LookError("INVALID_FIELD", f"依据只能是 {'、'.join(CLAIMS)}")
    return {str(k)[:30]: x for k, x in v.items()}


def _tech(v: Any) -> dict[str, Any]:
    keys = ("principle", "when", "whenNot", "params", "pitfalls", "timing", "export")
    if not isinstance(v, dict) or set(v) - set(keys):
        raise LookError("INVALID_FIELD", f"技术说明只能写 {'、'.join(keys)}")
    out: dict[str, Any] = {}
    for k, x in v.items():
        out[k] = _rows("params", ("name", "effect"), ("value",))(x) if k == "params" else _rows("pitfalls", ("wrong", "fix"))(x) if k == "pitfalls" else [_text(y, k, 400) for y in x] if isinstance(x, list) else _text(x, k, 900)
    return out


def _dim_notes(v: Any) -> dict[str, dict[str, str]]:
    if not isinstance(v, dict) or set(v) - set(DIMS):
        raise LookError("INVALID_FIELD", "维度说明的键须是设计维度")
    return {d: _rows("dimNotes", (), ("why", "params", "needs", "clash"))([x])[0] for d, x in v.items() if x}


def _detail(v: Any) -> dict[str, str]:
    """各库的专业字段。键是否合适由分类字典核对（look_taxonomy.check_fields）。"""
    if not isinstance(v, dict) or len(v) > 12:
        raise LookError("INVALID_FIELD", "专业字段须为对象")
    return {str(k)[:20]: _text(x, k, 500) for k, x in v.items() if x}


def _segments(v: Any) -> list[dict[str, Any]]:
    """案例分段：起止秒数、发生了什么、对应哪些条目。"""
    if not isinstance(v, list) or len(v) > 60:
        raise LookError("INVALID_FIELD", "案例分段须为列表")
    out = []
    for x in v:
        if not isinstance(x, dict) or not all(type(x.get(k)) in (int, float) for k in ("from", "to")) or not 0 <= x["from"] < x["to"]:
            raise LookError("INVALID_FIELD", "案例分段须写起止秒数")
        refs = x.get("refs") or []
        if not isinstance(refs, list) or any(not isinstance(i, str) or not ID_RE.fullmatch(i) for i in refs):
            raise LookError("INVALID_FIELD", "案例分段引用的编号不对")
        out.append({"from": x["from"], "to": x["to"], "title": _text(x.get("title"), "title", 60), "note": _text(x.get("note") or "", "note", 400), "refs": refs})
    return out


def _en(v: Any) -> dict[str, Any]:
    if not isinstance(v, dict) or "en" in v:
        raise LookError("INVALID_FIELD", "英文内容须为对象")
    names = {k: v[k] for k in ("name",) if v.get(k)}
    return {**{k: _text(x, k, 80) for k, x in names.items()}, **_spec({k: x for k, x in v.items() if k not in names}, 3)}


_SHAPES = {"traits": _traits, "fit": _fit, "claims": _claims, "tech": _tech, "dimNotes": _dim_notes, "detail": _detail, "segments": _segments, "terms": _rows("terms", ("zh", "en"), ("note",)),
           "cases": _rows("cases", ("title", "scene", "motion"), ("use",)), "variants": _rows("variants", ("name", "keep", "change", "fit"), ("how",)),
           "pairs": _rows("pairs", ("id", "why"), ("order",)), "en": lambda v: _en(v)}


def _spec(raw: Any, room: int = 1) -> dict[str, Any]:  # room：英文同样意思要占更多字符
    if not isinstance(raw, dict):
        raise LookError("INVALID_FIELD", "规格须为对象")
    out: dict[str, Any] = {}
    for k, v in raw.items():
        if k in LISTS:
            if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v):
                raise LookError("INVALID_FIELD", f"规格的 {k} 须为文字列表")
            out[k] = [_text(x, k, 700 * room) for x in v]
        elif k in TEXTS:
            out[k] = _text(v, k, TEXTS[k] * room)
        elif k in _SHAPES:
            out[k] = _SHAPES[k](v)
        elif k == "dims":
            if not isinstance(v, dict) or set(v) - set(DIMS):
                raise LookError("INVALID_FIELD", f"设计维度只能是 {'、'.join(DIMS)}")
            out[k] = {d: _text(x, d, 800 * room) for d, x in v.items() if str(x).strip()}
        elif k == "phases":
            if not isinstance(v, list):
                raise LookError("INVALID_FIELD", "动作阶段须为列表")
            rows = []
            for p in v:
                if not isinstance(p, dict) or not all(type(p.get(x)) in (int, float) for x in ("from", "to")) or not 0 <= p["from"] < p["to"] <= 1:
                    raise LookError("INVALID_FIELD", "动作阶段须写 0 到 1 之间的起止比例")
                rows.append({"from": p["from"], "to": p["to"], "action": _text(p.get("action"), "action", 300),
                             **{x: _text(p[x], x, 300) for x in ("trigger", "state", "purpose", "how", "sound") if p.get(x)}})
            out[k] = rows
        elif k in ("palette", "timing", "rules"):
            if not isinstance(v, (dict, list)):
                raise LookError("INVALID_FIELD", f"规格的 {k} 格式不对")
            out[k] = v
        else:
            raise LookError("INVALID_FIELD", f"规格不认识字段 {k}")
    return out


def clean_patch(root: Path, kind: str, raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict) or not raw:
        raise LookError("INVALID_FIELD", "没有可保存的内容")
    allowed = {*TEXT_FIELDS[kind], *LIST_FIELDS[kind], *COMMON_FIELDS}
    out: dict[str, Any] = {}
    for k, v in raw.items():
        if k not in allowed:
            raise LookError("INVALID_FIELD", f"{KIND_NAMES[kind]}没有字段 {k}")
        if k == "spec":
            out[k] = _spec(v)
        elif k in LIST_FIELDS[kind] or k in ("tags", "links", "also"):
            if not isinstance(v, list) or len(v) > 60 or not all(isinstance(x, str) and 0 < len(x) <= 500 for x in v):
                raise LookError("INVALID_FIELD", f"{k} 须为文字列表")
            if k == "links" and any(not re.match(r"https?://", x) for x in v):
                raise LookError("INVALID_FIELD", "参考链接须以 http 开头")
            out[k] = list(dict.fromkeys(v))
            if k == "effects":
                known = set(all_ids(root))
                if missing := [x for x in v if x not in known]:
                    raise LookError("DANGLING_REF", f"引用了不存在的动效：{'、'.join(missing)}")
        elif k == "exampleStyle":
            if v not in all_ids(root):
                raise LookError("DANGLING_REF", f"示例风格 {v} 不存在")
            out[k] = v
        else:
            out[k] = _text(v, k, MAX_CODE if k == "code" else MAX_TEXT)
    if missing := [i for x in (out.get("spec") or {}).get("segments") or [] for i in x["refs"] if i not in all_ids(root)]:
        raise LookError("DANGLING_REF", f"案例引用了不存在的条目：{'、'.join(dict.fromkeys(missing))}")
    for k in REQUIRED[kind]:
        if k in out and not out[k]:
            raise LookError("INVALID_FIELD", f"{k} 不能为空")
    return out


def _write_revision(root: Path, aid: str, record: dict[str, Any]) -> None:
    path = base(root) / "revisions" / aid / f"r{record['revision']:03}.json"
    if path.exists():
        raise LookError("REVISION_CONFLICT", "同一版本已经存在，请重新打开", 409)
    _cache._atomic_write_json(path, record)


def _taxonomy(root: Path, body: dict[str, Any], cur: dict[str, Any] | None = None) -> None:
    if {"lib", "sub", "also"} & set(body) or (body.get("spec") or {}).get("detail"):
        from tools import look_taxonomy as tax
        tax.check_fields(root, body, {**(tax.place(root, cur) if cur else {})})


def line(a: dict[str, Any]) -> str:
    """列表和卡片上的一句话。"""
    return (a.get("spec") or {}).get("oneLine") or a.get(MAIN[a["kind"]]) or ""


def save(root: Path, aid: str, patch: dict[str, Any], *, base_revision: int, by: str = "user",
         basis: str = "human", note: str = "", replace: bool = False) -> dict[str, Any]:
    if basis not in BASIS or basis == "source":
        raise LookError("INVALID_FIELD", "依据只能是人工确认、AI 推断或尚未验证")
    with lock(root):
        cur = get(root, aid)
        if cur["revision"] != base_revision:
            raise LookError("REVISION_CONFLICT", f"{aid} 已被更新到第 {cur['revision']} 版，请重新打开后再改", 409)
        body = {k: None for k, v in patch.items() if v is None and replace}
        body |= clean_patch(root, cur["kind"], {k: v for k, v in patch.items() if k not in body}) if len(body) < len(patch) else {}
        _taxonomy(root, body, cur)
        rec = {"id": aid, "kind": cur["kind"], "revision": cur["revision"] + 1, "base": cur["revision"], "at": now(),
               "by": by, "basis": basis, "note": note[:300], "patch": body, **({"replace": True} if replace else {})}
        _write_revision(root, aid, rec)
        return get(root, aid)


def create(root: Path, kind: str, fields: dict[str, Any], *, by: str = "user", basis: str = "unverified",
           note: str = "") -> dict[str, Any]:
    if kind not in KINDS:
        raise LookError("INVALID_KIND", f"资产类型只能是 {'、'.join(KINDS)}")
    body = clean_patch(root, kind, fields)
    _taxonomy(root, body)
    if missing := [k for k in REQUIRED[kind] if not body.get(k)]:
        raise LookError("INVALID_FIELD", f"还缺：{'、'.join(missing)}")
    with lock(root):
        prefix = KINDS[kind]
        used = [int(i[1:]) for i in all_ids(root) if i[0] == prefix]
        aid = f"{prefix}{max([FIRST_NEW[kind] - 1, *used]) + 1:03}"
        _write_revision(root, aid, {"id": aid, "kind": kind, "revision": 1, "base": 0, "at": now(), "by": by,
                                    "basis": basis, "note": note[:300], "patch": body})
        return get(root, aid)


def quick_add(root: Path, text: str, *, kind: str = "style", by: str = "user", **extra: Any) -> dict[str, Any]:
    """只有一句提示词也能收录：原话保存在 prompt，其余待补。"""
    text = _text(text, "提示词")
    if not text:
        raise LookError("INVALID_FIELD", "请写一句描述")
    head = re.split(r"[，。；：,.;:\n]", text)[0].strip()[:18] or "未命名"
    return create(root, kind, {"name": head, MAIN[kind]: text, **({"prompt": text} if kind != "tech" else {}), **extra}, by=by,
                  note="一句话收录，规格待补")


def restore(root: Path, aid: str, target: int, *, base_revision: int, by: str = "user") -> dict[str, Any]:
    """恢复旧版 = 追加一个内容等于旧版的新修订，历史不丢。"""
    old, cur = get(root, aid, target), get(root, aid)
    fields = {*TEXT_FIELDS[cur["kind"]], *LIST_FIELDS[cur["kind"]], *COMMON_FIELDS} - {"origin"}
    patch = {k: old.get(k) for k in fields if old.get(k) != cur.get(k)}
    if not patch:
        raise LookError("NO_CHANGE", f"第 {target} 版与当前内容相同")
    return save(root, aid, patch, base_revision=base_revision, by=by, note=f"恢复到第 {target} 版", replace=True)


# ---------------------------------------------------------------- 待确认提案（AI 只能提，用户决定）

def _proposal_path(root: Path, pid: str) -> Path:
    if not re.fullmatch(r"P\d{14}-[0-9a-f]{6}", pid or ""):
        raise LookError("INVALID_ID", "提案编号无效")
    return base(root) / "proposals" / f"{pid}.json"


def propose(root: Path, aid: str, patch: dict[str, Any], *, reason: str, by: str = "agent", evidence: Any = None) -> dict[str, Any]:
    cur = get(root, aid)
    body = clean_patch(root, cur["kind"], patch)
    if not str(reason or "").strip():
        raise LookError("INVALID_FIELD", "请写明建议的依据")
    seed = json.dumps([aid, body, now(), reason], ensure_ascii=False, sort_keys=True)
    pid = f"P{datetime.now():%Y%m%d%H%M%S}-{hashlib.sha256(seed.encode()).hexdigest()[:6]}"
    row = {"id": pid, "assetId": aid, "base": cur["revision"], "patch": body, "reason": reason.strip()[:800],
           "by": by, "at": now(), "evidence": evidence, "status": "pending"}
    _cache._atomic_write_json(_proposal_path(root, pid), row)
    return row


def proposals(root: Path, aid: str | None = None) -> list[dict[str, Any]]:
    rows = [read_json(p) for p in sorted((base(root) / "proposals").glob("P*.json"), reverse=True)]
    return [r for r in rows if r and (aid is None or r["assetId"] == aid)]


def decide(root: Path, pid: str, accept: bool) -> dict[str, Any]:
    path = _proposal_path(root, pid)
    with lock(root):
        row = read_json(path)
        if not row:
            raise LookError("PROPOSAL_NOT_FOUND", "没有找到这条建议", 404)
        if row["status"] != "pending":
            raise LookError("PROPOSAL_CLOSED", "这条建议已经处理过", 409)
        if accept:
            cur = get(root, row["assetId"])
            if cur["revision"] != row["base"]:
                raise LookError("REVISION_CONFLICT", "资产在提出建议后又改过，请先核对两者差异", 409)
            row["revision"] = save(root, row["assetId"], row["patch"], base_revision=cur["revision"], basis="human",
                                   note=f"采纳建议：{row['reason'][:120]}")["revision"]
        row |= {"status": "accepted" if accept else "declined", "decidedAt": now()}
        _cache._atomic_write_json(path, row)
    return row


# ---------------------------------------------------------------- 导入

def import_source(root: Path, file: Path, *, dry_run: bool = False) -> dict[str, Any]:
    """导入新版原始资料。字段级比较：用户改过、上游也改了的列为冲突，保留用户内容。"""
    raw = Path(file).read_bytes()
    data = json.loads(raw)
    report = check_source(data)
    if report["problems"]:
        raise LookError("SOURCE_INVALID", f"资料有 {len(report['problems'])} 处引用问题，未导入", details=report["problems"][:40])
    digest = hashlib.sha256(raw).hexdigest()
    cur = source_file(root)
    if cur and hashlib.sha256(cur.read_bytes()).hexdigest() == digest:
        return {**report, "changed": False, "added": [], "updated": [], "removed": [], "conflicts": [], "sha256": digest}
    old, new = baseline(root), _baseline(data)
    if cur:
        # 技术编号按名称沿用，顺序变化不能让旧引用指向别的技术
        names = {a["name"]: i for i, a in old.items() if a["kind"] == "tech"}
        order = [t["name"] for t in data["technologies"]]
        if [n for n in order if n in names] != [a["name"] for a in old.values() if a["kind"] == "tech" and a["name"] in order] or order[:len(names)] != list(names):
            raise LookError("TECH_ORDER_CHANGED", "技术条目的顺序或名称变了，编号会错位；请把新增技术放在末尾")
    taken = [i for i in new if i not in old and (base(root) / "revisions" / i).is_dir()]
    if taken:
        raise LookError("ID_TAKEN", f"资料新增的编号已被本地资产占用：{'、'.join(taken[:10])}")
    removed = [i for i in old if i not in new]
    if removed:
        raise LookError("SOURCE_REMOVES", f"新资料删掉了 {len(removed)} 个旧编号，旧引用会失效：{'、'.join(removed[:10])}")
    updated, conflicts = [], []
    for i, a in old.items():
        diff = [k for k in new[i] if new[i].get(k) != a.get(k)]
        if diff:
            updated.append(i)
            mine = {k for r in revisions(root, i) for k in r["patch"]}
            conflicts += [{"id": i, "field": k, "source": new[i].get(k), "kept": get(root, i).get(k)} for k in diff if k in mine]
    added = [i for i in new if i not in old]
    if not dry_run:
        with lock(root):
            n = 1 + max([_version_key(d) for d in (base(root) / "source").glob("v*") if re.fullmatch(r"v\d+", d.name)], default=1)
            folder = base(root) / "source" / f"v{n}"
            folder.mkdir(parents=True)
            (folder / "VideoStyleLibrary.json").write_bytes(raw)
            (folder / "SHA256SUMS").write_text(f"{digest}  VideoStyleLibrary.json\n", encoding="utf-8")
    return {**report, "changed": True, "added": added, "updated": updated, "removed": [], "conflicts": conflicts, "sha256": digest}


def bulk_add(root: Path, rows: Any, *, by: str = "user") -> dict[str, Any]:
    """批量收录用户自己的条目。逐条报告；同名同描述视为已收录，重复提交不产生新编号。"""
    if not isinstance(rows, list) or not 1 <= len(rows) <= 500:
        raise LookError("INVALID_FIELD", "一次可导入 1 到 500 条")
    have = {(a["kind"], a.get("name"), a.get(MAIN[a["kind"]])): i for i, a in load_all(root).items()}
    out: dict[str, list] = {"added": [], "skipped": [], "failed": []}
    for n, r in enumerate(rows, 1):
        try:
            if isinstance(r, str):
                r = {"visual": r, "prompt": r, "name": re.split(r"[，。；：,.;:]", r)[0][:18]}
            if not isinstance(r, dict):
                raise LookError("INVALID_FIELD", "每条须为文字或对象")
            r = dict(r)
            kind = r.pop("kind", "style")
            key = (kind, r.get("name"), r.get(MAIN.get(kind, "visual")))
            if key in have:
                out["skipped"].append({"row": n, "id": have[key]})
                continue
            a = create(root, kind, r, by=by, note="批量导入")
            have[key] = a["id"]
            out["added"].append({"row": n, "id": a["id"]})
        except LookError as exc:
            out["failed"].append({"row": n, "error": exc.message})
    return out


# ---------------------------------------------------------------- 样片绑定与状态

SHOW_RE = re.compile(rf"^([{ORDER}]\d{{3,5}})-[2-9]$")  # 同一条的另一个样片，例如 E008-2：原理演示之外的实际应用


_MANIFEST_CACHE: dict[str, tuple[Any, dict[str, dict[str, Any]], dict[str, dict[str, Any]], dict[str, dict[str, Any]]]] = {}
_SKETCH_CACHE: dict[str, tuple[int, dict[str, dict[str, Any]]]] = {}


def _manifest_bundle(root: Path) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    import os
    d = base(root) / "samples"
    key = str(d)
    if not d.is_dir():
        return {}, {}, {}
    files: list[tuple[str, str, int]] = []
    with os.scandir(d) as it:
        for ent in it:
            if ent.name.startswith("_") or not ent.is_dir():
                continue
            mf = os.path.join(ent.path, "manifest.json")
            try:
                st = os.stat(mf)
            except OSError:
                continue
            files.append((ent.name, mf, st.st_mtime_ns))
    files.sort()
    stamp = tuple((n, mt) for n, _, mt in files)
    cached = _MANIFEST_CACHE.get(key)
    if not cached or cached[0] != stamp:
        all_m: dict[str, dict[str, Any]] = {}
        own_m: dict[str, dict[str, Any]] = {}
        show_m: dict[str, dict[str, Any]] = {}
        for name, mf, _ in files:
            m = read_json(Path(mf))
            if not (isinstance(m, dict) and m.get("id")):
                continue
            mid = m["id"]
            all_m[mid] = m
            if ID_RE.fullmatch(mid) and name == mid:
                own_m[mid] = m
            elif SHOW_RE.fullmatch(mid):
                show_m[mid] = m
        cached = (stamp, all_m, own_m, show_m)
        _MANIFEST_CACHE[key] = cached
    return cached[1], cached[2], cached[3]


def _manifests(root: Path) -> dict[str, dict[str, Any]]:
    return _manifest_bundle(root)[0]


def samples(root: Path) -> dict[str, dict[str, Any]]:
    """每条资产自己的样片，编号就是资产编号。"""
    return _manifest_bundle(root)[1]


def shows(root: Path, aid: str = "") -> dict[str, dict[str, Any]]:
    """挂在资产下面的更多样片。只用来看和换内容，装进作品仍然用资产自己的模块。"""
    all_shows = _manifest_bundle(root)[2]
    return {i: m for i, m in all_shows.items() if i.startswith(f"{aid}-")} if aid else all_shows


SIMPLIFIED = ("Blender 渲染", "实拍与剪辑", "材质与光学")  # 示意只能用简化画面代替真实渲染或实拍


def sketch_index(root: Path) -> dict[str, dict[str, Any]]:
    """效果示意的清单（由 tools/look_sketch.py 生成）。示意只供看个大概，不算样片。"""
    f = base(root) / "sketches" / "index.json"
    if not f.is_file():
        return {}
    stamp, key = f.stat().st_mtime_ns, str(f)
    if _SKETCH_CACHE.get(key, (None,))[0] != stamp:
        d = read_json(f, {})
        _SKETCH_CACHE[key] = (stamp, d if isinstance(d, dict) else {})
    return _SKETCH_CACHE[key][1]


def sketch(root: Path, a: dict[str, Any], index: dict[str, dict] | None = None, sample_index: dict[str, dict] | None = None) -> dict[str, Any] | None:
    """没有样片时可以先看什么：自己的示意；动效没有单独画的，看配套风格的示意或样片。"""
    index = sketch_index(root) if index is None else index
    smp = samples(root) if sample_index is None else sample_index
    if a["id"] in smp:
        return None
    if a["kind"] == "tech":
        first = next((i for i in sorted(tech_index(root)) if i.startswith(a["id"] + "-")), None)
        return {"from": a["id"], "loop": f"/files/library/techdemos/media/{first}.webm", "poster": f"/files/library/techdemos/media/{first}.jpg"} if first else None
    for i in (a["id"], a.get("exampleStyle") if a["kind"] == "effect" else None):
        if i in index:
            return {"from": i, "simplified": (baseline(root).get(i) or {}).get("category") in SIMPLIFIED, "loop": f"/files/library/sketches/media/{i}.webm", "poster": f"/files/library/sketches/media/{i}.jpg"}
        if i in smp:
            return {"from": i, "loop": f"/files/library/samples/{i}/loop.webm", "poster": f"/files/library/samples/{i}/poster.jpg"}
    return None


def facts(root: Path) -> dict[str, dict[str, Any]]:
    """从源码和画面里测出来的客观事实（由 tools/look_facts.py 生成），带源码摘要，可判断是否过期。"""
    f = base(root) / "facts.json"
    if not f.is_file():
        return {}
    key = (str(f), f.stat().st_mtime_ns)
    if key not in _FACTS_CACHE:
        _FACTS_CACHE.clear()
        _FACTS_CACHE[key] = read_json(f, {}) or {}
    return _FACTS_CACHE[key]


def tech_index(root: Path) -> dict[str, dict[str, Any]]:
    """技术示例里已经渲染出视频的清单（由 tools/look_tech.py 生成）。"""
    d = read_json(base(root) / "techdemos" / "index.json", {})
    return d if isinstance(d, dict) else {}


def tech_demos(root: Path, a: dict[str, Any]) -> list[dict[str, Any]]:
    """这项技术的典型示例：名称、可复制的提示词，以及已经做好的视频。没做的 loop 为空。"""
    if a["kind"] != "tech":
        return []
    d, done = read_json(base(root) / "techdemos" / "demos.json", {}) or {}, tech_index(root)
    t = (d.get("techs") or {}).get(a["id"]) or {}
    media = "/files/library/techdemos/media/"
    return [{"id": x["id"], "name": x["name"], "prompt": f"用 {a['name']} 做一段 5 秒动画：{x['prompt']}", "text": x["prompt"], "basis": x["basis"], "note": x.get("note", ""),
             **({"package": "", "license": ""} if x["basis"] == "simulated" else  # 模拟画面没有用到这个库
                {"package": " ".join(filter(None, (t.get("package"), t.get("version")))), "license": t.get("license", "")}),
             "loop": f"{media}{x['id']}.webm" if x["id"] in done else "", "poster": f"{media}{x['id']}.jpg" if x["id"] in done else ""}
            for x in d.get("demos") or [] if x["tech"] == a["id"]]


def sample_sha(root: Path, sample_id: str) -> str:
    """样片代码摘要（含运行时与依赖的动效模块）；代码变了，旧的验证证据自动失效。"""
    folder = base(root) / "samples"
    # 只读这一个样片的清单：列表页一次要算上百个，每次都翻全部清单会慢
    m = (read_json(folder / sample_id / "manifest.json", {}) or {}) if ID_RE.fullmatch(sample_id) or SHOW_RE.fullmatch(sample_id) else {}
    h = hashlib.sha256()
    own = [f"_runtime/{v}.js" for v in m.get("vendor") or [] if v in ("draw", "three", "gl")]  # 仓库自带的公用脚本也算样片代码
    for rel in ("_runtime/runtime.js", *own, *[f"{x}/effect.js" for x in m.get("uses") or []], f"{sample_id}/sample.js", f"{sample_id}/effect.js"):
        f = folder / rel
        if f.is_file():
            h.update(rel.encode() + b"\0" + f.read_bytes())
    return h.hexdigest()


def evidence(root: Path, aid: str) -> list[dict[str, Any]]:
    return read_json(base(root) / "evidence" / f"{_check_id(aid)}.json", []) or []


def add_evidence(root: Path, aid: str, row: dict[str, Any]) -> None:
    if row.get("type") not in ("agent", "export"):
        raise LookError("INVALID_FIELD", "证据类型只能是 agent 或 export")
    with lock(root):
        rows = evidence(root, aid)
        _cache._atomic_write_json(base(root) / "evidence" / f"{aid}.json", [*rows, {**row, "at": now(), "sampleSha": sample_sha(root, aid)}])


_FACTS_CACHE: dict[tuple[str, int], dict[str, dict[str, Any]]] = {}
STATE_NAMES = {"listed": "已收录", "specified": "规格完善", "sketched": "有效果示意", "pictured": "有图片或音视频示例", "previewable": "可动态预览", "copyable": "可换文案试演",
               "composable": "可组合调用", "agent": "Agent 已验证", "exported": "真实导出已验证"}


def states(root: Path, a: dict[str, Any], sample_index: dict[str, dict] | None = None, sketches: dict[str, dict] | None = None) -> dict[str, bool]:
    smp = sample_index if sample_index is not None else samples(root)
    m = smp.get(a["id"])
    spec = a.get("spec") or {}
    proof: set[str] = set()
    if a["id"] in smp and (rows := evidence(root, a["id"])):  # 只有真实样片会留下验证记录
        sha = sample_sha(root, a["id"])
        proof = {r["type"] for r in rows if r.get("sampleSha") == sha}
    from tools import look_media
    full = all(spec.get(k) for k in SPEC_PARTS if k != "adaptable" or a["kind"] == "style")  # 动效和手法本身就是一条规则，没有“可变部分”
    return {"listed": True, "specified": full, "sketched": bool(sketch(root, a, sketches, smp)), "pictured": bool(look_media.items(root, a["id"])), "previewable": bool(m),
            "copyable": bool(m and any(p.get("type") == "text" for p in m.get("params") or [])),
            "composable": bool(full and (a["kind"] in ("style", "craft") or (m and m.get("effect")))),
            "agent": "agent" in proof, "exported": "export" in proof}


def summary(root: Path) -> dict[str, Any]:
    index, smp, sk = load_all(root), samples(root), sketch_index(root)
    count: dict[str, dict[str, int]] = {}
    for a in index.values():
        row = count.setdefault(a["kind"], dict.fromkeys(STATE_NAMES, 0))
        for k, v in states(root, a, smp, sk).items():
            row[k] += v
    return {"counts": count, "stateNames": STATE_NAMES, "kinds": KIND_NAMES}


# ---------------------------------------------------------------- 非破坏性隔离注册表

_QUARANTINE_CACHE: dict[str, tuple[int, dict[str, Any]]] = {}


def quarantine_path(root: Path) -> Path:
    return base(root) / "quarantine.json"


def quarantine(root: Path) -> dict[str, Any]:
    """读取非破坏性 C 级素材隔离注册表（缺失或损坏时安全回退空表，不删改任何原文件）。"""
    f = quarantine_path(root)
    key = str(f)
    try:
        stamp = f.stat().st_mtime_ns
    except FileNotFoundError:
        _QUARANTINE_CACHE.pop(key, None)
        return {"version": 1, "updatedAt": "", "items": {}}
    cached = _QUARANTINE_CACHE.get(key)
    if not cached or cached[0] != stamp:
        raw = read_json(f, {}) or {}
        if not isinstance(raw, dict):
            raw = {}
        items = raw.get("items") if isinstance(raw.get("items"), dict) else {}
        data = {"version": int(raw.get("version") or 1), "updatedAt": str(raw.get("updatedAt") or ""), "items": items}
        cached = _QUARANTINE_CACHE[key] = (stamp, data)
    return cached[1]


def quarantine_items(root: Path) -> dict[str, dict[str, Any]]:
    return {str(k): v for k, v in (quarantine(root).get("items") or {}).items() if isinstance(v, dict)}


# ---------------------------------------------------------------- 收藏与最近使用

def user_state(root: Path) -> dict[str, Any]:
    d = read_json(Path(root) / ".workbench" / "library.json", {}) or {}
    return {
        "favorites": d.get("favorites") or [],
        "recent": d.get("recent") or [],
        "seen": d.get("seen") or [],
        "copied": d.get("copied") or [],
        "savedFilters": d.get("savedFilters") or [],
    }


def _clean_saved_filter(raw: dict[str, Any]) -> dict[str, Any]:
    name = _text(str(raw.get("name") or ""), "name", 60)
    if not name:
        raise LookError("INVALID_FIELD", "请填写筛选组合名称")
    dims_raw = raw.get("dims") if isinstance(raw.get("dims"), dict) else {}
    dims: dict[str, list[str]] = {}
    for k, vals in dims_raw.items():
        if not isinstance(vals, list):
            continue
        cleaned = [str(v).strip()[:40] for v in vals if str(v).strip()]
        if cleaned:
            dims[str(k)[:32]] = list(dict.fromkeys(cleaned))[:20]
    seed = json.dumps({"name": name, "field": raw.get("field") or "", "dims": dims, "q": raw.get("q") or "", "media": raw.get("media") or ""}, ensure_ascii=False, sort_keys=True)
    fid = str(raw.get("id") or "").strip()
    if not fid or not re.fullmatch(r"SF-[0-9a-f]{8}", fid):
        fid = f"SF-{hashlib.sha256(seed.encode()).hexdigest()[:8]}"
    return {
        "id": fid,
        "name": name,
        "field": str(raw.get("field") or "").strip()[:16],
        "dims": dims,
        "q": str(raw.get("q") or "").strip()[:200],
        "media": str(raw.get("media") or "").strip()[:32],
        "createdAt": now(),
    }


def save_filter(root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    """保存常用筛选组合到 .workbench/library.json（与 favorites/recent/seen 共处，不破坏原字段）。"""
    item = _clean_saved_filter(payload or {})
    with lock(root):
        d = user_state(root)
        rest = [x for x in d["savedFilters"] if isinstance(x, dict) and x.get("id") != item["id"]]
        d["savedFilters"] = [item, *rest][:50]
        _cache._atomic_write_json(Path(root) / ".workbench" / "library.json", d)
        return d


def drop_filter(root: Path, filter_id: str) -> dict[str, Any]:
    """删除指定的已保存筛选组合。"""
    fid = str(filter_id or "").strip()
    if not fid:
        raise LookError("INVALID_FIELD", "缺少筛选组合编号")
    with lock(root):
        d = user_state(root)
        d["savedFilters"] = [x for x in d["savedFilters"] if isinstance(x, dict) and x.get("id") != fid]
        _cache._atomic_write_json(Path(root) / ".workbench" / "library.json", d)
        return d


def mark(root: Path, *, favorite: str | None = None, on: bool = True, used: str | None = None, seen: str | None = None, copied: str | None = None, merge: list[str] | None = None) -> dict[str, Any]:
    with lock(root):
        d = user_state(root)
        known = set(all_ids(root))
        for i in filter(None, [favorite, used, seen, copied]):
            if i not in known:
                raise LookError("ASSET_NOT_FOUND", f"没有找到 {i}", 404)
        if favorite:
            d["favorites"] = [x for x in d["favorites"] if x != favorite]
            if on:
                d["favorites"].insert(0, favorite)
        if merge:
            d["favorites"] += [x for x in dict.fromkeys(merge) if x in known and x not in d["favorites"]]
        if used:
            d["recent"] = [used, *[x for x in d["recent"] if x != used]][:24]
        if seen:  # 看过和用过分开记
            d["seen"] = [seen, *[x for x in d["seen"] if x != seen]][:60]
        if copied:  # 复制也只是记录，不当成喜欢
            d["copied"] = [copied, *[x for x in d["copied"] if x != copied]][:60]
        _cache._atomic_write_json(Path(root) / ".workbench" / "library.json", d)
        return d


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="视频风格与动效库")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("verify")
    imp = sub.add_parser("import")
    imp.add_argument("file")
    imp.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "verify":
            f = source_file(ROOT)
            if not f:
                raise LookError("SOURCE_MISSING", "没有原始资料")
            rep = check_source(json.loads(f.read_text(encoding="utf-8")))
            print(json.dumps({**rep, **summary(ROOT)}, ensure_ascii=False, indent=2))
            return 1 if rep["problems"] else 0
        print(json.dumps(import_source(ROOT, Path(a.file), dry_run=a.dry_run), ensure_ascii=False, indent=2))
        return 0
    except LookError as exc:
        print(json.dumps({"code": exc.code, "error": exc.message, "details": exc.details}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
