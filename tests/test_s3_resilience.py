"""S3-T4 故障恢复、局部修订与预算守卫集成回归测试。"""
from __future__ import annotations

from scripts.s3_resilience import run_all


def test_s3_resilience_all_six_scenarios_pass():
    rep = run_all()
    assert rep["status"] == "pass"
    assert rep["passed"] == 6
    assert all(c["ok"] for c in rep["cases"])
