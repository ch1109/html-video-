"""收来的网页代码怎么安全地跑一下（S34，PRD §11）。只在用户点了以后请求；断网、无同源身份由响应头保证，见 look_samples.CSP_UNTRUSTED。"""
from __future__ import annotations

import html as html_lib
import re
from pathlib import Path

from tools import look_library as lib, research as rs

# 页面里先放一小段探针，把“跑起来了、报错了、有东西被拦了”告诉外面的预览框。只发文字，不收指令
PROBE = ("<script>(()=>{const s=(k,m)=>parent.postMessage({avs:'web',k,m:String(m||'').slice(0,160)},'*');s('alive');"
         "addEventListener('error',e=>e.message&&s('error',e.message));addEventListener('unhandledrejection',e=>s('error',e.reason&&e.reason.message||e.reason));"
         "addEventListener('securitypolicyviolation',e=>s('blocked',e.blockedURI))})()</script>")
GPU = re.compile(r"webgl|webgpu|WebGLRenderer|\bTHREE\.|three(\.module)?(\.min)?\.js|babylon|ogl\b", re.I)
OUTSIDE = re.compile(r"""(?:<script[^>]+src|<link[^>]+href|<img[^>]+src|<video[^>]+src|from|import)\s*[=(]?\s*["'](https?:)?//""", re.I)


def is_page(text: str) -> bool:
    return bool(re.search(r"<(html|body|!doctype|canvas|svg|div|script)\b", text[:20000], re.I))


def facts(text: str) -> dict[str, object]:
    """预览前就能知道的两件事：要不要图形加速、有几处要联网取。"""
    return {"gpu": bool(GPU.search(text)), "outside": len(OUTSIDE.findall(text))}


def page(text: str, title: str = "") -> str:
    if not re.search(r"<html|<body", text, re.I):
        return f"<!doctype html><meta charset=utf-8><title>{html_lib.escape(title)}</title>{PROBE}<body>{text}"
    m = re.match(r"\s*<!doctype[^>]*>", text, re.I)
    return f"{m[0]}{PROBE}{text[m.end():]}" if m else PROBE + text


def research(root: Path, sid: str, rev: int, input_id: str) -> str:
    f, x = rs.media_file(root, sid, rev, input_id, "file")
    text = f.read_text(encoding="utf-8", errors="replace") if x["kind"] in ("web", "code") else ""
    if not is_page(text):
        raise lib.LookError("NOT_A_PAGE", "这份代码不是网页，没法直接运行", 400)
    return page(text, x["name"])
