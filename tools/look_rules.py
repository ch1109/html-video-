"""可以单独借用的规则（S34）：目录条目（V01-02@2.1）、研究室里用户确认过的规则（RS-…@2）、看图选出的特征（SEE-image-space-open）、专业词条（W0001@1）共用一种写法。

作品里保存的是当时的文字快照。来源以后改了、撤权或删了，旧作品仍按原文执行，并标明来源已失效。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import look_atlas as atlas, look_catalog as cat, look_library as lib, look_taxonomy as tax, look_traits as traits

LookError = lib.LookError
REF = re.compile(r"(?P<entry>[VMCDAX]\d{2}-\d{2})(?:@(?P<cat>\d+(?:\.\d+){1,2}))?|(?P<research>RS-\d{8}-\d{2,4})(?:@(?P<rev>\d+))?|(?P<term>W\d{4})(?:@(?P<trev>\d+))?|(?P<see>SEE-[a-z]+-[a-z]+-[a-z]+)")
ONLY_ONE = {"V01": "画法", "V02": "版面风格", "M02": "动态风格", "X01": "整片风格"}  # 同一处只能有一种
MAX_RULES, MAX_EXCLUDE = 20, 20
# 规则维度的第一段 → 作品的 10 个维度。认不出就不参与冲突检查
PREFIX = {"motion": "motion", "layout": "layout", "composition": "layout", "space": "layout", "type": "type", "font": "type", "text": "type", "color": "color", "palette": "color",
          "material": "material", "texture": "material", "light": "material", "line": "material", "shape": "material", "camera": "camera", "rhythm": "rhythm", "timing": "rhythm", "tempo": "rhythm",
          "transition": "transition", "edit": "transition", "sound": "sound", "audio": "sound", "voice": "sound", "narrative": "narrative", "story": "narrative", "copy": "narrative", "interaction": "motion"}
WORDS = {"black_background": "黑底", "page_flip": "翻页", "dark_background": "深色底", "flicker": "闪烁", "glitch": "故障", "neon": "霓虹", "particles": "粒子", "typewriter": "打字机"}


def dim_of(dimension: str) -> str:
    return PREFIX.get(str(dimension or "").split(".")[0].lower(), "")


def say(word: str) -> str:
    """排除项写成人话。英文代号有对应说法就换，没有就原样保留。"""
    w = str(word or "").strip()
    return WORDS.get(w.lower().replace("-", "_").replace(" ", "_"), w)


def _entry(root: Path, eid: str, version: str = "") -> dict[str, Any]:
    """version 是作品存下时的目录版本；目录以后更新了，旧作品仍按当时那一版。"""
    e = cat.entry(root, eid, version)
    dims = (tax.libs(root).get(e["lib"]) or {}).get("dims") or []
    return {"ref": f"{eid}@{version or cat.current(root)}", "kind": "entry", "lib": e["lib"], "name": e["name"], "basis": "通用方法，不是从某个作品测出来的",
            "items": [{"id": "r1", "dimension": "", "dims": list(dims), "keep": f"{e['rule']}。", "failure": "", "replace": [], "check": e["example"]}], "exclude": [], **({"needs": e["needs"]} if e["needs"] else {})}


def _research(root: Path, m: re.Match[str], picked: list[str], owner: str) -> dict[str, Any]:
    try:
        from tools import research
    except ImportError as exc:
        raise LookError("ASSET_NOT_FOUND", "没有找到这条研究成果", 404) from exc
    card = research.usable(root, m["research"], int(m["rev"]) if m["rev"] else None, owner=owner)
    rows = [r for r in card["rules"] if not picked or r["id"] in picked]
    if not rows or set(picked) - {r["id"] for r in rows}:
        raise LookError("INVALID_SELECTION", f"「{card['name']}」里没有选中的这条规则，可能已改过版本")
    return {"ref": f"{m['research']}@{card['version']}", "kind": "research", "lib": "", "name": card["name"], "basis": "你确认过的个人规则",
            "items": [{"id": r["id"], "dimension": r["dimension"], "dims": [d] if (d := dim_of(r["dimension"])) else [], "keep": r["keep"], "failure": r.get("failure", ""),
                       "replace": r.get("replace") or [], "check": ""} for r in rows],
            "exclude": list(dict.fromkeys(say(x) for x in [*(card.get("exclude") or []), *[y for r in rows for y in r.get("exclude") or []]]))}


def freeze(root: Path, raw: Any, *, known: dict[str, dict[str, Any]] | None = None, owner: str = "local") -> list[dict[str, Any]]:
    """校验并固定版本。来源已经读不到时，只认这部作品自己存过的旧快照，不接受请求里带来的文字。"""
    if not isinstance(raw or [], list) or len(raw or []) > MAX_RULES:
        raise LookError("INVALID_SELECTION", f"单独借用的规则最多 {MAX_RULES} 条")
    out = []
    for x in raw or []:
        m = REF.fullmatch(str((x or {}).get("ref") or "")) if isinstance(x, dict) else None
        if not m:
            raise LookError("INVALID_ID", "规则的编号无效")
        picked = [str(i) for i in x.get("rules") or []]
        try:
            row = _entry(root, m["entry"], m["cat"] or "") if m["entry"] else traits.rule(root, m["see"]) if m["see"] else atlas.rule(root, m["term"], int(m["trev"]) if m["trev"] else None) if m["term"] else _research(root, m, picked, owner)
        except LookError as exc:
            old = (known or {}).get(key({"ref": x["ref"], "items": [{"id": i} for i in picked]}))
            if exc.status != 404 or not old:
                raise
            row = {**old, "gone": True}
        if any(key(row) == key(y) for y in out):
            continue
        out.append({**row, "rules": [i["id"] for i in row["items"]]})
    return out


def newest(root: Path, ref: str, owner: str = "local") -> str:
    """这条规则现在的最新写法。没变过、来源没了，都返回空。"""
    m = REF.fullmatch(ref)
    if m["see"]:
        return ""
    try:
        if m["term"]:
            now = atlas.rule(root, m["term"])["ref"]
            return now if m["trev"] and now != ref else ""
        if m["entry"]:
            if (m["cat"] or cat.current(root)) == cat.current(root) or cat.entry(root, m["entry"], m["cat"])["rule"] == cat.entry(root, m["entry"])["rule"]:
                return ""
            return f"{m['entry']}@{cat.current(root)}"
        from tools import research
        n = research.usable(root, m["research"], owner=owner)["version"]
        return f"{m['research']}@{n}" if m["rev"] and n > int(m["rev"]) else ""
    except LookError:
        return ""


def key(row: dict[str, Any]) -> str:
    return f"{row['ref']}#{','.join(sorted(i['id'] for i in row['items']))}"


def excludes(raw: Any) -> list[str]:
    if not isinstance(raw or [], list) or len(raw or []) > MAX_EXCLUDE or any(not isinstance(x, str) or len(x) > 80 for x in raw or []):
        raise LookError("INVALID_SELECTION", f"“不要什么”最多 {MAX_EXCLUDE} 条，每条 80 字以内")
    return list(dict.fromkeys(s for x in raw or [] if (s := say(x))))


def check(rules: list[dict[str, Any]], exclude: list[str], locks: set[str], span: dict[str, Any], style_text: dict[str, str], conflict: Any, names: dict[str, str]) -> None:
    """单独借用的规则之间、和锁定项、和“不要什么”是否打架。"""
    from tools import look_recommend as rec
    taken: dict[str, str] = {}
    axes: dict[str, tuple[dict[str, Any] | None, list[str]]] = {}
    for r in rules:
        if what := ONLY_ONE.get(r["lib"]):
            if r["lib"] in taken:
                conflict("SAME_KIND", True, f"同一处选了两种{what}：「{taken[r['lib']]}」和「{r['name']}」", "只留一种，或分别用在不同的镜头", **span)
            taken[r["lib"]] = r["name"]
            if r["lib"] == "V01":
                axes.setdefault("01:medium", (atlas.AXES["medium"], []))[1].append(r["name"])
        elif ax := r.get("axis"):
            key_ax = f"{r.get('field') or '01'}:{ax}"
            meta = r.get("axisMeta") or atlas.AXES.get(ax)
            axes.setdefault(key_ax, (meta, []))[1].append(r["name"])
        for i in r["items"]:
            hit = set(i["dims"]) & locks
            if hit and hit == set(i["dims"]):
                conflict("RULE_LOCKED", True, f"「{r['name']}」要改{'、'.join(names[d] for d in i['dims'])}，但你锁定了不许改", "解除锁定，或去掉这条规则", **span)
            elif hit:
                conflict("RULE_PART", False, f"「{r['name']}」里和{'、'.join(names[d] for d in i['dims'] if d in hit)}有关的部分不生效，因为已锁定", "不用处理，锁定优先", **span)
            if i["dimension"]:
                k = "dim:" + i["dimension"]
                if k in taken and taken[k] != r["name"]:
                    conflict("SAME_DIM", True, f"「{taken[k]}」和「{r['name']}」都在规定同一件事（{names.get(dim_of(i['dimension']), i['dimension'])}）", "只留一条，或分别用在不同的镜头", **span)
                taken[k] = r["name"]
    for key_ax, (meta, picked) in axes.items():  # 不同维度随便叠；同一维度有的只能一个，有的多了会互相冲淡
        ax_id = key_ax.split(":", 1)[1]
        a = meta or atlas.AXES.get(ax_id) or {"name": ax_id, "one": False}
        if len(picked) > 1:
            said = "、".join(f"「{n}」" for n in picked)
            one = bool(a.get("one"))
            conflict("SAME_AXIS", one, f"同一处选了 {len(picked)} 种{a['name']}：{said}" + ("" if one else "，特征会互相冲淡"), "只留一种，或分别用在不同的镜头" if one else "分清主次，或只留一种", **span)
    for word in exclude:
        concepts = rec.concepts_in(word)
        texts = [(r["name"], " ".join(i["keep"] for i in r["items"])) for r in rules] + list(style_text.items())
        for name, text in texts:
            clean = rec.NEGATION.sub(" ", text)  # “不要黑底”这句话本身不算用了黑底
            if word in clean or concepts and concepts & rec.concepts_in(clean):
                conflict("EXCLUDED", True, f"你写了不要「{word}」，但「{name}」正好要用它", "去掉这条“不要”，或换掉它", **span)


def checkable(word: str) -> bool:
    from tools import look_recommend as rec
    return bool(rec.concepts_in(word))
