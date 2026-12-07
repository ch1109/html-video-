#!/usr/bin/env python3
"""双版本对照（S2 T1.2，R1.3）：比较同一脚本下两个候选（例如 faithful vs evolve）的动态成片与可核验指标。

支持 `--blind --seed N` 导出完全匿名化的 `blind-compare.json` / `blind-compare.md` / `blind-side-by-side.mp4` /
`blind-pairs.png`（仅标注 Version X / Version Y），真实映射单独写入 `local/blind-key.json`。

用法：
  compare_variants.py --a projects/PROJECT-S2-MIG-3 --b projects/PROJECT-S2-EVOLVE --out projects/PROJECT-S2-EVOLVE/compare
                      [--version-a v001] [--version-b v001] [--blind] [--seed 42] [--no-video]
"""
from __future__ import annotations

import argparse
import json
import random
import statistics
import subprocess
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools._compare import (  # noqa: E402
    CONCLUSION_MARK,
    FPS,
    MAX_WINDOW_SEC,
    PAIR_TOL_SEC,
    fmt,
    keep_conclusion,
    measure_cached,
    merge_moments,
    pair_events,
    pairs_sheet_videos,
    probe_duration,
    rhythm,
    sha256_file,
    side_by_side_videos,
    spans,
    window_events,
)
from tools._contract import Check, Result  # noqa: E402


def _read_json(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _read_timing_js(path: Path) -> dict:
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    try:
        return json.loads(text[text.index("(") + 1: text.rindex(")")])
    except (ValueError, json.JSONDecodeError):
        return {}


def blind_assign(seed: int, label_a: str, label_b: str) -> dict:
    """用固定随机种子决定 X / Y 对应哪个候选，返回可审计但隔离存放的映射。"""
    rng = random.Random(seed)
    swap = rng.choice([False, True])
    order = ["b", "a"] if swap else ["a", "b"]
    return {
        "seed": seed,
        "order": order,
        "X": {"slot": "b" if swap else "a", "label": label_b if swap else label_a},
        "Y": {"slot": "a" if swap else "b", "label": label_a if swap else label_b},
    }


def extract_project_metrics(project: Path, version: str | None = None) -> dict:
    """提取工程最新（或指定）导出成片及可核验技术度量。"""
    pj = _read_json(project / "project.json") or {}
    exports = pj.get("exports") or []
    exp = next((e for e in exports if e["version"] == version), None) if version else (exports[-1] if exports else None)
    if not exp:
        raise FileNotFoundError(f"{project} 缺少导出物 {version or ''}".strip())
    video = (project / exp["path"]).resolve()
    if not video.exists():
        raise FileNotFoundError(f"导出视频不存在: {video}")
    dur = probe_duration(video)
    sha = exp.get("sha256") or sha256_file(video)

    out_rep = _read_json(project / "checks/output.json") or {}
    checks = {c.get("name"): c for c in out_rep.get("checks", [])}
    static_raw = (checks.get("static-run") or {}).get("value")
    static_val = static_raw.get("sec") if isinstance(static_raw, dict) else static_raw
    blank_val = (checks.get("blank-run") or {}).get("value")
    loud_raw = (checks.get("loudness") or {}).get("value")
    loud_val = loud_raw.get("I") if isinstance(loud_raw, dict) else loud_raw

    timing = _read_timing_js(project / "composition/timing.js")
    holds = [h["holdSec"] for h in timing.get("labelHolds", []) if isinstance(h.get("holdSec"), (int, float))]
    return {
        "projectId": pj.get("projectId", project.name),
        "projectDir": str(project),
        "creativeMode": pj.get("creativeMode"),
        "version": exp["version"],
        "videoPath": str(video),
        "sha256": sha,
        "durationSec": round(dur, 3),
        "staticRunSec": static_val,
        "blankRunCount": len(blank_val) if isinstance(blank_val, list) else blank_val,
        "loudnessLufs": loud_val,
        "labelHoldCount": len(holds),
        "labelHoldMinSec": round(min(holds), 3) if holds else None,
        "labelHoldMedianSec": round(statistics.median(holds), 3) if holds else None,
    }


def _anonymize_data(data: dict, mapping: dict) -> dict:
    """构造完全不包含真实项目名、creativeMode 或路径的盲序数据副本。"""
    slot_x, slot_y = mapping["order"][0], mapping["order"][1]
    mx, my = data["variants"][slot_x], data["variants"][slot_y]
    rx, ry = data["rhythm"][slot_x], data["rhythm"][slot_y]
    keep_keys = ("durationSec", "staticRunSec", "blankRunCount", "loudnessLufs",
                 "labelHoldCount", "labelHoldMinSec", "labelHoldMedianSec")
    ev = data["events"]
    if slot_x == "a":
        ev_anon = {
            "pairs": [{"x": p["a"], "y": p["b"], "deltaFrames": p["deltaFrames"],
                       "xWhat": p.get("aWhat", []), "yWhat": p.get("bWhat", [])} for p in ev["pairs"]],
            "unpairedX": ev["unpairedA"],
            "unpairedY": ev["unpairedB"],
            "continuousX": ev["continuousA"],
            "continuousY": ev["continuousB"],
        }
    else:
        ev_anon = {
            "pairs": [{"x": p["b"], "y": p["a"], "deltaFrames": -p["deltaFrames"],
                       "xWhat": p.get("bWhat", []), "yWhat": p.get("aWhat", [])} for p in ev["pairs"]],
            "unpairedX": ev["unpairedB"],
            "unpairedY": ev["unpairedA"],
            "continuousX": ev["continuousB"],
            "continuousY": ev["continuousA"],
        }
    return {
        "blind": True,
        "seed": mapping["seed"],
        "pairTolSec": data["pairTolSec"],
        "variants": {
            "X": {"name": "Version X", **{k: mx.get(k) for k in keep_keys}},
            "Y": {"name": "Version Y", **{k: my.get(k) for k in keep_keys}},
        },
        "rhythm": {"X": rx, "Y": ry},
        "events": ev_anon,
        "look": data.get("look", {}),
        "local": {"sideBySide": "local/blind-side-by-side.mp4", "pairs": "local/blind-pairs.png"},
    }


def render_variants_md(data: dict, *, blind: bool = False) -> str:
    if blind:
        k1, k2 = "X", "Y"
        n1, n2 = "Version X", "Version Y"
        title = "# 双版本盲序对照（Version X vs Version Y）"
        ev = data["events"]
        pairs_rows = [(p["x"], p["y"], p["deltaFrames"], p.get("xWhat", []), p.get("yWhat", [])) for p in ev["pairs"]]
        un1, un2 = ev["unpairedX"], ev["unpairedY"]
        c1, c2 = ev["continuousX"], ev["continuousY"]
    else:
        k1, k2 = "a", "b"
        va, vb = data["variants"]["a"], data["variants"]["b"]
        n1 = f"{va['projectId']} ({va['version']})"
        n2 = f"{vb['projectId']} ({vb['version']})"
        title = f"# 双版本对照：{n1} vs {n2}"
        ev = data["events"]
        pairs_rows = [(p["a"], p["b"], p["deltaFrames"], p.get("aWhat", []), p.get("bWhat", [])) for p in ev["pairs"]]
        un1, un2 = ev["unpairedA"], ev["unpairedB"]
        c1, c2 = ev["continuousA"], ev["continuousB"]

    v1, v2 = data["variants"][k1], data["variants"][k2]
    r1, r2 = data["rhythm"][k1], data["rhythm"][k2]
    L = [
        title, "",
        f"- 本地对照视频：`{data['local']['sideBySide']}`",
        f"- 本地成对联系表：`{data['local']['pairs']}`", "",
        "## 客观指标对照", "",
        f"| 指标 | {n1} | {n2} |", "|---|---|---|",
        f"| 时长（s） | {fmt(v1.get('durationSec'))} | {fmt(v2.get('durationSec'))} |",
        f"| 变化窗口数 | {fmt(r1.get('windows'))} | {fmt(r2.get('windows'))} |",
        f"| 窗口密度（个/s） | {fmt(r1.get('windowsPerSec'))} | {fmt(r2.get('windowsPerSec'))} |",
        f"| 静止中位数（s，measure） | {fmt(r1.get('holdMedianSec'))} | {fmt(r2.get('holdMedianSec'))} |",
        f"| 最长静止（s，check_output） | {fmt(v1.get('staticRunSec'))} | {fmt(v2.get('staticRunSec'))} |",
        f"| 转场空帧（blank-run） | {fmt(v1.get('blankRunCount'))} | {fmt(v2.get('blankRunCount'))} |",
        f"| 关键标签最小在屏（s） | {fmt(v1.get('labelHoldMinSec'))} | {fmt(v2.get('labelHoldMinSec'))} |",
        f"| 关键标签中位在屏（s） | {fmt(v1.get('labelHoldMedianSec'))} | {fmt(v2.get('labelHoldMedianSec'))} |",
        f"| 交付响度（LUFS） | {fmt(v1.get('loudnessLufs'), 1)} | {fmt(v2.get('loudnessLufs'), 1)} |",
        "",
        "## 事件配对（measure events --map）", "",
        f"| {n1} s | {n2} s | 偏差（帧） | {n1} 变化 | {n2} 变化 |", "|---|---|---|---|---|",
    ]
    for t1, t2, df, w1, w2 in pairs_rows:
        L.append(f"| {t1:.2f} | {t2:.2f} | {df:+d} | {'；'.join(w1)[:50]} | {'；'.join(w2)[:50]} |")
    L += [
        "",
        f"- 未配对（{n1}）：{', '.join(f'{t:.2f}' for t in un1) or '无'}",
        f"- 未配对（{n2}）：{', '.join(f'{t:.2f}' for t in un2) or '无'}",
        f"- 连续运动区间（> {MAX_WINDOW_SEC:g} s）：{n1} {spans(c1)}；{n2} {spans(c2)}",
        "",
        "## 色调对照（measure look --compare）", "",
    ]
    lk = data.get("look") or {}
    if lk:
        L.append(
            f"- 亮度比 {fmt(lk.get('luma_ratio'))}，对比度比 {fmt(lk.get('contrast_ratio'))}，"
            f"饱和度比 {fmt(lk.get('saturation_ratio'))}，冷暖差 {fmt(lk.get('warmth_diff'), 1)}，"
            f"same_look = {lk.get('same_look')}"
        )
    else:
        L.append("- 未测")
    L += [
        "",
        "## 结论（按 style-genome.md §6 填写）", "",
        CONCLUSION_MARK, "",
        "| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |",
        "|---|---|---|",
        "| 内容表达 | unverified | |",
        "| 风格辨识度 | unverified | |",
        "| 画面审美与质感 | unverified | |",
        "| 动效与连续性 | unverified | |",
        "| 音画与信息节奏 | unverified | |",
        "",
    ]
    return "\n".join(L)


def compare_variants(proj_a: Path, proj_b: Path, out: Path, *, version_a: str | None = None,
                     version_b: str | None = None, blind: bool = False, seed: int = 42,
                     tol: float = PAIR_TOL_SEC, video: bool = True) -> Result:
    res = Result(tool="compare_variants")
    ma = extract_project_metrics(proj_a, version_a)
    mb = extract_project_metrics(proj_b, version_b)
    va, vb = Path(ma["videoPath"]), Path(mb["videoPath"])

    local = out / "local"
    cache, work = local / "cache", local / "work"
    work.mkdir(parents=True, exist_ok=True)
    key_a, key_b = {"video": ma["sha256"]}, {"video": mb["sha256"]}

    m_a = measure_cached(["events", str(va), "--map"], cache, key_a, work)
    m_b = measure_cached(["events", str(vb), "--map"], cache, key_b, work)
    ev_a, cont_a = window_events(m_a, origin=0.0)
    ev_b, cont_b = window_events(m_b, origin=0.0)
    pe = pair_events([e["t"] for e in ev_a], [e["t"] for e in ev_b], tol=tol)
    what_a = {e["t"]: e["what"] for e in ev_a}
    what_b = {e["t"]: e["what"] for e in ev_b}
    paired = [{"a": p["ref"], "b": p["repro"], "deltaFrames": p["deltaFrames"],
               "aWhat": what_a.get(p["ref"], []), "bWhat": what_b.get(p["repro"], [])} for p in pe["pairs"]]
    events_out = {
        "pairs": paired,
        "unpairedA": pe["unpairedRef"],
        "unpairedB": pe["unpairedRepro"],
        "continuousA": cont_a,
        "continuousB": cont_b,
    }
    res.add_check(Check("events", "pass", {"pairs": len(paired), "unpairedA": len(pe["unpairedRef"]),
                                           "unpairedB": len(pe["unpairedRepro"])}))

    look = measure_cached(["look", str(va), "--compare", str(vb), "--compare-start", "0"],
                          cache, {**key_a, "b": mb["sha256"]}, work)
    res.add_check(Check("look", "pass", {k: look.get(k) for k in ("luma_ratio", "contrast_ratio",
                                                                   "saturation_ratio", "warmth_diff", "same_look")}))

    rel_local = {"sideBySide": "local/side-by-side.mp4", "pairs": "local/pairs.png"}
    moments = merge_moments([p["a"] for p in paired] + pe["unpairedRef"] + pe["unpairedRepro"] + [0.0, max(0.0, ma["durationSec"] - 0.1)])
    if video:
        side_by_side_videos(va, vb, local / "side-by-side.mp4", label=f"{ma['projectId']} | {mb['projectId']}", fps=FPS)
        pairs_sheet_videos(va, vb, [min(t, ma["durationSec"] - 0.05) for t in moments],
                           [min(t, mb["durationSec"] - 0.05) for t in moments],
                           [f"{t:.2f}s" for t in moments], local / "pairs.png", prefix="ab")
        res.add_check(Check("local-media", "pass", rel_local))

    data = {
        "pairTolSec": tol,
        "variants": {"a": ma, "b": mb},
        "rhythm": {"a": rhythm(m_a), "b": rhythm(m_b)},
        "events": events_out,
        "look": {k: v for k, v in look.items() if k not in ("video", "compare")},
        "local": rel_local,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "compare.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md_path = out / "compare.md"
    old_md = md_path.read_text(encoding="utf-8") if md_path.exists() else None
    md_path.write_text(keep_conclusion(render_variants_md(data, blind=False), old_md), encoding="utf-8")
    res.artifacts += [str(out / "compare.json"), str(md_path)]

    if blind:
        mapping = blind_assign(seed, f"{ma['projectId']} ({ma['version']})", f"{mb['projectId']} ({mb['version']})")
        mapping["X"]["projectDir"] = ma["projectDir"] if mapping["X"]["slot"] == "a" else mb["projectDir"]
        mapping["Y"]["projectDir"] = ma["projectDir"] if mapping["Y"]["slot"] == "a" else mb["projectDir"]
        (local / "blind-key.json").write_text(json.dumps(mapping, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        vx = va if mapping["X"]["slot"] == "a" else vb
        vy = va if mapping["Y"]["slot"] == "a" else vb
        dx = ma["durationSec"] if mapping["X"]["slot"] == "a" else mb["durationSec"]
        dy = ma["durationSec"] if mapping["Y"]["slot"] == "a" else mb["durationSec"]
        if video:
            side_by_side_videos(vx, vy, local / "blind-side-by-side.mp4", label="Version X | Version Y", fps=FPS)
            pairs_sheet_videos(vx, vy, [min(t, dx - 0.05) for t in moments],
                               [min(t, dy - 0.05) for t in moments],
                               [f"{t:.2f}s" for t in moments], local / "blind-pairs.png", prefix="xy")

        anon = _anonymize_data(data, mapping)
        (local / "blind-compare.json").write_text(json.dumps(anon, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        bmd_path = local / "blind-compare.md"
        old_bmd = bmd_path.read_text(encoding="utf-8") if bmd_path.exists() else None
        bmd_path.write_text(keep_conclusion(render_variants_md(anon, blind=True), old_bmd), encoding="utf-8")
        res.artifacts += [str(local / "blind-compare.json"), str(bmd_path), str(local / "blind-key.json")]
        res.add_check(Check("blind", "pass", {"seed": seed}))

    res.metrics.update(pairs=len(paired), blind=blind)
    res.nextAction = "审看对照视频与成对帧，并在 compare.md 填写结论"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--a", required=True, help="基线候选项目目录（如 faithful）")
    ap.add_argument("--b", required=True, help="实验候选项目目录（如 evolve）")
    ap.add_argument("--out", required=True, help="对照输出目录")
    ap.add_argument("--version-a")
    ap.add_argument("--version-b")
    ap.add_argument("--blind", action="store_true", help="生成匿名盲序对照包（Version X vs Version Y）")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--tol", type=float, default=PAIR_TOL_SEC)
    ap.add_argument("--no-video", action="store_true")
    a = ap.parse_args(argv)
    try:
        res = compare_variants(Path(a.a), Path(a.b), Path(a.out), version_a=a.version_a,
                               version_b=a.version_b, blind=a.blind, seed=a.seed, tol=a.tol, video=not a.no_video)
    except (FileNotFoundError, RuntimeError, subprocess.CalledProcessError, ValueError, KeyError) as e:
        res = Result(tool="compare_variants")
        res.add_issue("COMPARE_FAILED", str(e)[-500:])
    return res.emit()


if __name__ == "__main__":
    sys.exit(main())
