"""S7-D/E Remotion 引擎：生成物（timing/tokens/fonts/project/scenes）、TSX lint、骨架不覆盖、门禁与指纹过期，
以及一次真实的 init → plan → assemble → preview → check → render（复用 PROJECT-S4-REUSE-1 的脚本、分镜与配音）。"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import uuid
from pathlib import Path

import pytest

from tools import compile_tokens as ct
from tools import emit_timing, studio
from tools.engines import registry
from tools.engines import remotion as rm

ROOT = Path(__file__).resolve().parent.parent
TOKENS = "styles/STYLE-002/versions/1.0.0/tokens.json"
SRC_PROJECT = ROOT / "projects" / "PROJECT-S4-REUSE-1"


@pytest.fixture
def repo_project_dir():
    """真实打包/类型检查必须在仓库内（依赖从仓库根 node_modules 向上解析）；测试结束删除。"""
    d = ROOT / "projects" / f"ZZ-PYTEST-RMT-{uuid.uuid4().hex[:8]}"
    d.mkdir(parents=True)
    try:
        yield d
    finally:
        shutil.rmtree(d, ignore_errors=True)


def _project(base: Path, name: str | None = "RMT") -> Path:
    """name=None 时 base 本身即项目目录（仓库内 projects/ZZ-PYTEST-RMT-*，工作台可按项目 ID 找到）。"""
    p = base / name if name else base
    res = studio.init_project(p, title="Remotion 测试", engine="remotion", tokens_rel=TOKENS, style_ref="STYLE-002@1.0.0")
    assert res.final_status() == "pass", res.issues
    for sub in ("inputs", "plan"):
        for f in (SRC_PROJECT / sub).iterdir():
            shutil.copy2(f, p / sub / f.name)
    return p


def test_registry_has_remotion():
    spec = registry.get("remotion")
    assert spec.timing_file == "remotion/src/generated/timing.ts"
    assert spec.supports == {"recipes": False, "assemble": True} and spec.studio is not None
    assert "remotion" in {e["id"] for e in registry.public_list()}


def test_render_ts_and_fonts_ts():
    t = ct.load_tokens(ROOT / TOKENS)
    ts = ct.render_ts(t)
    assert "export const TOKENS = " in ts and "as const;" in ts
    assert '"font": "\'Noto Sans SC\'"' in ts and '"background": "#0A0D12"' in ts
    fonts = ct.render_fonts_ts(t)
    assert "@remotion/fonts" in fonts and "staticFile(`fonts/${f.file}`)" in fonts
    assert "google-fonts" not in fonts.replace("@remotion/google-fonts 等联网字体", "")


@pytest.mark.parametrize("line, code", [
    ('const c = "#123456";', "TOKEN_COLOR_OUTSIDE_PALETTE"),
    ('<div style={{ fontFamily: "Arial" }} />', "TOKEN_FONT_UNAPPROVED"),
    ("const r = Math.random();", "REMOTION_NONDETERMINISTIC"),
    ("const t = Date.now();", "REMOTION_NONDETERMINISTIC"),
    ('<div style={{ transition: "opacity 1s" }} />', "REMOTION_NONDETERMINISTIC"),
    ('<div style={{ animationDuration: "1s" }} />', "REMOTION_NONDETERMINISTIC"),
])
def test_lint_remotion_blocks(tmp_path, line, code):
    t = ct.load_tokens(ROOT / TOKENS)
    (tmp_path / "A.tsx").write_text('import { TOKENS } from "./generated/tokens";\n' + line + "\n", encoding="utf-8")
    res = ct.lint_remotion(t, tmp_path)
    assert code in {i["code"] for i in res.issues}
    assert res.final_status() == "fail"


def test_lint_remotion_allows_token_expressions_and_skips_generated(tmp_path):
    t = ct.load_tokens(ROOT / TOKENS)
    (tmp_path / "generated").mkdir()
    (tmp_path / "generated" / "x.ts").write_text('const bad = "#123456"; Math.random();\n', encoding="utf-8")
    (tmp_path / "A.tsx").write_text(
        'import { FONT, ROLE, TOKENS } from "./generated/tokens";\n'
        "const a = <div style={{ fontFamily: FONT.sans, color: ROLE.text, fontSize: TOKENS.scale.caption }} />;\n"
        "const b = <div style={{ fontFamily: ROLE.font }} />;\n"
        'const c = "#0A0D12";\n', encoding="utf-8")
    res = ct.lint_remotion(t, tmp_path)
    assert res.final_status() == "pass", res.issues
    assert res.metrics["filesScanned"] == 1


def test_lint_remotion_requires_tokens_import(tmp_path):
    t = ct.load_tokens(ROOT / TOKENS)
    (tmp_path / "A.tsx").write_text("export const x = 1;\n", encoding="utf-8")
    assert "TOKENS_TS_UNUSED" in {i["code"] for i in ct.lint_remotion(t, tmp_path).issues}


def test_scaffold_never_overwrites(tmp_path):
    p = _project(tmp_path)
    video = p / "remotion" / "src" / "Video.tsx"
    video.write_text("// 导演改过\n", encoding="utf-8")
    res = rm.scaffold(p, {}, ROOT)
    assert video.read_text(encoding="utf-8") == "// 导演改过\n"
    assert str(video) not in res.artifacts


def test_plan_and_assemble_generate_engine_files(tmp_path):
    p = _project(tmp_path)
    assert studio.plan_project(p).final_status() == "pass"
    timing = (p / "remotion/src/generated/timing.ts").read_text(encoding="utf-8")
    assert timing.startswith(emit_timing.HEADER) and "export const TIMING = " in timing
    assert not (p / "composition" / "timing.js").exists()

    res = studio.assemble_cmd(p)
    assert not [i for i in res.issues if i["severity"] == "blocking"], res.issues
    gen = p / "remotion/src/generated"
    proj_ts = json.loads((gen / "project.ts").read_text(encoding="utf-8").split("PROJECT = ", 1)[1].rsplit(" as const", 1)[0])
    assert proj_ts == {"projectId": p.name, "width": 1080, "height": 1920, "fps": 30, "durationInFrames": 220,
                       "audio": "audio/voice-tts.wav"}
    assert (p / "remotion/public/audio/voice-tts.wav").is_file()
    assert sorted(x.name for x in (p / "remotion/public/fonts").iterdir()) == ["NotoSansSC-Black.otf", "NotoSansSC-Regular.otf"]
    scenes_ts = (gen / "scenes.ts").read_text(encoding="utf-8")
    assert 'import SC01 from "../scenes/SC01";' in scenes_ts and "  SC02,\n" in scenes_ts
    # 再次装配不覆盖导演改过的幕组件；多出来的幕组件给出 warning
    sc01 = p / "remotion/src/scenes/SC01.tsx"
    sc01.write_text(sc01.read_text(encoding="utf-8") + "// 改过\n", encoding="utf-8")
    shutil.copy2(sc01, p / "remotion/src/scenes/SC09.tsx")
    res2 = studio.assemble_cmd(p)
    assert sc01.read_text(encoding="utf-8").endswith("// 改过\n")
    assert "SCENE_ORPHAN" in {i["code"] for i in res2.issues}


def test_gate_checked_detects_stale_fingerprint(tmp_path):
    p = _project(tmp_path)
    studio.plan_project(p)
    studio.assemble_cmd(p)
    fp = rm.fingerprint(p)
    for name in ("remotion-check.json", "tokens-lint.json"):
        (p / "checks" / name).write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp}}), encoding="utf-8")
    assert rm.gate_checked(p, {}) == []
    (p / "remotion" / "out").mkdir(exist_ok=True)
    (p / "remotion" / "out" / "tmp.png").write_text("x")  # out/ 与 node_modules 不计入指纹
    assert rm.fingerprint(p) == fp
    (p / "remotion/src/scenes/SC02.tsx").write_text("// 改动\n", encoding="utf-8")
    assert any(x.startswith("STALE_CHECK:") for x in rm.gate_checked(p, {}))


def test_project_outside_repo_is_blocked(tmp_path):
    p = _project(tmp_path)
    studio.plan_project(p)
    res = studio.assemble_cmd(p)
    assert [i["severity"] for i in res.issues if i["code"] == "REMOTION_PROJECT_OUTSIDE_REPO"] == ["warning"]
    res = studio.check_project(p)
    assert [i["severity"] for i in res.issues if i["code"] == "REMOTION_PROJECT_OUTSIDE_REPO"] == ["blocking"]


def test_compositions_output_parser():
    out = ("The following compositions are available:\n\n"
           "Main     30      1080x1920      220 (7.33 sec)\nOther 25 640x360 50 (2.00 sec)\n")
    got = {m.group(1): (m.group(2), m.group(3), m.group(4), m.group(5)) for m in rm._COMP_LINE.finditer(out)}
    assert got == {"Main": ("30", "1080", "1920", "220"), "Other": ("25", "640", "360", "50")}


@pytest.mark.slow
@pytest.mark.skipif(not rm.TSC_BIN.exists() or not (ROOT / "node_modules/.bin/remotion").exists(), reason="未安装 Remotion 依赖")
def test_real_pipeline_render(repo_project_dir):
    """真实端到端（约 15 秒）：两幕、220 帧、带配音；check 拦截类型错误；成片规格与登记正确。"""
    p = _project(repo_project_dir, None)
    for step in (studio.plan_project, studio.assemble_cmd, studio.preview_project):
        res = step(p)
        assert res.final_status() == "pass", (step.__name__, res.issues)
    assert sorted(x.name for x in (p / "checks/snapshots").glob("*.png")) == ["SC01-f00059.png", "SC02-f00169.png"]

    bad = p / "remotion/src/scenes/SC02.tsx"
    good = bad.read_text(encoding="utf-8")
    bad.write_text(good.replace("const TITLE = ", 'const N: number = "x"; const TITLE = '), encoding="utf-8")
    res = studio.check_project(p)
    assert "REMOTION_TYPECHECK_FAILED" in {i["code"] for i in res.issues}
    bad.write_text(good, encoding="utf-8")
    res = studio.check_project(p)
    assert res.final_status() == "pass", res.issues

    res = studio.render_project(p, quality="draft")
    assert not [i for i in res.issues if i["severity"] == "blocking"], res.issues
    proj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    exp = proj["exports"][-1]
    assert exp["path"] == "exports/v001.mp4" and exp["render"]["engine"] == "remotion@4.0.549"
    assert exp["compositionFingerprint"] == rm.fingerprint(p)
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries",
                            "stream=width,height,nb_read_packets", "-of", "json", str(p / exp["path"])],
                           capture_output=True, text=True, check=True)
    s = json.loads(probe.stdout)["streams"][0]
    assert (s["width"], s["height"], int(s["nb_read_packets"])) == (1080, 1920, 220)


# ---------------------------------------------------------------- S7-F 工作台：按引擎打开 Studio、首版状态

def test_first_cut_status_for_remotion(repo_project_dir):
    from tools import first_cut
    p = _project(repo_project_dir, None)
    root = ROOT
    st = {s["key"]: s for s in first_cut.get_project_pipeline_status(root, p.name)["steps"]}
    assert st["assemble"]["state"] == "pending" and "timing.ts" in st["assemble"]["detail"]
    studio.plan_project(p)
    studio.assemble_cmd(p)
    st = {s["key"]: s for s in first_cut.get_project_pipeline_status(root, p.name)["steps"]}
    assert st["assemble"]["state"] == "done" and st["check"]["state"] == "pending"
    fp = rm.fingerprint(p)
    for name in ("remotion-check.json", "tokens-lint.json"):
        (p / "checks" / name).write_text(json.dumps({"status": "pass", "metrics": {"fingerprint": fp}}), encoding="utf-8")
    st = {s["key"]: s for s in first_cut.get_project_pipeline_status(root, p.name)["steps"]}
    assert st["check"]["state"] == "done"
    (p / "remotion/src/scenes/SC01.tsx").write_text("// 改动\n", encoding="utf-8")
    st = {s["key"]: s for s in first_cut.get_project_pipeline_status(root, p.name)["steps"]}
    assert st["check"]["state"] == "pending" and "重跑" in st["check"]["detail"]


def _listen_addrs(pid: int) -> set[str]:
    out = subprocess.run(["lsof", "-nP", "-a", "-iTCP", "-sTCP:LISTEN", "-g", str(pid)], capture_output=True, text=True).stdout
    return set(re.findall(r"TCP (\S+):\d+ \(LISTEN\)", out))


@pytest.mark.skipif(not (ROOT / "node_modules/.bin/remotion").exists(), reason="未安装 Remotion 依赖")
def test_workbench_opens_remotion_studio_loopback_only(repo_project_dir, tmp_path):
    import urllib.request

    from tools import workbench_api as api
    p = _project(repo_project_dir, None)
    jm = api.JobManager(ROOT, jobs_dir=tmp_path / "jobs")
    try:
        job = jm.start_job("open_engine_studio", p.name)
        assert job["engine"] == "remotion" and "studioUrl" not in job and "plan 与 assemble" in job["logs"]
        studio.plan_project(p)
        studio.assemble_cmd(p)
        job = jm.start_job("open_hf_studio", p.name)  # 旧动作名仍可用，按引擎分派
        url = job["studioUrl"]
        assert url.startswith("http://127.0.0.1:") and "不进入导出登记" in job["logs"]
        with urllib.request.urlopen(url, timeout=10) as r:
            assert r.status == 200
        proc = jm._studio_procs[p.name]
        assert jm._hf_procs is jm._studio_procs
        addrs = _listen_addrs(proc.pid)
        assert addrs and addrs <= {"127.0.0.1"}, addrs
    finally:
        jm.shutdown()
    assert proc.wait(timeout=15) is not None


def test_workbench_studio_for_html_director(tmp_path):
    from tools import workbench_api as api
    root = tmp_path
    d = root / "projects" / "DIR-1"
    d.mkdir(parents=True)
    (d / "project.json").write_text(json.dumps({"projectId": "DIR-1", "engine": "html-director"}), encoding="utf-8")
    jm = api.JobManager(root, jobs_dir=tmp_path / "jobs")
    try:
        job = jm.start_job("open_engine_studio", "DIR-1")
        assert job["studioUrl"] == "/files/projects/DIR-1/output_video.html" and job["engine"] == "html-director"
    finally:
        jm.shutdown()
