"""Stage 0 工程卫生与回归门禁测试：GET 零写盘、屏蔽原型路由、缓存失效、LookButton 回调绑定。"""
from __future__ import annotations

import os
import threading
import urllib.error
import urllib.request
from pathlib import Path

from tools import look_samples, look_views, workbench

REPO = Path(__file__).resolve().parents[1]


def _get(url: str) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def test_editor_bundle_get_does_not_rewrite_when_exists(tmp_path: Path):
    ui_dir = tmp_path / "ui"
    bundle = ui_dir / "editor/build/app.js"
    bundle.parent.mkdir(parents=True)
    bundle.write_text("console.log('prebuilt');\n", encoding="utf-8")
    before = bundle.stat().st_mtime_ns
    srv = workbench.WorkbenchServer(("127.0.0.1", 0), tmp_path, ui_dir)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        port = srv.server_address[1]
        status, body = _get(f"http://127.0.0.1:{port}/assets/editor/build/app.js")
        assert status == 200 and b"prebuilt" in body
        assert bundle.stat().st_mtime_ns == before
    finally:
        srv.shutdown()
        srv.job_manager.shutdown()
        srv.server_close()


def test_prototypes_route_is_blocked(tmp_path: Path):
    ui_dir = tmp_path / "ui"
    proto = ui_dir / "prototypes/s056/index.html"
    proto.parent.mkdir(parents=True)
    proto.write_text("<h1>old proto</h1>", encoding="utf-8")
    srv = workbench.WorkbenchServer(("127.0.0.1", 0), tmp_path, ui_dir)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        port = srv.server_address[1]
        status, _ = _get(f"http://127.0.0.1:{port}/assets/prototypes/s056/index.html")
        assert status == 404
        status_dir, _ = _get(f"http://127.0.0.1:{port}/assets/prototypes")
        assert status_dir == 404
    finally:
        srv.shutdown()
        srv.job_manager.shutdown()
        srv.server_close()


def test_look_samples_data_url_invalidates_on_file_change(tmp_path: Path):
    img = tmp_path / "library/samples/S999/poster.png"
    img.parent.mkdir(parents=True)
    img.write_bytes(b"first-version-bytes")
    first = look_samples.data_url("library/samples/S999/poster.png", root=tmp_path)
    assert first.startswith("data:image/png;base64,")
    # 改写内容并显式推进 mtime_ns，避免同毫秒文件系统时间戳重合
    img.write_bytes(b"second-version-longer-bytes")
    st = img.stat()
    os.utime(img, ns=(st.st_atime_ns, st.st_mtime_ns + 10_000_000))
    second = look_samples.data_url("library/samples/S999/poster.png", root=tmp_path)
    assert second != first


def test_look_views_by_lib_invalidates_on_csv_change(tmp_path: Path):
    csv_file = tmp_path / "library/catalog/experience.csv"
    csv_file.parent.mkdir(parents=True)
    header = "目录ID,主库,默认体验,可选辅助体验,配置来源,适配重点,建议对照方式\n"
    csv_file.write_text(header + "A01-01,A01,T01,按资产决定,默认,测试,测试\n", encoding="utf-8")
    first = look_views.by_lib(tmp_path)
    assert first["A01"]["type"] == "T01"
    csv_file.write_text(header + "A01-01,A01,T02,按资产决定,默认,测试,测试\n", encoding="utf-8")
    st = csv_file.stat()
    os.utime(csv_file, ns=(st.st_atime_ns, st.st_mtime_ns + 10_000_000))
    second = look_views.by_lib(tmp_path)
    assert second["A01"]["type"] == "T02"


def test_editor_look_button_binds_on_applied():
    src = (REPO / "workbench/editor/app.tsx").read_text(encoding="utf-8")
    idx = src.index("<LookButton")
    snippet = src[idx : src.index("/>", idx)]
    assert "onApplied=" in snippet
    assert "notify(" in snippet
