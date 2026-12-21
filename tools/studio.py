#!/usr/bin/env python3
"""AI Video Studio 统一入口（PRD §11.4 / S3-T3）。

支持子命令：doctor / init / status / plan / assemble / preview / check / libs / render / resume / revise / draft-storyboard / first-cut。
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _cache, _hf, _remotion, assemble as assemble_tool, check_output, deliver as deliver_tool, emit_timing, first_cut, hf_check, make_contact_sheet, promote  # noqa: E402
from tools import alpha as alpha_tool, project_state as ps, render as render_tool, vendor_libs  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402
from tools import style_plates  # noqa: E402
from tools._budget import load_ledger  # noqa: E402
from tools._contract import Check, Result  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MIN_NODE = (22, 19, 0)


def parse_version(text: str) -> tuple[int, ...] | None:
    m = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?", text)
    return tuple(int(x or 0) for x in m.groups()) if m else None


def version_ge(a: tuple[int, ...], b: tuple[int, ...]) -> bool:
    return tuple(a) >= tuple(b)


def _cmd_version(cmd: list[str]) -> str | None:
    import subprocess
    if not shutil.which(cmd[0]) and not Path(cmd[0]).exists():
        return None
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    return (p.stdout or p.stderr).strip().splitlines()[0] if p.returncode == 0 else None


def check_fonts(root: Path) -> list[Check]:
    manifest = root / "media" / "fonts" / "fonts.json"
    if not manifest.exists():
        return [Check("fonts", "fail", None, "缺少 media/fonts/fonts.json")]
    out = []
    for f in json.loads(manifest.read_text(encoding="utf-8")).get("fonts", []):
        p = root / f["path"]
        if not p.exists():
            out.append(Check(f"font:{f['id']}", "fail", None, f"文件缺失 {f['path']}"))
            continue
        ok = hashlib.sha256(p.read_bytes()).hexdigest() == f.get("sha256")
        out.append(Check(f"font:{f['id']}", "pass" if ok else "fail", f.get("licenseName"),
                         "sha256 一致" if ok else "sha256 不一致"))
    return out


def doctor() -> Result:
    res = Result(tool="studio.doctor")
    node = _cmd_version(["node", "--version"])
    nv = parse_version(node or "")
    res.add_check(Check("node", "pass" if nv and version_ge(nv, MIN_NODE) else "fail", node, "需 ≥ 22.19"))
    for tool in ("ffmpeg", "ffprobe"):
        v = _cmd_version([tool, "-version"])
        res.add_check(Check(tool, "pass" if v else "fail", v))
    res.add_check(Check("python", "pass" if sys.version_info[:2] == (3, 11) else "fail", sys.version.split()[0]))

    locked = json.loads((ROOT / "package.json").read_text())["devDependencies"]["hyperframes"]
    hv = _cmd_version([str(_hf.HF_BIN), "--version"]) if _hf.HF_BIN.exists() else None
    res.add_check(Check("hyperframes", "pass" if hv == locked else "fail", hv, f"锁定 {locked}"))
    if hv:
        p = _hf.run(["doctor", "--json"], cwd=ROOT, timeout=300)
        try:
            d = json.loads(p.stdout)
            chrome = next((c for c in d.get("checks", []) if c.get("name") == "Chrome"), {})
            res.add_check(Check("chrome", "pass" if chrome.get("ok") else "fail", chrome.get("detail")))
        except json.JSONDecodeError:
            res.add_check(Check("chrome", "not-tested", None, "hyperframes doctor 输出无法解析"))
        t = _hf.run(["telemetry", "status"], cwd=ROOT, timeout=60)
        disabled = "disabled" in (t.stdout + t.stderr).lower()
        res.add_check(Check("hf-telemetry", "pass" if disabled else "fail", None, "须为 disabled"))

    rm_locked = json.loads((ROOT / "package.json").read_text())["devDependencies"].get("remotion")
    rm_pkg = ROOT / "node_modules" / "remotion" / "package.json"
    rm_v = json.loads(rm_pkg.read_text())["version"] if rm_pkg.is_file() else None
    res.add_check(Check("remotion", "pass" if rm_v and rm_v == rm_locked else "fail", rm_v, f"锁定 {rm_locked}"))
    try:
        res.add_check(Check("remotion-browser", "pass", str(_remotion.browser_executable()),
                            "本机 Chrome Headless Shell（禁止 Remotion 自动下载）"))
    except _remotion.BrowserMissing as exc:
        res.add_check(Check("remotion-browser", "fail", None, str(exc)))
    res.add_check(Check("align:funasr", "pass" if importlib.util.find_spec("funasr") else "not-tested",
                        None, "可选：中文字级对齐"))
    wx = ROOT / ".venv-whisperx" / "bin" / "python"
    res.add_check(Check("align:whisperx", "pass" if wx.exists() else "not-tested", None, "可选：独立环境"))
    try:  # S10：Agent 标准接口层（tools/mcp_server.py）
        import importlib.metadata as _md
        mv = _md.version("mcp")
    except Exception:  # noqa: BLE001
        mv = None
    res.add_check(Check("mcp", "pass" if mv == "2.3.0" else "not-tested", mv,
                        "可选：MCP 服务依赖，锁定 2.3.0（scripts/install/mcp.sh）"))
    res.add_check(Check("align:whisper-cli", "pass" if shutil.which("whisper-cli") else "not-tested",
                        None, "可选：hyperframes transcribe 依赖"))
    for c in check_fonts(ROOT):
        res.add_check(c)
    # S8-J4：本机重依赖工具（可选；缺失只提示，不影响 doctor 通过）
    from tools import _local_tools
    st = _local_tools.status()
    res.metrics["localTools"] = {k: {"version": v["version"], "installed": v["installed"]} for k, v in st.items()}
    for name, v in st.items():
        if not v["installed"]:
            res.add_issue("LOCAL_TOOL_MISSING", f"{name} 未安装（可选）：运行 {v['installer']}", severity="warning")
    res.nextAction = "环境就绪" if res.final_status() == "pass" else "按 fail/not-tested 项补齐环境"
    return res


def _read_proj(p: Path) -> dict[str, Any]:
    return json.loads((p / "project.json").read_text(encoding="utf-8"))


def init_project(
    project: str | Path,
    *,
    title: str,
    style_ref: str | None = None,
    tokens_rel: str | None = None,
    engine: str = "hyperframes",
    timing_driver: str = "speech",
    width: int = 1080,
    height: int = 1920,
    fps: int = 30,
    audio: str = "required",
    direct: bool = False,
    force: bool = False,
) -> Result:
    p = Path(project)
    res = Result(tool="studio.init")
    pj_path = p / "project.json"
    if pj_path.exists() and not force:
        res.add_issue("PROJECT_EXISTS", f"工程已存在: {pj_path}（传入 --force 才允许覆盖）", location=str(pj_path))
        return res

    for sub in ("inputs", "plan", "assets", "checks", "exports", "previews", "runs"):
        (p / sub).mkdir(parents=True, exist_ok=True)
    if not (p / "assets/assets.json").exists():
        (p / "assets/assets.json").write_text(json.dumps({"assets": []}, indent=2) + "\n", encoding="utf-8")

    cfg: dict[str, Any] = {
        "projectId": p.name,
        "title": title,
        "status": "created",
        "createdAt": date.today().isoformat(),
        "engine": engine,
        "timingDriver": timing_driver,
        "directMode": direct,
        "delivery": {"width": width, "height": height, "fps": fps, "audio": audio, "format": "mp4"},
        "permissions": {"network": False, "publicAssetSearch": False, "externalUpload": False, "paidGeneration": False},
        "budget": {"currency": "CNY", "maxExternalSpend": 0.0, "maxRetryPerTransientFailure": 1},
        "exports": [],
    }
    if direct:
        cfg["reviewNotice"] = "直出模式：全部强制门禁保留，待人工验收"
    workspace = p.resolve().parent.parent
    plate = style_plates.resolve(workspace, style_ref) if style_ref else None
    if plate:
        style_ref, folder = plate
        tokens_rel = tokens_rel or (folder / "tokens.json").relative_to(workspace).as_posix()
        style_plates.attach(p, folder, title)
        res.artifacts.extend(["style/plate.js", "style/preview.html", "style/design.md"])
    if style_ref:
        cfg["styleRef"] = style_ref
    if tokens_rel:
        cfg["tokensPath"] = tokens_rel

    pj_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts.append("project.json")
    spec = engine_registry.get(engine)
    if spec.scaffold:
        sres = spec.scaffold(p, cfg, ROOT)
        res.issues.extend(sres.issues)
        res.artifacts.extend(str(Path(a).relative_to(p)) if Path(a).is_relative_to(p) else a for a in sres.artifacts)
    res.metrics.update(projectId=p.name, engine=engine, timingDriver=timing_driver, directMode=direct)
    res.nextAction = "准备输入与 plan/storyboard.json 后执行 studio.py plan"
    return res


def status_project(project: str | Path) -> Result:
    p = Path(project)
    res = Result(tool="studio.status")
    if not (p / "project.json").is_file():
        res.add_issue("PROJECT_MISSING", f"缺少 {p / 'project.json'}", location=str(p))
        return res
    proj = _read_proj(p)
    cache = _cache.load_cache(p).get("steps", {})
    ledger = load_ledger(p)
    exports = proj.get("exports") or []
    res.metrics.update(
        projectId=proj.get("projectId", p.name),
        status=proj.get("status"),
        engine=proj.get("engine", "hyperframes"),
        timingDriver=proj.get("timingDriver", "speech"),
        directMode=bool(proj.get("directMode")),
        validCacheSteps=sorted(k for k, v in cache.items() if v.get("valid") is True),
        invalidCacheSteps=sorted(k for k, v in cache.items() if v.get("valid") is not True),
        budgetSpent=ledger.get("spent", 0.0),
        budgetLimit=ledger.get("maxExternalSpend", 0.0),
        latestExport=exports[-1]["version"] if exports else None,
    )
    res.nextAction = "只读状态汇总完毕"
    return res


def _settle_planned(p: Path, res: Result, *, timing_changed: bool) -> str | None:
    """plan 之后的状态处理（S11-T2.2，A7 卡点 K4）。

    项目已在 planned 之后时：时间文件没变就保持原状态；变了就先带说明进入 revising 再回到 planned，
    让下游装配与检查必须重做（旧的 checked 已不对应新时间）。返回给用户的下一步提示。
    """
    cur = _read_proj(p).get("status")
    if cur in ps.ORDER and cur != "approved" and ps.ORDER.index(cur) > ps.ORDER.index("planned"):
        if not timing_changed:
            res.metrics["statusHeld"] = cur
            return f"时间文件未变，项目保持 {cur}"
        side = ps.advance(p, "revising", note=f"plan 在 {cur} 之后重跑，时间文件已更新，须重新装配与检查")
        res.issues.extend(side.issues)
        if side.issues:
            return None
        res.metrics["statusRewound"] = {"from": cur, "to": "planned"}
        adv = ps.advance(p, "planned")
        res.issues.extend(adv.issues)
        return f"时间文件已更新，项目从 {cur} 回到 planned：接着重新 assemble → check"
    adv = ps.advance(p, "planned")
    res.issues.extend(adv.issues)
    return None


def plan_project(project: str | Path, *, rebase: bool = False, force: bool = False) -> Result:
    p = Path(project)
    res = Result(tool="studio.plan")
    pj_path = p / "project.json"
    sb_path = p / "plan" / "storyboard.json"
    if not pj_path.is_file() or not sb_path.is_file():
        res.add_issue("PLAN_INPUT_MISSING", "缺少 project.json 或 plan/storyboard.json", location=str(p))
        return res

    proj = _read_proj(p)
    driver = proj.get("timingDriver", "speech")
    inputs = [sb_path]
    if driver == "speech":
        for opt in (p / "plan/audio-timestamps.json", p / "inputs/script.txt"):
            if opt.is_file():
                inputs.append(opt)
    h = _cache.step_input_hash(
        files=inputs,
        params={
            "rebase": rebase,
            "driver": driver,
            "tokensPath": proj.get("tokensPath"),
            "fps": (proj.get("delivery") or {}).get("fps", 30),
        },
    )

    if not force and not rebase:
        hit, _ = _cache.is_hit(p, "emit_timing", h)
        if hit:
            res.metrics.update(cacheHit=True, step="emit_timing")
            res.nextAction = _settle_planned(p, res, timing_changed=False) or "命中 emit_timing 缓存，已确认 planned"
            return res

    if rebase:
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        ts_path = p / sb.get("timestampsRef", "plan/audio-timestamps.json")
        ts = json.loads(ts_path.read_text(encoding="utf-8"))
        new_sb, changes = emit_timing.rebase(sb, ts)
        sb_path.write_text(json.dumps(new_sb, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        res.metrics["rebaseChanges"] = changes

    et_res = emit_timing.emit(p)
    res.issues.extend(et_res.issues)
    res.artifacts.extend(et_res.artifacts)
    if any(i["severity"] == "blocking" for i in et_res.issues):
        res.nextAction = et_res.nextAction
        return res

    _cache.record_step(p, "emit_timing", h, [p / engine_registry.for_project(proj).timing_file])
    res.metrics.update(cacheHit=False, step="emit_timing")
    res.nextAction = _settle_planned(p, res, timing_changed=True) or "准备资产后执行 assemble"
    return res


def _storyboard_uses_recipes(p: Path) -> bool:
    try:
        sb = json.loads((p / "plan" / "storyboard.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return any(sc.get("recipeRef") or any(sh.get("recipeRef") for sh in sc.get("shots") or [])
               for sc in sb.get("scenes") or [] if isinstance(sc, dict))


def assemble_cmd(project: str | Path, *, root: str | Path = ROOT, direct: bool = False) -> Result:
    p = Path(project)
    spec = engine_registry.for_project(_read_proj(p))
    if not spec.assemble and not spec.supports.get("assemble", True) and not _storyboard_uses_recipes(p):
        # 导演直写等工程且分镜里一个模板都没用：画面由 Agent 手写，没有可装配的内容
        # （硬装配会改写 composition/ 下被引用的 tokens 等文件）；分镜里用了模板的照常装配
        ares = Result(tool="studio.assemble")
        ares.metrics["skipped"] = f"{spec.label}不需要按模板装配"
        adv = ps.advance(p, "implemented")
        if any(i["code"] == "STATE_BACKWARD" for i in adv.issues):
            ares.metrics["statusHeld"] = _read_proj(p).get("status")
        else:
            ares.issues.extend(adv.issues)
        ares.nextAction = "这类工程的画面由 Agent 直接写，跳过装配；接着 preview / check"
        return ares
    if spec.assemble:
        ares = spec.assemble(p, Path(root))
    else:
        ares = assemble_tool.assemble_project(p, root=root, direct=direct)
    if any(i["severity"] == "blocking" for i in ares.issues):
        return ares
    adv = ps.advance(p, "implemented")
    ares.issues.extend(adv.issues)
    return ares


def preview_project(project: str | Path) -> Result:
    p = Path(project)
    res = Result(tool="studio.preview")
    proj = _read_proj(p)
    snap_dir = p / "checks" / "snapshots"
    snap_dir.mkdir(parents=True, exist_ok=True)
    spec = engine_registry.for_project(proj)
    cur_fp = spec.fingerprint(p)
    fp_file = snap_dir / ".fingerprint"
    existing_snaps = [x for x in snap_dir.iterdir() if x.is_file() and not x.name.startswith(".") and x.stat().st_size > 0]
    stale = bool(existing_snaps) and fp_file.is_file() and not spec.matches_fingerprint(p, fp_file.read_text(encoding="utf-8").strip())
    if stale:
        for old_f in existing_snaps:
            old_f.unlink(missing_ok=True)
        existing_snaps = []

    if not existing_snaps:
        made = spec.make_snapshots(p, snap_dir, res)
        if made is None:
            res.add_issue("PREVIEW_SNAPSHOTS_EMPTY", "checks/snapshots/ 为空，须生成预览快照后重试", location=str(snap_dir))
            return res
        if not made:
            return res
        fp_file.write_text(cur_fp, encoding="utf-8")
    elif not fp_file.is_file():
        fp_file.write_text(cur_fp, encoding="utf-8")
    adv = ps.advance(p, "previewed")
    res.issues.extend(adv.issues)
    res.nextAction = "执行 studio.py check"
    return res


def libs_asset_root(p: Path, proj: dict) -> Path | None:
    """HTML 引擎的资产根：hyperframes 为 composition/，html-director 为项目根；remotion 直接 import，返回 None。"""
    eng = engine_registry.for_project(proj).id
    return {"hyperframes": p / "composition", "html-director": p}.get(eng)


def libs_project(project: str | Path) -> Result:
    """S8-J3：把 project.json 声明的 vendorLibs 从锁定的 node_modules 复制到 assets/vendor/，生成 import map。"""
    res = Result(tool="studio.libs")
    p = Path(project)
    if not (p / "project.json").is_file():
        res.add_issue("PROJECT_MISSING", "缺少 project.json", location=str(p))
        return res
    proj = _read_proj(p)
    names = proj.get("vendorLibs") or []
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        res.add_issue("VENDOR_LIBS_INVALID", "project.json 的 vendorLibs 必须是字符串数组", location=str(p / "project.json"))
        return res
    root = libs_asset_root(p, proj)
    if root is None:
        res.metrics["note"] = "remotion 项目直接 import npm 包（已锁版本），无需复制"
        res.metrics["available"] = sorted(vendor_libs.LIBS)
        return res
    if not names:
        res.metrics["note"] = "未声明 vendorLibs，无需复制"
        res.metrics["available"] = sorted(vendor_libs.LIBS)
        return res
    try:
        want = vendor_libs.install(names, root)
    except vendor_libs.UnknownLib as exc:
        res.add_issue("VENDOR_LIB_UNKNOWN", f"未知的库 {exc}；可用：{', '.join(sorted(vendor_libs.LIBS))}",
                      location=str(p / "project.json"))
        return res
    except FileNotFoundError as exc:
        res.add_issue("VENDOR_LIB_SOURCE_MISSING", str(exc), location="node_modules")
        return res
    res.metrics.update(libs={k: v["version"] for k, v in want["libs"].items()},
                       importmapTag=vendor_libs.importmap_tag(names))
    res.artifacts += [str((root / "assets/vendor/importmap.json").relative_to(p)),
                      str((root / "assets/vendor/vendor-libs.json").relative_to(p))]
    res.nextAction = "把 metrics.importmapTag 放进页面 <head>（在任何 type=module 脚本之前），再 import 这些库"
    return res


def check_project(project: str | Path, *, root: str | Path = ROOT) -> Result:
    p = Path(project)
    res = Result(tool="studio.check")
    proj = _read_proj(p)
    if not engine_registry.for_project(proj).check(p, proj, Path(root), res):
        return res
    if alpha_tool.is_alpha(proj) and not alpha_tool.probe_project(p, proj, res):  # S12-R1.3
        res.nextAction = "修复 checks/alpha-probe.json 指出的问题后重跑 check"
        return res

    cur = proj.get("status")
    if cur in ps.ORDER and ps.ORDER.index(cur) > ps.ORDER.index("checked"):
        # 已出片 / 待验收 / 已批准的项目重新检查：只更新检查结果，不把状态往回拨（否则主线倒退被拒，检查本身也算失败）
        res.metrics["statusHeld"] = cur
        res.nextAction = f"检查完成，项目保持 {cur}"
        return res
    adv = ps.advance(p, "checked")
    res.issues.extend(adv.issues)
    res.nextAction = "执行 studio.py render"
    return res


def rebuild_project(project: str | Path, *, reason: str = "工作台重新生成视频", root: str | Path = ROOT) -> Result:
    """按当前状态补齐剩下的步骤并出新版本（工作台「生成视频」）：checked 直接渲染；已出片 / 待验收先进 revising，
    再装配（引擎需要时）→ 预览 → 检查 → 渲染。已批准的项目不改；还没排好时间的项目先 plan。"""
    p = Path(project)
    res = Result(tool="studio.rebuild")
    if not (p / "project.json").is_file():
        res.add_issue("PROJECT_MISSING", f"缺少 {p / 'project.json'}", location=str(p))
        return res
    cur = _read_proj(p).get("status", "created")
    res.metrics.update(fromStatus=cur, executedSteps=[])
    if cur == "approved":
        res.add_issue("PROJECT_APPROVED", "已验收的视频不能再改：先在作品管理里复制一份再改", location=str(p))
        res.nextAction = "用 project.clone 复制后再改"
        return res
    if cur in ("created", "preflight", "timing_ready"):
        res.add_issue("NOT_PLANNED", "这个视频还没排好时间，先「重新排时间」或让 Agent 做首版", location=str(p))
        res.nextAction = "先 plan"
        return res
    if cur in ("rendered", "awaiting_review", "needs_review", "failed", "blocked"):
        adv = ps.advance(p, "revising", note=reason)
        res.issues.extend(adv.issues)
        if adv.issues:
            return res
    if _read_proj(p).get("status") != "checked":
        for name, step in (("assemble", lambda: assemble_cmd(p, root=root)),
                           ("preview", lambda: preview_project(p)),
                           ("check", lambda: check_project(p, root=root))):
            st = _read_proj(p).get("status")
            if name == "assemble" and st not in ("planned", "assets_ready", "revising"):
                continue
            if name == "preview" and st not in ("implemented", "revising"):
                continue
            r = step()
            res.metrics["executedSteps"].append(name)
            res.issues.extend(r.issues)
            res.artifacts.extend(r.artifacts)
            if r.status in ("blocked", "fail") or any(i["severity"] == "blocking" for i in r.issues):
                res.nextAction = r.nextAction or f"{name} 未通过，修正后再生成"
                return res
    r_rnd = render_project(p, changes=reason)
    res.metrics["executedSteps"].append("render")
    res.issues.extend(r_rnd.issues)
    res.artifacts.extend(r_rnd.artifacts)
    res.metrics["finalStatus"] = _read_proj(p).get("status")
    res.nextAction = r_rnd.nextAction
    return res


def render_project(project: str | Path, *, changes: str | None = None, quality: str = "delivery") -> Result:
    p = Path(project)
    rres = render_tool.render(p, changes=changes, quality=quality)
    if rres.status in ("blocked", "fail") or any(i["severity"] == "blocking" for i in rres.issues):
        return rres

    return finish_render(p, rres)


def finish_render(p: Path, rres: Result, *, edit_board=None, frames=None) -> Result:
    proj = _read_proj(p)
    latest = proj["exports"][-1]
    video = p / latest["path"]
    expect = check_output.expect_from_project(p) if frames is None else {**proj["delivery"], "frames": frames, "audio": proj["delivery"].get("audio", "required")}
    if edit_board:
        from tools import edit
        expect = check_output.edit_expectation(proj["delivery"], edit.get(p))
    co_res = check_output.inspect(video, expect)
    if latest.get("alphaMaster"):  # S12-R2.3：母版终检 + 三底联系表
        for c in alpha_tool.inspect_master(p / latest["alphaMaster"]["path"], video, expect,
                                           p / "checks" / f"alpha-sheet-{latest['version']}.png"):
            co_res.add_check(c)
        rres.artifacts.append(f"checks/alpha-sheet-{latest['version']}.png")
    out_json = p / "checks" / "output.json"
    out_json.parent.mkdir(parents=True, exist_ok=True)
    sb_path = edit_board or p / "plan" / "storyboard.json"
    cs_res = None
    if sb_path.is_file():
        cs_res = make_contact_sheet.make(video, sb_path, p / "previews/contact-sheet.png")
        rres.issues.extend(cs_res.issues)
        rres.artifacts.extend(["previews/contact-sheet.png"])

    # Publish a version-bound report only after the contact sheet completes.
    from tools._atomic import write_json
    if latest.get("versionedOutputCheck") and cs_res is not None and not cs_res.issues:
        co_res.metrics["exportVersion"] = latest["version"]
    co_dict = co_res.to_dict()
    write_json(out_json, co_dict)
    rres.artifacts.append("checks/output.json")
    _cache.record_step(p, "output_check", latest["sha256"], [out_json])

    adv = ps.advance(p, "awaiting_review", note="直出模式：待人工验收" if proj.get("directMode") else None)
    rres.issues.extend(adv.issues)
    rres.metrics["outputStatus"] = co_dict["status"]
    if proj.get("directMode"):
        rres.metrics["reviewNotice"] = "待人工验收"
    rres.nextAction = "进入 awaiting_review（直出待人工验收）" if proj.get("directMode") else "进入 awaiting_review，待独立复核与用户验收"
    return rres


def resume_project(project: str | Path, *, execute: bool = False, root: str | Path = ROOT) -> Result:
    """只靠工程目录与 runs/ 恢复上下文；可选 execute=True 顺序接续剩余步骤。"""
    p = Path(project)
    res = Result(tool="studio.resume")
    if not (p / "project.json").is_file():
        res.add_issue("PROJECT_MISSING", f"缺少 {p / 'project.json'}", location=str(p))
        return res

    proj = _read_proj(p)
    cache = _cache.load_cache(p).get("steps", {})
    reusable = sorted(k for k, v in cache.items() if v.get("valid") is True)
    cur = proj.get("status", "created")
    res.metrics.update(resumedFromStatus=cur, reusableCacheSteps=reusable, executedSteps=[])

    if not execute:
        res.nextAction = f"当前状态 {cur}，传入 --execute 将从断点继续"
        return res

    # 按状态机位置顺序执行缺失步骤（遇到 blocking/blocked 即停机保护现场）
    if cur in ("created", "preflight", "timing_ready", "revising"):
        r_plan = plan_project(p)
        res.metrics["executedSteps"].append("plan")
        res.issues.extend(r_plan.issues)
        if any(i["severity"] == "blocking" for i in r_plan.issues):
            res.status = "blocked"
            return res

    # 检查资产门禁
    proj = _read_proj(p)
    miss_assets = ps._gate(p, "assets_ready", proj)
    if miss_assets:
        for prob in miss_assets:
            code, msg = prob.split(":", 1)
            res.add_issue(code, msg, location=str(p))
        res.status = "blocked"
        res.nextAction = "补齐缺失或未授权素材后再 resume"
        return res

    proj = _read_proj(p)
    if proj.get("status") in ("created", "preflight", "timing_ready", "planned", "assets_ready", "revising"):
        r_asm = assemble_cmd(p, root=root)
        res.metrics["executedSteps"].append("assemble")
        res.issues.extend(r_asm.issues)
        if any(i["severity"] == "blocking" for i in r_asm.issues):
            res.status = "fail"
            return res

    proj = _read_proj(p)
    if proj.get("status") in ("implemented", "revising"):
        r_prev = preview_project(p)
        res.metrics["executedSteps"].append("preview")
        res.issues.extend(r_prev.issues)
        if any(i["severity"] == "blocking" for i in r_prev.issues):
            res.status = "fail"
            return res

    proj = _read_proj(p)
    if proj.get("status") in ("previewed", "revising"):
        r_chk = check_project(p, root=root)
        res.metrics["executedSteps"].append("check")
        res.issues.extend(r_chk.issues)
        if any(i["severity"] == "blocking" for i in r_chk.issues):
            res.status = "fail"
            return res

    proj = _read_proj(p)
    if proj.get("status") in ("checked",):
        r_rnd = render_project(p)
        res.metrics["executedSteps"].append("render")
        res.issues.extend(r_rnd.issues)
        if r_rnd.status in ("blocked", "fail") or any(i["severity"] == "blocking" for i in r_rnd.issues):
            res.status = r_rnd.status or "fail"
            return res

    res.metrics["finalStatus"] = _read_proj(p).get("status")
    res.nextAction = "已接续至待审核状态"
    return res


def revise_project(
    project: str | Path,
    *,
    change_kind: str,
    scene_id: str | None = None,
    shot_id: str | None = None,
    asset_id: str | None = None,
    reason: str = "局部修订",
    execute: bool = False,
    root: str | Path = ROOT,
) -> Result:
    """局部修订入口：按依赖矩阵失效下游缓存、保留上游音轨与未改场景，可选直接重跑失效步。"""
    p = Path(project)
    res = Result(tool="studio.revise")
    sb_path = p / "plan" / "storyboard.json"
    sb = json.loads(sb_path.read_text(encoding="utf-8")) if sb_path.is_file() else {}
    if change_kind in ("scene_text", "shot_asset"):
        scene_ids = [sc.get("sceneId") for sc in sb.get("scenes") or [] if isinstance(sc, dict)]
        if not scene_id:
            res.add_issue("REVISE_SCENE_REQUIRED", f"{change_kind} 修订须指明 sceneId（现有：{', '.join(map(str, scene_ids)) or '无'}）")
        elif scene_id not in scene_ids:
            res.add_issue("SCENE_NOT_FOUND", f"分镜中没有 {scene_id}（现有：{', '.join(map(str, scene_ids)) or '无'}）")
        if res.issues:
            res.status = "blocked"
            return res
    plan = _cache.compute_invalidation(
        change_kind, scene_id=scene_id, shot_id=shot_id, asset_id=asset_id, storyboard=sb
    )
    actually_inv = _cache.invalidate_steps(p, plan["invalidatedSteps"])

    # 切入 revising 旁路状态保留审计轨迹（快照新鲜度由 preview_project 基于 .fingerprint 自动识别）
    adv = ps.advance(p, "revising", note=reason)
    res.issues.extend(adv.issues)
    res.metrics.update(**plan, invalidatedCacheEntries=actually_inv, executedSteps=[])

    if execute and not any(i["severity"] == "blocking" for i in res.issues):
        proj = _read_proj(p)
        miss_assets = ps._gate(p, "assets_ready", proj)
        if miss_assets:
            for prob in miss_assets:
                code, msg = prob.split(":", 1)
                res.add_issue(code, msg, location=str(p))
            res.status = "blocked"
            return res
        # 仅当 emit_timing 也被失效时才重新 plan，否则保护上游对齐并从 assemble 继续
        if "emit_timing" in plan["invalidatedSteps"]:
            rp = plan_project(p, force=True)
            res.metrics["executedSteps"].append("plan")
            res.issues.extend(rp.issues)
        r_asm = assemble_cmd(p, root=root)  # 不需要装配的引擎会自行跳过
        res.metrics["executedSteps"].append("assemble")
        res.issues.extend(r_asm.issues)
        if not any(i["severity"] == "blocking" for i in res.issues):
            r_prev = preview_project(p)
            res.metrics["executedSteps"].append("preview")
            res.issues.extend(r_prev.issues)
        if not any(i["severity"] == "blocking" for i in res.issues):
            r_chk = check_project(p, root=root)
            res.metrics["executedSteps"].append("check")
            res.issues.extend(r_chk.issues)
        if not any(i["severity"] == "blocking" for i in res.issues):
            r_rnd = render_project(p, changes=reason)
            res.metrics["executedSteps"].append("render")
            res.issues.extend(r_rnd.issues)

    res.nextAction = "局部修订完成（历史导出已保留）"
    return res


def _resolve_root_and_pid(project: str | Path, root: str | Path | None = None) -> tuple[Path, str, Path]:
    p = Path(project)
    if root is not None:
        root_p = Path(root).resolve()
        pid = p.name if (p.parent.name == "projects" or "/" in str(project) or "\\" in str(project)) else str(project)
        return root_p, pid, root_p / "projects" / pid
    p_abs = p.resolve() if p.exists() else (ROOT / p).resolve()
    if p_abs.is_dir() and p_abs.parent.name == "projects":
        return p_abs.parent.parent, p_abs.name, p_abs
    if (ROOT / "projects" / str(project)).is_dir():
        return ROOT, str(project), ROOT / "projects" / str(project)
    if p.parent.name == "projects":
        return p_abs.parent.parent, p_abs.name, p_abs
    return ROOT, p.name, ROOT / "projects" / p.name


def draft_storyboard_cmd(
    project: str | Path,
    *,
    root: str | Path | None = None,
    max_scenes: int = 6,
    overwrite: bool = False,
    prefer_recipes: list[str] | None = None,
    write: bool = True,
) -> Result:
    """由脚本文案草拟分镜（plan/storyboard.json）并返回统一契约 Result。"""
    root_p, pid, proj_dir = _resolve_root_and_pid(project, root)
    res = Result(tool="studio.draft_storyboard")
    try:
        out = first_cut.draft_storyboard_from_script(
            root_p,
            pid,
            max_scenes=max_scenes,
            overwrite=overwrite,
            prefer_recipes=prefer_recipes,
            write=write,
        )
    except first_cut.FirstCutError as exc:
        res.status = "blocked" if exc.status in (404, 409) else "fail"
        res.add_issue(exc.code, exc.message, location=str(proj_dir))
        res.nextAction = "确认项目存在并按需传入 --overwrite 后重试"
        return res

    if write:
        res.artifacts.append("plan/storyboard.json")
    for warn in out.get("warnings") or []:
        res.add_issue("DRAFT_WARNING", warn, severity="warning", location="plan/storyboard.json")
    res.add_check(
        Check(
            "draft_storyboard",
            "pass",
            {"sceneCount": out["sceneCount"], "shotCount": out["shotCount"], "totalFrames": out["totalFrames"]},
            "分镜草拟完成",
        )
    )
    res.metrics.update(
        projectId=out["projectId"],
        written=out["written"],
        sceneCount=out["sceneCount"],
        shotCount=out["shotCount"],
        totalFrames=out["totalFrames"],
        usedAudioTimestamps=out["usedAudioTimestamps"],
    )
    res.nextAction = "执行 studio.py plan" if write else "dry-run 预览完毕，去掉 --dry-run 可落盘"
    return res


def first_cut_cmd(
    project: str | Path,
    *,
    root: str | Path | None = None,
    auto_tts: bool = False,
    align_engine: str = "funasr",
    auto_draft: bool = False,
    overwrite_storyboard: bool = False,
    stop_after: str = "render",
    changes: str = "S6-W2 首版自动出片",
) -> Result:
    """一键从脚本串联首版出片流水线（AT-10 独立 CLI 入口）。"""
    root_p, pid, _ = _resolve_root_and_pid(project, root)
    return first_cut.run_first_cut(
        root_p,
        pid,
        auto_tts=auto_tts,
        align_engine=align_engine,
        auto_draft=auto_draft,
        overwrite_storyboard=overwrite_storyboard,
        stop_after=stop_after,
        changes=changes,
    )


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("doctor", help="环境与工具链自检")

    p_init = sub.add_parser("init", help="初始化新视频工程")
    p_init.add_argument("--project", required=True)
    p_init.add_argument("--title", required=True)
    p_init.add_argument("--style")
    p_init.add_argument("--tokens")
    p_init.add_argument("--engine", default=engine_registry.DEFAULT, choices=engine_registry.ids())
    p_init.add_argument("--driver", default="speech")
    p_init.add_argument("--width", type=int, default=1080)
    p_init.add_argument("--height", type=int, default=1920)
    p_init.add_argument("--fps", type=int, default=30)
    p_init.add_argument("--audio", default="required", choices=["required", "optional", "none"])
    p_init.add_argument("--direct", action="store_true")
    p_init.add_argument("--force", action="store_true")

    for name in ("status", "preview", "check"):
        sp = sub.add_parser(name, help=f"执行 {name}")
        sp.add_argument("--project", required=True)
    sub.add_parser("libs", help="按 project.json 的 vendorLibs 复制锁版本动效库到 assets/vendor/（S8）").add_argument(
        "--project", required=True)

    p_plan = sub.add_parser("plan", help="时间轴规划与 emit_timing（含缓存命中）")
    p_plan.add_argument("--project", required=True)
    p_plan.add_argument("--rebase", action="store_true")
    p_plan.add_argument("--force", action="store_true")

    p_asm = sub.add_parser("assemble", help="配方参数装配与源映射校验")
    p_asm.add_argument("--project", required=True)
    p_asm.add_argument("--direct", action="store_true")

    p_rnd = sub.add_parser("render", help="门禁渲染与自动终检")
    p_rnd.add_argument("--project", required=True)
    p_rnd.add_argument("--changes")
    p_rnd.add_argument("--quality", default="delivery")

    p_reb = sub.add_parser("rebuild", help="按当前状态补齐步骤并出新版本（工作台「生成视频」）")
    p_reb.add_argument("--project", required=True)
    p_reb.add_argument("--reason", default="工作台重新生成视频")

    p_res = sub.add_parser("resume", help="读取工程断点并可选接续执行")
    p_res.add_argument("--project", required=True)
    p_res.add_argument("--execute", action="store_true")

    p_rev = sub.add_parser("revise", help="局部修订并传播缓存失效")
    p_rev.add_argument("--project", required=True)
    p_rev.add_argument("--kind", required=True, choices=["scene_text", "shot_asset", "duration_or_audio", "style_tokens"])
    p_rev.add_argument("--scene")
    p_rev.add_argument("--shot")
    p_rev.add_argument("--asset")
    p_rev.add_argument("--reason", default="局部修订")
    p_rev.add_argument("--execute", action="store_true")

    p_compat = sub.add_parser("compat", help="校验配方对目标风格的兼容性 (AT-11)")
    p_compat.add_argument("--recipe", required=True)
    p_compat.add_argument("--style", required=True)

    p_mix = sub.add_parser("mix", help="评估多参考借用规则冲突 (AT-30)")
    p_mix.add_argument("--primary", required=True)
    p_mix.add_argument("--borrow", required=True)
    p_mix.add_argument("--aspect", required=True, choices=list(promote.MIX_ASPECTS))

    p_tri = sub.add_parser("triage", help="按六类归因汇总审片批注 (PRD §14.1)")
    p_tri.add_argument("--project")

    p_prom = sub.add_parser("promote-style", help="晋升候选风格为不可变正式版 (AT-12)")
    p_prom.add_argument("--style-id", required=True)
    p_prom.add_argument("--from-candidate", required=True)
    p_prom.add_argument("--to-version", required=True)
    p_prom.add_argument("--approver", required=True)
    p_prom.add_argument("--reason", default="")
    p_prom.add_argument("--evidence-base", default=None)

    p_del = sub.add_parser("deliver", help="导出五类正式交付物与 ZIP 归档 (PRD §12.3 / W3)")
    p_del.add_argument("--project", required=True)
    p_del.add_argument("--version", default=None)
    p_del.add_argument("--full-backup", action="store_true")
    p_del.add_argument("--allow-draft", action="store_true")

    p_ds = sub.add_parser("draft-storyboard", help="由脚本与时间戳草拟 plan/storyboard.json (S6-W2)")
    p_ds.add_argument("--project", required=True)
    p_ds.add_argument("--root", default=None)
    p_ds.add_argument("--max-scenes", type=int, default=6)
    p_ds.add_argument("--overwrite", action="store_true")
    p_ds.add_argument("--prefer-recipe", action="append", dest="prefer_recipes", default=None)
    p_ds.add_argument("--dry-run", action="store_true")

    p_fc = sub.add_parser("first-cut", help="从脚本到首版一键自动出片 (S6-W2 / AT-10)")
    p_fc.add_argument("--project", required=True)
    p_fc.add_argument("--root", default=None)
    p_fc.add_argument("--auto-tts", action="store_true")
    p_fc.add_argument("--align-engine", default="funasr", choices=["funasr", "whisperx", "hf-transcribe"])
    p_fc.add_argument("--auto-draft", action="store_true")
    p_fc.add_argument("--overwrite-storyboard", action="store_true")
    p_fc.add_argument("--stop-after", default="render", choices=list(first_cut.VALID_STOP_AFTER))
    p_fc.add_argument("--changes", default="S6-W2 首版自动出片")

    a = ap.parse_args(argv)
    if a.cmd == "doctor":
        return doctor().emit()
    if a.cmd == "init":
        return init_project(
            a.project, title=a.title, style_ref=a.style, tokens_rel=a.tokens,
            engine=a.engine, timing_driver=a.driver, width=a.width, height=a.height,
            fps=a.fps, audio=a.audio, direct=a.direct, force=a.force,
        ).emit(a.project)
    if a.cmd == "status":
        return status_project(a.project).emit()
    if a.cmd == "plan":
        return plan_project(a.project, rebase=a.rebase, force=a.force).emit(a.project)
    if a.cmd == "assemble":
        return assemble_cmd(a.project, direct=a.direct).emit(a.project)
    if a.cmd == "preview":
        return preview_project(a.project).emit(a.project)
    if a.cmd == "check":
        return check_project(a.project).emit(a.project)
    if a.cmd == "libs":
        return libs_project(a.project).emit(a.project)
    if a.cmd == "render":
        return render_project(a.project, changes=a.changes, quality=a.quality).emit(a.project)
    if a.cmd == "rebuild":
        return rebuild_project(a.project, reason=a.reason).emit(a.project)
    if a.cmd == "resume":
        return resume_project(a.project, execute=a.execute).emit(a.project)
    if a.cmd == "revise":
        return revise_project(
            a.project, change_kind=a.kind, scene_id=a.scene, shot_id=a.shot,
            asset_id=a.asset, reason=a.reason, execute=a.execute,
        ).emit(a.project)
    if a.cmd == "compat":
        return promote.check_recipe_compatibility(ROOT, a.recipe, a.style).emit()
    if a.cmd == "mix":
        return promote.check_multi_reference_mix(ROOT, a.primary, a.borrow, a.aspect).emit()
    if a.cmd == "triage":
        print(json.dumps(promote.triage_feedback(ROOT, a.project), ensure_ascii=False, indent=2))
        return 0
    if a.cmd == "promote-style":
        return promote.promote_style_version(
            ROOT, a.style_id, from_candidate=a.from_candidate, to_version=a.to_version,
            approver=a.approver, reason=a.reason, evidence_base=a.evidence_base,
        ).emit()
    if a.cmd == "deliver":
        return deliver_tool.build_delivery_bundle(
            a.project, root=ROOT, version=a.version, allow_draft=a.allow_draft, full_backup=a.full_backup
        ).emit(a.project)
    if a.cmd == "draft-storyboard":
        _, _, proj_dir = _resolve_root_and_pid(a.project, a.root)
        return draft_storyboard_cmd(
            a.project,
            root=a.root,
            max_scenes=a.max_scenes,
            overwrite=a.overwrite,
            prefer_recipes=a.prefer_recipes,
            write=not a.dry_run,
        ).emit(proj_dir if proj_dir.is_dir() else None)
    if a.cmd == "first-cut":
        _, _, proj_dir = _resolve_root_and_pid(a.project, a.root)
        return first_cut_cmd(
            a.project,
            root=a.root,
            auto_tts=a.auto_tts,
            align_engine=a.align_engine,
            auto_draft=a.auto_draft,
            overwrite_storyboard=a.overwrite_storyboard,
            stop_after=a.stop_after,
            changes=a.changes,
        ).emit(proj_dir if proj_dir.is_dir() else None)
    return 2


if __name__ == "__main__":
    sys.exit(main())
