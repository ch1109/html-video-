#!/usr/bin/env python3
"""tokens.json → tokens.css / tokens.js 编译、Token 红线静态 lint、安全区 caption-zone 生成。

用法：
  compile_tokens.py build --tokens T --out COMPOSITION_DIR [--project P]
  compile_tokens.py lint  --tokens T --composition COMPOSITION_DIR [--project P]
  compile_tokens.py zones --tokens T
  compile_tokens.py evidence --tokens T --evidence tokens.evidence.json --base references/REF-001
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import composition_fingerprint  # noqa: E402

SCHEMA = json.loads((Path(__file__).parent / "schemas" / "tokens.schema.json").read_text(encoding="utf-8"))
HEADER = "/* 自动生成：tools/compile_tokens.py ← {src}（{id}@{ver}）。禁止手改，修改 tokens.json 后重新编译。 */\n"
SCAN_EXT = {".html", ".css", ".js", ".svg"}
SKIP_NAMES = {"tokens.css", "tokens.js"}
SKIP_DIRS = {"assets", "node_modules", ".hyperframes"}
GENERIC_KEYWORDS = {"inherit", "initial", "unset", "revert"}
NAMED_COLORS = ("white|black|red|green|blue|yellow|gray|grey|orange|purple|pink|brown|cyan|magenta|"
                "navy|teal|lime|maroon|olive|silver|gold")
ALLOW_MARK = "tokens-lint: allow"


class TokenError(ValueError):
    pass


# ---------- 加载与校验 ----------
def load_tokens(path: str | Path) -> dict:
    path = Path(path)
    data = json.loads(path.read_text(encoding="utf-8"))
    errors = sorted(Draft202012Validator(SCHEMA).iter_errors(data), key=lambda e: list(e.path))
    if errors:
        lines = [f"{'/'.join(map(str, e.path)) or '<root>'}: {e.message}" for e in errors]
        raise TokenError("tokens.json 校验失败:\n" + "\n".join(lines))
    semantic = _semantic_errors(data)
    if semantic:
        raise TokenError("tokens.json 校验失败:\n" + "\n".join(semantic))
    data["_source"] = str(path)
    data["_base"] = str(path.parent)
    return data


COLOR_REF_FIELDS = ("fill", "text", "stroke")


def _semantic_errors(d: dict) -> list[str]:
    """schema 表达不了的交叉引用：元素/背景颜色只能引用色板键名，字号只能引用字号阶梯键名。"""
    palette, scale = set(d["color"]["palette"]), set(d["typography"]["scale"])
    errs = []
    bg = d.get("background")
    if bg and bg["color"] not in palette:
        errs.append(f"background/color: {bg['color']!r} 不是色板键名 {sorted(palette)}")
    for name, el in (d.get("elements") or {}).items():
        for f in COLOR_REF_FIELDS:
            if f in el and el[f] not in palette:
                errs.append(f"elements/{name}/{f}: {el[f]!r} 不是色板键名 {sorted(palette)}")
        if "fontSize" in el and el["fontSize"] not in scale:
            errs.append(f"elements/{name}/fontSize: {el['fontSize']!r} 不是字号阶梯键名 {sorted(scale)}")
    return errs


# ---------- 证据覆盖（S1 R5.3：每个 token 值可追溯到 GEN 或测量证据）----------
EVIDENCE_EXEMPT = ("/id", "/version", "/status", "/note", "/approval", "/typography/families")


def _leaves(node, path: str = ""):
    if isinstance(node, dict):
        for k, v in node.items():
            yield from _leaves(v, f"{path}/{k}")
    elif isinstance(node, list) and any(isinstance(x, (dict, list)) for x in node):
        for i, v in enumerate(node):
            yield from _leaves(v, f"{path}/{i}")
    else:
        yield path


def evidence_missing(tokens: dict, evidence: dict) -> list[str]:
    """返回没有证据覆盖的叶子路径（JSON Pointer）；证据可挂在任一祖先路径上。"""
    keys = [k.rstrip("/") for k, v in evidence.items() if v]
    out = []
    for leaf in _leaves({k: v for k, v in tokens.items() if not k.startswith("_")}):
        if leaf.startswith(EVIDENCE_EXEMPT):
            continue
        if not any(leaf == k or leaf.startswith(k + "/") for k in keys):
            out.append(leaf)
    return out


GEN_ID = re.compile(r"^GEN-\d{3,}$")


def _resolve_plate_sources(folder: Path, base: Path, ev: dict) -> dict:
    """旧集锦把来源写成带时间码的说明。只接受与实际导出快照逐项一致的引用。"""
    from tools import project_timeline, style_plates
    meta = style_plates.metadata(folder)
    if not meta:
        return ev
    source = str(meta.get("source") or "")
    match = re.fullmatch(r"projects/([a-zA-Z0-9][a-zA-Z0-9_-]*)/exports/(v[0-9]{3,})\.mp4", source)
    if not match or not (base / source).resolve().is_relative_to(base.resolve()):
        return ev
    pid, ver = match.groups()
    project = base / "projects" / pid
    try:
        cfg = json.loads((project / "project.json").read_text(encoding="utf-8"))
        rec = next(e for e in cfg["exports"] if e["version"] == ver and e["path"] == f"exports/{ver}.mp4")
        snapshot = project_timeline.read_snapshot(project, rec)
        num = str(meta["index"]).zfill(2)
        a, b = meta["start"], meta["end"]
        if not snapshot or not any(s["startSec"] == a and s["endSec"] == b and
                                   s["title"] == f'{num} · {meta["name"]}' for s in snapshot["shots"]):
            return ev
    except (OSError, ValueError, KeyError, TypeError, StopIteration):
        return ev
    label = f"GEN-PLATE-{num} · {source} {a}–{b} 秒，参考原片主视觉与时序"
    defaults = {"/rules", "/elements", "/safeArea", "/spacing", "/audio", "/typography/minSize", "/typography/lineHeight"}
    resolved = dict(ev)
    for ptr, item in ev.items():
        if item == label:
            resolved[ptr] = [source, f"projects/{pid}/exports/{ver}.review.json"]
        elif ptr in defaults and item == "工作台候选默认值，可按新稿调整":
            resolved[ptr] = ["tools/workbench_api.py"]
    return resolved


def check_evidence(tokens_path: str | Path, evidence_path: str | Path, base: str | Path) -> Result:
    """tokens.evidence.json：{"/json/pointer": ["GEN-001", "analysis/measures/x.json", ...]}。
    文件类证据相对 base（参考档案目录）解析，必须存在；GEN-xxx 须在 base/motion.md 中有同名标题。"""
    res = Result(tool="compile_tokens.evidence")
    t = load_tokens(tokens_path)
    ev = json.loads(Path(evidence_path).read_text(encoding="utf-8"))
    if any(isinstance(v, str) for v in ev.values()):
        ev = _resolve_plate_sources(Path(tokens_path).parent, Path(base), ev)
    motion = Path(base) / "motion.md"
    known = set(re.findall(r"^#+\s*(GEN-\d{3,})\b", motion.read_text(encoding="utf-8"), re.M)) if motion.exists() else None
    for ptr, items in ev.items():
        if not isinstance(items, list) or not all(isinstance(it, str) and it.strip() for it in items):
            res.add_issue("EVIDENCE_FORMAT", f"{ptr} 请提供有效的证据列表或可核对的集锦来源", location=str(evidence_path))
            continue
        for it in items:
            if GEN_ID.match(it):
                if known is not None and it not in known:
                    res.add_issue("EVIDENCE_GEN_UNKNOWN", f"{ptr} 引用的 {it} 在 motion.md 中不存在", location=str(evidence_path))
            elif not (Path(base) / it).exists():
                res.add_issue("EVIDENCE_FILE_MISSING", f"{ptr} 的证据文件不存在: {it}", location=str(evidence_path))
    missing = evidence_missing(t, ev)
    for m in missing:
        res.add_issue("EVIDENCE_MISSING", f"{m} 没有证据（GEN 或测量文件）", location=str(tokens_path))
    total = sum(1 for leaf in _leaves({k: v for k, v in t.items() if not k.startswith("_")})
                if not leaf.startswith(EVIDENCE_EXEMPT))
    res.add_check(Check("evidence-coverage", "fail" if missing else "pass",
                        {"covered": total - len(missing), "total": total}))
    res.add_check(Check("evidence-files", "fail" if any(i["code"] in ("EVIDENCE_FILE_MISSING", "EVIDENCE_GEN_UNKNOWN", "EVIDENCE_FORMAT")
                                                        for i in res.issues) else "pass"))
    return res


# ---------- 编译 ----------
def _px(v: float) -> str:
    return f"{int(v)}px" if float(v).is_integer() else f"{v}px"


def _font_file(entry: dict) -> str:
    return Path(entry["path"]).name


def render_css(t: dict) -> str:
    c, s, ty = t["canvas"], t["safeArea"], t["typography"]
    out = [HEADER.format(src=Path(t.get("_source", "tokens.json")).name, id=t["id"], ver=t["version"])]
    for key in sorted(ty["families"]):
        fam = ty["families"][key]
        for f in sorted(fam["files"], key=lambda x: x["weight"]):
            out.append("@font-face {\n"
                       f"  font-family: '{fam['name']}';\n"
                       f"  src: url('assets/fonts/{_font_file(f)}');\n"
                       f"  font-weight: {f['weight']};\n"
                       "  font-style: normal;\n  font-display: block;\n}\n")
    v = [f"--canvas-w: {_px(c['width'])}", f"--canvas-h: {_px(c['height'])}"]
    v += [f"--safe-{k}: {_px(s[k])}" for k in ("top", "bottom", "left", "right")]
    if "captionBand" in s:
        cb = s["captionBand"]
        v += [f"--caption-top: {_px(cb['top'])}", f"--caption-bottom: {_px(cb['bottom'])}",
              f"--caption-left: {_px(cb.get('left', s['left']))}", f"--caption-right: {_px(cb.get('right', s['right']))}"]
    for key in sorted(ty["families"]):
        fam = ty["families"][key]
        stack = [f"'{fam['name']}'"] + [f"'{x}'" if " " in x else x for x in fam.get("fallback", [])]
        v.append(f"--font-{key}: {', '.join(stack)}")
    v += [f"--fs-{k}: {_px(val)}" for k, val in sorted(ty["scale"].items())]
    v.append(f"--fs-min: {_px(ty['minSize'])}")
    v += [f"--lh-{k}: {val}" for k, val in sorted(ty.get("lineHeight", {}).items())]
    v += [f"--color-{k}: {val}" for k, val in sorted(t["color"]["palette"].items())]
    v += [f"--space-{i + 1}: {_px(val)}" for i, val in enumerate(t["spacing"])]
    v += [f"--dur-{k}: {val}s" for k, val in sorted(t["motion"].get("durations", {}).items())]
    v += _extended_vars(t)
    out.append(":root {\n" + "".join(f"  {x};\n" for x in v) + "}\n")
    out.append(".safe-box {\n  position: absolute;\n  top: var(--safe-top);\n  bottom: var(--safe-bottom);\n"
               "  left: var(--safe-left);\n  right: var(--safe-right);\n}\n")
    if "captionBand" in s:
        out.append(".caption-band {\n  position: absolute;\n  left: var(--caption-left);\n  right: var(--caption-right);\n"
                   "  top: var(--caption-top);\n  height: calc(var(--caption-bottom) - var(--caption-top));\n}\n")
    return "\n".join(out)


def _extended_vars(t: dict) -> list[str]:
    v = []
    bg = t.get("background")
    if bg:
        v.append(f"--bg-color: var(--color-{bg['color']})")
        tex = bg.get("texture") or {}
        if "strength" in tex:
            v.append(f"--bg-texture-strength: {tex['strength']}")
    for name, el in sorted((t.get("elements") or {}).items()):
        pre = f"--el-{name}"
        for f in COLOR_REF_FIELDS:
            if f in el:
                v.append(f"{pre}-{f}: var(--color-{el[f]})")
        if "strokeWidth" in el:
            v.append(f"{pre}-stroke-width: {_px(el['strokeWidth'])}")
        if "radius" in el:
            v.append(f"{pre}-radius: {_px(el['radius'])}")
        if "padding" in el:
            v.append(f"{pre}-padding: {' '.join(_px(x) for x in el['padding'])}")
        if "offset" in el:
            v += [f"{pre}-offset-x: {_px(el['offset']['x'])}", f"{pre}-offset-y: {_px(el['offset']['y'])}"]
        if "opacity" in el:
            v.append(f"{pre}-opacity: {el['opacity']}")
        if "fontSize" in el:
            v.append(f"{pre}-font-size: var(--fs-{el['fontSize']})")
        if "filter" in el:
            v.append(f"{pre}-filter: {el['filter']}")
    for name, r in sorted(((t.get("layout") or {}).get("regions") or {}).items()):
        v += [f"--region-{name}-{k}: {_px(r[k])}" for k in ("x", "y", "w", "h")]
    return v


def render_js(t: dict) -> str:
    payload = {"id": t["id"], "version": t["version"], "canvas": t["canvas"], "safeArea": t["safeArea"],
               "motion": t["motion"], "palette": t["color"]["palette"], "scale": t["typography"]["scale"],
               **{k: t[k] for k in ("background", "elements", "layout", "rules") if k in t}}
    head = HEADER.format(src=Path(t.get("_source", "tokens.json")).name, id=t["id"], ver=t["version"])
    return head + "window.TOKENS = Object.freeze(" + json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + ");\n"


def _resolve_font(t: dict, rel: str) -> Path:
    p = Path(rel)
    if p.is_absolute():
        return p
    base = Path(t["_base"])
    cand = base / p
    if cand.exists():
        return cand
    root = Path(__file__).resolve().parent.parent
    return root / p


def build(tokens_path: str | Path, out_dir: str | Path) -> Result:
    res = Result(tool="compile_tokens.build")
    try:
        t = load_tokens(tokens_path)
    except TokenError as e:
        res.add_issue("TOKENS_INVALID", str(e), location=str(tokens_path))
        res.nextAction = "按字段路径修正 tokens.json 后重新编译"
        return res
    out = Path(out_dir)
    fonts_dir = out / "assets" / "fonts"
    fonts_dir.mkdir(parents=True, exist_ok=True)
    for fam in t["typography"]["families"].values():
        for f in fam["files"]:
            src = _resolve_font(t, f["path"])
            if not src.exists():
                res.add_issue("FONT_MISSING", f"字体文件不存在: {f['path']}", location=str(src))
                continue
            digest = hashlib.sha256(src.read_bytes()).hexdigest()
            if f.get("sha256") and f["sha256"] != digest:
                res.add_issue("FONT_SHA_MISMATCH", f"字体摘要不符: {f['path']}", location=str(src),
                              expected=f["sha256"], actual=digest)
                continue
            dst = fonts_dir / src.name
            shutil.copyfile(src, dst)
            res.artifacts.append(str(dst))
    if res.issues:
        res.nextAction = "补齐或核对字体文件后重新编译"
        return res
    (out / "tokens.css").write_text(render_css(t), encoding="utf-8")
    (out / "tokens.js").write_text(render_js(t), encoding="utf-8")
    res.artifacts += [str(out / "tokens.css"), str(out / "tokens.js")]
    res.nextAction = "在 composition 入口引入 tokens.css / tokens.js"
    return res


# ---------- lint ----------
_HEX = re.compile(r"(?:[:=]\s*[\"']?|[(,\s])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])")
_FUNC = re.compile(r"\b(rgba?|hsla?)\(([^)]*)\)")
_NAMED = re.compile(r"\b(?:color|background(?:-color)?|fill|stroke|border(?:-[\w-]+)?)\s*[:=]\s*[\"']?"
                    rf"(?:[^;\"'}}\n]*?\s)?({NAMED_COLORS})\b", re.I)
_FAMILY = re.compile(r"(?:font-family|fontFamily)\s*:\s*([^;}\n]+)")
_SIZE = re.compile(r"(?:font-size\s*:\s*(\d+(?:\.\d+)?)px|fontSize\s*:\s*[\"']?(\d+(?:\.\d+)?)(?:px)?\b)")


def _norm_hex(h: str) -> str:
    h = h.lower()
    if len(h) in (3, 4):
        h = "".join(ch * 2 for ch in h[:3])
    return h[:6]


def _families_allowed(t: dict) -> set[str]:
    allowed = set(GENERIC_KEYWORDS)
    for fam in t["typography"]["families"].values():
        allowed.add(fam["name"].lower())
        allowed.update(x.lower() for x in fam.get("fallback", []))
    return allowed


def _iter_files(comp: Path):
    for p in sorted(comp.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in SCAN_EXT or p.name in SKIP_NAMES:
            continue
        if any(part in SKIP_DIRS for part in p.relative_to(comp).parts[:-1]):
            continue
        yield p


def _line_issues(t: dict, line: str, palette: set[str], fams: set[str]) -> list[tuple[str, str, str]]:
    found: list[tuple[str, str, str]] = []
    for m in _HEX.finditer(line):
        if _norm_hex(m.group(1)) not in palette:
            found.append(("TOKEN_COLOR_OUTSIDE_PALETTE", "blocking", f"#{m.group(1)}"))
    for m in _FUNC.finditer(line):
        kind, args = m.group(1).lower(), m.group(2)
        if args.strip().startswith("var("):
            continue
        ok = False
        if kind.startswith("rgb"):
            nums = re.findall(r"[\d.]+", args)[:3]
            if len(nums) == 3:
                ok = "".join(f"{round(float(n)):02x}" for n in nums) in palette
        if not ok:
            found.append(("TOKEN_COLOR_OUTSIDE_PALETTE", "blocking", m.group(0)))
    for m in _NAMED.finditer(line):
        found.append(("TOKEN_COLOR_OUTSIDE_PALETTE", "blocking", m.group(1)))
    for m in _FAMILY.finditer(line):
        value = re.split(r"[\"']\s*(?:>|/|\w+=|\}|\)|$)", m.group(1).strip())[0]
        for part in value.split(","):
            name = part.strip().strip("\"'").strip()
            if not name or name.startswith("var(--font-"):
                continue
            if name.lower() not in fams:
                found.append(("TOKEN_FONT_UNAPPROVED", "blocking", name))
    scale = {float(v) for v in t["typography"]["scale"].values()}
    for m in _SIZE.finditer(line):
        size = float(m.group(1) or m.group(2))
        if size < t["typography"]["minSize"]:
            found.append(("TOKEN_FONT_SIZE_OUT_OF_RANGE", "blocking", f"{size:g}px"))
        elif size not in scale:
            found.append(("TOKEN_FONT_SIZE_OFF_SCALE", "warning", f"{size:g}px"))
    return found


def lint(t: dict, composition: str | Path) -> Result:
    res = Result(tool="compile_tokens.lint")
    comp = Path(composition)
    palette = {_norm_hex(v[1:]) for v in t["color"]["palette"].values()}
    fams = _families_allowed(t)
    index = comp / "index.html"
    if not index.exists() or "tokens.css" not in index.read_text(encoding="utf-8"):
        res.add_issue("TOKEN_CSS_MISSING", "入口 index.html 未引入 tokens.css", location=str(index))
    files = 0
    for p in _iter_files(comp):
        files += 1
        for no, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            found = _line_issues(t, line, palette, fams)
            if not found:
                continue
            if ALLOW_MARK in line:
                res.add_issue("TOKEN_EXCEPTION", f"已标注例外: {line.split(ALLOW_MARK, 1)[1].strip(' */-') or '未写理由'}",
                              severity="info", location=str(p), line=no,
                              values=[v for _, _, v in found])
                continue
            for code, sev, value in found:
                res.add_issue(code, f"{value} 违反 {t['id']}@{t['version']} Token 约束", severity=sev,
                              location=str(p), line=no, value=value)
    res.metrics["filesScanned"] = files
    res.metrics["fingerprint"] = composition_fingerprint(comp)
    # 每条规则一项检查：没有扫描到任何文件时不得判 pass（S0 Reviewer：checks 为空却 pass）
    rules = {"tokens-css": ("TOKEN_CSS_MISSING",), "font-family": ("TOKEN_FONT_UNAPPROVED",),
             "color-palette": ("TOKEN_COLOR_OUTSIDE_PALETTE",),
             "font-size": ("TOKEN_FONT_SIZE_OUT_OF_RANGE", "TOKEN_FONT_SIZE_OFF_SCALE")}
    res.add_check(Check("files-scanned", "pass" if files else "not-tested", files, "composition 下的 html/css/js 文件数"))
    for name, codes in rules.items():
        hit = [i for i in res.issues if i["code"] in codes]
        if not files and name != "tokens-css":
            state = "not-tested"
        elif any(i["severity"] == "blocking" for i in hit):
            state = "fail"
        else:
            state = "needs-review" if hit else "pass"
        res.add_check(Check(name, state, len(hit)))
    if any(i["severity"] == "blocking" for i in res.issues):
        res.nextAction = "改用 var(--color-*/--font-*/--fs-*)；确需例外则行内标注 tokens-lint: allow + 理由并报用户批准"
    return res


# ---------- Remotion（S7）：tokens.ts / fonts.ts 与 TSX lint ----------
TS_HEADER = "/* 自动生成：tools/compile_tokens.py ← {src}（{id}@{ver}）。禁止手改，修改 tokens.json 后重新编译。 */\n"
REMOTION_SCAN_EXT = {".ts", ".tsx", ".js", ".jsx", ".css"}
# 逐帧渲染必须确定：动画只能由 useCurrentFrame() 驱动（director-craft；Remotion 官方要求）
_NONDETERMINISTIC = re.compile(
    r"\bMath\.random\s*\(|\bnew\s+(?:THREE\.)?Clock\s*\(|\.setAnimationLoop\s*\(|\bDate\.now\s*\(|\bnew\s+Date\s*\(|\bperformance\.now\s*\(|\brequestAnimationFrame\s*\("
    r"|\bset(?:Timeout|Interval)\s*\(|(?<![\w-])(?:animation|transition)(?:Name|Duration|Delay|TimingFunction)?\s*:"
    r"|(?<![\w-])(?:animation|transition)(?:-name|-duration|-delay|-timing-function)?\s*:")
_TS_JS_EXT = {".ts", ".tsx", ".js", ".jsx"}


def _ts_font_expr_only(line: str) -> bool:
    """TS/JS 行内 fontFamily 全部是表达式（FONT.sans、ROLE.font 等）而非字符串字面量 → 字体由 tokens 提供，不做名称校验。"""
    vals = [m.group(1).strip() for m in _FAMILY.finditer(line)]
    return bool(vals) and all(v[:1] not in "\"'`" for v in vals)


def _family_stack(fam: dict) -> str:
    return ", ".join([f"'{fam['name']}'"] + [f"'{x}'" if " " in x else x for x in fam.get("fallback", [])])


def _palette_hex(t: dict, key: str | None) -> str | None:
    return t["color"]["palette"].get(key) if key else None


def render_ts(t: dict) -> str:
    """Remotion 用 tokens.ts：与 render_js 同源，另给出字体栈与常用角色色（只读常量）。"""
    payload = {"id": t["id"], "version": t["version"], "canvas": t["canvas"], "safeArea": t["safeArea"],
               "motion": t["motion"], "palette": t["color"]["palette"], "scale": t["typography"]["scale"],
               "minSize": t["typography"]["minSize"], "lineHeight": t["typography"].get("lineHeight", {}),
               "spacing": t["spacing"],
               **{k: t[k] for k in ("background", "elements", "layout", "rules") if k in t}}
    fonts = {k: _family_stack(f) for k, f in sorted(t["typography"]["families"].items())}
    els = t.get("elements") or {}
    pal = t["color"]["palette"]
    first = next(iter(pal.values()))
    bg = _palette_hex(t, (t.get("background") or {}).get("color")) or first
    text = _palette_hex(t, (els.get("caption") or {}).get("text")) or _palette_hex(t, (els.get("label") or {}).get("text"))
    role = {"background": bg, "text": text or next((v for v in pal.values() if v != bg), first),
            "font": fonts[sorted(fonts)[0]]}
    head = TS_HEADER.format(src=Path(t.get("_source", "tokens.json")).name, id=t["id"], ver=t["version"])
    dump = lambda o: json.dumps(o, ensure_ascii=False, indent=2, sort_keys=True)  # noqa: E731
    return (head + f"export const TOKENS = {dump(payload)} as const;\n\n"
            f"/** CSS font-family 字体栈（按 tokens.typography.families 的键） */\nexport const FONT = {dump(fonts)} as const;\n\n"
            f"/** 由 tokens 推导的角色值：背景色取 background.color，正文色取 caption/label 的 text，font 为首个字体族的字体栈 */\nexport const ROLE = {dump(role)} as const;\n")


def render_fonts_ts(t: dict) -> str:
    files = [{"family": fam["name"], "file": _font_file(f), "weight": str(f["weight"])}
             for _, fam in sorted(t["typography"]["families"].items()) for f in sorted(fam["files"], key=lambda x: x["weight"])]
    head = TS_HEADER.format(src=Path(t.get("_source", "tokens.json")).name, id=t["id"], ver=t["version"])
    return head + (
        'import { loadFont } from "@remotion/fonts";\n'
        'import { continueRender, delayRender, staticFile } from "remotion";\n\n'
        f"export const FONT_FILES = {json.dumps(files, ensure_ascii=False, indent=2)} as const;\n\n"
        "// 字体只从本项目 public/fonts 加载（禁止 @remotion/google-fonts 等联网字体）；全部就绪后才开始截帧\n"
        'const handle = delayRender("加载 tokens 字体");\n'
        "Promise.all(FONT_FILES.map((f) => loadFont({ family: f.family, url: staticFile(`fonts/${f.file}`), weight: f.weight })))\n"
        "  .then(() => continueRender(handle))\n"
        "  .catch((err) => { throw err; });\n")


def build_remotion(tokens_path: str | Path, remotion_dir: str | Path) -> Result:
    """把字体复制到 remotion/public/fonts（核对 sha256），写 src/generated/tokens.ts 与 fonts.ts。"""
    res = Result(tool="compile_tokens.build_remotion")
    try:
        t = load_tokens(tokens_path)
    except TokenError as e:
        res.add_issue("TOKENS_INVALID", str(e), location=str(tokens_path))
        return res
    rdir = Path(remotion_dir)
    fonts_dir = rdir / "public" / "fonts"
    fonts_dir.mkdir(parents=True, exist_ok=True)
    for fam in t["typography"]["families"].values():
        for f in fam["files"]:
            src = _resolve_font(t, f["path"])
            if not src.exists():
                res.add_issue("FONT_MISSING", f"字体文件不存在: {f['path']}", location=str(src))
                continue
            digest = hashlib.sha256(src.read_bytes()).hexdigest()
            if f.get("sha256") and f["sha256"] != digest:
                res.add_issue("FONT_SHA_MISMATCH", f"字体摘要不符: {f['path']}", location=str(src),
                              expected=f["sha256"], actual=digest)
                continue
            dst = fonts_dir / src.name
            if not dst.exists() or hashlib.sha256(dst.read_bytes()).hexdigest() != digest:
                shutil.copyfile(src, dst)
    if res.issues:
        return res
    gen = rdir / "src" / "generated"
    gen.mkdir(parents=True, exist_ok=True)
    (gen / "tokens.ts").write_text(render_ts(t), encoding="utf-8")
    (gen / "fonts.ts").write_text(render_fonts_ts(t), encoding="utf-8")
    res.artifacts += [str(gen / "tokens.ts"), str(gen / "fonts.ts")]
    return res


def lint_remotion(t: dict, src_dir: str | Path) -> Result:
    """Remotion 工程 lint：颜色/字体/字号守 tokens（同 HTML 规则），并禁止非确定性写法；跳过 generated/。"""
    res = Result(tool="compile_tokens.lint_remotion")
    src = Path(src_dir)
    palette = {_norm_hex(v[1:]) for v in t["color"]["palette"].values()}
    fams = _families_allowed(t)
    files = 0
    imports_tokens = False
    for p in sorted(src.rglob("*")):
        rel = p.relative_to(src)
        if not p.is_file() or p.suffix.lower() not in REMOTION_SCAN_EXT or rel.parts[0] == "generated":
            continue
        files += 1
        text = p.read_text(encoding="utf-8")
        imports_tokens = imports_tokens or "generated/tokens" in text
        for no, line in enumerate(text.splitlines(), 1):
            skip_font = p.suffix.lower() in _TS_JS_EXT and _ts_font_expr_only(line)
            found = [f for f in _line_issues(t, line, palette, fams)
                     if not (skip_font and f[0] == "TOKEN_FONT_UNAPPROVED")]
            if _NONDETERMINISTIC.search(line):
                found.append(("REMOTION_NONDETERMINISTIC", "blocking", _NONDETERMINISTIC.search(line).group(0)))
            if not found:
                continue
            if ALLOW_MARK in line:
                res.add_issue("TOKEN_EXCEPTION", f"已标注例外: {line.split(ALLOW_MARK, 1)[1].strip(' */-') or '未写理由'}",
                              severity="info", location=str(p), line=no, values=[v for _, _, v in found])
                continue
            for code, sev, value in found:
                msg = (f"{value} 不确定：逐帧渲染只能由 useCurrentFrame() 驱动动画" if code == "REMOTION_NONDETERMINISTIC"
                       else f"{value} 违反 {t['id']}@{t['version']} Token 约束")
                res.add_issue(code, msg, severity=sev, location=str(p), line=no, value=value)
    if files and not imports_tokens:
        res.add_issue("TOKENS_TS_UNUSED", "src/ 下没有任何文件引入 generated/tokens", location=str(src))
    res.metrics["filesScanned"] = files
    rules = {"tokens-import": ("TOKENS_TS_UNUSED",), "font-family": ("TOKEN_FONT_UNAPPROVED",),
             "color-palette": ("TOKEN_COLOR_OUTSIDE_PALETTE",),
             "font-size": ("TOKEN_FONT_SIZE_OUT_OF_RANGE", "TOKEN_FONT_SIZE_OFF_SCALE"),
             "deterministic": ("REMOTION_NONDETERMINISTIC",)}
    res.add_check(Check("files-scanned", "pass" if files else "not-tested", files, "remotion/src 下（不含 generated/）的源文件数"))
    for name, codes in rules.items():
        hit = [i for i in res.issues if i["code"] in codes]
        if not files:
            state = "not-tested"
        elif any(i["severity"] == "blocking" for i in hit):
            state = "fail"
        else:
            state = "needs-review" if hit else "pass"
        res.add_check(Check(name, state, len(hit)))
    return res


# ---------- 安全区 ----------
def _f(v: float) -> str:
    return f"{v:.6f}".rstrip("0").rstrip(".") or "0"


def zones(t: dict) -> list[str]:
    w, h = t["canvas"]["width"], t["canvas"]["height"]
    s = t["safeArea"]
    bands = [(0, 0, 1, s["top"] / h), (0, 1 - s["bottom"] / h, 1, 1),
             (0, 0, s["left"] / w, 1), (1 - s["right"] / w, 0, 1, 1)]
    return [f"x0={_f(a)};y0={_f(b)};x1={_f(c)};y1={_f(d)};severity=error" for a, b, c, d in bands]


SEEK = ".1,.3,.5,.7,.9"


def caption_zone(t: dict) -> str | None:
    """字幕带保留区：非字幕文字进入即 error（hyperframes check 每次只接受一个 --caption-zone，S0 实测）。"""
    cb = t["safeArea"].get("captionBand")
    if not cb:
        return None
    w, h = t["canvas"]["width"], t["canvas"]["height"]
    left, right = cb.get("left", t["safeArea"]["left"]), cb.get("right", t["safeArea"]["right"])
    return (f"x0={_f(left / w)};y0={_f(cb['top'] / h)};x1={_f(1 - right / w)};y1={_f(cb['bottom'] / h)}"
            f";severity=error;seek={SEEK}")


# ---------- CLI ----------
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build"); b.add_argument("--tokens", required=True); b.add_argument("--out", required=True)
    b.add_argument("--project")
    li = sub.add_parser("lint"); li.add_argument("--tokens", required=True); li.add_argument("--composition", required=True)
    li.add_argument("--project")
    z = sub.add_parser("zones"); z.add_argument("--tokens", required=True)
    e = sub.add_parser("evidence"); e.add_argument("--tokens", required=True); e.add_argument("--evidence", required=True)
    e.add_argument("--base", required=True, help="证据文件相对路径的基准目录（参考档案）")
    a = ap.parse_args(argv)
    if a.cmd == "evidence":
        return check_evidence(a.tokens, a.evidence, a.base).emit()
    if a.cmd == "build":
        return build(a.tokens, a.out).emit(a.project)
    t = load_tokens(a.tokens)
    if a.cmd == "lint":
        return lint(t, a.composition).emit(a.project)
    print(json.dumps(zones(t)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
