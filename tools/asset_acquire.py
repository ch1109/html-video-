#!/usr/bin/env python3
"""统一素材供应链适配器（S3-T2，R3.2 / AT-13 / AT-14 / AT-16 / AT-18）。

支持 local / pexels / procedural / image-generation 四类路由，提供统一 search / acquire / inspect 接口：
- 所有外部网络与生成调用强制经过 permissions 与 _budget.reserve/settle 守卫；
- API 密钥仅从环境变量 PEXELS_API_KEY 读取，绝不写入日志、stdout 或项目 JSON；
- 商用成片严格拦截 unverified / reference-only / forbidden，无权/断网/超额时如实阻塞（blocked）。
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _budget  # noqa: E402
from tools._contract import Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._media import decode_errors  # noqa: E402
from tools.media_ingest import probe_media_meta, search_local_catalog  # noqa: E402


def _read_proj(project: Path | None) -> dict[str, Any]:
    if not project:
        return {}
    p = project / "project.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def _check_perms(project_cfg: dict[str, Any], required: tuple[str, ...]) -> tuple[str, str] | None:
    perms = project_cfg.get("permissions") or {}
    for cap in required:
        if perms.get(cap) is not True:
            return "PERMISSION_DENIED", f"项目未授权 {cap}=true"
    return None


def inspect_local_file(path: str | Path) -> dict[str, Any]:
    """探测本地文件规格、sha256 与完整性（视频运行完整解码核验）。"""
    p = Path(path)
    if not p.is_file():
        raise FileNotFoundError(f"媒体文件不存在: {p}")
    meta = probe_media_meta(p)
    err = decode_errors(p) if meta["mediaType"] in ("video", "audio") else ""
    return {
        **meta,
        "sha256": file_sha256(p),
        "decodeOk": err == "",
        "decodeErrors": err,
    }


def _pexels_headers(api_key: str) -> dict[str, str]:
    return {"Authorization": api_key, "User-Agent": "AI-Video-Studio-V2.2/1.0"}


def _parse_pexels_response(payload: dict[str, Any], media_type: str, license_status: str = "commercial-ok") -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    if media_type == "video":
        for v in payload.get("videos", []):
            files = v.get("video_files") or []
            best = max(files, key=lambda f: int(f.get("width", 0) or 0), default={}) if files else {}
            dl = best.get("link") or v.get("downloadUrl")
            candidates.append({
                "provider": "pexels",
                "remoteId": str(v.get("id")),
                "sourceUrl": v.get("url"),
                "downloadUrl": dl,
                "preview": v.get("image"),
                "mediaType": "video",
                "width": best.get("width") or v.get("width"),
                "height": best.get("height") or v.get("height"),
                "durationSec": v.get("duration"),
                "license": v.get("license") or license_status,
                "licenseUrl": v.get("licenseUrl") or "https://www.pexels.com/license/",
                "tags": [],
            })
    else:
        for ph in payload.get("photos", []):
            src = ph.get("src") or {}
            dl = src.get("original") or src.get("large2x") or ph.get("downloadUrl")
            candidates.append({
                "provider": "pexels",
                "remoteId": str(ph.get("id")),
                "sourceUrl": ph.get("url"),
                "downloadUrl": dl,
                "preview": src.get("medium") or src.get("small"),
                "mediaType": "image",
                "width": ph.get("width"),
                "height": ph.get("height"),
                "durationSec": 0.0,
                "license": ph.get("license") or license_status,
                "licenseUrl": ph.get("licenseUrl") or "https://www.pexels.com/license/",
                "tags": [],
            })
    return candidates


def search(
    request: dict[str, Any],
    *,
    root: str | Path,
    project: str | Path | None = None,
    pexels_api_base: str = "https://api.pexels.com",
    timeout_sec: float = 20.0,
) -> Result:
    """按统一 request 契约检索候选素材，绝不掩盖未授权、无密钥、超额或网络阻塞。"""
    root_p = Path(root)
    proj_p = Path(project) if project else None
    provider = str(request.get("provider", "local"))
    res = Result(tool="asset_acquire.search")

    if provider == "local":
        rows = search_local_catalog(
            root_p / "media" / "catalog.json",
            keywords=request.get("keywords") or [],
            tags=request.get("tags") or [],
            media_type=request.get("mediaType"),
            commercial_only=bool(request.get("commercialOnly", True)),
            min_width=int(request.get("minWidth", 0) or 0),
            min_height=int(request.get("minHeight", 0) or 0),
        )
        candidates = [
            {
                "provider": "local",
                "remoteId": r.get("id"),
                "path": r.get("path"),
                "sourceUrl": None,
                "preview": r.get("previewKeyframe"),
                "mediaType": r.get("type"),
                "meta": r.get("meta") or {},
                "license": r.get("license"),
                "sha256": r.get("sha256"),
                "tags": r.get("tags") or [],
            }
            for r in rows
        ]
        res.metrics.update(provider="local", count=len(candidates), candidates=candidates)
        res.nextAction = "挑选合适候选调用 acquire 登记至项目资产" if candidates else "本地未命中，可改关键词或查授权公共库"
        return res

    if provider == "procedural":
        sfx_rows = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((root_p / "media" / "sfx").glob("*.meta.json"))]
        res.metrics.update(provider="procedural", count=len(sfx_rows), candidates=sfx_rows)
        res.nextAction = "调用 tools/sfx_lib.py 与 tools/audio_mix.py 合成"
        return res

    if provider in ("image-generation", "video-generation"):
        cfg = _read_proj(proj_p)
        denied = _check_perms(cfg, ("paidGeneration",))
        missing_req: dict[str, Any] = {
            "provider": provider,
            "prompt": request.get("prompt", ""),
            "purpose": request.get("purpose", ""),
        }
        if provider == "video-generation":
            missing_req.update(
                durationSec=float(request.get("durationSec") or 4.0),
                aspectRatio=str(request.get("aspectRatio") or "16:9"),
            )
        if denied:
            res.add_issue(denied[0], denied[1], location=str(proj_p or root_p))
            res.status = "blocked"
            res.metrics["missingRequest"] = missing_req
            res.nextAction = "需用户显式授权 paidGeneration=true，或由人工/授权工具补齐后导入"
            return res
        res.add_issue("GENERATION_UNAVAILABLE", f"{provider} 仅支持通过 acquire 传入已授权生成回调", location=str(proj_p or root_p))
        res.status = "blocked"
        res.metrics["missingRequest"] = missing_req
        res.nextAction = "配置生成适配器回调或人工提供隐喻/实拍素材"
        return res

    if provider != "pexels":
        res.add_issue("UNKNOWN_PROVIDER", f"未知素材来源: {provider}")
        return res

    # pexels 路线：权限 → 环境变量密钥 → 预算预留 → HTTP 检索 → 结算
    cfg = _read_proj(proj_p)
    denied = _check_perms(cfg, ("network", "publicAssetSearch"))
    if denied:
        res.add_issue(denied[0], denied[1], location=str(proj_p or root_p))
        res.status = "blocked"
        res.nextAction = "开启 permissions.network 与 permissions.publicAssetSearch 后重试"
        return res

    api_key = os.environ.get("PEXELS_API_KEY", "").strip()
    if not api_key:
        res.add_issue("PROVIDER_KEY_MISSING", "环境变量 PEXELS_API_KEY 未设置，禁止跳过直接返回候选", location="env:PEXELS_API_KEY")
        res.status = "blocked"
        res.nextAction = "由用户配置环境变量 PEXELS_API_KEY 或改用本地素材"
        return res

    call_id = None
    if proj_p is not None:
        try:
            call_id = _budget.reserve(
                proj_p,
                provider="pexels",
                action="search",
                estimated_cost=0.0,
                required_permissions=("network", "publicAssetSearch"),
            )
        except (_budget.PermissionDeniedError, _budget.BudgetExceededError) as exc:
            res.add_issue(exc.code, str(exc), location=str(proj_p))
            res.status = "blocked"
            return res

    query = " ".join(request.get("keywords") or [str(request.get("query", ""))]).strip()
    media_type = str(request.get("mediaType", "video"))
    per_page = int(request.get("perPage", 5) or 5)
    endpoint = "/videos/search" if media_type == "video" else "/v1/search"
    url = f"{pexels_api_base.rstrip('/')}{endpoint}?{urllib.parse.urlencode({'query': query, 'per_page': per_page})}"
    req = urllib.request.Request(url, headers=_pexels_headers(api_key), method="GET")

    status_label = "settled"
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        candidates = _parse_pexels_response(payload, media_type)
        res.metrics.update(provider="pexels", count=len(candidates), candidates=candidates)
        res.nextAction = "查看候选关键帧并校验许可后调用 acquire 下载"
        return res
    except urllib.error.HTTPError as exc:
        status_label = "failed"
        if exc.code == 429:
            res.add_issue("RATE_LIMITED", "Pexels API 达到限流配额（HTTP 429）", location=pexels_api_base, retryable=True)
            if proj_p is not None:
                try:
                    _budget.record_retry(proj_p, category="transient", root_cause="pexels:429")
                except _budget.RetryExhaustedError as rexc:
                    res.add_issue(rexc.code, str(rexc), location=str(proj_p))
        else:
            res.add_issue("PROVIDER_HTTP_ERROR", f"Pexels API 返回 HTTP {exc.code}", location=pexels_api_base)
        res.status = "blocked"
        res.nextAction = "等待配额恢复或改用本地私有素材"
        return res
    except (urllib.error.URLError, OSError, json.JSONDecodeError) as exc:
        status_label = "failed"
        res.add_issue("NETWORK_UNAVAILABLE", f"访问 Pexels 失败: {exc}", location=pexels_api_base, retryable=True)
        res.status = "blocked"
        res.nextAction = "检查网络授权或切换本地/程序化素材"
        return res
    finally:
        if call_id and proj_p is not None:
            _budget.settle(proj_p, call_id, actual_cost=0.0 if status_label == "settled" else None, status=status_label)


def _register_asset(project: Path, entry: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """按 sha256 去重写入 `<project>/assets/assets.json`，返回 (最终记录, 是否复用已有)。"""
    assets_file = project / "assets" / "assets.json"
    assets_file.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(assets_file.read_text(encoding="utf-8")) if assets_file.exists() else {"assets": []}
    rows = data.setdefault("assets", [])

    existing = next((a for a in rows if a.get("sha256") == entry.get("sha256")), None)
    if existing is not None:
        return existing, True

    rows = [a for a in rows if a.get("id") != entry["id"]]
    rows.append(entry)
    data["assets"] = rows
    assets_file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return entry, False


def acquire(
    candidate: dict[str, Any],
    *,
    project: str | Path,
    root: str | Path,
    asset_id: str,
    purpose: str = "",
    commercial_required: bool = True,
    pexels_api_base: str = "https://api.pexels.com",
    generator_fn: Callable[[dict[str, Any], Path], float | None] | None = None,
    timeout_sec: float = 30.0,
) -> Result:
    """校验许可/预算并实际获取素材、跑本地探针、按 sha256 去重并登记到项目 assets.json。"""
    proj_p = Path(project)
    root_p = Path(root)
    res = Result(tool="asset_acquire.acquire")
    provider = str(candidate.get("provider", "local"))
    lic = str(candidate.get("license", "unverified"))

    if commercial_required and lic != "commercial-ok":
        code = "LICENSE_FORBIDDEN" if lic == "forbidden" else "LICENSE_UNVERIFIED"
        res.add_issue(code, f"商用成片拒绝授权为 {lic!r} 的素材", location=str(candidate.get("remoteId") or candidate.get("path")))
        res.status = "blocked"
        res.nextAction = "更换 commercial-ok 素材或重新确认授权文件"
        return res

    media_dir = proj_p / "assets" / "media"
    media_dir.mkdir(parents=True, exist_ok=True)

    if provider == "local":
        src = root_p / str(candidate.get("path", ""))
        if not src.is_file():
            res.add_issue("SOURCE_MISSING", f"本地目录文件不存在: {src}", location=str(src))
            res.status = "blocked"
            return res
        ext = src.suffix.lower() or ".mp4"
        tmp_copy = media_dir / f".tmp-{asset_id}-{secrets.token_hex(3)}{ext}"
        shutil.copy2(src, tmp_copy)
        try:
            insp = inspect_local_file(tmp_copy)
            if not insp["decodeOk"]:
                raise RuntimeError(f"媒体解码错误: {insp['decodeErrors']}")
            final_dst = media_dir / f"{asset_id}{ext}"
            os.replace(tmp_copy, final_dst)
        except Exception as exc:
            tmp_copy.unlink(missing_ok=True)
            res.add_issue("MEDIA_INSPECT_FAILED", str(exc), location=str(src))
            res.status = "fail"
            return res

        entry = {
            "id": asset_id,
            "provider": "local",
            "remoteId": candidate.get("remoteId"),
            "sourceUrl": None,
            "license": lic,
            "path": final_dst.relative_to(proj_p).as_posix(),
            "sha256": insp["sha256"],
            "meta": insp,
            "tags": candidate.get("tags") or [],
            "purpose": purpose,
        }
        stored, deduped = _register_asset(proj_p, entry)
        if deduped and stored["path"] != entry["path"]:
            final_dst.unlink(missing_ok=True)
        res.artifacts.append(stored["path"])
        res.metrics.update(assetId=stored["id"], deduplicated=deduped, sha256=stored["sha256"])
        return res

    if provider == "pexels":
        cfg = _read_proj(proj_p)
        denied = _check_perms(cfg, ("network", "publicAssetSearch"))
        if denied:
            res.add_issue(denied[0], denied[1], location=str(proj_p))
            res.status = "blocked"
            return res
        api_key = os.environ.get("PEXELS_API_KEY", "").strip()
        if not api_key:
            res.add_issue("PROVIDER_KEY_MISSING", "环境变量 PEXELS_API_KEY 未设置", location="env:PEXELS_API_KEY")
            res.status = "blocked"
            return res
        dl_url = str(candidate.get("downloadUrl") or "")
        if not dl_url:
            res.add_issue("DOWNLOAD_URL_MISSING", "候选缺少 downloadUrl", location=str(candidate.get("remoteId")))
            res.status = "blocked"
            return res
        if dl_url.startswith("/"):
            dl_url = f"{pexels_api_base.rstrip('/')}{dl_url}"

        try:
            call_id = _budget.reserve(
                proj_p,
                provider="pexels",
                action="acquire",
                estimated_cost=0.0,
                required_permissions=("network", "publicAssetSearch"),
            )
        except (_budget.PermissionDeniedError, _budget.BudgetExceededError) as exc:
            res.add_issue(exc.code, str(exc), location=str(proj_p))
            res.status = "blocked"
            return res

        ext = Path(urllib.parse.urlparse(dl_url).path).suffix.lower() or (".png" if candidate.get("mediaType") == "image" else ".mp4")
        tmp_dir = proj_p / "assets" / ".tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        tmp_dl = tmp_dir / f"{asset_id}-{secrets.token_hex(4)}{ext}"
        settle_status = "settled"
        try:
            req = urllib.request.Request(dl_url, headers=_pexels_headers(api_key), method="GET")
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp, open(tmp_dl, "wb") as fh:
                shutil.copyfileobj(resp, fh)
            insp = inspect_local_file(tmp_dl)
            if not insp["decodeOk"]:
                raise RuntimeError(f"下载媒体解码校验失败: {insp['decodeErrors']}")
            final_dst = media_dir / f"{asset_id}{ext}"
            os.replace(tmp_dl, final_dst)
        except urllib.error.HTTPError as exc:
            settle_status = "failed"
            tmp_dl.unlink(missing_ok=True)
            code = "RATE_LIMITED" if exc.code == 429 else "DOWNLOAD_FAILED"
            res.add_issue(code, f"下载 Pexels 素材失败: HTTP {exc.code}", location=str(candidate.get("remoteId")))
            res.status = "blocked"
            return res
        except Exception as exc:
            settle_status = "failed"
            tmp_dl.unlink(missing_ok=True)
            res.add_issue("DOWNLOAD_OR_INSPECT_FAILED", str(exc), location=str(candidate.get("remoteId")))
            res.status = "blocked"
            return res
        finally:
            _budget.settle(proj_p, call_id, actual_cost=0.0 if settle_status == "settled" else None, status=settle_status)

        entry = {
            "id": asset_id,
            "provider": "pexels",
            "remoteId": candidate.get("remoteId"),
            "sourceUrl": candidate.get("sourceUrl"),
            "license": lic,
            "licenseUrl": candidate.get("licenseUrl") or "https://www.pexels.com/license/",
            "retrievedAt": datetime.now().isoformat(timespec="seconds"),
            "path": final_dst.relative_to(proj_p).as_posix(),
            "sha256": insp["sha256"],
            "meta": insp,
            "tags": candidate.get("tags") or [],
            "purpose": purpose,
        }
        stored, deduped = _register_asset(proj_p, entry)
        if deduped and stored["path"] != entry["path"]:
            final_dst.unlink(missing_ok=True)
        res.artifacts.append(stored["path"])
        res.metrics.update(assetId=stored["id"], deduplicated=deduped, sha256=stored["sha256"])
        return res

    if provider in ("image-generation", "video-generation"):
        is_video = provider == "video-generation"
        ext = ".mp4" if is_video else ".png"
        est = float(candidate.get("estimatedCost", 0.0) or 0.0)
        missing_req_acq: dict[str, Any] = {
            "assetId": asset_id,
            "provider": provider,
            "prompt": candidate.get("prompt", ""),
            "purpose": purpose,
        }
        if is_video:
            missing_req_acq.update(
                durationSec=float(candidate.get("durationSec") or 4.0),
                aspectRatio=str(candidate.get("aspectRatio") or "16:9"),
            )
        try:
            call_id = _budget.reserve(
                proj_p,
                provider=provider,
                action="generate",
                estimated_cost=est,
                required_permissions=("paidGeneration",),
            )
        except (_budget.PermissionDeniedError, _budget.BudgetExceededError) as exc:
            res.add_issue(exc.code, str(exc), location=str(proj_p))
            res.status = "blocked"
            res.metrics["missingRequest"] = missing_req_acq
            return res

        if generator_fn is None:
            _budget.settle(proj_p, call_id, actual_cost=0.0, status="blocked", note="无可用外部生成适配器回调")
            res.add_issue("GENERATION_UNAVAILABLE", f"外部{'生视频' if is_video else '生图'}服务未配置或不可用，输出缺失清单", location=asset_id)
            res.status = "blocked"
            res.metrics["missingRequest"] = missing_req_acq
            res.nextAction = "由用户提供合法素材或接入已授权生成服务"
            return res

        tmp_dir = proj_p / "assets" / ".tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        tmp_gen = tmp_dir / f"{asset_id}-{secrets.token_hex(4)}{ext}"
        actual_cost: float | None = None
        gen_status = "settled"
        try:
            actual_cost = generator_fn(candidate, tmp_gen)
            insp = inspect_local_file(tmp_gen)
            if is_video and not insp.get("decodeOk"):
                raise RuntimeError(f"生成视频解码校验失败: {insp.get('decodeErrors')}")
            final_dst = media_dir / f"{asset_id}{ext}"
            os.replace(tmp_gen, final_dst)
        except Exception as exc:
            gen_status = "failed"
            tmp_gen.unlink(missing_ok=True)
            res.add_issue("GENERATION_FAILED", f"外部{'生视频' if is_video else '生图'}执行失败: {exc}", location=asset_id, retryable=True)
            res.status = "blocked"
            return res
        finally:
            _budget.settle(proj_p, call_id, actual_cost=actual_cost, status=gen_status)

        entry = {
            "id": asset_id,
            "provider": candidate.get("engineName", provider),
            "prompt": candidate.get("prompt", ""),
            "license": lic,
            "retrievedAt": datetime.now().isoformat(timespec="seconds"),
            "path": final_dst.relative_to(proj_p).as_posix(),
            "sha256": insp["sha256"],
            "meta": insp,
            "cost": actual_cost if actual_cost is not None else "unknown",
            "purpose": purpose,
        }
        stored, deduped = _register_asset(proj_p, entry)
        res.artifacts.append(stored["path"])
        res.metrics.update(assetId=stored["id"], deduplicated=deduped, sha256=stored["sha256"], cost=entry["cost"])
        return res

    res.add_issue("UNKNOWN_PROVIDER", f"不支持 acquire 的来源: {provider}")
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_ins = sub.add_parser("inspect", help="探针核验本地素材文件")
    p_ins.add_argument("--file", required=True)

    p_s = sub.add_parser("search", help="按统一契约检索素材")
    p_s.add_argument("--provider", default="local", choices=["local", "pexels", "procedural", "image-generation", "video-generation"])
    p_s.add_argument("--keywords", default="")
    p_s.add_argument("--type", dest="media_type", default="video")
    p_s.add_argument("--project")
    p_s.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))

    p_a = sub.add_parser("acquire", help="按候选 JSON 实际获取并登记资产")
    p_a.add_argument("--candidate-json", required=True)
    p_a.add_argument("--project", required=True)
    p_a.add_argument("--asset-id", required=True)
    p_a.add_argument("--purpose", default="")
    p_a.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))

    args = ap.parse_args(argv)
    if args.cmd == "inspect":
        print(json.dumps(inspect_local_file(args.file), ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "search":
        req = {
            "provider": args.provider,
            "keywords": [k.strip() for k in args.keywords.split(",") if k.strip()],
            "mediaType": args.media_type,
        }
        return search(req, root=args.root, project=args.project).emit(args.project)
    cand = json.loads(Path(args.candidate_json).read_text(encoding="utf-8"))
    return acquire(cand, project=args.project, root=args.root, asset_id=args.asset_id, purpose=args.purpose).emit(args.project)


if __name__ == "__main__":
    sys.exit(main())
