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
import shutil
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _cache, _recipe  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools.compile_tokens import build as build_tokens  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
VALID_DISPLAY_MODES = {"talk", "talk-text", "talk-media", "broll", "evidence", "motion"}
VALID_AUDIO_POLICIES = {"mute", "keep", "mix"}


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
) -> list[dict[str, Any]]:
    """校验 storyboard 中的 displayMode、sourceMapping 与 assetEdits（AT-19）。"""
    proj_p = Path(project)
    assets_file = proj_p / "assets" / "assets.json"
    asset_rows = json.loads(assets_file.read_text(encoding="utf-8")).get("assets", []) if assets_file.is_file() else []
    by_id = {str(a.get("id")): a for a in asset_rows if "id" in a}

    issues: list[dict[str, Any]] = []
    for sc in sb.get("scenes", []):
        sid = sc.get("sceneId", "<scene>")
        for idx, sm in enumerate(sc.get("sourceMapping") or []):
            _check_asset_ref(by_id, sm, where=f"{sid}.sourceMapping[{idx}]", commercial=commercial, issues=issues)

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
                asset = _check_asset_ref(by_id, edit, where=f"{shid}.assetEdits[{idx}]", commercial=commercial, issues=issues)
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
    commercial: bool,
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
    if commercial and asset.get("license") != "commercial-ok":
        issues.append({
            "code": "ASSET_LICENSE_INVALID",
            "severity": "blocking",
            "location": where,
            "message": f"商用成片禁用授权为 {asset.get('license')!r} 的素材 {aid}",
        })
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
    if proj.get("tokensPath"):
        try:
            tp = tokens_path(proj_p)
            if tp.is_file():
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
        sc_start_sec = round(sc_start / fps, 3)
        sc_dur_sec = math.floor((sc_end - sc_start) / fps * 1000 + 1e-6) / 1000

        rref = sc.get("recipeRef")
        params = sc.get("params") or {}
        if rref:
            rid = str(rref).split("@")[0]
            rdir = root_p / "scenes" / rid
            if not (rdir / "manifest.json").is_file():
                res.add_issue("RECIPE_NOT_FOUND", f"场景 {sc_id} 引用的配方 {rid} 不存在", location=f"plan/storyboard.json:{sc_id}")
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

    for iss in validate_source_mappings(proj_p, sb, commercial=bool(proj.get("commercial", True))):
        res.add_issue(iss.pop("code"), iss.pop("message"), severity=iss.pop("severity", "blocking"), **iss)

    if any(i["severity"] == "blocking" for i in res.issues):
        res.nextAction = "修正配方参数或素材映射问题后重新 assemble"
        return res

    comp_sub = comp / "compositions"
    params_dir = comp / "params"
    comp_sub.mkdir(parents=True, exist_ok=True)
    params_dir.mkdir(parents=True, exist_ok=True)

    scene_divs: list[str] = []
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
            extras={"recipeId": item["recipeId"], "durSec": item["durSec"], "width": width, "height": height},
        )
        hit, _ = _cache.is_hit(proj_p, f"scene:{sc_id}", sc_hash)
        if not hit:
            if item["recipeId"] is not None and item["entrySrc"] is not None:
                shutil.copy2(item["entrySrc"], target_html)
            pfile.write_text(
                f"window.RECIPE_PARAMS = Object.assign(window.RECIPE_PARAMS || {{}}, {{{sc_id!r}: {json.dumps(item['params'], ensure_ascii=False)}}});\n",
                encoding="utf-8",
            )
            _cache.record_step(proj_p, f"scene:{sc_id}", sc_hash, [target_html, pfile])
        scene_divs.append(
            f'      <div id="{sc_id}" data-composition-id="{sc_id}" data-composition-src="compositions/{sc_id}.html" '
            f'data-start="{item["startSec"]}" data-duration="{item["durSec"]}" data-track-index="{idx}" '
            f'data-width="{width}" data-height="{height}"></div>'
        )

    index_html = comp / "index.html"
    divs_joined = "\n".join(scene_divs)
    index_html.write_text(
        f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={width}, height={height}" />
    <link rel="stylesheet" href="tokens.css" />
    <script src="timing.js"></script>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="{dur_sec}" data-width="{width}" data-height="{height}">
{divs_joined}
    </div>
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
