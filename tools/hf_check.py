#!/usr/bin/env python3
"""hyperframes check 封装：运行检查 → 统一契约 → 按 tokens 声明的平台把 outside_safe_zone 升级为阻断。

- 保存原始报告 checks/hf-check.json、契约 checks/hf-check.result.json，快照复制到 checks/snapshots/。
- --caption-zone 每次只接受一个（S0 实测），主运行用于字幕带保留区；
  --brand-zones 时对品牌边距 4 个带逐一追加运行（仅布局，关闭对比度/craft）。
用法：hf_check.py --project P [--tokens T（缺省取 project.json tokensPath 或 style/tokens.json）] [--brand-zones]
"""
from __future__ import annotations

import argparse
import contextlib
import json
import shutil
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import composition_fingerprint  # noqa: E402
from tools.compile_tokens import caption_zone, load_tokens, zones  # noqa: E402

SECTIONS = ("lint", "runtime", "layout", "motion", "contrast", "craft", "audio")
PLATFORM_LABEL = {"tiktok": "TikTok", "reels": "Instagram Reels", "shorts": "YouTube Shorts"}


MAX_CONTRAST_TIMES = 5  # hyperframes 0.10.15 每次 check 对比度最多采 5 个时刻（源码常量，S0 实测）


def steady_times(sb: dict) -> list[float]:
    """稳态采样时刻（秒）：每个 cue 的前一帧（上一段动画已收尾、下一次变化尚未开始）+ 末帧，按帧号换算。

    S0 复核：仅靠 --at-transitions 时，对比度的 5 个采样点落在退场过渡帧和超出末帧的 11.1 s；
    改用 cue+15 帧后又落在高亮扫过、标题未出现的中途（v007 复核），故取「变化前一帧」。
    """
    fps = sb["fps"]
    shots = [sh for sc in sb["scenes"] for sh in sc["shots"]]
    last = shots[-1]["endFrameExclusive"] - 1
    frames = {c["frame"] - 1 for sh in shots for c in sh.get("cues", []) if 0 < c["frame"] <= last} | {last}
    return [round(f / fps, 3) for f in sorted(frames)]


def chunks(xs: list, n: int) -> list[list]:
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def merge_steady(res: Result, runs: list[dict]) -> None:
    """把稳态对比度运行（仅 --at，不含过渡采样）汇总为 contrast-steady 检查项。"""
    times, checked, passed, warns, errs = [], 0, 0, 0, 0
    for r in runs:
        c = r.get("contrast") or {}
        times += c.get("samples") or []
        checked += c.get("checked") or 0
        passed += c.get("passed") or 0
        for f in c.get("findings", []):
            if f.get("severity") not in ("error", "warning"):
                continue
            errs += f["severity"] == "error"
            warns += f["severity"] == "warning"
            res.add_issue(f.get("code", "unknown"), f.get("message", ""),
                          severity="blocking" if f["severity"] == "error" else "warning",
                          location=f"{f.get('selector')} @ {f.get('time')}s", section="contrast-steady")
    value = {"sampleTimes": times, "checked": checked, "passed": passed, "warnings": warns, "errors": errs}
    res.add_check(Check("contrast-steady", "fail" if errs else ("pass" if times else "not-tested"), value,
                        "每个 cue 前一帧与末帧（按帧号）单独采样；主检查的对比度采样多落在过渡帧"))


def safe_zone_flag(platforms: list[str]) -> str | None:
    if not platforms:
        return "off"
    return platforms[0] if len(platforms) == 1 else None


def summarize(report: dict, platforms: list[str]) -> Result:
    res = Result(tool="hf_check")
    if report.get("browserSkipped"):
        res.add_issue("BROWSER_SKIPPED", "浏览器审计未运行，layout/contrast/motion 为空而非干净")
    labels = [PLATFORM_LABEL.get(p, p) for p in platforms]
    for name in SECTIONS:
        s = report.get(name)
        if not isinstance(s, dict):
            res.add_check(Check(name, "not-tested", None, "报告缺少该节"))
            continue
        if s.get("enabled") is False:
            res.add_check(Check(name, "not-tested", None, "未启用（motion 需 *.motion.json 意图声明）"))
            continue
        escalated = 0
        for f in s.get("findings", []):
            loc = f"{f.get('selector')} @ {f.get('time')}s"
            if f.get("code") == "outside_safe_zone" and any(lb in (f.get("message") or "") for lb in labels):
                escalated += 1
                res.add_issue("PLATFORM_SAFE_ZONE", f.get("message", ""), location=loc, section=name)
            elif f.get("severity") in ("error", "warning"):
                sev = "blocking" if f["severity"] == "error" else "warning"
                res.add_issue(f.get("code", "unknown"), f.get("message", ""), severity=sev, location=loc, section=name)
        state = "fail" if s.get("errorCount", 0) or escalated else "pass"
        res.add_check(Check(name, state, {"errors": s.get("errorCount", 0), "warnings": s.get("warningCount", 0),
                                          "escalated": escalated}))
    return res


def _run_check(comp: Path, extra: list[str]) -> dict:
    p = _hf.run(["check", "--json", *extra], cwd=comp, timeout=900)
    try:
        return json.loads(p.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"hyperframes check 输出无法解析: {(p.stderr or p.stdout)[-600:]}") from e


ALPHA_BG_STYLE = '<style id="avs-alpha-preview-bg">html,body{{background:{bg} !important}}</style>'


@contextlib.contextmanager
def _check_dir(project: Path, comp: Path):
    """S12-R1.4：透明项目在预览底色（默认中灰）上做检查，对比度才有参照；
    在临时副本里注入底色，原工程不动。非透明项目直接用原目录。"""
    try:
        d = json.loads((project / "project.json").read_text(encoding="utf-8")).get("delivery") or {}
    except (OSError, ValueError):
        d = {}
    if d.get("alpha") is not True:
        yield comp, None
        return
    bg = d.get("previewBackground") or "#808080"
    with tempfile.TemporaryDirectory(prefix="avs-hfcheck-") as tmp:
        dst = Path(tmp) / "composition"
        shutil.copytree(comp, dst, ignore=shutil.ignore_patterns(".hyperframes", "node_modules"))
        idx = dst / "index.html"
        html = idx.read_text(encoding="utf-8")
        tag = ALPHA_BG_STYLE.format(bg=bg)
        idx.write_text(html.replace("</head>", tag + "</head>", 1) if "</head>" in html else tag + html, encoding="utf-8")
        yield dst, bg


def run(project: Path, tokens_file: Path, brand_zones: bool) -> Result:
    with _check_dir(project, project / "composition") as (run_dir, alpha_bg):
        res = _run(project, tokens_file, brand_zones, run_dir)
        if alpha_bg:
            res.metrics["alphaPreviewBackground"] = alpha_bg
            for c in res.checks:
                if c.name in ("contrast", "contrast-steady"):
                    c.detail = ((c.detail + "；") if c.detail else "") + \
                        f"透明项目：在预览底色 {alpha_bg} 上评估，是近似值，实际效果取决于叠放的画面"
            (project / "checks" / "hf-check.result.json").write_text(
                json.dumps(res.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return res


def _run(project: Path, tokens_file: Path, brand_zones: bool, comp: Path) -> Result:
    t = load_tokens(tokens_file)
    platforms = t["safeArea"].get("platforms", [])
    fingerprint = composition_fingerprint(project / "composition")  # 检查前取指纹：报告只对这一版工程有效
    extra = ["--snapshots", "--at-transitions"]
    flag = safe_zone_flag(platforms)
    if flag:
        extra.append(f"--safe-zone={flag}")
    cz = caption_zone(t)
    if cz:
        extra.append(f"--caption-zone={cz}")
    report = _run_check(comp, extra)
    checks_dir = project / "checks"
    checks_dir.mkdir(parents=True, exist_ok=True)
    (checks_dir / "hf-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res = summarize(report, platforms)
    res.artifacts.append(str(checks_dir / "hf-check.json"))
    snaps = checks_dir / "snapshots"
    if snaps.exists():
        shutil.rmtree(snaps)
    snaps.mkdir()
    for f in (report.get("snapshots") or {}).get("files", []):
        src = Path(f) if Path(f).is_absolute() else comp / f
        if src.exists():
            shutil.copy2(src, snaps / src.name)
    res.metrics["fingerprint"] = fingerprint
    sb_path = project / "plan" / "storyboard.json"
    steady_runs = []
    if sb_path.exists():
        for part in chunks(steady_times(json.loads(sb_path.read_text(encoding="utf-8"))), MAX_CONTRAST_TIMES):
            r = _run_check(comp, ["--snapshots", "--safe-zone=off", "--at=" + ",".join(f"{x:g}" for x in part)])
            steady_runs.append(r)
            for f in (r.get("snapshots") or {}).get("files", []):
                src = Path(f) if Path(f).is_absolute() else comp / f
                if src.exists():
                    shutil.copy2(src, snaps / f"steady-{src.name}")
        (checks_dir / "hf-check-steady.json").write_text(
            json.dumps(steady_runs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.artifacts.append(str(checks_dir / "hf-check-steady.json"))
    merge_steady(res, steady_runs)
    res.metrics["snapshots"] = len(list(snaps.iterdir()))
    if brand_zones:
        hits = 0
        for z in zones(t):
            r = _run_check(comp, ["--no-contrast", "--craft=false", "--safe-zone=off", f"--caption-zone={z};seek=.1,.3,.5,.7,.9"])
            for f in r.get("layout", {}).get("findings", []):
                if f.get("code") == "caption_zone_collision":
                    hits += 1
                    res.add_issue("BRAND_SAFE_AREA", f.get("message", ""), location=f"{f.get('selector')} @ {f.get('time')}s",
                                  zone=z)
        res.add_check(Check("brand-safe-area", "fail" if hits else "pass", hits, "按 tokens.safeArea 四边逐带检查"))
    else:
        res.add_check(Check("brand-safe-area", "not-applicable", None,
                            "以平台安全区（--safe-zone）为准；品牌边距更严时用 --brand-zones"))
    out = checks_dir / "hf-check.result.json"
    res.artifacts.append(str(out))
    res.nextAction = "修复阻断项后重跑" if res.final_status() == "fail" else "查看 checks/snapshots 关键帧后渲染"
    out.write_text(json.dumps(res.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--tokens")
    ap.add_argument("--brand-zones", action="store_true")
    a = ap.parse_args(argv)
    project = Path(a.project)
    return run(project, Path(a.tokens) if a.tokens else tokens_path(project), a.brand_zones).emit(project)


if __name__ == "__main__":
    sys.exit(main())
