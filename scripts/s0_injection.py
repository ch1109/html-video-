#!/usr/bin/env python3
"""S0 违规注入验证（R6 / AT-04 子集）：在冒烟项目副本上逐项注入违规，记录拦截检查、定位与渲染是否被阻断。

每个用例使用独立副本，原项目不被修改。含一个对照组（不注入，应能渲染）和一个「检查后改动」用例。
用法：s0_injection.py --project projects/PROJECT-S0-SMOKE --workdir <临时目录> [--out checks/injection-report.json]
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from tools._fingerprint import composition_fingerprint  # noqa: E402
PY = str(ROOT / ".venv" / "bin" / "python")
SC01 = "composition/compositions/sc01.html"


def _sub(path: str, old: str, new: str):
    def f(p: Path) -> None:
        t = (p / path).read_text(encoding="utf-8")
        if t.count(old) != 1:
            raise SystemExit(f"注入锚点不唯一或不存在: {old!r}")
        (p / path).write_text(t.replace(old, new), encoding="utf-8")
    return f


def _rm(path: str):
    return lambda p: (p / path).unlink()


CASES = [
    {"id": "control", "desc": "对照组：不注入", "inject": None, "expect": "render"},
    {"id": "font", "desc": "未批准字体（Comic Sans MS）",
     "inject": _sub(SC01, "font-family: var(--font-sans);\n      color: var(--color-paper);",
                    'font-family: "Comic Sans MS", var(--font-sans);\n      color: var(--color-paper);')},
    {"id": "color", "desc": "色板外颜色（#00ff66）",
     "inject": _sub(SC01, "border: 4px solid var(--color-accent);", "border: 4px solid #00ff66;")},
    {"id": "overflow", "desc": "文字溢出（固定宽度容器内放长文案）",
     "inject": _sub(SC01, '<div id="sc01-tag-fund" class="sc01-tag">专项资金</div>',
                    '<div id="sc01-tag-fund" class="sc01-tag" style="width: 160px; white-space: nowrap">专项资金扶持计划</div>')},
    {"id": "safe-zone", "desc": "安全区越界（要点标签 left 120→40px）",
     "inject": _sub(SC01, "#sc01-tags {\n      position: absolute;\n      left: var(--safe-left);",
                    "#sc01-tags {\n      position: absolute;\n      left: 40px;")},
    {"id": "missing-video", "desc": "删除背景视频素材", "inject": _rm("composition/assets/AST-s0-texture-01.mp4")},
    {"id": "missing-audio", "desc": "删除口播音频素材", "inject": _rm("composition/assets/voice-tts.wav")},
    {"id": "stale", "desc": "检查通过后再改工程（标签色改为 ink）",
     "post": _sub(SC01, "border: 4px solid var(--color-accent);", "border: 4px solid var(--color-ink);")},
]


def _run(args: list[str], cwd: Path = ROOT) -> dict:
    p = subprocess.run([PY, *args], cwd=cwd, capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except json.JSONDecodeError:
        return {"status": "crash", "issues": [{"code": "CRASH", "message": (p.stderr or p.stdout)[-400:]}]}


def _brief(r: dict, sev=("blocking",)) -> dict:
    iss = [i for i in r.get("issues", []) if i.get("severity", "blocking") in sev]
    return {"status": r.get("status"),
            "issues": [{"code": i["code"], "location": i.get("location"), "line": i.get("line"),
                        "message": i.get("message", "")[:160]} for i in iss]}


def run_case(case: dict, src: Path, work: Path) -> dict:
    p = work / case["id"]
    if p.exists():
        shutil.rmtree(p)
    shutil.copytree(src, p, ignore=shutil.ignore_patterns(".hyperframes", "exports", "runs"))
    if case.get("inject"):
        case["inject"](p)
    t = p / "style" / "tokens.json"
    lint = _run(["tools/compile_tokens.py", "lint", "--tokens", str(t), "--composition", str(p / "composition")])
    (p / "checks" / "tokens-lint.json").write_text(json.dumps(lint, ensure_ascii=False), encoding="utf-8")
    hf = _run(["tools/hf_check.py", "--project", str(p)])
    _run(["tools/project_state.py", "--project", str(p), "--to", "revising", "--note", f"S0 注入 {case['id']}"])
    gate = _run(["tools/project_state.py", "--project", str(p), "--to", "checked"])
    if case.get("post"):
        case["post"](p)
    rend = _run(["tools/render.py", "--project", str(p), "--changes", f"注入 {case['id']}"])
    rendered = rend.get("status") in ("pass", "needs-review")
    expect_render = case.get("expect") == "render"
    return {"id": case["id"], "desc": case["desc"], "tokensLint": _brief(lint), "hfCheck": _brief(hf),
            "hfWarnings": [i["code"] for i in hf.get("issues", []) if i.get("severity") == "warning"],
            "gate": _brief(gate), "render": _brief(rend), "rendered": rendered,
            "ok": rendered == expect_render}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--workdir", required=True)
    ap.add_argument("--out")
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args(argv)
    src, work = Path(a.project).resolve(), Path(a.workdir)
    work.mkdir(parents=True, exist_ok=True)
    rows = [run_case(c, src, work) for c in CASES if not a.only or c["id"] in a.only]
    report = {"project": str(Path(a.project)), "compositionFingerprint": composition_fingerprint(src / "composition"),
              "cases": rows, "allOk": all(r["ok"] for r in rows)}
    text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if a.out:
        Path(a.out).write_text(text, encoding="utf-8")
    print(text)
    return 0 if report["allOk"] else 1


if __name__ == "__main__":
    sys.exit(main())
