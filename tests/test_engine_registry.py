"""S7-B1 引擎行为特征测试：固定 hyperframes / html-director 在门禁、预览、检查、渲染上的可观察行为。

引擎注册表重构（S7-B2）前后，这些断言必须逐字不变。
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tools import project_state as ps
from tools import render as rnd
from tools import studio
from tools.engines import html_director
from tools._fingerprint import composition_fingerprint, director_fingerprint


def _hf_proj(p: Path, status: str = "checked") -> Path:
    (p / "composition").mkdir(parents=True)
    (p / "composition/index.html").write_text("<html>hf</html>", encoding="utf-8")
    (p / "composition/tokens.css").write_text(":root{}", encoding="utf-8")
    (p / "checks").mkdir()
    (p / "project.json").write_text(json.dumps({
        "projectId": p.name, "status": status, "engine": "hyperframes", "exports": [], "statusHistory": [],
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none"},
    }), encoding="utf-8")
    return p


def _dir_proj(p: Path, status: str = "checked") -> Path:
    p.mkdir(parents=True)
    (p / "checks").mkdir()
    (p / "output_video.html").write_text("<html>seekTo __ready</html>", encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# SP", encoding="utf-8")
    (p / "project.json").write_text(json.dumps({
        "projectId": p.name, "status": status, "engine": "html-director", "exports": [], "statusHistory": [],
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none", "durationSec": 2},
    }), encoding="utf-8")
    return p


# ---------- 门禁文本 ----------

def test_gate_texts_hyperframes(tmp_path):
    p = tmp_path / "P"
    p.mkdir()
    assert ps._gate(p, "implemented", {"engine": "hyperframes"}) == [
        "ARTIFACT_MISSING:composition/index.html", "ARTIFACT_MISSING:composition/tokens.css"]
    assert ps._gate(p, "implemented", {}) == [
        "ARTIFACT_MISSING:composition/index.html", "ARTIFACT_MISSING:composition/tokens.css"]
    assert ps._gate(p, "checked", {}) == [
        "ARTIFACT_MISSING:checks/hf-check.result.json", "ARTIFACT_MISSING:checks/tokens-lint.json"]
    p = _hf_proj(tmp_path / "Q")
    for f, st in (("hf-check.result.json", "fail"), ("tokens-lint.json", "fail")):
        (p / "checks" / f).write_text(json.dumps({"status": st, "metrics": {"fingerprint": "sha256:old"}}))
    assert ps._gate(p, "checked", {}) == [
        "GATE_NOT_PASSED:hyperframes check 未通过",
        "GATE_NOT_PASSED:tokens lint 未通过",
        "STALE_CHECK:hyperframes check 报告与当前 composition 不一致（检查后工程被改动），须重跑",
        "STALE_CHECK:tokens lint 报告与当前 composition 不一致（检查后工程被改动），须重跑",
    ]


def test_gate_texts_html_director(tmp_path):
    p = tmp_path / "P"
    p.mkdir()
    cfg = {"engine": "html-director"}
    assert ps._gate(p, "implemented", cfg) == ["ARTIFACT_MISSING:output_video.html"]
    (p / "output_video.html").write_text("x")
    assert ps._gate(p, "implemented", cfg) == ["ARTIFACT_MISSING:STYLE_PACK.md 或 tokens.css"]
    (p / "tokens.css").write_text("x")
    assert ps._gate(p, "implemented", cfg) == []
    assert ps._gate(p, "checked", cfg) == ["ARTIFACT_MISSING:checks/director-check.json"]
    (p / "checks").mkdir()
    (p / "checks/director-check.json").write_text(json.dumps({"status": "fail", "metrics": {"fingerprint": "x"}}))
    assert ps._gate(p, "checked", cfg) == [
        "GATE_NOT_PASSED:director-check 未通过",
        "STALE_CHECK:director-check 报告与当前导演工程不一致（检查后工程被改动），须重跑",
    ]


# ---------- 预览 ----------

def test_preview_hyperframes_calls_snapshot_and_html_director_requires_snapshots(tmp_path, monkeypatch):
    p = _hf_proj(tmp_path / "H", status="implemented")
    calls = []

    def fake_run(args, cwd, timeout):
        calls.append((list(args), Path(cwd).name, timeout))
        (p / "checks/snapshots/f0.png").write_bytes(b"png")
        return subprocess.CompletedProcess(args, 0, "", "")

    monkeypatch.setattr(studio._hf, "run", fake_run)
    res = studio.preview_project(p)
    snap = str((p / "checks" / "snapshots").resolve())
    assert calls == [(["snapshot", "--at", "0", "--no-end", "--out", snap], "composition", 120)]
    assert (p / "checks/snapshots/.fingerprint").read_text() == composition_fingerprint(p / "composition")
    assert all(i["code"] != "PREVIEW_SNAPSHOT_FAILED" for i in res.issues)

    # S11-T3：导演工程按分镜每幕中点（无分镜则均匀 6 点）用导出器自动截图；S16-R2.3 再加首帧与末帧
    d = _dir_proj(tmp_path / "D", status="implemented")
    shots = []

    def fake_node(cmd, **kw):
        shots.append(cmd)
        out = Path(cmd[cmd.index("--snapshots") + 1])
        for i, _ in enumerate(cmd[cmd.index("--times") + 1].split(",")):
            (out / f"snap-{i}.png").write_bytes(b"png")
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(html_director.subprocess, "run", fake_node)
    monkeypatch.setattr(html_director.shutil, "which", lambda _: "/usr/bin/node")
    res = studio.preview_project(d)
    assert all(i["code"] not in ("PREVIEW_SNAPSHOTS_EMPTY", "PREVIEW_SNAPSHOT_FAILED") for i in res.issues)
    assert shots[0][shots[0].index("--times") + 1] == "0.00,0.10,0.46,0.82,1.18,1.54,1.90,1.97"
    assert len(list((d / "checks/snapshots").glob("snap-*.png"))) == 8

    (d / "output_video.html").unlink()
    for f in (d / "checks/snapshots").iterdir():
        f.unlink()
    res = studio.preview_project(d)
    assert [i["code"] for i in res.issues] == ["PREVIEW_SNAPSHOTS_EMPTY"]


# ---------- 检查 ----------

def test_check_html_director_writes_report_with_fingerprint(tmp_path, monkeypatch):
    d = _dir_proj(tmp_path / "D", status="previewed")
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"] = cmd
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(subprocess, "run", fake_run)
    studio.check_project(d)
    assert seen["cmd"][0] == "node" and seen["cmd"][1].endswith("tools/export_html_video.mjs")
    assert seen["cmd"][2:] == ["--html", str((d / "output_video.html").resolve()),
                               "--width", "1080", "--height", "1920", "--check-only"]
    rep = json.loads((d / "checks/director-check.json").read_text(encoding="utf-8"))
    assert rep == {"tool": "director_check", "status": "pass",
                   "metrics": {"fingerprint": director_fingerprint(d), "browserCheck": "pass"}}


def test_check_html_director_hook_missing(tmp_path):
    d = _dir_proj(tmp_path / "D", status="previewed")
    (d / "output_video.html").write_text("<html>no hooks</html>", encoding="utf-8")
    res = studio.check_project(d)
    assert [i["code"] for i in res.issues] == ["DIRECTOR_HOOK_MISSING"]


# ---------- 渲染 ----------

def _ready_hf(tmp_path):
    p = _hf_proj(tmp_path / "H")
    (p / "checks/snapshots").mkdir()
    (p / "checks/snapshots/a.png").write_text("x")
    fp = composition_fingerprint(p / "composition")
    for f in ("hf-check.result.json", "tokens-lint.json"):
        (p / "checks" / f).write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp}}))
    return p, fp


def test_render_meta_hyperframes(tmp_path, monkeypatch):
    p, fp = _ready_hf(tmp_path)
    calls = []

    def fake_run(args, cwd, timeout):
        calls.append((list(args), Path(cwd).name, timeout))
        (p / "exports/v001.mp4").write_bytes(b"mp4")
        return subprocess.CompletedProcess(args, 0, "rendered in 2.5s", "")

    monkeypatch.setattr(rnd._hf, "run", fake_run)
    res = rnd.render(p, changes="c", quality="draft")
    assert res.final_status() == "pass"
    assert calls == [(["render", "--quality", "draft", "-o", "../exports/v001.mp4"], "composition", 1800)]
    e = json.loads((p / "project.json").read_text())["exports"][0]
    assert e["compositionFingerprint"] == fp
    assert e["render"]["command"] == "hyperframes render --quality draft -o ../exports/v001.mp4"
    assert e["render"]["engine"] == "hyperframes@0.10.15"
    assert e["render"]["reportedRenderSec"] == 2.5
    assert e["render"]["log"] == "checks/render-v001.log"


def test_render_meta_html_director(tmp_path, monkeypatch):
    d = _dir_proj(tmp_path / "D")
    (d / "checks/snapshots").mkdir()
    (d / "checks/snapshots/a.png").write_text("x")
    (d / "checks/director-check.json").write_text(
        json.dumps({"status": "pass", "metrics": {"fingerprint": director_fingerprint(d)}}))
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"] = cmd
        Path(cmd[cmd.index("--out") + 1]).write_bytes(b"mp4")
        return subprocess.CompletedProcess(cmd, 0, "ok", "")

    monkeypatch.setattr(rnd.subprocess, "run", fake_run)
    res = rnd.render(d)
    assert res.final_status() == "pass", res.issues
    e = json.loads((d / "project.json").read_text())["exports"][0]
    assert e["render"]["engine"] == "html-director"
    assert e["render"]["command"] == ("node tools/export_html_video.mjs --html output_video.html --out exports/v001.mp4 "
                                      "--width 1080 --height 1920 --fps 30 --duration 2.0")
    assert e["render"]["reportedRenderSec"] is None
    assert e["compositionFingerprint"] == director_fingerprint(d)
    assert seen["cmd"][seen["cmd"].index("--duration") + 1] == "2.0"
    assert "--audio" not in seen["cmd"]


def test_init_engine_choices_and_default():
    ap_choices = None
    import argparse
    orig = argparse.ArgumentParser.add_argument

    def spy(self, *a, **k):
        nonlocal ap_choices
        if a and a[0] == "--engine" and k.get("default") == "hyperframes" and "choices" in k:
            ap_choices = list(k["choices"])
        return orig(self, *a, **k)

    argparse.ArgumentParser.add_argument = spy
    try:
        try:
            studio.main(["status", "--project", "/nonexistent-project-dir"])
        except SystemExit:
            pass
    finally:
        argparse.ArgumentParser.add_argument = orig
    assert ap_choices is not None and set(ap_choices) >= {"hyperframes", "html-director"}


# ---------- 注册表本身（S7-B2） ----------

def test_registry_ids_default_and_unknown():
    import pytest
    from tools.engines import registry
    assert registry.ids()[:2] == ["hyperframes", "html-director"]
    assert registry.get(None).id == "hyperframes" and registry.get("").id == "hyperframes"
    assert registry.for_project({}).id == "hyperframes"
    with pytest.raises(registry.UnknownEngine):
        registry.get("no-such-engine")
    pub = {e["id"]: e for e in registry.public_list()}
    assert pub["hyperframes"]["supports"] == {"recipes": True, "assemble": True}
    assert pub["html-director"]["supports"] == {"recipes": False, "assemble": False}


def test_workbench_engines_api_and_create_whitelist(tmp_path):
    import pytest
    from tools import workbench_api as api
    out = api.list_engines()
    assert out["default"] == "hyperframes"
    assert [e["id"] for e in out["engines"]][:2] == ["hyperframes", "html-director"]
    with pytest.raises(api.WorkbenchError) as ei:
        api.create_project(tmp_path, {"projectId": "PROJECT-X", "engine": "no-such-engine"})
    assert ei.value.code == "INVALID_ENGINE"
