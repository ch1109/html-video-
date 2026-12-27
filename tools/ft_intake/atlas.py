"""Fxx 领域词表类校验与导入：research（Fxx-1）、terms（Fxx-2）、classify（Fxx-3）、blind（Fxx-5）。"""
from __future__ import annotations

import json
import re
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from tools import look_atlas as atlas, look_library as lib, look_taxonomy as tax
from tools.ft_intake.common import (
    IMAGE_AXES_NAMES,
    LookError,
    MAX_MD,
    _all_known_ids,
    _atomic_write_text,
    _check_done_marker,
    _check_text_safety,
    _digest,
    _infer_field,
    _read_json_file,
    _safe_file,
    _save_ledger,
    _track_write,
    _url_host,
    count_vars,
    load_ledger,
)

TERMS_STATE_MAP = {"独立": "own", "变体": "variant", "别名": "alias"}


# ---------------------------------------------------------------- 领域公共辅助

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


def _write_atlas_doc(path: Path, doc: dict[str, Any], terms: list[dict[str, Any]]) -> None:
    head = json.dumps({k: v for k, v in doc.items() if k != "terms"}, ensure_ascii=False, indent=1)[:-2]
    text = head + ',\n "terms": [\n' + ",\n".join("  " + json.dumps(t, ensure_ascii=False) for t in terms) + "\n ]\n}\n"
    _atomic_write_text(path, text)


def _check_term_core(
    t: dict[str, Any],
    *,
    label: str,
    tag: str,
    says_list: list[tuple[str, str]],
    bad: list[str],
) -> None:
    """校验锚点词/核心词条通用必填块：一句话、可辨认特征、容易混、通用提示词与双源链接。"""
    say = str(t.get("一句话") or "").strip()
    if not say or len(say) > 60:
        bad.append(f"{label}「{tag}」的一句话必填且 <=60 字")
    else:
        for prev_name, prev_say in says_list:
            if SequenceMatcher(None, say, prev_say).ratio() > 0.85:
                bad.append(f"{label}「{tag}」与「{prev_name}」的一句话几乎相同，疑似换名重复")
        says_list.append((tag, say))

    signs = t.get("可辨认的特征")
    if not isinstance(signs, list) or not (3 <= len(signs) <= 5):
        bad.append(f"{label}「{tag}」的「可辨认的特征」必须为 3–5 条")
    else:
        for s_idx, sg in enumerate(signs, 1):
            sgt = str(sg or "").strip()
            if not sgt or len(sgt) > 25:
                bad.append(f"{label}「{tag}」第 {s_idx} 条特征为空或超过 25 字")

    near = t.get("容易混")
    if not isinstance(near, list) or not near:
        bad.append(f"{label}「{tag}」缺少「容易混」对照")
    else:
        for n in near:
            if not isinstance(n, dict) or not str(n.get("词") or "").strip() or len(str(n.get("差在哪") or "").strip()) < 6:
                bad.append(f"{label}「{tag}」的「容易混」须写清词名和差在哪（>=6 字）")

    if count_vars(t.get("通用提示词")) < 2:
        bad.append(f"{label}「{tag}」的「通用提示词」至少需要 2 个【变量】")

    srcs = t.get("来源")
    if not isinstance(srcs, list) or len(srcs) < 2:
        bad.append(f"{label}「{tag}」至少需要 2 个不同网站的来源")
    else:
        hosts: set[str] = set()
        for s in srcs:
            h = _url_host(s.get("链接") if isinstance(s, dict) else "")
            says = str((s or {}).get("它怎么说") or "").strip() if isinstance(s, dict) else ""
            if not h or len(says) < 6:
                bad.append(f"{label}「{tag}」存在不合法来源或「它怎么说」过短")
            else:
                hosts.add(h)
        if len(hosts) < 2:
            bad.append(f"{label}「{tag}」的来源域名不足 2 个不同网站")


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


# ---------------------------------------------------------------- 1. Fxx-1 领域研究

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
        if fid != "01" and dim_names:
            overlap = dim_names & IMAGE_AXES_NAMES
            if len(overlap) >= 3 and len(overlap) / len(dim_names) >= 0.6:
                bad.append(f"维度疑似照搬图片风格 01 维度（重合：{'、'.join(sorted(overlap))}），请按本领域重设")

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
            tag = name or str(idx)
            sub = str(t.get("小类") or "").strip()
            if sub_ids and sub not in sub_ids:
                bad.append(f"锚点词「{tag}」的小类「{sub}」不在已定义小类中")
            dv = t.get("维度取值")
            if not isinstance(dv, dict) or not dv:
                bad.append(f"锚点词「{tag}」缺少「维度取值」")
            elif dim_names and (odd := set(dv) - dim_names):
                bad.append(f"锚点词「{tag}」使用了未定义维度：{'、'.join(sorted(odd))}")
            plain = t.get("大白话说法")
            if not isinstance(plain, list) or not [x for x in plain if str(x).strip()]:
                bad.append(f"锚点词「{tag}」缺少「大白话说法」")
            _check_term_core(t, label="锚点词", tag=tag, says_list=says_list, bad=bad)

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
            "v": 1, "field": fid, "name": d["领域"].strip(), "say": d["一句话"].strip(),
            "source": tid, "axes": axes, "groups": groups, "subs": subs,
            "boundaries": d["边界"], "sample": d["样例形式"], "terms": terms,
        }
        if existing_atlas.is_file():
            prev = lib.read_json(existing_atlas, {}) or {}
            if prev.get("source") != tid:
                raise LookError("CONFLICT", f"{atlas_rel} 已存在且来源不是 {tid}，拒绝覆盖", 409)
        _write_atlas_doc(existing_atlas, atlas_doc, terms)

        asks_written = False
        if not existing_asks.is_file():
            asks_doc = {
                "note": f"领域 {fid}（{d['领域']}）20 句大白话盲测题，在 F-2 考据前由 {tid} 冻结，之后不照结果改题。目标 Top-5 命中 >=16/20。",
                "field": fid, "task": tid, "frozenAt": lib.now()[:10],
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


# ---------------------------------------------------------------- 1B. Fxx-2 补全核心词条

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
        tag = name or str(idx)

        verdict = str(t.get("结论") or "独立").strip()
        if verdict not in TERMS_STATE_MAP:
            bad.append(f"词条「{tag}」的结论只能是 独立 / 变体 / 别名（收到：{verdict}）")

        sub = str(t.get("小类") or "").strip()
        if sub not in valid_subs:
            bad.append(f"词条「{tag}」的小类「{sub}」不在领域 {fid} 已确认小类中")

        dv = t.get("维度取值")
        if not isinstance(dv, dict) or not dv:
            bad.append(f"词条「{tag}」缺少「维度取值」")
        else:
            for dk, val in dv.items():
                if dk not in valid_dims:
                    bad.append(f"词条「{tag}」使用了未定义维度「{dk}」")
                elif valid_dims[dk]:
                    vals = val if isinstance(val, list) else [val]
                    if not vals or any(str(v) not in valid_dims[dk] for v in vals):
                        bad.append(f"词条「{tag}」维度「{dk}」取值非法：{val}")

        plain = t.get("大白话说法")
        if not isinstance(plain, list) or not [x for x in plain if str(x).strip()]:
            bad.append(f"词条「{tag}」缺少「大白话说法」")

        if verdict in ("变体", "别名"):
            to_name = str(t.get("归到") or "").strip()
            if not to_name or to_name == name or to_name not in (existing_names | batch_own_names):
                bad.append(f"词条「{tag}」为{verdict}，须在「归到」写明已存在的本名词条")
            if len(str(t.get("理由") or "").strip()) < 8:
                bad.append(f"词条「{tag}」为{verdict}，须写明理由（>=8 字）")

        if verdict == "别名":
            srcs = t.get("来源")
            if not isinstance(srcs, list) or not srcs:
                bad.append(f"别名词条「{tag}」至少需要 1 个合法来源")
            else:
                hosts = {
                    _url_host(s.get("链接"))
                    for s in srcs
                    if isinstance(s, dict) and _url_host(s.get("链接")) and len(str(s.get("它怎么说") or "").strip()) >= 6
                }
                if not hosts:
                    bad.append(f"别名词条「{tag}」缺少合法链接或「它怎么说」过短")
            continue

        _check_term_core(t, label="词条", tag=tag, says_list=says_list, bad=bad)

    return {"kind": "terms", "task": tid, "field": fid, "ok": not bad, "bad": bad, "warn": warn, "data": d}


def import_terms(root: Path, folder: Path, *, field_id: str = "", task_id: str = "") -> dict[str, Any]:
    """导入 Fxx-2 补全核心词条：顺序分配全局唯一 Wxxxx，幂等追加写入 library/atlas/<field>.json 并支持 rollback。"""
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
                term_obj["to"] = name_to_wid[str(t.get("归到") or "").strip()]
                term_obj["why"] = str(t.get("理由") or "").strip()
            added_terms.append(term_obj)

        _write_atlas_doc(atlas_path, cur, [*(cur.get("terms") or []), *added_terms])
        return len(added_terms)

    with lib.lock(root):
        added, files = _track_write(root, tid, [atlas_rel], _do)
        led["items"][key] = {"task": tid, "kind": "terms", "field": fid, "digest": digest, "files": files, "at": lib.now()}
        led["tasks"][tid] = {"state": "accepted", "kind": "terms", "at": lib.now()}
        _save_ledger(root, led)
    return {"task": tid, "key": key, "done": True, "same": False, "field": fid, "added": added}


# ---------------------------------------------------------------- 2. Fxx-3 重新归类与双模型对账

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
        if not main_pos:
            bad.append(f"{aid} 缺少「主位置」")
        elif subs and main_pos not in subs and not bool(r.get("拿不准")):
            bad.append(f"{aid} 的主位置「{main_pos}」不在已确认小类中")

        also = r.get("也算") or []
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

    if expect:
        got_set = set(seen_ids)
        missing, extra = sorted(expect - got_set), sorted(got_set - expect)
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
        bad.append(f"两份归类编号集合不一致（仅 A 有：{sorted(ids_a - ids_b)[:5]}；仅 B 有：{sorted(ids_b - ids_a)[:5]}）")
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
        rn_a, rn_b = str(a.get("建议改名") or "").strip(), str(b.get("建议改名") or "").strip()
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
        "ok": True, "passed": passed, "field": fid, "total": total, "agreed": agreed,
        "agreementRate": rate, "threshold": threshold, "bad": bad, "conflicts": conflicts,
        "uncertain": uncertain, "unfit": unfit, "renames": renames, "markdown": "\n".join(lines) + "\n",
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
            "v": 1, "field": fid, "task": tid, "sourceKey": key, "at": lib.now(),
            "items": res["data"]["归类"], "unfit": res["data"].get("方案放不下的") or [],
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
    return atlas.folder(root) / ("asks.json" if field_id == "01" else f"asks-{field_id}.json")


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
                t["id"] in expected or t["name"] in expected or (t.get("sub") in expected)
                or (sub_names.get(t.get("sub") or "") in expected)
                or any(
                    w in t["name"] or t["name"] in w or (t.get("sub") and w == t["sub"])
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
            want = answer_key.get(c.get("组"))
            got = [str(x).strip() for x in (c.get("答案") or [])]
            if want and got == [str(x).strip() for x in want]:
                dis_hits += 1
                if c.get("猜的"):
                    dis_guessed += 1

    scores = {
        "top5Hits": top5_hits, "top5Total": top5_total,
        "top5Pass": top5_hits >= 16 if top5_total == 20 else None,
        "discriminateHits": dis_hits, "discriminateTotal": 10 if dis_hits is not None else 0,
        "discriminatePass": dis_hits >= 8 if dis_hits is not None else None,
        "guessedRight": dis_guessed, "top5Detail": top5_detail,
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
