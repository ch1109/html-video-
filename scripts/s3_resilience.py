#!/usr/bin/env python3
"""S3-T4 故障恢复、局部修订与预算守卫自动化回归脚本（AT-07/08/14/18/20/21/22）。

全部在 TemporaryDirectory 中运行，测试结束后零残留；输出统一 JSON 结果报告。
用法：
  .venv/bin/python scripts/s3_resilience.py
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import _budget, _cache, assemble, asset_acquire as aa, media_ingest as mi, studio  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402


def _make_lavfi_mp4(path: Path, *, w: int = 270, h: int = 480, seconds: float = 2.0) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-nostdin",
            "-f", "lavfi", "-i", f"testsrc2=size={w}x{h}:rate=30:duration={seconds}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", str(path),
        ],
        check=True,
    )
    return path


def _two_scene_sb(sc2_label: str = "研发参数") -> dict[str, Any]:
    return {
        "fps": 30,
        "timingDriver": "silent",
        "scenes": [
            {
                "sceneId": "SC01",
                "recipeRef": "SCN-keyword-label@0.1.0",
                "params": {"labelText": "穿透监管", "position": "upper", "holdSec": 1.2},
                "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 30, "cues": []}],
            },
            {
                "sceneId": "SC02",
                "recipeRef": "SCN-keyword-label@0.1.0",
                "params": {"labelText": sc2_label, "position": "lower", "holdSec": 1.2},
                "shots": [{"shotId": "S002", "startFrame": 30, "endFrameExclusive": 60, "cues": []}],
            },
        ],
    }


def _fake_director_subprocess(sample_mp4_bytes: bytes):
    real_run = subprocess.run

    def _runner(cmd, **kwargs):
        if len(cmd) >= 2 and "export_html_video.mjs" in str(cmd[1]) and "--out" in cmd:
            out_path = Path(cmd[cmd.index("--out") + 1])
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(sample_mp4_bytes)
            return subprocess.CompletedProcess(cmd, 0, stdout="exported\n", stderr="")
        return real_run(cmd, **kwargs)

    return _runner


def _case_at07_missing_asset_recovery(tmp: Path, sample_bytes: bytes) -> dict[str, Any]:
    p = tmp / "AT07-PROJ"
    studio.init_project(p, title="AT-07 恢复测试", engine="html-director", timing_driver="silent", width=270, height=480, audio="none")
    (p / "plan/storyboard.json").write_text(json.dumps(_two_scene_sb(), ensure_ascii=False), encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# STYLE", encoding="utf-8")
    (p / "output_video.html").write_text("<script>window.seekTo=()=>{};window.__ready=true;</script>\n", encoding="utf-8")
    (p / "checks/snapshots").mkdir(parents=True, exist_ok=True)
    (p / "checks/snapshots/f0.png").write_bytes(b"png")

    r_plan = studio.plan_project(p)
    assert r_plan.final_status() == "pass"
    plan_hash = _cache.load_cache(p)["steps"]["emit_timing"]["inputHash"]

    # 登记必需资产后删除其磁盘文件，模拟素材丢失中断
    req_file = p / "assets/media/req.mp4"
    req_file.parent.mkdir(parents=True, exist_ok=True)
    req_file.write_bytes(sample_bytes)
    req_sha = file_sha256(req_file)
    (p / "assets/assets.json").write_text(
        json.dumps({"assets": [{"id": "AST-REQ", "path": "assets/media/req.mp4", "sha256": req_sha, "license": "commercial-ok"}]}),
        encoding="utf-8",
    )
    req_file.unlink()

    r_fail = studio.resume_project(p, execute=True, root=ROOT)
    assert r_fail.final_status() == "blocked"
    assert any(i["code"] == "ARTIFACT_MISSING" for i in r_fail.issues)

    # 补齐资产文件后从断点 resume 接续成功，且上游 emit_timing 缓存保持命中未重跑
    req_file.write_bytes(sample_bytes)
    with patch.object(studio.render_tool.subprocess, "run", side_effect=_fake_director_subprocess(sample_bytes)):
        r_ok = studio.resume_project(p, execute=True, root=ROOT)
    assert r_ok.final_status() == "pass"
    assert r_ok.metrics["finalStatus"] == "awaiting_review"
    assert "plan" not in r_ok.metrics["executedSteps"]
    assert _cache.is_hit(p, "emit_timing", plan_hash) == (True, "hit")
    return {"case": "AT-07_missing_asset_resume", "ok": True}


def _case_at08_21_single_scene_revise(tmp: Path, sample_bytes: bytes) -> dict[str, Any]:
    p = tmp / "AT08-PROJ"
    studio.init_project(p, title="AT-08/21 局部修订", engine="html-director", timing_driver="silent", width=270, height=480, audio="none")
    (p / "plan/storyboard.json").write_text(json.dumps(_two_scene_sb("原参数"), ensure_ascii=False), encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# STYLE", encoding="utf-8")
    (p / "output_video.html").write_text("<script>window.seekTo=()=>{};window.__ready=true;</script>\n", encoding="utf-8")
    (p / "checks/snapshots").mkdir(parents=True, exist_ok=True)
    (p / "checks/snapshots/f0.png").write_bytes(b"png")

    with patch.object(studio.render_tool.subprocess, "run", side_effect=_fake_director_subprocess(sample_bytes)):
        studio.plan_project(p)
        studio.assemble_cmd(p, root=ROOT)
        studio.preview_project(p)
        studio.check_project(p, root=ROOT)
        studio.render_project(p, changes="v1")

    v1_sha = file_sha256(p / "exports/v001.mp4")
    sc1_hash = _cache.load_cache(p)["steps"]["scene:SC01"]["inputHash"]

    # 仅改 SC02 文案执行局部修订
    (p / "plan/storyboard.json").write_text(json.dumps(_two_scene_sb("新参数"), ensure_ascii=False), encoding="utf-8")
    with patch.object(studio.render_tool.subprocess, "run", side_effect=_fake_director_subprocess(sample_bytes)):
        r_rev = studio.revise_project(p, change_kind="scene_text", scene_id="SC02", reason="改 SC02 文案", execute=True, root=ROOT)
    assert r_rev.final_status() == "pass"
    assert "plan" not in r_rev.metrics["executedSteps"]
    assert _cache.is_hit(p, "scene:SC01", sc1_hash) == (True, "hit")
    assert file_sha256(p / "exports/v001.mp4") == v1_sha
    assert (p / "exports/v002.mp4").is_file()
    return {"case": "AT-08_21_local_revise_cache_hit", "ok": True}


def _case_at20_budget_and_transient_retry(tmp: Path) -> dict[str, Any]:
    p = tmp / "AT20-PROJ"
    p.mkdir(parents=True)
    cfg = {
        "projectId": "AT20-PROJ",
        "permissions": {"network": True, "publicAssetSearch": True, "paidGeneration": True},
        "budget": {"currency": "CNY", "maxExternalSpend": 2.0, "maxRetryPerTransientFailure": 1},
    }
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")

    cid = _budget.reserve(p, provider="img", action="gen", estimated_cost=1.5, required_permissions=("paidGeneration",))
    _budget.settle(p, cid, actual_cost=1.5)
    try:
        _budget.reserve(p, provider="img", action="gen", estimated_cost=1.0, required_permissions=("paidGeneration",))
        raise AssertionError("预期应触发 BUDGET_EXCEEDED")
    except _budget.BudgetExceededError as exc:
        assert exc.code == "BUDGET_EXCEEDED"
    assert _budget.load_ledger(p)["spent"] == 1.5

    _budget.record_retry(p, category="transient", root_cause="net:timeout")
    try:
        _budget.record_retry(p, category="transient", root_cause="net:timeout")
        raise AssertionError("预期应触发 RETRY_EXHAUSTED")
    except _budget.RetryExhaustedError as exc:
        assert exc.code == "RETRY_EXHAUSTED"
    return {"case": "AT-20_budget_and_transient_limit", "ok": True}


def _case_at22_triaged_repairs_and_direct_guard(tmp: Path, sample_bytes: bytes) -> dict[str, Any]:
    p = tmp / "AT22-PROJ"
    p.mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": "AT22-PROJ", "budget": {"maxExternalSpend": 0}}), encoding="utf-8")

    # 1. 确定性同根因两轮上限
    assert _budget.record_retry(p, category="deterministic", root_cause="LAYOUT_OVERFLOW") == 1
    assert _budget.record_retry(p, category="deterministic", root_cause="LAYOUT_OVERFLOW") == 2
    try:
        _budget.record_retry(p, category="deterministic", root_cause="LAYOUT_OVERFLOW")
        raise AssertionError("预期确定性第 3 轮升级人工")
    except _budget.RetryExhaustedError:
        pass

    # 2. 审美迭代 5 轮不阻断
    for i in range(1, 6):
        assert _budget.record_retry(p, category="aesthetic", root_cause="motion-polish") == i

    # 3. directMode 下未授权资产依然强制阻塞
    pa = tmp / "AT22-DIR"
    studio.init_project(pa, title="直出守卫", direct=True)
    sb = _two_scene_sb()
    sb["scenes"][0]["shots"][0]["assetEdits"] = [{"assetId": "AST-UNV", "audio": "mute"}]
    (pa / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    clip = pa / "assets/media/unv.mp4"
    clip.parent.mkdir(parents=True, exist_ok=True)
    clip.write_bytes(sample_bytes)
    (pa / "assets/assets.json").write_text(
        json.dumps({"assets": [{"id": "AST-UNV", "path": "assets/media/unv.mp4", "license": "unverified", "meta": {"frames": 60}}]}),
        encoding="utf-8",
    )
    r_dir = assemble.assemble_project(pa, root=ROOT, direct=True)
    assert any(i["code"] == "ASSET_LICENSE_INVALID" for i in r_dir.issues)
    return {"case": "AT-22_triaged_repairs_and_direct_guard", "ok": True}


def _case_at18_and_at14_supply_blocks(tmp: Path, sample_bytes: bytes) -> list[dict[str, Any]]:
    root = tmp / "SROOT"
    root.mkdir()
    proj = tmp / "AT18-PROJ"
    studio.init_project(proj, title="AT-18/14 供应链")
    pj = json.loads((proj / "project.json").read_text())
    pj["permissions"] = {"network": True, "publicAssetSearch": True, "paidGeneration": False}
    (proj / "project.json").write_text(json.dumps(pj), encoding="utf-8")

    # AT-14 生图无权阻断
    r_gen = aa.acquire({"provider": "image-generation", "license": "commercial-ok", "prompt": "obsidian desk"}, project=proj, root=root, asset_id="AST-G")
    assert r_gen.final_status() == "blocked" and any(i["code"] == "PERMISSION_DENIED" for i in r_gen.issues)

    # AT-18 缺密钥 / Mock 429 / 未授权许可 / 合规下载
    mode = {"code": 200}

    class H(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            return

        def do_GET(self):
            if mode["code"] == 429:
                self.send_response(429)
                self.end_headers()
                return
            if self.path.startswith("/videos/search"):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"videos": [{"id": 7, "url": "https://www.pexels.com/video/7/", "duration": 2, "video_files": [{"width": 270, "height": 480, "link": "/m/7.mp4"}]}]}).encode())
                return
            if self.path == "/m/7.mp4":
                self.send_response(200)
                self.send_header("Content-Type", "video/mp4")
                self.end_headers()
                self.wfile.write(sample_bytes)
                return
            self.send_response(404)
            self.end_headers()

    srv = HTTPServer(("127.0.0.1", 0), H)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    base = f"http://127.0.0.1:{srv.server_port}"
    try:
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("PEXELS_API_KEY", None)
            r_nokey = aa.search({"provider": "pexels", "keywords": ["desk"]}, root=root, project=proj, pexels_api_base=base)
            assert r_nokey.final_status() == "blocked" and any(i["code"] == "PROVIDER_KEY_MISSING" for i in r_nokey.issues)

        secret = "PX_RESILIENCE_SECRET"
        with patch.dict(os.environ, {"PEXELS_API_KEY": secret}):
            mode["code"] = 429
            r_429 = aa.search({"provider": "pexels", "keywords": ["desk"]}, root=root, project=proj, pexels_api_base=base)
            assert r_429.final_status() == "blocked" and any(i["code"] == "RATE_LIMITED" for i in r_429.issues)

            mode["code"] = 200
            r_ok = aa.search({"provider": "pexels", "keywords": ["desk"]}, root=root, project=proj, pexels_api_base=base)
            cand = r_ok.metrics["candidates"][0]
            r_unv = aa.acquire({**cand, "license": "unverified"}, project=proj, root=root, asset_id="AST-BAD", pexels_api_base=base)
            assert r_unv.final_status() == "blocked" and any(i["code"] == "LICENSE_UNVERIFIED" for i in r_unv.issues)

            r_dl = aa.acquire(cand, project=proj, root=root, asset_id="AST-PX-7", pexels_api_base=base)
            assert r_dl.final_status() == "pass"
            assert secret not in (proj / "assets/assets.json").read_text(encoding="utf-8")
    finally:
        srv.shutdown()
        srv.server_close()

    return [{"case": "AT-18_pexels_blocks_and_acquire", "ok": True}, {"case": "AT-14_gen_permission_blocked", "ok": True}]


def run_all() -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="s3-resilience-") as td:
        tmp = Path(td)
        sample = _make_lavfi_mp4(tmp / "fixture.mp4", w=270, h=480, seconds=2.0)
        sample_bytes = sample.read_bytes()

        cases = [
            _case_at07_missing_asset_recovery(tmp, sample_bytes),
            _case_at08_21_single_scene_revise(tmp, sample_bytes),
            _case_at20_budget_and_transient_retry(tmp),
            _case_at22_triaged_repairs_and_direct_guard(tmp, sample_bytes),
            *_case_at18_and_at14_supply_blocks(tmp, sample_bytes),
        ]
    ok = all(c.get("ok") for c in cases) and len(cases) == 6
    return {"status": "pass" if ok else "fail", "passed": len(cases), "cases": cases}


def main() -> int:
    rep = run_all()
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    return 0 if rep["status"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
