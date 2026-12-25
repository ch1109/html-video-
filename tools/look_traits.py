"""看图选择（S34 W07）：不会说术语的人，从几张同题作品里点出喜欢哪一处。

特征词典和 47 张同题图的标注在 library/catalog/traits.json，由 AI 逐张看图判断；动态的取值来自各资产拆解。
选出来的每一处都写成一条规则（SEE-image-space-open），和目录条目、研究室规则走同一条应用路径。没选的不带。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import look_catalog as cat, look_library as lib, look_media as media, look_samples as smp

MEDIUMS = {"image": "图片", "motion": "动态"}


def words(root: Path) -> dict[str, Any]:
    return cat._cached(cat.folder(root) / "traits.json", lambda f: lib.read_json(f, {}) or {}, {})


def _images(root: Path, w: dict[str, Any], every: dict[str, Any]) -> list[dict[str, Any]]:
    """只收题目原文和画幅比例都一样的图，这样看到的差别才是画法的差别。"""
    rows, asks = [], {}
    for aid, vals in w["items"].items():
        if aid not in every:
            continue
        for x in media.view(root, aid):
            ask = media._ASK.search(x.get("prompt") or "")
            if x["type"] == "image" and x.get("subject") == w["subject"] and not x["missing"] and ask:
                key = (ask[1].strip(), round(x["width"] / x["height"], 2))
                asks[key] = asks.get(key, 0) + 1
                rows.append((key, {"id": aid, "name": every[aid]["name"], "url": x["url"], "alt": x.get("alt") or "", "tool": x.get("tool") or "", "traits": dict(zip([d["id"] for d in w["dims"]], vals))}))
                break
    main = max(asks, key=asks.get) if asks else None
    return [r for k, r in rows if k == main]


def _films(root: Path, w: dict[str, Any], every: dict[str, Any]) -> list[dict[str, Any]]:
    """只收能换上同一段示例文案的样片。有几处换不了的标出来，由页面提醒别把内容的差别当成动法。"""
    from tools import look_api
    test = next((t for t in look_api.tests(root) if t["id"] == w["test"]), None)
    if not test:
        return []
    rows, ids = [], [d["id"] for d in w["dims"]]
    for aid, m in lib.samples(root).items():
        tr = (every[aid].get("spec") or {}).get("traits") or {}
        texts = [p["key"] for p in m["params"] if p.get("type") == "text"]
        same = [k for k in smp.test_params(root, m, test) if k in texts]
        if aid[0] == "S" and texts and len(same) * 2 >= len(texts) and all(tr.get(i) for i in ids):
            rows.append({"id": aid, "name": every[aid]["name"], "aspects": m["aspects"], "duration": m["duration"], "same": len(same) >= 0.85 * len(texts), "traits": {i: tr[i] for i in ids}})
    return rows


def board(root: Path) -> dict[str, Any]:
    w = words(root)
    if not w:
        return {"mediums": {}}
    every, out = lib.load_all(root), {}
    for k, name in MEDIUMS.items():
        rows = (_images if k == "image" else _films)(root, w[k], every)
        have = {r["id"] for r in rows}
        out[k] = {"name": name, "dims": w[k]["dims"], "items": rows, "first": [i for i in w[k]["first"] if i in have], "subject": w[k].get("subject", ""), "test": w[k].get("test", "")}
    return {"mediums": out, "basis": "特征由 AI 看图标注，没有逐条经人确认"}


REF = re.compile(r"SEE-(image|motion)-([a-z]+)-([a-z]+)")


def rule(root: Path, ref: str) -> dict[str, Any]:
    """一处喜欢的特征 → 一条可以应用的规则。"""
    m = REF.fullmatch(ref)
    d = next((x for x in (words(root).get(m[1]) or {}).get("dims") or [] if x["id"] == m[2]), None) if m else None
    v = next((x for x in d["values"] if x["id"] == m[3]), None) if d else None
    if not v:
        raise lib.LookError("ASSET_NOT_FOUND", "没有这种特征", 404)
    return {"ref": ref, "kind": "trait", "lib": "", "name": f"{d['name']}：{v['name']}", "basis": "看图选出来的感觉",
            "items": [{"id": "r1", "dimension": f"{d['on']}.{m[1]}-{d['id']}", "dims": [d["on"]], "keep": f"{v['say']}。", "failure": "", "replace": [], "check": ""}], "exclude": []}


LEVELS = {"density": ("画面疏密", ("疏", "适中", "密")), "energy": ("动静", ("安静", "适中", "热闹")), "formality": ("正式程度", ("随意", "适中", "正式"))}


def of(root: Path, a: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """一件作品标过的特征。没标过的不猜。键相同才拿来比。"""
    from tools import look_recommend as rec
    w, out = words(root), {}
    img, own = (w.get("image") or {}).get("items", {}).get(a["id"]), (a.get("spec") or {}).get("traits") or {}
    for medium, vals in (("image", dict(zip([d["id"] for d in (w.get("image") or {}).get("dims") or []], img or []))), ("motion", own if a["kind"] in ("style", "effect") else {})):
        for d in (w.get(medium) or {}).get("dims") or []:
            v = next((x for x in d["values"] if x["id"] == vals.get(d["id"])), None)
            if v:
                out[f"{medium}-{d['id']}"] = {"dim": d["name"], "value": v["id"], "name": v["name"], "ref": f"SEE-{medium}-{d['id']}-{v['id']}"}
    f = rec.facets(root).get(a["id"])
    if f:
        out["mood"] = {"dim": "气质", "value": sorted(f["moods"]), "name": "、".join(f["moods"]), "ref": ""}
        out |= {k: {"dim": n, "value": f[k], "name": says[max(1, min(3, f[k])) - 1], "ref": ""} for k, (n, says) in LEVELS.items()}
    return out


def alike(root: Path, ids: list[str], still: bool = False) -> dict[str, Any]:
    """几件作品哪里一样、哪里不一样。只比每件都标过的项目，缺标注的照实说。still 表示正在看静态图，动法不列。"""
    every = lib.load_all(root)
    ids = [i for i in dict.fromkeys(ids or []) if i in every][:3]
    if len(ids) < 2:
        raise lib.LookError("INVALID_INPUT", "至少选两件才能比")
    rows = [of(root, every[i]) for i in ids]
    keys = [k for k in rows[0] if all(k in r for r in rows) and not (still and (k.startswith("motion-") or k == "energy"))]
    same, diff = [], []
    for k in keys:
        got = [r[k] for r in rows]
        if k == "mood":
            both = [m for m in rows[0][k]["value"] if all(m in g["value"] for g in got)]
            if both:
                same.append({"dim": got[0]["dim"], "name": "、".join(both), "ref": ""})
            if any(set(g["value"]) - set(both) for g in got):
                diff.append({"dim": got[0]["dim"], "values": [{"id": i, "name": "、".join(m for m in g["value"] if m not in both) or "没有别的", "ref": ""} for i, g in zip(ids, got)]})
        elif len({str(g["value"]) for g in got}) == 1:
            same.append({"dim": got[0]["dim"], "name": got[0]["name"], "ref": got[0]["ref"]})
        else:
            diff.append({"dim": got[0]["dim"], "values": [{"id": i, "name": g["name"], "ref": g["ref"]} for i, g in zip(ids, got)]})
    return {"ids": ids, "same": same, "diff": diff, "blank": [every[i]["name"] for i, r in zip(ids, rows) if not r], "basis": "特征由 AI 看图标注，没有逐条经人确认"}
