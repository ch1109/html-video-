#!/usr/bin/env python3
"""S10-A3 / A5：MCP 服务（内存客户端 + 一次真实 stdio 子进程）。

端到端用仓库内临时项目 projects/ZZ-PYTEST-OPS-*（结束后删除）：建项目 → 写脚本 → 首版到 check →
job_get 轮询 → 读质检结论。首版会用 macOS 本机语音生成占位配音并做 FunASR 对齐（离线）。
"""
from __future__ import annotations

import json
import secrets
import shutil
import sys
import time
from pathlib import Path

import anyio
import pytest

mcp = pytest.importorskip("mcp")
from mcp import Client, StdioServerParameters  # noqa: E402

from tools import mcp_server  # noqa: E402
from tools import ops_registry as reg  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def _ctx(**kw) -> reg.Ctx:
    return reg.Ctx(root=ROOT, caller="mcp", **kw)


def _run(coro_fn):
    return anyio.run(coro_fn)


def test_list_tools_excludes_human_and_respects_levels():
    async def go():
        async with Client(mcp_server.build_server(_ctx()), raise_exceptions=True) as c:
            names = {t.name for t in (await c.list_tools()).tools}
        async with Client(mcp_server.build_server(_ctx(levels=("read",))), raise_exceptions=True) as c:
            ro = {t.name for t in (await c.list_tools()).tools}
        return names, ro

    names, ro = _run(go)
    assert "project_render" in names and "toolbox_run" in names and "project_frames" in names
    for human in ("project_approve", "style_promote", "feedback_review", "feedback_delete",
                  "studio_open_engine", "task_review", "recipe_promote"):
        assert human not in names
    assert "project_render" not in ro and "project_list" in ro


def test_rejections_are_structured():
    async def go():
        out = {}
        async with Client(mcp_server.build_server(_ctx(scope_project="PROJECT-S4-REUSE-1")), raise_exceptions=True) as c:
            r = await c.call_tool("project_get", {"projectId": "PROJECT-S4-REUSE-2"})
            out["scope"] = (r.is_error, r.structured_content["code"])
            r = await c.call_tool("project_get", {"projectId": "PROJECT-S4-REUSE-1", "bogus": 1})
            out["param"] = (r.is_error, r.structured_content["code"])
            r = await c.call_tool("project_approve", {"projectId": "PROJECT-S4-REUSE-1"})
            out["human"] = (r.is_error, r.structured_content["code"])
            r = await c.call_tool("project_import_audio", {"projectId": "PROJECT-S4-REUSE-1", "path": "../../etc/hosts"})
            out["traverse"] = (r.is_error, r.structured_content["code"])
            r = await c.call_tool("acquire_search", {"provider": "pexels", "projectId": "PROJECT-S4-REUSE-1",
                                                     "keywords": ["city"]})
            out["external"] = (r.is_error, r.structured_content["code"])
        return out

    out = _run(go)
    assert out["scope"] == (True, "SCOPE_DENIED")
    assert out["param"] == (True, "INVALID_PARAM")
    assert out["human"] == (True, "UNKNOWN_OP") or out["human"][1] == "HUMAN_ONLY"
    assert out["traverse"] == (True, "PATH_OUT_OF_BOUNDS")
    assert out["external"] == (True, "PERMISSION_DENIED")


@pytest.fixture
def tmp_pid():
    pid = f"ZZ-PYTEST-OPS-{secrets.token_hex(3)}"
    yield pid
    shutil.rmtree(ROOT / "projects" / pid, ignore_errors=True)


@pytest.mark.slow
@pytest.mark.skipif(sys.platform != "darwin", reason="首版占位配音依赖 macOS say")
def test_end_to_end_first_cut_via_mcp(tmp_pid):
    async def go():
        log = []
        async with Client(mcp_server.build_server(_ctx()), raise_exceptions=True) as c:
            async def call(name, args):
                r = await c.call_tool(name, args)
                assert not r.is_error, (name, r.structured_content)
                log.append(name)
                return r.structured_content["result"]

            await call("project_create", {"projectId": tmp_pid, "title": "MCP 冒烟", "styleRef": "STYLE-002@1.0.0"})
            await call("project_save_script", {"projectId": tmp_pid, "script": "资金池的税负，取决于两地规则。\n先看境内，再看境外。"})
            job = await call("project_first_cut", {"projectId": tmp_pid, "autoTts": True, "autoDraft": True,
                                                   "overwriteStoryboard": True, "stopAfter": "check"})
            assert job["status"] == "running" and job["next"].startswith("job.get")
            # 同项目第二个写任务被拒
            r = await c.call_tool("project_plan", {"projectId": tmp_pid})
            busy = r.structured_content.get("code")
            deadline = time.monotonic() + 600
            while True:
                j = await call("job_get", {"jobId": job["id"], "logTail": 2000})
                if j["status"] != "running" or time.monotonic() > deadline:
                    break
                await anyio.sleep(1)
            # S11-T2.1：草拟分镜若留了「〔待填〕」，首版停在 plan 交给导演；补写后关掉 autoDraft 续跑
            j1 = j
            if '"placeholderScenes"' in (j1.get("logs") or ""):
                sb = (await call("project_get", {"projectId": tmp_pid}))["storyboard"]
                def fill(v):
                    if isinstance(v, dict):
                        return {k: fill(x) for k, x in v.items()}
                    if isinstance(v, list):
                        return [fill(x) for x in v]
                    return "补写文案" if v == "〔待填〕" else v
                for sc in sb["scenes"]:
                    sc["params"] = fill(sc.get("params") or {})
                await call("project_save_storyboard", {"projectId": tmp_pid, "storyboard": sb})
                job = await call("project_first_cut", {"projectId": tmp_pid, "autoDraft": False, "stopAfter": "check"})
                deadline = time.monotonic() + 600
                while True:
                    j = await call("job_get", {"jobId": job["id"], "waitSec": 30, "logTail": 2000})
                    if j["status"] != "running" or time.monotonic() > deadline:
                        break
            jobs = await call("job_list", {})
            qc = await call("project_qc_explain", {"projectId": tmp_pid})
            pipe = await call("project_pipeline", {"projectId": tmp_pid})
        return j, busy, jobs, qc, pipe

    j, busy, jobs, qc, pipe = _run(go)
    assert busy == "PROJECT_JOB_RUNNING"
    assert j["status"] == "done", j.get("logs")
    assert j.get("requestedBy") == "mcp"
    assert any(x["id"] == j["id"] for x in jobs["jobs"])
    assert qc["verdict"] == "blocked" and "没有登记导出成片" in qc["text"]
    cfg = json.loads((ROOT / "projects" / tmp_pid / "project.json").read_text(encoding="utf-8"))
    assert cfg["status"] == "checked"


def test_real_stdio_subprocess_lists_tools():
    params = StdioServerParameters(command=sys.executable, args=[str(ROOT / "tools" / "mcp_server.py"),
                                                                  "--levels", "read"], cwd=str(ROOT))

    async def go():
        async with Client(params) as c:
            tools = (await c.list_tools()).tools
            r = await c.call_tool("project_list", {})
            return {t.name for t in tools}, r

    names, r = _run(go)
    assert "project_list" in names and "project_render" not in names
    assert not r.is_error and any(p["projectId"] == "PROJECT-S4-REUSE-1" for p in r.structured_content["result"]["projects"])


def test_scoped_session_hides_global_ops():
    async def go():
        async with Client(mcp_server.build_server(_ctx(scope_project="PROJECT-S4-REUSE-1")), raise_exceptions=True) as c:
            names = {t.name for t in (await c.list_tools()).tools}
            r = await c.call_tool("project_create", {"projectId": "ZZ-NEVER"})
            j = await c.call_tool("job_list", {})
        return names, r, j

    names, r, j = _run(go)
    assert "project_create" not in names and "project_list" not in names and "toolbox_run" in names
    assert r.is_error and r.structured_content["code"] == "SCOPE_DENIED"
    assert all(x.get("projectId") == "PROJECT-S4-REUSE-1" for x in j.structured_content["result"]["jobs"])
    assert not (ROOT / "projects" / "ZZ-NEVER").exists()


def test_job_get_wait_and_no_internal_fields():
    async def go():
        async with Client(mcp_server.build_server(_ctx()), raise_exceptions=True) as c:
            j = (await c.call_tool("studio_doctor", {})).structured_content["result"]
            t0 = time.monotonic()
            done = (await c.call_tool("job_get", {"jobId": j["id"], "waitSec": 120})).structured_content["result"]
            return j, done, time.monotonic() - t0

    j, done, waited = _run(go)
    assert done["status"] != "running" and waited < 120
    for k in ("pid", "owner", "write"):
        assert k not in j and k not in done
