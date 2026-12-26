"""创作灵感库的示例媒体（S32）：图片、前后对照、镜头 A/B、视频、音频。

放在 `library/media/<编号>/`，清单是同目录的 `media.json`。库里只放压缩后的版本。
每个文件都记下来源工具、生成提示词、是否 AI 生成和授权，页面照实标注；示例不算可换文案的样片。
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from tools import look_library as lib

ROLES = {"example": "示例", "before": "处理前", "after": "处理后", "a": "前一个镜头", "b": "后一个镜头", "video": "演示", "audio": "试听", "cut": "剪法对照", "variant": "只变一项的对照"}
TYPES = {".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".mp4": "video", ".mov": "video", ".webm": "video", ".mp3": "audio", ".wav": "audio", ".m4a": "audio", ".ogg": "audio"}
SOURCES = {"ai": "AI 生成", "own": "自己制作", "stock": "授权素材"}
LICENSES = {"own": "自有，可用于作品", "pd": "公有领域，可用于作品", "ai": "AI 生成，商用前核对所用工具的条款", "reference": "仅供参考，不可用于作品", "unknown": "授权待确认"}
KEEP = ("role", "subject", "alt", "tool", "prompt", "source", "license", "sourceKey", "seconds", "cut")
_CACHE: dict[str, tuple[int, list[dict[str, Any]]]] = {}


def folder(root: Path, aid: str) -> Path:
    return lib.base(root) / "media" / lib._check_id(aid)


def items(root: Path, aid: str) -> list[dict[str, Any]]:
    f = folder(root, aid) / "media.json"
    try:
        stamp = f.stat().st_mtime_ns
    except FileNotFoundError:
        return []
    if _CACHE.get(str(f), (0,))[0] != stamp:
        _CACHE[str(f)] = (stamp, (lib.read_json(f, {}) or {}).get("items") or [])
    return _CACHE[str(f)][1]


def view(root: Path, aid: str) -> list[dict[str, Any]]:
    """给页面用：带网址和中文标注；文件不在了就标出来，不当作能播。"""
    out = []
    for x in items(root, aid):
        f = folder(root, aid) / x["file"]
        url = f"/files/library/media/{aid}/"
        out.append({**x, "url": url + x["file"], "poster": url + x["poster"] if x.get("poster") else "", "codeUrl": url + x["code"] if x.get("code") else "", "roleName": ROLES[x["role"]], "missing": not f.is_file(),
                    "sourceName": SOURCES.get(x.get("source"), ""), "licenseName": LICENSES.get(x.get("license"), LICENSES["unknown"])})
    return out


_ASK = re.compile(r"画面内容[：:](.+?)(?:横版|竖版|方形|画面里不要|$)", re.S)


def same(root: Path, groups: list[list[str]]) -> dict[str, Any] | None:
    """每一组里各挑一条，找出它们画过的同一个题目，用来公平地比较画法。

    题目名、画面内容的原文和画幅都一样才算；只要有一组没有，就返回空，由页面写明是不同题材。
    """
    if not 2 <= len(groups) <= 3 or any(not isinstance(g, list) or len(g) > 20 for g in groups):
        raise lib.LookError("INVALID_PARAM", "一次比较两到三条")
    found: list[dict[tuple, tuple[str, dict[str, Any]]]] = []
    for g in groups:
        mine: dict[tuple, tuple[str, dict[str, Any]]] = {}
        for aid in g:
            for x in view(root, str(aid)):
                ask = _ASK.search(x.get("prompt") or "")
                if x["type"] == "image" and not x["missing"] and x["role"] == "example" and x.get("subject") and ask:
                    mine.setdefault((x["subject"], ask[1].strip(), x["width"], x["height"]), (str(aid), x))
        found.append(mine)
    hit = next((k for k in found[0] if all(k in m for m in found[1:])), None)
    if not hit:
        return None
    rows = [m[hit] for m in found]
    return {"subject": hit[0], "ask": hit[1], "tools": sorted({x.get("tool") or "" for _, x in rows}), "items": [{"id": a, "url": x["url"], "alt": x.get("alt") or "", "width": x["width"], "height": x["height"]} for a, x in rows]}


def cover(root: Path, aid: str) -> dict[str, Any] | None:
    rows = [x for x in view(root, aid) if not x["missing"]]
    if not rows:
        return None
    first = next((x for x in rows if x["type"] != "audio"), rows[0])
    pair = {x["role"]: x["url"] for x in rows if x["role"] in ("before", "after") and x["type"] == "image"}
    return {"type": first["type"], "url": first["url"], "poster": first["poster"], "width": first.get("width"), "height": first.get("height"), "seconds": first.get("seconds"),
            "alt": first.get("alt") or "", "ai": first.get("source") == "ai", "count": len(rows), **({"pair": [pair["before"], pair["after"]]} if len(pair) == 2 else {})}


def probe(path: Path) -> dict[str, Any]:
    """用 ffprobe 读真实格式。扩展名对、内容不对的文件会在这里露出来。"""
    r = subprocess.run(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,duration:format=duration,format_name", "-of", "json", str(path)],
                       capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise lib.LookError("BAD_MEDIA", f"{path.name} 打不开，可能已损坏或格式不对")
    d = json.loads(r.stdout or "{}")
    streams = d.get("streams") or []
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    sec = float((d.get("format") or {}).get("duration") or (v or a or {}).get("duration") or 0)
    kind = TYPES.get(path.suffix.lower())
    if kind in ("image", "video") and not v or kind == "audio" and not a or kind is None:
        raise lib.LookError("BAD_MEDIA", f"{path.name} 的内容和扩展名对不上")
    if kind != "audio" and not (v.get("width") and v.get("height")):  # 损坏的图也可能被认出格式，但读不出尺寸
        raise lib.LookError("BAD_MEDIA", f"{path.name} 打不开，可能已损坏或格式不对")
    num, den = (v or {}).get("r_frame_rate", "0/1").split("/")
    return {"type": kind, "width": (v or {}).get("width"), "height": (v or {}).get("height"), "seconds": round(sec, 2) if kind != "image" else None,
            "fps": round(int(num) / max(int(den), 1), 2) if kind == "video" else None, "sound": bool(a) and kind == "video"}


def _run(args: list[str]) -> None:
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-protocol_whitelist", "file", *args], capture_output=True, text=True, timeout=300)
    if r.returncode:
        raise lib.LookError("BAD_MEDIA", f"转换失败：{r.stderr.strip()[-200:]}")


def compress(src: Path, out: Path, stem: str) -> dict[str, Any]:
    """压成库里用的版本：图片长边 1600，视频长边 1280 的 H.264，音频 AAC。返回文件名和尺寸。"""
    out.mkdir(parents=True, exist_ok=True)
    info = probe(src)
    fit = lambda n: f"scale='if(gte(iw,ih),min({n},iw),-2)':'if(gte(iw,ih),-2,min({n},ih))'"
    if info["type"] == "image":
        name = f"{stem}.webp"
        _run(["-i", str(src), "-frames:v", "1", "-vf", fit(1600), "-c:v", "libwebp", "-quality", "86", str(out / name)])
        return {"file": name, **{k: v for k, v in probe(out / name).items() if k in ("type", "width", "height")}}
    if info["type"] == "video":
        name, poster = f"{stem}.mp4", f"{stem}.jpg"
        _run(["-i", str(src), "-vf", fit(1280) + ",scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", "23", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out / name)])
        _run(["-ss", str(round((info["seconds"] or 1) * 0.4, 2)), "-i", str(out / name), "-frames:v", "1", "-q:v", "3", str(out / poster)])
        return {"file": name, "poster": poster, **{k: v for k, v in probe(out / name).items() if k in ("type", "width", "height", "seconds", "fps", "sound")}}
    name = f"{stem}.m4a"
    _run(["-i", str(src), "-vn", "-c:a", "aac", "-b:a", "160k", str(out / name)])
    return {"file": name, "type": "audio", "seconds": info["seconds"]}


def lufs(path: Path) -> float | None:
    """整段响度。试听对比要按它把几条调到一样响，不能凭感觉给数。"""
    r = subprocess.run(["ffmpeg", "-nostats", "-hide_banner", "-i", str(path), "-vn", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, timeout=120)
    hit = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    return float(hit[-1]) if hit and float(hit[-1]) > -70 else None


def add(root: Path, aid: str, src: Path, meta: dict[str, Any], code: Path | None = None) -> dict[str, Any]:
    """加一个示例文件。sourceKey 相同视为同一个文件的新版本，替换而不是多出一份。

    code 是画面对应的 HTML 源码，存成 .txt，只供复制，工作台不会运行它。"""
    lib.get(root, aid)
    if meta.get("role") not in ROLES or meta.get("source") not in SOURCES or meta.get("license") not in LICENSES:
        raise lib.LookError("INVALID_FIELD", "示例须写明用途、来源和授权")
    digest = hashlib.sha256(Path(src).read_bytes() + (code.read_bytes() if code else b"")).hexdigest()
    key = meta.get("sourceKey") or digest[:16]
    with lib.lock(root):
        dst = folder(root, aid)
        rows = list(items(root, aid))
        old = next((x for x in rows if x.get("sourceKey") == key), None)
        if old and old["sha"] == digest:
            return old
        stem = f"{meta['role']}-{hashlib.sha256(f'{key}{digest}'.encode()).hexdigest()[:8]}"
        row = {**{k: meta[k] for k in KEEP if meta.get(k) not in (None, "")}, "sourceKey": key, **compress(Path(src), dst, stem), **({"code": f"{stem}.html.txt"} if code else {}), "sha": digest, "at": lib.now()}
        if row["type"] == "audio" and (loud := lufs(dst / row["file"])) is not None:
            row["lufs"] = loud
        if code:
            (dst / row["code"]).write_bytes(code.read_bytes())
        rows = [row if x is old else x for x in rows] if old else [*rows, row]
        lib._cache._atomic_write_json(dst / "media.json", {"id": aid, "items": rows})
        if old:
            _unlink(dst, old)
        return row


def remove(root: Path, aid: str, source_keys: set[str]) -> int:
    """只移除指定来源的示例，其他人放的不动。"""
    with lib.lock(root):
        dst, rows = folder(root, aid), items(root, aid)
        gone = [x for x in rows if x.get("sourceKey") in source_keys]
        if not gone:
            return 0
        rest = [x for x in rows if x not in gone]
        if rest:
            lib._cache._atomic_write_json(dst / "media.json", {"id": aid, "items": rest})
            for x in gone:
                _unlink(dst, x)
        else:
            shutil.rmtree(dst)
        return len(gone)


def _unlink(dst: Path, row: dict[str, Any]) -> None:
    for k in ("file", "poster", "code"):
        if row.get(k):
            (dst / row[k]).unlink(missing_ok=True)
