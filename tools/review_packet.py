#!/usr/bin/env python3
"""组装独立 Reviewer 复核包：只含结果与可核验证据，不含生成过程与自评（qa-repair.md §3）。

内容：原脚本、tokens、分镜时码（去掉导演意图）、联系表、检查快照、各检查的结果与**覆盖范围**、
违规注入回归摘要（证明检查能拦截）、成片 sha256、未覆盖范围；可附上一轮复核报告供逐条核实。

复刻模式（--mode repro，S1 R6）：另加原段过程帧条带（缩略）、成对帧、对照度量（去掉模型结论）、候选 design/tokens、
相关 GEN 摘要。复核包含原片画面，写到对照目录的 local/（不入库）；原片视频本身不交给 Reviewer。

用法：review_packet.py --project P [--previous checks/review-report.md] [--not-covered "..."]...
      review_packet.py --project P --mode repro --ref references/REF-001 --compare-dir references/REF-001/reproduction/A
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


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--previous")
    ap.add_argument("--not-covered", action="append")
    ap.add_argument("--mode", choices=("delivery", "repro"), default="delivery")
    ap.add_argument("--ref")
    ap.add_argument("--compare-dir")
    a = ap.parse_args(argv)
    return build(a.project, previous=a.previous, not_covered=a.not_covered, mode=a.mode,
                 ref=Path(a.ref) if a.ref else None,
                 compare_dir=Path(a.compare_dir) if a.compare_dir else None).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
