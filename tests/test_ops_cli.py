#!/usr/bin/env python3
"""S10-A2 / A5：通用 CLI tools/ops.py。

链路测试克隆 PROJECT-S4-REUSE-1 到 projects/ZZ-PYTEST-OPS-*（结束后删除），
经 ops.py 跑 plan → assemble → check → render → qc_explain，并与直接运行 studio.py 的结果对照。
"""
from __future__ import annotations

import json
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from tools import ops_registry as reg

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable


def ops(*args: str) -> tuple[int, dict]:
    p = subprocess.run([PY, str(ROOT / "tools" / "ops.py"), *args], cwd=ROOT, capture_output=True, text=True, timeout=900)
    return p.returncode, json.loads(p.stdout)


def call(op: str, args: dict, **kw) -> tuple[int, dict]:
    return ops("call", op, "--json", json.dumps(args, ensure_ascii=False), *kw.get("extra", ()))


@pytest.fixture
def clone():
    pid = f"ZZ-PYTEST-OPS-{secrets.token_hex(3)}"
    rc, out = call("project.clone", {"projectId": "PROJECT-S4-REUSE-1", "newProjectId": pid})
    assert rc == 0, out
    yield pid
    shutil.rmtree(ROOT / "projects" / pid, ignore_errors=True)


def test_list_and_describe():
    p = subprocess.run([PY, str(ROOT / "tools" / "ops.py"), "list", "--json"], cwd=ROOT, capture_output=True, text=True)
    rows = json.loads(p.stdout)
    assert {r["id"] for r in rows} == set(reg.OPS)
    rc, d = ops("describe", "project.render")
    assert rc == 0 and d["level"] == "project" and d["long"] is True and "projectId" in d["params"]["required"]


@pytest.mark.slow
def test_chain_plan_to_render_matches_studio(clone):
    for op in ("project.plan", "project.assemble", "project.check", "project.render"):
        rc, out = call(op, {"projectId": clone})
        assert rc == 0 and out["metrics"]["result"]["status"] == "done", (op, out)
    rc, q = call("project.qc_explain", {"projectId": clone})
    assert rc == 0 and q["metrics"]["result"]["version"] == "v001"
    rc, via_ops = call("project.status", {"projectId": clone})
    direct = json.loads(subprocess.run([PY, str(ROOT / "tools" / "studio.py"), "status", "--project", f"projects/{clone}"],
                                       cwd=ROOT, capture_output=True, text=True).stdout)
    a, b = via_ops["metrics"]["result"]["metrics"], direct["metrics"]
    a.pop("durationMs", None), b.pop("durationMs", None)
    assert a == b and a["status"] == "awaiting_review"
    rc, fr = call("project.frames", {"projectId": clone, "times": [1.0]})
    assert rc == 0 and fr["metrics"]["result"]["artifacts"][0].endswith("_v001.png")


def test_feedback_agent_side(clone):
    rc, out = call("feedback.add", {"projectId": clone, "comment": "开场标题停留偏短", "timeSec": 1.0})
    item = out["metrics"]["result"]["item"]
    assert rc == 0 and item["author"] == "agent" and item["history"][0]["by"] == "agent"
    rc, out = call("feedback.mark", {"projectId": clone, "feedbackId": item["id"], "status": "in_progress"})
    assert rc == 0 and out["metrics"]["result"]["item"]["status"] == "in_progress"
    rc, out = call("feedback.mark", {"projectId": clone, "feedbackId": item["id"], "status": "verified"})
    assert rc == 1 and out["issues"][0]["code"] == "INVALID_PARAM"  # Schema 层就不允许 Agent 写 verified


@pytest.mark.parametrize("op,args,code,rc", [
    ("project.approve", {"projectId": "PROJECT-S4-REUSE-1"}, "HUMAN_ONLY", 2),
    ("style.promote", {}, "HUMAN_ONLY", 2),
    ("project.get", {"projectId": "PROJECT-S4-REUSE-1", "x": 1}, "INVALID_PARAM", 1),
    ("project.get", {"projectId": "../etc"}, "INVALID_PARAM", 1),
    ("project.import_audio", {"projectId": "PROJECT-S4-REUSE-1", "path": "tools/ops.py"}, "PATH_FORBIDDEN", 1),
    ("acquire.search", {"provider": "pexels", "keywords": ["x"]}, "PERMISSION_DENIED", 2),
    ("no.such", {}, "UNKNOWN_OP", 1),
])
def test_rejections(op, args, code, rc):
    got_rc, out = call(op, args)
    assert out["issues"][0]["code"] == code and got_rc == rc, out


def test_scope_denied():
    rc, out = call("project.get", {"projectId": "PROJECT-S4-REUSE-2"}, extra=("--project-scope", "PROJECT-S4-REUSE-1"))
    assert rc == 2 and out["issues"][0]["code"] == "SCOPE_DENIED"


def test_audit_log_written():
    call("project.list", {})
    rows = (ROOT / ".workbench" / "ops-log.jsonl").read_text(encoding="utf-8").strip().splitlines()
    last = json.loads(rows[-1])
    assert last["op"] == "project.list" and last["caller"] == "cli" and "paramsDigest" in last
