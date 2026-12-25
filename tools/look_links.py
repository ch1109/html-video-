"""灵感库接上了哪些工具（S34 W09）：能检查的真的连一次，没接上的写明现在怎么办，不装作有。"""
from __future__ import annotations

import json
import select
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from tools import research as rs, research_tasks as rt

NEEDS = ("research_inbox", "research_claim", "research_submit", "front_fill")  # 处理灵感待办要用到的
NONE = [
    {"id": "image", "name": "在线生图", "now": "复制提示词，去你常用的工具里生成，再用「交一份做出来的」传回来核对。"},
    {"id": "video", "name": "在线生视频", "now": "同上。只想看动法，可以用库里的样片换上自己的文案。"},
    {"id": "similar", "name": "以图搜图", "now": "用「我说不清，先看看」逐处挑，或把图存进研究室让 AI 分析。"},
    {"id": "fetch", "name": "自动打开链接", "now": "链接只保存，不抓取。你说「处理灵感待办」之后，由那边的 AI 去看。"},
]


def _last(root: Path, owner: str) -> str:
    """上一次有 AI 来领任务是什么时候。"""
    times = [h["at"] for f in (rs.home(root, owner) / "tasks").glob("RT-*.json") for h in (json.loads(f.read_text("utf-8")).get("history") or []) if h.get("to") == "running"]
    return max(times, default="")


def listing(root: Path, owner: str = rs.OWNER) -> dict[str, Any]:
    return {"links": [{"id": "agent", "name": "Claude Code 和 Codex", "on": True, "now": "在那边说「处理灵感待办」就会来领。没有人说，这里不会自己开始，也不产生费用。", "last": _last(root, owner)},
                      {"id": "pack", "name": "离线任务包", "on": True, "now": "导出一个压缩包，交给别的 AI 或别人分析，再导回来。", "last": ""}, *[{**x, "on": False, "last": ""} for x in NONE]]}


def check(root: Path, wait: float = 20) -> dict[str, Any]:
    """真的启动一次接口服务，握手、列工具、读一次待办。只开只读权限，不领任务、不联网。"""
    t0, calls = time.monotonic(), [
        {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "self-check", "version": "1"}}},
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
        {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "research_inbox", "arguments": {}}}]
    script = Path(__file__).with_name("mcp_server.py")
    p = subprocess.Popen([sys.executable, str(script), "--root", str(root)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, cwd=root)
    got: dict[int, Any] = {}
    try:
        for c in calls:
            p.stdin.write(json.dumps(c) + "\n")
            p.stdin.flush()
            while c.get("id") and c["id"] not in got:
                left = wait - (time.monotonic() - t0)
                if left <= 0 or not select.select([p.stdout], [], [], left)[0]:
                    return {"ok": False, "say": "接口服务没有回应。关掉再打开 Claude Code 或 Codex 试试"}
                line = p.stdout.readline()
                if not line:
                    return {"ok": False, "say": "接口服务没能启动。在项目文件夹里重新安装依赖后再试"}
                m = json.loads(line)
                if "id" in m:
                    got[m["id"]] = m
    except (BrokenPipeError, ValueError):
        return {"ok": False, "say": "接口服务中途断开了"}
    finally:
        p.kill()
        p.wait()
    names = {t["name"] for t in (got[2].get("result") or {}).get("tools") or []}
    if lack := [n for n in NEEDS if n not in names]:
        return {"ok": False, "say": f"接口能连上，但少了 {len(lack)} 个要用的功能：{'、'.join(lack)}"}
    out = got[3].get("result") or {}
    if out.get("isError") or "result" not in got[3]:
        return {"ok": False, "say": "接口能连上，但读不到待办"}
    n = rt.inbox(root)["ready"]
    return {"ok": True, "say": f"连得上，用了 {time.monotonic() - t0:.1f} 秒，能读到待办" + (f"：{n} 条在等" if n else "，现在没有在等的") + "。没有领取，也没有联网。"}
