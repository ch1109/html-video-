#!/usr/bin/env python3
"""把 gl-transitions 的转场改造成库里的动效资产（S35）。

    .venv/bin/python tools/open_transitions.py build <源码目录> [文件名 …]   # 按 library/open/transitions.txt 生成或更新样片
    .venv/bin/python tools/open_transitions.py list                         # 看已经改造了哪些

只搬 .glsl 本体，保留文件头里的作者和许可证；不改动它的画面算法。新增一个转场就在表里加一行。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402

LookError = lib.LookError
TABLE = "library/open/transitions.txt"
NOTES = "library/open/transitions-notes.txt"
SOURCE = "OS-gl-transitions"
TOTAL = 3.6
UNIFORM = re.compile(r"^\s*uniform\s+(\w+)\s+(\w+)\s*;\s*(?://\s*=\s*(.+))?$", re.M)
OPEN_OK = {"MIT", "BSD 2 Clause", "BSD 3 Clause"}


def _bad(msg: str) -> LookError:
    return LookError("INVALID_TRANSITION", msg)


def rows(root: Path) -> list[dict[str, Any]]:
    out = []
    for n, line in enumerate((root / TABLE).read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        cells = [c.strip() for c in line.split("|")]
        if len(cells) != 10:
            raise _bad(f"第 {n} 行有 {len(cells)} 栏，应为 10 栏")
        file, name, sub, look, fit, unfit, sec, a, b, params = cells
        out.append({"file": file, "name": name, "sub": sub, "look": look, "fit": fit, "unfit": unfit, "seconds": float(sec), "a": a, "b": b, "params": params})
    return out


def notes(root: Path) -> dict[str, dict[str, Any]]:
    out = {}
    for line in (root / NOTES).read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            file, names, plain, core, wrong, traits = (c.strip() for c in line.split("|"))
            out[file] = {"aliases": names.split("、"), "plain": plain + "。", "core": core.split("；"), "mistakes": wrong.split("；"), "traits": dict(zip(("dir", "space", "focus", "tone", "tempo"), traits.split()))}
    return out


def spec(r: dict[str, Any], note: dict[str, Any], own: list[dict[str, Any]], dur: float) -> dict[str, Any]:
    """能播、能改的转场以画面为准，文字只写用得上的。时间和参数来自源码，过程来自看过的连续画面。"""
    a, b = round((dur - r["seconds"]) / 2 / dur, 3), round((dur + r["seconds"]) / 2 / dur, 3)
    can = "、".join(p["label"] for p in own) or "没有专属可调项"
    return {"claims": {"oneLine": "observed", "plain": "observed", "build": "source", "phases": "source", "fit": "inferred"}, "oneLine": r["look"], **note,
            "build": [f"「{r['name']}」默认 {r['seconds']:g} 秒，前后各留一段正常画面", f"可调：{can}；另外都能改时长和快慢"],
            "phases": [{"from": 0, "to": a, "action": "前一张画面"}, {"from": a, "to": b, "action": r["look"]}, {"from": b, "to": 1, "action": "后一张画面"}],
            "fit": {"types": r["fit"], "assets": "前后两张图片，或两段视频", "seconds": f"{max(.3, r['seconds'] * .6):.1f} 到 {r['seconds'] * 1.5:.1f} 秒"}, "unfit": [r["unfit"]],
            "checks": [f"「{r['name']}」开始前是完整的前一张，结束后是完整的后一张", note["core"][0]], "limits": ["用两张静止画面渲染；接两段视频时，前一段末尾和后一段开头要各留出转场时长"]}


def head(code: str) -> dict[str, str]:
    return {m[1].lower(): m[2].strip() for m in re.finditer(r"^//\s*(Author|License|Description)\s*:\s*(.+)$", code, re.M | re.I)}


def picture(root: Path, ref: str) -> str:
    aid, _, start = ref.partition("/")
    if len(found := sorted((root / "library/media" / aid).glob(f"example-{start}*.webp"))) != 1:
        raise _bad(f"画面 {ref} 找到 {len(found)} 张，要正好一张")
    return found[0].relative_to(root).as_posix()


def _same(names: str) -> dict[str, str]:
    """选项写成「值 → 显示名」，这里两者相同。"""
    return {n: n for n in names.split()}


def _default(kind: str, raw: str) -> Any:
    nums = [float(x) for x in re.findall(r"-?\d+\.?\d*", raw.split("(", 1)[-1])]
    if kind == "color":
        return "#" + "".join(f"{round(max(0, min(1, x)) * 255):02x}" for x in (nums * 3 if len(nums) == 1 else nums)[:3])
    if kind == "dir":
        x, y = (nums * 2)[:2]
        return ("向右" if x > 0 else "向左") if abs(x) >= abs(y) else ("向上" if y > 0 else "向下")
    if kind == "yes":
        return "是" if raw.strip() == "true" else "否"
    return nums[0] if nums[0] % 1 else int(nums[0])


def params(code: str, spec: str) -> list[dict[str, Any]]:
    own = {m[2]: (m[1], (m[3] or "").strip()) for m in UNIFORM.finditer(code)}
    out = []
    for one in filter(None, (x.strip() for x in spec.split(","))):
        key, _, rest = one.partition("=")
        label, _, rule = rest.partition(":")
        if key not in own:
            raise _bad(f"源码里没有可调项 {key}")
        kind, raw = own[key]
        p: dict[str, Any] = {"key": key, "label": label}
        if rule in ("dir", "yes"):
            p |= {"type": "choice", "options": _same("向左 向右 向上 向下" if rule == "dir" else "否 是"), "default": _default(rule, raw)}
        elif rule == "color":
            p |= {"type": "color", "default": _default("color", raw)}
        else:
            lo, hi, step = re.fullmatch(r"(-?[\d.]+)~(-?[\d.]+)(?:/([\d.]+))?", rule).groups()  # type: ignore[union-attr]
            num = lambda v: int(v) if float(v) % 1 == 0 else float(v)  # noqa: E731
            p |= {"type": "number", "min": num(lo), "max": num(hi), "step": num(step or "1"), "default": _default(kind, raw)}
            if not p["min"] <= p["default"] <= p["max"]:
                raise _bad(f"{key} 的默认值 {p['default']} 不在 {rule} 里")
        out.append(p)
    return out


def _known(root: Path) -> dict[str, str]:
    """源文件 → 已有编号。"""
    return {(m.get("source") or {}).get("file", ""): sid for sid, m in lib.samples(root).items() if (m.get("source") or {}).get("open") == SOURCE}


def build(root: Path, src: Path, only: list[str] | None = None) -> list[dict[str, str]]:
    commit = lib.read_json(Path(str(src).rstrip("/") + ".json")) or {}
    known, done, said = _known(root), [], notes(root)
    for r in rows(root):
        if only and r["file"] not in only:
            continue
        rel = f"transitions/{r['file']}.glsl"
        code = (src / rel).read_text(encoding="utf-8")
        info = head(code)
        if info.get("license") not in OPEN_OK:
            raise _bad(f"{r['file']} 的许可证是 {info.get('license')}，不在可用名单里")
        own = params(code, r["params"])
        fields = {"name": r["name"], "action": r["look"], "constraint": f"别用在：{r['unfit']}", "tech": ["WebGL", "GLSL"], "lib": "M03", "sub": r["sub"],
                  "tags": ["转场", r["sub"]], "origin": "开源资源 gl-transitions", "license": f"{info['license']}，作者 {info.get('author', '未写明')}",
                  "links": [f"https://github.com/gl-transitions/gl-transitions/blob/{commit['commit']}/{rel}"]}
        aid = known.get(rel) or lib.create(root, "effect", fields, by="agent", basis="source", note="从开源转场改造")["id"]
        dur = TOTAL if r["seconds"] < 2.4 else round(r["seconds"] + 1.2, 2)
        cur = lib.get(root, aid)
        want = {**{k: fields[k] for k in ("name", "action", "constraint", "sub")}, "spec": spec(r, said[r["file"]], own, dur)}
        if any(cur.get(k) != v for k, v in want.items() if k != "spec") or any((cur.get("spec") or {}).get(k) != v for k, v in lib._spec(want["spec"]).items()):
            lib.save(root, aid, want, base_revision=cur["revision"], by="agent", note="按挑选表和说明表更新")
        out = root / "library/samples" / aid
        out.mkdir(parents=True, exist_ok=True)
        text = code.strip().replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")
        note = f"来自 gl-transitions（{commit['commit'][:10]}）的 {rel}。作者 {info.get('author')}，{info['license']} 许可证。算法未改动。"
        (out / "effect.js").write_text(f"/* {r['name']}。{note} */\nAVSLook.effect(\"{aid}\", AVSGL.effect({{ seconds: {r['seconds']} }}, `\n{text}\n`));\n", encoding="utf-8")
        (out / "sample.js").write_text(f"/* 两张画面之间的「{r['name']}」。 */\nAVSLook.sample(\"{aid}\", AVSGL.scene(\"{aid}\", {TOTAL if r['seconds'] < 2.4 else r['seconds'] + 1.2:g}));\n", encoding="utf-8")
        m = {"id": aid, "title": r["name"], "kind": "effect", "effect": True, "uses": [aid], "vendor": ["gl"], "duration": dur, "poster": round(dur / 2, 2),
             "mode": "live", "seekable": True, "aspects": ["16:9", "9:16", "1:1"], "tech": ["WebGL", "GLSL"], "grade": "applied",
             "note": f"{r['look']}。适合{r['fit']}。", "fit": r["fit"], "unfit": r["unfit"],
             "source": {"open": SOURCE, "file": rel, "commit": commit["commit"], "author": info.get("author", ""), "license": info["license"], "changed": "算法未改；加了中文可调项、换图和匀速推近的底"},
             "params": [{"key": "from", "label": "前一张画面", "type": "image", "role": "media", "file": picture(root, r["a"]), "default": ""},
                        {"key": "to", "label": "后一张画面", "type": "image", "role": "media", "file": picture(root, r["b"]), "default": ""},
                        {"key": "seconds", "label": "转场时长（秒）", "type": "number", "min": 0.3, "max": min(3.2, round(dur - 0.4, 1)), "step": 0.1, "default": r["seconds"]},
                        {"key": "ease", "label": "快慢", "type": "choice", "options": _same("匀速 柔和 先慢后快 先快后慢"), "default": "匀速"}, *own]}
        lib._cache._atomic_write_json(out / "manifest.json", m)
        done.append({"id": aid, "file": r["file"], "name": r["name"]})
    return done


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="改造开源转场")
    ap.add_argument("cmd", choices=("build", "list"))
    ap.add_argument("args", nargs="*")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "list":
            print(json.dumps(_known(ROOT), ensure_ascii=False, indent=1))
        else:
            print(json.dumps(build(ROOT, Path(a.args[0]), a.args[1:] or None), ensure_ascii=False))
    except LookError as exc:
        print(f"{exc.code}: {exc.message}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
