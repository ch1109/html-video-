"""S3-T3 studio.py 全流程、断点恢复（AT-09）、直出模式（AT-15）与局部修订（AT-08/21）单元测试。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tests.media import make_video
from tools import _cache, studio
from tools._fingerprint import file_sha256


def _write_two_scene_storyboard(p: Path, *, sc2_label: str = "研发参数") -> None:
    sb = {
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
    (p / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False, indent=2), encoding="utf-8")


def test_studio_lifecycle_direct_resume_and_revise_preserves_cache_and_history(tmp_path, monkeypatch):
    p = tmp_path / "PROJECT-PIPE"
    r_init = studio.init_project(
        p,
        title="端到端闭环验证",
        engine="html-director",
        timing_driver="silent",
        width=270,
        height=480,
        fps=30,
        audio="none",
        direct=True,
    )
    assert r_init.final_status() == "pass"
    _write_two_scene_storyboard(p, sc2_label="研发参数")
    (p / "STYLE_PACK.md").write_text("# STYLE", encoding="utf-8")
    (p / "output_video.html").write_text(
        "<!doctype html><html><body><script>window.seekTo=function(){};window.__ready=true;</script></body></html>\n",
        encoding="utf-8",
    )
    (p / "checks/snapshots").mkdir(parents=True, exist_ok=True)
    (p / "checks/snapshots/f0.png").write_bytes(b"png")

    # 模拟 html-director 渲染脚本产出真实小 mp4（让 check_output 和 make_contact_sheet 全程真跑）
    real_run = subprocess.run

    def fake_render_run(cmd, **kwargs):
        if len(cmd) >= 2 and "export_html_video.mjs" in str(cmd[1]) and "--out" in cmd:
            out_path = Path(cmd[cmd.index("--out") + 1])
            make_video(out_path, w=270, h=480, seconds=2.0, audio=None)
            return subprocess.CompletedProcess(cmd, 0, stdout="exported\n", stderr="")
        return real_run(cmd, **kwargs)

    monkeypatch.setattr(studio.render_tool.subprocess, "run", fake_render_run)

    # plan → 缓存第二次再 plan 必命中
    assert studio.plan_project(p).final_status() == "pass"
    r_plan_hit = studio.plan_project(p)
    assert r_plan_hit.metrics["cacheHit"] is True

    # assemble → preview → check → render (AT-15 directMode)
    assert studio.assemble_cmd(p, direct=True).final_status() == "pass"
    assert studio.preview_project(p).final_status() == "pass"
    assert studio.check_project(p).final_status() == "pass"
    r_rnd = studio.render_project(p, changes="首版直出")
    assert r_rnd.final_status() == "pass"
    assert r_rnd.metrics["reviewNotice"] == "待人工验收"

    v1 = p / "exports/v001.mp4"
    v1_sha = file_sha256(v1)
    assert (p / "checks/output.json").is_file()
    assert (p / "previews/contact-sheet.png").is_file()

    # 新会话只读断点状态 (AT-09)
    st = studio.status_project(p)
    assert st.metrics["status"] == "awaiting_review" and st.metrics["latestExport"] == "v001"
    r_res = studio.resume_project(p, execute=False)
    assert "emit_timing" in r_res.metrics["reusableCacheSteps"]

    # 修改 SC02 文案并局部修订 (AT-08/21)
    _write_two_scene_storyboard(p, sc2_label="技术边界")
    r_rev = studio.revise_project(p, change_kind="scene_text", scene_id="SC02", reason="更新 SC02 关键词", execute=True)
    assert r_rev.final_status() == "pass"
    # emit_timing 未在 executedSteps 内（上游未重跑）且 SC01 保持缓存记录有效
    assert "emit_timing" not in r_rev.metrics["executedSteps"]
    assert "plan" not in r_rev.metrics["executedSteps"]
    assert (p / "exports/v002.mp4").is_file()
    assert file_sha256(v1) == v1_sha  # v001 只读不覆盖
    assert json.loads((p / "project.json").read_text())["exports"][0]["reviewStatus"] == "superseded"


def test_revise_rejects_missing_or_unknown_scene_with_structured_issue(tmp_path):
    """改文案 / 换素材须指明存在的 sceneId：给结构化错误码，不抛 Python 异常，也不改项目状态。"""
    p = tmp_path / "P"
    (p / "plan").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": "P", "status": "awaiting_review"}), encoding="utf-8")
    _write_two_scene_storyboard(p)
    for kind in ("scene_text", "shot_asset"):
        r = studio.revise_project(p, change_kind=kind, reason="缺 sceneId")
        assert r.final_status() == "blocked"
        assert r.issues[0]["code"] == "REVISE_SCENE_REQUIRED"
    r = studio.revise_project(p, change_kind="scene_text", scene_id="SC09", reason="不存在的幕")
    assert r.final_status() == "blocked" and r.issues[0]["code"] == "SCENE_NOT_FOUND"
    assert "SC01" in r.issues[0]["message"]
    assert json.loads((p / "project.json").read_text())["status"] == "awaiting_review"
