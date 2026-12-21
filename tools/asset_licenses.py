"""Shared registration index and commercial eligibility for project assets."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from tools._fingerprint import file_sha256

BLOCKED_LICENSES = {"unverified", "reference-only", "forbidden"}
# 分镜里可能指向素材的字段；mediaSrc / mediaAsset / framePrefix 是配方取素材的参数（见 assemble._sync_scene_media_assets）
ASSET_REF_KEYS = ("assetRef", "assetId", "mediaId", "footageId", "src", "videoSrc", "imageSrc", "audioSrc",
                  "mediaSrc", "mediaAsset", "framePrefix")


def _read_json_safe(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def collect_index(root: Path, proj_dir: Path) -> dict[str, dict[str, Any]]:
    """从全局与项目级 catalog / meta 收集素材 ID 与路径的授权索引。"""
    index: dict[str, dict[str, Any]] = {}

    # A conflict on an ID must also block its paths and preview aliases, in either order.
    aliases: dict[str, set[str]] = {}
    conflicts: set[str] = set()

    def register(meta, *names):
        keys = {str(name).strip() for name in names if name and str(name).strip()}
        for name in tuple(keys):
            if name.startswith("references/"):
                conflicts.add(name)
            if name.startswith(("projects/", "media/")):
                keys.add(str(root / name))
            elif name.startswith(("assets/", "edit/imports/")):
                keys.add(str(proj_dir / name))
        for key in keys:
            aliases.setdefault(key, set()).update(keys)
            previous = index.get(key)
            if previous is not None and any(previous.get(k) != meta.get(k) for k in ("license", "commercialApproval")):
                conflicts.add(key)
            index[key] = meta

    for cat_path in (root / "media" / "catalog.json", proj_dir / "media" / "catalog.json"):
        cat = _read_json_safe(cat_path)
        if isinstance(cat, dict):
            for item in cat.get("assets") or []:
                if isinstance(item, dict):
                    aid = str(item.get("assetId") or item.get("id") or "")
                    register(item, aid, item.get("file"), item.get("path"), item.get("previewKeyframe"))

    # 项目素材登记表（assemble / 门禁 assets_ready 用的就是它）：配方参数按路径引用，所以 id 与 path 都登记
    reg = _read_json_safe(proj_dir / "assets" / "assets.json")
    if isinstance(reg, dict):
        for item in reg.get("assets") or []:
            if isinstance(item, dict):
                path = item.get("path")
                register(item, item.get("id") or item.get("assetId"), path,
                         f"projects/{proj_dir.name}/{path}" if path else None)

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
                register(meta, aid, meta.get("file"), meta.get("path"))

    while conflicts:
        key = conflicts.pop()
        if key in aliases:
            conflicts.update(aliases.pop(key))
            index[key] = {"license": "unverified", "notes": "授权登记冲突"}
    return index


def import_gaps(meta: dict, cfg: dict) -> list[str]:
    gaps = [label for key, label in (("source", "来源"), ("purpose", "用途"), ("sha256", "文件摘要"))
            if not isinstance(meta.get(key), str) or not meta[key].strip()]
    if meta.get("license") == "restricted":
        if not permit_matches(meta, cfg) or meta.get("purpose") != cfg.get("purpose"):
            gaps.append("匹配项目和用途的受限许可")
    elif meta.get("license") != "commercial-ok":
        gaps.append("授权")
    return gaps


def eligible(meta: dict, cfg: dict) -> bool:
    if cfg.get("commercialBlocked") is True or str(cfg.get("license")).strip().lower() in BLOCKED_LICENSES:
        return False
    if meta.get("provider") == "edit-upload" and import_gaps(meta, cfg):
        return False
    lic = str(meta.get("license")).strip().lower()
    if lic == "commercial-ok":
        return True
    return lic == "restricted" and permit_matches(meta, cfg)


def permit_matches(meta, cfg):
    permit = meta.get("commercialApproval")
    if not isinstance(permit, dict):
        return False
    return (all(isinstance(permit.get(k), str) and permit[k].strip()
                for k in ("approvedBy", "projectId", "purpose"))
            and all(permit[k] == cfg.get(k) for k in ("projectId", "purpose")))


def scan_assets(
    storyboard: Any,
    proj_cfg: dict[str, Any],
    license_index: dict[str, dict[str, Any]],
    *, strict: bool = False, project: Path | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """抽取分镜与工程内素材引用并检查商业授权。返回 (inventory, violations)。"""
    inventory: list[dict[str, Any]] = []
    violations: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    digests = {}

    def matches_upload(meta):
        if project is None:
            return False
        try:
            path = (project / meta["path"]).resolve()
            if not path.is_relative_to(project.resolve() / "edit/imports"):
                return False
            if path not in digests:
                digests[path] = file_sha256(path)
            return digests[path] == meta.get("sha256")
        except (OSError, KeyError, TypeError, ValueError):
            return False

    def _inspect_ref(ref_val: str, where: str, inline_license: str | None = None) -> None:
        ref_str = str(ref_val or "").strip()
        if not ref_str and not inline_license:
            return
        meta = license_index.get(ref_str) or {}
        lic = str(meta.get("license") or "").strip().lower()
        inline = (inline_license or "").strip().lower()
        if inline in BLOCKED_LICENSES:
            lic = inline
        elif inline and lic and inline != lic and lic not in BLOCKED_LICENSES:
            lic = "unverified"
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
        entry["commercialEligible"] = (not ref_str.startswith("references/")
                                       and lic == str(meta.get("license") or "").strip().lower()
                                       and eligible(meta, proj_cfg))
        if meta.get("provider") == "edit-upload":
            gaps = import_gaps(meta, proj_cfg)
            entry.update(source=meta.get("source", ""), purpose=meta.get("purpose", ""),
                         sha256=meta.get("sha256", ""), missingFields=gaps)
            if strict and meta.get("sha256") and not matches_upload(meta):
                gaps.append("文件已改变或丢失，请核对原件")
                entry["commercialEligible"] = False
        if lic == "restricted":
            entry["confirmed"] = entry["commercialEligible"]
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
        elif strict and not entry["commercialEligible"]:
            reason = "请核对" + "、".join(entry["missingFields"]) if entry.get("missingFields") else "缺少与当前项目用途匹配的商业授权"
            violations.append(dict(entry, reason=reason))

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
