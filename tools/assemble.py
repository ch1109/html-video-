#!/usr/bin/env python3
"""参数化场景配方装配与混合包装源映射校验（S3-T3，R4.2 / R5.1 / AT-17 / AT-19）。

- R1/R2 场景按 `scenes/<SCN-id>/manifest.json` 校验 params 并装配至 `<project>/composition/`，绝不修改共享配方源码；
- 对使用 `sourceMapping[]` / `assetEdits[]` 的混装镜头校验授权、源帧不越界、audio 策略与主体保护区；
- 为每个 Scene 与整体装配记录输入指纹缓存（`runs/cache-index.json`）。
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _cache, _recipe, asset_licenses, promote  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools.compile_tokens import build as build_tokens  # noqa: E402
from tools.emit_timing import read_timing  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
VALID_DISPLAY_MODES = {"talk", "talk-text", "talk-media", "broll", "evidence", "motion"}
VALID_AUDIO_POLICIES = {"mute", "keep", "mix"}



AUDIO_EXTS = (".wav", ".mp3", ".m4a", ".aac", ".aiff")



_PLACEHOLDER_VALUES = frozenset({"〔待填〕", "待填"})  # 与 first_cut.PLACEHOLDER 一致（S11-T2.1）


def _placeholder_paths(value: Any, path: str) -> list[str]:
    if isinstance(value, str):
        return [path] if value in _PLACEHOLDER_VALUES else []
    if isinstance(value, dict):
        return [p for k, v in value.items() for p in _placeholder_paths(v, f"{path}.{k}")]
    if isinstance(value, list):
        return [p for k, v in enumerate(value) for p in _placeholder_paths(v, f"{path}[{k}]")]
    return []

def project_audio_candidates(proj_p: Path, proj: dict, *extra_mix: Path) -> list[Path]:
    """音轨候选（按优先级）：project.json 显式 audio.mix/voice → 引擎内 mix（extra_mix）→ assets/audio/mix.wav
    → 真实上传 inputs/voice.* → 占位 inputs/voice-tts.*。调用方取第一个存在的文件。"""
    cands: list[Path] = []
    proj_audio = proj.get("audio") or {}
    for k in ("mix", "voice"):
        rel_a = proj_audio.get(k)
        if isinstance(rel_a, str) and rel_a.strip():
            cands.append(proj_p / rel_a.strip())
    cands.extend(extra_mix)
    cands.append(proj_p / "assets" / "audio" / "mix.wav")
    inputs_dir = proj_p / "inputs"
    if inputs_dir.is_dir():
        cands.extend(p for p in sorted(inputs_dir.glob("voice*"))
                     if p.is_file() and not p.stem.startswith("voice-tts") and p.suffix.lower() in AUDIO_EXTS)
        cands.extend(p for p in sorted(inputs_dir.glob("voice-tts*")) if p.is_file() and p.suffix.lower() in AUDIO_EXTS)
    return cands

def _find_gsap_js(root_p: Path) -> Path | None:
    """定位本地可用的离线 GSAP 运行时脚本。"""
    for cand in (
        root_p / "node_modules" / "gsap" / "dist" / "gsap.min.js",
        root_p / "projects" / "PROJECT-S0-SMOKE" / "composition" / "assets" / "vendor" / "gsap-3.15.0.min.js",
        root_p / "projects" / "PROJECT-S2-MIG-1" / "composition" / "assets" / "vendor" / "gsap-3.15.0.min.js",
    ):
        if cand.is_file():
            return cand
    return None


def _scope_recipe_html(html: str, sc_id: str, width: int, height: int) -> str:
    """为同一项目内多 Scene 复用的配方 HTML 隔离 DOM ID 与 timeline 作用域，不改动配方源码。"""
    prefix = sc_id.lower()
    inner_id = f"{prefix}-sc"
    out = html
    out = re.sub(r'data-composition-id=["\']sc01["\']', f'data-composition-id="{sc_id}"', out)
    out = re.sub(r'data-width=["\']\d+["\']', f'data-width="{width}"', out)
    out = re.sub(r'data-height=["\']\d+["\']', f'data-height="{height}"', out)
    out = re.sub(r'id=(["\'])sc01\1', f'id="{inner_id}"', out)
    out = re.sub(r'#sc01\b', f'#{inner_id}', out)
    out = re.sub(r'getElementById\((["\'])sc01\1\)', f'getElementById("{inner_id}")', out)
    out = re.sub(r'window\.__timelines\[(["\'])sc01\1\]', f'window.__timelines[{sc_id!r}]', out)
    out = out.replace("|| \"sc01\"", f"|| {sc_id!r}").replace("|| 'sc01'", f"|| {sc_id!r}")
    out = out.replace('if (cid !== "sc01")', f"if (cid !== {sc_id!r})")
    # 修复硬编码读取 .SC01 / ["SC01"] 参数导致的跨场景串台
    out = re.sub(r"window\.RECIPE_PARAMS\.SC01\b", f"window.RECIPE_PARAMS[{sc_id!r}]", out)
    out = re.sub(r"""window\.RECIPE_PARAMS\[(["'])SC01\1\]""", f"window.RECIPE_PARAMS[{sc_id!r}]", out)
    # 兼容仅读取全局 window.RECIPE_PARAMS 的旧版单场景配方
    if "raw[cid]" not in out and "window.RECIPE_PARAMS" in out:
        out = out.replace(
            "window.RECIPE_PARAMS || {}",
            f"((window.RECIPE_PARAMS && window.RECIPE_PARAMS[{sc_id!r}]) || window.RECIPE_PARAMS || {{}})",
        )
    out = re.sub(r'(?<=id=["\'])(scn-[A-Za-z0-9_-]+)', rf'{prefix}-\1', out)
    out = re.sub(r'#(scn-[A-Za-z0-9_-]+)', rf'#{prefix}-\1', out)
    out = re.sub(r'(?<=getElementById\(["\'])(scn-[A-Za-z0-9_-]+)', rf'{prefix}-\1', out)
    return out


def _sync_scene_media_assets(item: dict[str, Any], proj_p: Path, root_p: Path, comp: Path) -> None:
    """将配方参数引用的相对素材文件或帧序列目录同步进 composition/，确保 HyperFrames 离线可访问。"""
    params = item.get("params") or {}
    for key in ("mediaAsset", "mediaSrc"):
        val = params.get(key)
        if isinstance(val, str) and val.strip():
            rel = Path(val.strip())
            cand = proj_p / rel if (proj_p / rel).is_file() else (root_p / rel)
            if cand.is_file():
                dst = comp / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                if not dst.exists() or cand.stat().st_mtime > dst.stat().st_mtime:
                    shutil.copy2(cand, dst)
    frame_prefix = params.get("framePrefix")
    if isinstance(frame_prefix, str) and frame_prefix.strip():
        rel_dir = Path(frame_prefix.strip()).parent
        src_dir = proj_p / rel_dir if (proj_p / rel_dir).is_dir() else (root_p / rel_dir)
        if src_dir.is_dir() and rel_dir != Path("."):
            dst_dir = comp / rel_dir
            dst_dir.mkdir(parents=True, exist_ok=True)
            for f in src_dir.iterdir():
                if f.is_file():
                    dst_f = dst_dir / f.name
                    if not dst_f.exists() or f.stat().st_mtime > dst_f.stat().st_mtime:
                        shutil.copy2(f, dst_f)


def _aspect_label(width: int, height: int) -> str:
    g = math.gcd(width, height) or 1
    return f"{width // g}:{height // g}"


def _rects_overlap(a: list[float], b: list[float]) -> bool:
    """判断两个归一化矩形 [x, y, w, h] 是否相交。"""
    if len(a) != 4 or len(b) != 4:
        return False
    ax0, ay0, ax1, ay1 = a[0], a[1], a[0] + a[2], a[1] + a[3]
    bx0, by0, bx1, by1 = b[0], b[1], b[0] + b[2], b[1] + b[3]
    return max(ax0, bx0) < min(ax1, bx1) and max(ay0, by0) < min(ay1, by1)


def validate_source_mappings(
    project: str | Path,
    sb: dict[str, Any],
    *,
    commercial: bool = True,
    root: Path | None = None,
) -> list[dict[str, Any]]:
    """校验 storyboard 中的 displayMode、sourceMapping 与 assetEdits（AT-19）。"""
    proj_p = Path(project)
    assets_file = proj_p / "assets" / "assets.json"
    asset_rows = json.loads(assets_file.read_text(encoding="utf-8")).get("assets", []) if assets_file.is_file() else []
    by_id = {str(a.get("id")): a for a in asset_rows if "id" in a}

    issues: list[dict[str, Any]] = []
    if commercial:
        cfg = asset_licenses._read_json_safe(proj_p / "project.json") or {}
        base = proj_p.parent.parent if proj_p.parent.name == "projects" else (root or ROOT)
        index = asset_licenses.collect_index(base, proj_p)
        _, violations = asset_licenses.scan_assets(sb, cfg, index, strict=True, project=proj_p)
        for v in violations:
            issues.append({"code": "ASSET_LICENSE_INVALID", "severity": "blocking",
                           "location": v["location"], "message": f"{v['ref']} [{v['license']}] {v['reason']}"})
    for sc in sb.get("scenes", []):
        sid = sc.get("sceneId", "<scene>")
        for idx, sm in enumerate(sc.get("sourceMapping") or []):
            _check_asset_ref(by_id, sm, where=f"{sid}.sourceMapping[{idx}]", issues=issues)

        for sh in sc.get("shots", []):
            shid = sh.get("shotId", "<shot>")
            dm = sh.get("displayMode")
            if dm and dm not in VALID_DISPLAY_MODES:
                issues.append({
                    "code": "INVALID_DISPLAY_MODE",
                    "severity": "blocking",
                    "location": f"{sid}/{shid}",
                    "message": f"未知 displayMode={dm!r}，须属于 {sorted(VALID_DISPLAY_MODES)}",
                })
            overlay = sh.get("overlayBox")
            for idx, edit in enumerate(sh.get("assetEdits") or []):
                asset = _check_asset_ref(by_id, edit, where=f"{shid}.assetEdits[{idx}]", issues=issues)
                policy = edit.get("audio")
                if policy is not None and policy not in VALID_AUDIO_POLICIES:
                    issues.append({
                        "code": "INVALID_AUDIO_POLICY",
                        "severity": "blocking",
                        "location": f"{shid}.assetEdits[{idx}]",
                        "message": f"非法音频策略 {policy!r}，须为 mute/keep/mix",
                    })
                if asset and isinstance(overlay, list):
                    for zname, zrect in (asset.get("safeZones") or {}).items():
                        if isinstance(zrect, list) and _rects_overlap(zrect, overlay):
                            issues.append({
                                "code": "SAFEZONE_CONFLICT",
                                "severity": "warning",
                                "location": f"{shid}.assetEdits[{idx}]",
                                "message": f"镜头叠加框 {overlay} 与资产 {asset['id']} 的 {zname} 保护区 {zrect} 重合",
                            })
    return issues


def _check_asset_ref(
    by_id: dict[str, dict[str, Any]],
    ref: dict[str, Any],
    *,
    where: str,
    issues: list[dict[str, Any]],
) -> dict[str, Any] | None:
    aid = str(ref.get("assetId", ""))
    asset = by_id.get(aid)
    if asset is None:
        issues.append({
            "code": "ASSET_NOT_REGISTERED",
            "severity": "blocking",
            "location": where,
            "message": f"引用的素材 {aid!r} 未在 assets/assets.json 登记",
        })
        return None
    s0 = ref.get("sourceStartFrame")
    s1 = ref.get("sourceEndFrameExclusive")
    if s0 is not None or s1 is not None:
        if not isinstance(s0, int) or not isinstance(s1, int) or s0 < 0 or s1 <= s0:
            issues.append({
                "code": "SOURCE_RANGE_INVALID",
                "severity": "blocking",
                "location": where,
                "message": f"非法源帧区间 [{s0}, {s1})",
            })
        else:
            total_frames = int((asset.get("meta") or {}).get("frames") or 0)
            if total_frames > 0 and s1 > total_frames:
                issues.append({
                    "code": "SOURCE_RANGE_EXCEEDS_MEDIA",
                    "severity": "blocking",
                    "location": where,
                    "message": f"源裁切终点 {s1} 超出素材 {aid} 真实总帧数 {total_frames}",
                })
    return asset


def assemble_project(
    project: str | Path,
    *,
    root: str | Path = ROOT,
    direct: bool = False,
) -> Result:
    """校验配方参数与源映射后装配 `<project>/composition/`，并写入场景级缓存指纹。"""
    proj_p = Path(project)
    root_p = Path(root)
    res = Result(tool="assemble")

    pj_path = proj_p / "project.json"
    sb_path = proj_p / "plan" / "storyboard.json"
    if not pj_path.is_file() or not sb_path.is_file():
        res.add_issue("INPUT_MISSING", "缺少 project.json 或 plan/storyboard.json", location=str(proj_p))
        return res

    proj = json.loads(pj_path.read_text(encoding="utf-8"))
    sb = json.loads(sb_path.read_text(encoding="utf-8"))

    comp = proj_p / "composition"
    comp.mkdir(parents=True, exist_ok=True)
    tp = tokens_path(proj_p, root=root_p)
    if tp.is_file():
        try:
            build_tokens(tp, comp)
            res.artifacts.extend(["composition/tokens.css", "composition/tokens.js"])
        except Exception as exc:
            res.add_issue("TOKENS_BUILD_FAILED", str(exc), location=str(pj_path))
            return res

    delivery = proj.get("delivery") or {}
    width = int(delivery.get("width", 1080))
    height = int(delivery.get("height", 1920))
    fps = float(sb.get("fps") or delivery.get("fps") or 30)
    aspect = _aspect_label(width, height)

    scenes = sb.get("scenes") or []
    all_shots = [sh for sc in scenes for sh in sc.get("shots", [])]
    total_frames = max((sh["endFrameExclusive"] for sh in all_shots), default=0)
    dur_sec = math.floor(total_frames / fps * 1000 + 1e-6) / 1000 if total_frames else 0.0

    # 仅先校验全部场景（全校验无阻断错误后才写磁盘，防半成品污染）
    staged_scenes: list[dict[str, Any]] = []
    for sc in scenes:
        sc_id = sc["sceneId"]
        sc_shots = sc.get("shots") or []
        sc_start = sc_shots[0]["startFrame"] if sc_shots else 0
        sc_end = sc_shots[-1]["endFrameExclusive"] if sc_shots else 0
        sc_start_sec = math.floor(sc_start / fps * 1000 + 1e-6) / 1000
        sc_end_sec = math.floor(sc_end / fps * 1000 + 1e-6) / 1000
        sc_dur_sec = round(max(0.0, sc_end_sec - sc_start_sec), 3)

        rref = sc.get("recipeRef")
        params = sc.get("params") or {}
        if rref:
            rid = str(rref).split("@")[0]
            rdir = _recipe.resolve_recipe_dir(root_p, str(rref))
            if rdir is None:
                res.add_issue("RECIPE_NOT_FOUND", f"场景 {sc_id} 引用的配方 {rref} 不存在（主目录或 candidates/<版本>/ 都没有）",
                              location=f"plan/storyboard.json:{sc_id}")
                continue
            manifest = _recipe.load_manifest(rdir)
            ratios = manifest.get("aspectRatios") or []
            if ratios and aspect not in ratios:
                res.add_issue("RECIPE_ASPECT_MISMATCH", f"配方 {rid} 支持画幅 {ratios}，不兼容当前 {aspect}", location=sc_id)
                continue
            perrs = _recipe.validate_params(params, manifest.get("paramsSchema") or {}, prefix=f"{sc_id}.params")
            if perrs:
                res.add_issue("RECIPE_PARAM_INVALID", "; ".join(perrs), location=f"plan/storyboard.json:{sc_id}")
                continue
            holes = _placeholder_paths(params, f"{sc_id}.params")
            if holes:
                res.add_issue("PARAM_PLACEHOLDER", f"场景 {sc_id} 还有占位参数未补写（{', '.join(holes)}）；"
                              "草拟分镜只填得出脚本里有的内容，其余须导演补写", location=f"plan/storyboard.json:{sc_id}")
                continue
            style_ref = proj.get("styleRef")
            if rid == "SCN-style-plate":
                if style_ref not in manifest["compatibleStyles"] or not (proj_p / "style/plate.js").is_file():
                    res.add_issue("RECIPE_STYLE_INCOMPATIBLE", "动态主词需要选用集锦风格和项目对应的 style/plate.js", location=sc_id)
                    continue
                params = {**params, "_seconds": sc_dur_sec}
            if isinstance(style_ref, str) and style_ref.strip() and promote.resolve_style_dir(root_p, style_ref.strip()) is not None:
                compat = promote.check_recipe_compatibility(root_p, rid, style_ref.strip())
                verdict = compat.metrics.get("verdict")
                if verdict == "rejected":
                    res.add_issue(
                        "RECIPE_STYLE_INCOMPATIBLE",
                        f"配方 {rid} 不兼容目标风格 {style_ref}，缺失必需变量 {compat.metrics.get('missingRequired')}；{compat.metrics.get('adaptationHint')}",
                        location=f"plan/storyboard.json:{sc_id}",
                    )
                    continue
                if verdict == "adaptable":
                    res.add_issue(
                        "RECIPE_STYLE_UNDECLARED",
                        f"配方 {rid} 未在 manifest.compatibleStyles 声明兼容 {style_ref}（变量已满足，建议跑完边界验证后补录）",
                        severity="warning",
                        location=f"plan/storyboard.json:{sc_id}",
                    )
            staged_scenes.append({
                "sceneId": sc_id,
                "recipeId": rid,
                "entrySrc": rdir / manifest["entry"],
                "params": params,
                "startSec": sc_start_sec,
                "durSec": sc_dur_sec,
            })
        else:
            custom_src = comp / "compositions" / f"{sc_id}.html"
            staged_scenes.append({
                "sceneId": sc_id,
                "recipeId": None,
                "entrySrc": custom_src if custom_src.is_file() else None,
                "params": params,
                "startSec": sc_start_sec,
                "durSec": sc_dur_sec,
            })

    for iss in validate_source_mappings(proj_p, sb, commercial=proj.get("commercial") is not False, root=root_p):
        res.add_issue(iss.pop("code"), iss.pop("message"), severity=iss.pop("severity", "blocking"), **iss)

    if any(i["severity"] == "blocking" for i in res.issues):
        res.nextAction = "修正配方参数或素材映射问题后重新 assemble"
        return res

    comp_sub = comp / "compositions"
    params_dir = comp / "params"
    vendor_dir = comp / "assets" / "vendor"
    comp_sub.mkdir(parents=True, exist_ok=True)
    params_dir.mkdir(parents=True, exist_ok=True)
    vendor_dir.mkdir(parents=True, exist_ok=True)

    gsap_src = _find_gsap_js(root_p)
    has_gsap = gsap_src is not None
    if has_gsap:
        shutil.copy2(gsap_src, vendor_dir / "gsap-3.15.0.min.js")

    # S8-J3：project.json 声明的动效库（three / three-quarks / postprocessing / lottie / tweakpane / seeded）
    declared_libs = proj.get("vendorLibs") or []
    if declared_libs:
        from tools import vendor_libs  # 延迟导入：只有声明了库的项目需要
        try:
            res.metrics["vendorLibs"] = {k: v["version"] for k, v in vendor_libs.install(declared_libs, comp)["libs"].items()}
        except (vendor_libs.UnknownLib, FileNotFoundError) as exc:
            res.add_issue("VENDOR_LIB_INVALID", f"vendorLibs 无法复制：{exc}", location="project.json")

    # 检测是否有配方依赖 STYLE-001 的 kit/ 运行时与颗粒贴图
    needs_kit = False
    for item in staged_scenes:
        src = item.get("entrySrc")
        if isinstance(src, Path) and src.is_file():
            txt = src.read_text(encoding="utf-8", errors="ignore")
            if "window.KIT" in txt or "kit/grain.png" in txt or "kit/" in txt:
                needs_kit = True
                break
    has_kit = False
    if needs_kit:
        kit_candidates = [
            root_p / "styles" / "STYLE-001" / "candidates" / "0.1.0" / "kit",
            root_p / "projects" / "PROJECT-S1-REPRO-A" / "composition" / "kit",
        ]
        kit_src = next((kc for kc in kit_candidates if kc.is_dir()), None)
        if kit_src is not None:
            kit_dst = comp / "kit"
            kit_dst.mkdir(parents=True, exist_ok=True)
            for fname in ("kit.css", "kit.js", "art.js", "grain.png"):
                src_f = kit_src / fname
                if src_f.is_file():
                    shutil.copy2(src_f, kit_dst / fname)
            has_kit = (kit_dst / "kit.js").is_file()

    # 挂载项目级与全局私有媒体相对访问入口（mediaAsset / mediaSrc / framePrefix）
    for item in staged_scenes:
        _sync_scene_media_assets(item, proj_p, root_p, comp)

    scene_divs: list[str] = []
    param_scripts: list[str] = []
    for idx, item in enumerate(staged_scenes, start=1):
        sc_id = item["sceneId"]
        target_html = comp_sub / f"{sc_id}.html"
        pfile = params_dir / f"{sc_id}.js"
        if item["recipeId"] is None and item["entrySrc"] is None and not target_html.is_file():
            target_html.write_text(
                f"<!doctype html><html><body><div id='{sc_id}' data-scene='{sc_id}'></div></body></html>\n",
                encoding="utf-8",
            )
        src_for_hash = item["entrySrc"] if (item["recipeId"] is not None and item["entrySrc"] is not None) else target_html
        sc_hash = _cache.step_input_hash(
            files=[src_for_hash] if src_for_hash is not None else [],
            params=item["params"],
            extras={"recipeId": item["recipeId"], "durSec": item["durSec"], "width": width, "height": height, "scope": 2, "styleRef": proj.get("styleRef")},
        )
        hit, _ = _cache.is_hit(proj_p, f"scene:{sc_id}", sc_hash)
        if not hit:
            if item["recipeId"] is not None and item["entrySrc"] is not None:
                scoped_html = _scope_recipe_html(
                    item["entrySrc"].read_text(encoding="utf-8"), sc_id, width, height
                )
                target_html.write_text(scoped_html, encoding="utf-8")
            pfile.write_text(
                f"window.RECIPE_PARAMS = Object.assign(window.RECIPE_PARAMS || {{}}, {{{sc_id!r}: {json.dumps(item['params'], ensure_ascii=False)}}});\n",
                encoding="utf-8",
            )
            _cache.record_step(proj_p, f"scene:{sc_id}", sc_hash, [target_html, pfile])
        if pfile.is_file():
            param_scripts.append(f'    <script src="params/{sc_id}.js"></script>')
        scene_divs.append(
            f'      <div id="{sc_id}" class="clip" data-composition-id="{sc_id}" data-composition-src="compositions/{sc_id}.html" '
            f'data-start="{item["startSec"]}" data-duration="{item["durSec"]}" data-track-index="{idx}" '
            f'data-width="{width}" data-height="{height}"></div>'
        )

    next_track = len(staged_scenes) + 1
    # 口播/字幕存在时生成轻量电影式渐变托底字幕子合成
    timing_js = comp / "timing.js"
    has_captions = False
    if timing_js.is_file() and sb.get("timingDriver", proj.get("timingDriver", "speech")) == "speech":
        t_obj = read_timing(timing_js)
        has_cap_items = bool(t_obj and t_obj.get("captions"))
        if has_cap_items:
            has_captions = True
            cap_html = comp_sub / "captions.html"
            cap_html.write_text(
                f"""<template>
  <style>
    #captions {{ position: absolute; inset: 0; pointer-events: none; }}
    .asm-cap-wrap {{
      position: absolute;
      left: var(--caption-left, var(--safe-left));
      right: var(--caption-right, var(--safe-right));
      top: var(--caption-top, 1460px);
      height: calc(var(--caption-bottom, 1690px) - var(--caption-top, 1460px));
      display: flex;
      align-items: center;
      justify-content: center;
    }}
    .asm-cap-line {{
      position: absolute;
      max-width: 100%;
      padding: 12px 26px;
      border-radius: 6px;
      background: var(--bg-color);
      color: var(--el-caption-text, var(--color-ivory, var(--color-ink)));
      font-family: var(--font-sans);
      font-size: var(--el-caption-font-size, var(--fs-min));
      font-weight: 400;
      line-height: var(--lh-normal, 1.38);
      text-align: center;
      white-space: pre-wrap;
      visibility: hidden;
    }}
  </style>
  <div id="captions" data-composition-id="captions" data-width="{width}" data-height="{height}">
    <div id="asm-captions-band" class="asm-cap-wrap"></div>
  </div>
  <script>
    (function () {{
      const T = window.TIMING || {{}};
      const caps = T.captions || [];
      const fps = Number(T.fps || 30);
      const band = document.getElementById("asm-captions-band");
      const tl = gsap.timeline({{ paused: true }});
      caps.forEach((g, i) => {{
        const el = document.createElement("div");
        el.className = "asm-cap-line";
        el.id = "asm-cap-" + i;
        el.textContent = g.text;
        band.appendChild(el);
        tl.set(el, {{ visibility: "visible" }}, g.startFrame / fps);
        tl.set(el, {{ visibility: "hidden" }}, g.endFrameExclusive / fps);
      }});
      window.__timelines = window.__timelines || {{}};
      window.__timelines["captions"] = tl;
    }})();
  </script>
</template>
""",
                encoding="utf-8",
            )
            scene_divs.append(
                f'      <div id="captions" class="clip" data-composition-id="captions" data-composition-src="compositions/captions.html" '
                f'data-start="0" data-duration="{dur_sec}" data-track-index="{next_track}" data-track-kind="captions" '
                f'data-width="{width}" data-height="{height}"></div>'
            )
            next_track += 1

    # 检测音轨（优先 project.json 显式配置与 mix.wav，其次真实上传 voice.*，最后才回退占位 voice-tts.*）
    audio_candidates = project_audio_candidates(proj_p, proj, comp / "assets" / "mix.wav")

    audio_tag = ""
    for acand in audio_candidates:
        if acand.is_file():
            dst_audio = comp / "assets" / acand.name
            dst_audio.parent.mkdir(parents=True, exist_ok=True)
            if acand.resolve() != dst_audio.resolve():
                shutil.copy2(acand, dst_audio)
            audio_tag = f'\n      <audio id="mix" src="assets/{acand.name}" data-start="0" data-track-index="{next_track}"></audio>'
            break

    gsap_tag = '\n    <script src="assets/vendor/gsap-3.15.0.min.js"></script>' if has_gsap else ""
    kit_css_tag = '\n    <link rel="stylesheet" href="kit/kit.css" />' if has_kit and (comp / "kit" / "kit.css").is_file() else ""
    kit_js_tag = ""
    if has_kit:
        if (comp / "kit" / "kit.js").is_file():
            kit_js_tag += '\n    <script src="kit/kit.js"></script>'
        if (comp / "kit" / "art.js").is_file():
            kit_js_tag += '\n    <script src="kit/art.js"></script>'
    tokens_js_tag = '\n    <script src="tokens.js"></script>' if (comp / "tokens.js").is_file() else ""
    if any(item["recipeId"] == "SCN-style-plate" for item in staged_scenes):
        shutil.copyfile(proj_p / "style/plate.js", comp / "assets/plate.js")
        tokens_js_tag += '\n    <script src="assets/plate.js"></script>'
        res.artifacts.append("composition/assets/plate.js")
    params_block = ("\n" + "\n".join(param_scripts)) if param_scripts else ""

    index_html = comp / "index.html"
    divs_joined = "\n".join(scene_divs) + audio_tag
    index_html.write_text(
        f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={width}, height={height}" />
    <link rel="stylesheet" href="tokens.css" />{kit_css_tag}{gsap_tag}{tokens_js_tag}{kit_js_tag}
    <script src="timing.js"></script>{params_block}
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: var(--canvas-w, {width}px); height: var(--canvas-h, {height}px); overflow: hidden; background: var(--bg-color); }}
      #main {{ position: relative; width: 100%; height: 100%; overflow: hidden; }}
      .clip {{ position: absolute; inset: 0; }}
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="{dur_sec}" data-width="{width}" data-height="{height}">
{divs_joined}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      if (window.gsap) {{
        window.__timelines["main"] = gsap.timeline({{ paused: true }});
      }}
    </script>
  </body>
</html>
""",
        encoding="utf-8",
    )
    res.artifacts.append("composition/index.html")

    asm_hash = _cache.step_input_hash(
        files=[sb_path],
        params={
            "scenes": [s["sceneId"] for s in staged_scenes],
            "delivery": delivery,
            "tokensPath": proj.get("tokensPath"),
            "engine": proj.get("engine", "hyperframes"),
            "commercial": bool(proj.get("commercial", True)),
        },
    )
    _cache.record_step(proj_p, "assemble", asm_hash, [index_html])

    if direct:
        proj["directMode"] = True
        proj["reviewNotice"] = "直出模式：全部强制门禁保留，待人工验收"
        pj_path.write_text(json.dumps(proj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    res.metrics.update(scenes=len(staged_scenes), totalFrames=total_frames, durationSec=dur_sec, directMode=bool(direct or proj.get("directMode")))
    res.nextAction = "运行 preview / check"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--direct", action="store_true", help="开启直出模式（保留全部强制门禁并标注待人工验收）")
    a = ap.parse_args(argv)
    return assemble_project(a.project, root=a.root, direct=a.direct).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
