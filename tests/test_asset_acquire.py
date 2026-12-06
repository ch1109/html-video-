"""S3-T2 统一供应链适配器单元测试（local / mock pexels / image-generation，AT-13/14/16/18）。"""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from tests.media import make_video
from tools import asset_acquire as aa
from tools import media_ingest as mi


def _init_project(tmp_path: Path, *, perms: dict | None = None, budget: dict | None = None) -> Path:
    p = tmp_path / "PROJECT-ACQ"
    p.mkdir(parents=True)
    cfg = {
        "projectId": "PROJECT-ACQ",
        "permissions": perms or {"network": False, "publicAssetSearch": False, "paidGeneration": False},
        "budget": budget or {"currency": "CNY", "maxExternalSpend": 10.0, "maxRetryPerTransientFailure": 1},
    }
    (p / "project.json").write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
    return p


def test_local_acquire_and_sha256_dedup(tmp_path):
    root = tmp_path / "root"
    root.mkdir()
    proj = _init_project(tmp_path)
    src = make_video(tmp_path / "broll.mp4", w=320, h=180, seconds=1.0, audio=None)
    mi.ingest(root, source=src, asset_id="AST-LIB-1", license_str="commercial-ok", tags=["city"])

    sres = aa.search({"provider": "local", "keywords": ["city"]}, root=root, project=proj)
    assert sres.final_status() == "pass" and sres.metrics["count"] == 1
    cand = sres.metrics["candidates"][0]

    a1 = aa.acquire(cand, project=proj, root=root, asset_id="AST-P-1", purpose="城市空镜")
    assert a1.final_status() == "pass" and a1.metrics["deduplicated"] is False
    a2 = aa.acquire(cand, project=proj, root=root, asset_id="AST-P-2", purpose="重复引用")
    assert a2.final_status() == "pass" and a2.metrics["deduplicated"] is True
    assert len(json.loads((proj / "assets/assets.json").read_text())["assets"]) == 1

    # 拦截非商业素材
    mi.ingest(root, source=src, asset_id="AST-REF-ONLY", license_str="reference-only", tags=["ref"])
    ref_cand = {"provider": "local", "remoteId": "AST-REF-ONLY", "path": "media/footage/AST-REF-ONLY.mp4", "license": "reference-only"}
    blocked = aa.acquire(ref_cand, project=proj, root=root, asset_id="AST-P-BAD")
    assert blocked.final_status() == "blocked" and any(i["code"] == "LICENSE_UNVERIFIED" for i in blocked.issues)


def test_pexels_mock_http_search_acquire_and_blocking_cases(tmp_path, monkeypatch):
    root = tmp_path / "root"
    root.mkdir()
    sample_mp4 = make_video(tmp_path / "pexels_sample.mp4", w=320, h=180, seconds=1.0, audio=None)
    sample_bytes = sample_mp4.read_bytes()
    mode = {"status": 200}
    seen_headers: list[str] = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            return

        def do_GET(self):
            seen_headers.append(self.headers.get("Authorization", ""))
            if mode["status"] == 429:
                self.send_response(429)
                self.end_headers()
                return
            if self.path.startswith("/videos/search"):
                body = json.dumps({
                    "videos": [{
                        "id": 9001,
                        "url": "https://www.pexels.com/video/9001/",
                        "duration": 1,
                        "image": "https://images.pexels.com/9001.jpg",
                        "video_files": [{"width": 320, "height": 180, "link": "/media/9001.mp4"}],
                    }]
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(body)
                return
            if self.path == "/media/9001.mp4":
                self.send_response(200)
                self.send_header("Content-Type", "video/mp4")
                self.end_headers()
                self.wfile.write(sample_bytes)
                return
            self.send_response(404)
            self.end_headers()

    srv = HTTPServer(("127.0.0.1", 0), Handler)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    base_url = f"http://127.0.0.1:{srv.server_port}"

    try:
        # 1. 未授权禁止访问
        proj_no_perm = _init_project(tmp_path / "p0", perms={"network": False, "publicAssetSearch": False})
        r0 = aa.search({"provider": "pexels", "keywords": ["server"]}, root=root, project=proj_no_perm, pexels_api_base=base_url)
        assert r0.final_status() == "blocked" and any(i["code"] == "PERMISSION_DENIED" for i in r0.issues)

        # 2. 有权但无密钥 -> PROVIDER_KEY_MISSING
        proj_ok = _init_project(tmp_path / "p1", perms={"network": True, "publicAssetSearch": True, "paidGeneration": True})
        monkeypatch.delenv("PEXELS_API_KEY", raising=False)
        r1 = aa.search({"provider": "pexels", "keywords": ["server"]}, root=root, project=proj_ok, pexels_api_base=base_url)
        assert r1.final_status() == "blocked" and any(i["code"] == "PROVIDER_KEY_MISSING" for i in r1.issues)

        # 3. 设密钥后成功搜索并下载探针登记，且密钥不落盘不进 JSON 输出
        secret = "PX_TEST_SECRET_NEVER_LEAK_999"
        monkeypatch.setenv("PEXELS_API_KEY", secret)
        r2 = aa.search({"provider": "pexels", "keywords": ["server"]}, root=root, project=proj_ok, pexels_api_base=base_url)
        assert r2.final_status() == "pass" and r2.metrics["count"] == 1
        assert seen_headers and seen_headers[-1] == secret

        cand = r2.metrics["candidates"][0]
        r3 = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-PX-1", purpose="机房空镜", pexels_api_base=base_url)
        assert r3.final_status() == "pass"
        assets_text = (proj_ok / "assets/assets.json").read_text(encoding="utf-8")
        assert secret not in assets_text
        assert secret not in json.dumps(r2.to_dict(), ensure_ascii=False)
        assert secret not in json.dumps(r3.to_dict(), ensure_ascii=False)

        # 4. HTTP 429 限流按 transient 阻塞
        mode["status"] = 429
        r4 = aa.search({"provider": "pexels", "keywords": ["server"]}, root=root, project=proj_ok, pexels_api_base=base_url)
        assert r4.final_status() == "blocked" and any(i["code"] == "RATE_LIMITED" for i in r4.issues)
    finally:
        srv.shutdown()
        srv.server_close()


def test_image_generation_blocked_and_authorized_callback_ledger(tmp_path):
    root = tmp_path / "root"
    root.mkdir()
    proj_denied = _init_project(tmp_path / "pd", perms={"paidGeneration": False})
    cand = {"provider": "image-generation", "license": "commercial-ok", "prompt": "darkroom steel", "estimatedCost": 2.0}
    r0 = aa.acquire(cand, project=proj_denied, root=root, asset_id="AST-GEN-0")
    assert r0.final_status() == "blocked" and any(i["code"] == "PERMISSION_DENIED" for i in r0.issues)

    # 授权但无生成回调 -> 输出缺失清单且 blocked
    proj_ok = _init_project(tmp_path / "po", perms={"paidGeneration": True}, budget={"currency": "CNY", "maxExternalSpend": 3.0})
    r1 = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-GEN-1", generator_fn=None)
    assert r1.final_status() == "blocked" and any(i["code"] == "GENERATION_UNAVAILABLE" for i in r1.issues)
    assert r1.metrics["missingRequest"]["prompt"] == "darkroom steel"

    # 传入合规生成回调并记账，随后再次超预算被拦截
    png_sample = tmp_path / "sample.png"
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=128x128:d=0.1", "-frames:v", "1", str(png_sample)], check=True)

    def fake_gen(_cand, out_png: Path) -> float:
        out_png.write_bytes(png_sample.read_bytes())
        return 2.2

    r2 = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-GEN-2", purpose="金属质感道具", generator_fn=fake_gen)
    assert r2.final_status() == "pass" and r2.metrics["cost"] == 2.2

    # 剩余 0.8 < estimatedCost 2.0 -> BUDGET_EXCEEDED
    r3 = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-GEN-3", generator_fn=fake_gen)
    assert r3.final_status() == "blocked" and any(i["code"] == "BUDGET_EXCEEDED" for i in r3.issues)


def test_video_generation_offline_contract_and_guards(tmp_path):
    root = tmp_path / "root"
    root.mkdir()
    # 1. 未授权 paidGeneration 硬阻断
    proj_deny = _init_project(tmp_path / "deny", perms={"paidGeneration": False})
    r_search = aa.search(
        {"provider": "video-generation", "prompt": "optical bench", "durationSec": 4.0, "aspectRatio": "16:9"},
        root=root,
        project=proj_deny,
    )
    assert r_search.status == "blocked"
    assert any(i["code"] == "PERMISSION_DENIED" for i in r_search.issues)
    assert r_search.metrics["missingRequest"]["provider"] == "video-generation"

    # 2. 已授权但无外部回调：返回 GENERATION_UNAVAILABLE + missingRequest，且不挂账扣费
    proj_ok = _init_project(tmp_path / "ok", perms={"paidGeneration": True}, budget={"currency": "CNY", "maxExternalSpend": 10.0, "maxRetryPerTransientFailure": 1})
    cand = {"provider": "video-generation", "prompt": "laser sweep", "durationSec": 3.0, "aspectRatio": "16:9", "estimatedCost": 2.0, "license": "commercial-ok"}
    r_no_fn = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-VG-NONE")
    assert r_no_fn.status == "blocked" and any(i["code"] == "GENERATION_UNAVAILABLE" for i in r_no_fn.issues)

    # 3. 损坏 MP4 回调被 decodeOk 校验拦截清理并结算为 failed
    def bad_vid(_c, out_mp4: Path) -> float:
        out_mp4.write_bytes(b"not-a-valid-mp4")
        return 1.0

    r_bad = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-VG-BAD", generator_fn=bad_vid)
    assert r_bad.status == "blocked" and any(i["code"] == "GENERATION_FAILED" for i in r_bad.issues)
    assert not (proj_ok / "assets/media/AST-VG-BAD.mp4").exists()

    # 4. 合法视频回调通过完整解码校验并登记 assets.json
    sample_vid = make_video(tmp_path / "sample.mp4", w=320, h=180, seconds=1.0, audio=None)

    def good_vid(_c, out_mp4: Path) -> float:
        out_mp4.write_bytes(sample_vid.read_bytes())
        return 2.5

    r_good = aa.acquire(cand, project=proj_ok, root=root, asset_id="AST-VG-OK", purpose="光路演示", generator_fn=good_vid)
    assert r_good.final_status() == "pass"
    assert r_good.metrics["cost"] == 2.5
    assert (proj_ok / "assets/media/AST-VG-OK.mp4").is_file()
