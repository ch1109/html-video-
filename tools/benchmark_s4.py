#!/usr/bin/env python3
"""S4 质量优先的效率、缓存与配方复用基线采集工具（PRD §19.3 / AT-23）。

- 只读采集各项目的真实导出耗时、运行日志耗时、缓存条数、配方/原创镜头分布与预算对账；
- 缺失实测记录时明确标 `null` 或 `"unknown"`，严禁虚构提效比例；
- 禁止把原创比例高等同于低效。
"""
from __future__ import annotations

import argparse
import json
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

    return {
        "runCount": run_count,
        "totalDurationMs": total_ms,
        "cacheEntries": cache_entries,
        "cacheValidEntries": cache_valid,
        "steps": steps[-12:],
    }


def _collect_one_project(proj_dir: Path) -> dict[str, Any]:
    pj = _read_json(proj_dir / "project.json") or {}
    engine = pj.get("engine") or ("html-director" if (proj_dir / "output_video.html").is_file() else "hyperframes")
    driver = pj.get("timingDriver") or ("speech" if (proj_dir / "script.txt").is_file() else "visual")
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
        has_unknown = any(
            isinstance(entry, dict) and entry.get("cost") == "unknown"
            for entry in (ledger.get("entries") or [])
        )
        if has_unknown and (ext_spend in (0, 0.0, None)):
            ext_spend = "unknown"
        currency = ledger.get("currency") or "CNY"
    else:
        ext_spend = "unknown"
        currency = "CNY"

    return {
        "projectId": pj.get("projectId") or proj_dir.name,
        "title": pj.get("title") or proj_dir.name,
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
        "cacheEntries": run_summary["cacheEntries"],
        "cacheValidEntries": run_summary["cacheValidEntries"],
        "recipeShots": recipe_shots,
        "originalShots": original_shots,
        "totalShots": total_shots,
        "checksPass": checks_pass,
        "checksTotal": checks_total,
        "externalSpend": ext_spend,
        "currency": currency,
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
    total_cache = sum(r["cacheEntries"] for r in rows)
    total_cache_valid = sum(r["cacheValidEntries"] for r in rows)

    return {
        "policyNote": "质量优先口径（PRD §19.3）：原创比例高不等同于低效；仅对照相同类型、相似难度下的无效重跑与真实耗时。",
        "summary": {
            "projectCount": len(rows),
            "exportedProjects": sum(1 for r in rows if r["exportCount"] > 0),
            "totalExports": sum(r["exportCount"] for r in rows),
            "avgRenderWallSec": round(sum(wall_samples) / len(wall_samples), 2) if wall_samples else None,
            "totalRecipeShots": total_recipe,
            "totalOriginalShots": total_orig,
            "totalCacheEntries": total_cache,
            "totalCacheValidEntries": total_cache_valid,
            "cacheValidRate": round(total_cache_valid / total_cache, 3) if total_cache else None,
        },
        "projects": rows,
    }


def render_markdown(data: dict[str, Any]) -> str:
    s = data["summary"]
    lines = [
        "# S4 效率与复用基线报告（AT-23）",
        "",
        f"> {data['policyNote']}",
        "",
        f"- 项目总数：{s['projectCount']}（已出片 {s['exportedProjects']}，总导出 {s['totalExports']} 次）",
        f"- 实测平均导出墙钟：{s['avgRenderWallSec'] if s['avgRenderWallSec'] is not None else 'unknown'} 秒",
        f"- 分镜统计：配方装配镜头 {s['totalRecipeShots']} 个 · 原创/定制镜头 {s['totalOriginalShots']} 个",
        f"- 缓存有效率：{s['totalCacheValidEntries']}/{s['totalCacheEntries']} ({s['cacheValidRate'] if s['cacheValidRate'] is not None else '—'})",
        "",
        "| 项目 | 引擎 | 画幅 | 导出数 | 最新墙钟(s) | 缓存(有效/总) | 配方/原创镜 | 外部费用 |",
        "|---|---|---|---:|---:|---:|---:|---:|",
    ]
    for r in data["projects"]:
        ws = f"{r['latestRenderWallSec']:.2f}" if r["latestRenderWallSec"] is not None else "null"
        spend = f"{r['externalSpend']} {r['currency']}" if r["externalSpend"] != "unknown" else "unknown"
        lines.append(
            f"| {r['projectId']} | {r['engine']} | {r['aspect']} | {r['exportCount']} | {ws} | "
            f"{r['cacheValidEntries']}/{r['cacheEntries']} | {r['recipeShots']}/{r['originalShots']} | {spend} |"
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
