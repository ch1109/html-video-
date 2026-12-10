"""S16-T1：导演直写导出器的多进程并行渲染——与串行逐帧一致、出错不留半成品、进度按时间上报。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
EXPORTER = ROOT / "tools" / "export_html_video.mjs"
W, H, FPS, DUR = 320, 568, 30, 2.0

# 画面只由时刻 t 决定（导演直写约定）：CSS 位移 + canvas 逐帧重画 + 数字计数
PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:320px;height:568px;background:%(bg)s;overflow:hidden;font:700 40px sans-serif;color:#f4efe6}
#bar{position:absolute;left:0;top:120px;width:90px;height:24px;background:#DF3628}
#num{position:absolute;left:24px;top:300px}
canvas{position:absolute;left:0;top:380px}
</style></head><body><div id="bar"></div><div id="num">0</div><canvas id="cv" width="320" height="160"></canvas>
<script>
const bar = document.getElementById("bar"), num = document.getElementById("num");
const ctx = document.getElementById("cv").getContext("2d");
window.seekTo = (t) => {
  %(fail)s
  bar.style.transform = `translateX(${(t / 2) * 230}px) rotate(${t * 40}deg)`;
  num.textContent = String(Math.round(t * 1000));
  ctx.clearRect(0, 0, 320, 160);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = `hsl(${(i * 30 + t * 90) %% 360} 70%% 55%%)`;
    ctx.beginPath(); ctx.arc(14 + i * 26, 80 + Math.sin(t * 4 + i) * 50, 9, 0, Math.PI * 2); ctx.fill();
  }
};
window.seekTo(0);
window.__ready = true;
</script></body></html>"""


def _chrome_ok() -> bool:
    if shutil.which("node") is None or shutil.which("ffmpeg") is None:
        return False
    cp = subprocess.run(["node", "-e", "import('./tools/export_html_video.mjs').then(m=>m.findChromeExecutable())"],
                        cwd=ROOT, capture_output=True, text=True)
    return cp.returncode == 0


pytestmark = pytest.mark.skipif(not _chrome_ok(), reason="需要 node、ffmpeg 与 headless Chrome")


def _page(tmp: Path, name: str, *, bg: str = "#14161c", fail: str = "") -> Path:
    p = tmp / name
    p.write_text(PAGE % {"bg": bg, "fail": fail}, encoding="utf-8")
    return p


def _export(page: Path, out: Path, workers: int, *extra: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["node", str(EXPORTER), "--html", str(page), "--out", str(out), "--width", str(W), "--height", str(H),
         "--fps", str(FPS), "--duration", str(DUR), "--workers", str(workers), *extra],
        cwd=ROOT, capture_output=True, text=True, timeout=300)


def _frame_md5(path: Path, pix: str | None = None) -> list[str]:
    vf = ["-vf", f"format={pix}"] if pix else []
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v", *vf, "-f", "framemd5", "-"],
                         check=True, capture_output=True, text=True).stdout
    return [ln.rsplit(",", 1)[-1].strip() for ln in out.splitlines() if ln and not ln.startswith("#")]


def test_parallel_matches_serial_frame_by_frame(tmp_path: Path) -> None:
    page = _page(tmp_path, "p.html")
    serial, par = tmp_path / "s.mp4", tmp_path / "p.mp4"
    a = _export(page, serial, 1)
    b = _export(page, par, 3)
    assert a.returncode == 0, a.stderr[-800:]
    assert b.returncode == 0, b.stderr[-800:]
    ma, mb = _frame_md5(serial), _frame_md5(par)
    assert len(ma) == int(DUR * FPS)
    assert ma == mb
    # 画面确实在动：不是 60 帧同一张图
    assert len(set(ma)) > 30


def test_parallel_reports_workers_speed_and_progress(tmp_path: Path) -> None:
    page = _page(tmp_path, "p.html")
    cp = _export(page, tmp_path / "p.mp4", 3)
    assert cp.returncode == 0, cp.stderr[-800:]
    info = json.loads(cp.stdout[cp.stdout.index("{"):])
    assert info["workers"] == 3 and info["frames"] == 60 and info["framesPerSec"] > 0
    lines = [ln for ln in cp.stderr.splitlines() if ln.startswith("[export]")]
    assert lines[0].startswith("[export] 0/60 frames") and "workers=3" in lines[0]
    assert lines[-1].startswith("[export] 60/60 frames")


def test_worker_failure_exits_nonzero_and_leaves_no_output(tmp_path: Path) -> None:
    page = _page(tmp_path, "bad.html", fail="if (Math.round(t * 30) === 37) throw new Error('第37帧故意出错');")
    out = tmp_path / "bad.mp4"
    cp = _export(page, out, 3)
    assert cp.returncode != 0
    assert not out.exists()
    assert "frame 37" in cp.stderr and "[worker" in cp.stderr


def test_parallel_alpha_master_matches_serial(tmp_path: Path) -> None:
    page = _page(tmp_path, "a.html", bg="transparent")
    serial, par = tmp_path / "s.mov", tmp_path / "p.mov"
    a = _export(page, serial, 1, "--alpha")
    b = _export(page, par, 2, "--alpha")
    assert a.returncode == 0, a.stderr[-800:]
    assert b.returncode == 0, b.stderr[-800:]
    assert _frame_md5(serial, "rgba") == _frame_md5(par, "rgba")


def test_workers_flag_rejects_nonsense(tmp_path: Path) -> None:
    page = _page(tmp_path, "p.html")
    cp = _export(page, tmp_path / "x.mp4", 0)
    assert cp.returncode == 2 and "--workers" in cp.stderr


def test_auto_workers_rule() -> None:
    """自动进程数 = min(核数/2, 内存/0.6 GB, ceil(帧数/60), 上限)，至少 1。"""
    js = ("import('./tools/export_html_video.mjs').then(m => console.log(JSON.stringify(["
          "m.autoWorkers(780, 14, 18 * 2 ** 30), m.autoWorkers(60, 14, 18 * 2 ** 30), m.autoWorkers(780, 4, 18 * 2 ** 30),"
          "m.autoWorkers(780, 14, 1.3 * 2 ** 30), m.autoWorkers(1, 1, 0), m.MAX_AUTO_WORKERS])))")
    got = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    mx = got[-1]
    assert got[:-1] == [min(7, mx), 1, 2, 2, 1]
