#!/usr/bin/env python3
"""hyperframes check 封装：运行检查 → 统一契约 → 按 tokens 声明的平台把 outside_safe_zone 升级为阻断。

- 保存原始报告 checks/hf-check.json、契约 checks/hf-check.result.json，快照复制到 checks/snapshots/。
- --caption-zone 每次只接受一个（S0 实测），主运行用于字幕带保留区；
  --brand-zones 时对品牌边距 4 个带逐一追加运行（仅布局，关闭对比度/craft）。
用法：hf_check.py --project P [--tokens style/tokens.json] [--brand-zones]
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import _hf  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import composition_fingerprint  # noqa: E402
from tools.compile_tokens import caption_zone, load_tokens, zones  # noqa: E402

SECTIONS = ("lint", "runtime", "layout", "motion", "contrast", "craft", "audio")
PLATFORM_LABEL = {"tiktok": "TikTok", "reels": "Instagram Reels", "shorts": "YouTube Shorts"}


def safe_zone_flag(platforms: list[str]) -> str | None:
    if not platforms:
        return "off"
    return platforms[0] if len(platforms) == 1 else None


def summarize(report: dict, platforms: list[str]) -> Result:
    res = Result(tool="hf_check")
    if report.get("browserSkipped"):
        res.add_issue("BROWSER_SKIPPED", "浏览器审计未运行，layout/contrast/motion 为空而非干净")
    labels = [PLATFORM_LABEL[p] for p in platforms]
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


def run(project: Path, tokens_path: Path, brand_zones: bool) -> Result:
    t = load_tokens(tokens_path)
    platforms = t["safeArea"].get("platforms", [])
    comp = project / "composition"
    fingerprint = composition_fingerprint(comp)  # 检查前取指纹：报告只对这一版工程有效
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
    res.metrics["snapshots"] = len(list(snaps.iterdir()))
    res.metrics["fingerprint"] = fingerprint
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
    return run(project, Path(a.tokens) if a.tokens else project / "style" / "tokens.json", a.brand_zones).emit(project)


if __name__ == "__main__":
    sys.exit(main())
