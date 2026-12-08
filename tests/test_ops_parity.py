#!/usr/bin/env python3
"""S10-A1：工作台每条业务路由都必须在操作注册表里有对应操作，或被显式豁免。

工作台新加一条路由却没登记到 tools/ops_registry.py，这里就会失败并列出缺失的路由——
保证「人在工作台能做的事，Agent 都有接口可做」（human 级操作也要登记并写明原因）。
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import jsonschema

from tools import ops as ops_cli
from tools import ops_registry as reg
from tools import workbench_api as api

ROOT = Path(__file__).resolve().parent.parent


def workbench_routes(src: str | None = None) -> set[tuple[str, str]]:
    """从 tools/workbench.py 的 _dispatch 里提取 (method, path 或正则)。"""
    src = src if src is not None else (ROOT / "tools" / "workbench.py").read_text(encoding="utf-8")
    body = src[src.index("    def _dispatch(self, method: str)"):src.index("    def _safe_handle(")]
    routes: set[tuple[str, str]] = set()
    cur: str | None = None
    for line in body.splitlines():
        if m := re.search(r're\.fullmatch\(r"([^"]+)", path\)', line):
            cur = m.group(1)
        elif m := re.search(r'if m and method == "(\w+)"', line):
            routes.add((m.group(1), cur or "?"))
        elif m := re.search(r'if method == "(\w+)" and path == "([^"]+)"', line):
            routes.add((m.group(1), m.group(2)))
        elif m := re.search(r'^\s+if method == "(\w+)":\s*$', line):
            routes.add((m.group(1), cur or "?"))
        elif m := re.search(r'if method in \("GET", "HEAD"\) and path\.startswith\("([^"]+)"\)', line):
            routes.add(("GET", m.group(1) + "*"))
        elif re.search(r'if method in \("GET", "HEAD"\) and path == "/"', line):
            routes.add(("GET", "/"))
    return routes


def registry_routes() -> set[tuple[str, str]]:
    out = {r for o in reg.OPS.values() for r in o.rest}
    return out | set(reg.EXEMPT_ROUTES)


def test_route_extraction_is_not_silently_empty():
    routes = workbench_routes()
    assert len(routes) >= 46, f"只提取到 {len(routes)} 条路由，正则可能漏匹配（workbench.py 写法变了？）"


def test_every_workbench_route_has_an_op_or_exemption():
    missing = sorted(workbench_routes() - registry_routes())
    assert not missing, "以下工作台路由没有登记到 tools/ops_registry.py（或 EXEMPT_ROUTES）：\n" + "\n".join(
        f"  {m} {p}" for m, p in missing)


def test_registry_has_no_phantom_routes():
    phantom = sorted(registry_routes() - workbench_routes())
    assert not phantom, f"注册表登记了工作台里不存在的路由：{phantom}"


def test_every_job_action_is_mapped():
    mapped = {a for o in reg.OPS.values() for a in o.job_actions}
    assert set(api.ALLOWED_JOB_ACTIONS) - mapped == set(), f"未登记的任务动作：{set(api.ALLOWED_JOB_ACTIONS) - mapped}"


def test_parity_detects_an_unregistered_route():
    """S10-A1 反例：工作台多出一条路由时测试能发现。"""
    src = (ROOT / "tools" / "workbench.py").read_text(encoding="utf-8")
    injected = src.replace('        if method == "GET" and path == "/api/inbox":',
                           '        if method == "GET" and path == "/api/new-thing":\n            return\n'
                           '        if method == "GET" and path == "/api/inbox":')
    assert ("GET", "/api/new-thing") in workbench_routes(injected) - registry_routes()


def test_ops_wellformed():
    for o in reg.OPS.values():
        assert re.fullmatch(r"[a-z]+\.[a-z_]+", o.id), o.id
        assert o.level in reg.LEVELS
        jsonschema.Draft202012Validator.check_schema(o.params)
        assert o.params.get("additionalProperties") is not None or o.level == "human"
        if o.level == "human":
            assert o.human_reason and o.handler is None, o.id
        else:
            assert o.handler is not None, o.id
        if o.long:
            assert o.level != "read" or o.id.startswith("studio."), o.id


def test_manifest_is_fresh():
    mf = ROOT / "system" / "registry" / "ops.json"
    assert mf.read_text(encoding="utf-8") == ops_cli.manifest_text(), "请运行 tools/ops.py export"
    data = json.loads(mf.read_text(encoding="utf-8"))
    assert {o["id"] for o in data["ops"]} == set(reg.OPS)


def test_human_ops_not_visible_to_agents():
    assert all(o.level != "human" for o in reg.visible_ops())
    assert {"project.approve", "style.promote", "feedback.review", "feedback.delete", "agent.revise",
            "agent.first_cut", "studio.open_engine"} <= {o.id for o in reg.OPS.values() if o.level == "human"}
