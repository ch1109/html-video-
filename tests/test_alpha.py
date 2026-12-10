"""S12 透明成片：alpha 统计与判定、审片版派生、三底联系表、母版终检、指纹与元信息。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import alpha, check_output, hf_check
from tools._fingerprint import composition_fingerprint, director_fingerprint
from tools._media import frame_count, probe
from tools.workbench_ledger import LedgerError, update_project_meta

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="需要 ffmpeg")

W, H, FPS = 320, 180, 30


def _prores(path: Path, alpha_expr: str, *, seconds: float = 1.0, audio: bool = False) -> Path:
    """用 lavfi 合成 ProRes 4444：红色画面 + 指定 alpha 表达式（geq 的 a=）。"""
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c=red:s={W}x{H}:r={FPS}:d={seconds}"]
    if audio:
        cmd += ["-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}:sample_rate=48000"]
    cmd += ["-vf", f"format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='{alpha_expr}'", *alpha.PRORES_4444]
    cmd += ["-c:a", "pcm_s16le"] if audio else []
    cmd += [str(path)]
    subprocess.run(cmd, check=True)
    return path


EXPECT = {"width": W, "height": H, "fps": FPS, "audio": "none"}


def test_alpha_stats_and_verdict(tmp_path: Path) -> None:
    half = _prores(tmp_path / "half.mov", "if(lt(X,160),0,255)")
    solid = _prores(tmp_path / "solid.mov", "255")
    empty = _prores(tmp_path / "empty.mov", "0")
    s = alpha.alpha_stats(half, [0, 15])
    assert len(s) == 2 and s[0]["min"] == 0 and s[0]["max"] == 255  # format=rgba 后是 0–255，不是 12 位有限范围
    assert alpha.coverage_verdict(s) == "ok"
    assert alpha.coverage_verdict(alpha.alpha_stats(solid, [0, 15])) == "opaque"
    assert alpha.coverage_verdict(alpha.alpha_stats(empty, [0, 15])) == "empty"
    assert alpha.coverage_verdict([]) == "unknown"


def test_derive_preview_and_inspect_master(tmp_path: Path) -> None:
    master = _prores(tmp_path / "v001.mov", "if(lt(X,160),0,255)", audio=True)
    preview = tmp_path / "v001.mp4"
    alpha.derive_preview(master, preview, "#808080", has_audio=True)
    assert frame_count(probe(preview)) == frame_count(probe(master)) == FPS
    # 透明半边落在中灰底上
    px = subprocess.run(["ffmpeg", "-v", "error", "-i", str(preview), "-vf", "select='eq(n\\,5)',format=rgb24,crop=1:1:20:90",
                         "-frames:v", "1", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    assert all(abs(c - 128) <= 3 for c in px)
    sheet = tmp_path / "sheet.png"
    checks = {c.name: c for c in alpha.inspect_master(master, preview, {**EXPECT, "audio": "required"}, sheet)}
    assert checks["alpha-spec"].state == "pass"
    assert checks["alpha-frames"].state == "pass"
    assert checks["alpha-audio"].state == "pass"
    assert checks["alpha-coverage"].state == "pass"
    assert checks["alpha-edges"].state == "needs-review" and sheet.is_file()
    v = probe(sheet)["streams"][0]
    assert v["height"] == 3 * round(360 * H / W / 2) * 2  # 三行：棋盘格、纯白、纯黑


def test_inspect_master_flags_opaque_and_mismatch(tmp_path: Path) -> None:
    master = _prores(tmp_path / "v001.mov", "255")
    preview = tmp_path / "v001.mp4"
    alpha.derive_preview(master, preview, "#808080", has_audio=False)
    checks = {c.name: c for c in alpha.inspect_master(master, preview, {**EXPECT, "width": 640})}
    assert checks["alpha-coverage"].state == "fail" and "ALPHA_OPAQUE" in checks["alpha-coverage"].detail
    assert checks["alpha-spec"].state == "fail"  # 分辨率不符
    assert checks["alpha-audio"].state == "not-applicable"
    h264 = tmp_path / "plain.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c=red:s={W}x{H}:r={FPS}:d=1",
                    "-pix_fmt", "yuv420p", str(h264)], check=True)
    spec = {c.name: c for c in alpha.inspect_master(h264, preview, EXPECT)}["alpha-spec"]
    assert spec.state == "fail" and spec.value["codec"] == "h264"


def _proj(tmp_path: Path, pid: str, **delivery) -> Path:
    p = tmp_path / "projects" / pid
    (p / "composition").mkdir(parents=True)
    (p / "composition" / "index.html").write_text("<html><head></head><body></body></html>", encoding="utf-8")
    (p / "output_video.html").write_text("<html></html>", encoding="utf-8")
    cfg = {"projectId": pid, "title": "t", "status": "assembled", "engine": "hyperframes",
           "delivery": {"width": W, "height": H, "fps": FPS, "audio": "none", **delivery}}
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    return p


def test_fingerprint_salted_only_for_alpha(tmp_path: Path) -> None:
    p = _proj(tmp_path, "PROJ-A")
    base_c, base_d = composition_fingerprint(p / "composition"), director_fingerprint(p)
    update_project_meta(tmp_path, "PROJ-A", {"alpha": False})
    assert composition_fingerprint(p / "composition") == base_c  # 非透明项目的指纹不变
    update_project_meta(tmp_path, "PROJ-A", {"alpha": True})
    fc = composition_fingerprint(p / "composition")
    assert fc != base_c and director_fingerprint(p) != base_d
    update_project_meta(tmp_path, "PROJ-A", {"previewBackground": "#202020"})
    assert composition_fingerprint(p / "composition") != fc  # 预览底色也计入


def test_update_meta_alpha_validation_and_lock(tmp_path: Path) -> None:
    p = _proj(tmp_path, "PROJ-B")
    out = update_project_meta(tmp_path, "PROJ-B", {"alpha": True, "previewBackground": "#a0a0a0"})
    assert out["project"]["delivery"]["alpha"] is True
    assert out["project"]["delivery"]["previewBackground"] == "#A0A0A0"
    for bad in ({"alpha": "yes"}, {"previewBackground": "gray"}, {"previewBackground": "#12345"}):
        with pytest.raises(LedgerError) as e:
            update_project_meta(tmp_path, "PROJ-B", bad)
        assert e.value.code == "INVALID_PARAM"
    cfg = json.loads((p / "project.json").read_text(encoding="utf-8"))
    cfg["status"] = "approved"
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    with pytest.raises(LedgerError) as locked:
        update_project_meta(tmp_path, "PROJ-B", {"alpha": False})
    assert locked.value.code == "ALPHA_LOCKED" and locked.value.status == 409
    update_project_meta(tmp_path, "PROJ-B", {"alpha": True})  # 值不变不算修改，已批准也放行


def test_expect_uses_preview_background_luma(tmp_path: Path) -> None:
    p = _proj(tmp_path, "PROJ-C", alpha=True, previewBackground="#808080", frames=30)
    exp = check_output.expect_from_project(p)
    assert exp["alpha"] is True and exp["bgLuma"] == 128


def test_hf_check_dir_injects_preview_bg_only_for_alpha(tmp_path: Path) -> None:
    plain = _proj(tmp_path, "PROJ-D")
    with hf_check._check_dir(plain, plain / "composition") as (d, bg):
        assert d == plain / "composition" and bg is None
    ap = _proj(tmp_path, "PROJ-E", alpha=True, previewBackground="#808080")
    with hf_check._check_dir(ap, ap / "composition") as (d, bg):
        assert bg == "#808080" and d != ap / "composition"
        assert 'id="avs-alpha-preview-bg"' in (d / "index.html").read_text(encoding="utf-8")
    assert "avs-alpha-preview-bg" not in (ap / "composition" / "index.html").read_text(encoding="utf-8")  # 原工程不动


def test_brief_alpha_rules_only_for_alpha_projects(tmp_path: Path) -> None:
    from tools import brief
    _proj(tmp_path, "PROJ-F", alpha=True)
    _proj(tmp_path, "PROJ-G")
    assert brief.ALPHA_RULES in brief.sec_project(tmp_path, "PROJ-F")
    assert brief.ALPHA_RULES not in brief.sec_project(tmp_path, "PROJ-G")


DIRECTOR_PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:320px;height:180px;overflow:hidden;background:%s}
#bar{position:absolute;left:20px;top:120px;width:200px;height:40px;background:rgba(10,20,40,.55);border-left:6px solid #f4b400}
</style></head><body><div id="bar"></div><script>
window.seekTo=function(t){var b=document.getElementById('bar');b.style.opacity=Math.min(1,t/0.5);b.style.transform='translateX('+(1-Math.min(1,t/0.5))*-60+'px)';};
seekTo(0);window.__ready=true;</script></body></html>"""


def _director_alpha_project(tmp_path: Path, background: str) -> Path:
    from tools import project_state as ps
    p = tmp_path / "ZZ-PYTEST-S12-ALPHA"
    (p / "plan").mkdir(parents=True)
    cfg = {"projectId": p.name, "status": "created", "engine": "html-director", "timingDriver": "silent",
           "delivery": {"width": W, "height": H, "fps": FPS, "audio": "none", "frames": 30,
                        "alpha": True, "previewBackground": "#808080"}}
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    sb = {"fps": FPS, "timingDriver": "silent", "scenes": [
        {"sceneId": "SC01", "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 30, "cues": []}]}]}
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    assert ps.advance(p, "preflight").issues == []
    assert ps.advance(p, "planned").issues == []
    (p / "assets").mkdir()
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "output_video.html").write_text(DIRECTOR_PAGE % background, encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# STYLE_PACK", encoding="utf-8")
    assert ps.advance(p, "implemented").issues == []
    return p


def _chrome_ok() -> bool:
    if shutil.which("node") is None:
        return False
    cp = subprocess.run(["node", "-e", "import('./tools/export_html_video.mjs').then(m=>m.findChromeExecutable())"],
                        capture_output=True, text=True)
    return cp.returncode == 0


@pytest.mark.skipif(not _chrome_ok(), reason="需要 node 与 headless Chrome")
def test_director_alpha_check_render_and_output(tmp_path: Path) -> None:
    from tools import studio
    # 铺了全屏底色 → 检查阶段 ALPHA_OPAQUE 拦下
    opaque = _director_alpha_project(tmp_path / "a", "#123456")
    studio.preview_project(opaque)
    res = studio.check_project(opaque)
    assert any(i["code"] == "ALPHA_OPAQUE" for i in res.issues)
    assert json.loads((opaque / "project.json").read_text())["status"] == "previewed"

    p = _director_alpha_project(tmp_path / "b", "transparent")
    assert not studio.preview_project(p).issues
    res = studio.check_project(p)
    assert not [i for i in res.issues if i["severity"] == "blocking"], res.issues
    probe_rep = json.loads((p / "checks/alpha-probe.json").read_text())
    assert probe_rep["verdict"] == "ok"
    rres = studio.render_project(p)
    assert not [i for i in rres.issues if i["severity"] == "blocking"], rres.issues
    cfg = json.loads((p / "project.json").read_text())
    exp = cfg["exports"][-1]
    assert exp["path"] == "exports/v001.mp4" and exp["alphaMaster"]["path"] == "exports/v001.mov"
    assert exp["alphaMaster"]["codec"] == "prores" and exp["alphaMaster"]["pixFmt"].startswith("yuva")
    out = {c["name"]: c for c in json.loads((p / "checks/output.json").read_text())["checks"]}
    for name in ("alpha-spec", "alpha-frames", "alpha-coverage"):
        assert out[name]["state"] == "pass", out[name]
    assert out["alpha-audio"]["state"] == "not-applicable"
    assert out["alpha-edges"]["state"] == "needs-review"
    assert (p / "checks/alpha-sheet-v001.png").is_file()
    # S12-T5：母版与审片版都写明 BT.709 矩阵 + sRGB 传递，Apple 解码才不偏色
    from tools._media import probe, video_stream
    for rel in ("exports/v001.mov", "exports/v001.mp4"):
        st = video_stream(probe(p / rel)) or {}
        assert (st.get("color_space"), st.get("color_transfer"), st.get("color_primaries")) == \
            ("bt709", "iec61966-2-1", "bt709"), (rel, st)


def test_emit_timing_reports_malformed_cue_instead_of_crashing() -> None:
    from tools import emit_timing
    sb = {"fps": 30, "scenes": [{"sceneId": "SC01", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 30, "cues": [{"frame": 3, "kind": "visual"}]}]}]}
    issues = emit_timing.validate(sb, None, timing_driver="visual")
    assert [i["code"] for i in issues] == ["CUE_INVALID"]



def test_decode_rgba_follows_master_color_tags() -> None:
    # ffmpeg 不会自动采用标记里的矩阵：bt709 标记必须显式按 709 解，无标记的旧母版沿用 601
    assert "in_color_matrix=bt709" in alpha.decode_rgba({"color_space": "bt709"})
    assert "in_color_matrix=bt601" in alpha.decode_rgba({})
    assert "in_color_matrix=bt601" in alpha.decode_rgba(None)


@pytest.mark.skipif(not _chrome_ok(), reason="需要 node 与 headless Chrome")
def test_director_plain_mp4_tagged_bt709_and_color_accurate(tmp_path: Path) -> None:
    """S13-B2：导演普通 MP4 与透明母版一致，按 BT.709 矩阵编码并写明 bt709 / sRGB 标记，按标记解码能还原设计色。"""
    from tools._media import video_stream
    page = tmp_path / "solid.html"
    page.write_text(DIRECTOR_PAGE.replace("#bar{", "#bar{display:none;") % "#DF3628", encoding="utf-8")
    out = tmp_path / "plain.mp4"
    subprocess.run(["node", "tools/export_html_video.mjs", "--html", str(page), "--out", str(out),
                    "--width", str(W), "--height", str(H), "--fps", str(FPS), "--duration", "0.2"],
                   check=True, capture_output=True)
    st = video_stream(probe(out)) or {}
    assert (st.get("color_space"), st.get("color_transfer"), st.get("color_primaries")) == \
        ("bt709", "iec61966-2-1", "bt709"), st
    assert st.get("pix_fmt") == "yuv420p"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(out), "-frames:v", "1",
                          "-vf", f"crop=8:8:{W // 2}:{H // 2},{alpha.decode_rgba(st)}", "-f", "rawvideo", "-"],
                         check=True, capture_output=True).stdout
    r, g, b = raw[0], raw[1], raw[2]
    assert max(abs(r - 0xDF), abs(g - 0x36), abs(b - 0x28)) <= 4, (r, g, b)
