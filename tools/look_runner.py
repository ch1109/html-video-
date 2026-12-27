"""持久化异步试做运行器（QA18 / QA26）：复用 look_use._setup 与 look_samples.render，
将模板试跑与项目试做记录持久化到 .workbench/look_runs/<runId>.json，
严格分离参考来源（source）与已验证产物（artifact），绝不修改项目正式脚本/剪辑轨/主版本。
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_samples as smp, look_use as use

LookError = lib.LookError

RUN_ID_RE = re.compile(r"^RUN-\d{8}-\d{6}-[0-9a-f]{6}$")
ESTIMATE = {
    "seconds": 10,
    "cost": "本机逐帧渲染（无外部API费用）",
    "durationRange": [1, 60],
}
_TERMINAL = {"done", "failed", "interrupted", "cancelled"}


def _runs_dir(root: Path) -> Path:
    return Path(root) / ".workbench" / "look_runs"


def _offline_flag(root: Path) -> Path:
    return Path(root) / ".workbench" / "runner.offline"


def _check_run_id(run_id: str) -> str:
    rid = str(run_id or "").strip()
    if not RUN_ID_RE.fullmatch(rid):
        raise LookError("INVALID_RUN_ID", "无效的运行记录编号", 400)
    return rid


def _run_path(root: Path, run_id: str) -> Path:
    return _runs_dir(root) / f"{_check_run_id(run_id)}.json"


def _save_record(root: Path, rec: dict[str, Any]) -> dict[str, Any]:
    d = _runs_dir(root)
    d.mkdir(parents=True, exist_ok=True)
    lib._cache._atomic_write_json(d / f"{rec['id']}.json", rec)
    return rec


def _make_run_id(root: Path) -> str:
    d = _runs_dir(root)
    for _ in range(16):
        rid = f"RUN-{time.strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(3)}"
        if not (d / f"{rid}.json").exists():
            return rid
    raise LookError("RUN_ID_CONFLICT", "无法生成唯一运行编号，请稍后重试", 500)


def _find_chrome() -> str | None:
    """快速探测本机可用 Chrome/Chromium（与 export_html_video.mjs 口径对齐，不启进程）。"""
    env_path = os.environ.get("CHROME_PATH")
    if env_path and Path(env_path).is_file():
        return env_path
    cache_dir = Path(os.environ.get("HOME") or "") / ".cache" / "puppeteer"
    if cache_dir.is_dir():
        for exe in ("chrome-headless-shell", "chrome", "Google Chrome for Testing"):
            for p in cache_dir.rglob(exe):
                if p.is_file() and os.access(p, os.X_OK):
                    return str(p)
    for fixed in (
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ):
        if Path(fixed).is_file():
            return fixed
    for cmd in ("google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(cmd)
        if found:
            return found
    return None


def _has_node_runner() -> tuple[bool, str]:
    """检测实际渲染链路所需依赖：node、ffmpeg、export_html_video.mjs 与可用浏览器/playwright。"""
    missing: list[str] = []
    if not shutil.which("node"):
        missing.append("node")
    if not shutil.which("ffmpeg"):
        missing.append("ffmpeg")
    script = smp.ROOT / "tools" / "export_html_video.mjs"
    if not script.is_file():
        missing.append("export_html_video.mjs")
    chrome = _find_chrome()
    has_pw = bool(shutil.which("playwright")) or (smp.ROOT / "node_modules" / "puppeteer-core").is_dir() or (smp.ROOT / "node_modules" / "playwright").is_dir()
    if not chrome and not has_pw:
        missing.append("playwright/chrome")
    elif not chrome:
        missing.append("chrome")
    if missing:
        return False, f"缺少渲染依赖：{', '.join(missing)}"
    return True, "本机逐帧渲染器就绪"


def status(root: Path) -> dict[str, Any]:
    """查询运行器当前是否在线。支持环境变量 AVS_LOOK_RUNNER_OFFLINE=1 或哨兵文件 .workbench/runner.offline 模拟断线。"""
    if os.environ.get("AVS_LOOK_RUNNER_OFFLINE") == "1":
        return {"online": False, "engine": "local-chromium", "reason": "运行器已通过环境变量离线（AVS_LOOK_RUNNER_OFFLINE=1）", "estimate": dict(ESTIMATE)}
    if _offline_flag(root).exists():
        return {"online": False, "engine": "local-chromium", "reason": "运行器离线哨兵文件存在（.workbench/runner.offline）", "estimate": dict(ESTIMATE)}
    ok, reason = _has_node_runner()
    return {"online": ok, "engine": "local-chromium", "reason": reason, "estimate": dict(ESTIMATE)}


def _pid_alive(pid: Any) -> bool:
    if not isinstance(pid, int) or isinstance(pid, bool) or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def _repair_orphan(root: Path, rec: dict[str, Any]) -> dict[str, Any]:
    """若记录停留在 running 但对应 PID 已失活，自动修复标为 interrupted 并落盘。"""
    if rec.get("status") == "running" and not _pid_alive(rec.get("pid")):
        rec = dict(rec)
        rec["status"] = "interrupted"
        rec["error"] = rec.get("error") or "渲染进程已中断或异常退出"
        rec["finishedAt"] = rec.get("finishedAt") or lib.now()
        _save_record(root, rec)
    return rec


def _safe_input_params(params: dict[str, Any]) -> dict[str, Any]:
    """生成适合写进 trial.json 摘要的参数（脱敏超大 data: URL，保留可审计参数）。"""
    out: dict[str, Any] = {}
    for k, v in (params or {}).items():
        if isinstance(v, str) and v.startswith("data:"):
            out[k] = f"<内联数据:{len(v)}字符>"
        else:
            out[k] = v
    return out


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _probe_video(path: Path, fallback_w: int, fallback_h: int, fallback_dur: float) -> tuple[int, int, float]:
    """用 ffprobe 读取真实宽高与时长，失败时退回渲染配置值。"""
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return fallback_w, fallback_h, fallback_dur
    try:
        cp = subprocess.run(
            [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration", "-show_entries", "format=duration", "-of", "json", str(path)],
            capture_output=True, text=True, timeout=15,
        )
        if cp.returncode == 0 and cp.stdout:
            info = json.loads(cp.stdout)
            stream = (info.get("streams") or [{}])[0]
            w = int(stream.get("width") or fallback_w)
            h = int(stream.get("height") or fallback_h)
            raw_d = stream.get("duration") or (info.get("format") or {}).get("duration")
            d = round(float(raw_d), 3) if raw_d is not None else fallback_dur
            return w, h, d
    except Exception:
        pass
    return fallback_w, fallback_h, fallback_dur


def _sanitize_traits(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    return [str(x)[:120] for x in raw[:30] if str(x).strip()]


def _output_paths(root: Path, project: Path | None, asset_id: str, run_id: str) -> tuple[Path, Path | None]:
    """返回 (mp4_path, trial_json_path)。绝不指向项目正式脚本、剪辑轨或主版本目录。"""
    base_dir = (Path(project) / "previews" / "look") if project is not None else (Path(root) / "previews" / "look")
    stem = f"{asset_id}-{run_id}"
    mp4 = base_dir / f"{stem}.mp4"
    trial = (base_dir / f"{stem}.trial.json") if project is not None else None
    return mp4, trial


def get(root: Path, run_id: str) -> dict[str, Any]:
    """读取单条运行记录，严格校验 run_id 格式防路径穿越。"""
    p = _run_path(root, run_id)
    rec = lib.read_json(p)
    if not isinstance(rec, dict):
        raise LookError("RUN_NOT_FOUND", f"未找到运行记录：{run_id}", 404)
    return _repair_orphan(root, rec)


def listing(root: Path, *, asset_id: str = "", project_id: str = "", limit: int = 30) -> list[dict[str, Any]]:
    """按时间倒序返回运行记录；自动修复孤立 running；即使运行器离线也完整返回历史已验证产物。"""
    d = _runs_dir(root)
    if not d.is_dir():
        return []
    want_asset = str(asset_id or "").strip()
    want_proj = str(project_id or "").strip()
    cap = max(1, min(int(limit or 30), 200))
    rows: list[dict[str, Any]] = []
    for p in d.glob("RUN-*.json"):
        if not RUN_ID_RE.fullmatch(p.stem):
            continue
        rec = lib.read_json(p)
        if not isinstance(rec, dict):
            continue
        rec = _repair_orphan(root, rec)
        if want_asset and rec.get("assetId") != want_asset:
            continue
        if want_proj and rec.get("projectId") != want_proj:
            continue
        rows.append(rec)
    rows.sort(key=lambda r: (str(r.get("createdAt") or ""), str(r.get("id") or "")), reverse=True)
    return rows[:cap]


def start(root: Path, project: Path | None, body: dict[str, Any], *, by: str = "user") -> dict[str, Any]:
    """校验参数并持久化一条试跑/试做任务；在线时后台异步渲染，离线时记录 failed 并抛 503。"""
    root = Path(root).resolve()
    s = use._setup(root, body)
    asset = lib.get(root, s["id"])
    sample_sha = s["m"].get("sha") or lib.sample_sha(root, s["shown"])
    pid = Path(project).name if project is not None else None
    if project is not None:
        from tools import workbench_api as api
        api.validate_ident(pid, "projectId")
        resolved_proj = api.safe_resolve(root, f"projects/{pid}")
        if not resolved_proj.is_dir():
            raise LookError("PROJECT_NOT_FOUND", f"未找到项目：{pid}", 404)
        project = resolved_proj
    dur = float(s["duration"] or s["m"]["duration"])
    origin = f"library/samples/{s['shown']}" if (lib.base(root) / "samples" / s["shown"]).is_dir() else f"library/sketches/{s['shown']}"
    run_id = _make_run_id(root)
    now_ts = lib.now()
    note = str(body.get("note") or "").strip()[:500]
    traits = _sanitize_traits(body.get("selectedTraits"))

    record: dict[str, Any] = {
        "id": run_id,
        "kind": "project_trial" if project is not None else "template",
        "assetId": s["id"],
        "assetName": asset["name"],
        "assetRevision": asset["revision"],
        "sampleSha": sample_sha,
        "projectId": pid,
        "status": "queued",
        "inputs": {
            "params": s["params"],
            "aspect": s["aspect"],
            "duration": dur,
            "selectedTraits": traits,
            "note": note,
        },
        "source": {
            "assetId": s["id"],
            "assetName": asset["name"],
            "revision": asset["revision"],
            "sampleSha": sample_sha,
            "origin": origin,
        },
        "artifact": None,
        "estimate": dict(ESTIMATE),
        "error": None,
        "pid": None,
        "createdAt": now_ts,
        "startedAt": None,
        "finishedAt": None,
        "by": str(by or "user")[:60],
    }

    st = status(root)
    if not st["online"]:
        record["status"] = "failed"
        record["artifact"] = None
        record["error"] = "运行器已断开或离线，任务未执行"
        record["finishedAt"] = now_ts
        _save_record(root, record)
        raise LookError("RUNNER_OFFLINE", "运行器已断开，任务未执行；历史已验证产物仍可追溯", 503)

    _save_record(root, record)
    try:
        proc = subprocess.Popen(
            [sys.executable, "-m", "tools.look_runner", "_exec", str(root), run_id],
            cwd=str(smp.ROOT),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
            close_fds=True,
        )
        # 仅记录初始子进程 PID 以便排查，_exec 进入后会再次确认写入
        record["pid"] = proc.pid
        _save_record(root, record)
    except Exception as exc:
        record["status"] = "failed"
        record["artifact"] = None
        record["error"] = f"无法启动后台运行器：{str(exc)[:400]}"
        record["finishedAt"] = lib.now()
        _save_record(root, record)
        raise LookError("RUNNER_START_FAILED", record["error"], 500) from exc

    return {"run": record, "runner": st}


def _exec(root: Path, run_id: str) -> int:
    """后台子进程入口：加锁串行渲染 → 原子落盘 MP4 → 校验 sha256 → 写 trial.json → 置 done。"""
    root = Path(root).resolve()
    p = _run_path(root, run_id)
    rec = lib.read_json(p)
    if not isinstance(rec, dict):
        return 1
    if rec.get("status") in _TERMINAL:
        return 0

    lock_dir = _runs_dir(root)
    lock_dir.mkdir(parents=True, exist_ok=True)
    lock_path = lock_dir / ".render.lock"
    part: Path | None = None
    with lock_path.open("a+", encoding="utf-8") as lock_fp:
        fcntl.flock(lock_fp.fileno(), fcntl.LOCK_EX)
        try:
            rec = lib.read_json(p) or rec
            if rec.get("status") in _TERMINAL:
                return 0
            rec["status"] = "running"
            rec["pid"] = os.getpid()
            rec["startedAt"] = lib.now()
            rec["error"] = None
            _save_record(root, rec)

            st = status(root)
            if not st["online"]:
                raise RuntimeError("运行器已断开或离线，任务未执行")

            inp = rec.get("inputs") or {}
            setup = use._setup(root, {
                "id": rec["assetId"],
                "params": inp.get("params") or {},
                "aspect": inp.get("aspect"),
                "duration": inp.get("duration"),
            })
            w, h = smp.SIZES[setup["aspect"]]
            dur = float(setup["duration"] or setup["m"]["duration"])
            project: Path | None = None
            if rec.get("projectId"):
                from tools import workbench_api as api
                pid = api.validate_ident(rec["projectId"], "projectId")
                project = api.safe_resolve(root, f"projects/{pid}")
                if not project.is_dir():
                    raise RuntimeError(f"未找到项目：{pid}")

            out_mp4, trial_json = _output_paths(root, project, rec["assetId"], run_id)
            out_mp4.parent.mkdir(parents=True, exist_ok=True)
            part = out_mp4.with_name(f"{out_mp4.stem}.part.mp4")
            if part.exists():
                part.unlink()

            smp.render(
                root,
                setup["shown"],
                part,
                params=setup["params"],
                width=w,
                height=h,
                duration=setup["duration"],
            )
            if not part.is_file() or part.stat().st_size <= 0:
                raise RuntimeError("渲染完成但产物文件为空或缺失")

            os.replace(part, out_mp4)
            part = None
            size = out_mp4.stat().st_size
            digest = _sha256_file(out_mp4)
            actual_w, actual_h, actual_dur = _probe_video(out_mp4, w, h, dur)
            rel = out_mp4.relative_to(root).as_posix()
            finished = lib.now()

            artifact = {
                "url": f"/files/{rel}",
                "path": rel,
                "width": actual_w,
                "height": actual_h,
                "duration": actual_dur,
                "bytes": size,
                "sha256": digest,
                "verified": True,
                "verifiedAt": finished,
            }

            if trial_json is not None:
                trial_doc = {
                    "runId": run_id,
                    "projectId": rec["projectId"],
                    "kind": "project_trial",
                    "source": dict(rec.get("source") or {}),
                    "inputs": {
                        "params": _safe_input_params(inp.get("params") or {}),
                        "aspect": setup["aspect"],
                        "duration": dur,
                        "selectedTraits": inp.get("selectedTraits") or [],
                        "note": inp.get("note") or "",
                    },
                    "result": dict(artifact),
                    "createdAt": rec.get("createdAt"),
                    "verifiedAt": finished,
                    "by": rec.get("by") or "user",
                    "note": "试做预览产物，未改动项目正式脚本、剪辑轨或主版本",
                }
                lib._cache._atomic_write_json(trial_json, trial_doc)

            rec["status"] = "done"
            rec["artifact"] = artifact
            rec["error"] = None
            rec["finishedAt"] = finished
            _save_record(root, rec)
            return 0
        except Exception as exc:
            if part is not None and part.exists():
                try:
                    part.unlink()
                except OSError:
                    pass
            rec["status"] = "failed"
            rec["artifact"] = None
            rec["error"] = str(exc)[:600] or "渲染失败"
            rec["finishedAt"] = lib.now()
            _save_record(root, rec)
            return 1
        finally:
            fcntl.flock(lock_fp.fileno(), fcntl.LOCK_UN)


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) == 3 and args[0] == "_exec":
        return _exec(Path(args[1]), args[2])
    sys.stderr.write("用法：python -m tools.look_runner _exec <root> <run_id>\n")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
