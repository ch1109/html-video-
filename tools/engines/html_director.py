"""html-director 引擎：导演直写 output_video.html（暴露 seekTo / __ready 钩子），经 export_html_video.mjs 逐帧导出。"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any

from tools import _cache
from tools._contract import Result
from tools._fingerprint import director_fingerprint, director_fingerprint_matches
from tools._privacy import privacy_env
from tools.engines._common import need, read_json
from tools.engines.base import EngineSpec

ROOT = Path(__file__).resolve().parent.parent.parent
DIRECTOR_EXPORTER = ROOT / "tools" / "export_html_video.mjs"


_HTML_NONDET = re.compile(r"\bMath\.random\s*\(|\bnew\s+(?:THREE\.)?Clock\s*\(|\.setAnimationLoop\s*\(|\bDate\.now\s*\(|\bperformance\.now\s*\(")


def fingerprint(p: Path) -> str:
    return director_fingerprint(p)


def gate_implemented(p: Path, proj: dict) -> list[str]:
    # A self-contained director page has no dependency on a separate style guide.
    # When supplied, both tokens and the guide still participate in the fingerprint.
    return need(p, "output_video.html")


def gate_checked(p: Path, proj: dict) -> list[str]:
    miss = need(p, "checks/director-check.json")
    if miss:
        return miss
    rep = read_json(p / "checks/director-check.json") or {}
    out = []
    if rep.get("status") not in ("pass", "needs-review"):
        out.append("GATE_NOT_PASSED:director-check 未通过")
    if not director_fingerprint_matches(p, (rep.get("metrics") or {}).get("fingerprint")):
        out.append("STALE_CHECK:director-check 报告与当前导演工程不一致（检查后工程被改动），须重跑")
    return out


def snapshot_times(p: Path, proj: dict) -> list[float]:
    """取样时刻：首帧 + 每幕中点（无分镜时全片均匀 6 点）+ 末帧，去重后按时间排序。"""
    fps = float((proj.get("delivery") or {}).get("fps", 30))
    sb = read_json(p / "plan" / "storyboard.json") or {}
    pts = []
    for sc in sb.get("scenes") or []:
        shots = sc.get("shots") or []
        if shots and "startFrame" in shots[0] and "endFrameExclusive" in shots[-1]:
            pts.append(round((shots[0]["startFrame"] + shots[-1]["endFrameExclusive"]) / 2 / fps, 2))
    dur = duration_sec(p, proj)
    if not pts:
        pts = [round(0.1 + (dur - 0.2) * i / 5, 2) for i in range(6)]
    # S16-R2.3：再取首帧与末帧——片头露头、片尾残字这类问题在渲染前就能看到（S11-T3 v001 片尾残字）
    last = round(max(0.0, dur - 1 / fps), 2)
    return sorted({0.0, *pts, last})


def make_snapshots(p: Path, snap_dir: Path, res: Result) -> bool | None:
    """S11-T3 卡点：导演工程此前须手工预生成快照，Agent 无接口可用。现按分镜每幕中点用导出器截图。"""
    html_p = p / "output_video.html"
    if not html_p.is_file() or not shutil.which("node"):
        return None
    proj = read_json(p / "project.json") or {}
    delivery = proj.get("delivery") or {}
    try:
        times = snapshot_times(p, proj)
    except (FileNotFoundError, KeyError, ValueError) as exc:
        res.add_issue("PREVIEW_SNAPSHOT_FAILED", f"无法确定取样时刻：{exc}", location=str(p))
        return False
    cp = subprocess.run(
        ["node", str(DIRECTOR_EXPORTER), "--html", str(html_p.resolve()), "--snapshots", str(snap_dir.resolve()),
         "--times", ",".join(f"{t:.2f}" for t in times),
         "--width", str(int(delivery.get("width", 1080))), "--height", str(int(delivery.get("height", 1920)))],
        cwd=str(ROOT), env=privacy_env(), capture_output=True, text=True, timeout=180,
    )
    made = [x for x in snap_dir.iterdir() if x.is_file() and not x.name.startswith(".") and x.stat().st_size > 0]
    if cp.returncode != 0 or not made:
        res.add_issue("PREVIEW_SNAPSHOT_FAILED", (cp.stderr or cp.stdout)[-300:], location=str(snap_dir))
        return False
    res.metrics["snapshotTimes"] = times
    return True


def check(p: Path, proj: dict, root: Path, res: Result) -> bool:
    html_p = p / "output_video.html"
    if not html_p.is_file():
        res.add_issue("DIRECTOR_HTML_MISSING", "缺少 output_video.html", location=str(p))
        return False
    text = html_p.read_text(encoding="utf-8")
    missing_hooks = [hk for hk in ("seekTo", "__ready") if hk not in text]
    if missing_hooks:
        res.add_issue("DIRECTOR_HOOK_MISSING", f"output_video.html 缺少导出钩子: {missing_hooks}", location=str(html_p))
        return False
    declared = proj.get("vendorLibs") or []
    if declared:
        from tools import vendor_libs
        try:
            bad = vendor_libs.stale(declared, p)
        except (vendor_libs.UnknownLib, FileNotFoundError) as exc:
            res.add_issue("VENDOR_LIB_INVALID", f"vendorLibs 无法解析：{exc}", location=str(p / "project.json"))
            return False
        if bad:
            res.add_issue("VENDOR_LIBS_STALE", f"声明的动效库缺失或与锁定版本不一致：{bad[:5]}；先运行 studio.py libs",
                          location=str(p / "assets/vendor"))
            return False
    nondet = sorted(set(m.group(0) for m in _HTML_NONDET.finditer(text)))
    if nondet:
        res.add_issue("DIRECTOR_NONDETERMINISTIC_HINT", f"页面含可能导致逐帧不一致的写法 {nondet}：画面须只由 seekTo(t) 决定"
                      "（随机用 seeded.js；three 不用 Clock/setAnimationLoop）", severity="warning", location=str(html_p))

    exporter = Path(root) / "tools" / "export_html_video.mjs"
    if not exporter.is_file():
        exporter = DIRECTOR_EXPORTER
    browser_check = "skipped"
    if exporter.is_file() and shutil.which("node"):
        delivery = proj.get("delivery") or {}
        cp = subprocess.run(
            [
                "node",
                str(exporter),
                "--html", str(html_p.resolve()),
                "--width", str(int(delivery.get("width", 1080))),
                "--height", str(int(delivery.get("height", 1920))),
                "--check-only",
            ],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=60,
        )
        if cp.returncode != 0:
            res.add_issue("DIRECTOR_BROWSER_CHECK_FAILED", f"无头浏览器检查失败: {(cp.stderr or cp.stdout)[-300:]}", location=str(html_p))
            return False
        browser_check = "pass"
    fp = director_fingerprint(p)
    rep = {"tool": "director_check", "status": "pass", "metrics": {"fingerprint": fp, "browserCheck": browser_check}}
    out_p = p / "checks" / "director-check.json"
    out_p.parent.mkdir(parents=True, exist_ok=True)
    out_p.write_text(json.dumps(rep, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts.append("checks/director-check.json")
    _cache.record_step(p, "check", fp, [out_p])
    return True


def duration_sec(project: Path, proj: dict) -> float:
    delivery = proj.get("delivery") or {}
    fps = float(delivery.get("fps", 30))
    sb_path = project / "plan" / "storyboard.json"
    if sb_path.exists():
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        total = max(sh["endFrameExclusive"] for sc in sb["scenes"] for sh in sc["shots"])
        return round(total / fps, 3)
    if "frames" in delivery:
        return round(float(delivery["frames"]) / fps, 3)
    if "durationSec" in delivery:
        return float(delivery["durationSec"])
    raise FileNotFoundError(f"{project} 缺少 storyboard.json 或 delivery.frames/durationSec")


def mix_rel(p: Path, proj: dict) -> str:
    """导演工程的混音文件（项目内相对路径，可能不存在）。"""
    audio_rel = (proj.get("audio") or {}).get("mix")
    if not audio_rel:  # S11-T3：project.audio_mix 写在 composition/assets/mix.wav，旧导演工程放 assets/audio/
        audio_rel = next((c for c in ("assets/audio/mix.wav", "composition/assets/mix.wav") if (p / c).exists()),
                         "assets/audio/mix.wav")
    return audio_rel


def render(p: Path, proj: dict, out_rel: str, quality: str, log: Path, res: Result,
           t0: float) -> tuple[str, dict[str, Any], float] | None:
    delivery = proj.get("delivery") or {}
    width = int(delivery.get("width", 1080))
    height = int(delivery.get("height", 1920))
    fps = int(delivery.get("fps", 30))
    dur_sec = duration_sec(p, proj)
    initial_fingerprint = director_fingerprint(p)
    audio_args: list[str] = []
    audio_mode = delivery.get("audio", "required")
    if audio_mode != "none":
        audio_rel = mix_rel(p, proj)
        audio_file = p / audio_rel
        if audio_file.exists():
            audio_args = ["--audio", str(audio_file.resolve())]
        elif audio_mode == "required":
            res.add_issue("AUDIO_MISSING", f"delivery.audio=required 但缺少音频文件：{audio_rel}", location=str(p))
            res.status = "blocked"
            res.nextAction = "先生成或混音输出音频文件，再重新渲染"
            return None
    fmt_args: list[str] = []
    alpha = out_rel.endswith(".mov")  # S12：透明项目由 render.py 传入母版路径 exports/vNNN.mov
    if alpha:
        fmt_args = ["--alpha"]
    elif delivery.get("exportFormat"):
        fmt_args = ["--format", str(delivery["exportFormat"])]
    cmd = [
        "node",
        str(DIRECTOR_EXPORTER),
        "--html", str((p / "output_video.html").resolve()),
        "--out", str((p / out_rel).resolve()),
        "--width", str(width),
        "--height", str(height),
        "--fps", str(fps),
        "--duration", str(dur_sec),
        *fmt_args,
        *audio_args,
    ]
    workers = delivery.get("renderWorkers")  # S16：个别工程 seekTo 依赖播放历史时设 1 退回串行；不设则导出器自动选
    if workers is not None:
        cmd += ["--workers", str(workers)]
    # S15：stderr（逐帧进度「[export] n/m frames」）边渲染边写进日志，工作台「任务进度」据此显示百分比
    log.parent.mkdir(parents=True, exist_ok=True)
    with log.open("w", encoding="utf-8") as lf:
        from tools import shot_cache
        try:
            info = shot_cache.encode(p, proj, p / out_rel, lf, audio=audio_args[-1] if audio_args else None)
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
            # Preserve completed shots and use normal export for unsupported codecs.
            if director_fingerprint(p) != initial_fingerprint:
                res.add_issue("STALE_CHECK", "工程已改变，请重新检查", location=str(p))
                return None
            lf.write(f"\n片段合成未完成，转为整片渲染 {exc}\n")
            info = None
        if info:
            fp = info.pop("fingerprint")
            meta = {"command": "studio.py render (independent canvas)", "engine": "html-director",
                    "log": str(log.relative_to(p)), "wallSec": info["wallSec"], "segments": info}
            return fp, meta, info["wallSec"]
        lf.write("--- stderr（实时） ---\n")
        lf.flush()
        cp = subprocess.run(cmd, cwd=ROOT, env=privacy_env(), stdout=subprocess.PIPE, stderr=lf, text=True, timeout=1800)
        lf.write("\n--- stdout ---\n" + (cp.stdout or ""))
    wall = round(time.monotonic() - t0, 2)
    if cp.returncode != 0 or not (p / out_rel).exists():
        res.add_issue("RENDER_FAILED", f"html-director 渲染失败（退出码 {cp.returncode}），见日志", location=str(log), retryable=True)
        return None
    try:  # 导出器最后在 stdout 打一段 JSON（含 workers / framesPerSec）
        out_info = json.loads((cp.stdout or "")[(cp.stdout or "").index("{"):])
    except ValueError:
        out_info = {}
    meta = {
        "command": f"node tools/export_html_video.mjs --html output_video.html --out {out_rel} --width {width} --height {height} --fps {fps} --duration {dur_sec}"
                   + (" --alpha" if alpha else "") + (f" --workers {workers}" if workers is not None else ""),
        "workers": out_info.get("workers"),
        "framesPerSec": out_info.get("framesPerSec"),
        "engine": "html-director",
        "reportedRenderSec": None,
        "wallSec": wall,
        "log": str(log.relative_to(p)),
    }
    if director_fingerprint(p) != initial_fingerprint:
        res.add_issue("STALE_CHECK", "生成视频期间工程已改变，请重新检查", location=str(p))
        return None
    return initial_fingerprint, meta, wall


SPEC = EngineSpec(
    id="html-director",
    label="HTML 导演直出",
    description="导演直写 output_video.html（seekTo/__ready 钩子），无头浏览器逐帧导出",
    fingerprint=fingerprint,
    gate_implemented=gate_implemented,
    gate_checked=gate_checked,
    make_snapshots=make_snapshots,
    check=check,
    render=render,
    supports={"recipes": False, "assemble": False},
    studio_label="打开导演 HTML",
    # 导演 HTML 引用 composition/ 下的 tokens.css、字体、GSAP 与配音混音（旧工程放 assets/，克隆本就复制）
    clone_sources=("output_video.html", "STYLE_PACK.md", "tokens.css", "composition"),
    fingerprint_matches=director_fingerprint_matches,
    agent_brief=("导演直写：只改 output_video.html（与 STYLE_PACK.md / tokens.css / composition/ 资产）。"
                 "把用户可能要微调的时间点和文字声明成 AVS:CUES / AVS:TEXT 可调块（system/standards/director-craft.md §五），"
                 "用户会在工作台直接拖动它们；改动用 tools/director_cues.py 读写，块外字节不变。"),
)
