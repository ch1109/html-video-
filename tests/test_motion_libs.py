"""S8-J3 动效库：按项目声明复制、import map、门禁、lint，以及两引擎 three.js 真实渲染的确定性与非空画面。"""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import uuid
from pathlib import Path

import pytest

from tools import compile_tokens as ct
from tools import studio, vendor_libs
from tools.engines import html_director as hd

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "tests" / "fixtures"


def _director(tmp: Path, libs: list[str] | None) -> Path:
    p = tmp / "PROJECT-LIBS"
    p.mkdir()
    pj = {"projectId": p.name, "engine": "html-director", "delivery": {"width": 540, "height": 960, "fps": 30, "audio": "none"}}
    if libs is not None:
        pj["vendorLibs"] = libs
    (p / "project.json").write_text(json.dumps(pj), encoding="utf-8")
    return p


def test_resolve_adds_dependencies_in_order():
    assert vendor_libs.resolve(["three-quarks"]) == ["three", "quarks-core", "three-quarks"]
    assert vendor_libs.resolve(["postprocessing", "three"]) == ["three", "postprocessing"]
    with pytest.raises(vendor_libs.UnknownLib):
        vendor_libs.resolve(["three", "babylon"])


def test_versions_match_locked_package_json():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["devDependencies"]
    for lib, spec in vendor_libs.LIBS.items():
        if spec["package"]:
            assert pkg[spec["package"]] == vendor_libs.version(lib), lib


def test_libs_command_copies_declared_only(tmp_path):
    p = _director(tmp_path, ["three-quarks", "seeded"])
    res = studio.libs_project(p)
    assert res.final_status() == "pass", res.issues
    vend = p / "assets/vendor"
    assert sorted(x.name for x in vend.iterdir() if x.is_dir()) == ["quarks-core", "seeded", "three", "three-quarks"]
    imap = json.loads((vend / "importmap.json").read_text(encoding="utf-8"))["imports"]
    assert imap["three"] == "./assets/vendor/three/three.module.js" and "quarks.core" in imap
    assert '<script type="importmap">' in res.metrics["importmapTag"]
    assert vendor_libs.stale(["three-quarks", "seeded"], p) == []
    (vend / "three/three.core.js").write_text("// 被改动", encoding="utf-8")
    assert vendor_libs.stale(["three"], p) == ["three/three.core.js"]


def test_libs_command_noop_and_unknown(tmp_path):
    p = _director(tmp_path, None)
    assert studio.libs_project(p).final_status() == "pass" and not (p / "assets").exists()
    (tmp_path / "b").mkdir()
    bad = _director(tmp_path / "b", ["three", "babylon"])
    assert "VENDOR_LIB_UNKNOWN" in {i["code"] for i in studio.libs_project(bad).issues}


def test_director_check_requires_copied_libs(tmp_path):
    p = _director(tmp_path, ["three"])
    (p / "output_video.html").write_text("<script>window.seekTo=()=>{};window.__ready=true;new THREE.Clock()</script>",
                                         encoding="utf-8")
    from tools._contract import Result
    res = Result(tool="t")
    assert hd.check(p, json.loads((p / "project.json").read_text()), ROOT, res) is False
    assert "VENDOR_LIBS_STALE" in {i["code"] for i in res.issues}


def test_remotion_lint_blocks_three_clock():
    for line in ("const c = new THREE.Clock();", "gl.setAnimationLoop(tick);", "const c = new Clock()"):
        assert ct._NONDETERMINISTIC.search(line), line
    assert not ct._NONDETERMINISTIC.search("const t = frame / fps; // Clock 由帧号代替")


def _png_stats(path: Path) -> tuple[str, float]:
    """(sha256, 灰度标准差)：标准差太小说明画面几乎是纯色（3D 没画出来）。"""
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", "format=gray,signalstats,metadata=print:file=-",
                          "-f", "null", "-"], capture_output=True, text=True, check=True).stdout
    ymin = float(next(x.split("=")[1] for x in out.split() if x.startswith("lavfi.signalstats.YMIN=")))
    ymax = float(next(x.split("=")[1] for x in out.split() if x.startswith("lavfi.signalstats.YMAX=")))
    return hashlib.sha256(path.read_bytes()).hexdigest(), ymax - ymin


def test_director_three_page_deterministic_and_not_blank(tmp_path):
    """真实渲染（约 10 秒）：three + three.quarks 粒子 + postprocessing bloom，同一时刻渲两次逐字节一致。"""
    p = _director(tmp_path, ["three", "three-quarks", "postprocessing", "seeded"])
    assert studio.libs_project(p).final_status() == "pass"
    shutil.copy2(FIX / "director_three_page.html", p / "output_video.html")
    shots = []
    for k in ("a", "b"):
        subprocess.run(["node", str(ROOT / "tools/export_html_video.mjs"), "--html", str(p / "output_video.html"),
                        "--snapshots", str(tmp_path / k), "--times", "2.5", "--width", "540", "--height", "960"],
                       cwd=ROOT, check=True, capture_output=True, timeout=180)
        shots.append(_png_stats(next((tmp_path / k).glob("*.png"))))
    assert shots[0][0] == shots[1][0]
    assert shots[0][1] > 120, f"画面亮度范围 {shots[0][1]}，疑似 3D 未渲染"


@pytest.fixture
def repo_rmt():
    d = ROOT / "projects" / f"ZZ-PYTEST-RMT3D-{uuid.uuid4().hex[:8]}"
    d.mkdir(parents=True)
    yield d
    shutil.rmtree(d, ignore_errors=True)


@pytest.mark.slow
def test_remotion_three_scene_deterministic_and_not_blank(repo_rmt, tmp_path):
    """真实渲染（约 20 秒）：ThreeCanvas + 原生 postprocessing 手动合成 + 种子星点；still 两次逐字节一致且非空。"""
    from tools import _remotion
    from tools.engines import remotion as rm
    p = repo_rmt
    assert studio.init_project(p, title="三维冒烟", engine="remotion", tokens_rel="styles/STYLE-002/versions/1.0.0/tokens.json",
                               style_ref="STYLE-002@1.0.0").final_status() == "pass"
    for sub in ("inputs", "plan"):
        for f in (ROOT / "projects/PROJECT-S4-REUSE-1" / sub).iterdir():
            shutil.copy2(f, p / sub / f.name)
    for step in (studio.plan_project, studio.assemble_cmd):
        assert step(p).final_status() == "pass"
    assert (p / "remotion/src/generated/seeded.ts").is_file()
    shutil.copy2(FIX / "remotion_three_scene.tsx", p / "remotion/src/scenes/SC01.tsx")
    assert studio.preview_project(p).final_status() == "pass"
    res = studio.check_project(p)
    assert res.final_status() == "pass", res.issues
    shots = []
    for k in (0, 1):
        out = tmp_path / f"s{k}.png"
        cp = _remotion.run(["still", "src/index.ts", "Main", str(out), "--frame=59"], cwd=rm.rdir(p), timeout=300)
        assert cp.returncode == 0, cp.stderr[-500:]
        shots.append(_png_stats(out))
    assert shots[0][0] == shots[1][0]
    assert shots[0][1] > 120, f"画面亮度范围 {shots[0][1]}，疑似 3D 未渲染"


def test_director_lottie_seek_deterministic(tmp_path):
    """真实渲染（约 5 秒）：lottie-web 内联动画数据，seekTo → goToAndStop；同一时刻两次一致、不同时刻不同。"""
    p = _director(tmp_path, ["lottie"])
    assert studio.libs_project(p).final_status() == "pass"
    shutil.copy2(FIX / "director_lottie_page.html", p / "output_video.html")
    runs = []
    for k in ("a", "b"):
        subprocess.run(["node", str(ROOT / "tools/export_html_video.mjs"), "--html", str(p / "output_video.html"),
                        "--snapshots", str(tmp_path / k), "--times", "0,1.0", "--width", "540", "--height", "960"],
                       cwd=ROOT, check=True, capture_output=True, timeout=120)
        runs.append([_png_stats(f) for f in sorted((tmp_path / k).glob("*.png"))])
    assert [h for h, _ in runs[0]] == [h for h, _ in runs[1]]
    assert runs[0][0][0] != runs[0][1][0], "0s 与 1s 画面相同：动画没有随 seek 变化"
    assert runs[0][1][1] > 60  # 红点（灰度约 102）与深底（约 12）


def _bright_centroid_x(path: Path) -> float:
    """画面中间横带里比背景亮的像素（高于灰度中值线）的横向重心，单位为像素；方块半透明时也能找到。"""
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                            "-of", "csv=p=0", str(path)], capture_output=True, text=True, check=True).stdout.strip()
    w, h = (int(v) for v in probe.split(",")[:2])
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                         capture_output=True, check=True).stdout
    mid = h // 2   # 只看方块所在的中间横带，避开字幕层
    px = raw[(mid - 50) * w:(mid + 50) * w]
    thr = (min(px) + max(px)) / 2
    xs = [i % w for i, b in enumerate(px) if b > thr]
    return sum(xs) / len(xs) if xs else float("nan")


@pytest.mark.slow
def test_remotion_theatre_keyframes_follow_frame(repo_rmt, tmp_path):
    """S8 Theatre.js 渲染实测（约 30 秒）：手写关键帧状态，sequence.position = frame/fps；
    同一帧两次逐字节一致，方块位置随帧移动且与线性插值吻合。"""
    from tools import _remotion
    from tools.engines import remotion as rm
    p = repo_rmt
    assert studio.init_project(p, title="Theatre 冒烟", engine="remotion", tokens_rel="styles/STYLE-002/versions/1.0.0/tokens.json",
                               style_ref="STYLE-002@1.0.0").final_status() == "pass"
    for sub in ("inputs", "plan"):
        for f in (ROOT / "projects/PROJECT-S4-REUSE-1" / sub).iterdir():
            shutil.copy2(f, p / sub / f.name)
    for step in (studio.plan_project, studio.assemble_cmd):
        assert step(p).final_status() == "pass"
    shutil.copy2(FIX / "remotion_theatre_scene.tsx", p / "remotion/src/scenes/SC01.tsx")
    assert studio.preview_project(p).final_status() == "pass"
    res = studio.check_project(p)
    assert res.final_status() in ("pass", "needs-review"), res.issues

    def still(frame: int, tag: str) -> Path:
        out = tmp_path / f"{tag}.png"
        cp = _remotion.run(["still", "src/index.ts", "Main", str(out), f"--frame={frame}"], cwd=rm.rdir(p), timeout=300)
        assert cp.returncode == 0, cp.stderr[-500:]
        return out

    a, b = still(30, "f30a"), still(30, "f30b")
    assert hashlib.sha256(a.read_bytes()).digest() == hashlib.sha256(b.read_bytes()).digest()
    w = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width",
                            "-of", "csv=p=0", str(a)], capture_output=True, text=True, check=True).stdout.strip())
    cx = {f: _bright_centroid_x(still(f, f"f{f}")) - w / 2 for f in (0, 15, 45)}
    cx[30] = _bright_centroid_x(a) - w / 2
    # 线性：x = -300 + 600 * t / 2（t = 帧 / 30），容差 3 像素（抗锯齿与亮度阈值）
    for f, got in cx.items():
        assert abs(got - (-300 + 300 * f / 30)) < 3, (f, got)
