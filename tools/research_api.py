"""研究室的接口层：工作台页面与 Agent 操作共用，只取参和转发。"""
from __future__ import annotations

import base64
import binascii
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_trials, research as rs, research_compile as comp, research_review as rv, research_tasks as rt

LookError = lib.LookError
# 收来的文件只能当素材看：不执行脚本、不联网、不能被别的网站引用、不进缓存
HEADERS = {"Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
           "Cross-Origin-Resource-Policy": "same-origin", "Referrer-Policy": "no-referrer"}


def media(root: Path, sid: str, rev: int, input_id: str, part: str) -> tuple[Path, str]:
    f, x = rs.media_file(root, sid, rev, input_id, part)
    return f, {"poster": "image/jpeg", "play": "video/mp4"}.get(part, x["mime"])


def act(root: Path, action: str, b: dict[str, Any]) -> dict[str, Any]:
    """页面上用户的操作。复核、归档、删除、停止授权只在这里，Agent 没有。"""
    if not isinstance(b, dict):
        raise LookError("INVALID_INPUT", "请求内容不对")
    sid, tid = str(b.get("id") or ""), str(b.get("taskId") or "")
    if action in look_trials.ACTIONS:
        return look_trials.ACTIONS[action](root, b)
    if action == "links":
        from tools import look_links
        return look_links.check(root) if b.get("check") is True else look_links.listing(root)
    if action == "capture":
        return rs.capture(root, b)
    if action == "amend":
        return rs.amend(root, sid, b)
    if action == "save":
        return rv.save(root, tid, b)
    if action == "back":
        rv.send_back(root, tid, b.get("candidate"), str(b.get("note") or ""))
    elif action == "drop":
        rv.drop(root, tid, b.get("candidate"))
    elif action == "cancel":
        rt.cancel(root, tid)
    elif action == "retry":
        rt.retry(root, tid)
    elif action == "rerun":
        return {"existing": rt.rerun(root, sid, b.get("replace") is True)["existing"]}
    elif action in ("pin", "unpin", "archive", "restore", "revoke", "allow"):
        rs.mark(root, sid, action)
    elif action == "remove":
        return rs.remove(root, sid, confirm=b.get("confirm") is True)
    elif action == "output":
        return comp.output(root, sid, str(b.get("target") or "general"), b.get("rules") or None, str(b.get("subject") or ""), b.get("version"))
    elif action == "keep":
        return {"mine": comp.keep(root, sid, str(b.get("target") or ""), b.get("rules") or None, str(b.get("text") or ""))}
    elif action == "forget":
        return {"mine": comp.forget(root, sid, str(b.get("item") or ""))}
    elif action == "pack":
        return rt.pack(root, b.get("ids") or None, b.get("allow") or {})
    elif action == "import":
        try:
            raw = base64.b64decode(str(b.get("data") or ""), validate=True)
        except binascii.Error as e:
            raise LookError("INVALID_INPUT", "文件没有传完整") from e
        return {"results": rt.import_results(root, raw)}
    elif action == "rebind":
        return rt.rebind(root, str(b.get("lateId") or ""))
    else:
        raise LookError("NOT_FOUND", "没有这个操作", 404)
    return {"ok": True}
