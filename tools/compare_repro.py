#!/usr/bin/env python3
"""复刻对照（S1 T6，R4.5）：把复刻样片和原片对应区间放在同一条相对时间轴上比较。

对齐：按段内相对时间线性缩放（复刻时长 ÷ 原段时长），只用于对照。
产出（--out 目录）：
  compare.json / compare.md   事件配对、节奏、色调、缓动（入库；不含原片画面）
  local/side-by-side.mp4      左原片右复刻，底部相对时码（含原片画面，只留本地，不入库）
  local/pairs.png             同一组相对时刻的成对帧（同上，只留本地）
  local/cache/                measure 结果缓存（键 = 输入 sha256 + 参数）
读取原片的 measure 一律经 `_hf.run`，在断网沙箱内运行。compare.md 的结论段由模型和 Reviewer 填写，重跑时保留。

用法：
  compare_repro.py --ref references/REF-001 --project projects/PROJECT-S1-REPRO-A --out references/REF-001/reproduction/A
                   [--version v002] [--curves curves.json] [--tol 0.5] [--no-video]
curves.json：[{"name": "...", "ref": {"from": s, "to": s, "roi": [x,y,w,h]}, "repro": {"from": s, "roi": [x,y,w,h]}}]
（ref.from/to 为原片绝对秒；roi 为各自视频的像素坐标）
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools._compare import (  # noqa: E402
    FPS,
    MAX_WINDOW_SEC,
    MOMENT_CAP,
    MOMENT_GAP_SEC,
    PAIR_TOL_SEC,
    THUMB_W,
    fmt,
    keep_conclusion as _keep_conclusion,
    measure_cached,
    merge_moments,
    pair_events,
    pairs_sheet_videos,
    probe_duration,
    rhythm,
    sha256_file,
    side_by_side_videos,
    spans,
    to_ref_time,
    to_repro_time,
    window_events,
)
from tools._contract import Check, Result  # noqa: E402

# 保持与 S1 已生成 compare.md 完全一致的标记，避免重跑时丢失已有结论段
CONCLUSION_MARK = "<!-- 结论：以下由模型与 Reviewer 填写，重跑 compare_repro 时保留 -->"
_fmt = fmt
_spans = spans
_sha = sha256_file
_measure_cached = measure_cached
_duration = probe_duration


def keep_conclusion(new_md: str, old_md: str | None) -> str:
    return _keep_conclusion(new_md, old_md, marker=CONCLUSION_MARK)


def load_curves(path: Path) -> list[dict]:
    spec = json.loads(Path(path).read_text(encoding="utf-8"))
    for c in spec:
        for side in ("ref", "repro"):
            roi = c.get(side, {}).get("roi")
            if not (isinstance(roi, list) and len(roi) == 4):
                raise ValueError(f"curve {c.get('name')}: {side}.roi 须为 [x,y,w,h]")
        if "to" not in c["ref"] or "from" not in c["ref"] or "from" not in c["repro"]:
            raise ValueError(f"curve {c.get('name')}: 缺少 from/to")
    return spec


def curve_args(c: dict, ref: str, repro: str, ref_start: float = 0.0) -> list[str]:
    r, p = c["ref"], c["repro"]
    return ["curve", ref, "--start", f"{r['from'] + ref_start:g}", "--end", f"{r['to'] + ref_start:g}",
            "--roi", ",".join(str(v) for v in r["roi"]),
            "--compare", repro, "--compare-start", f"{p['from']:g}", "--compare-roi", ",".join(str(v) for v in p["roi"])]


def render_md(d: dict) -> str:
    ev = d["events"]
    L = [f"# 复刻对照：{d['segment']} 段", "",
         f"- 原段：REF-001 {d['ref']['rangeSec'][0]:.3f}–{d['ref']['rangeSec'][1]:.3f} s（{d['ref']['durationSec']:.2f} s）",
         f"- 复刻：`{d['repro']['path']}`（{d['repro']['durationSec']:.2f} s）；按相对时间线性缩放对齐，时刻均为复刻时间轴",
         f"- 本地对照（含原片画面，**不入库**）：`{d['local']['sideBySide']}`、`{d['local']['pairs']}`", "",
         "## 事件配对（measure events --map，4×4 网格窗口）", "",
         "| 原片（缩放后 s） | 复刻 s | 偏差（帧） | 原片变化 | 复刻变化 |", "|---|---|---|---|---|"]
    for p in ev["pairs"]:
        L.append(f"| {p['ref']:.2f} | {p['repro']:.2f} | {p['deltaFrames']:+d} | {'；'.join(p.get('refWhat', []))[:60]} | "
                 f"{'；'.join(p.get('reproWhat', []))[:60]} |")
    L += ["", f"- 未配对（原片）：{', '.join(f'{t:.2f}' for t in ev['unpairedRef']) or '无'}",
          f"- 未配对（复刻）：{', '.join(f'{t:.2f}' for t in ev['unpairedRepro']) or '无'}",
          f"- 连续运动区间（窗口 > {MAX_WINDOW_SEC:g} s，不参与配对）：原片 {_spans(ev['continuousRef'])}；复刻 {_spans(ev['continuousRepro'])}", "",
          "## 节奏", "", "| 指标 | 原片 | 复刻 |", "|---|---|---|"]
    rr, rp = d["rhythm"]["ref"], d["rhythm"]["repro"]
    for k, name in (("windows", "变化窗口数"), ("windowsPerSec", "窗口/秒"), ("holdMedianSec", "静止中位数 s"), ("holdLongestSec", "最长静止 s")):
        L.append(f"| {name} | {_fmt(rr.get(k))} | {_fmt(rp.get(k))} |")
    lk = d.get("look") or {}
    L += ["", "## 色调（measure look --compare，复刻 ÷ 原片）", ""]
    if lk:
        L += [f"- 亮度比 {_fmt(lk.get('luma_ratio'))}，对比度比 {_fmt(lk.get('contrast_ratio'))}，饱和度比 {_fmt(lk.get('saturation_ratio'))}，"
              f"冷暖差 {_fmt(lk.get('warmth_diff'), 1)}；HyperFrames 判定 same_look = {lk.get('same_look')}"]
    else:
        L.append("- 未测")
    L += ["", "## 缓动（measure curve --compare）", ""]
    if d.get("curves"):
        L += ["| 名称 | 属性 | 时长（帧，原片 23 fps → 复刻 30 fps） | 缓动 | 过冲 % | 同族 | 曲线 rmse |", "|---|---|---|---|---|---|---|"]
        for c in d["curves"]:
            for r in c.get("rows") or [{}]:
                L.append(f"| {c['name']} | {r.get('prop', '—')} | {r.get('frames', '—')} | {r.get('ease', '—')} | "
                         f"{r.get('overshoot', '—')} | {r.get('sameFamily', '—')} | {_fmt(r.get('rmse'), 3)} |")
        L.append("")
        L.append("> 注意：ROI 内若有其他运动（转场重叠、模糊），曲线会被污染；rmse 大于 0.2 的行只作参考。")
    else:
        L.append("- 本段未指定")
    L += ["", "## 结论", "", CONCLUSION_MARK, "",
          "| 维度 | 结论 | 依据 |", "|---|---|---|",
          "| 版式 | unverified | |", "| 动效 | unverified | |", "| 节奏 | unverified | |", "| 色调 | unverified | |", "| 素材差距 | unverified | |", ""]
    return "\n".join(L)


def curve_rows(d: dict) -> list[dict]:
    """measure curve --compare 的 compare 列表 → 表格行（逐属性：时长帧、缓动、过冲，原片 → 复刻）。"""
    return [{"prop": c.get("prop"), "frames": c.get("duration_frames"), "ease": c.get("ease"),
             "overshoot": c.get("overshoot_pct"), "sameFamily": c.get("same_family"), "rmse": c.get("curve_rmse")}
            for c in d.get("compare", [])]


def side_by_side(ref: Path, a: float, ref_dur: float, repro: Path, repro_dur: float, out: Path) -> None:
    side_by_side_videos(ref, repro, out, left_start=a, left_dur=ref_dur, right_dur=repro_dur,
                        label="原片 | 复刻", fps=FPS, audio_from="right")


def pairs_sheet(ref: Path, a: float, ref_dur: float, repro: Path, repro_dur: float,
                moments: list[float], out: Path, cols: int = 4) -> None:
    m_left = [a + to_ref_time(t, ref_dur, repro_dur) for t in moments]
    m_right = [min(t, repro_dur - 0.05) for t in moments]
    pairs_sheet_videos(ref, repro, m_left, m_right, [f"{t:.2f}s" for t in moments], out,
                       cols=cols, thumb_w=THUMB_W, prefix="repro")


def compare(ref_dir: Path, project: Path, out: Path, version: str | None = None, curves: Path | None = None,
            tol: float = PAIR_TOL_SEC, video: bool = True) -> Result:
    res = Result(tool="compare_repro")
    proj = json.loads((project / "project.json").read_text(encoding="utf-8"))
    rr = proj["referenceRefs"][0]
    a, b = rr["rangeSec"]
    ref_dur = b - a
    exports = proj.get("exports") or []
    exp = next((e for e in exports if e["version"] == version), None) if version else (exports[-1] if exports else None)
    if not exp:
        res.add_issue("ARTIFACT_MISSING", f"项目没有导出物 {version or ''}", location=str(project))
        return res
    repro = (project / exp["path"]).resolve()
    meta = json.loads((ref_dir / "source.json").read_text(encoding="utf-8"))
    ref = (ref_dir / meta["path"]).resolve()
    repro_dur = _duration(repro)
    cache, local = out / "local" / "cache", out / "local"
    work = out / "local" / "work"
    work.mkdir(parents=True, exist_ok=True)
    keys_ref = {"video": meta.get("sha256") or _sha(ref)}
    keys_rep = {"video": exp.get("sha256") or _sha(repro)}

    m_ref = _measure_cached(["events", str(ref), "--map", "--from", f"{a:g}", "--to", f"{b:g}"], cache, keys_ref, work)
    m_rep = _measure_cached(["events", str(repro), "--map"], cache, keys_rep, work)
    ev_ref, cont_ref = window_events(m_ref, origin=a)
    ev_rep, cont_rep = window_events(m_rep, origin=0.0)
    for e in ev_ref:
        e["t"] = to_repro_time(e["t"], ref_dur, repro_dur)
    for c in cont_ref:
        c["start"], c["end"] = to_repro_time(c["start"], ref_dur, repro_dur), to_repro_time(c["end"], ref_dur, repro_dur)
    pe = pair_events([e["t"] for e in ev_ref], [e["t"] for e in ev_rep], tol=tol)
    what_ref = {e["t"]: e["what"] for e in ev_ref}
    what_rep = {e["t"]: e["what"] for e in ev_rep}
    for p in pe["pairs"]:
        p["refWhat"], p["reproWhat"] = what_ref.get(p["ref"], []), what_rep.get(p["repro"], [])
    pe["continuousRef"], pe["continuousRepro"] = cont_ref, cont_rep
    res.add_check(Check("events", "pass", {"pairs": len(pe["pairs"]), "unpairedRef": len(pe["unpairedRef"]),
                                           "unpairedRepro": len(pe["unpairedRepro"])}))

    look = _measure_cached(["look", str(ref), "--from", f"{a:g}", "--to", f"{b:g}", "--compare", str(repro), "--compare-start", "0"],
                           cache, {**keys_ref, "repro": keys_rep["video"]}, work)
    res.add_check(Check("look", "pass", {k: look.get(k) for k in ("luma_ratio", "contrast_ratio", "saturation_ratio", "warmth_diff", "same_look")}))

    curve_out = []
    if curves:
        for c in load_curves(curves):
            try:
                d = _measure_cached(curve_args(c, str(ref), str(repro)), cache, {**keys_ref, "repro": keys_rep["video"]}, work)
                curve_out.append({"name": c["name"], "spec": c, "rows": curve_rows(d),
                                  "reference": d.get("reference", []), "repro": d.get("yours", [])})
            except RuntimeError as e:
                res.add_issue("CURVE_FAILED", str(e)[-300:], severity="warning", location=c["name"])
        res.add_check(Check("curves", "pass" if curve_out else "needs-review", len(curve_out)))

    rel_local = {"sideBySide": "local/side-by-side.mp4", "pairs": "local/pairs.png"}
    if video:
        side_by_side(ref, a, ref_dur, repro, repro_dur, local / "side-by-side.mp4")
        moments = merge_moments([p["repro"] for p in pe["pairs"]] + pe["unpairedRef"] + pe["unpairedRepro"] + [0.0, repro_dur - 0.1])
        pairs_sheet(ref, a, ref_dur, repro, repro_dur, moments, local / "pairs.png")
        res.add_check(Check("local-media", "pass", rel_local))

    data = {"segment": project.name.rsplit("-", 1)[-1], "inputs": {"refSha256": keys_ref["video"], "reproSha256": keys_rep["video"]},
            "ref": {"rangeSec": [a, b], "durationSec": round(ref_dur, 3)},
            "repro": {"path": str(repro.relative_to(Path.cwd()) if repro.is_relative_to(Path.cwd()) else repro),
                      "version": exp["version"], "durationSec": round(repro_dur, 3)},
            "timeScale": round(repro_dur / ref_dur, 4), "pairTolSec": tol,
            "events": pe, "rhythm": {"ref": rhythm(m_ref), "repro": rhythm(m_rep)},
            "look": {k: v for k, v in look.items() if k not in ("video", "compare")}, "curves": curve_out, "local": rel_local}
    out.mkdir(parents=True, exist_ok=True)
    (out / "compare.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md_path = out / "compare.md"
    old = md_path.read_text(encoding="utf-8") if md_path.exists() else None
    md_path.write_text(keep_conclusion(render_md(data), old), encoding="utf-8")
    res.artifacts += [str(out / "compare.json"), str(md_path)]
    res.metrics.update(timeScale=data["timeScale"])
    res.nextAction = "看 local/side-by-side.mp4 与 pairs.png，在 compare.md 结论段填写 better/equivalent/worse/unverified"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ref", required=True)
    ap.add_argument("--project", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version")
    ap.add_argument("--curves")
    ap.add_argument("--tol", type=float, default=PAIR_TOL_SEC)
    ap.add_argument("--no-video", action="store_true")
    a = ap.parse_args(argv)
    try:
        res = compare(Path(a.ref), Path(a.project), Path(a.out), a.version, Path(a.curves) if a.curves else None, a.tol, not a.no_video)
    except (RuntimeError, subprocess.CalledProcessError, ValueError, KeyError) as e:
        res = Result(tool="compare_repro")
        res.add_issue("COMPARE_FAILED", str(e)[-500:])
    return res.emit()


if __name__ == "__main__":
    sys.exit(main())
