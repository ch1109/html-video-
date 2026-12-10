"""S15 高级功能可用性：「生成视频」一键补齐（rebuild）、导演直写跳过装配、失败原因提取。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import studio
from tools import project_state as ps
from tools._contract import Result
from tools.workbench_jobs import summarize_failure


def _proj(tmp_path: Path, status: str, engine: str = "hyperframes") -> Path:
    p = tmp_path / "PROJECT-REGEN"
    p.mkdir()
    (p / "project.json").write_text(json.dumps({"projectId": p.name, "status": status, "engine": engine}), encoding="utf-8")
    return p


def _status(p: Path) -> str:
    return json.loads((p / "project.json").read_text(encoding="utf-8"))["status"]


@pytest.fixture
def fake_steps(monkeypatch):
    """把装配 / 预览 / 检查 / 渲染换成只推进状态的假步骤，记录调用顺序。"""
    calls: list[str] = []

    def mk(name: str, to: str | None):
        def step(p, **_kw):
            calls.append(name)
            if to:
                data = json.loads((Path(p) / "project.json").read_text(encoding="utf-8"))
                data["status"] = to
                (Path(p) / "project.json").write_text(json.dumps(data), encoding="utf-8")
            return Result(tool=f"fake.{name}")
        return step

    monkeypatch.setattr(studio, "assemble_cmd", mk("assemble", "implemented"))
    monkeypatch.setattr(studio, "preview_project", mk("preview", "previewed"))
    monkeypatch.setattr(studio, "check_project", mk("check", "checked"))
    monkeypatch.setattr(studio, "render_project", mk("render", "rendered"))
    return calls


def test_rebuild_refuses_approved(tmp_path, fake_steps):
    p = _proj(tmp_path, "approved")
    res = studio.rebuild_project(p, root=tmp_path)
    assert [i["code"] for i in res.issues] == ["PROJECT_APPROVED"]
    assert fake_steps == []
    assert _status(p) == "approved"


def test_rebuild_refuses_unplanned(tmp_path, fake_steps):
    p = _proj(tmp_path, "timing_ready")
    res = studio.rebuild_project(p, root=tmp_path)
    assert [i["code"] for i in res.issues] == ["NOT_PLANNED"]
    assert fake_steps == []


def test_rebuild_checked_goes_straight_to_render(tmp_path, fake_steps):
    p = _proj(tmp_path, "checked")
    res = studio.rebuild_project(p, root=tmp_path)
    assert not res.issues
    assert fake_steps == ["render"]
    assert res.metrics["executedSteps"] == ["render"]


def test_rebuild_planned_runs_remaining_steps(tmp_path, fake_steps):
    p = _proj(tmp_path, "planned")
    res = studio.rebuild_project(p, root=tmp_path)
    assert fake_steps == ["assemble", "preview", "check", "render"]
    assert res.metrics["finalStatus"] == "rendered"


def test_rebuild_stops_on_first_blocking_issue(tmp_path, fake_steps, monkeypatch):
    p = _proj(tmp_path, "planned")

    def bad_assemble(_p, **_kw):
        fake_steps.append("assemble")
        r = Result(tool="fake.assemble")
        r.add_issue("PARAM_PLACEHOLDER", "还有〔待填〕")
        return r

    monkeypatch.setattr(studio, "assemble_cmd", bad_assemble)
    res = studio.rebuild_project(p, root=tmp_path)
    assert fake_steps == ["assemble"]
    assert res.issues[0]["code"] == "PARAM_PLACEHOLDER"


def test_rebuild_rendered_enters_revising_first(tmp_path, fake_steps, monkeypatch):
    p = _proj(tmp_path, "rendered")
    seen: list[tuple[str, str | None]] = []

    def fake_advance(proj, to, note=None, **_kw):
        seen.append((to, note))
        data = json.loads((Path(proj) / "project.json").read_text(encoding="utf-8"))
        data["status"] = to
        (Path(proj) / "project.json").write_text(json.dumps(data), encoding="utf-8")
        return Result(tool="fake.advance")

    monkeypatch.setattr(ps, "advance", fake_advance)
    studio.rebuild_project(p, reason="改了第 2 幕", root=tmp_path)
    assert seen == [("revising", "改了第 2 幕")]
    assert fake_steps == ["assemble", "preview", "check", "render"]


def test_assemble_skipped_for_director_engine(tmp_path, monkeypatch):
    p = _proj(tmp_path, "planned", engine="html-director")
    called: list[str] = []
    monkeypatch.setattr(studio.assemble_tool, "assemble_project", lambda *a, **k: called.append("assemble"))
    monkeypatch.setattr(ps, "advance", lambda proj, to, **_kw: (called.append(f"advance:{to}"), Result(tool="fake"))[1])
    res = studio.assemble_cmd(p, root=tmp_path)
    assert "skipped" in res.metrics
    assert called == ["advance:implemented"]
    assert not res.issues


def test_summarize_failure_picks_last_tool_result():
    log = "\n".join([
        "$ studio.py rebuild",
        json.dumps({"tool": "studio.plan", "issues": [], "nextAction": "assemble"}),
        "一些普通输出 {不是 JSON",
        json.dumps({"tool": "studio.rebuild", "nextAction": "填好再生成", "issues": [
            {"code": "WARN_X", "severity": "warning", "message": "提醒"},
            {"code": "PARAM_PLACEHOLDER", "severity": "blocking", "message": "还有〔待填〕"},
            {"code": "OTHER", "severity": "blocking", "message": "另一个"},
        ]}, ensure_ascii=False, indent=2),
    ])
    fail = summarize_failure(log)
    assert fail == {"code": "PARAM_PLACEHOLDER", "message": "还有〔待填〕", "nextAction": "填好再生成", "count": 2}


def test_summarize_failure_without_structured_result():
    assert summarize_failure("Traceback (most recent call last):\n  boom\n") is None


def test_assemble_not_skipped_when_director_storyboard_uses_recipes(tmp_path, monkeypatch):
    p = _proj(tmp_path, "planned", engine="html-director")
    (p / "plan").mkdir()
    (p / "plan/storyboard.json").write_text(json.dumps({"scenes": [{"sceneId": "SC01", "recipeRef": "SCN-keyword-label@0.1.0"}]}), encoding="utf-8")
    called: list[str] = []

    def fake_assemble(*_a, **_k):
        called.append("assemble")
        return Result(tool="fake.assemble")

    monkeypatch.setattr(studio.assemble_tool, "assemble_project", fake_assemble)
    monkeypatch.setattr(ps, "advance", lambda proj, to, **_kw: Result(tool="fake"))
    res = studio.assemble_cmd(p, root=tmp_path)
    assert called == ["assemble"]
    assert "skipped" not in res.metrics
