"""S3-T1 步骤缓存与预算/分类重试守卫单元测试（AT-07/08/20/21/22）。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import _budget, _cache


def _make_proj(tmp_path: Path, *, perms: dict | None = None, budget: dict | None = None) -> Path:
    p = tmp_path / "PROJECT-TEST"
    p.mkdir()
    cfg = {
        "projectId": "PROJECT-TEST",
        "permissions": perms or {"network": False, "publicAssetSearch": False, "paidGeneration": False},
        "budget": budget or {"currency": "CNY", "maxExternalSpend": 10.0, "maxRetryPerTransientFailure": 1},
    }
    (p / "project.json").write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
    return p


def test_cache_hit_invalidation_and_tamper_detection(tmp_path):
    p = _make_proj(tmp_path)
    src = p / "inputs" / "a.txt"
    src.parent.mkdir(parents=True)
    src.write_text("alpha", encoding="utf-8")
    out = p / "composition" / "sc01.html"
    out.parent.mkdir(parents=True)
    out.write_text("<div>v1</div>", encoding="utf-8")

    h1 = _cache.step_input_hash(files=[src], params={"label": "穿透"})
    _cache.record_step(p, "scene:S001", h1, ["composition/sc01.html"])
    assert _cache.is_hit(p, "scene:S001", h1) == (True, "hit")

    # 改参数或输入导致 input_changed
    h2 = _cache.step_input_hash(files=[src], params={"label": "排雷"})
    assert _cache.is_hit(p, "scene:S001", h2) == (False, "input_changed")

    # 篡改产物文件导致 output_modified
    out.write_text("<div>tampered</div>", encoding="utf-8")
    assert _cache.is_hit(p, "scene:S001", h1) == (False, "output_modified")

    # 重记录后删除产物导致 output_missing
    _cache.record_step(p, "scene:S001", h1, [out])
    out.unlink()
    assert _cache.is_hit(p, "scene:S001", h1) == (False, "output_missing")

    # 显式失效
    out.write_text("<div>v2</div>", encoding="utf-8")
    _cache.record_step(p, "scene:S001", h1, [out])
    assert _cache.invalidate_steps(p, ["scene:S001", "nonexistent"]) == ["scene:S001"]
    assert _cache.is_hit(p, "scene:S001", h1) == (False, "invalidated")


def test_compute_invalidation_preserves_upstream_and_propagates_duration():
    sb = {
        "scenes": [
            {"sceneId": "SC01"},
            {"sceneId": "SC02"},
            {"sceneId": "SC03"},
        ]
    }
    res_text = _cache.compute_invalidation("scene_text", scene_id="SC02", storyboard=sb)
    assert res_text["affectedScenes"] == ["SC02"]
    assert "align" in res_text["preservedSteps"]
    assert "audio_mix" in res_text["preservedSteps"]
    assert "scene:SC01" in res_text["preservedSteps"]
    assert "scene:SC03" in res_text["preservedSteps"]
    assert "scene:SC02" in res_text["invalidatedSteps"]

    res_asset = _cache.compute_invalidation("shot_asset", scene_id="SC01", shot_id="S001", asset_id="AST-1", storyboard=sb)
    assert "asset_inspect:AST-1" in res_asset["invalidatedSteps"]
    assert "unrelated_assets" in res_asset["preservedSteps"]
    assert "scene:SC02" in res_asset["preservedSteps"]

    res_dur = _cache.compute_invalidation("duration_or_audio", scene_id="SC02", storyboard=sb)
    assert res_dur["affectedScenes"] == ["SC02", "SC03"]
    assert "scene:SC01" in res_dur["preservedSteps"]
    assert "emit_timing" in res_dur["invalidatedSteps"]
    assert "scene:SC03" in res_dur["invalidatedSteps"]

    res_style = _cache.compute_invalidation("style_tokens", storyboard=sb)
    assert res_style["affectedScenes"] == ["SC01", "SC02", "SC03"]
    assert "tokens_lint" in res_style["invalidatedSteps"]


def test_budget_permission_reserve_settle_and_hard_stop(tmp_path):
    p = _make_proj(
        tmp_path,
        perms={"network": False, "publicAssetSearch": True, "paidGeneration": False},
        budget={"currency": "CNY", "maxExternalSpend": 5.0, "maxRetryPerTransientFailure": 1},
    )

    # 未授权禁止调用且不改账本
    with pytest.raises(_budget.PermissionDeniedError) as exc:
        _budget.reserve(p, provider="pexels", action="search", estimated_cost=0.0, required_permissions=("network", "publicAssetSearch"))
    assert exc.value.code == "PERMISSION_DENIED"
    assert not (p / _budget.LEDGER_REL).exists()

    # 超预算拒绝且账本保持干净
    with pytest.raises(_budget.BudgetExceededError) as exc2:
        _budget.reserve(p, provider="img", action="gen", estimated_cost=6.0, required_permissions=("publicAssetSearch",))
    assert exc2.value.code == "BUDGET_EXCEEDED"
    assert _budget.load_ledger(p)["spent"] == 0.0

    # 正常预留 + 实际花费结算
    cid1 = _budget.reserve(p, provider="pexels", action="acquire", estimated_cost=3.0, required_permissions=("publicAssetSearch",))
    assert _budget.load_ledger(p)["reserved"] == 3.0
    _budget.settle(p, cid1, actual_cost=2.5, status="settled")
    led = _budget.load_ledger(p)
    assert led["reserved"] == 0.0 and led["spent"] == 2.5

    # 未知费用结算记录 unknown，不伪称 0 成本
    cid2 = _budget.reserve(p, provider="pexels", action="retry", estimated_cost=2.0, required_permissions=("publicAssetSearch",))
    rec2 = _budget.settle(p, cid2, actual_cost=None, status="failed", note="timeout")
    assert rec2["actualCost"] is None and rec2["costNote"] == "unknown"
    assert _budget.load_ledger(p)["reserved"] == 0.0


def test_retry_categories_distinguish_transient_deterministic_and_aesthetic(tmp_path):
    p = _make_proj(tmp_path, budget={"currency": "CNY", "maxExternalSpend": 0, "maxRetryPerTransientFailure": 1})

    # transient 上限 1
    assert _budget.record_retry(p, category="transient", root_cause="pexels:429") == 1
    with pytest.raises(_budget.RetryExhaustedError):
        _budget.record_retry(p, category="transient", root_cause="pexels:429")

    # deterministic 同根因上限 2
    assert _budget.record_retry(p, category="deterministic", root_cause="SAFE_ZONE_FAIL") == 1
    assert _budget.record_retry(p, category="deterministic", root_cause="SAFE_ZONE_FAIL") == 2
    with pytest.raises(_budget.RetryExhaustedError):
        _budget.record_retry(p, category="deterministic", root_cause="SAFE_ZONE_FAIL")

    # aesthetic 永不阻断
    for i in range(1, 11):
        assert _budget.record_retry(p, category="aesthetic", root_cause="composition-polish") == i


def test_cache_relative_project_path_no_double_prefix_and_preserves_emit_timing(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    proj_rel = Path("projects/P-REL")
    timing_file = proj_rel / "composition" / "timing.js"
    timing_file.parent.mkdir(parents=True)
    timing_file.write_text("window.TIMING = {};\n", encoding="utf-8")

    h = _cache.step_input_hash(files=[timing_file], params={"fps": 30})
    entry = _cache.record_step(proj_rel, "emit_timing", h, [timing_file])
    assert entry["outputs"][0]["path"] == "composition/timing.js"
    assert entry["outputs"][0]["sha256"] != "MISSING"
    assert _cache.is_hit(proj_rel, "emit_timing", h) == (True, "hit")

    res_text = _cache.compute_invalidation("scene_text", scene_id="SC01", storyboard={"scenes": [{"sceneId": "SC01"}]})
    assert "emit_timing" in res_text["preservedSteps"]


def test_process_reservations_and_unknown_settlement(tmp_path):
    import subprocess, sys
    p = _make_proj(tmp_path)
    code = '''from tools import _budget as b
import sys
try: print(b.reserve(sys.argv[1], provider='fixture', action='test', estimated_cost=8))
except b.BudgetExceededError: print('blocked')'''
    workers = [subprocess.Popen([sys.executable, '-c', code, str(p)],stdout=subprocess.PIPE,text=True) for _ in range(2)]
    results = [w.communicate(timeout=10)[0].strip() for w in workers]
    assert results.count('blocked') == 1
    cid = next(v for v in results if v != 'blocked')
    _budget.settle(p, cid, actual_cost=None)
    with pytest.raises(_budget.BudgetExceededError):
        _budget.reserve(p,provider='test',action='test',estimated_cost=3)
    for _ in range(2):
        _budget.settle(p,cid,actual_cost=6)
    ledger = _budget.load_ledger(p)
    assert ledger['spent']==6 and ledger['unresolved']==0


def test_legacy_unknown_call_still_occupies_budget(tmp_path):
    project = _make_proj(tmp_path)
    call = _budget.reserve(project, provider='fixture', action='test', estimated_cost=8)
    _budget.settle(project, call, actual_cost=None)
    old = _budget.load_ledger(project)
    del old['unresolved']
    _budget.save_ledger(project, old)
    with pytest.raises(_budget.BudgetExceededError):
        _budget.reserve(project, provider='fixture', action='test', estimated_cost=3)
    _budget.settle(project, call, actual_cost=5)
    assert _budget.load_ledger(project)['unresolved'] == 0
