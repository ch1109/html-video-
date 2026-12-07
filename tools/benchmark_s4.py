#!/usr/bin/env python3
"""S4 质量优先的效率、缓存与配方复用基线采集工具（PRD §19.3 / AT-23）。

- 只读采集各项目的真实导出耗时、运行日志耗时、缓存条数、配方/原创镜头分布与预算对账；
- 缺失实测记录时明确标 `null` 或 `"unknown"`，严禁虚构提效比例；
- 禁止把原创比例高等同于低效。
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
from pathlib import Path
from typing import Any


def _read_json(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def summarize_project_runs(proj_dir: Path) -> dict[str, Any]:
    """汇总单个项目 runs/RUN-*.json 与 runs/cache-index.json 实测耗时与缓存统计。"""
    runs_dir = proj_dir / "runs"
    steps: list[dict[str, Any]] = []
    total_ms = 0
    run_count = 0

    if runs_dir.is_dir():
        for p in sorted(runs_dir.glob("RUN-*.json")):
            data = _read_json(p)
            if not isinstance(data, dict):
                continue
            run_count += 1
            dur = (data.get("metrics") or {}).get("durationMs")
            dur_val = int(dur) if isinstance(dur, (int, float)) and not isinstance(dur, bool) else 0
            total_ms += dur_val
            steps.append({
                "runId": data.get("runId") or p.stem,
                "tool": data.get("tool") or "unknown",
                "status": data.get("status") or "unknown",
                "durationMs": dur_val if dur is not None else None,
            })

    cache_data = _read_json(runs_dir / "cache-index.json") or {}
    cache_steps = cache_data.get("steps") if isinstance(cache_data, dict) else {}
    if not isinstance(cache_steps, dict):
        cache_steps = {}
    cache_entries = len(cache_steps)
    cache_valid = sum(1 for v in cache_steps.values() if isinstance(v, dict) and v.get("valid"))
    failed_in_runs = sum(1 for s in steps if s.get("status") in ("fail", "failed"))

    return {
        "runCount": run_count,
        "totalDurationMs": total_ms,
        "failedRuns": failed_in_runs,
        "cacheEntries": cache_entries,
        "cacheValidEntries": cache_valid,
        "steps": steps[-12:],
    }


def _infer_cohort(proj_id: str, pj: dict[str, Any], ledger: dict[str, Any] | None) -> str:
    if isinstance(ledger, dict) and ledger.get("cohort"):
        return str(ledger["cohort"])
    up = proj_id.upper()
    if "S4" in up:
        return "s4-evolve" if "EVOLVE" in up else "s4-reuse"
    if "S3" in up:
        return "s3-production"
    if "S2-MIG" in up or "S2-EVOLVE" in up:
        return "s2-coldstart"
    return "other"


def _evaluate_quality_qualified(export_count: int, checks_dir: Path, ledger: dict[str, Any] | None) -> bool | None:
    """同质量前置门槛（PRD §19.3 / §13.3）：有导出且 0 fail，且五维加权 ≥ 4.0、单项 ≥ 3.0。"""
    if export_count <= 0:
        return False
    out_rep = _read_json(checks_dir / "output.json")
    if not isinstance(out_rep, dict) or out_rep.get("status") == "fail":
        return False
    if any(isinstance(c, dict) and c.get("state") == "fail" for c in (out_rep.get("checks") or [])):
        return False
    for gate_name in ("director-check.json", "hf-check.result.json", "tokens-lint.json"):
        rep = _read_json(checks_dir / gate_name)
        if isinstance(rep, dict) and rep.get("status") == "fail":
            return False
    rs = ledger.get("reviewerScore") if isinstance(ledger, dict) else None
    if not isinstance(rs, dict) or rs.get("weighted") is None:
        return None
    weighted = float(rs["weighted"])
    min_dim = float(rs["minDim"]) if rs.get("minDim") is not None else weighted
    return weighted >= 4.0 and min_dim >= 3.0


def _collect_one_project(proj_dir: Path) -> dict[str, Any]:
    pj = _read_json(proj_dir / "project.json") or {}
    engine = pj.get("engine") or ("html-director" if (proj_dir / "output_video.html").is_file() else "hyperframes")
    driver = pj.get("timingDriver") or (
        "speech" if ((proj_dir / "inputs" / "script.txt").is_file() or (proj_dir / "script.txt").is_file()) else "visual"
    )
    delivery = pj.get("delivery") or {}
    w = int(delivery.get("width") or (1920 if "16X9" in proj_dir.name.upper() else 1080))
    h = int(delivery.get("height") or (1080 if "16X9" in proj_dir.name.upper() else 1920))
    aspect = f"{w}×{h}"

    exports_meta = pj.get("exports") or []
    export_files = sorted((proj_dir / "exports").glob("*.mp4")) if (proj_dir / "exports").is_dir() else []
    export_count = max(len(exports_meta), len(export_files))
    latest_ver = None
    latest_wall_sec: float | None = None
    if exports_meta:
        last = exports_meta[-1]
        latest_ver = last.get("version")
        ws = (last.get("render") or {}).get("wallSec")
        if isinstance(ws, (int, float)) and not isinstance(ws, bool):
            latest_wall_sec = round(float(ws), 2)
    elif export_files:
        latest_ver = export_files[-1].stem

    run_summary = summarize_project_runs(proj_dir)

    sb = _read_json(proj_dir / "plan" / "storyboard.json") or {}
    recipe_shots = 0
    original_shots = 0
    for sc in sb.get("scenes") or []:
        if not isinstance(sc, dict):
            continue
        sc_rec = sc.get("recipeRef")
        for sh in sc.get("shots") or []:
            if not isinstance(sh, dict):
                continue
            if sh.get("recipeRef") or sc_rec:
                recipe_shots += 1
            else:
                original_shots += 1
    total_shots = recipe_shots + original_shots

    checks_dir = proj_dir / "checks"
    checks_pass = 0
    checks_total = 0
    if checks_dir.is_dir():
        for cp in checks_dir.glob("*.json"):
            if cp.name in ("hf-check.json", "hf-check-steady.json"):
                continue
            cd = _read_json(cp)
            if not isinstance(cd, dict):
                continue
            checks_total += 1
            if cd.get("status") == "pass":
                checks_pass += 1

    ledger = _read_json(proj_dir / "runs" / "budget-ledger.json")
    if isinstance(ledger, dict) and "spent" in ledger:
        ext_spend: Any = ledger.get("spent")
        entries = ledger.get("calls") if isinstance(ledger.get("calls"), list) else (ledger.get("entries") or [])
        has_unknown = any(
            isinstance(entry, dict) and (entry.get("costNote") == "unknown" or entry.get("cost") == "unknown")
            for entry in entries
        )
        if has_unknown and (ext_spend in (0, 0.0, None)):
            ext_spend = "unknown"
        currency = ledger.get("currency") or "CNY"
    else:
        ext_spend = "unknown"
        currency = "CNY"

    ledger_effort = _read_json(proj_dir / "runs" / "effort-ledger.json")
    proj_id = pj.get("projectId") or proj_dir.name
    cohort = _infer_cohort(proj_id, pj, ledger_effort)
    creative_mode = (
        (ledger_effort.get("creativeMode") if isinstance(ledger_effort, dict) else None)
        or pj.get("creativeMode")
        or ("evolve" if "EVOLVE" in proj_id.upper() else "faithful")
    )
    human_minutes = ledger_effort.get("humanMinutes") if isinstance(ledger_effort, dict) else {"prep": None, "review": None, "rework": None}
    model_tokens = ledger_effort.get("modelTokens", "unknown") if isinstance(ledger_effort, dict) else "unknown"
    unrelated_reruns = ledger_effort.get("unrelatedReruns") if isinstance(ledger_effort, dict) else None
    failed_runs = (
        ledger_effort.get("failedRuns")
        if isinstance(ledger_effort, dict) and ledger_effort.get("failedRuns") is not None
        else run_summary["failedRuns"]
    )
    reviewer_score = ledger_effort.get("reviewerScore") if isinstance(ledger_effort, dict) else None
    quality_qualified = _evaluate_quality_qualified(export_count, checks_dir, ledger_effort)

    return {
        "projectId": proj_id,
        "title": pj.get("title") or proj_dir.name,
        "cohort": cohort,
        "creativeMode": creative_mode,
        "engine": engine,
        "timingDriver": driver,
        "aspect": aspect,
        "status": pj.get("status") or ("awaiting_review" if export_count else "created"),
        "styleRef": pj.get("styleRef") or None,
        "exportCount": export_count,
        "latestExportVersion": latest_ver,
        "latestRenderWallSec": latest_wall_sec,
        "runsCount": run_summary["runCount"],
        "runsTotalDurationMs": run_summary["totalDurationMs"],
        "failedRuns": failed_runs,
        "unrelatedReruns": unrelated_reruns,
        "cacheEntries": run_summary["cacheEntries"],
        "cacheValidEntries": run_summary["cacheValidEntries"],
        "recipeShots": recipe_shots,
        "originalShots": original_shots,
        "totalShots": total_shots,
        "checksPass": checks_pass,
        "checksTotal": checks_total,
        "qualityQualified": quality_qualified,
        "reviewerScore": reviewer_score,
        "humanMinutes": human_minutes,
        "modelTokens": model_tokens,
        "externalSpend": ext_spend,
        "currency": currency,
    }


def _group_stats(rows: list[dict[str, Any]], key: str) -> dict[str, dict[str, Any]]:
    buckets: dict[str, list[dict[str, Any]]] = {}
    for r in rows:
        buckets.setdefault(str(r.get(key) or "unknown"), []).append(r)
    out: dict[str, dict[str, Any]] = {}
    for k in sorted(buckets):
        items = buckets[k]
        walls = [r["latestRenderWallSec"] for r in items if isinstance(r["latestRenderWallSec"], (int, float))]
        out[k] = {
            "count": len(items),
            "exportedCount": sum(1 for r in items if r["exportCount"] > 0),
            "medianRenderWallSec": round(statistics.median(walls), 2) if walls else None,
            "maxRenderWallSec": round(max(walls), 2) if walls else None,
            "recipeShots": sum(r["recipeShots"] for r in items),
            "originalShots": sum(r["originalShots"] for r in items),
            "qualityQualifiedCount": sum(1 for r in items if r["qualityQualified"] is True),
            "failedRuns": sum(r["failedRuns"] for r in items if isinstance(r["failedRuns"], int)),
        }
    return out


def compare_against_baselines(rows: list[dict[str, Any]], baselines_path: Path | None = None) -> dict[str, Any]:
    """仅当质量门槛达标（qualityQualified=True）时对照同质冷启动基线，否则标 unverified-quality-gap。"""
    base = _read_json(baselines_path) if baselines_path else None
    cold = ((base or {}).get("cohorts") or {}).get("s2-coldstart-hf-9x16") or {}
    cold_m = cold.get("metrics") or {}
    ext_human = (base or {}).get("externalHumanBaseline") or {"status": "unknown", "humanMinutesMedian": None}

    s4_rows = [r for r in rows if r.get("cohort") in ("s4-reuse", "s4-evolve")]
    qualified = [r for r in s4_rows if r.get("qualityQualified") is True]
    rejected = [r for r in s4_rows if r.get("qualityQualified") is False]
    pending = [r for r in s4_rows if r.get("qualityQualified") is None]

    qual_walls = [r["latestRenderWallSec"] for r in qualified if isinstance(r["latestRenderWallSec"], (int, float))]
    qual_exports = [r["exportCount"] for r in qualified]
    qual_runs = [r["runsCount"] for r in qualified]
    s4_median_wall = round(statistics.median(qual_walls), 2) if qual_walls else None
    cold_median_wall = cold_m.get("medianLatestRenderWallSec") if isinstance(cold_m, dict) else None

    if not s4_rows or not qualified or rejected:
        claim = "unverified-quality-gap"
    elif pending:
        claim = "partial-pending"
    elif (
        isinstance(s4_median_wall, (int, float))
        and isinstance(cold_median_wall, (int, float))
        and s4_median_wall > cold_median_wall
    ):
        claim = "unverified-slower-than-baseline"
    else:
        claim = "verified-equivalent-or-better"
    return {
        "efficiencyClaim": claim,
        "s4SampleCount": len(s4_rows),
        "qualityQualifiedCount": len(qualified),
        "qualityRejectedIds": [r["projectId"] for r in rejected],
        "coldStartBaselineId": "s2-coldstart-hf-9x16" if cold_m else None,
        "coldStartMetrics": cold_m or None,
        "s4QualifiedMetrics": {
            "medianLatestRenderWallSec": s4_median_wall,
            "maxLatestRenderWallSec": round(max(qual_walls), 2) if qual_walls else None,
            "medianExportCount": round(statistics.median(qual_exports), 2) if qual_exports else None,
            "medianRunsCount": round(statistics.median(qual_runs), 2) if qual_runs else None,
            "totalRecipeShots": sum(r["recipeShots"] for r in qualified),
            "totalOriginalShots": sum(r["originalShots"] for r in qualified),
            "totalUnrelatedReruns": sum(r["unrelatedReruns"] for r in qualified if isinstance(r["unrelatedReruns"], int)),
        },
        "externalHumanBaseline": ext_human,
    }


def collect_benchmark(root: str | Path) -> dict[str, Any]:
    """汇总全部项目真实效率、缓存命中与配方/原创分布基线（PRD §19.3）。"""
    root_p = Path(root).resolve()
    proj_root = root_p / "projects"
    rows: list[dict[str, Any]] = []
    if proj_root.is_dir():
        for d in sorted(proj_root.iterdir()):
            if d.is_dir() and not d.name.startswith("."):
                rows.append(_collect_one_project(d))

    wall_samples = [r["latestRenderWallSec"] for r in rows if isinstance(r["latestRenderWallSec"], (int, float))]
    total_recipe = sum(r["recipeShots"] for r in rows)
    total_orig = sum(r["originalShots"] for r in rows)
    total_shots = total_recipe + total_orig
    total_cache = sum(r["cacheEntries"] for r in rows)
    total_cache_valid = sum(r["cacheValidEntries"] for r in rows)
    reruns_vals = [r["unrelatedReruns"] for r in rows if isinstance(r["unrelatedReruns"], int)]

    by_group = {
        "cohort": _group_stats(rows, "cohort"),
        "engine": _group_stats(rows, "engine"),
        "aspect": _group_stats(rows, "aspect"),
    }
    baselines_file = root_p / "specs" / "S4-efficiency" / "baselines.json"
    baseline_cmp = compare_against_baselines(rows, baselines_file if baselines_file.is_file() else None)

    return {
        "policyNote": "质量优先口径（PRD §19.3）：原创比例高不等同于低效；仅对照相同类型、相似难度与同质量达标前提下的无效重跑与真实耗时。",
        "summary": {
            "projectCount": len(rows),
            "exportedProjects": sum(1 for r in rows if r["exportCount"] > 0),
            "totalExports": sum(r["exportCount"] for r in rows),
            "avgRenderWallSec": round(sum(wall_samples) / len(wall_samples), 2) if wall_samples else None,
            "medianRenderWallSec": round(statistics.median(wall_samples), 2) if wall_samples else None,
            "maxRenderWallSec": round(max(wall_samples), 2) if wall_samples else None,
            "totalRecipeShots": total_recipe,
            "totalOriginalShots": total_orig,
            "recipeShotRatio": round(total_recipe / total_shots, 3) if total_shots else None,
            "totalCacheEntries": total_cache,
            "totalCacheValidEntries": total_cache_valid,
            "cacheValidRate": round(total_cache_valid / total_cache, 3) if total_cache else None,
            "failedRunsTotal": sum(r["failedRuns"] for r in rows if isinstance(r["failedRuns"], int)),
            "unrelatedRerunsTotal": sum(reruns_vals) if reruns_vals else None,
            "qualityQualifiedCount": sum(1 for r in rows if r["qualityQualified"] is True),
        },
        "byGroup": by_group,
        "baselineComparison": baseline_cmp,
        "projects": rows,
    }


def render_markdown(data: dict[str, Any]) -> str:
    s = data["summary"]
    bc = data.get("baselineComparison") or {}
    lines = [
        "# S4 效率与复用基线报告（AT-23）",
        "",
        f"> {data['policyNote']}",
        "",
        f"- 项目总数：{s['projectCount']}（已出片 {s['exportedProjects']}，总导出 {s['totalExports']} 次，质检达标 {s.get('qualityQualifiedCount', 0)} 个）",
        f"- 导出墙钟统计：均值 {s['avgRenderWallSec'] if s['avgRenderWallSec'] is not None else 'unknown'}s · 中位数 {s.get('medianRenderWallSec') if s.get('medianRenderWallSec') is not None else 'unknown'}s · 最慢 {s.get('maxRenderWallSec') if s.get('maxRenderWallSec') is not None else 'unknown'}s",
        f"- 分镜与缓存：配方装配 {s['totalRecipeShots']} 镜 / 原创定制 {s['totalOriginalShots']} 镜 · 缓存有效 {s['totalCacheValidEntries']}/{s['totalCacheEntries']} ({s['cacheValidRate'] if s['cacheValidRate'] is not None else '—'}) · 失败跑次 {s.get('failedRunsTotal', 0)}",
        f"- 基线对照结论：`{bc.get('efficiencyClaim', 'unknown')}`（外部纯人工基线：`{(bc.get('externalHumanBaseline') or {}).get('status', 'unknown')}`）",
        "",
        "## 按队列分组（`byGroup.cohort`）",
        "",
        "| 队列 | 项目数 | 中位墙钟(s) | 最慢墙钟(s) | 配方/原创镜 | 质量达标 | 失败跑次 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for cname, g in ((data.get("byGroup") or {}).get("cohort") or {}).items():
        med = f"{g['medianRenderWallSec']:.2f}" if g["medianRenderWallSec"] is not None else "null"
        mx = f"{g['maxRenderWallSec']:.2f}" if g["maxRenderWallSec"] is not None else "null"
        lines.append(f"| {cname} | {g['count']} | {med} | {mx} | {g['recipeShots']}/{g['originalShots']} | {g['qualityQualifiedCount']} | {g['failedRuns']} |")

    lines.extend([
        "",
        "## 全部工程明细",
        "",
        "| 项目 | 队列 | 引擎 | 画幅 | 导出 | 最新墙钟(s) | 缓存(有效/总) | 配方/原创 | 质量达标 | 失败/无关重跑 | 外部费用 |",
        "|---|---|---|---|---:|---:|---:|---:|:---:|---:|---:|",
    ])
    for r in data["projects"]:
        ws = f"{r['latestRenderWallSec']:.2f}" if r["latestRenderWallSec"] is not None else "null"
        spend = f"{r['externalSpend']} {r['currency']}" if r["externalSpend"] != "unknown" else "unknown"
        qq = "✅" if r["qualityQualified"] is True else ("❌" if r["qualityQualified"] is False else "待评")
        ur = r["unrelatedReruns"] if r["unrelatedReruns"] is not None else "—"
        lines.append(
            f"| {r['projectId']} | {r['cohort']} | {r['engine']} | {r['aspect']} | {r['exportCount']} | {ws} | "
            f"{r['cacheValidEntries']}/{r['cacheEntries']} | {r['recipeShots']}/{r['originalShots']} | {qq} | {r['failedRuns']}/{ur} | {spend} |"
        )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--format", default="json", choices=["json", "md"])
    args = ap.parse_args(argv)
    data = collect_benchmark(args.root)
    if args.format == "md":
        print(render_markdown(data))
    else:
        print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
