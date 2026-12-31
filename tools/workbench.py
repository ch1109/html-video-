#!/usr/bin/env python3
"""AI Video Studio 本地创作工作台 HTTP 服务与 CLI（S4）。

用法：
  .venv/bin/python tools/workbench.py --port 4173 --open
  .venv/bin/python tools/workbench.py --export-static PROJECT-CRS-16X9-DIRECTOR
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
import time
import threading
import urllib.parse
import webbrowser
from email.parser import BytesParser
from email.policy import default as email_default_policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import workbench_api as api  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CHUNK_SIZE = 65536
# 沙箱 iframe（不透明源）里 @font-face 需要 CORS；字体不含隐私，只对它们放开（S14 实时舞台）
FONT_CORS_EXTS = frozenset({".woff", ".woff2", ".ttf", ".otf"})

EXTRA_MIME = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
    ".mkv": "video/x-matroska",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".otf": "font/otf",
    ".ttf": "font/ttf",
    ".woff2": "font/woff2",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


def parse_range_header(header: str | None, total_size: int) -> tuple[int, int] | None:
    """解析单段 HTTP Range 头；返回闭区间 (start, end)，无 Range 返回 None，非法越界抛 ValueError。"""
    if not header:
        return None
    m = RANGE_RE.match(header.strip())
    if not m:
        raise ValueError("INVALID_RANGE")
    start_s, end_s = m.group(1), m.group(2)
    if total_size <= 0:
        raise ValueError("RANGE_OUT_OF_BOUNDS")
    if start_s == "" and end_s == "":
        raise ValueError("INVALID_RANGE")
    if start_s == "":
        suffix = int(end_s)
        if suffix <= 0:
            raise ValueError("RANGE_OUT_OF_BOUNDS")
        start = max(0, total_size - suffix)
        end = total_size - 1
    else:
        start = int(start_s)
        end = int(end_s) if end_s != "" else total_size - 1
        if start >= total_size or end < start:
            raise ValueError("RANGE_OUT_OF_BOUNDS")
        end = min(end, total_size - 1)
    return start, end


def parse_multipart_form(content_type: str, body: bytes) -> tuple[dict[str, str], dict[str, tuple[str, bytes]]]:
    """用 Python 3.11 标准库 email.parser 解析 multipart/form-data，不依赖废弃 cgi 模块。"""
    raw = b"Content-Type: " + content_type.encode("latin-1") + b"\r\nMIME-Version: 1.0\r\n\r\n" + body
    msg = BytesParser(policy=email_default_policy).parsebytes(raw)
    fields: dict[str, str] = {}
    files: dict[str, tuple[str, bytes]] = {}
    if not msg.is_multipart():
        return fields, files
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        filename = part.get_filename()
        payload = part.get_payload(decode=True) or b""
        if filename:
            files[name] = (filename, payload)
        else:
            charset = part.get_content_charset() or "utf-8"
            fields[name] = payload.decode(charset, errors="replace")
    return fields, files


def _guess_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in EXTRA_MIME:
        return EXTRA_MIME[ext]
    mt, _ = mimetypes.guess_type(str(path))
    return mt or "application/octet-stream"


class WorkbenchServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64

    def __init__(self, server_address: tuple[str, int], root: Path, ui_dir: Path):
        self.studio_root = root.resolve()
        self.ui_dir = ui_dir.resolve()
        self.job_manager = api.JobManager(self.studio_root)
        super().__init__(server_address, WorkbenchHandler)


_LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def _parse_host_only(raw: str) -> str:
    val = raw.strip().lower()
    if val.startswith("["):
        end = val.find("]")
        return val[1:end] if end != -1 else val
    return val.split(":", 1)[0]


def _verify_local_origin(headers: Any) -> None:
    """阻止外部网页通过跨站 POST/PUT/PATCH/DELETE 触发本地接口或付费修订。"""
    host_hdr = headers.get("Host")
    if host_hdr and _parse_host_only(str(host_hdr)) not in _LOCAL_HOSTS:
        raise api.WorkbenchError("CSRF_HOST_FORBIDDEN", f"非法 Host 头：{host_hdr}", 403)
    origin = headers.get("Origin")
    if origin is not None:
        o_str = str(origin).strip()
        if not o_str or o_str.lower() == "null":
            raise api.WorkbenchError("CSRF_ORIGIN_FORBIDDEN", "禁止空或 null Origin 调用写接口", 403)
        parsed = urllib.parse.urlsplit(o_str)
        if (parsed.hostname or "").lower() not in _LOCAL_HOSTS:
            raise api.WorkbenchError("CSRF_ORIGIN_FORBIDDEN", f"禁止跨站来源调用本地工作台：{o_str}", 403)
        return
    referer = headers.get("Referer")
    if referer:
        parsed = urllib.parse.urlsplit(str(referer).strip())
        if (parsed.hostname or "").lower() not in _LOCAL_HOSTS:
            raise api.WorkbenchError("CSRF_ORIGIN_FORBIDDEN", f"禁止跨站 Referer 调用本地工作台：{referer}", 403)


class WorkbenchHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # 仅在显式开启 verbose 时打印访问日志，保持 CLI 安静
        if getattr(self.server, "verbose", False):
            super().log_message(format, *args)

    @property
    def root(self) -> Path:
        return self.server.studio_root  # type: ignore[attr-defined]

    @property
    def ui_dir(self) -> Path:
        return self.server.ui_dir  # type: ignore[attr-defined]

    @property
    def jobs(self) -> api.JobManager:
        return self.server.job_manager  # type: ignore[attr-defined]

    def _send_json(self, status: int, data: Any) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(raw)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _read_json_body(self) -> Any:
        raw_len = self.headers.get("Content-Length") or "0"
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise api.WorkbenchError("INVALID_CONTENT_LENGTH", f"非法 Content-Length：{raw_len}", 400) from exc
        if length < 0:
            raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "Content-Length 不能为负数", 400)
        if length == 0:
            return {}
        ctype = (self.headers.get("Content-Type") or "").lower()
        if "application/json" not in ctype:
            raise api.WorkbenchError("INVALID_CONTENT_TYPE", "JSON 接口须使用 Content-Type: application/json", 415)
        if length > 20 * 1024 * 1024:
            raise api.WorkbenchError("PAYLOAD_TOO_LARGE", "JSON 请求体过大", 413)
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise api.WorkbenchError("INVALID_JSON", f"JSON 解析失败：{exc}", 400)

    def _serve_file(self, target: Path, *, allow_range: bool = True, mime: str = "", headers: dict[str, str] | None = None) -> None:
        if not target.is_file():
            self._send_json(404, {"ok": False, "code": "NOT_FOUND", "error": "文件不存在"})
            return
        size = target.stat().st_size
        mime = mime or _guess_mime(target)
        headers = headers or {"Cache-Control": "no-cache"}
        cors_font = target.suffix.lower() in FONT_CORS_EXTS
        range_hdr = self.headers.get("Range") if allow_range else None

        try:
            byte_range = parse_range_header(range_hdr, size)
        except ValueError:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if byte_range is not None:
            start, end = byte_range
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", mime)
            if target.suffix.lower()=='.svg':
                self.send_header('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(length))
            for k, v in headers.items():
                self.send_header(k, v)
            if cors_font:
                self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
        else:
            start, length = 0, size
            self.send_response(200)
            self.send_header("Content-Type", mime)
            if target.suffix.lower()=='.svg':
                self.send_header('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            for k, v in headers.items():
                self.send_header(k, v)
            if cors_font:
                self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()

        if self.command == "HEAD":
            return

        try:
            with target.open("rb") as fp:
                fp.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fp.read(min(CHUNK_SIZE, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _send_sandboxed(self, page: str, csp: str) -> None:
        raw = page.encode("utf-8")
        self.send_response(200)
        for k, v in (("Content-Type", "text/html; charset=utf-8"), ("Content-Length", str(len(raw))), ("Cache-Control", "no-store"),
                     ("Content-Security-Policy", csp), ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer")):
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(raw)

    def _dispatch(self, method: str) -> None:
        if method not in ("GET", "HEAD", "OPTIONS"):
            _verify_local_origin(self.headers)
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)
        qs = urllib.parse.parse_qs(parsed.query)

        # 1. 前端静态页与资源
        if method in ("GET", "HEAD") and path == "/":
            self._serve_file(self.ui_dir / "index.html", allow_range=False)
            return
        if method in ("GET", "HEAD") and path.startswith("/assets/"):
            rel = path[len("/assets/"):]
            # 历史原型页不再通过生产静态路由对外暴露
            if rel == "prototypes" or rel.startswith("prototypes/"):
                self._send_json(404, {"error": "原型页已从生产路由下线"})
                return
            # 仅在预构建产物缺失时兜底编译，避免 GET 请求产生写盘副作用
            if rel == "editor/build/app.js" and not (self.ui_dir / "editor/build/app.js").is_file():
                from tools.edit import build_ui
                build_ui()
            if rel in ("three/three.core.js","three/three.module.js"):
                target = ROOT / "node_modules/three/build" / Path(rel).name
            else:
                target = api.safe_resolve(self.ui_dir, rel)
            self._serve_file(target, allow_range=False)
            return

        # 2. 仓内文件与 Range 视频流
        m = re.fullmatch(r"/preview/([^/]+)/stage\.html", path)
        if m and method in ("GET", "HEAD"):
            html = api.stage_html(self.root, m.group(1), (qs.get("cues") or [None])[0], (qs.get("text") or [None])[0])
            raw = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(raw)
            return

        if method in ("GET", "HEAD") and path.startswith("/files/"):
            rel = path[len("/files/"):]
            target = api.safe_resolve(self.root, rel)
            self._serve_file(target, allow_range=True)
            return

        # S30 风格与动效库：样片页与外部代码页都带沙箱响应头，直接打开地址也拿不到工作台身份
        m = re.fullmatch(r"/looks/(stage|code)/([SENT][0-9]{3,5}(?:-[2-9])?)\.html", path)
        if m and method == "GET":
            from tools import look_api, look_samples
            q = {k: v[0] for k, v in qs.items()}
            own = m.group(1) == "stage"
            try:
                page = look_api.stage(self.root, m.group(2), q) if own else look_api.code_page(self.root, m.group(2))
            except look_api.LookError as exc:
                if not own:
                    raise
                page = look_samples.failed(str(exc))  # 舞台嵌在页面里，出错也要是一页能报告原因的网页
            origin = f"http://{self.headers.get('Host')}"
            self._send_sandboxed(page, look_samples.CSP.format(origin=origin) if own else look_samples.CSP_UNTRUSTED)
            return
        if method == "GET" and path == "/api/looks":
            from tools import look_api
            self._send_json(200, look_api.catalog(self.root, {k: v[0] for k, v in qs.items()}))
            return
        m = re.fullmatch(r"/api/looks/([SENT][0-9]{3,5})", path)
        if m and method == "GET":
            from tools import look_api
            self._send_json(200, look_api.detail(self.root, m.group(1), int((qs.get("revision") or ["0"])[0]) or None, view=(qs.get("view") or [""])[0], entry=(qs.get("entry") or [""])[0]))
            return
        m = re.fullmatch(r"/api/looks/([a-zA-Z]+)", path)
        if m and method == "POST":
            from tools import look_api
            self._send_json(200, look_api.act(self.root, m.group(1), self._read_json_body()))
            return
        # S34 我的研究室：素材走专用地址并带限制头，/files/ 不提供这个目录。读取也核对来源，防止外部网页冒充本机
        if path.startswith(("/research/", "/api/research")):
            _verify_local_origin(self.headers)
        m = re.fullmatch(r"/research/media/(RS-[0-9]{8}-[0-9]{2,4})/r([0-9]{1,4})/(i[0-9]{1,3})/(file|poster|play)", path)
        if m and method == "GET":
            from tools import research_api
            target, mime = research_api.media(self.root, m.group(1), int(m.group(2)), m.group(3), m.group(4))
            self._serve_file(target, mime=mime, headers=research_api.HEADERS)
            return
        m = re.fullmatch(r"/research/run/(RS-[0-9]{8}-[0-9]{2,4})/r([0-9]{1,4})/(i[0-9]{1,3})\.html", path)
        if m and method == "GET":
            from tools import look_samples, look_web
            self._send_sandboxed(look_web.research(self.root, m.group(1), int(m.group(2)), m.group(3)), look_samples.CSP_UNTRUSTED)
            return
        m = re.fullmatch(r"/research/trials/(TR-[0-9]{8}-[0-9]{2,4})/(i[0-9]{1,3})/(file|poster|play)", path)
        if m and method == "GET":
            from tools import look_trials, research_api
            target, mime = look_trials.media(self.root, *m.groups())
            self._serve_file(target, mime=mime, headers=research_api.HEADERS)
            return
        m = re.fullmatch(r"/research/packs/(PK-[0-9]{8}-[0-9]{2,4})\.zip", path)
        if m and method == "GET":
            from tools import research, research_api
            self._serve_file(research.home(self.root) / "packs" / f"{m.group(1)}.zip", allow_range=False, mime="application/zip", headers={**research_api.HEADERS, "Content-Disposition": f'attachment; filename="{m.group(1)}.zip"'})
            return
        if method == "GET" and path == "/api/research":
            from tools import research_review
            self._send_json(200, research_review.listing(self.root, (qs.get("view") or ["all"])[0], (qs.get("q") or [""])[0]))
            return
        m = re.fullmatch(r"/api/research/(RS-[0-9]{8}-[0-9]{2,4})", path)
        if m and method == "GET":
            from tools import research_review
            self._send_json(200, research_review.detail(self.root, m.group(1)))
            return
        if method == "PUT" and path == "/api/research/upload":
            from tools import research
            length = self.headers.get("Content-Length") or ""
            try:
                row = research.upload(self.root, self.rfile, int(length) if length.isdigit() else 0, urllib.parse.unquote(self.headers.get("X-File-Name") or ""))
            except Exception:
                self.close_connection = True  # 没读完的内容不能留给下一个请求
                raise
            self._send_json(200, row)
            return
        m = re.fullmatch(r"/api/research/([a-z]+)", path)
        if m and method == "POST":
            from tools import research_api
            self._send_json(200, research_api.act(self.root, m.group(1), self._read_json_body()))
            return
        m = re.fullmatch(r"/api/projects/([^/]+)/look/([a-z]+)", path)
        if m and method == "POST":
            from tools import look_api
            self._send_json(200, look_api.project_act(self.root, m.group(1), m.group(2), self._read_json_body()))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/edit/([a-z]+)", path)
        if m and method == "POST":
            from tools import edit
            pid, action = m.groups()
            if action == "upload":
                length = int(self.headers.get("Content-Length") or 0)
                if not 0 < length <= api.MAX_UPLOAD_BYTES + 1048576:
                    raise api.WorkbenchError("UPLOAD_SIZE", "文件为空或超出上传限制", 413)
                fields, files = parse_multipart_form(self.headers.get("Content-Type", ""), self.rfile.read(length))
                if "file" not in files:
                    raise api.WorkbenchError("FILE_MISSING", "请选择文件")
                data = edit.upload(self.root, pid, *files["file"], supplement=fields.get("supplement") == "on",
                                   **{k: fields[k] for k in ("source", "purpose", "license", "tags") if k in fields})
            else:
                data = edit.dispatch(self.root, pid, action, self._read_json_body(), human=True, jobs=self.jobs)
            self._send_json(200, data)
            return

        # 3. REST API 路由
        if method == "GET" and path == "/api/preferences":
            self._send_json(200, api.preferences_api(self.root))
            return
        if method == "POST" and path == "/api/preferences":
            self._send_json(200, api.preferences_api(self.root, self._read_json_body(), write=True))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/art-direction", path)
        if m and method == "PUT":
            self._send_json(200, api.choose_art_api(self.root, m.group(1), self._read_json_body()))
            return
        m = re.fullmatch(r"/api/projects/([^/]+)/visual-review", path)
        if m and method == "GET":
            self._send_json(200, api.visual_review_api(self.root, m.group(1), (qs.get("version") or [""])[0]))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/animatic", path)
        if m and method == "GET":
            self._send_json(200, api.animatic_api(self.root, m.group(1)))
            return

        if method == "GET" and path == "/api/overview":
            self._send_json(200, api.get_overview(self.root, self.jobs))
            return
        if method == "GET" and path == "/api/toolbox":
            self._send_json(200, api.get_toolbox(self.root))
            return
        if method == "GET" and path == "/api/engines":
            self._send_json(200, api.list_engines())
            return
        if method == "GET" and path == "/api/benchmark":
            self._send_json(200, api.benchmark_s4.collect_benchmark(self.root))
            return

        if method == "GET" and path == "/api/projects":
            self._send_json(200, {"projects": api.list_projects(self.root)})
            return
        if method == "POST" and path == "/api/projects":
            body = self._read_json_body()
            self._send_json(201, api.create_project(self.root, body))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)", path)
        if m and method == "GET":
            self._send_json(200, api.get_project_detail(self.root, m.group(1)))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/version-diff", path)
        if m and method == "GET":
            self._send_json(200, api.version_diff_api(self.root, m.group(1), (qs.get("a") or [None])[0], (qs.get("b") or [None])[0]))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/media-still", path)
        if m and method == "POST":
            self._send_json(200, api.media_still_api(self.root, m.group(1), self._read_json_body()))
            return
        m = re.fullmatch(r"/api/projects/([^/]+)/media-use", path)
        if m and method == "POST":
            self._send_json(200, api.use_media_api(self.root, m.group(1), self._read_json_body()))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/cues", path)
        if m and method == "GET":
            self._send_json(200, api.get_cues_api(self.root, m.group(1)))
            return
        if m and method == "PUT":
            body = self._read_json_body()
            self._send_json(200, api.save_cues_api(self.root, m.group(1), body))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/voice-book", path)
        if m and method == "GET":
            self._send_json(200, api.voice_book_api(self.root, m.group(1)))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/evidence", path)
        if m and method == "GET":
            self._send_json(200, api.evidence_api(self.root, m.group(1)))
            return
        if m and method == "PUT":
            self._send_json(200, api.evidence_api(self.root, m.group(1), self._read_json_body(), write=True))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/review-map", path)
        if m and method == "GET":
            self._send_json(200, api.review_map_api(self.root, m.group(1)))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/submit-drafts", path)
        if m and method == "POST":
            self._send_json(200, api.submit_drafts(self.root, m.group(1), self._read_json_body()))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/timeline", path)
        if m and method == "GET":
            ver = (qs.get("version") or [None])[0]
            self._send_json(200, api.get_project_timeline(self.root, m.group(1), ver))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/work-state", path)
        if m and method == "GET":
            self._send_json(200, api.work_state_api(self.root, m.group(1)))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/pipeline", path)
        if m and method == "GET":
            self._send_json(200, api.get_project_pipeline(self.root, m.group(1)))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/draft-storyboard", path)
        if m and method == "POST":
            body = self._read_json_body()
            self._send_json(200, api.draft_storyboard_api(self.root, m.group(1), body))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/clone", path)
        if m and method == "POST":
            body = self._read_json_body()
            self._send_json(201, api.clone_project_api(self.root, m.group(1), body))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/meta", path)
        if m and method == "PATCH":
            body = self._read_json_body()
            self._send_json(200, api.update_project_meta_api(self.root, m.group(1), body))
            return

        # 任务单（S11-R1）
        if method == "GET" and path == "/api/tasks":
            status = (qs.get("status") or [""])[0] or None
            self._send_json(200, api.list_tasks_api(self.root, status))
            return
        if method == "POST" and path == "/api/tasks":
            self._send_json(201, api.create_task_api(self.root, self._read_json_body()))
            return
        m = re.fullmatch(r"/api/tasks/([^/]+)", path)
        if m and method == "GET":
            self._send_json(200, api.get_task_api(self.root, m.group(1)))
            return
        m = re.fullmatch(r"/api/tasks/([^/]+)/notes", path)
        if m and method == "POST":
            self._send_json(201, api.note_task_api(self.root, m.group(1), self._read_json_body()))
            return
        m = re.fullmatch(r"/api/tasks/([^/]+)/review", path)
        if m and method == "POST":
            self._send_json(200, api.review_task_api(self.root, m.group(1), self._read_json_body()))
            return
        m = re.fullmatch(r"/api/tasks/([^/]+)/materials", path)
        if m and method == "POST":
            ctype = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in ctype.lower():
                raise api.WorkbenchError("INVALID_CONTENT_TYPE", "上传须使用 multipart/form-data", 400)
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError as exc:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "非法 Content-Length", 400) from exc
            if length <= 0 or length > api.MAX_UPLOAD_BYTES + 1024 * 1024:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "请求体大小超出限制", 413)
            _fields, files = parse_multipart_form(ctype, self.rfile.read(length))
            if "file" not in files:
                raise api.WorkbenchError("FILE_MISSING", "缺少 multipart file 字段", 400)
            filename, data = files["file"]
            self._send_json(201, api.upload_task_material_api(self.root, m.group(1), filename=filename, data=data))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/approve", path)
        if m and method == "POST":
            body = self._read_json_body()
            self._send_json(200, api.approve_project(
                self.root,
                m.group(1),
                approved_by=str(body.get("approvedBy") or "user"),
                note=str(body.get("note") or ""),
                version=str(body.get("version") or "") or None,
                human_review=body.get("humanReview") is True,
                acknowledged=[str(x) for x in body.get("acknowledged") or [] if isinstance(x, (str, int))],
            ))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/cover", path)
        if m and method == "POST":
            self._send_json(200, api.set_project_cover(self.root, m.group(1), self._read_json_body()))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/deliver", path)
        if m and method == "POST":
            body = self._read_json_body()
            self._send_json(201, api.deliver_project_api(self.root, m.group(1), body))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/script", path)
        if m and method == "PUT":
            body = self._read_json_body()
            self._send_json(200, api.save_script(self.root, m.group(1), body.get("script", "")))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/storyboard", path)
        if m and method == "PUT":
            body = self._read_json_body()
            sb = body.get("storyboard", body) if isinstance(body, dict) and "storyboard" in body else body
            self._send_json(200, api.save_storyboard(self.root, m.group(1), sb))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/audio", path)
        if m and method == "POST":
            ctype = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in ctype.lower():
                raise api.WorkbenchError("INVALID_CONTENT_TYPE", "上传音频须使用 multipart/form-data", 400)
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError as exc:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "非法 Content-Length", 400) from exc
            if length <= 0 or length > api.MAX_UPLOAD_BYTES + 1024 * 1024:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "请求体大小超出限制", 413)
            fields, files = parse_multipart_form(ctype, self.rfile.read(length))
            if "file" not in files:
                raise api.WorkbenchError("FILE_MISSING", "缺少 multipart file 字段", 400)
            filename, data = files["file"]
            self._send_json(201, api.upload_project_audio(self.root, m.group(1), filename=filename, data=data))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/qc-ack", path)
        if m and method == "POST":
            self._send_json(200, api.qc_ack_api(self.root, m.group(1), self._read_json_body()))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/feedback", path)
        if m:
            pid = m.group(1)
            if method == "GET":
                items = api.list_feedback(self.root, pid)
                self._send_json(200, {"items": items, "agentPrompt": api.build_agent_prompt(pid, items)})
                return
            if method == "POST":
                body = self._read_json_body()
                self._send_json(201, api.add_feedback(self.root, pid, body))
                return

        m = re.fullmatch(r"/api/projects/([^/]+)/feedback/([^/]+)", path)
        if m:
            pid, fb_id = m.group(1), m.group(2)
            if method == "PATCH":
                body = self._read_json_body()
                self._send_json(200, api.update_feedback(self.root, pid, fb_id, body))
                return
            if method == "DELETE":
                self._send_json(200, api.delete_feedback(self.root, pid, fb_id))
                return

        m = re.fullmatch(r"/api/projects/([^/]+)/handoff", path)
        if m and method == "GET":
            ids = [x for x in ",".join(qs.get("ids") or []).split(",") if x]
            self._send_json(200, api.handoff_api(self.root, m.group(1), ids or None))
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/revisions", path)
        if m and method == "GET":
            self._send_json(200, {"revisions": api.list_revisions_api(self.root, m.group(1))})
            return

        m = re.fullmatch(r"/api/projects/([^/]+)/revisions/([^/]+)", path)
        if m and method == "GET":
            self._send_json(200, {"revision": api.get_revision_api(self.root, m.group(1), m.group(2))})
            return

        if method == "GET" and path == "/api/inbox":
            self._send_json(200, api.inbox_api(self.root))
            return

        if method == "GET" and path == "/api/ledger":
            self._send_json(200, api.studio_ledger_api(self.root, self.jobs))
            return

        if method == "GET" and path == "/api/styles":
            self._send_json(200, {"styles": api.list_styles(self.root), "showcases": api.style_showcases(self.root)})
            return
        if method == "POST" and path == "/api/styles/candidate":
            body = self._read_json_body()
            self._send_json(201, api.create_style_candidate(self.root, body))
            return
        if method == "POST" and path == "/api/styles/promote":
            body = self._read_json_body()
            self._send_json(201, api.promote_style_api(self.root, body))
            return
        if method == "GET" and path == "/api/recipes":
            self._send_json(200, {"recipes": api.list_recipes(self.root)})
            return
        if method == "GET" and path == "/api/media":
            q = (qs.get("q") or [""])[0]
            mt = (qs.get("type") or [""])[0]
            lic = (qs.get("license") or [""])[0]
            self._send_json(200, api.list_media(self.root, query=q, media_type=mt, license_filter=lic))
            return
        if method == "GET" and path == "/api/references":
            self._send_json(200, api.list_references_and_examples(self.root))
            return

        if method == "POST" and path == "/api/promote/compat":
            body = self._read_json_body()
            self._send_json(200, api.check_compat_api(
                self.root, str(body.get("recipeId") or ""), str(body.get("targetStyle") or "")
            ))
            return
        if method == "POST" and path == "/api/promote/mix":
            body = self._read_json_body()
            self._send_json(200, api.check_mix_api(
                self.root,
                str(body.get("primaryStyle") or ""),
                str(body.get("borrowStyle") or ""),
                str(body.get("aspect") or "motion"),
            ))
            return
        if method == "GET" and path == "/api/promote/triage":
            pid = (qs.get("projectId") or [""])[0] or None
            self._send_json(200, api.triage_feedback_api(self.root, pid))
            return
        if method == "GET" and path == "/api/acquire/providers":
            pid = (qs.get("projectId") or [""])[0] or None
            self._send_json(200, api.get_acquire_providers(self.root, project_id=pid))
            return
        if method == "POST" and path == "/api/acquire/search":
            body = self._read_json_body()
            self._send_json(200, api.acquire_search_api(self.root, body))
            return

        if method == "POST" and path == "/api/media/upload":
            ctype = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in ctype.lower():
                raise api.WorkbenchError("INVALID_CONTENT_TYPE", "上传须使用 multipart/form-data", 400)
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError as exc:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "非法 Content-Length", 400) from exc
            if length <= 0 or length > api.MAX_UPLOAD_BYTES + 1024 * 1024:
                raise api.WorkbenchError("INVALID_CONTENT_LENGTH", "请求体大小超出限制", 413)
            raw_body = self.rfile.read(length)
            fields, files = parse_multipart_form(ctype, raw_body)
            if "file" not in files:
                raise api.WorkbenchError("FILE_MISSING", "缺少 multipart file 字段", 400)
            filename, data = files["file"]
            asset_id = fields.get("assetId") or Path(filename).stem
            license_str = fields.get("license") or "commercial-ok"
            source_label = fields.get("sourceLabel") or "workbench-upload"
            tags = [t.strip() for t in (fields.get("tags") or "").split(",") if t.strip()]
            notes = fields.get("notes") or None
            cfr_raw = (fields.get("cfrFps") or "").strip()
            try:
                cfr_fps = float(cfr_raw) if cfr_raw else None
            except ValueError as exc:
                raise api.WorkbenchError("INVALID_PARAM", f"cfrFps 须为数字：{cfr_raw}", 400) from exc
            out = api.upload_and_ingest_media(
                self.root,
                filename=filename,
                data=data,
                asset_id=asset_id,
                license_str=license_str,
                source_label=source_label,
                tags=tags,
                notes=notes,
                convert_cfr_fps=cfr_fps,
            )
            self._send_json(201, out)
            return

        if method == "GET" and path == "/api/jobs":
            self._send_json(200, {"jobs": self.jobs.list_jobs()})
            return
        if method == "POST" and path == "/api/jobs":
            body = self._read_json_body()
            action = str(body.get("action") or "")
            pid = body.get("projectId")
            params = body.get("params") if isinstance(body.get("params"), dict) else {}
            job = self.jobs.start_job(action, project_id=pid, params=params)
            self._send_json(202 if job["status"] == "running" else 200, {"ok": True, "job": job})
            return

        m = re.fullmatch(r"/api/jobs/([^/]+)/cancel", path)
        if m and method == "POST":
            self._send_json(200, {"ok": True, "job": self.jobs.cancel_job(m.group(1))})
            return

        m = re.fullmatch(r"/api/jobs/([^/]+)", path)
        if m and method == "GET":
            self._send_json(200, {"ok": True, "job": self.jobs.get_job(m.group(1))})
            return

        self._send_json(404, {"ok": False, "code": "NOT_FOUND", "error": f"未知路径：{path}"})

    def _safe_handle(self, method: str) -> None:
        try:
            self._dispatch(method)
        except api.WorkbenchError as exc:
            self._send_json(exc.status, exc.to_dict())
        except Exception as exc:
            self._send_json(500, {"ok": False, "code": "INTERNAL_ERROR", "error": str(exc)})

    def do_GET(self) -> None:
        self._safe_handle("GET")

    def do_HEAD(self) -> None:
        self._safe_handle("HEAD")

    def do_POST(self) -> None:
        self._safe_handle("POST")

    def do_PUT(self) -> None:
        self._safe_handle("PUT")

    def do_PATCH(self) -> None:
        self._safe_handle("PATCH")

    def do_DELETE(self) -> None:
        self._safe_handle("DELETE")


def _watch_intake(root: Path) -> None:
    """灵感库外部内容的进度表：交付文件有变化就重写。出错不影响工作台。"""
    from tools import look_intake
    seen = None
    while True:
        try:
            seen = look_intake.refresh(root, root.parent / look_intake.WORK, seen)
        except Exception as e:  # noqa: BLE001
            print(f"灵感库进度没更新：{e}", file=sys.stderr, flush=True)
        time.sleep(30)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="127.0.0.1", help="监听主机（默认仅本机回环 127.0.0.1）")
    ap.add_argument("--port", type=int, default=4173, help="监听端口（默认 4173）")
    ap.add_argument("--root", default=str(ROOT), help="工作室仓库根目录")
    ap.add_argument("--open", action="store_true", help="启动后自动用默认浏览器打开工作台")
    ap.add_argument("--verbose", action="store_true", help="输出 HTTP 访问日志")
    ap.add_argument("--export-static", metavar="PROJECT_ID", help="不启服务，仅导出离线静态审核页后退出")
    args = ap.parse_args(argv)

    root = Path(args.root).resolve()
    ui_dir = ROOT / "workbench"

    if args.export_static:
        out = api.export_static_review_page(root, args.export_static)
        print(json.dumps({"ok": True, "path": str(out)}, ensure_ascii=False))
        return 0

    server = WorkbenchServer((args.host, args.port), root, ui_dir)
    server.verbose = args.verbose  # type: ignore[attr-defined]
    actual_port = server.server_address[1]
    url = f"http://{args.host}:{actual_port}"
    print(f"AI Video Studio 本地工作台已就绪：{url}", flush=True)
    print(f"工作区根目录：{root}", flush=True)
    if args.open:
        webbrowser.open(url)
    threading.Thread(target=_watch_intake, args=(root,), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.job_manager.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
