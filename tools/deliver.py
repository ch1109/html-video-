#!/usr/bin/env python3
"""正式交付物五件套归档工具（PRD §12.3 / AT-10 / S6-W3）。

可完全脱离工作台单独运行：
    python tools/deliver.py --project projects/PROJECT-01 [--version v1] [--allow-draft]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools._contract import Check, Result  # noqa: E402
from tools._project import tokens_path  # noqa: E402
from tools import export_srt, qc_explain, voice_prepare  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BLOCKED_LICENSES = {"unverified", "reference-only", "forbidden"}
# 分镜里可能指向素材的字段；mediaSrc / mediaAsset / framePrefix 是配方取素材的参数（见 assemble._sync_scene_media_assets）
ASSET_REF_KEYS = ("assetRef", "assetId", "mediaId", "footageId", "src", "videoSrc", "imageSrc", "audioSrc",
                  "mediaSrc", "mediaAsset", "framePrefix")
VER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")


def _read_json_safe(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _rel_posix(base: Path, target: Path) -> str:
    try:
        return target.resolve().relative_to(base.resolve()).as_posix()
    except ValueError:
        return target.as_posix()


def _collect_license_index(root: Path, proj_dir: Path) -> dict[str, dict[str, Any]]:
    """从全局与项目级 catalog / meta 收集素材 ID 与路径的授权索引。"""
    index: dict[str, dict[str, Any]] = {}

    def _register(key: str, meta: dict[str, Any]) -> None:
        if not key:
            return
        previous = index.get(key)
        if previous and any(previous.get(k) != meta.get(k) for k in ("license", "commercialApproval")):
            # Never let a later catalog silently relax a conflicting restriction.
            index[key] = {"license": "unverified", "notes": "授权登记冲突"}
            return
        index[key] = meta

    for cat_path in (root / "media" / "catalog.json", proj_dir / "media" / "catalog.json"):
        cat = _read_json_safe(cat_path)
        if isinstance(cat, dict):
            for item in cat.get("assets") or []:
                if isinstance(item, dict):
                    aid = str(item.get("assetId") or item.get("id") or "")
                    _register(aid, item)
                    if item.get("file"):
                        _register(str(item["file"]), item)
                    if item.get("path"):
                        _register(str(item["path"]), item)
                    if item.get("previewKeyframe"):   # 缩略图继承源素材授权
                        _register(str(item["previewKeyframe"]), item)

    # 项目素材登记表（assemble / 门禁 assets_ready 用的就是它）：配方参数按路径引用，所以 id 与 path 都登记
    reg = _read_json_safe(proj_dir / "assets" / "assets.json")
    if isinstance(reg, dict):
        for item in reg.get("assets") or []:
            if isinstance(item, dict):
                _register(str(item.get("id") or item.get("assetId") or ""), item)
                if item.get("path"):
                    _register(str(item["path"]), item)
                    _register(f"projects/{proj_dir.name}/" + str(item["path"]), item)

    for folder in (
        root / "media" / "footage",
        root / "media" / "sfx",
        proj_dir / "media" / "footage",
        proj_dir / "assets",
    ):
        if not folder.is_dir():
            continue
        for mp in sorted(folder.glob("*.meta.json")):
            meta = _read_json_safe(mp)
            if isinstance(meta, dict):
                aid = str(meta.get("assetId") or meta.get("id") or mp.stem.removesuffix(".meta"))
                _register(aid, meta)
                if meta.get("file"):
                    _register(str(meta["file"]), meta)

    return index


def _scan_storyboard_assets(
    storyboard: Any,
    proj_cfg: dict[str, Any],
    license_index: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """抽取分镜与工程内素材引用并检查商业授权。返回 (inventory, violations)。"""
    inventory: list[dict[str, Any]] = []
    violations: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()

    def _inspect_ref(ref_val: str, where: str, inline_license: str | None = None) -> None:
        ref_str = str(ref_val or "").strip()
        if not ref_str and not inline_license:
            return
        meta = license_index.get(ref_str) or {}
        lic = str(meta.get("license") or "").strip().lower()
        inline = (inline_license or "").strip().lower()
        if inline in BLOCKED_LICENSES or (inline and inline != "commercial-ok" and lic == "commercial-ok"):
            lic = inline
        key = (where, ref_str or inline_license or "")
        if key in seen:
            return
        seen.add(key)

        entry = {
            "location": where,
            "ref": ref_str,
            "assetId": meta.get("assetId") or meta.get("id") or ref_str,
            "license": lic or "unknown-unindexed",
            "source": meta.get("source") or meta.get("provider") or "",
            "notes": meta.get("notes") or "",
        }
        if lic == "restricted":
            permit = meta.get("commercialApproval") or {}
            entry["confirmed"] = bool(isinstance(permit, dict) and permit.get("approvedBy") and
                permit.get("projectId") == proj_cfg.get("projectId") and proj_cfg.get("purpose") and
                permit.get("purpose") == proj_cfg["purpose"])
        inventory.append(entry)

        if lic in BLOCKED_LICENSES:
            violations.append({
                "location": where,
                "ref": ref_str or "(inline)",
                "license": lic,
                "reason": f"素材授权为 {lic}，禁止进入正式商用交付包",
            })
        elif ref_str.startswith("references/"):
            violations.append({
                "location": where,
                "ref": ref_str,
                "license": lic or "reference-only",
                "reason": "references/ 参考拆解目录素材严禁直接进入交付成片",
            })

    if proj_cfg.get("commercialBlocked") is True:
        violations.append({
            "location": "project.json",
            "ref": proj_cfg.get("projectId") or "project",
            "license": str(proj_cfg.get("license") or "forbidden"),
            "reason": "project.json 已标记 commercialBlocked=true",
        })
    proj_lic = str(proj_cfg.get("license") or "").strip().lower()
    if proj_lic in BLOCKED_LICENSES:
        violations.append({
            "location": "project.json",
            "ref": proj_cfg.get("projectId") or "project",
            "license": proj_lic,
            "reason": f"project.json 授权状态为 {proj_lic}，禁止交付",
        })

    def _walk_obj(obj: Any, where: str) -> None:
        if isinstance(obj, dict):
            inline_lic = obj.get("license")
            for k in ASSET_REF_KEYS:
                v = obj.get(k)
                if isinstance(v, str) and v.strip():
                    _inspect_ref(v, f"{where}.{k}", inline_license=str(inline_lic) if inline_lic else None)
            if (isinstance(inline_lic, str) and inline_lic.strip().lower() in BLOCKED_LICENSES
                    and not any(isinstance(obj.get(k), str) and obj[k].strip() for k in ASSET_REF_KEYS)):
                _inspect_ref(str(obj.get("id") or obj.get("path") or where), where, inline_license=inline_lic)
            for k, v in obj.items():
                if k == "shots":
                    continue
                if isinstance(v, (dict, list)):
                    _walk_obj(v, f"{where}.{k}")
        elif isinstance(obj, list):
            for idx, item in enumerate(obj):
                if isinstance(item, (dict, list)):
                    _walk_obj(item, f"{where}[{idx}]")

    if isinstance(storyboard, dict):
        for si, sc in enumerate(storyboard.get("scenes") or []):
            if not isinstance(sc, dict):
                continue
            sid = sc.get("sceneId") or f"scenes[{si}]"
            _walk_obj(sc, sid)
            for hi, sh in enumerate(sc.get("shots") or []):
                if not isinstance(sh, dict):
                    continue
                sh_id = sh.get("shotId") or f"{sid}.shots[{hi}]"
                _walk_obj(sh, sh_id)

    return inventory, violations


def _version_variants(exp: dict[str, Any] | None) -> list[tuple[str, dict[str, Any]]]:
    """版本的派生文件：透明母版（alphaMaster）与作品包（packages）。"""
    if not exp:
        return []
    out: list[tuple[str, dict[str, Any]]] = []
    if isinstance(exp.get("alphaMaster"), dict):
        out.append(("alpha", exp["alphaMaster"]))
    for pk in exp.get("packages") or []:
        if isinstance(pk, dict) and pk.get("kind") == "html":
            out.append(("html", pk))
    return out


def _copy_if_exists(src: Path, dst: Path) -> bool:
    if not src.is_file():
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    return True


def _copy_tree_filtered(src: Path, dst: Path, *, ignore_names: set[str] | None = None) -> int:
    if not src.is_dir():
        return 0
    skip = ignore_names or {"node_modules", ".cache", "dist", ".DS_Store", "__pycache__"}
    count = 0
    for item in sorted(src.rglob("*")):
        rel = item.relative_to(src)
        if any(part in skip for part in rel.parts):
            continue
        if item.is_file():
            out = dst / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, out)
            count += 1
    return count


def _select_export(proj_dir: Path, cfg: dict[str, Any], is_approved: bool) -> dict[str, Any]:
    """选出本次交付的成片（W3b-T1）。

    正式交付取批准记录里的版本；旧批准记录无版本、或草案交付时取最新导出。
    只按导出记录的 path 定位并核对 sha256，不再按文件名排序兜底。
    返回 {"export", "file", "issue": (code, msg) | None, "note": str | None}；无导出记录时 export 为 None。
    """
    exports = [e for e in (cfg.get("exports") or []) if isinstance(e, dict)]
    if not exports:
        if is_approved and (cfg.get("approval") or {}).get("sha256"):
            return {"export": None, "file": None, "note": None,
                    "issue": ("DELIVERY_VIDEO_MISSING", "缺少验收版本的导出记录，请核对成片。")}
        return {"export": None, "file": None, "issue": None, "note": None}
    note = None
    target = None
    if is_approved:
        target = str((cfg.get("approval") or {}).get("version") or "").strip() or None
        if not target:
            note = "批准记录未写明版本，按最新版本交付；请确认这就是你批准的那一版。"
    exp = next((e for e in reversed(exports) if e.get("version") == target), None) if target else exports[-1]
    if exp is None:
        return {"export": None, "file": None, "note": note,
                "issue": ("DELIVERY_VIDEO_MISSING", f"导出记录中找不到批准的版本 {target}")}
    rel = str(exp.get("path") or "").strip()
    cand = (proj_dir / rel).resolve() if rel else None
    if not cand or not cand.is_relative_to(proj_dir.resolve()) or not cand.is_file():
        return {"export": exp, "file": None, "note": note,
                "issue": ("DELIVERY_VIDEO_MISSING", f"{exp.get('version')} 的成片文件不存在或不在项目目录内：{rel or '（未记录路径）'}")}
    want = exp.get("sha256")
    approved_sha = (cfg.get("approval") or {}).get("sha256") if is_approved else None
    if approved_sha and approved_sha != want:
        return {"export": exp, "file": cand, "note": note,
                "issue": ("DELIVERY_VIDEO_MISMATCH", "导出记录与验收时的成片不一致，请核对版本。")}
    if approved_sha:
        report = _read_json_safe(proj_dir / "checks/output.json") or {}
        if (report.get("metrics") or {}).get("sha256") != approved_sha or report.get("status") not in ("pass", "needs-review"):
            return {"export": exp, "file": cand, "note": note,
                    "issue": ("DELIVERY_CHECK_MISMATCH", "缺少与验收版本一致的有效终检报告，请核对成片。")}
    if want and _file_sha256(cand) != want:
        return {"export": exp, "file": cand, "note": note,
                "issue": ("DELIVERY_VIDEO_MISMATCH", f"{exp.get('version')} 的成片文件与导出记录的 sha256 不一致，文件在登记后被改动过")}
    return {"export": exp, "file": cand, "issue": None, "note": note}


def _resolve_target_version(
    proj_dir: Path,
    cfg: dict[str, Any],
    version: str | None,
    *,
    auto_increment: bool,
    source_version: str | None = None,
) -> tuple[str, bool]:
    """解析交付版本号；默认以本次交付的成片版本为基准。returns (version_str, conflict_exists)."""
    deliv_root = proj_dir / "deliverables"
    if version and str(version).strip():
        ver = str(version).strip()
        return ver, (deliv_root / ver).exists()

    exports = cfg.get("exports") or []
    base = "v1"
    cand = source_version
    if not cand and exports and isinstance(exports[-1], dict) and exports[-1].get("version"):
        cand = str(exports[-1]["version"]).strip()
    if cand and VER_RE.match(cand):
        base = cand
    if not (deliv_root / base).exists():
        return base, False
    if not auto_increment:
        return base, True
    idx = 2
    while (deliv_root / f"{base}-d{idx}").exists():
        idx += 1
    return f"{base}-d{idx}", False


def build_delivery_bundle(
    project_dir: str | Path,
    *,
    root: str | Path = ROOT,
    version: str | None = None,
    allow_draft: bool = False,
    auto_increment: bool = False,
) -> Result:
    """按 PRD §12.3 生成五类交付物归档与 ZIP。校验不通过时绝不落盘脏目录。"""
    root_p = Path(root).resolve()
    proj_dir = Path(project_dir)
    if not proj_dir.is_absolute():
        proj_dir = (root_p / proj_dir).resolve()
    else:
        proj_dir = proj_dir.resolve()

    res = Result(tool="deliver")
    if not proj_dir.is_dir():
        res.status = "fail"
        res.add_issue("PROJECT_MISSING", f"项目目录不存在：{proj_dir}")
        return res

    pj_path = proj_dir / "project.json"
    cfg = _read_json_safe(pj_path) if pj_path.is_file() else {"projectId": proj_dir.name, "title": proj_dir.name, "status": "created"}
    if not isinstance(cfg, dict):
        res.status = "fail"
        res.add_issue("PROJECT_INVALID", f"project.json 解析失败：{pj_path}")
        return res

    pid = proj_dir.name
    status = str(cfg.get("status") or "created")
    is_approved = status == "approved"
    if not is_approved and not allow_draft:
        res.status = "blocked"
        res.add_check(Check("approval_status", "fail", status, "正式交付要求项目处于 approved 状态"))
        res.add_issue(
            "DELIVERY_NOT_APPROVED",
            f"项目 {pid} 当前状态为 {status}，尚未在工作台人工签收批准（approved）。请先完成审片并批准，或显式传 --allow-draft 导出草案包。",
            location=str(pj_path),
        )
        res.nextAction = "请先在审片页确认批准后再生成正式交付包，或显式导出草案包"
        return res

    res.add_check(Check(
        "approval_status",
        "pass" if is_approved else "needs-review",
        status,
        "项目已人工批准（approved）" if is_approved else f"草案模式导出（当前状态：{status}）",
    ))

    pick = _select_export(proj_dir, cfg, is_approved)
    if pick["issue"]:
        code, msg = pick["issue"]
        res.status = "blocked"
        res.add_check(Check("source_export", "fail", (pick["export"] or {}).get("version"), msg))
        res.add_issue(code, msg, location=str(pj_path))
        res.nextAction = "请重新渲染并完成终检与批准，或核对 project.json 的导出记录"
        return res
    src_exp = pick["export"]
    if pick["note"]:
        res.add_check(Check("approval_version", "needs-review", (src_exp or {}).get("version"), pick["note"]))

    ver, conflict = _resolve_target_version(proj_dir, cfg, version, auto_increment=auto_increment,
                                            source_version=(src_exp or {}).get("version"))
    if not VER_RE.match(ver):
        res.status = "fail"
        res.add_issue("INVALID_VERSION", f"非法交付版本号：{ver}（仅支持字母/数字/._-）")
        return res
    if conflict:
        res.status = "blocked"
        res.add_issue("DELIVERY_EXISTS", f"交付版本 {ver} 已存在，历史交付不可覆盖（PRD §12.3）")
        res.nextAction = "请指定新的交付版本号"
        return res

    storyboard = _read_json_safe(proj_dir / "plan" / "storyboard.json")
    edited = None
    evidence = None
    from tools import export_manifest
    if ((src_exp or {}).get("render") or {}).get("engine") == "remotion-edit":
        from tools import edit, edit_render
        try:
            if "contentFingerprint" in src_exp:
                evidence = export_manifest.load(proj_dir, src_exp)
                edited = evidence["timeline"]
                board = evidence["storyboard"]
                if edit_render.fingerprint(proj_dir, edited) != src_exp["contentFingerprint"]:
                    raise ValueError("剪辑素材已变化")
            else:
                edited = edit.historical(proj_dir, edit.get(proj_dir), src_exp["render"]["editRevision"])
                if edit_render.fingerprint(proj_dir, edited, legacy=True) != src_exp["compositionFingerprint"]:
                    raise ValueError("旧版缺少独立环境记录，无法核对工程，请在副本重新导出")
                board, _ = edit_render.review(edited)
            from tools.project_timeline import read_snapshot
            timing = read_snapshot(proj_dir, src_exp)
            if not timing:
                raise ValueError("缺少对应版本的审片时间线")
        except (OSError, ValueError, KeyError, TypeError, edit.Error) as exc:
            res.status = "blocked"
            res.add_issue("EDIT_SNAPSHOT_MISMATCH", str(exc))
            return res
        storyboard = {"scenes": [{"sceneId": "edit", "shots": [{"shotId": str(i), "src": r}
                       for i, r in enumerate(sorted(edit.refs(edited)))]}]}
    lic_index = _collect_license_index(proj_dir.parent.parent if proj_dir.parent.name == "projects" else root_p, proj_dir)
    inventory, violations = _scan_storyboard_assets(storyboard, cfg, lic_index)
    if is_approved and cfg.get("commercial", True) is not False:
        for item in inventory:
            if item["license"] not in BLOCKED_LICENSES | {"commercial-ok"} and not item.get("confirmed"):
                violations.append(dict(item, reason="缺少与当前项目用途匹配的商业授权"))
    if violations:
        res.status = "blocked"
        res.add_check(Check("commercial_license", "fail", len(violations), "存在禁止商用的未授权/参考素材"))
        for v in violations:
            res.add_issue(
                "LICENSE_VIOLATION",
                f"{v['location']} ({v['ref']}) [{v['license']}]: {v['reason']}",
                location=v["location"],
            )
        res.metrics["violations"] = violations
        res.nextAction = "替换或移除未授权 / reference-only / forbidden 素材后再重试交付"
        return res

    unregistered = sorted({r["ref"] for r in inventory if r["license"] == "unknown-unindexed"})
    if unregistered:
        # 查不到授权不等于没问题：不拦截，但标需复核并写进交付说明
        res.add_check(Check("commercial_license", "needs-review", len(inventory),
                            f"{len(inventory)} 条素材中 {len(unregistered)} 条未登记授权，交付前须人工确认"))
    else:
        res.add_check(Check(
            "commercial_license",
            "pass",
            len(inventory),
            f"已完成 {len(inventory)} 条素材授权核查，无违规项",
        ))

    approval = cfg.get("approval") or {}
    if is_approved and src_exp and (evidence or src_exp.get("reviewRequired") or "reviewEvidence" in approval):
        checked = approval.get("reviewEvidence") or {}
        if not export_manifest.verified_review(proj_dir, src_exp, checked):
            res.status = "blocked"
            res.add_issue("REVIEW_EVIDENCE_MISSING", "本版缺少有效的独立评审或人工替代确认")
            return res
    # 准备五类交付目录
    bundle_dir = proj_dir / "deliverables" / ver
    dir_video = bundle_dir / "01-video"
    dir_edit = bundle_dir / "02-editable"
    dir_sb = bundle_dir / "03-storyboard-assets"
    dir_qc = bundle_dir / "04-quality-reports"
    for d in (dir_video, dir_edit, dir_sb, dir_qc):
        d.mkdir(parents=True, exist_ok=True)

    categories: dict[str, list[dict[str, Any]]] = {
        "video": [],
        "editable": [],
        "storyboardAssets": [],
        "qualityReports": [],
        "docs": [],
    }

    # 1. 01-video：选中的那一版 MP4（已核对 sha256）、字幕或 HTML 导演直出成片
    video_copied = False
    if pick["file"] is not None:
        video_copied = _copy_if_exists(pick["file"], dir_video / pick["file"].name)
    elif src_exp is None and (proj_dir / "output_video.html").is_file():
        _copy_if_exists(proj_dir / "output_video.html", dir_video / "output_video.html")
        video_copied = True

    # 用户自备字幕原样带上；exports/ 下的 SRT 可能属于其他版本，不再整目录复制，改为按交付版本现生成
    for sub_glob in (() if edited else ("*.srt", "*.vtt")):
        for sub_dir in (proj_dir / "inputs", proj_dir / "build"):
            if sub_dir.is_dir():
                for sp in sorted(sub_dir.glob(sub_glob)):
                    _copy_if_exists(sp, dir_video / sp.name)

    notes: list[str] = []   # 写进交付说明的提醒（不阻断）
    if unregistered:
        notes.append(f"授权：以下 {len(unregistered)} 项素材未登记授权，交付前请确认来源与授权，"
                     f"确认后登记到 assets/assets.json 或素材库：{'、'.join(f'`{r}`' for r in unregistered)}。")
    srt_state = None
    if pick["file"] is not None:
        sr = export_srt.build_srt(proj_dir, src_exp, out=dir_video / f"{pick['file'].stem}.srt")
        srt_state = sr.metrics.get("state")
        if srt_state == "written":
            res.add_check(Check("subtitle_srt", "pass", sr.metrics.get("count"), sr.metrics["note"]))
            notes.append(f"字幕：{sr.metrics['note']}。")
        elif srt_state == "skipped":
            res.add_check(Check("subtitle_srt", "needs-review", None, sr.metrics.get("reason")))
            notes.append(f"字幕：{sr.metrics.get('reason')}。")
        else:
            res.add_check(Check("subtitle_srt", "not-applicable", None,
                                sr.metrics.get("reason") or "; ".join(i["message"] for i in sr.issues)))

    cover = (_read_json_safe(proj_dir / "review" / "cover.json") or {}).get("current")
    cover_state = None
    if isinstance(cover, dict) and src_exp:
        cf = (proj_dir / str(cover.get("path") or "")).resolve()
        same = cover.get("version") == src_exp.get("version") and cover.get("videoSha256") == src_exp.get("sha256")
        if same and cf.is_file() and cf.is_relative_to(proj_dir.resolve()):
            _copy_if_exists(cf, dir_video / "cover.png")
            cover_state = "included"
            res.add_check(Check("cover", "pass", {"version": cover.get("version"), "frame": cover.get("frame")},
                                f"封面取自 {cover.get('version')} 第 {cover.get('frame')} 帧"))
        else:
            cover_state = "mismatch"
            msg = f"封面来自 {cover.get('version')}，与交付版本 {src_exp.get('version')} 不同（或该版成片已变），未放入"
            res.add_check(Check("cover", "needs-review", cover.get("version"), msg))
            notes.append(f"封面：{msg}；请在审片页对交付版本重新设置封面。")
    elif src_exp:
        cover_state = "none"
        res.add_check(Check("cover", "not-applicable", None, "未设置封面"))
        notes.append("封面：未设置封面，平台会用首帧或自动选帧；如需指定，请在审片页按 C 设置。")

    # S12：透明母版与 HTML 作品包随版本交付（核对 sha256，防止交付到被替换过的文件）
    for kind, item in _version_variants(src_exp):
        vf = (proj_dir / str(item.get("path") or "")).resolve()
        if not (vf.is_file() and vf.is_relative_to(proj_dir.resolve())):
            res.add_check(Check(f"bundle_{kind}", "needs-review", item.get("path"), "登记的文件不存在"))
            continue
        if item.get("sha256") and _file_sha256(vf) != item["sha256"]:
            res.add_check(Check(f"bundle_{kind}", "fail", item.get("path"), "文件与登记的 sha256 不一致，未放入"))
            continue
        if kind == "html" and (item.get("verify") or {}).get("status") != "pass":
            res.add_check(Check(f"bundle_{kind}", "needs-review", item.get("path"), "作品包验证未通过，未放入"))
            continue
        _copy_if_exists(vf, dir_video / vf.name)
        res.add_check(Check(f"bundle_{kind}", "pass", vf.name,
                            "透明母版（ProRes 4444，straight alpha）" if kind == "alpha" else "HTML 作品包（双击即播）"))
        notes.append("透明母版：ProRes 4444 带透明通道（straight alpha），MP4 是叠在预览底色上的审片版。"
                     if kind == "alpha" else "HTML 作品包：单个文件，浏览器双击打开即可播放，开头注释写明可编辑边界。")

    res.add_check(Check(
        "bundle_video",
        "pass" if video_copied else "needs-review",
        video_copied,
        "已归档成片文件" if video_copied else "未找到 MP4 或 output_video.html 成片文件",
    ))

    # 2. 02-editable：可编辑工程源码、tokens 样式与可编辑边界声明
    if not edited and (proj_dir / "composition").is_dir():
        _copy_tree_filtered(proj_dir / "composition", dir_edit / "composition")
    if (not edited or any(c["kind"] == "canvas" for c in edited["clips"])) and (proj_dir / "output_video.html").is_file():
        _copy_if_exists(proj_dir / "output_video.html", dir_edit / "output_video.html")
    if (proj_dir / "style").is_dir():
        _copy_tree_filtered(proj_dir / "style", dir_edit / "style")
    else:
        try:
            tok_src = tokens_path(proj_dir, root_p)
            if tok_src.is_file():
                for fn in ("tokens.json", "tokens.css", "tokens.js", "STYLE_PACK.md"):
                    _copy_if_exists(tok_src.parent / fn, dir_edit / "style" / fn)
        except ValueError:
            pass

    boundaries = {
        "styleRef": cfg.get("styleRef"),
        "tokensPath": cfg.get("tokensPath") or "style/tokens.json",
        "engine": cfg.get("engine") or "hyperframes",
        "timingDriver": cfg.get("timingDriver") or "speech",
        "editableScope": [
            "plan/storyboard.json（分镜台词、时长参数、场景配方 params）",
            "composition/ 或 output_video.html（Scene 组件文本与镜头参数）",
        ],
        "lockedBoundary": (
            f"样式基准引用 {cfg.get('styleRef')} 为 L5 只读版本，正式交付后不可逆向改写历史版本"
            if cfg.get("styleRef")
            else "项目独立风格令牌随工程打包于 02-editable/style/"
        ),
    }
    if edited:
        edit.write(dir_edit / "edit/timeline.json", dict(edited, revision=0, history=[], undo=[], redo=[]))
        boundaries["editableScope"].append("edit/timeline.json（本版多轨剪辑与关键帧，依赖本地项目和素材库原件）")
        boundaries["engine"] = "remotion-edit"
        boundaries["editableScope"] = boundaries["editableScope"][-1:]
        edit.write(dir_edit / "edit/storyboard.json", board)
        if evidence:
            _copy_if_exists(proj_dir / f"exports/{src_exp['version']}.manifest.json", dir_edit / "edit/export-manifest.json")
    (dir_edit / "editable-boundaries.json").write_text(
        json.dumps(boundaries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # 3. 03-storyboard-assets：分镜、时间轴、脚本文本与素材授权清单
    if edited:
        edit.write(dir_sb / "storyboard.json", board)
        edit.write(dir_sb / "timing.json", timing)
        notes.append("分镜和时间轴来自本版剪辑，原始脚本只供追溯。")
    else:
        _copy_if_exists(proj_dir / "plan" / "storyboard.json", dir_sb / "storyboard.json")
        _copy_if_exists(proj_dir / "plan" / "timing.json", dir_sb / "timing.json")
    for sc_cand in (proj_dir / "inputs" / "script.txt", proj_dir / "script.txt"):
        if _copy_if_exists(sc_cand, dir_sb / "script.txt"):
            break
    (dir_sb / "assets-license-inventory.json").write_text(
        json.dumps({"assetCount": len(inventory), "assets": inventory}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # 4. 04-quality-reports：checks/*.json、review/*.md 与联系表帧
    qc_summary: list[dict[str, Any]] = []
    checks_dir = proj_dir / "checks"
    if checks_dir.is_dir():
        for cp in sorted(checks_dir.glob("*.json")):
            if edited and cp.name != "output.json":
                continue
            _copy_if_exists(cp, dir_qc / "checks" / cp.name)
            cdata = _read_json_safe(cp)
            if isinstance(cdata, dict):
                qc_summary.append({
                    "file": cp.name,
                    "tool": cdata.get("tool"),
                    "status": cdata.get("status"),
                    "issueCount": len(cdata.get("issues") or []),
                })
    if evidence and evidence.get("editCheck"):
        check = evidence["editCheck"]
        (dir_qc / "edit-check.json").write_text(json.dumps(check, ensure_ascii=False, indent=2), encoding="utf-8")
        qc_summary.append(dict(file="edit-check.json", tool=check.get("tool"), status=check.get("status"),
                               issueCount=len(check.get("issues") or [])))
    if approval.get("reviewEvidence") and is_approved:
        (dir_qc / "review-evidence.json").write_text(json.dumps(approval["reviewEvidence"], indent=2))
        if approval["reviewEvidence"]["kind"] == "independent":
            _copy_if_exists(proj_dir / "review" / f"{src_exp['version']}.independent.json", dir_qc / "independent.json")
    review_dir = proj_dir / "review"
    if not edited and review_dir.is_dir():
        for rp in sorted(review_dir.glob("*.md")):
            _copy_if_exists(rp, dir_qc / "review" / rp.name)
        if (review_dir / "frames").is_dir():
            _copy_tree_filtered(review_dir / "frames", dir_qc / "review" / "frames")

    (dir_qc / "quality-summary.json").write_text(
        json.dumps({"checks": qc_summary, "checkCount": len(qc_summary)}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # 清点 01~04 已归档文件 sha256
    cat_map = {
        "01-video": "video",
        "02-editable": "editable",
        "03-storyboard-assets": "storyboardAssets",
        "04-quality-reports": "qualityReports",
    }
    for folder_name, cat_key in cat_map.items():
        base_cat = bundle_dir / folder_name
        for fp in sorted(base_cat.rglob("*")):
            if fp.is_file():
                categories[cat_key].append({
                    "path": fp.relative_to(bundle_dir).as_posix(),
                    "sizeBytes": fp.stat().st_size,
                    "sha256": _file_sha256(fp),
                })

    # 5. 生成第 5 类：DELIVERY.md 与 delivery-manifest.json
    created_at = datetime.now().isoformat(timespec="seconds")
    delivery_spec = cfg.get("delivery") or {"width": 1080, "height": 1920, "fps": 30}
    draft_flag = not is_approved
    limitations: list[str] = []
    if draft_flag:
        limitations.append(f"【草案未签收】当前项目状态为 `{status}`，仅作内部评审/预交付草案，不得直接替代 approved 正式交付。")
    if not video_copied:
        limitations.append("未找到 MP4 或 output_video.html 成片文件，请确认渲染是否完成。")
    if not qc_summary:
        limitations.append("checks/ 下暂无自动化质检 JSON 记录，未覆盖项不得视同通过。")
    if pick["note"]:
        limitations.append(pick["note"])
    voice_line, voice_limit = voice_prepare.describe_voice(proj_dir)  # S13-P2：如实写配音来源
    if voice_limit:
        limitations.append(voice_limit)
    qc = qc_explain.explain(proj_dir)

    manifest_path = bundle_dir / "delivery-manifest.json"
    md_path = bundle_dir / "DELIVERY.md"
    zip_name = f"{pid}-{ver}-delivery.zip"
    zip_path = bundle_dir / zip_name

    md_lines = [
        f"# 交付说明 · {cfg.get('title') or pid} ({ver})",
        "",
        f"> **交付性质**：{'【草案预览包 · 未经 approved 签收】' if draft_flag else '【正式批准交付包 · approved】'}",
        "",
        f"- **项目 ID**：`{pid}`",
        f"- **交付版本**：`{ver}`",
        f"- **工程状态**：`{status}`",
        f"- **生成时间**：{created_at}",
        f"- **目标规格**：{delivery_spec.get('width', '?')}x{delivery_spec.get('height', '?')} @ {delivery_spec.get('fps', '?')}fps（引擎 `{cfg.get('engine', 'hyperframes')}`）",
        f"- **风格基准**：`{cfg.get('styleRef') or '项目独立风格'}`",
        *([f"- **配音**：{voice_line}"] if voice_line else []),
        f"- **商业授权核查**：已核查 {len(inventory)} 项引用（违规 0 项）",
        "",
        "## 五类交付物清单（PRD §12.3）",
        "",
        f"1. **成片（01-video/）**：{len(categories['video'])} 个文件",
        f"2. **可编辑工程（02-editable/）**：{len(categories['editable'])} 个文件",
        f"3. **分镜与素材清单（03-storyboard-assets/）**：{len(categories['storyboardAssets'])} 个文件",
        f"4. **质量检查报告（04-quality-reports/）**：{len(categories['qualityReports'])} 个文件",
        "5. **交付说明（DELIVERY.md / delivery-manifest.json）**",
        "",
    ]
    if cfg.get("approval"):
        apv = cfg["approval"]
        md_lines.extend([
            "## 审批记录",
            f"- 审批人：{apv.get('approvedBy', '-')}",
            f"- 审批时间：{apv.get('approvedAt', '-')}",
            f"- 审批备注：{apv.get('note', '-')}",
            "",
        ])
    md_lines.append("## 质检结论")
    md_lines.extend(f"- {ln}" for ln in qc_explain.summary_lines(qc))
    md_lines.append("")
    if notes:
        md_lines.append("## 交付提醒")
        md_lines.extend(f"- {n}" for n in notes)
        md_lines.append("")
    if limitations:
        md_lines.append("## 限制与未验证项说明")
        for lim in limitations:
            md_lines.append(f"- {lim}")
        md_lines.append("")

    md_path.write_text("\n".join(md_lines), encoding="utf-8")

    # 记录 docs（DELIVERY.md）sha256，避免自指写入导致 manifest sha256 失配
    categories["docs"].append({
        "path": md_path.name,
        "sizeBytes": md_path.stat().st_size,
        "sha256": _file_sha256(md_path),
    })

    manifest_data = {
        "schemaVersion": "1.0.0",
        "projectId": pid,
        "title": cfg.get("title") or pid,
        "version": ver,
        "status": status,
        "approved": is_approved,
        "draft": draft_flag,
        "approval": cfg.get("approval"),
        "sourceExport": ({"version": src_exp.get("version"), "path": src_exp.get("path"),
                          "sha256": src_exp.get("sha256")} if src_exp else None),
        "createdAt": created_at,
        "delivery": delivery_spec,
        "engine": cfg.get("engine") or "hyperframes",
        "styleRef": cfg.get("styleRef"),
        "licenseCheck": {"passed": True, "checkedAssets": len(inventory), "violations": []},
        "qualityCheck": {"verdict": qc["verdict"], "headline": qc["headline"], "version": qc.get("version")},
        "subtitles": srt_state,
        "cover": cover_state,
        "limitations": limitations,
        "notes": notes,
        "zipFile": zip_name,
        "categories": categories,
    }
    manifest_path.write_text(json.dumps(manifest_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 打包 ZIP（以 <pid>-<ver>/ 为根目录前缀）
    prefix = f"{pid}-{ver}"
    total_files = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fp in sorted(bundle_dir.rglob("*")):
            if not fp.is_file() or fp == zip_path:
                continue
            arcname = f"{prefix}/{fp.relative_to(bundle_dir).as_posix()}"
            zf.write(fp, arcname)
            total_files += 1

    res.add_check(Check(
        "delivery_bundle",
        "pass" if not draft_flag else "needs-review",
        {"version": ver, "fileCount": total_files, "zipBytes": zip_path.stat().st_size},
        f"已生成五类交付归档与 ZIP：{zip_name}",
    ))
    res.artifacts = [
        _rel_posix(root_p, zip_path),
        _rel_posix(root_p, manifest_path),
        _rel_posix(root_p, md_path),
    ]
    res.metrics.update({
        "version": ver,
        "approved": is_approved,
        "draft": draft_flag,
        "deliverDir": _rel_posix(root_p, bundle_dir),
        "zipPath": _rel_posix(root_p, zip_path),
        "manifestPath": _rel_posix(root_p, manifest_path),
        "deliveryMdPath": _rel_posix(root_p, md_path),
        "zipBytes": zip_path.stat().st_size,
        "fileCount": total_files,
        "categoryCounts": {k: len(v) for k, v in categories.items()},
    })
    res.nextAction = "已导出正式交付包" if is_approved else "已导出草案交付包（需签收批准后方可正式交付）"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True, help="项目目录或名称（如 projects/PROJECT-01）")
    ap.add_argument("--version", default=None, help="交付版本号（缺省自动取最新导出版本号或 v1）")
    ap.add_argument("--allow-draft", action="store_true", help="允许非 approved 项目导出带草案标示的交付包")
    a = ap.parse_args(argv)
    return build_delivery_bundle(a.project, root=ROOT, version=a.version, allow_draft=a.allow_draft).emit(a.project)


if __name__ == "__main__":
    sys.exit(main())
