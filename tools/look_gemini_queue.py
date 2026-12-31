#!/usr/bin/env python3
"""Gemini App 原生生图生产与审核队列工具（纯 Python 标准库，可断点续跑）。

红线约束：
1. 本工具仅负责任务队列管理、会话池只读检查、产物尺寸/哈希验证、去重、100分评审登记、
   以及 §13 标准 JSON 元数据导出与缩略图派生。
2. 严禁在本工具内调用任何外部生图 API、image-generator 或合成假图。
3. 严禁删除或覆盖原始作品文件（仅做只读校验与副本/缩略图派生）。

支持子命令：
  enqueue          从任务目录或 CSV 批量入队（幂等，保留已有断点状态）
  status           输出状态机统计、并发槽位（上限 2）及可选 pool-free 检测
  validate         核查 images/ 下真实图片产物，调用 sips 读宽高并计算 SHA256
  dedupe           基于 SHA256 与 64-bit 感知哈希（dHash）检测精确/近似重复
  register-review  校验并登记 100 分评审与一票否决，写入 review.json 并流转状态
  ingest           导出审核通过（>=90 分）作品的 §13 JSON 清单与缩略图（不改原图）
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MAX_CONCURRENCY = 2
DEFAULT_JOBS_ROOT = Path("/Users/chch/Desktop/GeminiImages/jobs/inspiration-library")
DEFAULT_MOUNT_DIR = Path("/Users/chch/Desktop/GeminiImages")
DEFAULT_STATE_NAME = ".queue_state.json"
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}

STATES = (
    "待研究",
    "待美术指导",
    "待生成",
    "生成中",
    "待文件验证",
    "待视觉审核",
    "审核通过",
    "需要重做",
    "隔离",
    "已入库",
    "已完成产品验收",
)

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "待研究": {"待美术指导", "隔离"},
    "待美术指导": {"待生成", "待研究", "隔离"},
    "待生成": {"生成中", "待文件验证", "隔离"},
    "生成中": {"待文件验证", "待生成", "需要重做", "隔离"},
    "待文件验证": {"待视觉审核", "需要重做", "隔离"},
    "待视觉审核": {"审核通过", "需要重做", "隔离"},
    "审核通过": {"已入库", "需要重做", "隔离"},
    "需要重做": {"待美术指导", "待生成", "隔离"},
    "隔离": {"待美术指导", "待生成"},
    "已入库": {"已完成产品验收", "需要重做", "隔离"},
    "已完成产品验收": {"需要重做", "隔离"},
}

SCORE_LIMITS = {
    "style": 20,
    "design": 20,
    "material": 15,
    "originality": 15,
    "composition": 10,
    "tech": 10,
    "curation": 10,
}

VETO_FLAGS = (
    "text_gibberish",
    "watermark_or_logo",
    "fake_border_frame",
    "template_clone",
    "severe_anatomy_defect",
    "wrong_subject_or_style",
)


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def atomic_write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def load_state(state_path: Path) -> dict[str, Any]:
    if not state_path.is_file():
        return {
            "version": 1,
            "max_concurrency": MAX_CONCURRENCY,
            "updated_at": now_iso(),
            "jobs": {},
        }
    return json.loads(state_path.read_text(encoding="utf-8"))


def save_state(state_path: Path, state: dict[str, Any]) -> None:
    state["updated_at"] = now_iso()
    state["max_concurrency"] = MAX_CONCURRENCY
    atomic_write_json(state_path, state)


def transition(job: dict[str, Any], target: str, reason: str = "") -> None:
    if target not in STATES:
        raise ValueError(f"非法状态：{target}")
    cur = job.get("status", "待研究")
    if cur == target:
        return
    if cur in ALLOWED_TRANSITIONS and target not in ALLOWED_TRANSITIONS[cur]:
        raise ValueError(f"任务 {job.get('job_id')} 不允许状态流转：{cur} -> {target}")
    job.setdefault("history", []).append({
        "from": cur,
        "to": target,
        "at": now_iso(),
        "reason": reason,
    })
    job["status"] = target
    job["updated_at"] = now_iso()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_ratio(ar: str) -> float | None:
    m = re.match(r"^\s*(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)\s*$", str(ar or ""))
    if not m:
        return None
    w, h = float(m.group(1)), float(m.group(2))
    return (w / h) if h > 0 else None


def read_image_size(path: Path) -> tuple[int, int, str]:
    """优先使用 macOS 原生 sips 读取真实像素尺寸；失败时回退到纯标准库头解析。"""
    if shutil.which("sips"):
        r = subprocess.run(
            ["sips", "-g", "pixelWidth", "-g", "pixelHeight", "-g", "format", str(path)],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if r.returncode == 0:
            mw = re.search(r"pixelWidth:\s*(\d+)", r.stdout)
            mh = re.search(r"pixelHeight:\s*(\d+)", r.stdout)
            mf = re.search(r"format:\s*(\S+)", r.stdout)
            if mw and mh:
                return int(mw.group(1)), int(mh.group(1)), (mf.group(1) if mf else path.suffix.lstrip(".")).lower()

    data = path.read_bytes()
    # PNG
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        w, h = struct.unpack(">II", data[16:24])
        return w, h, "png"
    # GIF
    if data[:6] in (b"GIF87a", b"GIF89a") and len(data) >= 10:
        w, h = struct.unpack("<HH", data[6:10])
        return w, h, "gif"
    # WebP (VP8 / VP8L / VP8X)
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) >= 30:
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            w = 1 + int.from_bytes(data[24:27], "little")
            h = 1 + int.from_bytes(data[27:30], "little")
            return w, h, "webp"
        if chunk == b"VP8L" and len(data) >= 25:
            b0, b1, b2, b3 = data[21], data[22], data[23], data[24]
            w = 1 + (((b1 & 0x3F) << 8) | b0)
            h = 1 + (((b3 & 0x0F) << 10) | (b2 << 2) | ((b1 & 0xC0) >> 6))
            return w, h, "webp"
        if chunk == b"VP8 " and len(data) >= 30:
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF, "webp"
    # JPEG
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return w, h, "jpeg"
            if marker in (0xD8, 0xD9):
                i += 2
            else:
                seg_len = struct.unpack(">H", data[i + 2 : i + 4])[0]
                i += 2 + seg_len
    raise RuntimeError(f"无法解析图片尺寸：{path}")


def compute_dhash(path: Path) -> str | None:
    """无第三方依赖计算 64-bit dHash（9x8 灰度差异哈希），优先使用 ffmpeg rawvideo，其次 sips+BMP。"""
    if shutil.which("ffmpeg"):
        r = subprocess.run(
            [
                "ffmpeg", "-v", "error", "-i", str(path),
                "-vf", "scale=9:8,format=gray",
                "-f", "rawvideo", "-pix_fmt", "gray", "-",
            ],
            capture_output=True,
            timeout=15,
        )
        if r.returncode == 0 and len(r.stdout) == 72:
            bits = 0
            for row in range(8):
                base = row * 9
                for col in range(8):
                    bits = (bits << 1) | (1 if r.stdout[base + col] > r.stdout[base + col + 1] else 0)
            return f"{bits:016x}"

    if shutil.which("sips"):
        with tempfile.TemporaryDirectory() as td:
            bmp = Path(td) / "thumb.bmp"
            r = subprocess.run(
                ["sips", "-s", "format", "bmp", "-z", "8", "9", str(path), "--out", str(bmp)],
                capture_output=True,
                timeout=15,
            )
            if r.returncode == 0 and bmp.is_file():
                raw = bmp.read_bytes()
                if len(raw) >= 54 and raw[:2] == b"BM":
                    offset = struct.unpack("<I", raw[10:14])[0]
                    w, h = struct.unpack("<ii", raw[18:26])
                    bpp = struct.unpack("<H", raw[28:30])[0]
                    if w == 9 and abs(h) == 8 and bpp in (24, 32):
                        ch = bpp // 8
                        stride = ((w * ch + 3) // 4) * 4
                        gray = []
                        rows = range(7, -1, -1) if h > 0 else range(8)
                        for ry in rows:
                            line = raw[offset + ry * stride : offset + (ry + 1) * stride]
                            for cx in range(9):
                                b, g, rv = line[cx * ch], line[cx * ch + 1], line[cx * ch + 2]
                                gray.append(int(0.299 * rv + 0.587 * g + 0.114 * b))
                        if len(gray) == 72:
                            bits = 0
                            for row in range(8):
                                base = row * 9
                                for col in range(8):
                                    bits = (bits << 1) | (1 if gray[base + col] > gray[base + col + 1] else 0)
                            return f"{bits:016x}"
    return None


def hamming_distance(h1: str, h2: str) -> int:
    return bin(int(h1, 16) ^ int(h2, 16)).count("1")


def make_thumbnail(src: Path, dst: Path, max_edge: int = 640) -> bool:
    """生成缩略图（绝不修改 src 原图）。优先 sips，其次 ffmpeg。"""
    dst.parent.mkdir(parents=True, exist_ok=True)
    if shutil.which("sips"):
        fmt = "jpeg" if dst.suffix.lower() in (".jpg", ".jpeg") else "png"
        r = subprocess.run(
            ["sips", "-s", "format", fmt, "-Z", str(max_edge), str(src), "--out", str(dst)],
            capture_output=True,
            text=True,
            timeout=20,
        )
        if r.returncode == 0 and dst.is_file():
            return True
    if shutil.which("ffmpeg"):
        r = subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-i", str(src),
                "-vf", f"scale='if(gte(iw,ih),min({max_edge},iw),-2)':'if(gte(iw,ih),-2,min({max_edge},ih))'",
                "-frames:v", "1", str(dst),
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if r.returncode == 0 and dst.is_file():
            return True
    return False


def check_pool_free(mount_dir: Path) -> dict[str, Any]:
    gd = Path.home() / ".local" / "bin" / "geminidock"
    if not gd.exists():
        return {"ok": False, "error": f"未找到 {gd}"}
    r = subprocess.run(
        [str(gd), "pool-free", "--dir", str(mount_dir), "--json"],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if r.returncode != 0:
        return {"ok": False, "returncode": r.returncode, "stderr": r.stderr.strip(), "stdout": r.stdout.strip()}
    try:
        return json.loads(r.stdout)
    except Exception:
        return {"ok": False, "raw": r.stdout.strip()}


def parse_brief_meta(brief_path: Path) -> dict[str, str]:
    txt = brief_path.read_text(encoding="utf-8")
    meta: dict[str, str] = {}
    patterns = {
        "job_id": r"\*\*任务 ID\*\*：`([^`]+)`",
        "batch": r"\*\*批次\*\*：`([^`]+)`",
        "sub_id": r"\*\*大类 / 小类\*\*：`[^`]+`\s*/\s*`([^`]+)`",
        "axis": r"\*\*主维度（axis）\*\*：`([^`]+)`",
        "term_id": r"\*\*关联词条\*\*：`([^`]+)`",
        "aspect_ratio": r"\*\*画幅比例 / 方向 / 建议目标像素\*\*：`([^`]+)`",
    }
    for k, pat in patterns.items():
        m = re.search(pat, txt)
        if m:
            meta[k] = m.group(1).strip()
    m_title = re.search(r"^#\s*独立美术指导任务书：[^—]+—\s*(.+)$", txt, re.M)
    if m_title:
        meta["title"] = m_title.group(1).strip()
    return meta


def list_job_images(images_dir: Path) -> list[Path]:
    if not images_dir.is_dir():
        return []
    return sorted(
        p for p in images_dir.iterdir()
        if p.is_file() and not p.name.startswith(".") and p.suffix.lower() in IMAGE_EXTS
    )


def cmd_enqueue(args: argparse.Namespace) -> int:
    state_path = Path(args.state)
    state = load_state(state_path)
    jobs = state["jobs"]
    added = 0
    skipped = 0

    if args.csv:
        with Path(args.csv).open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                jid = (row.get("job_id") or "").strip()
                if not jid:
                    continue
                if jid in jobs and not args.reset:
                    skipped += 1
                    continue
                brief_path = Path(row["brief_path"])
                images_dir = Path(row["images_dir"])
                jobs[jid] = {
                    "job_id": jid,
                    "batch": row.get("batch", ""),
                    "field_id": row.get("field_id", "01"),
                    "group_id": row.get("group_id", ""),
                    "sub_id": row.get("sub_id", ""),
                    "axis": row.get("axis", ""),
                    "term_id": row.get("term_id", ""),
                    "term_name": row.get("term_name", ""),
                    "title": row.get("title", ""),
                    "aspect_ratio": row.get("aspect_ratio", ""),
                    "orientation": row.get("orientation", ""),
                    "target_px": row.get("target_px", ""),
                    "aesthetic_tags": [t for t in (row.get("aesthetic_tags") or "").split("|") if t],
                    "brief_path": str(brief_path),
                    "images_dir": str(images_dir),
                    "job_dir": str(brief_path.parent),
                    "status": "待生成" if brief_path.is_file() else "待美术指导",
                    "conv_id": None,
                    "task_id": None,
                    "block_reason": row.get("block_reason", ""),
                    "artifacts": [],
                    "review": None,
                    "updated_at": now_iso(),
                    "history": [{"from": "init", "to": "待生成" if brief_path.is_file() else "待美术指导", "at": now_iso(), "reason": f"从CSV入队:{args.csv}"}],
                }
                added += 1
    else:
        scan_root = Path(args.jobs_dir)
        for brief in sorted(scan_root.rglob("brief.md")):
            if "_e2e-test" in brief.parts:
                continue
            meta = parse_brief_meta(brief)
            jid = meta.get("job_id") or brief.parent.name
            if jid in jobs and not args.reset:
                skipped += 1
                continue
            images_dir = brief.parent / "images"
            jobs[jid] = {
                "job_id": jid,
                "batch": meta.get("batch", ""),
                "field_id": "01",
                "sub_id": meta.get("sub_id", brief.parent.parent.name),
                "axis": meta.get("axis", ""),
                "term_id": meta.get("term_id", ""),
                "title": meta.get("title", ""),
                "aspect_ratio": meta.get("aspect_ratio", ""),
                "brief_path": str(brief),
                "images_dir": str(images_dir),
                "job_dir": str(brief.parent),
                "status": "待生成",
                "conv_id": None,
                "task_id": None,
                "artifacts": [],
                "review": None,
                "updated_at": now_iso(),
                "history": [{"from": "init", "to": "待生成", "at": now_iso(), "reason": "目录扫描入队"}],
            }
            added += 1

    save_state(state_path, state)
    out = {"ok": True, "state": str(state_path), "added": added, "skipped": skipped, "total": len(jobs)}
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    state_path = Path(args.state)
    state = load_state(state_path)
    jobs = state["jobs"]
    counts = Counter(j.get("status", "未知") for j in jobs.values())
    active = [jid for jid, j in jobs.items() if j.get("status") == "生成中"]
    report: dict[str, Any] = {
        "state_path": str(state_path),
        "updated_at": state.get("updated_at"),
        "total": len(jobs),
        "max_concurrency": MAX_CONCURRENCY,
        "active_count": len(active),
        "active_jobs": active,
        "available_slots": max(0, MAX_CONCURRENCY - len(active)),
        "by_status": {s: counts.get(s, 0) for s in STATES if counts.get(s, 0) > 0},
    }
    if args.check_pool:
        report["pool"] = check_pool_free(Path(args.mount_dir))
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"队列文件: {report['state_path']}")
        print(f"任务总数: {report['total']} | 并发上限: {MAX_CONCURRENCY} | 生成中: {len(active)} | 可用槽位: {report['available_slots']}")
        for s in STATES:
            if counts.get(s, 0):
                print(f"  - {s}: {counts[s]}")
        if args.check_pool:
            print("会话池:", json.dumps(report["pool"], ensure_ascii=False))
    return 0


def cmd_validate(args: argparse.Namespace) -> int:
    state_path = Path(args.state)
    state = load_state(state_path)
    jobs = state["jobs"]
    targets = [args.job_id] if args.job_id else sorted(jobs.keys())

    verified = 0
    empty = 0
    failed = []
    for jid in targets:
        if jid not in jobs:
            failed.append({"job_id": jid, "error": "任务不在队列中"})
            continue
        job = jobs[jid]
        imgs = list_job_images(Path(job["images_dir"]))
        if not imgs:
            empty += 1
            continue
        artifacts = []
        ok_all = True
        target_ar = parse_ratio(job.get("aspect_ratio", ""))
        for img in imgs:
            try:
                w, h, fmt = read_image_size(img)
                if w < 256 or h < 256:
                    raise RuntimeError(f"分辨率过低: {w}x{h}")
                digest = sha256_file(img)
                dhash = compute_dhash(img)
                ar_actual = round(w / h, 4) if h else 0.0
                ar_diff = round(abs(ar_actual - target_ar) / target_ar, 4) if target_ar else 0.0
                artifacts.append({
                    "path": str(img),
                    "filename": img.name,
                    "width": w,
                    "height": h,
                    "format": fmt,
                    "bytes": img.stat().st_size,
                    "aspect_ratio_actual": ar_actual,
                    "aspect_ratio_drift": ar_diff,
                    "sha256": digest,
                    "dhash": dhash,
                    "verified_at": now_iso(),
                })
            except Exception as exc:
                ok_all = False
                failed.append({"job_id": jid, "file": str(img), "error": str(exc)})
        job["artifacts"] = artifacts
        if ok_all and artifacts:
            verified += 1
            if job["status"] in ("待生成", "生成中"):
                if job["status"] == "待生成":
                    transition(job, "待文件验证", "检测到真实图片产物")
                else:
                    transition(job, "待文件验证", "产物落盘校验中")
            if job["status"] == "待文件验证":
                transition(job, "待视觉审核", f"sips校验通过:{len(artifacts)}张")
    save_state(state_path, state)
    print(json.dumps({
        "ok": len(failed) == 0,
        "checked": len(targets),
        "verified_with_images": verified,
        "no_image_yet": empty,
        "errors": failed,
    }, ensure_ascii=False, indent=2))
    return 0 if not failed else 1


def cmd_dedupe(args: argparse.Namespace) -> int:
    paths: list[Path] = []
    if args.dir:
        scan = Path(args.dir)
        paths = sorted(
            p for p in scan.rglob("*")
            if p.is_file() and not p.name.startswith(".") and p.suffix.lower() in IMAGE_EXTS
        )
    else:
        state = load_state(Path(args.state))
        for j in state["jobs"].values():
            paths.extend(list_job_images(Path(j["images_dir"])))

    entries = []
    by_sha: dict[str, list[str]] = {}
    for p in paths:
        sha = sha256_file(p)
        dhash = compute_dhash(p)
        entries.append({"path": str(p), "sha256": sha, "dhash": dhash})
        by_sha.setdefault(sha, []).append(str(p))

    exact_dupes = [plist for plist in by_sha.values() if len(plist) > 1]
    near_dupes = []
    thresh = int(args.threshold)
    for i in range(len(entries)):
        hi = entries[i]["dhash"]
        if not hi:
            continue
        for j in range(i + 1, len(entries)):
            hj = entries[j]["dhash"]
            if not hj or entries[i]["sha256"] == entries[j]["sha256"]:
                continue
            dist = hamming_distance(hi, hj)
            if dist <= thresh:
                near_dupes.append({
                    "distance": dist,
                    "a": entries[i]["path"],
                    "b": entries[j]["path"],
                })

    print(json.dumps({
        "ok": True,
        "scanned": len(entries),
        "dhash_computed": sum(1 for e in entries if e["dhash"]),
        "threshold": thresh,
        "exact_duplicate_groups": exact_dupes,
        "near_duplicate_pairs": near_dupes,
    }, ensure_ascii=False, indent=2))
    return 0


def cmd_register_review(args: argparse.Namespace) -> int:
    state_path = Path(args.state)
    state = load_state(state_path)
    jid = args.job_id
    if jid not in state["jobs"]:
        raise SystemExit(f"错误：任务 {jid} 不在队列中")
    job = state["jobs"][jid]

    scores = {
        "style": args.style,
        "design": args.design,
        "material": args.material,
        "originality": args.originality,
        "composition": args.composition,
        "tech": args.tech,
        "curation": args.curation,
    }
    for k, limit in SCORE_LIMITS.items():
        val = scores[k]
        if not (0 <= val <= limit):
            raise SystemExit(f"错误：维度 {k} 分值 {val} 超出范围 [0, {limit}]")
    total = sum(scores.values())

    veto_reasons = [v.strip() for v in (args.veto or []) if v.strip()]
    for v in veto_reasons:
        if v not in VETO_FLAGS:
            raise SystemExit(f"错误：未知一票否决项 {v}，合法值：{', '.join(VETO_FLAGS)}")
    vetoed = len(veto_reasons) > 0

    if vetoed or total <= 79:
        decision = "隔离"
        tier = "C"
    elif total <= 89:
        decision = "需要重做"
        tier = "B"
    else:
        decision = "审核通过"
        tier = "S" if total >= 95 else "A"

    review_payload = {
        "job_id": jid,
        "reviewer": args.reviewer,
        "reviewed_at": now_iso(),
        "scores": scores,
        "score_limits": SCORE_LIMITS,
        "total": total,
        "vetoed": vetoed,
        "veto_reasons": veto_reasons,
        "decision": decision,
        "tier": tier,
        "notes": args.notes,
        "artifacts_reviewed": [a.get("path") for a in job.get("artifacts", [])],
    }

    job_dir = Path(job["job_dir"])
    atomic_write_json(job_dir / "review.json", review_payload)
    job["review"] = review_payload

    if job["status"] in ("待生成", "生成中", "待文件验证"):
        # 若人工补审已存在的历史产物，需至少先存在产物才允许通过
        if decision == "审核通过" and not job.get("artifacts"):
            raise SystemExit("错误：无已验证图片产物（artifacts 为空），严禁登记为审核通过！")
        if job["status"] == "待生成":
            transition(job, "待文件验证", "补充评审前状态推进")
        transition(job, "待视觉审核", "进入评审")
    transition(job, decision, f"100分制评审={total}, veto={vetoed}")
    save_state(state_path, state)
    print(json.dumps({"ok": True, "review_path": str(job_dir / "review.json"), **review_payload}, ensure_ascii=False, indent=2))
    return 0


def cmd_ingest(args: argparse.Namespace) -> int:
    """导出 §13 标准 JSON 元数据清单与缩略图（绝不修改或移动原始图片文件）。"""
    state_path = Path(args.state)
    state = load_state(state_path)
    out_dir = Path(args.out_dir)
    thumbs_dir = out_dir / "thumbs"
    out_dir.mkdir(parents=True, exist_ok=True)
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    exported: list[dict[str, Any]] = []
    skipped: list[dict[str, str]] = []

    for jid, job in sorted(state["jobs"].items()):
        if args.job_id and jid != args.job_id:
            continue
        review = job.get("review") or {}
        if job.get("status") not in ("审核通过", "已入库", "已完成产品验收"):
            skipped.append({"job_id": jid, "reason": f"状态为 {job.get('status')}，未审核通过"})
            continue
        if review.get("vetoed") or int(review.get("total", 0)) < 90:
            skipped.append({"job_id": jid, "reason": "分数 < 90 或触发一票否决"})
            continue
        artifacts = job.get("artifacts") or []
        if not artifacts:
            skipped.append({"job_id": jid, "reason": "无已验证原始图片"})
            continue

        for idx, art in enumerate(artifacts, start=1):
            src = Path(art["path"])
            if not src.is_file():
                skipped.append({"job_id": jid, "reason": f"原图不存在:{src}"})
                continue
            thumb_path = thumbs_dir / f"{jid}-{idx:02d}.jpg"
            thumb_ok = make_thumbnail(src, thumb_path, max_edge=int(args.thumb_size))
            record = {
                "schemaVersion": "13.0",
                "id": f"{jid}-{idx:02d}",
                "jobId": jid,
                "fieldId": job.get("field_id", "01"),
                "groupId": job.get("group_id", ""),
                "subId": job.get("sub_id", ""),
                "axis": job.get("axis", ""),
                "termId": job.get("term_id", ""),
                "termName": job.get("term_name", ""),
                "title": job.get("title", ""),
                "aestheticTags": job.get("aesthetic_tags", []),
                "source": "gemini_app_native",
                "tool": "GeminiDock / Gemini App",
                "originalFile": str(src),
                "thumbnailFile": str(thumb_path) if thumb_ok else "",
                "mediaMeta": {
                    "width": art["width"],
                    "height": art["height"],
                    "aspectRatio": art["aspect_ratio_actual"],
                    "format": art["format"],
                    "bytes": art["bytes"],
                },
                "sha256": art["sha256"],
                "dhash": art.get("dhash"),
                "qualityTier": review.get("tier", "A"),
                "reviewScore": review.get("total"),
                "reviewScores": review.get("scores"),
                "briefPath": job.get("brief_path"),
                "reviewPath": str(Path(job["job_dir"]) / "review.json"),
                "ingestedAt": now_iso(),
            }
            exported.append(record)

        if job["status"] == "审核通过":
            transition(job, "已入库", f"导出§13清单至:{out_dir}")
        if args.mark_accepted and job["status"] == "已入库":
            transition(job, "已完成产品验收", "命令行确认完成产品验收")

    manifest_path = out_dir / "manifest-s13.json"
    atomic_write_json(manifest_path, {
        "schemaVersion": "13.0",
        "generatedAt": now_iso(),
        "count": len(exported),
        "items": exported,
    })
    save_state(state_path, state)
    print(json.dumps({
        "ok": True,
        "manifest": str(manifest_path),
        "exported": len(exported),
        "skipped": len(skipped),
        "skipped_details": skipped[:20],
    }, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Gemini App 灵感库生图与审核队列工具")
    p.add_argument("--state", default=str(DEFAULT_JOBS_ROOT / DEFAULT_STATE_NAME), help="队列状态 JSON 路径")
    sub = p.add_subparsers(dest="cmd", required=True)

    pe = sub.add_parser("enqueue", help="批量入队任务书")
    pe.add_argument("--csv", help="从任务清单 CSV 入队")
    pe.add_argument("--jobs-dir", default=str(DEFAULT_JOBS_ROOT / "01-visual-art"), help="扫描 brief.md 的目录")
    pe.add_argument("--reset", action="store_true", help="重置已存在任务状态")
    pe.set_defaults(func=cmd_enqueue)

    ps = sub.add_parser("status", help="查看队列状态与并发槽位")
    ps.add_argument("--check-pool", action="store_true", help="调用 geminidock pool-free 检查空闲会话")
    ps.add_argument("--mount-dir", default=str(DEFAULT_MOUNT_DIR), help="GeminiApp 关联父目录")
    ps.add_argument("--json", action="store_true", help="输出 JSON")
    ps.set_defaults(func=cmd_status)

    pv = sub.add_parser("validate", help="校验 images/ 真实产物并读尺寸/哈希")
    pv.add_argument("--job-id", help="仅校验指定任务")
    pv.set_defaults(func=cmd_validate)

    pd = sub.add_parser("dedupe", help="SHA256 与感知哈希去重检测")
    pd.add_argument("--dir", help="指定扫描目录（缺省扫描队列任务 images/）")
    pd.add_argument("--threshold", type=int, default=6, help="dHash 汉明距离阈值（默认 6）")
    pd.set_defaults(func=cmd_dedupe)

    pr = sub.add_parser("register-review", help="登记 100 分制视觉评审并写入 review.json")
    pr.add_argument("--job-id", required=True)
    pr.add_argument("--reviewer", default="gemini-curator")
    pr.add_argument("--style", type=int, required=True, help="风格准确性 0-20")
    pr.add_argument("--design", type=int, required=True, help="美术设计感 0-20")
    pr.add_argument("--material", type=int, required=True, help="材质与光影 0-15")
    pr.add_argument("--originality", type=int, required=True, help="原创差异化 0-15")
    pr.add_argument("--composition", type=int, required=True, help="构图与留白 0-10")
    pr.add_argument("--tech", type=int, required=True, help="技术质量 0-10")
    pr.add_argument("--curation", type=int, required=True, help="策展匹配度 0-10")
    pr.add_argument("--veto", action="append", default=[], help=f"一票否决项，可多次传入: {', '.join(VETO_FLAGS)}")
    pr.add_argument("--notes", default="", help="具体审核意见")
    pr.set_defaults(func=cmd_register_review)

    pi = sub.add_parser("ingest", help="导出 §13 JSON 清单与缩略图（不改原图）")
    pi.add_argument("--out-dir", required=True, help="输出目录（如 sample-gallery）")
    pi.add_argument("--job-id", help="仅导出指定任务")
    pi.add_argument("--thumb-size", type=int, default=640, help="缩略图最大边像素")
    pi.add_argument("--mark-accepted", action="store_true", help="顺便推进到 已完成产品验收")
    pi.set_defaults(func=cmd_ingest)

    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
