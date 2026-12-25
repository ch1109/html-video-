"""我的灵感研究室（S34）：收录原件、保存用户原话与选区、确认后的规则。

research/<所有者>/          git 忽略，只有本机一份，不混入公共 library/
  sources/RS-日期-序号/
    source.json            标题、状态、访问权限、当前输入版本、可用的规则版本
    inputs/rNNN.json       用户交来的东西：原话、不要什么、素材、选区。只追加，不改旧版
    candidates/cNNN.json   Agent 交回的分析，等用户核对
    cards/vNNN.json        用户逐条采纳后的规则。只有这里的内容能进指令
  tasks/RT-*.json          分析任务（tools/research_tasks.py）
  blobs/<前两位>/<sha256>  原件，同一份内容只存一次；旁边是封面和可播放副本
  receipts/ packs/ staging/ trash/

网页和代码只存成文本，任何地方都不执行。所有读写先按所有者分目录，再查对象。
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import threading
import urllib.parse
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, BinaryIO, Iterator

from tools import _cache, _local_tools, look_library as lib

LookError = lib.LookError
OWNER = "local"
MB = 1024 * 1024
LIMITS = {"image": 25 * MB, "video": 500 * MB, "audio": 100 * MB, "web": 5 * MB, "code": 5 * MB}
MAX_BATCH = 20
EXT = {**{e: "image" for e in (".png", ".jpg", ".jpeg", ".webp", ".gif")}, **{e: "video" for e in (".mp4", ".mov", ".webm", ".m4v", ".mkv")},
       **{e: "audio" for e in (".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac")}, **{e: "web" for e in (".html", ".htm")},
       **{e: "code" for e in (".js", ".mjs", ".ts", ".tsx", ".jsx", ".css", ".scss", ".vue", ".svelte", ".py", ".glsl", ".frag", ".vert", ".json", ".svg", ".md", ".txt")}}
KIND_NAMES = {"image": "图片", "video": "视频", "audio": "声音", "web": "网页代码", "code": "代码", "link": "链接", "text": "文字"}
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm",
        ".mkv": "video/x-matroska", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".aac": "audio/aac", ".flac": "audio/flac"}
PLAYS = {"h264", "vp8", "vp9", "av1"}  # 浏览器能直接放的编码，其他的另存一份可播放副本
TARGETS = {"general": "通用", "code": "网页或代码", "video": "视频", "image": "生图", "edit": "剪辑或 AE"}
TRACKERS = re.compile(r"^(utm_\w+|spm|from|share_\w+|vd_source|fbclid|gclid|igshid|si)$", re.I)  # 只去掉跟踪参数，其余保留
SID = re.compile(r"RS-\d{8}-\d{2,4}")
_GUARD = threading.RLock()


def clock() -> datetime:
    """测试会换掉它，用来模拟过期。"""
    return datetime.now(timezone.utc)


def stamp(at: datetime | None = None) -> str:
    return (at or clock()).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def when(text: str) -> datetime:
    return datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


# ---------------------------------------------------------------- 位置与锁

def home(root: Path, owner: str = OWNER) -> Path:
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,31}", str(owner or "")):
        raise LookError("ACCESS_DENIED", "没有权限", 403)
    d = Path(root) / "research" / owner
    if d.resolve() != Path(root).resolve() / "research" / owner:  # 目录被换成了符号链接
        raise LookError("ACCESS_DENIED", "研究室目录位置异常", 403)
    return d


@contextmanager
def lock(root: Path, owner: str = OWNER) -> Iterator[None]:
    f = home(root, owner) / ".lock"
    f.parent.mkdir(parents=True, exist_ok=True)
    with _GUARD:
        fd = os.open(str(f), os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            yield
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
            os.close(fd)


def write(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    _cache._atomic_write_json(path, data)


def missing(sid: str) -> LookError:
    """别人的、删掉的、不存在的，说法都一样，不透露是哪一种。"""
    return LookError("SOURCE_NOT_FOUND", "没有找到这条收录", 404)


def folder(root: Path, sid: str, owner: str = OWNER) -> Path:
    if not SID.fullmatch(str(sid or "")):
        raise missing(sid)
    d = home(root, owner) / "sources" / sid
    if not (d / "source.json").is_file():
        raise missing(sid)
    return d


def source(root: Path, sid: str, owner: str = OWNER) -> dict[str, Any]:
    return lib.read_json(folder(root, sid, owner) / "source.json")


def sources(root: Path, owner: str = OWNER) -> list[dict[str, Any]]:
    out = [lib.read_json(f) for f in (home(root, owner) / "sources").glob("RS-*/source.json")]
    return sorted((x for x in out if x), key=lambda x: (x["createdAt"], x["id"]), reverse=True)


def inputs(root: Path, sid: str, rev: int | None = None, owner: str = OWNER) -> dict[str, Any]:
    d = folder(root, sid, owner)
    n = rev or lib.read_json(d / "source.json")["revision"]
    row = lib.read_json(d / "inputs" / f"r{n:03}.json")
    if not row:
        raise missing(sid)
    return row


def numbered(d: Path, letter: str) -> list[dict[str, Any]]:
    return [r for f in sorted(d.glob(f"{letter}*.json")) if (r := lib.read_json(f))]


# ---------------------------------------------------------------- 原件

def blob(root: Path, sha: str, owner: str = OWNER) -> Path:
    if not re.fullmatch(r"[0-9a-f]{64}", sha or ""):
        raise LookError("MEDIA_UNAVAILABLE", "素材不可用", 404)
    return home(root, owner) / "blobs" / sha[:2] / sha


def _orientation(path: Path) -> int:
    """JPEG 里记录的拍摄方向。浏览器会自动转正，圈选的坐标以转正后的画面为准。"""
    with path.open("rb") as f:
        if f.read(2) != b"\xff\xd8":
            return 1
        while (head := f.read(4)) and len(head) == 4 and head[0] == 0xFF:
            size = struct.unpack(">H", head[2:])[0] - 2
            if head[1] == 0xE1:
                data = f.read(size)
                if data[:6] != b"Exif\0\0":
                    continue
                e = "<" if data[6:8] == b"II" else ">"
                at = 6 + struct.unpack(e + "I", data[10:14])[0]
                for i in range(struct.unpack(e + "H", data[at:at + 2])[0]):
                    tag, _, _, value = struct.unpack(e + "HHIH", data[at + 2 + i * 12:at + 12 + i * 12])
                    if tag == 0x0112:
                        return value if 1 <= value <= 8 else 1
                return 1
            if head[1] == 0xDA:
                return 1
            f.seek(size, 1)
    return 1


TURN = {2: "hflip", 3: "hflip,vflip", 4: "vflip", 5: "transpose=0", 6: "transpose=1", 7: "transpose=3", 8: "transpose=2"}


def offline(cmd: list[str]) -> list[str]:
    """收来的文件不可信：解码一律断网，素材里夹带的地址不会被访问。"""
    return _local_tools.sandboxed(cmd) if shutil.which("sandbox-exec") else cmd


def ffmpeg(*args: str, timeout: int = 120) -> None:
    r = subprocess.run(offline(["ffmpeg", "-v", "error", "-y", "-nostdin", *args]), capture_output=True, text=True, timeout=timeout)
    if r.returncode:
        raise LookError("BAD_MEDIA", "这个文件解不出画面，可能已损坏")


def _describe(path: Path, name: str, kind: str) -> dict[str, Any]:
    """按真实内容读出尺寸、时长、有没有声音。扩展名和内容对不上就拒收。"""
    ext = Path(name).suffix.lower()
    if kind in ("web", "code"):
        raw = path.read_bytes()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise LookError("BAD_MEDIA", f"{name} 不是 UTF-8 文本") from exc
        if "\0" in text:
            raise LookError("BAD_MEDIA", f"{name} 不是文本文件")
        return {"lines": text.count("\n") + 1, "mime": "text/plain; charset=utf-8"}
    r = subprocess.run(offline(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_entries",
                        "stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,duration,nb_frames:stream_side_data=rotation:stream_disposition=attached_pic:format=duration,format_name", "-of", "json", str(path)]),
                       capture_output=True, text=True, timeout=60)
    d = json.loads(r.stdout or "{}") if r.returncode == 0 else {}
    rows = [s for s in d.get("streams") or [] if not (s.get("disposition") or {}).get("attached_pic")]
    v, a = (next((s for s in rows if s.get("codec_type") == t), None) for t in ("video", "audio"))
    fmt = str((d.get("format") or {}).get("format_name") or "")
    still = bool(re.search(r"image2|_pipe|gif", fmt)) or (v or {}).get("codec_name") in ("webp", "png", "gif")
    real = "image" if v and still else "video" if v else "audio" if a else None
    if real != kind:
        raise LookError("BAD_MEDIA", f"{name} 的内容和扩展名对不上，没有收下" if real else f"{name} 打不开，可能已损坏或格式不对")
    sec = float((d.get("format") or {}).get("duration") or (v or a).get("duration") or 0)
    out: dict[str, Any] = {"mime": MIME[ext]}
    if v:
        w, h = int(v.get("width") or 0), int(v.get("height") or 0)
        turn = _orientation(path) if kind == "image" else 1
        spin = abs(int(next((x["rotation"] for x in v.get("side_data_list") or [] if "rotation" in x), 0))) % 180
        if turn >= 5 or spin == 90:
            w, h = h, w
        if not w or not h:
            raise LookError("BAD_MEDIA", f"{name} 读不出尺寸，可能已损坏")
        out |= {"width": w, "height": h, "codec": v.get("codec_name"), **({"orientation": turn} if turn > 1 else {})}
    if kind == "video" or v and v.get("codec_name") == "gif" and sec > 0.05:
        num, _, den = str(v.get("avg_frame_rate") or "0/1").partition("/")
        out |= {"durationMs": round(sec * 1000), "fps": round(float(num) / float(den or 1), 3) if float(den or 1) else 0, "hasAudio": bool(a), **({"animated": True} if kind == "image" else {})}
    if kind == "audio":
        out |= {"durationMs": round(sec * 1000), "hasAudio": True, "codec": a.get("codec_name")}
    if kind in ("video", "audio") and not out["durationMs"]:
        raise LookError("BAD_MEDIA", f"{name} 读不出时长，可能没有录完整")
    return out


def _derive(path: Path, row: dict[str, Any]) -> None:
    """封面，以及浏览器放不了的编码另存一份能放的。原件不动。"""
    poster, play = path.with_suffix(".poster.jpg"), path.with_suffix(".play.mp4")
    src = ["-protocol_whitelist", "file", "-i", str(path)]
    if row["kind"] in ("image", "video") and not poster.exists():
        turn = [TURN[row["orientation"]]] if row.get("orientation") in TURN else []
        tmp = path.with_suffix(".poster.tmp.jpg")
        at = ["-ss", f"{min(row['durationMs'] / 2000, 1.0):.2f}"] if row["kind"] == "video" else []
        extra = ["-noautorotate"] if turn else []
        ffmpeg(*at, *extra, *src, "-frames:v", "1", "-vf", ",".join([*turn, "scale='min(960,iw)':-2"]), "-q:v", "4", str(tmp))
        tmp.replace(poster)
    if row["kind"] == "video" and row.get("codec") not in PLAYS and not play.exists():
        def run() -> None:
            tmp = path.with_suffix(".play.tmp.mp4")
            try:
                ffmpeg(*src, "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", str(tmp), timeout=900)
                tmp.replace(play)
            except (LookError, subprocess.TimeoutExpired):
                tmp.unlink(missing_ok=True)
        threading.Thread(target=run, daemon=True).start()


def upload(root: Path, stream: BinaryIO, length: int, name: str, owner: str = OWNER) -> dict[str, Any]:
    """收一个文件：边读边写盘，按真实内容核对。返回上传号，提交时再决定归到哪条收录。"""
    name = Path(str(name or "").replace("\\", "/")).name[:160]
    ext = Path(name).suffix.lower()
    kind = EXT.get(ext)
    if not kind:
        raise LookError("INVALID_INPUT", f"{name or '这个文件'} 的格式还不支持。可以截图、录屏，或把代码存成文本再收")
    if length <= 0:
        raise LookError("INVALID_INPUT", f"{name} 是空文件")
    if length > LIMITS[kind]:
        raise LookError("TOO_LARGE", f"{name} 有 {length / MB:.0f} MB，{KIND_NAMES[kind]}最大 {LIMITS[kind] // MB} MB", 413)
    d = home(root, owner) / "staging"
    d.mkdir(parents=True, exist_ok=True)
    uid = f"UP-{os.urandom(8).hex()}"
    tmp, h, left = d / f"{uid}{ext}", hashlib.sha256(), length
    try:
        with tmp.open("wb") as f:
            while left > 0:
                part = stream.read(min(1 << 20, left))
                if not part:
                    raise LookError("UPLOAD_BROKEN", f"{name} 没有传完，请重试", 400)
                h.update(part)
                f.write(part)
                left -= len(part)
        row = {"uploadId": uid, "name": name, "kind": kind, "ext": ext, "bytes": length, "sha": h.hexdigest(), **_describe(tmp, name, kind)}
        keep = blob(root, row["sha"], owner)
        keep.parent.mkdir(parents=True, exist_ok=True)
        if keep.exists():
            tmp.unlink()
        else:
            tmp.replace(keep)
        _derive(keep, row)
        write(d / f"{uid}.json", {**row, "at": stamp()})
    finally:
        tmp.unlink(missing_ok=True)
    return {**row, "limit": LIMITS[kind], "duplicates": same(root, sha=row["sha"], owner=owner)}


def same(root: Path, *, sha: str = "", url: str = "", owner: str = OWNER) -> list[dict[str, Any]]:
    """内容相同才算重复。名字一样、内容不同的不算。"""
    out = []
    for s in sources(root, owner):
        if s["status"] == "deleted":
            continue
        for x in inputs(root, s["id"], owner=owner)["inputs"]:
            if sha and x.get("sha") == sha or url and x.get("url") and plain_url(x["url"]) == url:
                out.append({"sourceId": s["id"], "title": s["title"], "at": s["createdAt"], "status": s["status"]})
                break
    return out


def plain_url(url: str) -> str:
    """比对用的规范写法。只去掉片段和跟踪参数，会影响内容的查询参数保留。"""
    u = urllib.parse.urlsplit(str(url or "").strip())
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password:
        raise LookError("INVALID_INPUT", "链接要以 http 或 https 开头，且不带账号密码")
    q = [(k, v) for k, v in urllib.parse.parse_qsl(u.query, keep_blank_values=True) if not TRACKERS.match(k)]
    port = f":{u.port}" if u.port and (u.scheme, u.port) not in (("http", 80), ("https", 443)) else ""
    return urllib.parse.urlunsplit((u.scheme, u.hostname.lower() + port, u.path.rstrip("/") or "/", urllib.parse.urlencode(q), ""))


# ---------------------------------------------------------------- 选区

def clean_focus(raw: Any, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """选区：整件、矩形（按转正后的画面，0–1）、时间（整数毫秒，不含末尾）、代码行、网页组件。"""
    known, out = {r["id"]: r for r in rows}, []
    if not isinstance(raw or [], list) or len(raw or []) > 40:
        raise LookError("INVALID_INPUT", "选区最多 40 处")
    for n, f in enumerate(raw or [], 1):
        x = known.get((f or {}).get("inputId")) if isinstance(f, dict) else None
        kind = (f or {}).get("kind") if isinstance(f, dict) else None
        if not x:
            raise LookError("INVALID_INPUT", f"第 {n} 处选区没有对应的素材")
        row = {"id": f"p{n}", "inputId": x["id"], "kind": kind, **({"note": str(f["note"])[:200]} if f.get("note") else {})}
        if kind == "whole":
            pass
        elif kind == "rect" and x["kind"] in ("image", "video"):
            v = [f.get(k) for k in "xywh"]
            if any(not isinstance(i, (int, float)) or isinstance(i, bool) for i in v) or v[0] < 0 or v[1] < 0 or v[2] <= 0 or v[3] <= 0 or v[0] + v[2] > 1.0001 or v[1] + v[3] > 1.0001:
                raise LookError("INVALID_INPUT", f"第 {n} 处圈选超出了画面")
            row |= {k: round(float(i), 5) for k, i in zip("xywh", v)}
            if type(f.get("atMs")) is int and 0 <= f["atMs"] < (x.get("durationMs") or 1):
                row["atMs"] = f["atMs"]
        elif kind == "time" and x.get("durationMs"):
            a, b = f.get("startMs"), f.get("endMs")
            if type(a) is not int or type(b) is not int or not 0 <= a < b or b > x["durationMs"]:
                raise LookError("INVALID_INPUT", f"第 {n} 处时间段要在 0 到 {x['durationMs'] / 1000:.1f} 秒之间，且结束晚于开始")
            row |= {"startMs": a, "endMs": b}
        elif kind == "lines" and x.get("lines"):
            a, b = f.get("startLine"), f.get("endLine")
            if type(a) is not int or type(b) is not int or not 1 <= a <= b <= x["lines"]:
                raise LookError("INVALID_INPUT", f"第 {n} 处行号要在 1 到 {x['lines']} 之间")
            row |= {"startLine": a, "endLine": b}
        elif kind == "component" and x["kind"] in ("web", "link"):
            if not str(f.get("locator") or "").strip():
                raise LookError("INVALID_INPUT", f"第 {n} 处组件要写清是页面上的哪一块")
            row |= {k: str(f.get(k) or "")[:300] for k in ("snapshotId", "locator", "state")}
        else:
            raise LookError("INVALID_INPUT", f"第 {n} 处选区不适用于{KIND_NAMES[x['kind']]}")
        out.append(row)
    return out or [{"id": f"p{n}", "inputId": r["id"], "kind": "whole"} for n, r in enumerate(rows, 1)]


# ---------------------------------------------------------------- 收录

def words(raw: Any, what: str, limit: int = 20) -> list[str]:
    if isinstance(raw, str):
        raw = re.split(r"[、,，;；\n]", raw)
    if not isinstance(raw or [], list) or len(raw or []) > limit:
        raise LookError("INVALID_INPUT", f"“{what}”最多 {limit} 条")
    return list(dict.fromkeys(str(x).strip()[:80] for x in raw or [] if str(x).strip()))


def _rows(root: Path, raw: Any, owner: str) -> list[dict[str, Any]]:
    if not isinstance(raw or [], list) or len(raw or []) > MAX_BATCH:
        raise LookError("INVALID_INPUT", f"一条收录最多放 {MAX_BATCH} 个素材")
    out = []
    for n, x in enumerate(raw or [], 1):
        x = x if isinstance(x, dict) else {}
        base = {"id": f"i{n}", "canRead": True, "canRedistribute": bool(x.get("canRedistribute")), **({"note": str(x["note"])[:200]} if x.get("note") else {})}
        if uid := x.get("uploadId"):
            rec = lib.read_json(home(root, owner) / "staging" / f"{uid}.json") if re.fullmatch(r"UP-[0-9a-f]{16}", str(uid)) else None
            if not rec or not blob(root, rec["sha"], owner).is_file():
                raise LookError("MEDIA_UNAVAILABLE", "有文件没有传完或已经清理，请重新选择", 409)
            out.append({**base, **{k: v for k, v in rec.items() if k not in ("uploadId", "at")}})
        elif x.get("keep"):  # 补料时沿用旧版里的素材
            out.append({**x["keep"], "id": base["id"]})
        elif x.get("url"):
            plain_url(x["url"])
            out.append({**base, "kind": "link", "name": urllib.parse.urlsplit(x["url"]).hostname, "url": str(x["url"]).strip()[:2000]})
        elif str(x.get("text") or "").strip():
            out.append({**base, "kind": "text", "name": "文字", "text": str(x["text"]).strip()[:20000]})
        elif str(x.get("code") or "").strip():
            raw_code = str(x["code"]).encode("utf-8")
            kind = "web" if re.search(r"<(html|body|!doctype)", x["code"], re.I) else "code"
            if len(raw_code) > LIMITS[kind]:
                raise LookError("TOO_LARGE", "代码超过 5 MB", 413)
            sha = hashlib.sha256(raw_code).hexdigest()
            f = blob(root, sha, owner)
            f.parent.mkdir(parents=True, exist_ok=True)
            if not f.exists():
                f.write_bytes(raw_code)
            out.append({**base, "kind": kind, "name": str(x.get("name") or "粘贴的代码")[:120], "ext": ".txt", "bytes": len(raw_code), "sha": sha, "lines": x["code"].count("\n") + 1, "mime": "text/plain; charset=utf-8"})
        else:
            raise LookError("INVALID_INPUT", f"第 {n} 个素材是空的")
    return out


def _title(given: str, rows: list[dict[str, Any]], intent: str) -> str:
    if given.strip():
        return given.strip()[:60]
    for r in rows:
        if r.get("sha") and r["name"] != "粘贴的代码":
            return Path(r["name"]).stem[:60]
    host = next((r["name"] for r in rows if r["kind"] == "link"), "")
    first = re.split(r"[。；！？\n]", intent.strip() or next((r["text"] for r in rows if r["kind"] == "text"), ""))[0]
    return (host or first[:30] or "未命名收录")


def _next(d: Path, prefix: str) -> str:
    """当天的下一个编号。删掉的也算用过，旧作品里的引用不会指到别的内容。"""
    day = clock().astimezone().strftime("%Y%m%d")
    used = [int(p.name.split("-")[2].split(".")[0]) for where in (d, d.parent / "trash") for p in where.glob(f"{prefix}-{day}-*")]
    return f"{prefix}-{day}-{max(used, default=0) + 1:02}"


def _by_request(root: Path, key: str, owner: str) -> dict[str, Any] | None:
    """断网重试会带同一个键。对照存在档案里，写到一半断电也认得出。"""
    for s in sources(root, owner):
        for f in (folder(root, s["id"], owner) / "inputs").glob("r*.json"):
            row = lib.read_json(f) or {}
            if row.get("requestKey") == key:
                return {**row, "sourceId": s["id"]}
    return None


def capture(root: Path, b: dict[str, Any], owner: str = OWNER, by: str = "user") -> dict[str, Any]:
    """收一条灵感：先写档案，再建任务。两步之间断了，下次读取会补建。"""
    from tools import research_tasks as rt
    key = str(b.get("requestKey") or "")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,80}", key):
        raise LookError("INVALID_INPUT", "缺少请求键，请刷新页面再试")
    ask = {k: b.get(k) for k in ("inputs", "intent", "exclude", "title", "focus", "targets", "duplicate", "sourceId")}
    digest = _cache.hash_payload(ask)
    with lock(root, owner):
        if old := _by_request(root, key, owner):
            if old["requestSha"] != digest:
                raise LookError("KEY_CONFLICT", "这次提交和之前同一次的内容不一样，请刷新页面再试", 409)
            return {**receipt(root, old["sourceId"], old["revision"], owner), "repeated": True}
        rows = _rows(root, b.get("inputs"), owner)
        intent = str(b.get("intent") or "").strip()[:4000]
        if not rows and intent:  # 只有一句想法也能收
            rows = [{"id": "i1", "kind": "text", "name": "文字", "text": intent, "canRead": True, "canRedistribute": False}]
        if not rows:
            raise LookError("INVALID_INPUT", "先放一个文件、一个链接，或写一句话")
        targets = b.get("targets") or ["general", "code", "video"]
        if not isinstance(targets, list) or set(targets) - set(TARGETS):
            raise LookError("INVALID_INPUT", "用途不在可选范围里")
        body = {"intent": intent, "exclude": words(b.get("exclude"), "不要什么"), "targets": targets, "inputs": rows, "focus": clean_focus(b.get("focus"), rows)}
        twins = {t["sourceId"]: t for r in rows for t in same(root, sha=r.get("sha", ""), url=plain_url(r["url"]) if r.get("url") else "", owner=owner)}
        choice = b.get("duplicate")
        if twins and choice not in ("link", "version", "separate"):
            raise LookError("DUPLICATE", "这份素材收过了", 409, list(twins.values()))
        if twins and choice in ("link", "version"):
            sid = b.get("sourceId") if b.get("sourceId") in twins else next(iter(twins))
            if choice == "link":
                return {**receipt(root, sid, source(root, sid, owner)["revision"], owner), "linked": True}
            return _revise(root, sid, {**body, "requestKey": key, "requestSha": digest}, owner, by)
        d = home(root, owner) / "sources"
        sid = _next(d, "RS")
        write(d / sid / "inputs/r001.json", {"revision": 1, "at": stamp(), "by": by, **body, "requestKey": key, "requestSha": digest})
        write(d / sid / "source.json", {"id": sid, "owner": owner, "title": _title(str(b.get("title") or ""), rows, intent), "createdAt": stamp(), "updatedAt": stamp(), "status": "active", "pinned": False,
                                        "revision": 1, "usable": None, "revoked": False})
        rt.ensure(root, sid, owner)
        out = receipt(root, sid, 1, owner)
    sweep_uploads(root, owner)
    return out


def receipt(root: Path, sid: str, rev: int, owner: str) -> dict[str, Any]:
    from tools import research_tasks as rt
    t = next((t for t in rt.of_source(root, sid, owner) if t["revision"] == rev), None)
    return {"sourceId": sid, "revision": rev, "taskId": t["id"] if t else None, "title": source(root, sid, owner)["title"]}


def _revise(root: Path, sid: str, body: dict[str, Any], owner: str, by: str) -> dict[str, Any]:
    """交来的东西变了就是新的一版：旧任务作废，新版重新排队。旧版原样留着。"""
    from tools import research_tasks as rt
    d, s = folder(root, sid, owner), source(root, sid, owner)
    if s["status"] != "active" or s["revoked"]:
        raise LookError("STALE_REVISION", "这条收录已归档，先恢复再改", 409)
    n = s["revision"] + 1
    write(d / "inputs" / f"r{n:03}.json", {"revision": n, "at": stamp(), "by": by, **body})
    write(d / "source.json", {**s, "revision": n, "updatedAt": stamp()})
    rt.close_active(root, sid, owner, "换了新的素材或要求", keep_revision=n)
    rt.ensure(root, sid, owner)
    return receipt(root, sid, n, owner)


def amend(root: Path, sid: str, b: dict[str, Any], owner: str = OWNER, by: str = "user") -> dict[str, Any]:
    """改原话、改选区、补素材。只改标题不用重新分析。"""
    with lock(root, owner):
        s, cur = source(root, sid, owner), inputs(root, sid, owner=owner)
        if b.get("baseRevision") not in (None, s["revision"]):
            raise LookError("STALE_REVISION", "这条收录刚被改过，请刷新后再改", 409)
        if "title" in b and str(b["title"]).strip():
            s = {**s, "title": str(b["title"]).strip()[:60], "updatedAt": stamp()}
            write(folder(root, sid, owner) / "source.json", s)
        if not {"intent", "exclude", "focus", "add", "drop"} & set(b):
            return receipt(root, sid, s["revision"], owner)
        kept = [x for x in cur["inputs"] if x["id"] not in (b.get("drop") or [])]
        rows = _rows(root, [*[{"keep": x} for x in kept], *(b.get("add") or [])], owner)
        ids = {x["id"]: r["id"] for x, r in zip(kept, rows)}  # 删掉一件后编号会前移，选区跟着换
        focus = b["focus"] if "focus" in b else [{**f, "inputId": ids[f["inputId"]]} for f in cur["focus"] if f["inputId"] in ids]
        body = {"intent": str(b.get("intent", cur["intent"])).strip()[:4000], "exclude": words(b.get("exclude", cur["exclude"]), "不要什么"), "targets": b.get("targets") or cur["targets"],
                "inputs": rows, "focus": clean_focus(focus, rows)}
        if not rows:
            raise LookError("INVALID_INPUT", "至少留一个素材")
        if all(body[k] == cur[k] for k in body):
            return receipt(root, sid, s["revision"], owner)
        return _revise(root, sid, body, owner, by)


# ---------------------------------------------------------------- 整理

def mark(root: Path, sid: str, action: str, owner: str = OWNER) -> dict[str, Any]:
    from tools import research_tasks as rt
    with lock(root, owner):
        d, s = folder(root, sid, owner), source(root, sid, owner)
        if action in ("pin", "unpin"):
            s["pinned"] = action == "pin"
        elif action == "archive":
            s["status"] = "archived"
            rt.close_active(root, sid, owner, "收录已归档")
        elif action == "restore":
            s["status"] = "active"  # 恢复后不自动排队，要不要重新分析由用户决定
        elif action in ("revoke", "allow"):
            s["revoked"] = action == "revoke"
            if s["revoked"]:
                rt.close_active(root, sid, owner, "已停止授权")
        else:
            raise LookError("INVALID_INPUT", "没有这个操作")
        s["updatedAt"] = stamp()
        write(d / "source.json", s)
        return s


def used_by(root: Path, sid: str) -> dict[str, list[str]]:
    """哪些作品和配方引用了它。删除前给用户看。"""
    has = lambda sel: any(str(r.get("ref") or "").startswith(sid + "@") for e in (sel or {}).get("entries") or [] for r in e.get("rules") or [])
    works = [f.parents[2].name for f in Path(root).glob("projects/*/review/look/head.json")
             if has((lib.read_json(f.parent / f"r{(lib.read_json(f, {}) or {}).get('revision') or 0:03}.json", {}) or {}).get("selection"))]
    from tools import look_resolve
    return {"projects": sorted(works), "recipes": [r["name"] for r in look_resolve.recipes(root) if has(r["selection"])]}


def remove(root: Path, sid: str, owner: str = OWNER, confirm: bool = False) -> dict[str, Any]:
    """删除：移进研究室自己的回收处，立即停止搜索、预览和取用。原件若被别的收录共用，不受影响。"""
    from tools import research_tasks as rt
    with lock(root, owner):
        d = folder(root, sid, owner)
        impact = used_by(root, sid)
        if not confirm:
            return {"sourceId": sid, "impact": impact, "done": False}
        rt.close_active(root, sid, owner, "收录已删除")
        bin_ = home(root, owner) / "trash" / f"{sid}-{clock().strftime('%H%M%S%f')}"
        bin_.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(d), str(bin_))
        return {"sourceId": sid, "impact": impact, "done": True}


# ---------------------------------------------------------------- 确认后的规则

def cards(root: Path, sid: str, owner: str = OWNER) -> list[dict[str, Any]]:
    return numbered(folder(root, sid, owner) / "cards", "v")


def usable(root: Path, sid: str, version: int | None = None, owner: str = OWNER) -> dict[str, Any]:
    """给作品选择用。撤权或删除后一律当作没有，由作品里存的原文兜底。"""
    s = source(root, sid, owner)
    if s["revoked"]:
        raise missing(sid)
    n = version or s["usable"]
    card = lib.read_json(folder(root, sid, owner) / "cards" / f"v{n:03}.json") if n else None
    if not card or not card.get("rules"):
        raise LookError("ASSET_NOT_FOUND", "这条收录还没有确认过的规则", 404)
    return card


def media_file(root: Path, sid: str, rev: int, input_id: str, part: str, owner: str = OWNER) -> tuple[Path, dict[str, Any]]:
    """取原件、封面或可播放副本。撤权后立即取不到。"""
    s = source(root, sid, owner)
    if s["revoked"]:
        raise LookError("MEDIA_UNAVAILABLE", "这份素材已停止使用", 404)
    x = next((i for i in inputs(root, sid, rev, owner)["inputs"] if i["id"] == input_id and i.get("sha")), None)
    if not x:
        raise LookError("MEDIA_UNAVAILABLE", "素材不可用", 404)
    f = blob(root, x["sha"], owner)
    f = {"file": f, "poster": f.with_suffix(".poster.jpg"), "play": f.with_suffix(".play.mp4")}.get(part, f)
    if part not in ("file", "poster", "play") or not f.is_file():
        raise LookError("MEDIA_UNAVAILABLE", "素材不可用", 404)
    return f, x


def sweep_uploads(root: Path, owner: str = OWNER, hours: int = 24) -> int:
    """传了但没提交的文件，过一天清掉。只删没有任何收录或试做引用的。"""
    d, n = home(root, owner) / "staging", 0
    if not d.is_dir():
        return 0
    with lock(root, owner):
        used = {x["sha"] for where in ("sources", "trash") for f in (home(root, owner) / where).glob("*/inputs/r*.json") for x in lib.read_json(f)["inputs"] if x.get("sha")}
        used |= {x["sha"] for f in (home(root, owner) / "trials").glob("TR-*.json") for x in lib.read_json(f)["files"] if x.get("sha")}
        for f in d.glob("UP-*.json"):
            row = lib.read_json(f)
            if when(row["at"]) + timedelta(hours=hours) > clock():
                continue
            f.unlink()
            fresh = any((lib.read_json(o) or {}).get("sha") == row["sha"] for o in d.glob("UP-*.json"))
            if row["sha"] not in used and not fresh:
                b = blob(root, row["sha"], owner)
                for x in (b, b.with_suffix(".poster.jpg"), b.with_suffix(".play.mp4")):
                    x.unlink(missing_ok=True)
                n += 1
    return n
