#!/usr/bin/env python3
"""S10 通用操作 CLI：工作台里人能做的事，Agent 都能用这一个入口做（操作表见 tools/ops_registry.py）。

用法：
  ops.py list [--level read,project] [--json]
  ops.py describe project.render
  ops.py call project.render --json '{"projectId":"PROJECT-X","changes":"…"}'
  ops.py export                      # 写 system/registry/ops.json（机器可读清单）

- 长任务（plan / render / first_cut / toolbox.run …）在 CLI 下阻塞到结束再输出（任务同样出现在工作台任务控制台）；
  需要异步提交与轮询时用 MCP 服务（tools/mcp_server.py）。
- 输出遵守 _contract.py 统一结构：{tool, status, runId, artifacts, issues, checks, metrics, nextAction}。
- human 级操作（批准成片、晋升 L5 等）一律返回 HUMAN_ONLY：那是用户的决策权，请在工作台操作。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools import _privacy  # noqa: E402
from tools import ops_registry as reg  # noqa: E402
from tools._contract import Result  # noqa: E402

MANIFEST = reg.ROOT / "system" / "registry" / "ops.json"


def manifest_text() -> str:
    return json.dumps(reg.manifest(), ensure_ascii=False, indent=2) + "\n"


def _emit_error(op_id: str, exc: reg.OpError) -> int:
    res = Result(tool=f"ops:{op_id}")
    res.add_issue(exc.code, exc.message)
    if exc.details is not None:
        res.metrics["details"] = exc.details
    if exc.code == "HUMAN_ONLY":
        res.nextAction = "请用户在工作台完成此操作"
    data = res.to_dict()
    if exc.code in ("HUMAN_ONLY", "PERMISSION_DENIED", "SCOPE_DENIED", "LEVEL_DENIED"):
        data["status"] = "blocked"
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 2 if data["status"] == "blocked" else 1


def cmd_call(op_id: str, raw: str, ctx: reg.Ctx) -> int:
    try:
        args = json.loads(raw or "{}")
    except json.JSONDecodeError as exc:
        return _emit_error(op_id, reg.OpError("INVALID_JSON", f"--json 不是合法 JSON：{exc}"))
    if not isinstance(args, dict):
        return _emit_error(op_id, reg.OpError("INVALID_JSON", "--json 须为 JSON 对象"))
    try:
        out = reg.call(op_id, args, ctx)
    except reg.OpError as exc:
        return _emit_error(op_id, exc)
    result: Any = out["result"]
    op = reg.OPS[op_id]
    res = Result(tool=f"ops:{op_id}")
    if op.long and isinstance(result, dict) and result.get("status") == "running":
        job = reg.wait_job(ctx, result["id"])
        result = {k: v for k, v in job.items() if k != "logs"} | {"logTail": (job.get("logs") or "")[-4000:]}
        if job.get("status") not in ("done", "done-with-warnings"):
            res.add_issue("JOB_" + str(job.get("status") or "unknown").upper().replace("-", "_"),
                          f"任务 {job['id']} 结束状态为 {job.get('status')}，详见 logTail")
    res.metrics["result"] = result
    data = res.to_dict()
    if op_id == "project.review_map":
        data["status"] = result["verdict"]
        data["nextAction"] = result["nextAction"]
        data["issues"] = [{**err, "message": err["text"], "severity": "blocking"} for err in result["errors"]]
    # 工具本身的契约结果（含 status）原样上浮，避免「pass 包着 fail」
    if isinstance(result, dict) and result.get("status") in ("fail", "blocked", "needs-review") and "runId" in result:
        data["status"] = result["status"]
    print(json.dumps(data, ensure_ascii=False, indent=2, default=str))
    return {"pass": 0, "needs-review": 0, "fail": 1, "blocked": 2}.get(data["status"], 1)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p_ls = sub.add_parser("list", help="列出操作")
    p_ls.add_argument("--level", default="", help="按级别过滤，逗号分隔：read,project,library-add,external,human")
    p_ls.add_argument("--json", action="store_true")
    sub.add_parser("describe", help="查看一个操作的参数与权限").add_argument("op")
    p_call = sub.add_parser("call", help="执行一个操作")
    p_call.add_argument("op")
    p_call.add_argument("--json", default="{}", dest="raw", help="参数（JSON 对象）")
    p_call.add_argument("--project-scope", default=None, help="限定只能操作这个项目（给只负责一个项目的 Agent 会话收窄权限）")
    p_exp = sub.add_parser("export", help="写 system/registry/ops.json")
    p_exp.add_argument("--check", action="store_true", help="只检查清单是否最新，不写文件")
    a = ap.parse_args(argv)

    if a.cmd == "list":
        levels = tuple(x for x in a.level.split(",") if x) or reg.LEVELS
        rows = [reg.describe(o) for o in sorted(reg.OPS.values(), key=lambda o: o.id) if o.level in levels]
        if a.json:
            print(json.dumps(rows, ensure_ascii=False, indent=2))
        else:
            for r in rows:
                flag = "（长任务）" if r["long"] else ""
                print(f"{r['id']:<32} {r['level']:<12} {r['summary']}{flag if '长任务' not in r['summary'] else ''}")
        return 0
    if a.cmd == "describe":
        op = reg.OPS.get(a.op)
        if op is None:
            print(json.dumps({"ok": False, "code": "UNKNOWN_OP", "error": f"没有这个操作：{a.op}"}, ensure_ascii=False))
            return 1
        d = reg.describe(op)
        d["example"] = f"ops.py call {op.id} --json '{json.dumps({k: '…' for k in op.params.get('required', [])}, ensure_ascii=False)}'"
        print(json.dumps(d, ensure_ascii=False, indent=2))
        return 0
    if a.cmd == "export":
        text = manifest_text()
        if a.check:
            stale = not MANIFEST.is_file() or MANIFEST.read_text(encoding="utf-8") != text
            print(json.dumps({"ok": not stale, "code": "OPS_MANIFEST_STALE" if stale else None}, ensure_ascii=False))
            return 1 if stale else 0
        MANIFEST.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(text, encoding="utf-8")
        print(json.dumps({"ok": True, "path": str(MANIFEST.relative_to(reg.ROOT)), "ops": len(reg.OPS)}, ensure_ascii=False))
        return 0
    _privacy.apply_in_process()
    ctx = reg.Ctx(caller="cli", scope_project=a.project_scope)
    try:
        return cmd_call(a.op, a.raw, ctx)
    finally:
        if ctx._jobs is not None:
            ctx._jobs.store.close()


if __name__ == "__main__":
    sys.exit(main())
