#!/usr/bin/env python3
"""风格库的内容建设（S31）：查缺、备料、批量入库、质量检查。新收录的资产也走这一套。

用法：
    .venv/bin/python tools/look_analysis.py gaps [--kind style] [--json]    # 完整度清单与缺失项
    .venv/bin/python tools/look_analysis.py packet S201 …  --out 目录         # 备料：源码、实测数据、关键帧拼图
    .venv/bin/python tools/look_analysis.py import 稿件.txt … [--dry-run]     # 校验后入库，人工改过的字段不动
    .venv/bin/python tools/look_analysis.py check [编号 …]                   # 提示词、重复度、过期、引用
    .venv/bin/python tools/look_analysis.py stale                            # 画面改过、内容还没重新分析的

稿件格式：每条以 `== 编号` 开头，一行一个字段，列表用 ` | ` 分开，对象的各部分用 ` :: ` 分开，见 FIELDS。
英文写在字段名前加 `en.`。时间、颜色、文案写成 {t:1.2}、{c:#12161f}、{x:原文}，参数改了提示词会跟着变。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib, look_media, look_prompts  # noqa: E402

LookError = lib.LookError
TEXT = {"一句": "oneLine", "过程": "plain", "专业": "pro", "原理": "principle", "视线": "attention", "情绪": "mood", "策略": "strategy", "可见": "shows"}
LIST = {"不能丢": "core", "可变": "adaptable", "自由": "free", "限制": "limits", "避免": "avoid", "核对": "checks", "看片": "judge", "构造": "build", "错误": "mistakes", "说法": "aliases", "不适合": "unfit", "步骤": "steps"}
ROWS = {"术语": ("terms", ("zh", "en", "note")), "案例": ("cases", ("title", "scene", "motion", "use")), "变体": ("variants", ("name", "keep", "change", "fit", "how")), "搭配": ("pairs", ("id", "why", "order"))}
DIM_ZH = {"构图": "layout", "字体": "type", "色彩": "color", "材质": "material", "运动": "motion", "镜头": "camera", "节奏": "rhythm", "转场": "transition", "声音": "sound", "叙事": "narrative"}
FIT_ZH = {"类型": "types", "主题": "topics", "阶段": "stage", "时长": "seconds", "密度": "density", "素材": "assets", "节奏": "pace"}
TECH_ZH = {"原理": "principle", "何时用": "when", "何时不用": "whenNot", "参数": "params", "坑": "pitfalls", "计时": "timing", "导出": "export"}
FIELDS = {"文字": TEXT, "列表": LIST, "对象": {k: v[0] for k, v in ROWS.items()}, "维度": DIM_ZH, "适合": FIT_ZH, "技术": TECH_ZH}
# 稿件没单独写依据时的默认标注：构造和时间来自源码，观感类是推断，案例和变体是建议
CLAIMS = {"tech": {"oneLine": "source", "cases": "idea", "fit": "inferred"},
          **dict.fromkeys(("style", "effect"), {"oneLine": "observed", "build": "source", "phases": "source", "principle": "inferred", "cases": "idea", "variants": "idea", "fit": "inferred"})}
PHASE = re.compile(r"^(\d*\.?\d+)-(\d*\.?\d+)\s+(.*)$")
split = lambda s, sep="|": [x.strip() for x in s.split(sep) if x.strip()]


def _field(spec: dict[str, Any], key: str, val: str) -> None:
    if key in TEXT:
        spec[TEXT[key]] = val
    elif key in LIST:
        spec.setdefault(LIST[key], []).extend(split(val))
    elif key in ROWS:
        name, cols = ROWS[key]
        spec.setdefault(name, []).extend(dict(zip(cols, split(r, "::"))) for r in split(val))
    elif key == "特征":
        spec["traits"] = dict(x.split("=") for x in val.split())
    elif key == "依据":
        spec["claims"] = dict(x.split("=") for x in val.split())
    elif key == "阶段":
        for r in split(val):
            m = PHASE.match(r)
            if not m:
                raise LookError("BAD_DRAFT", f"阶段须写“起-止 动作”：{r[:30]}")
            parts = split(m[3], "~")
            p: dict[str, Any] = {"from": float(m[1]), "to": float(m[2]), "action": parts[0]}
            for x in parts[1:]:
                k = {"态": "state", "因": "purpose", "法": "how", "声": "sound", "触": "trigger"}.get(x[0])
                if not k or x[1:2] not in "：:":
                    raise LookError("BAD_DRAFT", f"阶段的附注须以 态：因：法：声：触：开头：{x[:20]}")
                p[k] = x[2:].strip()
            spec.setdefault("phases", []).append(p)
    elif key.startswith("维度."):
        rule, *note = split(val, "~")
        d = DIM_ZH[key[3:]]
        spec.setdefault("dims", {})[d] = rule
        for x in note:
            k = {"因": "why", "参": "params", "需": "needs", "冲": "clash"}[x[0]]
            spec.setdefault("dimNotes", {}).setdefault(d, {})[k] = x[2:].strip()
    elif key.startswith("适合."):
        spec.setdefault("fit", {})[FIT_ZH[key[3:]]] = val
    elif key.startswith("技术."):
        k = TECH_ZH[key[3:]]
        t = spec.setdefault("tech", {})
        if k == "params":
            t.setdefault(k, []).extend(dict(zip(("name", "value", "effect"), split(r, "::"))) for r in split(val))
        elif k == "pitfalls":
            t.setdefault(k, []).extend(dict(zip(("wrong", "fix"), split(r, "::"))) for r in split(val))
        else:
            t[k] = split(val) if k in ("when", "whenNot") else val
    elif key == "名称":
        spec["name"] = val
    else:
        raise LookError("BAD_DRAFT", f"不认识字段「{key}」")


def parse(text: str) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    cur, last = None, None
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        if line.startswith("== "):
            cur = line[3:].split()[0]
            if cur in out:
                raise LookError("BAD_DRAFT", f"{cur} 写了两次（第 {n} 行）")
            out[cur], last = {}, None
            continue
        if cur is None:
            raise LookError("BAD_DRAFT", f"第 {n} 行之前要先写 == 编号")
        if line.startswith("- ") and last:
            _field(out[cur].setdefault("en", {}) if last[0] else out[cur], last[1], line[2:].replace("|", "｜"))
            continue
        m = re.match(r"^(en\.)?([^\s:：]{1,8}?)[:：]\s*(.*)$", line)
        if not m:
            raise LookError("BAD_DRAFT", f"第 {n} 行看不懂：{line[:40]}")
        last = (bool(m[1]), m[2])
        try:
            if m[3]:
                _field(out[cur].setdefault("en", {}) if m[1] else out[cur], m[2], m[3])
        except (KeyError, ValueError) as exc:
            raise LookError("BAD_DRAFT", f"{cur} 第 {n} 行「{m[2]}」格式不对：{exc}") from exc
    return out


def import_drafts(root: Path, drafts: dict[str, dict[str, Any]], *, dry_run: bool = False) -> dict[str, Any]:
    """入库为新一版，标 AI 推断。人工确认过的规格不整体覆盖，只补它缺的部分；内容没变就不产生新版本。"""
    rep: dict[str, Any] = {"saved": [], "same": [], "kept": {}, "failed": {}}
    for aid, raw in drafts.items():
        try:
            cur = lib.get(root, aid)
            clean = lib._spec({"claims": CLAIMS[cur["kind"]], **raw})
            have = cur.get("spec") or {}
            human = human_keys(root, aid)
            patch = {}
            for k, v in clean.items():
                if k in human and have.get(k):
                    rep["kept"].setdefault(aid, []).append(k)
                elif have.get(k) != v:
                    patch[k] = v
            if not patch:
                rep["same"].append(aid)
                continue
            _tokens(root, aid, clean)
            if not dry_run:
                lib.save(root, aid, {"spec": patch}, base_revision=cur["revision"], by="agent", basis="ai", note="拆解：依据源码与画面补全规格")
            rep["saved"].append(aid)
        except LookError as exc:
            rep["failed"][aid] = exc.message
    return rep


def human_keys(root: Path, aid: str) -> set[str]:
    """用户亲手写过或采纳过的规格字段。逐条修订比对，只算真正改动的键。"""
    out, spec = set(), {}
    for r in lib.revisions(root, aid):
        new = r["patch"].get("spec")
        if isinstance(new, dict):
            if r["basis"] == "human":
                out |= {k for k, v in new.items() if spec.get(k) != v}
            spec = new if r.get("replace") else {**spec, **new}
    return out


def _tokens(root: Path, aid: str, spec: dict[str, Any]) -> None:
    """占位里的颜色、文案、参数要真的存在，时间不能超出片长。"""
    s = look_prompts.subject(root, aid)
    m = s["manifest"]
    if not m:
        return
    ps = m.get("params") or []
    colors = {str(p["default"]).lower() for p in ps if p["type"] == "color"}
    texts, keys = {p["default"] for p in ps if p["type"] == "text"}, {p["key"] for p in ps}
    sketch = bool(m.get("sketch"))
    for kind, raw in look_prompts.TOKEN.findall(json.dumps(spec, ensure_ascii=False)):
        raw = json.loads(f'"{raw}"')
        if kind == "t" and any(float(x) > m["duration"] + 0.01 for x in raw.split("-")):
            raise LookError("BAD_TOKEN", f"时间 {raw} 超出片长 {m['duration']} 秒")
        if kind == "x" and raw not in texts:
            raise LookError("BAD_TOKEN", f"画面里没有可换的文案「{raw}」")
        if kind == "p" and raw not in keys:
            raise LookError("BAD_TOKEN", f"没有参数 {raw}")
        if kind == "c" and sketch and raw.lower() not in colors and raw.lower() not in _source_colors(root, s["shown"]):
            raise LookError("BAD_TOKEN", f"源码里没有颜色 {raw}")


def _source_colors(root: Path, sid: str) -> set[str]:
    from tools import look_sketch
    b = look_sketch.blocks(root).get(sid)
    return {p["default"].lower() for p in look_sketch.literals(b["code"]) if p["type"] == "color"} if b else set()


NEED = {
    "style": ("oneLine", "plain", "pro", "principle", "attention", "mood", "traits", "aliases", "terms", "core", "adaptable", "mistakes", "build", "phases", "dims", "fit", "unfit", "cases", "variants", "checks", "limits", "free"),
    "effect": ("oneLine", "plain", "pro", "principle", "traits", "aliases", "terms", "core", "mistakes", "build", "phases", "dims", "fit", "unfit", "cases", "variants", "checks", "limits", "free"),
    "tech": ("oneLine", "plain", "aliases", "tech", "fit", "unfit", "cases"),
    "craft": ("oneLine", "plain", "core", "mistakes", "aliases", "detail", "dims", "fit", "unfit", "cases", "limits"),
}
# 从开源成果改造、能播能调的动效：以画面为准，文字只要用得上的几项
NEED_OPEN = ("oneLine", "plain", "traits", "aliases", "core", "mistakes", "build", "phases", "fit", "unfit", "checks", "limits")


def need(a: dict[str, Any], smp: dict[str, Any]) -> tuple[str, ...]:
    return NEED_OPEN if a["kind"] == "effect" and ((smp.get(a["id"]) or {}).get("source") or {}).get("open") else NEED[a["kind"]]


NEED_ZH = {"oneLine": "一句话", "plain": "通俗过程", "pro": "专业描述", "principle": "视觉原理", "attention": "视线引导", "mood": "情绪作用", "traits": "特征", "aliases": "日常说法", "terms": "术语", "core": "不能丢的特征", "adaptable": "可调整",
           "mistakes": "常见错误", "build": "画面构造", "phases": "时间轴", "dims": "设计维度", "fit": "适用场景", "unfit": "不适用", "cases": "创作案例", "variants": "创意变体", "checks": "验收标准", "limits": "限制", "free": "自由发挥", "tech": "技术说明", "detail": "专业字段"}
MEDIA = {"sample": "可执行样片", "sketch": "可执行示意", "borrowed": "借用配套风格的画面", "recording": "真实运行录像", "simulated": "模拟画面", "example": "图片或音视频示例", "still": "只有文字"}


def media_kind(root: Path, a: dict[str, Any], smp: dict | None = None, sk: dict | None = None) -> str:
    smp = lib.samples(root) if smp is None else smp
    if a["id"] in smp:
        return "sample"
    if a["kind"] == "tech":
        d = lib.tech_demos(root, a)
        return "still" if not any(x["loop"] for x in d) else "simulated" if all(x["basis"] == "simulated" for x in d) else "recording"
    k = lib.sketch(root, a, sk, smp)
    if not k and look_media.items(root, a["id"]):
        return "example"
    return "still" if not k else "sketch" if k["from"] == a["id"] else "borrowed"


def gaps(root: Path, kind: str = "") -> dict[str, Any]:
    smp, sk, rows = lib.samples(root), lib.sketch_index(root), []
    old = set(stale(root))
    for i, a in lib.load_all(root).items():
        if kind and a["kind"] != kind:
            continue
        spec = a.get("spec") or {}
        want = need(a, smp)
        miss = [k for k in want if not spec.get(k)]
        rows.append({"id": i, "name": a["name"], "kind": a["kind"], "media": media_kind(root, a, smp, sk), "missing": miss, "english": bool((spec.get("en") or {}).get("oneLine")),
                     "stale": i in old, "score": round(100 * (1 - len(miss) / len(want)))})
    tally: dict[str, dict[str, int]] = {}
    for r in rows:
        t = tally.setdefault(r["kind"], defaultdict(int))
        t["total"] += 1
        t["complete"] += not r["missing"]
        t["english"] += r["english"]
        t["stale"] += r["stale"]
        t[r["media"]] += 1
    return {"summary": {k: dict(v) for k, v in tally.items()}, "items": rows, "names": NEED_ZH, "media": MEDIA}


def stale(root: Path) -> list[str]:
    """分析时的画面摘要写在修订时间里：画面源码比最近一次规格修订新，就提示重新分析。"""
    from tools import look_facts
    old = lib.facts(root)
    changed = {i for i, s in look_facts.sources(root).items() if (old.get(i) or {}).get("sha") not in (None, s["sha"])}
    return sorted({i.split("-")[0] for i in changed})


def packet(root: Path, ids: list[str], out: Path) -> list[str]:
    from tools import look_sketch
    out.mkdir(parents=True, exist_ok=True)
    src, done = look_sketch.blocks(root), []
    for i in ids:
        s = look_prompts.subject(root, i)
        a, f = s["asset"], s["facts"]
        code = src[s["shown"]]["code"] if s["shown"] in src else "（见 library/samples 或 library/techdemos/src）"
        body = {"id": i, "name": a["name"], "line": a.get(lib.MAIN[a["kind"]]), "prompt": a.get("prompt"), "shown": s["shown"],
                "facts": {k: f.get(k) for k in ("seconds", "peaks", "holds", "palette", "light", "loop", "cues", "sharp")}, "params": [{k: p.get(k) for k in ("key", "label", "default")} for p in (s["manifest"] or {}).get("params") or []]}
        (out / f"{i}.md").write_text(json.dumps(body, ensure_ascii=False, indent=1) + "\n\n```js\n" + code + "\n```\n", encoding="utf-8")
        done.append(i)
    if shown := [i for i in dict.fromkeys(look_prompts.subject(root, x)["shown"] for x in ids) if i in src]:
        look_sketch.sheet(root, shown, out / "sheet.jpg", times=(0.2, 0.9, 1.6, 2.3, 3.0, 3.7), cols=6, tile=320)
    return done


def grams(s: str) -> set[str]:
    s = re.sub(r"[\s\d\W_]+", "", s)
    return {s[k:k + 4] for k in range(len(s) - 3)}


def check(root: Path, ids: list[str] | None = None) -> dict[str, Any]:
    bad: dict[str, list[str]] = {}
    every, smp = lib.load_all(root), lib.samples(root)
    pool: dict[str, set[str]] = {}
    for i, a in every.items():
        spec = a.get("spec") or {}
        if spec.get("plain"):
            pool[i] = grams("".join([spec["plain"], *(spec.get("build") or []), *(spec.get("dims") or {}).values()]))
    for i in ids or every:
        a, spec = every[i], every[i].get("spec") or {}
        rows = [f"缺：{'、'.join(NEED_ZH[k] for k in miss)}"] if (miss := [k for k in need(a, smp) if not spec.get(k)]) else []
        if spec.get("oneLine") or spec.get("tech"):
            rows += look_prompts.lint(root, i)
        try:
            _tokens(root, i, spec)
        except LookError as exc:
            rows.append(exc.message)
        rows += [f"搭配引用了不存在的 {p['id']}" for p in spec.get("pairs") or [] if p["id"] not in every]
        if i in pool and len(pool[i]) > 60:
            near = max(((len(pool[i] & g) / len(pool[i] | g), j) for j, g in pool.items() if j != i), default=(0, ""))
            if near[0] > 0.3:
                rows.append(f"与 {near[1]} 重复 {near[0]:.0%}")
        if rows:
            bad[i] = rows
    return {"checked": len(ids or every), "problems": bad}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="风格库内容建设")
    ap.add_argument("cmd", choices=("gaps", "packet", "import", "check", "stale"))
    ap.add_argument("names", nargs="*")
    ap.add_argument("--kind", default="")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--out", default="")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "gaps":
            g = gaps(ROOT, a.kind)
            if a.json:
                print(json.dumps(g, ensure_ascii=False))
            else:
                print(json.dumps(g["summary"], ensure_ascii=False, indent=1))
                for r in [r for r in g["items"] if r["missing"]][:40]:
                    print(r["id"], r["name"], f"{r['score']}%", "缺", "、".join(NEED_ZH[k] for k in r["missing"]))
        elif a.cmd == "packet":
            print(packet(ROOT, a.names, Path(a.out).resolve()))
        elif a.cmd == "stale":
            print(json.dumps(stale(ROOT), ensure_ascii=False))
        elif a.cmd == "import":
            code = 0
            for n in a.names:
                p = Path(n)
                raw = p.read_text(encoding="utf-8")
                r = import_drafts(ROOT, json.loads(raw) if p.suffix == ".json" else parse(raw), dry_run=a.dry_run)
                print(json.dumps({"file": p.name, **r}, ensure_ascii=False))
                code |= bool(r["failed"])
            return code
        else:
            r = check(ROOT, a.names or None)
            print(json.dumps(r, ensure_ascii=False, indent=1))
            return 1 if r["problems"] else 0
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
