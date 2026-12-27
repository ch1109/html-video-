"""持久化异步试做运行器（QA18 / QA26）单测：
覆盖在线/离线状态、模板真实试跑、真实项目试做隔离性、离线 503 追溯、孤立 running 修复、路径穿越拦截及 look_api 转发。
"""
from __future__ import annotations

import hashlib
import json
import shutil
import time
from pathlib import Path

import pytest

from tools import look_api, look_library as lib, look_runner as runner

ROOT = Path(__file__).resolve().parent.parent
TEST_ASSET = "E001"  # 3 秒轻量样片，支持参数 left/key/right 与 16:9/9:16/1:1


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _wait_terminal(root: Path, run_id: str, timeout: float = 90.0) -> dict:
    deadline = time.monotonic() + timeout
    last: dict = {}
    while time.monotonic() < deadline:
        last = runner.get(root, run_id)
        if last.get("status") in {"done", "failed", "interrupted", "cancelled"}:
            return last
        time.sleep(0.25)
    raise AssertionError(f"运行器任务 {run_id} 在 {timeout}s 内未结束，最后状态：{last}")


@pytest.fixture()
def sandbox(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """隔离沙盒：拷贝库元数据、软链样片目录，并确保不继承外部离线开关。"""
    monkeypatch.delenv("AVS_LOOK_RUNNER_OFFLINE", raising=False)
    for rel in ("library/source", "library/revisions", "library/catalog", "library/pages", "library/media", "library/atlas"):
        shutil.copytree(ROOT / rel, tmp_path / rel)
    for rel in ("library/samples", "library/works", "library/sketches"):
        if (ROOT / rel).is_dir():
            (tmp_path / rel).symlink_to(ROOT / rel)
    for rel in ("library/taxonomy.json", "library/placement.txt", "library/facets.txt"):
        shutil.copy(ROOT / rel, tmp_path / rel)
    proj = tmp_path / "projects" / "P-RUNNER-TEST"
    (proj / "edit").mkdir(parents=True)
    (proj / "project.json").write_text(json.dumps({"projectId": "P-RUNNER-TEST", "title": "运行器隔离测试项目"}, ensure_ascii=False), encoding="utf-8")
    (proj / "script.md").write_text("# 正式脚本\n不可被试做运行器修改。\n", encoding="utf-8")
    (proj / "edit" / "timeline.json").write_text(json.dumps({"version": 1, "tracks": []}, ensure_ascii=False), encoding="utf-8")
    return tmp_path


def test_status_online_and_offline(sandbox: Path, monkeypatch: pytest.MonkeyPatch):
    """① 在线/离线状态检测（含环境变量与哨兵文件两种离线方式）。"""
    st = runner.status(sandbox)
    assert st["online"] is True
    assert st["engine"] == "local-chromium"
    assert st["estimate"]["seconds"] == 10
    assert st["estimate"]["durationRange"] == [1, 60]
    assert "无外部API费用" in st["estimate"]["cost"]

    monkeypatch.setenv("AVS_LOOK_RUNNER_OFFLINE", "1")
    off_env = runner.status(sandbox)
    assert off_env["online"] is False
    assert "AVS_LOOK_RUNNER_OFFLINE" in off_env["reason"]

    monkeypatch.delenv("AVS_LOOK_RUNNER_OFFLINE", raising=False)
    flag = sandbox / ".workbench" / "runner.offline"
    flag.parent.mkdir(parents=True, exist_ok=True)
    flag.write_text("offline\n", encoding="utf-8")
    off_flag = runner.status(sandbox)
    assert off_flag["online"] is False
    assert "runner.offline" in off_flag["reason"]


def test_template_run_and_offline_history_traceability(sandbox: Path, monkeypatch: pytest.MonkeyPatch):
    """② 模板真实试跑产出可播 MP4（verified=True）且 ④ 离线新任务返 503 并记 failed，同时历史产物仍可追溯。"""
    res = runner.start(
        sandbox,
        None,
        {
            "id": TEST_ASSET,
            "params": {"key": "紧"},
            "aspect": "16:9",
            "duration": 1,
            "note": "模板真实试跑验收",
            "selectedTraits": ["节奏切换"],
        },
        by="tester",
    )
    rec0 = res["run"]
    assert res["runner"]["online"] is True
    assert rec0["kind"] == "template"
    assert rec0["projectId"] is None
    assert rec0["status"] == "queued"
    assert rec0["artifact"] is None
    assert rec0["source"]["assetId"] == TEST_ASSET

    done = _wait_terminal(sandbox, rec0["id"])
    assert done["status"] == "done", f"期望 done，实得：{done}"
    assert done["error"] is None
    art = done["artifact"]
    assert art is not None and art["verified"] is True
    assert art["url"].startswith("/files/previews/look/")
    assert art["path"].startswith("previews/look/")
    mp4 = sandbox / art["path"]
    assert mp4.is_file() and mp4.stat().st_size > 0
    assert art["bytes"] == mp4.stat().st_size
    assert art["sha256"] == _sha256(mp4)
    assert art["width"] > 0 and art["height"] > 0 and art["duration"] > 0
    assert done["source"]["assetId"] == TEST_ASSET
    assert "url" not in done["source"]  # source 与 artifact 严格分离

    # ④ 切换离线：新任务必须返 503 并持久化 failed，同时历史已验证产物仍 100% 返回
    monkeypatch.setenv("AVS_LOOK_RUNNER_OFFLINE", "1")
    with pytest.raises(lib.LookError) as exc_info:
        runner.start(sandbox, None, {"id": TEST_ASSET, "params": {"key": "停"}, "aspect": "16:9", "duration": 1})
    assert exc_info.value.status == 503
    assert exc_info.value.code == "RUNNER_OFFLINE"

    rows = runner.listing(sandbox, asset_id=TEST_ASSET)
    assert len(rows) == 2
    failed_row = next(r for r in rows if r["id"] != rec0["id"])
    assert failed_row["status"] == "failed"
    assert failed_row["artifact"] is None
    assert "离线" in (failed_row["error"] or "")
    hist = next(r for r in rows if r["id"] == rec0["id"])
    assert hist["status"] == "done"
    assert hist["artifact"]["verified"] is True
    assert hist["artifact"]["sha256"] == art["sha256"]


def test_project_trial_isolated_from_main_files(sandbox: Path):
    """③ 真实项目试做仅写 previews/look/ + trial.json（分列 source 与 result），绝不改写项目主数据。"""
    proj = sandbox / "projects" / "P-RUNNER-TEST"
    protected = [proj / "project.json", proj / "script.md", proj / "edit" / "timeline.json"]
    before = {str(p.relative_to(proj)): _sha256(p) for p in protected}

    res = runner.start(
        sandbox,
        proj,
        {
            "id": TEST_ASSET,
            "params": {"left": "前段", "right": "后段"},
            "aspect": "16:9",
            "duration": 1,
            "note": "项目试做不改正式轨",
        },
        by="tester",
    )
    rec0 = res["run"]
    assert rec0["kind"] == "project_trial"
    assert rec0["projectId"] == "P-RUNNER-TEST"

    done = _wait_terminal(sandbox, rec0["id"])
    assert done["status"] == "done", f"期望 done，实得：{done}"
    art = done["artifact"]
    assert art["verified"] is True
    assert art["path"].startswith("projects/P-RUNNER-TEST/previews/look/")
    mp4 = sandbox / art["path"]
    assert mp4.is_file() and mp4.stat().st_size > 0
    trial_path = mp4.with_suffix(".trial.json")
    assert trial_path.is_file()
    trial_doc = json.loads(trial_path.read_text(encoding="utf-8"))
    assert trial_doc["runId"] == rec0["id"]
    assert trial_doc["projectId"] == "P-RUNNER-TEST"
    assert trial_doc["source"]["assetId"] == TEST_ASSET
    assert trial_doc["result"]["verified"] is True
    assert trial_doc["result"]["sha256"] == art["sha256"]
    assert "url" not in trial_doc["source"]

    after = {str(p.relative_to(proj)): _sha256(p) for p in protected}
    assert after == before

    proj_rows = runner.listing(sandbox, project_id="P-RUNNER-TEST")
    assert len(proj_rows) == 1 and proj_rows[0]["id"] == rec0["id"]


def test_orphan_running_repaired_to_interrupted(sandbox: Path):
    """⑤ 失活 PID 的孤立 running 记录自动修复标为 interrupted 并落盘。"""
    rid = "RUN-20261227-120000-abcdef"
    runs_dir = sandbox / ".workbench" / "look_runs"
    runs_dir.mkdir(parents=True, exist_ok=True)
    orphan = {
        "id": rid,
        "kind": "template",
        "assetId": TEST_ASSET,
        "assetName": "测试资产",
        "assetRevision": 1,
        "sampleSha": "00000000",
        "projectId": None,
        "status": "running",
        "inputs": {"params": {}, "aspect": "16:9", "duration": 1, "selectedTraits": [], "note": ""},
        "source": {"assetId": TEST_ASSET, "assetName": "测试资产", "revision": 1, "sampleSha": "00000000", "origin": "library/samples/E001"},
        "artifact": None,
        "estimate": dict(runner.ESTIMATE),
        "error": None,
        "pid": 99999999,
        "createdAt": "2026-12-27T12:00:00+08:00",
        "startedAt": "2026-12-27T12:00:01+08:00",
        "finishedAt": None,
    }
    (runs_dir / f"{rid}.json").write_text(json.dumps(orphan, ensure_ascii=False), encoding="utf-8")

    rows = runner.listing(sandbox, asset_id=TEST_ASSET)
    assert len(rows) == 1
    assert rows[0]["status"] == "interrupted"
    assert rows[0]["finishedAt"] is not None
    # 验证已写回磁盘
    persisted = json.loads((runs_dir / f"{rid}.json").read_text(encoding="utf-8"))
    assert persisted["status"] == "interrupted"
    assert runner.get(sandbox, rid)["status"] == "interrupted"


@pytest.mark.parametrize("bad_id", [
    "",
    "../secret",
    "../../etc/passwd",
    "RUN-20261227-120000-abcdef/../../x",
    "RUN-bad",
    "RUN-20261227-120000-ABCDEF",  # 必须小写 hex6
])
def test_path_traversal_rejected(sandbox: Path, bad_id: str):
    """⑥ run_id 严格正则校验拦截路径穿越。"""
    with pytest.raises(lib.LookError) as exc_info:
        runner.get(sandbox, bad_id)
    assert exc_info.value.status == 400
    assert exc_info.value.code == "INVALID_RUN_ID"


def test_look_api_wiring(sandbox: Path, monkeypatch: pytest.MonkeyPatch):
    """验证 tools/look_api.py 的 act() 与 project_act() 新增动作转发正确。"""
    monkeypatch.setenv("AVS_LOOK_RUNNER_OFFLINE", "1")
    st = look_api.act(sandbox, "runner", {})
    assert st["online"] is False

    with pytest.raises(lib.LookError) as exc1:
        look_api.act(sandbox, "run", {"id": TEST_ASSET, "duration": 1})
    assert exc1.value.status == 503

    with pytest.raises(lib.LookError) as exc2:
        look_api.project_act(sandbox, "P-RUNNER-TEST", "trial", {"id": TEST_ASSET, "duration": 1})
    assert exc2.value.status == 503

    all_runs = look_api.act(sandbox, "runs", {"id": TEST_ASSET})
    assert len(all_runs["items"]) == 2
    assert all_runs["runner"]["online"] is False

    proj_runs = look_api.project_act(sandbox, "P-RUNNER-TEST", "runs", {})
    assert len(proj_runs["items"]) == 1
    assert proj_runs["items"][0]["projectId"] == "P-RUNNER-TEST"

    one = look_api.act(sandbox, "runstatus", {"runId": proj_runs["items"][0]["id"]})
    assert one["run"]["status"] == "failed"
    assert one["runner"]["online"] is False
