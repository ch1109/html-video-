#!/usr/bin/env python3
"""组装独立 Reviewer 复核包：只含结果与可核验证据，不含生成过程与自评（qa-repair.md §3）。

内容：原脚本、tokens、分镜时码（去掉导演意图）、联系表、检查快照、各检查的结果与**覆盖范围**、
违规注入回归摘要（证明检查能拦截）、成片 sha256、未覆盖范围；可附上一轮复核报告供逐条核实。

复刻模式（--mode repro，S1 R6）：另加原段过程帧条带（缩略）、成对帧、对照度量（去掉模型结论）、候选 design/tokens、
相关 GEN 摘要。复核包含原片画面，写到对照目录的 local/（不入库）；原片视频本身不交给 Reviewer。

双版本对照模式（--mode compare，S2 R1.4）：打包匿名化（Version X vs Version Y）的成对帧、各自联系表、脚本与设计摘要、
剥离模型结论的度量表；绝不复制 blind-key.json、项目 ID 或创作假设，确保盲序复核。

用法：review_packet.py --project P [--previous checks/review-report.md] [--not-covered "..."]...
      review_packet.py --project P --mode repro --ref references/REF-001 --compare-dir references/REF-001/reproduction/A
      review_packet.py --mode compare --compare-dir projects/PROJECT-S2-EVOLVE/compare
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import emit_timing as et  # noqa: E402
from tools.compare_repro import CONCLUSION_MARK  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import composition_fingerprint, file_sha256  # noqa: E402

REPRO_NOT_COVERED = ["运动只按离散帧（过程帧条带、成对帧）和测量值评估，Reviewer 看不到连续运动",
                     "声音只看响度包络；原片 BGM 与音效无法判断",
                     "原片视频不在复核包内，只提供缩略过程帧与成对帧",
                     "复刻口播为 TTS 占位，人名与机构名已替换为虚构称呼"]
FIXED_NOT_COVERED = ["Reviewer 只能看静态帧与音频包络，无法感知连续运动与听感",
                     "平台安全区按 HyperFrames 内置预设，未在真机 App 叠层核对"]
COMPARE_NOT_COVERED = ["只能看离散成对帧与联系表，无法感知连续运动手感、缓动平滑度与声音听感",
                       "盲序对照已隔离版本映射表、项目 ID 与创作假设，Reviewer 仅根据画面与客观指标评判 Version X vs Y"]


def _j(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _brief(d: dict | None) -> dict:
    if d is None:
        return {"status": "missing"}
    return {"status": d.get("status"),
            "metrics": {k: v for k, v in (d.get("metrics") or {}).items() if k in ("sha256", "fingerprint", "filesScanned")},
            "checks": [{k: c.get(k) for k in ("name", "state", "value", "detail")} for c in d.get("checks", [])],
            "issues": [{k: i.get(k) for k in ("code", "severity", "location", "message")} for i in d.get("issues", [])]}


def timecodes(sb: dict) -> dict:
    return {"fps": sb["fps"], "audioOffsetFrames": sb.get("audioOffsetFrames", 0), "shots": [
        {"shotId": sh["shotId"], "frames": [sh["startFrame"], sh["endFrameExclusive"]], "scriptText": sh.get("scriptText"),
         "displayText": sh.get("displayText"),
         "cues": [{"name": c["name"], "frame": c["frame"], "anchorText": (c.get("anchor") or {}).get("text")}
                  for c in sh.get("cues", [])]}
        for sc in sb["scenes"] for sh in sc["shots"]],
        # 尾留声明属于可核验的设计约束（非自评），复核员据此判断尾部静帧是否有意
        **{k: sb[k] for k in ("tailNote", "endHold") if k in sb}}


def timing_summary(p: Path, sb: dict, ts: dict) -> dict:
    issues = et.validate(sb, ts)
    timing_js = (p / "composition" / "timing.js").read_text(encoding="utf-8")
    timing = json.loads(timing_js[timing_js.index("(") + 1:timing_js.rindex(")")])
    for bad in (et.caption_text_issue(timing["captions"], (p / "inputs" / "script.txt").read_text(encoding="utf-8")),
                et.composition_duration_issue((p / "composition" / "index.html").read_text(encoding="utf-8"),
                                              timing["totalFrames"], timing["fps"])):
        if bad:
            issues.append(bad)
    return {"rules": ["镜头连续无缺口/重叠", "cue 与镜头起点锚定对齐 token（漂移即报）", "锚点文字与脚本一致",
                      "字幕拼接与脚本逐字一致", "口播尾留上限", "index.html 时长 = 时间轴总长"],
            "issues": issues, "captions": timing["captions"]}


def hf_coverage(report: dict | None, motion: dict | None = None, result: dict | None = None) -> dict:
    if not report:
        return {}
    c, m = report.get("contrast", {}), report.get("motion", {})
    warns = [f for f in c.get("findings", []) if f.get("severity") in ("warning", "error")]
    steady = next((x.get("value") for x in (result or {}).get("checks", []) if x.get("name") == "contrast-steady"), None)
    return {"contrast": {"standard": "WCAG AA：正文 4.5:1，大字 3:1",
                         "auto": {"note": "hyperframes 自选 5 个时刻（多落在过渡帧，过渡态 warning 为瞬时）",
                                  "sampleTimes": c.get("samples"), "checked": c.get("checked"),
                                  "passed": c.get("passed"), "warnings": len(warns)},
                         "steady": steady},
            "motion": {"assertionsFile": Path(m["specPath"]).name if m.get("specPath") else None,
                       "seekSamples": m.get("samples"), "enabled": m.get("enabled"),
                       "assertions": (motion or {}).get("assertions", [])}}


# ---------- 复刻模式（纯函数） ----------

def process_dirs(motion_md: str, shot: int) -> list[str]:
    """motion.md §9 逐镜表中该镜头「过程帧」列给出的 process/ 目录名。"""
    for line in motion_md.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) > 5 and cells[0].isdigit() and int(cells[0]) == shot:
            cell = next((c for c in cells if c.startswith("process/")), "")
            return [x.strip() for x in re.split(r"[、,，]", cell.removeprefix("process/")) if x.strip()]
    return []


def gen_sections(motion_md: str, ids: list[str]) -> str:
    """只抽取指定 GEN 段落（### GEN-xxx 到下一个 ### / ## 标题）。"""
    out, keep = [], False
    for line in motion_md.splitlines():
        if line.startswith("#"):
            keep = line.startswith("### ") and any(line.startswith(f"### {g} ") or line.strip() == f"### {g}" for g in ids)
        if keep:
            out.append(line)
    return "\n".join(out) + "\n"


def strip_conclusion(compare_md: str) -> str:
    """去掉 compare.md 的结论段（模型自评），只留可核验的度量表。"""
    head = compare_md.split(CONCLUSION_MARK)[0].rstrip()
    if head.endswith("## 结论"):
        head = head[: -len("## 结论")].rstrip()
    return head + "\n"


def alignment_result_rel(proj: dict) -> str:
    engine = ((proj.get("timing") or {}).get("aligner") or {}).get("engine", "funasr")
    return f"checks/align/{engine}.result.json"


def add_repro(p: Path, pj: dict, out: Path, ref: Path, compare_dir: Path) -> dict:
    rr = pj["referenceRefs"][0]
    motion = (ref / "motion.md").read_text(encoding="utf-8")
    strips = out / "reference-process"
    strips.mkdir()
    dirs = [d for s in rr["shots"] for d in process_dirs(motion, s)]
    for d in dirs:
        src = ref / "process" / d / "strip.jpg"
        if src.exists():
            shutil.copy2(src, strips / f"{d}.jpg")
    pairs = compare_dir / "local" / "pairs.png"
    if pairs.exists():
        shutil.copy2(pairs, out / "pairs-ref-vs-repro.png")
    shutil.copy2(compare_dir / "compare.json", out / "compare.json")
    (out / "compare-metrics.md").write_text(strip_conclusion((compare_dir / "compare.md").read_text(encoding="utf-8")), encoding="utf-8")
    tdir = tokens_path(p).parent
    shutil.copy2(tdir / "design.md", out / "candidate-design.md")
    (out / "genes.md").write_text(gen_sections(motion, rr.get("genomeRefs", [])), encoding="utf-8")
    return {"reference": {"ref": rr["ref"], "shots": rr["shots"], "rangeSec": rr["rangeSec"]},
            "referenceProcessStrips": sorted(f.name for f in strips.iterdir()),
            "pairs": "pairs-ref-vs-repro.png" if pairs.exists() else None,
            "genomeRefs": rr.get("genomeRefs", []),
            "readingGuide": "左原片右复刻；时刻为复刻时间轴，原片按相对时间缩放取帧。素材替代（剪影、SVG 物件、TTS）是已知缺口，请与版式/动效差距分开评判"}


def build(project: str | Path, out: Path | None = None, previous: str | None = None,
          not_covered: list[str] | None = None, mode: str = "delivery", ref: Path | None = None,
          compare_dir: Path | None = None) -> Result:
    p = Path(project)
    res = Result(tool="review_packet")
    pj = _j(p / "project.json") or {}
    exports = pj.get("exports") or []
    if not exports:
        res.add_issue("ARTIFACT_MISSING", "project.json 没有导出物", location=str(p))
        return res
    e = exports[-1]
    video = p / e["path"]
    if mode == "repro":
        if not (ref and compare_dir and (compare_dir / "compare.json").exists()):
            res.add_issue("ARTIFACT_MISSING", "repro 模式需要 --ref 与已生成 compare.json 的 --compare-dir", location=str(compare_dir))
            return res
        # 含原片缩略帧：写到对照目录的 local/（.gitignore 已忽略）
        out = out or compare_dir / "local" / f"review-packet-{e['version']}"
    out = out or p / "checks" / f"review-packet-{e['version']}"
    if out.exists():
        shutil.rmtree(out)
    (out / "snapshots").mkdir(parents=True)
    for src in (p / "inputs/script.txt", tokens_path(p), p / "previews/contact-sheet.png"):
        shutil.copy2(src, out / src.name)
    for f in sorted((p / "checks" / "snapshots").glob("*.png")):
        shutil.copy2(f, out / "snapshots" / f.name)
    sb, ts = _j(p / "plan/storyboard.json"), _j(p / "plan/audio-timestamps.json")
    (out / "timecodes.json").write_text(json.dumps(timecodes(sb), ensure_ascii=False, indent=2), encoding="utf-8")
    sha = file_sha256(video)
    output = _j(p / "checks/output.json")
    summary = {
        "video": {"path": str(video), "version": e["version"], "sha256": sha,
                  "outputCheckedSameFile": (output or {}).get("metrics", {}).get("sha256") == sha,
                  "renderedFromFingerprint": e.get("compositionFingerprint")},
        "compositionFingerprint": composition_fingerprint(p / "composition"),
        "tokensLint": _brief(_j(p / "checks/tokens-lint.json")),
        "hyperframesCheck": {**_brief(_j(p / "checks/hf-check.result.json")), "coverage": hf_coverage(
            _j(p / "checks/hf-check.json"), motion=_j(p / "composition/index.motion.json"),
            result=_j(p / "checks/hf-check.result.json"))},
        "mediaOutput": _brief(output),
        "alignment": (_brief(_j(p / alignment_result_rel(pj)))
                      if (p / alignment_result_rel(pj)).exists() else (pj.get("timing") or {}).get("aligner", {"status": "missing"})),
        "timing": timing_summary(p, sb, ts),
        "notCovered": FIXED_NOT_COVERED + (REPRO_NOT_COVERED if mode == "repro" else []) + (not_covered or []),
    }
    if mode == "repro":
        summary["reproduction"] = add_repro(p, pj, out, ref, compare_dir)
    inj = _j(p / "checks/injection-report.json")
    if inj:
        summary["injectionRegression"] = {
            "purpose": "在工程副本上注入违规，证明各检查确实会拦截并阻断渲染",
            "compositionFingerprint": inj.get("compositionFingerprint"),
            "cases": [{"id": c["id"], "desc": c["desc"], "rendered": c["rendered"], "asExpected": c["ok"],
                       "caughtBy": sorted({i["code"] for k in ("tokensLint", "hfCheck", "gate", "render")
                                           for i in c[k]["issues"]})} for c in inj["cases"]]}
    (out / "check-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    if previous:
        shutil.copy2(p / previous, out / "previous-review.md")
    if not summary["video"]["outputCheckedSameFile"]:
        res.add_issue("STALE_CHECK", "checks/output.json 检查的不是当前成片", location=str(video), severity="warning")
    res.artifacts.append(str(out))
    res.metrics.update(version=e["version"], sha256=sha)
    res.nextAction = "以干净上下文子代理只读该目录进行复核"
    return res


def record_review(project: str | Path, version: str, video_sha: str, reviewer: str, status: str, conclusion: str,
                  issues: list[dict] | None = None) -> dict:
    """把独立评审结论写到 review/<版本>.independent.json。评审者须给出所看视频的摘要，与登记和实际文件不符时不采信。

    只有最新版可写，已批准的版本不可改写。同版重评时旧结论保留在 history。
    """
    from datetime import datetime

    from tools._atomic import write_json
    from tools._workspace import WorkbenchError, _ensure_writable, safe_resolve
    from tools.workbench_feedback import project_lock

    p = Path(project)
    reviewer, conclusion = str(reviewer).strip(), str(conclusion).strip()
    if not reviewer or not conclusion or status not in ("pass", "needs-changes"):
        raise WorkbenchError("REVIEW_INVALID", "评审须写明评审者、结论和是否通过", 400)
    with project_lock(p):
        _ensure_writable(p)
        cfg = _j(p / "project.json") or {}
        exports = cfg.get("exports") or []
        latest = exports[-1] if exports else {}
        if not latest or latest.get("version") != version:
            raise WorkbenchError("STALE_VERSION", "只能评审最新一版成片", 409)
        if cfg.get("status") == "approved":
            raise WorkbenchError("PROJECT_APPROVED", "作品已由用户批准，评审记录不能再改", 409)
        video = safe_resolve(p, str(latest.get("path") or ""))
        if not video.is_file() or not latest.get("sha256") or not video_sha == latest["sha256"] == file_sha256(video):
            raise WorkbenchError("REVIEW_VIDEO_MISMATCH", "评审所看的视频与本版成片不是同一个文件，未采信", 409)
        out = safe_resolve(p, f"review/{version}.independent.json")
        old = _j(out)
        history = [*(old.pop("history", None) or []), old] if isinstance(old, dict) else []
        data = {"version": version, "videoSha256": video_sha, "reviewer": reviewer, "status": status,
                "conclusion": conclusion, "issues": issues or [],
                "createdAt": datetime.now().isoformat(timespec="seconds"), **({"history": history} if history else {})}
        out.parent.mkdir(exist_ok=True)
        write_json(out, data)
    return {"path": out.relative_to(p.resolve()).as_posix(), "review": data}


def build_compare(compare_dir: str | Path, out: Path | None = None,
                  not_covered: list[str] | None = None) -> Result:
    """组装双版本盲序对照复核包（S2 R1.4）：绝不暴露 blind-key.json、项目 ID 或创作假设。"""
    cdir = Path(compare_dir)
    res = Result(tool="review_packet.compare")
    local = cdir / "local"
    blind_json = local / "blind-compare.json"
    blind_md = local / "blind-compare.md"
    if blind_json.exists() and blind_md.exists():
        blind = True
        data_src, md_src = blind_json, blind_md
        pairs_src = local / "blind-pairs.png"
    elif (cdir / "compare.json").exists() and (cdir / "compare.md").exists():
        blind = False
        data_src, md_src = cdir / "compare.json", cdir / "compare.md"
        pairs_src = local / "pairs.png"
    else:
        res.add_issue("ARTIFACT_MISSING", "compare 模式需要已生成的 compare.json / blind-compare.json", location=str(cdir))
        return res

    out = out or local / "review-packet-compare"
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    data = _j(data_src) or {}
    shutil.copy2(data_src, out / "compare.json")
    (out / "compare-metrics.md").write_text(strip_conclusion(md_src.read_text(encoding="utf-8")), encoding="utf-8")
    copied_pairs = None
    if pairs_src.exists():
        copied_pairs = "pairs-X-vs-Y.png" if blind else "pairs.png"
        shutil.copy2(pairs_src, out / copied_pairs)

    slot_dirs: dict[str, Path] = {}
    if blind and (local / "blind-key.json").exists():
        bkey = _j(local / "blind-key.json") or {}
        for slot in ("X", "Y"):
            pdir = (bkey.get(slot) or {}).get("projectDir")
            if pdir and Path(pdir).exists():
                slot_dirs[slot] = Path(pdir)
    elif not blind:
        for slot, key in (("a", "a"), ("b", "b")):
            pdir = ((data.get("variants") or {}).get(key) or {}).get("projectDir")
            if pdir and Path(pdir).exists():
                slot_dirs[slot] = Path(pdir)

    sheets: dict[str, str] = {}
    script_copied = design_copied = False
    for slot, pdir in slot_dirs.items():
        cs = pdir / "previews/contact-sheet.png"
        if cs.exists():
            dst_name = f"contact-sheet-{slot}.png"
            shutil.copy2(cs, out / dst_name)
            sheets[slot] = dst_name
        if not script_copied and (pdir / "inputs/script.txt").exists():
            shutil.copy2(pdir / "inputs/script.txt", out / "script.txt")
            script_copied = True
        if not design_copied and (pdir / "project.json").exists():
            tp = tokens_path(pdir)
            if (tp.parent / "design.md").exists():
                shutil.copy2(tp.parent / "design.md", out / "style-design.md")
                design_copied = True

    summary = {
        "mode": "compare",
        "blind": blind,
        "slots": list(data.get("variants", {}).keys()),
        "files": {
            "compareJson": "compare.json",
            "compareMetrics": "compare-metrics.md",
            "pairs": copied_pairs,
            "contactSheets": sheets,
            "script": "script.txt" if script_copied else None,
            "styleDesign": "style-design.md" if design_copied else None,
        },
        "variants": data.get("variants", {}),
        "look": data.get("look", {}),
        "notCovered": COMPARE_NOT_COVERED + (not_covered or []),
    }
    (out / "check-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    res.artifacts.append(str(out))
    res.metrics.update(blind=blind, slots=summary["slots"])
    res.nextAction = "以干净上下文子代理只读该目录盲评 Version X vs Version Y"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project")
    ap.add_argument("--previous")
    ap.add_argument("--not-covered", action="append")
    ap.add_argument("--mode", choices=("delivery", "repro", "compare"), default="delivery")
    ap.add_argument("--ref")
    ap.add_argument("--compare-dir")
    a = ap.parse_args(argv)
    if a.mode == "compare":
        if not a.compare_dir:
            res = Result(tool="review_packet.compare")
            res.add_issue("ARTIFACT_MISSING", "compare 模式需要 --compare-dir")
            return res.emit()
        return build_compare(a.compare_dir, not_covered=a.not_covered).emit()
    if not a.project:
        res = Result(tool="review_packet")
        res.add_issue("ARTIFACT_MISSING", f"{a.mode} 模式需要 --project")
        return res.emit()
    return build(a.project, previous=a.previous, not_covered=a.not_covered, mode=a.mode,
                 ref=Path(a.ref) if a.ref else None,
                 compare_dir=Path(a.compare_dir) if a.compare_dir else None).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
