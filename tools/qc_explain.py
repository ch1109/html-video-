#!/usr/bin/env python3
"""质检结论（S6-W3b R1）：把 checks/*.json 汇总成一句结论 + 中文逐项解释 + 可跳转的帧位置。

只读文件，不改任何状态；工作台质检页、批准校验与交付说明共用（AT-10 可独立运行）。

结论：
- blocked：有失败项、缺少终检报告，或报告已过期（对应的不是当前成片 / 当前工程）；
- review：没有阻断，但有需复核项；
- pass：其余。
not-applicable / not-tested 不计入结论，单独标「未测」，不冒充通过。

用法：qc_explain.py --project projects/<PID>
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Callable

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import project_state  # noqa: E402

# 参与结论的结构化报告（文件名 → 中文名）；其他 checks/*.json 不是 Result 契约，不参与
REPORTS: dict[str, str] = {
    "output.json": "成片终检",
    "hf-check.result.json": "HyperFrames 检查",
    "tokens-lint.json": "Tokens 规范",
    "remotion-check.json": "Remotion 检查",
    "director-check.json": "导演工程检查",
}
STATE_ORDER = {"fail": 0, "needs-review": 1, "pass": 2, "not-tested": 3, "not-applicable": 4}
TIER = {"fail": "must", "needs-review": "judge", "pass": "ok", "not-tested": "untested", "not-applicable": "na"}
# 成片终检里没跑完就不能验收的项。空帧检查要项目登记过底色，不在此列。
REQUIRED = {"decode", "loudness", "audio-events", "frame-events", "static-run"}
STATE_LABEL = {"fail": "失败", "needs-review": "需复核", "pass": "通过", "not-tested": "未测", "not-applicable": "不适用"}


def tc(sec: float) -> str:
    """mm:ss.cc，与前端 fmtTimecode 一致。"""
    cs = round(max(0.0, float(sec)) * 100)
    m, rest = divmod(cs, 6000)
    return f"{m:02d}:{rest // 100:02d}.{rest % 100:02d}"


def _num(v: Any, default: float = 0.0) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


# ------------------------------------------------------------------ 各检查项的格式化
# fmt(value, ctx) -> (text, jumps)；ctx = {"fps", "frames"}；jumps = [{"frame", "endFrame"?}]
Fmt = Callable[[Any, dict], "tuple[str, list[dict]]"]


def _f_spec(v, ctx):
    if not isinstance(v, dict):
        return str(v), []
    return f"{v.get('width')}×{v.get('height')} @ {_num(v.get('fps')):g} fps，{v.get('codec') or '?'} / {v.get('pixFmt') or '?'}", []


def _f_duration(v, ctx):
    n = int(_num((v or {}).get("frames") if isinstance(v, dict) else v))
    return f"共 {n} 帧（{tc(n / ctx['fps'])}）", []


def _f_audio_present(v, ctx):
    return ("有音轨" if v else "没有音轨"), []


def _f_decode(v, ctx):
    return ("完整解码无错误" if not v else f"解码报错：{str(v)[-160:]}"), []


def _f_loudness(v, ctx):
    if not isinstance(v, dict):
        return str(v), []
    return f"整体响度 {_num(v.get('I')):g} LUFS，响度范围 {_num(v.get('LRA')):g} LU，真峰值 {_num(v.get('TP')):g} dBTP", []


def _f_clipping(v, ctx):
    return f"真峰值 {_num(v):g} dBTP", []


def _f_silence(v, ctx):
    spans = [s for s in (v or []) if isinstance(s, (list, tuple)) and len(s) >= 2]
    if not spans:
        return "没有长静音", []
    fps = ctx["fps"]
    text = "静音段 " + "、".join(f"{tc(s[0])}–{tc(s[1])}" for s in spans[:6]) + ("…" if len(spans) > 6 else "")
    return text, [{"frame": round(_num(s[0]) * fps), "endFrame": round(_num(s[1]) * fps)} for s in spans]


def _f_edge_silence(v, ctx):
    if not isinstance(v, dict):
        return str(v), []
    head, tail = _num(v.get("headSec")), _num(v.get("tailSec"))
    jumps = []
    if head > 0:
        jumps.append({"frame": 0, "endFrame": round(head * ctx["fps"])})
    if tail > 0 and ctx.get("frames"):
        jumps.append({"frame": max(0, ctx["frames"] - round(tail * ctx["fps"])), "endFrame": ctx["frames"]})
    return f"片头静音 {head:.2f} 秒，片尾静音 {tail:.2f} 秒", jumps


def _f_first_frame(v, ctx):
    return f"首帧亮像素占比 {_num(v) * 100:.1f}%", [{"frame": 0}]


def _f_events(values, ctx):
    labels = {'peak':'真峰值超限', 'level':'音量突变', 'click':'短促爆音',
              'missing':'缺帧', 'duplicate':'重复时间戳', 'black':'黑帧', 'freeze':'画面静止'}
    fps = ctx['fps']
    groups = []
    for item in values or []:
        # 旧报告没有分档，一律请人判断，不能悄悄放行
        row = dict(item, frame=int(item['frame']), end=int(item['end']), tier=item.get('tier') or 'judge')
        same = next((g for g in reversed(groups) if (g['kind'],g['tier'])==(row['kind'],row['tier'])), None)
        if row['kind'] in ('level','click') and same and row['frame']-same['frame']<=fps:
            same['end'] = max(same['end'], row['end'])
            if abs(row.get('db') or 0) > abs(same.get('db') or 0):
                same['db'] = row['db']
        else:
            groups.append(row)
    jumps = []
    for item in groups:
        frame, end = item['frame'], item['end']
        label = labels[item['kind']]
        if item['kind']=='level' and item.get('db'):
            label = '声音突然变大' if item['db']>0 else '声音突然变小'
        if 'cut' in item:
            label += '（切点附近）'
        jump = dict(frame=frame, endFrame=end-1, label=label, kind=item['kind'], tier=item['tier'],
                    weight=abs(item.get('db') or 0) if item['kind']=='level' else 100 if item['kind']!='freeze' else (end-frame)/fps)
        if item['kind'] in ('peak','level','click'):
            jump.update(listenFrom=max(0,frame/fps-1), listenTo=end/fps+1)
        jumps.append(jump)
    return '、'.join(f"{j['label']} 第 {j['frame']} 帧" for j in [j for j in jumps if j['tier']!='info'][:6]), jumps


def _f_static_run(v, ctx):
    if not isinstance(v, dict) or "startFrame" not in v:
        return "没有统计到静止段", []
    a, b, fps = int(v["startFrame"]), int(v.get("endFrame", v["startFrame"])), ctx["fps"]
    return f"最长静止段 {tc(a / fps)}–{tc(b / fps)}（{_num(v.get('sec')):.2f} 秒）", [{"frame": a, "endFrame": b}]


def _f_blank_run(v, ctx):
    runs = [r for r in (v or []) if isinstance(r, dict) and "startFrame" in r]
    if not runs:
        return "没有空帧段", []
    fps = ctx["fps"]

    def where(r):
        return "片头 " if r["startFrame"] == 0 else ("片尾 " if ctx.get("frames") and r.get("endFrame", 0) >= ctx["frames"] - 1 else "")

    text = "画面几乎为空：" + "、".join(f"{where(r)}{tc(r['startFrame'] / fps)}–{tc(r.get('endFrame', r['startFrame']) / fps)}"
                                   for r in runs[:6]) + ("…" if len(runs) > 6 else "")
    # 跳到段内最空的一帧（旧报告没有 minFrame 时取段中点）；段首常是上一镜头正在退场，看段首会误判
    return text, [{"frame": int(r.get("minFrame", (int(r["startFrame"]) + int(r.get("endFrame", r["startFrame"]))) // 2)),
                   "startFrame": int(r["startFrame"]), "endFrame": int(r.get("endFrame", r["startFrame"]))} for r in runs]


def _f_hf_section(v, ctx):
    if not isinstance(v, dict):
        return ("未运行" if v is None else str(v)), []
    esc = f"，升级为阻断 {v.get('escalated')}" if v.get("escalated") else ""
    return f"错误 {v.get('errors', 0)}，警告 {v.get('warnings', 0)}{esc}", []


def _f_contrast_steady(v, ctx):
    if not isinstance(v, dict):
        return "未采样", []
    return f"采样 {v.get('checked', 0)} 处，通过 {v.get('passed', 0)}，警告 {v.get('warnings', 0)}，错误 {v.get('errors', 0)}", []


def _f_count(unit: str) -> Fmt:
    def f(v, ctx):
        if v is None:
            return "未运行", []
        n = len(v) if isinstance(v, list) else int(_num(v))
        return (f"{n} {unit}" if n else "无"), []
    return f


def _f_files(v, ctx):
    return f"扫描 {int(_num(v))} 个文件", []


def _f_composition(v, ctx):
    if not isinstance(v, dict):
        return str(v), []
    return f"Main：{v.get('width')}×{v.get('height')} @ {_num(v.get('fps')):g} fps，{v.get('durationInFrames')} 帧", []


def _f_none(v, ctx):
    return "", []


def _f_alpha_frames(v, ctx):
    if not isinstance(v, dict):
        return str(v), []
    return f"母版 {v.get('master')} 帧，审片版 {v.get('preview')} 帧", []


def _f_alpha_coverage(v, ctx):
    if not isinstance(v, list) or not v:
        return str(v or ""), []
    avg = [_num(x.get("avg")) for x in v if isinstance(x, dict)]
    text = f"抽查 {len(v)} 帧，平均不透明度 {min(avg):.0f}–{max(avg):.0f}（0 全透明，255 不透明）" if avg else ""
    return text, [{"frame": int(x["frame"])} for x in v if isinstance(x, dict) and "frame" in x][:3]


def _f_alpha_edges(v, ctx):
    return (f"三底联系表 checks/{v}" if v else "未生成三底联系表"), []


# 名称 → (中文名, 一句话含义, 格式化)。按报告区分，避免同名不同义（如 hf 的 audio 与终检的 audio-present）
DICT: dict[str, dict[str, tuple[str, str, Fmt]]] = {
    "output.json": {
        "spec": ("规格", "分辨率与帧率是否符合交付要求", _f_spec),
        "duration": ("时长", "总帧数与分镜一致（容差 1 帧）", _f_duration),
        "audio-present": ("音轨", "需要声音的项目必须有音轨", _f_audio_present),
        "decode": ("完整解码", "整片逐帧解码不报错，播放器不会花屏卡顿", _f_decode),
        "loudness": ("响度", "整体响度与真峰值是否在目标范围", _f_loudness),
        "clipping": ("削波", "真峰值达到 0 dBFS 会爆音", _f_clipping),
        "silence": ("中段静音", "片中出现 1 秒以上静音，确认是否有意留白", _f_silence),
        "edge-silence": ("首尾静音", "片头片尾静音过长，平台上会像卡住", _f_edge_silence),
        "first-frame": ("首帧", "首帧过暗时，平台封面和预览接近黑屏", _f_first_frame),
        "frame-events": ("画面异常位置", "逐帧核对黑屏、静止和缺帧", _f_events),
        "audio-events": ("声音异常位置", "复听音量变化、切点和真峰值超限位置", _f_events),
        "static-run": ("静止段", "画面长时间不动，确认是否有意落版", _f_static_run),
        "blank-run": ("空帧", "转场或片头片尾出现几乎空白的画面", _f_blank_run),
        "alpha-spec": ("透明母版规格", "母版须为 ProRes 4444 带 alpha，分辨率帧率与交付一致", _f_spec),
        "alpha-frames": ("母版帧数", "透明母版与审片版帧数一致", _f_alpha_frames),
        "alpha-audio": ("母版音轨", "需要声音的项目，透明母版也要带音轨", _f_audio_present),
        "alpha-coverage": ("透明覆盖", "抽查帧既有透明区域也有内容（不是整片不透明或全空）", _f_alpha_coverage),
        "alpha-edges": ("透明边缘", "在棋盘格、纯白、纯黑三种底上看半透明边缘有没有黑边或白边", _f_alpha_edges),
    },
    "hf-check.result.json": {
        "lint": ("工程规范", "HyperFrames 工程静态检查", _f_hf_section),
        "runtime": ("运行时", "浏览器里运行合成时的报错", _f_hf_section),
        "layout": ("版式", "元素溢出、遮挡与越界", _f_hf_section),
        "motion": ("动效意图", "与 *.motion.json 声明的动效意图是否一致", _f_hf_section),
        "contrast": ("对比度", "文字与背景的对比度是否可读", _f_hf_section),
        "contrast-steady": ("稳定帧对比度", "每个文字出现后稳定时的对比度（避开转场中间帧）", _f_contrast_steady),
        "craft": ("工艺", "HyperFrames 内置的工艺规则", _f_hf_section),
        "audio": ("音频接线", "合成中的音频元素是否可用", _f_hf_section),
        "brand-safe-area": ("品牌安全区", "画面元素是否压到品牌要求的边距", _f_count("处越界")),
    },
    "tokens-lint.json": {
        "files-scanned": ("扫描范围", "检查了多少个工程源文件", _f_files),
        "tokens-css": ("Tokens 样式", "是否只用风格 Tokens 里的变量", _f_count("处违规")),
        "tokens-import": ("Tokens 引入", "工程是否引入了 Tokens 样式文件", _f_count("处违规")),
        "font-family": ("字体", "是否只用风格允许的字体", _f_count("处违规")),
        "font-size": ("字号", "字号是否取自 Tokens 字号阶梯", _f_count("处违规")),
        "color-palette": ("颜色", "颜色是否都在风格色板内", _f_count("处违规")),
        "deterministic": ("确定性", "禁止随机数、系统时间、CSS 动画等逐帧渲染不确定的写法", _f_count("处违规")),
        "evidence-coverage": ("证据覆盖", "Tokens 每条规则都有参考证据", _f_count("条缺证据")),
        "evidence-files": ("证据文件", "证据引用的文件和基因编号存在", _f_count("处问题")),
    },
    "remotion-check.json": {
        "typecheck": ("类型检查", "tsc --noEmit 无错误", _f_none),
        "composition": ("合成参数", "Main 的帧率、尺寸、帧数与交付规格和分镜一致", _f_composition),
    },
}


def _fallback(name: str) -> tuple[str, str, Fmt]:
    def f(v, ctx):
        if v is None:
            return "", []
        return (json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else str(v))[:200], []
    return name, "", f


def _read(p: Path) -> dict | None:
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return d if isinstance(d, dict) else None


def _cover(proj_dir: Path) -> dict | None:
    c = _read(proj_dir / "review" / "cover.json")
    return c.get("current") if c and isinstance(c.get("current"), dict) else None


ACKS_REL = "review/qc-acks.json"


class AckError(ValueError):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _acks(p: Path, version: str | None, sha: str | None) -> set[str]:
    """用户点过「没问题」的需复核项；只对同一版本、同一文件（sha256）有效，换了版本就作废。"""
    d = _read(p / ACKS_REL) or {}
    if not version or d.get("version") != version or d.get("videoSha256") != sha:
        return set()
    return {str(k) for k in (d.get("items") or {})}


def ack(proj_dir: str | Path, version: str, key: str, *, by: str = "user") -> dict[str, Any]:
    """S15：用户在看片页对某个需复核项点「没问题」。只接受最新版本里当前为需复核的项。"""
    p = Path(proj_dir)
    q = explain(p)
    if not q.get("version") or version != q["version"]:
        raise AckError("QC_ACK_VERSION", f"只能确认最新一版（{q.get('version') or '无'}）的检查项", 409)
    if key not in q["needsReview"]:
        raise AckError("QC_ACK_KEY", f"这一项不需要确认：{key}", 400)
    from datetime import datetime
    d = _read(p / ACKS_REL) or {}
    if d.get("version") != version or d.get("videoSha256") != q.get("sha256"):
        d = {"version": version, "videoSha256": q.get("sha256"), "items": {}}
    d.setdefault("items", {})[key] = {"decision": "ok", "by": by, "at": datetime.now().isoformat(timespec="seconds")}
    out = p / ACKS_REL
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(out)
    return explain(p)


def explain(proj_dir: str | Path) -> dict[str, Any]:
    p = Path(proj_dir)
    proj = _read(p / "project.json") or {}
    exports = [e for e in (proj.get("exports") or []) if isinstance(e, dict)]
    latest = exports[-1] if exports else {}
    delivery = proj.get("delivery") or {}
    co = _read(p / "checks" / "output.json")
    spec_val = next((c.get("value") for c in (co or {}).get("checks") or []
                     if isinstance(c, dict) and c.get("name") == "spec" and isinstance(c.get("value"), dict)), {})
    fps = _num(spec_val.get("fps"), 0) or _num(delivery.get("fps"), 30) or 30.0
    frames = int(_num(((co or {}).get("metrics") or {}).get("frames"), 0))
    ctx = {"fps": fps, "frames": frames}

    items: list[dict[str, Any]] = []
    for fname, label in REPORTS.items():
        rep = _read(p / "checks" / fname)
        if rep is None:
            continue
        failed_here = False
        for c in rep.get("checks") or []:
            if not isinstance(c, dict):
                continue
            name, state = str(c.get("name") or "?"), str(c.get("state") or c.get("status") or "not-tested")
            title, meaning, fmt = DICT.get(fname, {}).get(name) or _fallback(name)
            try:
                text, jumps = fmt(c.get("value"), ctx)
            except (TypeError, ValueError, KeyError, AttributeError):
                text, jumps = _fallback(name)[2](c.get("value"), ctx)
            failed_here = failed_here or state == "fail"
            items.append({
                "key": f"{fname}:{name}", "report": fname, "reportLabel": label, "name": name,
                "state": state if state in STATE_ORDER else "not-tested",
                "stateLabel": STATE_LABEL.get(state, state), "title": title, "meaning": meaning,
                "text": text, "detail": c.get("detail"),
                "jumps": [j for j in jumps if j.get("tier") != "info"] if state != "pass" else [],
                "infoJumps": [j for j in jumps if j.get("tier") == "info"],
                "hint": None, "raw": c.get("value"), "known": name in DICT.get(fname, {}),
            })
        # 报告整体失败但没有失败的检查项（如只有阻断 issue）：补一条，避免结论漏掉
        if rep.get("status") in ("fail", "blocked") and not failed_here:
            iss = (rep.get("issues") or [{}])[0]
            items.append({"key": f"{fname}:(report)", "report": fname, "reportLabel": label, "name": "(report)",
                          "state": "fail", "stateLabel": "失败", "title": f"{label}未通过",
                          "meaning": "报告整体判定失败", "text": str(iss.get("message") or iss.get("code") or ""),
                          "detail": None, "jumps": [], "hint": None, "raw": rep.get("issues"), "known": True})

    if omits := latest.get("omitsEdit"):
        rev = omits.get("revision") if isinstance(omits, dict) else None
        items.append({"key": "export:omits-edit", "report": "project.json", "reportLabel": "导出记录", "name": "omits-edit",
                      "state": "needs-review", "stateLabel": STATE_LABEL["needs-review"], "title": "不含人工剪辑",
                      "meaning": "这一版由制作引擎直接生成，剪辑台里的修改没有合进来",
                      "text": f"剪辑台已有第 {rev} 次修订，未包含在这一版" if rev else "剪辑台已有修改，未包含在这一版",
                      "detail": None, "jumps": [], "hint": "需要保留剪辑时，请从剪辑台导出", "raw": omits, "known": True})

    # 最长静止段已经列在画面异常位置里时，不让用户为同一处判断两次
    frozen = {j["frame"] for it in items if it["key"] == "output.json:frame-events" and it["state"] == "needs-review"
              for j in it["jumps"] if j["kind"] == "freeze"}
    items = [it for it in items if not (it["key"] == "output.json:static-run" and it["state"] == "needs-review"
                                        and any(abs(j["frame"] - f) <= 2 for j in it["jumps"] for f in frozen))]

    cover = _cover(p)
    for it in items:
        it["tier"] = TIER.get(it["state"], "untested")
        if it["key"] == "output.json:first-frame" and it["state"] == "needs-review":
            if cover and cover.get("version") == latest.get("version"):
                it["hint"] = f"已为 {cover.get('version')} 设置封面（第 {cover.get('frame')} 帧），平台封面不会用首帧"
            else:
                it["hint"] = "建议在播放器里按 C 设置封面，避免平台用黑首帧当封面"
        elif it["key"] == "output.json:loudness" and it["state"] in ("needs-review", "fail"):
            it["hint"] = ("可运行 project.audio_mix（两遍 EBU R128 响度归一，同时混入分镜 sfxCues 音效）后重新渲染；"
                          "用户提供的配音若有意保持原响度，可确认后忽略")

    stale = [{"code": s.split(":", 1)[0], "text": s.split(":", 1)[1]} for s in project_state.stale_checks(p, proj)]
    missing = []
    if exports and co is None:
        missing.append({"code": "OUTPUT_CHECK_MISSING", "text": "最新成片还没有终检报告（checks/output.json），请先运行检查"})
    unrun = [it["title"] for it in items if it["report"] == "output.json" and it["name"] in REQUIRED and it["state"] == "not-tested"]
    if unrun:
        missing.append({"code": "CHECK_NOT_RUN", "text": f"{'、'.join(unrun)}没有检查完，请重新检查"})
    if not exports:
        missing.append({"code": "NO_EXPORT", "text": "项目还没有登记导出成片"})

    acked = _acks(p, latest.get("version"), latest.get("sha256"))
    for it in items:
        it["acked"] = it["state"] == "needs-review" and it["key"] in acked
    items.sort(key=lambda it: STATE_ORDER.get(it["state"], 9))
    fails = [it for it in items if it["state"] == "fail"]
    reviews = [it for it in items if it["state"] == "needs-review"]
    blockers = len(fails) + len(stale) + len(missing)
    if blockers:
        verdict, headline = "blocked", f"有 {blockers} 项阻断"
    elif reviews:
        verdict, headline = "review", f"需要你看 {len(reviews)} 处"
    else:
        verdict, headline = "pass", "可以交付"
    return {
        "verdict": verdict,
        "headline": headline,
        "version": latest.get("version"),
        "sha256": latest.get("sha256"),
        "fps": fps,
        "frames": frames,
        "stale": stale,
        "missing": missing,
        "items": items,
        "needsReview": [it["key"] for it in reviews],
        "passedCount": sum(1 for it in items if it["state"] == "pass"),
        "untestedCount": sum(1 for it in items if it["state"] in ("not-tested", "not-applicable")),
        "cover": cover,
    }


def summary_lines(q: dict[str, Any]) -> list[str]:
    """交付说明用的纯文本摘要。"""
    lines = [f"质检结论：{q['headline']}（成片 {q.get('version') or '-'}）"]
    for s in q["stale"] + q["missing"]:
        lines.append(f"阻断：{s['text']}")
    for it in q["items"]:
        if it["state"] in ("fail", "needs-review"):
            lines.append(f"{it['stateLabel']}：{it['reportLabel']} · {it['title']} — {it['text'] or it['detail'] or ''}".rstrip(" —"))
    if q["untestedCount"]:
        lines.append(f"另有 {q['untestedCount']} 项未测或不适用，不等于通过")
    return lines


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True, help="projects/<项目ID>")
    ap.add_argument("--text", action="store_true", help="输出中文摘要而不是 JSON")
    a = ap.parse_args(argv)
    p = Path(a.project)
    if not (p / "project.json").is_file():
        print(json.dumps({"error": "PROJECT_NOT_FOUND", "message": f"未找到项目：{p}"}, ensure_ascii=False))
        return 2
    q = explain(p)
    print("\n".join(summary_lines(q)) if a.text else json.dumps(q, ensure_ascii=False, indent=2))
    return {"pass": 0, "review": 0, "blocked": 2}[q["verdict"]]


if __name__ == "__main__":
    sys.exit(main())
