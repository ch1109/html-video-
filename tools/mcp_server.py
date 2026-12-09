#!/usr/bin/env python3
"""S10 本地 MCP 服务：把操作注册表（tools/ops_registry.py）暴露给 Codex / Claude Code 等外部 Agent。

- 只走 stdio，不监听任何端口；进程启动即按 tools/_privacy.py 关闭第三方遥测、默认离线；
- 工具从注册表动态生成（名字把 `.` 换成 `_`，如 project_render），参数 Schema 直接取自注册表并由注册表校验；
- human 级操作（批准成片、晋升 L5、确认批注…）不出现在工具列表里；
- 长任务立即返回 jobId，用 job_get 轮询、job_cancel 取消；任务与工作台共用 .workbench/jobs/，
  人在工作台任务控制台能看到 Agent 发起的任务，同项目写任务跨进程互斥；
- 每次调用追加审计记录到 .workbench/ops-log.jsonl（只记参数键名与摘要，不记脚本全文）。

用法（.mcp.json 已登记，Claude Code 在仓库内打开即可发现）：
  .venv/bin/python tools/mcp_server.py [--scope-project PID] [--levels read,project,library-add,external]
"""
from __future__ import annotations

import argparse
import json
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _privacy  # noqa: E402

_privacy.apply_in_process()  # 先于第三方库导入

import anyio  # noqa: E402
from mcp import types  # noqa: E402
from mcp.server.lowlevel import Server  # noqa: E402
from mcp.server.stdio import stdio_server  # noqa: E402

from tools import ops_registry as reg  # noqa: E402

MCP_VERSION_LOCK = "2.3.0"
MAX_TEXT = 30_000
INSTRUCTIONS = """AI Video Studio 本地操作接口（与工作台同一套能力）。
- 接到视频任务先调 studio_brief（query 写任务描述）：一次拿到用户审美红线、可用风格、素材、引擎与工具、配方参数，再按其中路径展开原文。
- 任务单：用户说「做下一个任务」就 task_next 取单 → task_claim 开工（自动建或关联项目）；用户在对话里直接下达的任务，先 task_create（claim: true）记单再做。render 导出后 task_deliver（版本 + 一句说明）；验收、退回、取消由用户在工作台决定。
- 已有项目用 project_list / project_get / project_pipeline 了解现状；看画面用 project_frames（按秒抽帧），看质检用 project_qc_explain。
- 标了「长任务」的操作立即返回 jobId：用 job_get（建议带 waitSec: 60）等到 status 不是 running，再读 logs；不要重复提交，也不需要用 shell 等待进程。
- 同一项目同时只能有一个写任务（与工作台共用），冲突时返回 PROJECT_JOB_RUNNING。
- 批准成片、晋升正式风格、确认/退回批注是用户的决策权，不提供；渲染后项目进入 awaiting_review，用户会在工作台看到。
- 导入文件（配音、素材、参考原片）只能来自仓库 inbox/ 或项目目录。联网/付费（acquire_search 非 local）须项目 permissions 授权。
- 创作规范见仓库 AGENTS.md；技术门禁通过不等于好看。"""


def tool_name(op_id: str) -> str:
    return op_id.replace(".", "_")


def build_server(ctx: reg.Ctx) -> Server:
    by_name = {tool_name(o.id): o for o in reg.visible_ops(ctx.levels, scoped=bool(ctx.scope_project))}

    async def list_tools(_rc: Any, _params: Any) -> types.ListToolsResult:
        tools = []
        for name, op in sorted(by_name.items()):
            tag = f"[{op.level}]" + ("[长任务：返回 jobId，用 job_get（带 waitSec）等结果]" if op.long else "")
            tools.append(types.Tool(name=name, description=f"{tag} {op.summary}", input_schema=op.params))
        return types.ListToolsResult(tools=tools)

    async def call_tool(_rc: Any, params: Any) -> types.CallToolResult:
        op = by_name.get(params.name)
        op_id = op.id if op else str(params.name).replace("_", ".", 1)
        if op is None and ctx.scope_project and op_id in reg.SCOPED_EXCLUDE:
            data = {"ok": False, "code": "SCOPE_DENIED", "error": f"本会话限定项目 {ctx.scope_project}，不提供 {op_id}"}
            return types.CallToolResult(content=[types.TextContent(type="text", text=json.dumps(data, ensure_ascii=False))],
                                        structured_content=data, is_error=True)
        args = dict(params.arguments or {})
        try:
            out = await anyio.to_thread.run_sync(lambda: reg.call(op_id, args, ctx))
        except reg.OpError as exc:
            data = exc.to_dict()
            return types.CallToolResult(content=[types.TextContent(type="text", text=json.dumps(data, ensure_ascii=False))],
                                        structured_content=data, is_error=True)
        except Exception as exc:  # noqa: BLE001 - 未预期异常也要如实返回，不让服务崩
            data = {"ok": False, "code": "INTERNAL_ERROR", "error": f"{type(exc).__name__}: {exc}"}
            return types.CallToolResult(content=[types.TextContent(type="text", text=json.dumps(data, ensure_ascii=False))],
                                        structured_content=data, is_error=True)
        data = json.loads(json.dumps(out, ensure_ascii=False, default=str))
        text = json.dumps(data, ensure_ascii=False, indent=1)
        if len(text) > MAX_TEXT:
            text = text[:MAX_TEXT] + f"\n…（已截断，共 {len(text)} 字符；完整结果见 structuredContent）"
        return types.CallToolResult(content=[types.TextContent(type="text", text=text)], structured_content=data)

    @asynccontextmanager
    async def lifespan(_server: Server) -> AsyncIterator[dict[str, Any]]:
        try:
            yield {}
        finally:
            if ctx._jobs is not None:  # 服务退出：终止本服务发起的任务并释放存活凭证，避免留下无人收尾的进程
                ctx._jobs.shutdown(reason="MCP 服务退出（发起任务的 Agent 会话已结束）")
                ctx._jobs.store.close()

    return Server("avs", version="s10", instructions=INSTRUCTIONS, lifespan=lifespan,
                  on_list_tools=list_tools, on_call_tool=call_tool)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=str(reg.ROOT))
    ap.add_argument("--scope-project", default=None, help="只允许操作这个项目（给只负责一个项目的 Agent 会话收窄权限）")
    ap.add_argument("--levels", default=",".join(reg.AGENT_LEVELS), help="开放的权限级别（human 永不开放）")
    ap.add_argument("--caller", default="mcp", choices=[c for c in reg.CALLERS if c != "cli"])
    a = ap.parse_args(argv)
    levels = tuple(x for x in a.levels.split(",") if x in reg.AGENT_LEVELS)
    ctx = reg.Ctx(root=Path(a.root).resolve(), caller=a.caller, scope_project=a.scope_project, levels=levels)
    server = build_server(ctx)

    async def run() -> None:
        async with stdio_server() as (read, write):
            await server.run(read, write, server.create_initialization_options())

    anyio.run(run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
