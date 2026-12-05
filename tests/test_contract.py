import json
import re

from tools import _contract as c


def test_run_id_format_and_uniqueness():
    a, b = c.new_run_id(), c.new_run_id()
    assert re.fullmatch(r"RUN-\d{8}-\d{6}-[0-9a-f]{4}", a)
    assert a != b


def test_aggregate_status():
    assert c.aggregate([]) == "pass"
    assert c.aggregate(["pass", "not-applicable"]) == "pass"
    assert c.aggregate(["pass", "needs-review"]) == "needs-review"
    assert c.aggregate(["pass", "not-tested"]) == "needs-review"
    assert c.aggregate(["needs-review", "fail"]) == "fail"


def test_check_rejects_unknown_state():
    import pytest
    with pytest.raises(ValueError):
        c.Check("x", "ok")


def test_emit_writes_run_log_and_exit_code(tmp_path, capsys):
    r = c.Result(tool="demo")
    r.add_check(c.Check("decode", "pass"))
    r.add_issue("X_BAD", "boom", severity="blocking", location="a.mp4")
    r.add_check(c.Check("spec", "fail"))
    code = r.emit(project_dir=tmp_path)
    out = json.loads(capsys.readouterr().out)
    assert code == 1
    assert out["status"] == "fail"
    assert out["tool"] == "demo"
    assert out["issues"][0]["code"] == "X_BAD"
    assert out["metrics"]["durationMs"] >= 0
    log = tmp_path / "runs" / f"{out['runId']}.json"
    assert json.loads(log.read_text())["runId"] == out["runId"]


def test_explicit_blocked_status_exit_code(capsys):
    r = c.Result(tool="demo")
    r.status = "blocked"
    assert r.emit() == 2
