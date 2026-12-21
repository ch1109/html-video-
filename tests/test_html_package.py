"""S12 HTML 作品包：资源内联、版本绑定、隐私扫描，以及导演工程从渲染到作品包验证的完整链路。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import html_package as hp
from tools._fingerprint import director_fingerprint, director_fingerprint_legacy

ROOT = Path(__file__).resolve().parent.parent
FONT = next(iter(sorted(ROOT.glob("styles/*/*/*/assets/fonts/NotoSansSC-Black.otf"))), None)


def _mk(tmp_path: Path) -> Path:
    p = tmp_path / "PROJ"
    (p / "css").mkdir(parents=True)
    (p / "js").mkdir()
    (p / "img").mkdir()
    (p / "plan").mkdir()
    (p / "css" / "a.css").write_text("body{background:url('../img/dot.png')}", encoding="utf-8")
    (p / "js" / "a.js").write_text("window.A = '</script>';", encoding="utf-8")
    (p / "img" / "dot.png").write_bytes(b"\x89PNG\r\n\x1a\nfake")
    (p / "plan" / "t.json").write_text(json.dumps({"k": [1, 2]}), encoding="utf-8")
    return p


def test_inliner_rewrites_local_resources(tmp_path: Path) -> None:
    p = _mk(tmp_path)
    doc = ('<html><head><link rel="stylesheet" href="css/a.css"><style>.x{background:url("data:image/svg+xml;utf8,'
           "<svg><filter id='n'/><rect filter='url(%23n)'/></svg>\")}</style></head><body>"
           '<img src="img/dot.png"><svg><use href="#g"/></svg><script src="js/a.js"></script>'
           "<script>fetch('plan/t.json')</script></body></html>")
    inl = hp.Inliner(p, p)
    out = inl.run(doc)
    assert not inl.errors and not inl.external
    assert '<style data-avs-src="css/a.css">' in out and "url(data:image/png;base64," in out  # CSS 里的相对图片按 CSS 文件目录解析
    assert '<script data-avs-src="js/a.js">' in out and "'<\\/script>'" in out  # 脚本内的 </script> 转义
    assert 'src="data:image/png;base64,' in out
    assert "url(%23n)" in out  # data URL 里的片段引用不当文件
    assert inl.json_data(out) == {"plan/t.json": {"k": [1, 2]}}


def test_inliner_reports_missing_outside_and_external(tmp_path: Path) -> None:
    p = _mk(tmp_path)
    (tmp_path / "secret.css").write_text("x", encoding="utf-8")
    inl = hp.Inliner(p, p)
    inl.run('<link rel="stylesheet" href="../secret.css"><img src="nope.png">'
            '<script src="https://cdn.example.com/x.js"></script>')
    assert len(inl.errors) == 2  # 越界与缺失
    assert inl.external == ["https://cdn.example.com/x.js"]


def test_privacy_scan() -> None:
    clean = hp.privacy_scan('<svg xmlns="http://www.w3.org/2000/svg"></svg> "needs https, localhost or file://"')
    assert clean["leaks"] == [] and clean["staticUrls"] == []
    dirty = hp.privacy_scan(f"src='file:///tmp/x.png' {Path.home()}/a https://cdn.jsdelivr.net/npm")
    assert any(x.startswith("file:///tmp") for x in dirty["leaks"]) and str(Path.home()) in dirty["leaks"]
    assert dirty["staticUrls"] == ["https://cdn.jsdelivr.net/npm"]


def test_binding_errors(tmp_path: Path) -> None:
    p = tmp_path / "P"
    p.mkdir()
    (p / "output_video.html").write_text("<html></html>", encoding="utf-8")
    proj = {"engine": "remotion", "exports": [{"version": "v001", "path": "exports/v001.mp4"}]}
    with pytest.raises(hp.PackageError) as e:
        hp.check_binding(p, proj, proj["exports"][0])
    assert e.value.code == "ENGINE_UNSUPPORTED"
    proj = {"engine": "html-director",
            "exports": [{"version": "v001", "path": "exports/v001.mp4", "compositionFingerprint": "sha256:old"}]}
    with pytest.raises(hp.PackageError) as e:
        hp.check_binding(p, proj, proj["exports"][0])
    assert e.value.code == "VARIANT_STALE"
    proj["exports"][0]["compositionFingerprint"] = director_fingerprint(p)
    hp.check_binding(p, proj, proj["exports"][0])  # 指纹一致才放行
    # 旧算法（不含 composition/）记下的版本仍可导出作品包
    (p / "composition").mkdir()
    (p / "composition" / "tokens.css").write_text(":root{}", encoding="utf-8")
    proj["exports"][0]["compositionFingerprint"] = director_fingerprint_legacy(p)
    hp.check_binding(p, proj, proj["exports"][0])
    with pytest.raises(hp.PackageError) as e:
        hp.pick_export(proj, "v009")
    assert e.value.code == "VERSION_NOT_FOUND"
    assert hp.pick_export(proj, None)["version"] == "v001"


@pytest.mark.skipif(FONT is None, reason="需要仓库内的 Noto Sans SC 字体")
def test_subset_font_keeps_used_glyphs_only() -> None:
    from fontTools.ttLib import TTFont
    import io
    data = hp.subset_font(FONT, hp.used_text("透明试片"))
    assert data[:4] == b"wOF2" and len(data) < 200_000
    cmap = TTFont(io.BytesIO(data)).getBestCmap()
    assert ord("透") in cmap and ord("龘") not in cmap


PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8"><title>原标题</title>
<link rel="stylesheet" href="style.css"><style>
@font-face{font-family:'T';src:url('%s') format("opentype");font-weight:900}
html,body{margin:0;width:320px;height:180px;overflow:hidden;background:#151821}
#t{position:absolute;left:20px;top:60px;font:900 40px 'T';color:#f4b400}
</style></head><body><div id="t">作品包</div><script>
var cues=null;fetch('plan/cues.json').then(function(r){return r.json()}).then(function(j){cues=j;});
window.seekTo=function(t){var e=document.getElementById('t');e.style.transform='translateX('+(t*60)+'px)';e.style.opacity=Math.min(1,0.3+t)};
document.fonts.load("900 40px 'T'").then(function(){return document.fonts.ready}).then(function(){seekTo(0);window.__ready=true});
</script></body></html>"""


def _chrome_ok() -> bool:
    if shutil.which("node") is None:
        return False
    cp = subprocess.run(["node", "-e", "import('./tools/export_html_video.mjs').then(m=>m.findChromeExecutable())"],
                        cwd=ROOT, capture_output=True, text=True)
    return cp.returncode == 0


@pytest.mark.skipif(FONT is None or not _chrome_ok(), reason="需要字体、node 与 headless Chrome")
def test_director_package_end_to_end(tmp_path: Path) -> None:
    from tools import project_state as ps
    from tools import studio
    p = tmp_path / "ZZ-PYTEST-S12-PKG"
    (p / "plan").mkdir(parents=True)
    (p / "assets/audio").mkdir(parents=True)
    (p / "fonts").mkdir()
    shutil.copy(FONT, p / "fonts" / "T.otf")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=330:duration=1:sample_rate=48000",
                    str(p / "assets/audio/mix.wav")], check=True)
    (p / "style.css").write_text("#t{letter-spacing:2px}", encoding="utf-8")
    (p / "plan" / "cues.json").write_text(json.dumps([0, 0.5]), encoding="utf-8")
    cfg = {"projectId": p.name, "title": "作品包测试", "status": "created", "engine": "html-director", "timingDriver": "silent",
           "delivery": {"width": 320, "height": 180, "fps": 30, "audio": "required", "frames": 30}}
    (p / "project.json").write_text(json.dumps(cfg), encoding="utf-8")
    sb = {"fps": 30, "timingDriver": "silent", "scenes": [
        {"sceneId": "SC01", "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 30, "cues": []}]}]}
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    assert ps.advance(p, "preflight").issues == []
    assert ps.advance(p, "planned").issues == []
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "output_video.html").write_text(PAGE % "fonts/T.otf", encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# STYLE_PACK", encoding="utf-8")
    assert ps.advance(p, "implemented").issues == []
    assert not studio.preview_project(p).issues
    assert not [i for i in studio.check_project(p).issues if i["severity"] == "blocking"]
    assert not [i for i in studio.render_project(p).issues if i["severity"] == "blocking"]

    res = hp.export(p, "v001")
    assert res.final_status() == "pass", res.issues
    pkg = p / "exports" / "v001.html"
    doc = pkg.read_text(encoding="utf-8")
    assert doc.startswith("<!DOCTYPE html>\n<!--\nAI Video Studio 作品包")
    assert "<title>作品包测试 · v001</title>" in doc and "原标题" not in doc
    assert 'format("woff2")' in doc and "fonts/T.otf" not in doc.split("内联记录")[1].split("-->")[1]
    assert 'format("opentype")' not in doc  # 原 format 声明被一并替换，否则整条 src 失效
    assert 'id="avs-data"' in doc and "data:audio/mp4;base64," in doc
    # 外壳音轨不能是文档里的 <audio>：HyperFrames 运行时会接管文档内所有媒体元素，
    # 其元数据事件触发时间轴重新绑定，把已定位的画面拉回各幕开头（验证截图随机失败的根因）
    assert '<script type="application/json" id="avs-audio">' in doc and '<audio id="avs-audio"' not in doc
    rep = json.loads((p / "checks/html-package-v001.json").read_text(encoding="utf-8"))
    assert rep["status"] == "pass" and rep["externalRequests"] == [] and rep["pageErrors"] == []
    assert min(s["ssimSource"] for s in rep["shots"]) >= hp.SSIM_MIN_SOURCE
    entry = json.loads((p / "project.json").read_text(encoding="utf-8"))["exports"][0]["packages"][0]
    assert entry["kind"] == "html" and entry["verify"]["status"] == "pass" and entry["fonts"]["full"] is False

    # 工程改过 → 旧版本不能再导出作品包
    (p / "output_video.html").write_text(PAGE % "fonts/T.otf" + "<!-- 改 -->", encoding="utf-8")
    stale = hp.export(p, "v001")
    assert any(i["code"] == "VARIANT_STALE" for i in stale.issues)


def test_export_mode_script_first_in_head() -> None:
    doc = hp._insert_head("<html><head><script>work()</script></head><body></body></html>", hp.EXPORT_MODE, first=True)
    assert doc.index('id="avs-export-mode"') < doc.index("work()")


def test_dynamic_images_from_template_prefix(tmp_path: Path) -> None:
    p = _mk(tmp_path)
    (p / "frames").mkdir()
    for i in (1, 2):
        (p / "frames" / f"f-{i:03d}.jpg").write_bytes(b"\xff\xd8jpg")
    (p / "frames" / "notes.txt").write_text("x", encoding="utf-8")
    inl = hp.Inliner(p, p)
    imgs = inl.dynamic_images("img.src = `frames/f-${String(i).padStart(3, '0')}.jpg`; a = './img/dot.png'; b = 'css/a.css';")
    assert sorted(imgs) == ["frames/f-001.jpg", "frames/f-002.jpg", "img/dot.png"]  # 只收图片
    assert imgs["frames/f-001.jpg"].startswith("data:image/jpeg;base64,")
    assert hp.Inliner(p, p).dynamic_images("x = '../outside/'; y = 'nope/'") == {}


def test_safari_fixture_embeds_resources_and_audible_signal(tmp_path: Path) -> None:
    """Inspect the standalone file after deleting the source. Safari still needs a live check."""
    import base64
    from array import array
    from tests.safari_fixture import build_fixture

    pkg = build_fixture(tmp_path)
    assert list(tmp_path.iterdir()) == [pkg]
    doc = pkg.read_text(encoding="utf-8")
    assert 'data:font/woff2;base64,' in doc
    assert 'data:image/png;base64,' in doc
    assert json.loads(doc.split('id="avs-data">')[1].split('</script>')[0])['plan/cues.json'] == {'value': 42}
    url = json.loads(doc.split('id="avs-audio">')[1].split('</script>')[0])
    assert url.startswith('data:audio/mp4;base64,')
    track = tmp_path / 'track.m4a'
    track.write_bytes(base64.b64decode(url.split(',', 1)[1], validate=True))
    pcm = array('h', subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(track), '-ac', '1', '-ar', '48000', '-f', 's16le', '-']))
    assert abs(len(pcm) / 48000 - 12) < 1 / 30
    for start in range(0, 12 * 48000, 48000):
        assert 100 < max(map(abs, pcm[start:start + 48000])) < 1000
