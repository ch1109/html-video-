"""风格库的提示词（S31）。只由资产规格、客观事实和当前参数生成，不另存一份正文，所以不会和页面、动画各说各的。

规格文字里的占位：
    {t:1.2} {t:0.3-1.1}   原始时长下的秒数，按当前时长换算
    {c:#12161f}           源码里的颜色，换了参数就跟着换
    {x:红} {p:title}      源码里的文案 / 样片参数，同上
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path
from typing import Any

from tools import look_library as lib

LookError = lib.LookError
KINDS = {
    "general": ("通用效果", "只留可迁移的规律，适合换成自己的题材"),
    "replica": ("高保真复刻", "写全构图、元素、时间和验收标准，尽量做得一样"),
    "image": ("图片提示词", "给生图工具用，主题和画幅自己填"),
    "quick": ("一句话", "先快速试一版"),
    "html": ("网页代码视频", "让会写代码的 AI 直接做成可逐帧导出的网页"),
    "template": ("可替换模板", "文案和颜色写成变量，逐项替换"),
    "borrow": ("只借一部分", "只取勾选的设计维度"),
    "variant": ("创意变体", "保留核心，换一个方向"),
    "negative": ("避免清单", "接在任何提示词后面，防止常见走样"),
}
DIM_EN = {"layout": "Layout grid", "type": "Typography", "color": "Colour", "material": "Material and light", "motion": "Motion", "camera": "Camera",
          "rhythm": "Rhythm and holds", "transition": "Transitions", "sound": "Sound", "narrative": "Narrative"}
TOKEN = re.compile(r"\{([tcxp]):([^{}]*)\}")
CONTEXT = re.compile(r"(?:按照|参考|参照|依照|如|见)(?:上方|上图|上述|上文|下方|当前|本页|原样片|样片|原视频|该视频)|当前(?:视频|页面|样片)|as (?:shown )?above|this (?:page|video)|the reference video", re.I)
VAGUE = re.compile(r"高级感|电影感|科技感|未来感|流畅自然|震撼|炫酷|酷炫|唯美|大气|高端|惊艳|视觉冲击力|cinematic feel|high-end|\bstunning\b|\bsleek\b|\bepic\b", re.I)


def edits_path(root: Path, aid: str) -> Path:
    return lib.base(root) / "prompt_edits" / f"{lib._check_id(aid)}.json"


def _num(x: float) -> str:
    return f"{x:.2f}".rstrip("0").rstrip(".") or "0"


class Fill:
    """把占位换成当前值。mode=vars 时文案和颜色写成变量名，mode=plain 时文案写成泛称。"""

    def __init__(self, params: list[dict[str, Any]], values: dict[str, Any], ratio: float, lang: str, mode: str = "value"):
        self.params, self.values, self.ratio, self.lang, self.mode, self.vars, self.used = params, values, ratio, lang, mode, {}, set()
        self.words: dict[str, str] = {}

    def value(self, p: dict[str, Any]) -> Any:
        return self.values.get(p["key"], p.get("default"))

    def var(self, p: dict[str, Any]) -> str:
        zh = {"text": "文字", "color": "颜色", "number": "数值", "image": "图片", "choice": "选项"}
        en = {"text": "TEXT", "color": "COLOUR", "number": "NUMBER", "image": "IMAGE", "choice": "OPTION"}
        if p["key"] not in self.vars:
            n = 1 + sum(q[1]["type"] == p["type"] for q in self.vars.values())
            self.vars[p["key"]] = (f"【{zh[p['type']]}{n}】" if self.lang == "zh" else f"[{en[p['type']]}_{n}]", p)
        return self.vars[p["key"]][0]

    def _one(self, m: re.Match) -> str:
        kind, raw = m[1], m[2]
        if kind == "t":
            a = [_num(float(x) * self.ratio) for x in raw.split("-")]
            return "–".join(a) + (" 秒" if self.lang == "zh" else " s")
        if kind == "c":
            p = next((p for p in self.params if p["type"] == "color" and str(p.get("default")).lower() == raw.lower()), None)
        elif kind == "x":
            p = next((p for p in self.params if p["type"] == "text" and p.get("default") == raw), None)
        else:
            p = next((p for p in self.params if p["key"] == raw), None)
            if not p:
                raise LookError("BAD_TOKEN", f"没有参数 {raw}")
        if not p:
            return raw if kind == "c" or self.mode != "plain" else ("〔你的文字〕" if self.lang == "zh" else "[your text]")
        self.used.add(p["key"])
        return self.show(p)

    def show(self, p: dict[str, Any]) -> str:
        if self.mode == "vars":
            return self.var(p)
        if self.mode == "plain" and p["type"] == "text":
            return "〔你的文字〕" if self.lang == "zh" else "[your text]"
        v = self.value(p)
        if p["type"] == "text":
            v = self.said(str(v))
        if p["type"] == "choice":
            v = p["options"].get(v, v)
        if p["type"] == "image":
            v = ("你提供的图片" if v else "示例画面") if self.lang == "zh" else ("your image" if v else "sample picture")
        return f"{v:g}" if isinstance(v, float) else str(v)

    def said(self, text: str) -> str:
        return re.sub(r"\{([^{}]+)\}", lambda m: self.words.get(m[1], m[0]), text) if self.words else text

    def __call__(self, s: str) -> str:
        return TOKEN.sub(self._one, s)


def _words(m: dict[str, Any], values: dict[str, Any]) -> dict[str, str]:
    """样片文案里能写 {价} 这类会自动算的词。算法在 manifest 的 words 里，从左到右算：key 加、-key 减、*key 乘。"""
    have = {p["key"]: p.get("default") for p in m.get("params") or []} | values
    out = {}
    for name, steps in (m.get("words") or {}).items():
        n = 0.0
        for x in steps:
            key = x.lstrip("-*")
            v = float(key) if key.isdigit() else float(have.get(key) or 0)
            n = n * v if x[0] == "*" else n - v if x[0] == "-" else n + v
        out[name] = f"{n:,.0f}"
    return out


def _source(root: Path, s: dict[str, Any]) -> list[str]:
    """改自开源着色器的动效，直接给算法原文和署名，照抄就能一样；用文字转述反而做不准。"""
    src = (s["manifest"] or {}).get("source") or {}
    file = lib.base(root) / "samples" / s["asset"]["id"] / "effect.js"
    code = file.read_text(encoding="utf-8").split("`\n", 1)[-1].rsplit("\n`", 1)[0] if src.get("open") and str(src.get("file", "")).endswith(".glsl") and s["shown"] == s["asset"]["id"] and file.is_file() else ""
    if not code:
        return []
    code = re.sub(r"\\(\\|`|\$\{)", r"\1", code)
    return ["", "## 算法源码（直接用，不要重写）", f"- 出自 {src['file']}，作者 {src.get('author') or '未写明'}，{src.get('license')} 许可证。使用时保留开头的作者和许可证注释",
            "- 约定：`getFromColor(uv)` 和 `getToColor(uv)` 取前后两张画面，左下角为 (0, 0)；`progress` 从 0 走到 1；`ratio` 是画面宽除以高", "- 开头 `uniform` 行注释里的数是默认值，本片的取值见“设置”", "", "```glsl", code, "```"]


def subject(root: Path, aid: str, revision: int | None = None) -> dict[str, Any]:
    """一条资产能拿来写提示词的全部材料。动效没有自己的画面时，事实取自配套风格。"""
    from tools import look_sketch
    a = lib.get(root, aid, revision)
    m = lib.samples(root).get(aid)
    shown = aid
    if not m and a["kind"] != "tech":
        k = lib.sketch(root, a)
        shown = k["from"] if k else aid
        m = lib.samples(root).get(shown) or look_sketch.live_manifest(root, shown)
    return {"asset": a, "manifest": m, "shown": shown, "facts": lib.facts(root).get(shown) or {}, "spec": a.get("spec") or {}}


def _list(rows: list[str]) -> list[str]:
    return [f"- {x}" for x in rows if x]


def _phase(p: dict[str, Any], sec: float, f: Fill) -> str:
    zh = f.lang == "zh"
    head = f"{_num(p['from'] * sec)}–{_num(p['to'] * sec)} {'秒' if zh else 's'}"
    more = [f(p[k]) for k in ("state", "how") if p.get(k)]
    return f"{head}{'：' if zh else ': '}{f(p['action'])}" + (("。" if zh else ". ") + ("；" if zh else "; ").join(x.rstrip("。.") for x in more) if more else "") + (f"。触发：{f(p['trigger'])}" if zh and p.get("trigger") else f". Trigger: {f(p['trigger'])}" if p.get("trigger") else "")


def _curve(facts: dict[str, Any], ratio: float, lang: str) -> list[str]:
    if not facts.get("motion"):
        return []
    zh, out = lang == "zh", []
    if facts.get("peaks"):
        out.append(("画面变化最集中的时刻：" if zh else "Largest frame-to-frame change at: ") + ("、" if zh else ", ").join(_num(x * ratio) for x in facts["peaks"][:6]) + (" 秒附近" if zh else " s (approx.)"))
    if facts.get("holds"):
        out.append(("基本静止的时段：" if zh else "Near-still holds: ") + ("、" if zh else ", ").join(f"{_num(a * ratio)}–{_num(b * ratio)}" for a, b in facts["holds"][:5]) + (" 秒" if zh else " s"))
    if facts.get("loop"):
        out.append("末帧接回首帧，循环播放看不出跳变" if zh else "The last frame flows back into the first; the loop shows no jump")
    return out


def _settings(f: Fill) -> list[str]:
    """正文没提到的参数逐项列出。画面文字必须逐字给，改过的设置也不能漏。"""
    zh, words, sets = f.lang == "zh", [], []
    changed = {p["key"] for p in f.params if f.values.get(p["key"], p.get("default")) != p.get("default")}
    for p in f.params:
        v = f.value(p)
        if p["key"] in f.used and p["key"] not in changed or p["type"] == "color" and p["key"] not in changed and f.mode != "vars" or p["type"] == "image" and not v and f.mode != "vars" or v == "":
            continue
        val, text = f.show(p).replace("\n", " / "), p["type"] == "text"
        (words if text else sets).append((f"{p['label']}：" if zh else f"{p['key']} ({p['type']}): ") + (f"“{val}”" if text else val) + (("（已改）" if zh else " (changed)") if p["key"] in changed else ""))
    note = [("标“已改”的以这里为准，与上文默认描述不一致时改上文。" if zh else "Items marked (changed) override the default description above.")] if changed else []
    return [*(["", "## 画面文字（引号内逐字使用）" if zh else "## On-screen text (use verbatim)", *note, *_list(words)] if words else []),
            *(["", "## 设置（控制画面，不要写进画面）" if zh else "## Settings (they control the picture; never print them)", *([] if words else note), *_list(sets)] if sets else [])]


def _palette(facts: dict[str, Any], spec: dict[str, Any], f: Fill) -> str:
    rows = facts.get("palette") or []
    changed = any(f.values.get(p["key"], p.get("default")) != p.get("default") for p in f.params if p["type"] == "color")
    if not rows or changed or f.mode == "vars":  # 换过颜色后，原画面的面积统计不再成立
        return ""
    return ("实测占比（全片平均）：" if f.lang == "zh" else "Measured share, whole clip: ") + ("、" if f.lang == "zh" else ", ").join(f"{h} {round(s * 100)}%" for h, s in rows[:5])


def _measured(facts: dict[str, Any], spec: dict[str, Any], f: Fill) -> list[str]:
    """程序量出来的数单独成段并写明用途，免得被当成动作指令或上屏内容。"""
    rows = [x for x in [*_curve(facts, f.ratio, f.lang), _palette(facts, spec, f)] if x]
    return ["", "## 实测参考（做完后核对用，与时间轴不一致时以时间轴为准）" if f.lang == "zh" else "## Measured reference (for checking only; the timeline wins)", *_list(rows)] if rows else []


VARS = re.compile(r"【([^【】]{1,20})】")
KEEP_OUT = ("示例里的题材、物件、文案和剧情都不要带过来", "Do not carry over the subject, objects, copy or story of any example")
STILL = ("V01", "V02", "V03", "V05")  # 这些库的特征不靠运动也成立，可以直接生图


def _ready(spec: dict[str, Any], kind: str) -> bool:
    need = {"replica": ("build", "phases"), "html": ("build", "phases"), "template": ("build", "phases"), "general": ("oneLine", "core", "dims"), "image": ("core", "dims"), "quick": ("oneLine",), "borrow": ("dims",), "variant": ("variants",), "negative": ("mistakes",)}[kind]
    return all(spec.get(k) for k in need)


def _general_en(root: Path, aid: str) -> str:
    """读取详情页手写英文通用提示词（与 generalPromptZh 对称）。"""
    from tools import look_pages
    return (look_pages.load(root, aid).get("generalPromptEn") or "").strip()


def kinds(root: Path, s: dict[str, Any], lang: str = "zh") -> list[str]:
    has_gpe = lang == "en" and bool(_general_en(root, s["asset"]["id"]))
    if s["asset"]["kind"] == "tech":
        t = s["spec"].get("tech") or {}
        if lang == "en":
            return ["general"] if has_gpe else []
        return [k for k in ("quick", "html", "negative") if t and (k != "negative" or t.get("pitfalls"))]
    if s["asset"]["kind"] == "craft":
        p, z = s["asset"].get("prompt"), s["spec"]
        if lang == "en":
            return ["general"] if has_gpe else []
        return [k for k, on in (("general", p or z.get("core")), ("quick", p), ("borrow", z.get("dims")), ("negative", z.get("mistakes"))) if on]
    if lang == "zh":
        from tools import look_taxonomy as tax
        still = tax.place(root, s["asset"])["lib"] in STILL
        return [k for k in KINDS if _ready(s["spec"], k) and (k != "image" or still)]
    spec = s["spec"].get("en") or {}
    out = [k for k in KINDS if k != "image" and _ready(spec, k)]
    if has_gpe and "general" not in out:
        out.insert(0, "general")
    return out


def make(root: Path, aid: str, kind: str = "replica", *, lang: str = "zh", params: dict[str, Any] | None = None, duration: float | None = None, aspect: str = "",
         dims: list[str] | None = None, variant: int = 0, demo: str = "", original: bool = False, revision: int | None = None) -> dict[str, Any]:
    if kind == "main":  # 一键复制：通用、能换题材的那一份；没有就退到最完整的
        have = kinds(root, subject(root, aid, revision), lang)
        kind = next((k for k in ("general", "quick", "replica") if k in have), "general")
    if kind not in KINDS or lang not in ("zh", "en"):
        raise LookError("INVALID_PARAM", "没有这种提示词")
    s = subject(root, aid, revision)
    if kind not in kinds(root, s, lang):
        raise LookError("PROMPT_NOT_READY", "英文内容还没写" if lang == "en" else "这一条还缺拆解，暂时生成不了", 409, details={"missing": True})
    m = s["manifest"] or {}
    native = float(m.get("duration") or 5)
    sec = float(duration or native)
    if not 1 <= sec <= 60:
        raise LookError("INVALID_PARAM", "时长须在 1 到 60 秒之间")
    values = {k: v for k, v in (params or {}).items() if any(p["key"] == k for p in m.get("params") or [])}
    f = Fill(m.get("params") or [], values, sec / native, lang, {"template": "vars", "general": "plain", "borrow": "plain", "variant": "plain"}.get(kind, "value"))
    f.words = _words(m, values)
    text = (_tech(root, s, kind, demo) if s["asset"]["kind"] == "tech" and lang == "zh" else _craft(root, s, kind, dims or []) if s["asset"]["kind"] == "craft" and lang == "zh" and kind != "borrow" else (_zh if lang == "zh" else _en)(root, s, kind, f, sec, aspect or (m.get("aspects") or ["16:9"])[0], dims or [], variant))
    if (aspect or "16:9") == "16:9" and kind in ("replica", "html", "template"):  # 横屏稿不夹带竖屏排法，避免两套尺寸打架
        text = re.sub(r"[；。]竖屏[^。；\n]*(?=[。；\n])", "", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    text = re.sub(r"(\d 秒) (?=[\u3400-\u9fff])", r"\1", text)
    sha = hashlib.sha256(text.encode()).hexdigest()[:16]
    out = {"id": aid, "kind": kind, "lang": lang, "text": text, "sha": sha, "revision": s["asset"]["revision"], "edited": False, "outdated": False}
    # 人工改过的版本只对应默认参数；参数、维度不同就用生成的
    plain = not values and duration is None and not dims and not variant and not demo
    saved = (lib.read_json(edits_path(root, aid), {}) or {}).get(f"{kind}:{lang}")
    if saved and plain and not original:
        out |= {"text": saved["text"], "edited": True, "outdated": saved["base"] != sha, "at": saved["at"]}
    return out


def save_edit(root: Path, aid: str, kind: str, lang: str, text: str | None) -> dict[str, Any]:
    """用户改过的提示词单独保存；传空即恢复为自动生成。"""
    now = make(root, aid, kind, lang=lang, original=True)
    path = edits_path(root, aid)
    with lib.lock(root):
        d = lib.read_json(path, {}) or {}
        if text and text.strip() and text.strip() != now["text"]:
            if len(text) > 20000:
                raise LookError("INVALID_FIELD", "提示词最多 20000 字")
            d[f"{kind}:{lang}"] = {"text": text.strip(), "base": now["sha"], "at": lib.now()}
        else:
            d.pop(f"{kind}:{lang}", None)
        lib._cache._atomic_write_json(path, d)
    return make(root, aid, kind, lang=lang)


RATIO = {"16:9": "1920×1080 横屏", "9:16": "1080×1920 竖屏", "1:1": "1080×1080 方形"}


def _others(spec: dict[str, Any], dims: list[str], names: dict[str, str]) -> list[str]:
    return [names[d] for d in lib.DIMS if d not in dims and (spec.get("dims") or {}).get(d)]


def _craft(root: Path, s: dict[str, Any], kind: str, dims: list[str]) -> str:
    """手法条目：正文是可迁移的通用词，变量写在【】里，下面补上成立条件，不带示例里的题材。"""
    from tools import look_taxonomy as tax
    a, spec = s["asset"], s["spec"]
    body = a.get("prompt") or f"为【主题】做出「{a['name']}」的效果：{spec.get('oneLine') or a['summary']}"
    if kind == "quick":
        return body
    bad = list(dict.fromkeys([*(spec.get("mistakes") or []), *(spec.get("avoid") or [])]))
    if kind == "negative":
        return "\n".join([f"用「{a['name']}」时，不要出现以下情况：", *_list(bad), "- 不要编造数据、引文、品牌和出处", *(["", "遇到这些情况先换做法：", *_list(spec["unfit"])] if spec.get("unfit") else [])])
    names = (tax.libs(root).get(tax.place(root, a)["lib"]) or {}).get("detail") or {}
    L = [body]
    for title, rows in (("一定要有", spec.get("core")), ("具体做法", [f"{names.get(k, k)}：{v}" for k, v in (spec.get("detail") or {}).items()]), ("不要这样", bad), ("成立的前提", spec.get("limits"))):
        if rows:
            L += ["", f"## {title}", *_list(rows)]
    if found := list(dict.fromkeys(VARS.findall("\n".join(L)))):
        L += ["", "## 先把这些换成你的内容", *[f"- 【{x}】" for x in found], "- 没有给出的，先问我，不要自行编造"]
    return "\n".join(L)


def _zh(root: Path, s: dict[str, Any], kind: str, f: Fill, sec: float, aspect: str, dims: list[str], variant: int) -> str:
    a, spec, fx = s["asset"], s["spec"], s["facts"]
    own, name, m = s["shown"] == a["id"], a["name"], s["manifest"] or {}
    F = lambda k: [f(x) for x in spec.get(k) or []]
    D = {d: f(x) for d, x in (spec.get("dims") or {}).items()}
    if kind == "quick":
        return f"做一段 {_num(sec)} 秒的动画：{f(spec['oneLine']).rstrip('。')}。关键是{'；'.join(x.rstrip('。') for x in F('core')[:3])}。"
    if kind == "negative":
        rows = list(dict.fromkeys([*F("mistakes"), *F("avoid")]))
        return "\n".join([f"制作「{name}」这类效果时，不要出现以下情况：", *_list(rows), "- 不要用随机抖动、频闪或整屏闪白代替有因果的动作", "- 不要让文字在还没读完时移动、模糊或被遮住",
                          "- 不要编造数据、引文、品牌和出处；示例内容须标明“示例”", *( ["", "以下内容不适合用这种效果，遇到时先换方案：", *_list(F("unfit"))] if spec.get("unfit") else [])])
    if kind == "image":
        ways = [f"{lib.DIMS[d]}：{D[d]}" for d in ("layout", "color", "material", "type") if D.get(d)]
        return "\n".join(["为【主题】创作一张【画幅】的静态画面，主体是【主体】，把视线引到【视觉焦点】。", "", "## 风格", *_list(F("core")), "", "## 画面规则", *_list(ways), "", "## 不要出现", *_list([*F("mistakes"), "与新主题无关的旧示例物件和文字"]),
                          "", "主体、地点、时间和天气都按【主题】重新决定。上面提到的具体物件只用来说明做法，与主题无关时一律换掉。"])
    if kind == "borrow":
        dims = [d for d in lib.DIMS if d in dims and d in D] or [d for d in ("camera", "motion", "layout") if d in D][:1] or list(D)[:1]
        rest = _others(spec, dims, lib.DIMS)
        notes = spec.get("dimNotes") or {}
        L = [f"只采用下面{'这一项' if len(dims) == 1 else '这几项'}设计规律，其余全部沿用我现有作品的设定。"]
        for d in dims:
            n = notes.get(d) or {}
            L += ["", f"## {lib.DIMS[d]}", D[d], *_list([f"参数：{f(n['params'])}" if n.get("params") else "", f"成立的前提：{f(n['needs'])}" if n.get("needs") else "", f"容易冲突：{f(n['clash'])}" if n.get("clash") else ""])]
        L += ["", "## 不要带入", f"- 不要另外改动我作品的{'、'.join(rest) or '其他设定'}", "- 不要引入与上述规律无关的颜色、字体、素材、文案和装饰", "- 与我现有设定冲突时，保留我的设定，并说明哪里做了取舍"]
        return "\n".join(L)
    if kind == "variant":
        v = spec["variants"][min(max(0, variant), len(spec["variants"]) - 1)]
        return "\n".join([f"做一段约 {_num(sec)} 秒的动画，方向是「{f(v['name'])}」。", "", "## 保留", f(v["keep"]), *_list(F("core")[:4]), "", "## 改变", f(v["change"]), *([f(v["how"])] if v.get("how") else []),
                          "", "## 适合", f(v["fit"]), "", "## 运动与节奏", *_list([D.get("motion", ""), D.get("rhythm", "")]), "", "## 避免", *_list(F("mistakes")[:4])])
    from tools import look_pages
    page = look_pages.load(root, a["id"])
    said = "\n\n".join(x for x in (page.get("generalPromptZh"), page.get("generalMotionZh")) if x) or (a.get("prompt") if "【" in (a.get("prompt") or "") else "")
    if kind == "general" and said:  # 有人写好的带变量提示词，就以它为准，不再混入示例画面
        L = [said, "", "## 必须成立", *_list(F("core")), "", "## 可以按内容调整", *_list(F("adaptable")), "", "## 避免", *_list(F("mistakes")[:5])]
        return "\n".join([*L, "", "## 先把这些换成你的内容", *[f"- 【{x}】" for x in dict.fromkeys(VARS.findall(said))], "- 没有给出的，先问我，不要自行编造", f"- {KEEP_OUT[0]}"])
    if kind == "general":
        L = [f"制作一段动画，画面规律如下。题材、文案和素材由我提供，不要套用任何示例主题。", "", "## 效果", f(spec.get("plain") or spec["oneLine"]), "", "## 必须成立", *_list(F("core")), "", "## 各项规则"]
        L += [f"- {lib.DIMS[d]}：{x}" for d, x in D.items() if d != "sound"]
        if D.get("sound"):
            L.append(f"- 声音（建议，可不做）：{D['sound']}")
        L += ["", "## 可以按内容调整", *_list(F("adaptable")), "", "## 避免", *_list([*F("mistakes")[:5]])]
        return "\n".join(L)
    # 复刻、网页代码、模板共用同一份正文
    size = RATIO.get(aspect, aspect)
    fps = 30 if m and not m.get("sketch") else 24
    L = [f"制作一段名为「{name}」的动画，严格按下面的规格实现。", "", "## 输出", f"- 时长 {_num(sec)} 秒，{fps} 帧/秒，{size}{'，无缝循环' if fx.get('loop') else ''}", "- 坐标写成画面宽高的百分比，左上角为 (0, 0)，画面中心为 (50%, 50%)；字高指字号，写成画面高的百分比"]
    if m.get("audio"):
        L.append("- 含环境声；声音要求见“声画”一节")
    else:
        L.append("- 无声")
    L += ["", "## 效果概述", f(spec.get("plain") or spec["oneLine"])]
    if a["kind"] == "effect":
        L.append(f"动作的定义：{a['action']}。约束：{a.get('constraint') or '无'}。")
        if not own and spec.get("shows"):
            L.append(f"演示画面的范围：{f(spec['shows'])}")
    L += ["", "## 画面构造（从后往前）", *[f"{n}. {x}" for n, x in enumerate(F("build"), 1)]]
    look = [f"{lib.DIMS[d]}：{D[d]}" for d in ("layout", "color", "type", "material", "camera", "transition") if D.get(d)]
    if look:
        L += ["", "## 构图、色彩、字体、材质与镜头", *_list(look)]
    L += ["", "## 时间轴", *_list([_phase(p, sec, f) for p in spec["phases"]])]
    if D.get("motion") or D.get("rhythm"):
        L += ["", "## 运动与节奏", *_list([D.get("motion", ""), D.get("rhythm", "")])]
    L += _measured(fx, spec, f)
    if m.get("audio") and D.get("sound"):
        L += ["", "## 声画", f"- {D['sound']}"]
    L += _settings(f)
    if aspect != "16:9":
        L += ["", "## 画幅重排", f"- 上面的坐标按 16:9 横屏给出。{size}须按“构图网格”的规则重新安排位置和字号，不能拉伸、压扁或直接裁切横屏画面"]
    L += ["", "## 不能丢的特征", *_list(F("core")), "", "## 禁止", *_list(list(dict.fromkeys([*F("mistakes"), *F("avoid")])))]
    tech = "、".join((m.get("tech") or a.get("tech") or [])[:4])
    L += _source(root, s)
    if kind == "html":
        L += ["", "## 代码要求", "- 交付单个 HTML 文件，脚本和样式全部内联，不请求任何网络资源", f"- 画布按 {size.split(' ')[0]} 绘制；推荐用 {tech or 'Canvas 2D'} 实现",
              "- 提供全局函数 `window.seekTo(秒)`，画面只由传入的时间决定；同一时间重复调用，画面必须完全相同", "- 不使用 Date.now、performance.now、Math.random 和 CSS 自动播放动画决定画面；需要随机时用固定种子",
              "- 字体载入并画出首帧后，把 `window.__ready` 设为布尔值 true", "- 直接打开文件时自动循环播放；网址带 `?export=1` 时不自动播放，只响应 `seekTo`",
              *([ "- 三维场景的几何体、灯光、相机都用代码生成，不引用外部模型；three.js 须内联进文件"] if fx.get("kind") == "sketch" and m.get("three") else [])]
    else:
        L += ["", "## 实现", f"- 参考做法：{tech or '任意能逐帧控制的动画工具'}。换用其他工具时，保持坐标、时间和先后关系不变", *_list(F("steps"))]
    need = ((spec.get("fit") or {}).get("assets") or "")
    L += ["", "## 素材", f"- {need if isinstance(need, str) and need else '不需要外部素材，图形全部用代码或矢量绘制'}"]
    L += ["", "## 验收", *[f"- [ ] {x}" for x in F("checks")], f"- [ ] 时长为 {_num(sec)} 秒，跳到任意时间点的画面与顺序播放时相同", "- [ ] 所有文字完整、清晰，没有意外裁切或重叠"]
    if kind == "template" and f.vars:
        head = ["## 变量（把右侧换成你的内容）", *[f"- {v} = {f.said(str(f.value(p))).replace(chr(10), ' / ') if p['type'] != 'image' else '你的图片'}{'（最多 ' + str(p['max']) + ' 字）' if p['type'] == 'text' and p.get('max') else ''}" for v, p in f.vars.values()], ""]
        L[2:2] = head
    return "\n".join(L)


def _en(root: Path, s: dict[str, Any], kind: str, f: Fill, sec: float, aspect: str, dims: list[str], variant: int) -> str:
    a, z, fx, m = s["asset"], s["spec"], s["facts"], s["manifest"] or {}
    e = z.get("en") or {}
    name = e.get("name") or a["name"]
    F = lambda k: [f(x) for x in e.get(k) or []]
    D = {d: f(x) for d, x in (e.get("dims") or {}).items()}
    if kind == "general" and (said := _general_en(root, a["id"])):
        L = [said]
        if z.get("en"):
            if core := F("core"):
                L += ["", "## Must hold", *_list(core)]
            if mistakes := F("mistakes")[:5]:
                L += ["", "## Avoid", *_list(mistakes)]
        return "\n".join(L)
    if kind == "quick":
        return f"Create a {_num(sec)}-second animation: {f(e['oneLine']).rstrip('.')}. Essentials: {'; '.join(x.rstrip('.') for x in F('core')[:3])}."
    if kind == "negative":
        return "\n".join([f"When producing the \"{name}\" effect, avoid the following:", *_list(F("mistakes")), "- Do not replace motivated motion with random jitter, strobing or full-frame white flashes", "- Do not move, blur or cover text before it can be read", "- Do not invent data, quotes, brands or sources; label sample content as sample"])
    if kind == "borrow":
        dims = [d for d in lib.DIMS if d in dims and d in D] or [d for d in ("camera", "motion", "layout") if d in D][:1] or list(D)[:1]
        rest = _others(e, dims, DIM_EN)
        L = ["Apply only the design rule(s) below. Keep every other setting of my existing project."]
        for d in dims:
            L += ["", f"## {DIM_EN[d]}", D[d]]
        return "\n".join([*L, "", "## Do not bring in", f"- Do not change my project's {', '.join(x.lower() for x in rest) or 'other settings'}", "- Do not introduce colours, fonts, assets, copy or decoration unrelated to the rule(s)", "- If a rule conflicts with my settings, keep mine and explain the trade-off"])
    if kind == "variant":
        v = e["variants"][min(max(0, variant), len(e["variants"]) - 1)]
        return "\n".join([f"Create an animation of about {_num(sec)} seconds. Direction: \"{f(v['name'])}\".", "", "## Keep", f(v["keep"]), *_list(F("core")[:4]), "", "## Change", f(v["change"]), "", "## Suits", f(v["fit"]), "", "## Motion", *_list([D.get("motion", ""), D.get("rhythm", "")]), "", "## Avoid", *_list(F("mistakes")[:4])])
    if kind == "general":
        return "\n".join(["Create an animation that follows these visual rules. I will supply the subject, copy and assets; do not use any sample theme.", "", "## Effect", f(e.get("plain") or e["oneLine"]), "", "## Must hold", *_list(F("core")), "", "## Rules", *[f"- {DIM_EN[d]}: {x}" for d, x in D.items()], "", "## Avoid", *_list(F("mistakes")[:5])])
    size = {"16:9": "1920×1080 landscape", "9:16": "1080×1920 portrait", "1:1": "1080×1080 square"}.get(aspect, aspect)
    fps = 30 if m and not m.get("sketch") else 24
    L = [f"Create an animation called \"{name}\". Follow this specification exactly.", "", "## Output", f"- {_num(sec)} seconds, {fps} fps, {size}{', seamless loop' if fx.get('loop') else ''}, {'with ambient sound' if m.get('audio') else 'silent'}", "- Coordinates are percentages of frame width and height; top-left is (0, 0), centre is (50%, 50%); text height means font size",
         "", "## Overview", f(e.get("plain") or e["oneLine"]), "", "## Construction (back to front)", *[f"{n}. {x}" for n, x in enumerate(F("build"), 1)],
         "", "## Layout, colour, type, material and camera", *_list([*[f"{DIM_EN[d]}: {D[d]}" for d in ("layout", "color", "type", "material", "camera", "transition") if D.get(d)]]),
         "", "## Timeline", *_list([_phase(p, sec, f) for p in e["phases"]]), "", "## Motion and rhythm", *_list([D.get("motion", ""), D.get("rhythm", "")]), *_measured(fx, z, f),
         *_settings(f), *(["", "## Reframing", f"- Coordinates above are for 16:9. For {size}, rearrange positions and sizes following the layout rule; never stretch or simply crop"] if aspect != "16:9" else []),
         "", "## Must not be lost", *_list(F("core")), "", "## Do not", *_list(F("mistakes"))]
    if kind == "html":
        L += ["", "## Code requirements", "- Deliver one self-contained HTML file with inline scripts and styles; no network requests", f"- Draw at {size.split(' ')[0]}", "- Expose `window.seekTo(seconds)`; the frame depends only on that time and repeated calls give identical pixels", "- Never drive visuals with Date.now, performance.now, Math.random or auto-running CSS animation; use a fixed seed",
              "- Set `window.__ready` to boolean true once fonts are loaded and the first frame is drawn", "- Loop automatically when opened directly; with `?export=1` in the URL, only respond to `seekTo`"]
    L += ["", "## Acceptance", *[f"- [ ] {x}" for x in F("checks")], f"- [ ] Duration is {_num(sec)} s; seeking to any time matches normal playback", "- [ ] All text is complete and legible"]
    if kind == "template" and f.vars:
        L[2:2] = ["## Variables (replace the right-hand side)", *[f"- {v} = {f.said(str(f.value(p))).replace(chr(10), ' / ') if p['type'] != 'image' else 'your image'}" for v, p in f.vars.values()], ""]
    return "\n".join(L)


def _tech(root: Path, s: dict[str, Any], kind: str, demo: str) -> str:
    a, t = s["asset"], s["spec"]["tech"]
    demos = lib.tech_demos(root, a)
    x = next((d for d in demos if d["id"] == demo), next((d for d in demos if d["loop"]), demos[0] if demos else None))
    if kind == "negative":
        return "\n".join([f"用 {a['name']} 制作动画时，避免以下问题：", *_list([f"{p['wrong']}。改法：{p['fix']}" for p in t["pitfalls"]])])
    if kind == "quick":
        return x["prompt"] if x else f"用 {a['name']} 实现：{a['role']}"
    pack = f"（{x['package']}）" if x and x.get("package") else ""
    L = [f"用 {a['name']}{pack}实现一段 5 秒动画，640×360 起步，画布可按比例放大。", "", "## 画面", x["text"] if x else a["role"], "", "## 这项技术负责什么", t.get("principle", a["role"])]
    if t.get("params"):
        L += ["", "## 关键参数", *_list([f"{p['name']}{'：' + p['value'] if p.get('value') else ''}，{p['effect']}" for p in t["params"]])]
    L += ["", "## 时间控制", f"- {t.get('timing') or '画面须由外部传入的时间决定，不依赖实时时钟'}", "- 提供 `window.seekTo(秒)`；同一时间重复调用，画面相同", "- 随机数用固定种子；物理模拟用固定步长，从 0 秒重新计算到目标时间",
          "", "## 避免", *_list([f"{p['wrong']}。改法：{p['fix']}" for p in t.get("pitfalls") or []]), "", "## 验收", "- [ ] 效果确实由这项技术产生，不是用别的库画出来冒充", "- [ ] 跳到任意时间点的画面与顺序播放时相同"]
    if x and x["basis"] == "simulated":
        L += ["- 注意：现有演示是模拟画面，实际接入须先取得该工具的授权"]
    return "\n".join(L)


TARGETS = {"general": "通用", "video": "视频生成", "image": "图片生成", "code": "代码动画"}
_SEP = re.compile(r"[、,，;；\n]+")
_CJK = re.compile(r"[\u3400-\u9fff]")


def _is_finite_num(v: Any) -> bool:
    return not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v)


def _format_clip_range(raw: Any, duration: Any, lang: str) -> str:
    """校验并格式化局部提取片段 [start, end)（左闭右开秒数）。"""
    if raw is None:
        return ""
    if not isinstance(raw, (list, tuple)) or len(raw) != 2:
        raise LookError("INVALID_PARAM", "片段范围必须是 [起点, 终点] 两个数字")
    start, end = raw
    if not (_is_finite_num(start) and _is_finite_num(end)):
        raise LookError("INVALID_PARAM", "片段范围的起止秒数必须是有效数字")
    start_f, end_f = float(start), float(end)
    if start_f < 0 or start_f >= end_f:
        raise LookError("INVALID_PARAM", "片段范围须满足左闭右开：0 ≤ 起点 < 终点")
    if _is_finite_num(duration) and float(duration) > 0 and end_f > float(duration) + 0.05:
        raise LookError("INVALID_PARAM", f"片段终点不能超过该视频时长 {_num(float(duration))} 秒")
    s_txt, e_txt = _num(start_f), _num(end_f)
    if s_txt == e_txt:
        s_txt, e_txt = f"{start_f:g}", f"{end_f:g}"
    return f"（片段 [{s_txt}, {e_txt}) 秒）" if lang == "zh" else f" (clip [{s_txt}, {e_txt}) s only)"


def _trait_en(root: Path, aid: str, case_id: str, t: dict[str, Any], subjects: dict[str, dict[str, Any]]) -> str:
    """为英文指令台解析特点文本：案例级只认 valueEn/en，资产级才可回退 spec['en']['dims']，严禁混入中文。"""
    for k in ("valueEn", "en"):
        val = t.get(k)
        if isinstance(val, str) and val.strip() and not _CJK.search(val):
            return val.strip()
    if not case_id:
        if aid not in subjects:
            subjects[aid] = subject(root, aid)
        owner_s = subjects[aid]
        dim_val = ((owner_s.get("spec") or {}).get("en") or {}).get("dims", {}).get(t["dim"])
        if isinstance(dim_val, str) and dim_val.strip():
            m = owner_s.get("manifest") or {}
            f = Fill(m.get("params") or [], {}, 1.0, "en", "plain")
            f.words = _words(m, {})
            resolved = f(dim_val).strip()
            if resolved and not _CJK.search(resolved):
                return resolved
    raise LookError("PROMPT_NOT_READY", "选中的局部特点暂无英文版本，请切回中文", 409, details={"missing": True, "dim": t["dim"], "caseId": case_id})


def desk(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    """详情页指令台：整套风格、只取几项、带上用户自己的内容，三种情况都在这里拼。

    picks 只认页面上真有的特点（案例编号＋维度＋名称），原文由这里去取。只取几项时，不带入整套风格和案例内容。
    """
    from tools import look_pages
    aid, lang, target = lib._check_id(b.get("id")), b.get("lang") or "zh", b.get("target") or "general"
    if lang not in ("zh", "en") or target not in TARGETS:
        raise LookError("INVALID_PARAM", "没有这种提示词")
    zh, aspect = lang == "zh", b.get("aspect") or "16:9"
    sec = 8 if b.get("duration") is None else b.get("duration")
    if aspect not in RATIO or not _is_finite_num(sec) or not 1 <= sec <= 60:
        raise LookError("INVALID_PARAM", "画幅或时长不对")
    page = look_pages.build(root, aid)
    cases_by_id = {c["id"]: c for k in ("cases", "variants", "nearStyles") for c in page[k]}
    rows = {(c["id"], t["dim"], t["label"]): (t, c) for k in ("cases", "variants", "nearStyles") for c in page[k] for t in c["traits"]} | {("", t["dim"], t["label"]): (t, None) for t in page["traits"]}
    picks: list[tuple[str, dict[str, Any], str]] = []
    for p in b.get("picks") or []:
        cid = p.get("caseId") or ""
        key = (cid, p.get("dim"), p.get("label"))
        if key not in rows:
            raise LookError("INVALID_PARAM", "选中的特点已经不在这一页，请刷新后重选")
        t, case = rows[key]
        dur = (case or cases_by_id.get(cid) or {}).get("duration")
        clip_txt = _format_clip_range(p.get("clipRange"), dur, lang)
        picks.append((cid, t, clip_txt))
    whole, brief = bool(b.get("whole", True)), str(b.get("brief") or "").strip()[:2000]
    if not whole and not picks:
        raise LookError("INVALID_PARAM", "先选整套风格，或至少选一项特点")
    cut = lambda v: [x.strip() for x in _SEP.split(str(v or "")[:600]) if x.strip()]
    keep, avoid = cut(b.get("keep")), cut(b.get("avoid"))
    names = lib.DIMS if zh else DIM_EN
    want = {"image": (f"输出：一张 {aspect} 的静态图，不加水印", f"Output: one still image, {aspect}, no watermark"),
            "video": (f"输出：{_num(sec)} 秒、{aspect} 的视频，重要信息要停够读完的时间", f"Output: a {_num(sec)}-second {aspect} video; hold key information long enough to read"),
            "code": (f"输出：{_num(sec)} 秒、{aspect} 的单文件 HTML，提供 window.seekTo(秒)，同一时间画面必须相同，首帧就绪后设 window.__ready = true", f"Output: one self-contained HTML file, {_num(sec)} s, {aspect}; expose window.seekTo(seconds), identical output for the same time, set window.__ready = true after the first frame")}.get(target)
    has_cjk = lambda items: any(_CJK.search(x) for x in items)
    brief_cjk = bool(brief and _CJK.search(brief))
    if zh:
        head = f"按以下要求创作：{brief}" if brief else "为【主题】创作画面。"
    elif brief:
        head = f'Create for this brief (keep quoted Chinese verbatim): "{brief}"' if brief_cjk else f'Create for this brief: "{brief}"'
    else:
        head = "Create visuals for [SUBJECT]."
    L = [head]
    if want:
        L.append(want[0 if zh else 1])
    subjects: dict[str, dict[str, Any]] = {}
    if whole:
        s = subject(root, aid)
        subjects[aid] = s
        have = kinds(root, s, lang)
        if lang == "en" and not ({"general", "quick", "replica"} & set(have)):
            raise LookError("PROMPT_NOT_READY", "这一条还没有英文提示词，请切回中文", 409, details={"missing": True})
        pick_kind = "general" if "general" in have else "main"
        L += ["", make(root, aid, pick_kind, lang=lang)["text"]]
    if picks:
        if zh:
            lines = [f"- {names[t['dim']]}：{t['value']}{clip_txt}" for _, t, clip_txt in picks]
        else:
            lines = [f"- {names[t['dim']]}: {_trait_en(root, aid, cid, t, subjects)}{clip_txt}" for cid, t, clip_txt in picks]
        L += ["", ("## 另外加上这几项，与上面冲突时以这几项为准" if whole else "## 只采用下面这几项") if zh else ("## Also apply these; they win over the rules above" if whole else "## Apply only these"), *lines]
    if keep:
        note_zh = " (keep quoted Chinese verbatim)" if not zh and not brief_cjk and has_cjk(keep) else ""
        L += ["", "## 必须保留" if zh else f"## Must keep{note_zh}", *_list(keep)]
    if avoid:
        note_zh = " (keep quoted Chinese verbatim)" if not zh and not brief_cjk and not has_cjk(keep) and has_cjk(avoid) else ""
        L += ["", "## 不要出现" if zh else f"## Avoid{note_zh}", *_list(avoid)]
    if not whole:
        L += ["", "## 不要带入" if zh else "## Do not bring in", *_list(["没选的视角、版式、配色、字体和节奏，都沿用我现有作品的设定", KEEP_OUT[0]] if zh else ["Any perspective, layout, palette, type or rhythm not listed above; keep my project's own settings", KEEP_OUT[1]])]
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(L)).strip()
    return {"id": aid, "text": text, "lang": lang, "target": target, "whole": whole, "picks": len(picks), "sha": hashlib.sha256(text.encode()).hexdigest()[:16]}


def lint(root: Path, aid: str) -> list[str]:
    """一条资产的提示词有没有依赖上下文、空泛、缺数值或残留占位。"""
    s, bad = subject(root, aid), []
    for lang in ("zh", "en"):
        for k in kinds(root, s, lang):
            try:
                t = make(root, aid, k, lang=lang, original=True)["text"]
            except (LookError, KeyError, ValueError) as exc:
                bad.append(f"{k}/{lang} 生成失败：{exc}")
                continue
            if q := CONTEXT.search(t):
                bad.append(f"{k}/{lang} 依赖上下文：{q[0]}")
            if q := VAGUE.search(t):
                bad.append(f"{k}/{lang} 空泛说法：{q[0]}")
            code = "```glsl" in t
            t = re.sub(r"```glsl.*?```", "", t, flags=re.S)
            if TOKEN.search(t) or "{" in t.replace("`", "") and k != "html":
                bad.append(f"{k}/{lang} 有没换掉的占位")
            if k == "replica" and not code and len(re.findall(r"\d+(?:\.\d+)?%", t)) < 6:
                bad.append(f"{k}/{lang} 坐标太少，照着做不出来")
    return bad


def dump(root: Path, aid: str) -> str:
    return json.dumps({k: make(root, aid, k)["text"] for k in kinds(root, subject(root, aid))}, ensure_ascii=False)
