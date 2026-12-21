#!/usr/bin/env python3
"""正式交付打包引擎与工作台 W3 交付/分诊测试（PRD §12.3 / AT-10 / W3）。"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import threading
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from tools import deliver, workbench, workbench_api as api

REPO_ROOT = Path(__file__).resolve().parent.parent


def _seed_project(tmp_path: Path, *, status: str = "approved", bad_license: str | None = None) -> tuple[Path, Path]:
    root = tmp_path / "ws"
    proj = root / "projects" / "PROJECT-DLV-01"
    for d in (
        proj / "exports",
        proj / "composition",
        proj / "style",
        proj / "plan",
        proj / "checks",
        proj / "review" / "frames",
        proj / "inputs",
        root / "media" / "footage",
    ):
        d.mkdir(parents=True, exist_ok=True)

    (proj / "exports" / "v001.mp4").write_bytes(b"fake-mp4-video-stream")
    (proj / "inputs" / "script.txt").write_text("测试交付旁白脚本\n", encoding="utf-8")
    (proj / "inputs" / "captions.srt").write_text("1\n00:00:00,000 --> 00:00:02,000\n你好\n", encoding="utf-8")
    (proj / "composition" / "index.html").write_text("<html><body>comp</body></html>", encoding="utf-8")
    (proj / "style" / "tokens.json").write_text(json.dumps({"id": "LOCAL", "version": "0.1.0"}), encoding="utf-8")
    (proj / "style" / "tokens.css").write_text(":root { --ground: #111; }\n", encoding="utf-8")
    (proj / "checks" / "output.json").write_text(json.dumps({"tool": "check_output", "status": "pass"}), encoding="utf-8")
    (proj / "review" / "review-note.md").write_text("# 审片结论\n通过\n", encoding="utf-8")
    (proj / "review" / "frames" / "f01.png").write_bytes(b"\x89PNG\r\n\x1a\n")

    assets = [{"assetId": "AST-OK", "type": "image", "file": "media/footage/ok.png", "license": "commercial-ok"}]
    if bad_license:
        assets.append({"assetId": "AST-BAD", "type": "image", "file": "media/footage/bad.png", "license": bad_license})
    (root / "media" / "catalog.json").write_text(json.dumps({"assets": assets}), encoding="utf-8")

    sb_params: dict = {"cards": [{"title": "c1", "assetRef": "AST-OK"}]}
    if bad_license:
        sb_params["nested"] = {"slides": [{"assetId": "AST-BAD"}]}
    (proj / "plan" / "storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [{
            "sceneId": "SC01",
            "title": "开场",
            "params": sb_params,
            "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 60}],
        }],
    }, ensure_ascii=False, indent=2), encoding="utf-8")

    pj = {
        "projectId": "PROJECT-DLV-01",
        "title": "交付测试工程",
        "status": status,
        "engine": "hyperframes",
        "timingDriver": "visual",
        "delivery": {"width": 1080, "height": 1920, "fps": 30},
        "exports": [{"version": "v001", "path": "exports/v001.mp4",
                     "sha256": hashlib.sha256(b"fake-mp4-video-stream").hexdigest()}],
    }
    if status == "approved":
        pj["approval"] = {"approvedBy": "reviewer", "approvedAt": "2026-12-07T10:00:00", "version": "v001"}
    (proj / "project.json").write_text(json.dumps(pj, ensure_ascii=False, indent=2), encoding="utf-8")
    return root, proj


def test_deliver_approved_bundle_and_zip_integrity(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="approved")
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "pass", res.issues

    ver = res.metrics["version"]
    assert ver == "v001"
    bdir = proj / "deliverables" / ver
    assert (bdir / "01-video" / "v001.mp4").is_file()
    assert (bdir / "01-video" / "captions.srt").is_file()
    assert (bdir / "02-editable" / "composition" / "index.html").is_file()
    assert (bdir / "02-editable" / "style" / "tokens.css").is_file()
    assert (bdir / "03-storyboard-assets" / "storyboard.json").is_file()
    assert (bdir / "03-storyboard-assets" / "assets-license-inventory.json").is_file()
    assert (bdir / "04-quality-reports" / "checks" / "output.json").is_file()
    assert (bdir / "04-quality-reports" / "review" / "review-note.md").is_file()
    assert (bdir / "DELIVERY.md").is_file()
    assert (bdir / "delivery-manifest.json").is_file()

    man = json.loads((bdir / "delivery-manifest.json").read_text(encoding="utf-8"))
    assert man["approved"] is True
    assert man["draft"] is False
    expected_md_sha = hashlib.sha256((bdir / "DELIVERY.md").read_bytes()).hexdigest()
    assert man["categories"]["docs"][0]["sha256"] == expected_md_sha

    zip_path = bdir / f"PROJECT-DLV-01-{ver}-delivery.zip"
    assert zip_path.is_file()
    with zipfile.ZipFile(zip_path) as zf:
        names = set(zf.namelist())
        assert f"PROJECT-DLV-01-{ver}/01-video/v001.mp4" in names
        assert f"PROJECT-DLV-01-{ver}/02-editable/style/tokens.css" in names
        assert f"PROJECT-DLV-01-{ver}/03-storyboard-assets/assets-license-inventory.json" in names
        assert f"PROJECT-DLV-01-{ver}/04-quality-reports/quality-summary.json" in names
        assert f"PROJECT-DLV-01-{ver}/DELIVERY.md" in names
        assert f"PROJECT-DLV-01-{ver}/delivery-manifest.json" in names


def test_deliver_requires_approved_and_supports_draft(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="awaiting_review")

    blocked = deliver.build_delivery_bundle(proj, root=root)
    assert blocked.final_status() == "blocked"
    assert blocked.issues[0]["code"] == "DELIVERY_NOT_APPROVED"
    assert not (proj / "deliverables").exists()

    draft = deliver.build_delivery_bundle(proj, root=root, allow_draft=True)
    assert draft.final_status() == "needs-review"
    man = json.loads((proj / "deliverables" / "v001" / "delivery-manifest.json").read_text(encoding="utf-8"))
    assert man["draft"] is True
    assert man["approved"] is False
    assert "草案" in (proj / "deliverables" / "v001" / "DELIVERY.md").read_text(encoding="utf-8")


def test_deliver_blocks_unlicensed_and_reference_assets_even_in_nested_params(tmp_path: Path):
    for lic in ("unverified", "reference-only", "forbidden"):
        sub = tmp_path / f"case_{lic}"
        root, proj = _seed_project(sub, status="approved", bad_license=lic)
        res = deliver.build_delivery_bundle(proj, root=root)
        assert res.final_status() == "blocked", lic
        assert any(i["code"] == "LICENSE_VIOLATION" for i in res.issues)
        assert not (proj / "deliverables").exists()


def _set_scene_params(proj: Path, params: dict) -> None:
    sb_path = proj / "plan" / "storyboard.json"
    sb = json.loads(sb_path.read_text(encoding="utf-8"))
    sb["scenes"][0]["params"] = params
    sb_path.write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")


def _write_project_assets(proj: Path, rows: list[dict]) -> None:
    (proj / "assets").mkdir(exist_ok=True)
    (proj / "assets" / "assets.json").write_text(json.dumps({"assets": rows}, ensure_ascii=False), encoding="utf-8")


def test_deliver_blocks_reference_paths_in_recipe_media_params(tmp_path: Path):
    """配方实际取素材的参数 mediaSrc / mediaAsset / framePrefix 也要过授权核查。"""
    for key, val in (("mediaSrc", "references/REF-001/keyframes/k01.jpg"),
                     ("mediaAsset", "references/REF-001/keyframes/k02.jpg"),
                     ("framePrefix", "references/REF-001/frames/f-")):
        root, proj = _seed_project(tmp_path / key, status="approved")
        _set_scene_params(proj, {"exhibitLabel": "证物", key: val})
        res = deliver.build_delivery_bundle(proj, root=root)
        assert res.final_status() == "blocked", key
        assert any(i["code"] == "LICENSE_VIOLATION" for i in res.issues), key
        assert not (proj / "deliverables").exists(), key


def test_deliver_checks_recipe_media_against_project_asset_register(tmp_path: Path):
    """项目 assets/assets.json 登记的授权要生效：未核实的拦下，已授权的如实进入授权清单。"""
    root, proj = _seed_project(tmp_path / "bad", status="approved")
    _write_project_assets(proj, [{"id": "AST-MATTE", "path": "assets/media/matte.png", "license": "unverified"}])
    _set_scene_params(proj, {"mediaSrc": "assets/media/matte.png"})
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "blocked"
    assert any(i["code"] == "LICENSE_VIOLATION" for i in res.issues)

    root, proj = _seed_project(tmp_path / "ok", status="approved")
    _write_project_assets(proj, [{"id": "AST-DESK", "path": "assets/media/desk.png", "license": "commercial-ok"}])
    _set_scene_params(proj, {"mediaAsset": "assets/media/desk.png"})
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() != "blocked", res.issues
    inv = json.loads((proj / "deliverables" / "v001" / "03-storyboard-assets" / "assets-license-inventory.json")
                     .read_text(encoding="utf-8"))
    rows = inv if isinstance(inv, list) else (inv.get("assets") or inv.get("inventory") or [])
    hit = [r for r in rows if r.get("ref") == "assets/media/desk.png"]
    assert hit and hit[0]["license"] == "commercial-ok" and hit[0]["assetId"] == "AST-DESK"


def _inventory(proj: Path) -> list[dict]:
    inv = json.loads((proj / "deliverables" / "v001" / "03-storyboard-assets" / "assets-license-inventory.json")
                     .read_text(encoding="utf-8"))
    return inv if isinstance(inv, list) else (inv.get("assets") or inv.get("inventory") or [])


def test_deliver_resolves_catalog_preview_keyframe_to_source_asset_license(tmp_path: Path):
    """共享库缩略图（catalog 的 previewKeyframe）继承源素材的授权。"""
    root, proj = _seed_project(tmp_path, status="approved")
    cat = json.loads((root / "media" / "catalog.json").read_text(encoding="utf-8"))
    cat["assets"].append({"id": "AST-DESK", "path": "media/footage/AST-DESK.mp4", "license": "commercial-ok",
                          "previewKeyframe": "media/footage/thumbs/AST-DESK.png"})
    (root / "media" / "catalog.json").write_text(json.dumps(cat), encoding="utf-8")
    _set_scene_params(proj, {"mediaSrc": "media/footage/thumbs/AST-DESK.png"})
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "pass", res.issues
    hit = [r for r in _inventory(proj) if r["ref"] == "media/footage/thumbs/AST-DESK.png"]
    assert hit and hit[0]["license"] == "commercial-ok" and hit[0]["assetId"] == "AST-DESK"


def test_deliver_unregistered_assets_only_in_draft(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="approved")
    _set_scene_params(proj, {"mediaSrc": "assets/generated/unknown.png"})
    assert deliver.build_delivery_bundle(proj, root=root).final_status() == "blocked"
    assert not (proj / "deliverables").exists()
    root, proj = _seed_project(tmp_path / "draft", status="awaiting_review")
    _set_scene_params(proj, {"mediaSrc": "assets/generated/unknown.png"})
    res = deliver.build_delivery_bundle(proj, root=root, allow_draft=True)
    assert res.final_status() == "needs-review", res.issues
    chk = next(c for c in res.checks if c.name == "commercial_license")
    assert chk.state == "needs-review"
    md = (proj / "deliverables" / "v001" / "DELIVERY.md").read_text(encoding="utf-8")
    assert "assets/generated/unknown.png" in md and "未登记授权" in md


def test_deliver_blocks_overwrite_unless_auto_increment_and_blocks_path_traversal(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="approved")
    first = deliver.build_delivery_bundle(proj, root=root)
    assert first.metrics["version"] == "v001"

    # 同一版本号不允许原地覆写
    dup = deliver.build_delivery_bundle(proj, root=root, version="v001")
    assert dup.final_status() == "blocked"
    assert dup.issues[0]["code"] == "DELIVERY_EXISTS"

    # 导出记录指向项目外：拒绝交付，且不复制外部文件、不留脏目录
    root2, proj2 = _seed_project(tmp_path / "trav", status="approved")
    outside = tmp_path / "trav" / "secret.txt"
    outside.write_text("TOP-SECRET", encoding="utf-8")
    pj_path = proj2 / "project.json"
    pj = json.loads(pj_path.read_text(encoding="utf-8"))
    pj["exports"] = [{"version": "v001", "path": "../../secret.txt"}]
    pj_path.write_text(json.dumps(pj), encoding="utf-8")
    trav = deliver.build_delivery_bundle(proj2, root=root2)
    assert trav.final_status() == "blocked"
    assert trav.issues[0]["code"] == "DELIVERY_VIDEO_MISSING"
    assert not (proj2 / "deliverables").exists()


def _add_export(proj: Path, version: str, data: bytes, *, approve: str | None = None) -> None:
    (proj / "exports" / f"{version}.mp4").write_bytes(data)
    pj_path = proj / "project.json"
    pj = json.loads(pj_path.read_text(encoding="utf-8"))
    pj["exports"].append({"version": version, "path": f"exports/{version}.mp4",
                          "sha256": hashlib.sha256(data).hexdigest()})
    if approve:
        pj["approval"]["version"] = approve
    pj_path.write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")


def test_deliver_picks_approved_version_not_latest(tmp_path: Path):
    """W3b-T1：正式交付取批准记录里的那一版，而不是最新或按文件名排序的最后一个。"""
    root, proj = _seed_project(tmp_path, status="approved")
    _add_export(proj, "v002", b"newer-unapproved-render")
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "pass", res.issues
    assert res.metrics["version"] == "v001"
    vdir = proj / "deliverables" / "v001" / "01-video"
    assert (vdir / "v001.mp4").read_bytes() == b"fake-mp4-video-stream"
    assert not (vdir / "v002.mp4").exists()
    man = json.loads((proj / "deliverables" / "v001" / "delivery-manifest.json").read_text(encoding="utf-8"))
    assert man["sourceExport"]["version"] == "v001"
    assert man["sourceExport"]["sha256"] == hashlib.sha256(b"fake-mp4-video-stream").hexdigest()


def test_deliver_blocks_when_video_sha_mismatch(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="approved")
    (proj / "exports" / "v001.mp4").write_bytes(b"tampered-after-approval")
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "blocked"
    assert res.issues[0]["code"] == "DELIVERY_VIDEO_MISMATCH"
    assert not (proj / "deliverables").exists()


def test_deliver_no_filename_fallback_and_legacy_approval(tmp_path: Path):
    # 导出记录缺失文件时，不再退回到 exports/*.mp4 中按文件名排最后的一个
    root, proj = _seed_project(tmp_path, status="approved")
    _add_export(proj, "v002", b"v2", approve="v002")
    (proj / "exports" / "v002.mp4").unlink()
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "blocked"
    assert res.issues[0]["code"] == "DELIVERY_VIDEO_MISSING"

    # 旧批准记录没有 version：按最新版本交付，并在说明中注明
    root2, proj2 = _seed_project(tmp_path / "legacy", status="approved")
    _add_export(proj2, "v002", b"v2-final")
    pj = json.loads((proj2 / "project.json").read_text(encoding="utf-8"))
    pj["approval"].pop("version")
    (proj2 / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    res2 = deliver.build_delivery_bundle(proj2, root=root2)
    assert res2.final_status() == "needs-review", res2.issues
    assert res2.metrics["version"] == "v002"
    assert (proj2 / "deliverables" / "v002" / "01-video" / "v002.mp4").read_bytes() == b"v2-final"
    assert "批准记录未写明版本" in (proj2 / "deliverables" / "v002" / "DELIVERY.md").read_text(encoding="utf-8")


def test_deliver_cli_independence_and_http_api(tmp_path: Path):
    root, proj = _seed_project(tmp_path, status="approved")

    # 1. AT-10 独立 CLI 调用 tools/deliver.py 与 tools/studio.py deliver
    p1 = subprocess.run(
        [sys.executable, str(REPO_ROOT / "tools" / "deliver.py"), "--project", str(proj), "--version", "cli-v1"],
        capture_output=True, text=True, check=False,
    )
    assert p1.returncode == 0, p1.stderr
    assert (proj / "deliverables" / "cli-v1" / "PROJECT-DLV-01-cli-v1-delivery.zip").is_file()

    p2 = subprocess.run(
        [sys.executable, str(REPO_ROOT / "tools" / "studio.py"), "deliver", "--project", str(proj), "--version", "cli-v2"],
        capture_output=True, text=True, check=False,
    )
    assert p2.returncode == 0, p2.stderr
    assert (proj / "deliverables" / "cli-v2" / "delivery-manifest.json").is_file()

    # 2. 工作台 HTTP API POST /api/projects/<id>/deliver + detail.deliverables
    server = workbench.WorkbenchServer(("127.0.0.1", 0), root, REPO_ROOT / "workbench")
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        req = urllib.request.Request(
            f"{base}/api/projects/PROJECT-DLV-01/deliver",
            data=json.dumps({}).encode(),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert resp.status == 201
            out = json.loads(resp.read())
        assert out["ok"] is True
        vers = [d["version"] for d in out["detail"]["deliverables"]]
        assert "v001" in vers and "cli-v1" in vers
        assert out["deliverables"][0]["zipUrl"].startswith("/files/projects/PROJECT-DLV-01/deliverables/")

        # 二次无版本号请求应自动递增保留历史版本，不覆盖既有 v001
        req2 = urllib.request.Request(
            f"{base}/api/projects/PROJECT-DLV-01/deliver",
            data=json.dumps({}).encode(),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req2, timeout=10) as resp2:
            assert resp2.status == 201
            out2 = json.loads(resp2.read())
        assert out2["deliverables"][0]["version"] == "v001-d2"
        assert {d["version"] for d in out2["deliverables"]} >= {"v001", "v001-d2", "cli-v1", "cli-v2"}

        # 未批准项目正式交付返回 409，allowDraft=True 返回 201
        pj_path = proj / "project.json"
        pj_cur = json.loads(pj_path.read_text(encoding="utf-8"))
        pj_cur["status"] = "awaiting_review"
        pj_path.write_text(json.dumps(pj_cur), encoding="utf-8")

        req_blk = urllib.request.Request(
            f"{base}/api/projects/PROJECT-DLV-01/deliver",
            data=json.dumps({"allowDraft": False}).encode(),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            urllib.request.urlopen(req_blk, timeout=10)
            raise AssertionError("未批准正式交付应当返回 409")
        except urllib.error.HTTPError as exc:
            assert exc.code == 409
            assert json.loads(exc.read())["code"] == "DELIVERY_NOT_APPROVED"

        req_drf = urllib.request.Request(
            f"{base}/api/projects/PROJECT-DLV-01/deliver",
            data=json.dumps({"allowDraft": True, "version": "draft-1"}).encode(),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req_drf, timeout=10) as resp3:
            assert resp3.status == 201
            out3 = json.loads(resp3.read())
        assert any(d["version"] == "draft-1" and d["draft"] is True for d in out3["deliverables"])
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()


# ---------------------------------------------------------------- S6-W3b：SRT、封面、质检结论进交付包

def _approved_w3b(tmp_path: Path, **kw) -> tuple[Path, Path]:
    from tests.w3b_fixture import make_review_project
    root = tmp_path / "ws"
    proj = make_review_project(root, "PROJECT-W3B", status="approved", **kw)
    pj = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    pj["approval"] = {"approvedBy": "tester", "version": "v001", "sha256": pj["exports"][0]["sha256"]}
    (proj / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    return root, proj


def test_signed_bundle_requires_matching_approval_and_report(tmp_path):
    root, proj = _approved_w3b(tmp_path)
    cfg = proj / "project.json"
    pj = json.loads(cfg.read_text())
    pj["approval"]["sha256"] = "a" * 64
    cfg.write_text(json.dumps(pj))
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.issues[0]["code"] == "DELIVERY_VIDEO_MISMATCH"
    pj["approval"]["sha256"] = pj["exports"][0]["sha256"]
    cfg.write_text(json.dumps(pj))
    (proj / "checks/output.json").write_text("{}")
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.issues[0]["code"] == "DELIVERY_CHECK_MISMATCH"
    pj["exports"] = []
    cfg.write_text(json.dumps(pj))
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.issues[0]["code"] == "DELIVERY_VIDEO_MISSING"
    assert not (proj / "deliverables").exists()


def test_deliver_includes_cover_of_same_version_and_qc_summary(tmp_path: Path):
    from tests.media import make_video
    from tools import workbench_frames
    v = make_video(tmp_path / "src.mp4", seconds=1.0, audio=None)
    root, proj = _approved_w3b(tmp_path, video=v, first_frame="needs-review")
    workbench_frames.grab_cover(root, "projects/PROJECT-W3B", "v001", 7)
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "pass", res.issues
    bdir = proj / "deliverables" / "v001"
    assert (bdir / "01-video" / "cover.png").is_file()
    md = (bdir / "DELIVERY.md").read_text(encoding="utf-8")
    assert "## 质检结论" in md and "质检结论：需要你看 1 处（成片 v001）" in md and "需复核：成片终检 · 首帧" in md
    man = json.loads((bdir / "delivery-manifest.json").read_text(encoding="utf-8"))
    assert man["cover"] == "included" and man["qualityCheck"]["verdict"] == "review"
    assert man["subtitles"] == "not-applicable"   # 夹具是非口播项目


def test_deliver_skips_cover_from_other_version(tmp_path: Path):
    from tests.media import make_video
    from tools import workbench_frames
    v = make_video(tmp_path / "src.mp4", seconds=1.0, audio=None)
    root, proj = _approved_w3b(tmp_path, video=v)
    workbench_frames.grab_cover(root, "projects/PROJECT-W3B", "v001", 3)
    _add_export(proj, "v002", b"v2-final", approve=None)
    pj = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    pj["approval"]["version"] = "v002"
    pj["approval"]["sha256"] = pj["exports"][-1]["sha256"]
    report = proj / "checks/output.json"
    data = json.loads(report.read_text())
    data["metrics"]["sha256"] = pj["approval"]["sha256"]
    report.write_text(json.dumps(data))
    (proj / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    res = deliver.build_delivery_bundle(proj, root=root)
    assert res.final_status() == "needs-review"
    bdir = proj / "deliverables" / "v002"
    assert not (bdir / "01-video" / "cover.png").exists()
    assert "封面来自 v001，与交付版本 v002 不同" in (bdir / "DELIVERY.md").read_text(encoding="utf-8")


def test_deliver_generates_srt_only_when_fingerprint_matches(tmp_path: Path):
    from tools import emit_timing, workbench_api
    from tools._fingerprint import composition_fingerprint
    root, proj = _approved_w3b(tmp_path)
    timing = {"fps": 30, "captions": [{"text": "你好世界", "startFrame": 0, "endFrameExclusive": 45}]}
    (proj / "composition" / "timing.js").write_text(
        emit_timing.HEADER + "window.TIMING = Object.freeze(" + json.dumps(timing, ensure_ascii=False) + ");\n",
        encoding="utf-8")
    pj = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    pj["timingDriver"] = "speech"
    pj["exports"][0]["compositionFingerprint"] = composition_fingerprint(proj / "composition")
    (proj / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    (proj / "exports" / "v000.srt").write_text("别的版本的字幕", encoding="utf-8")   # 不应被整目录带进去
    (proj / "inputs").mkdir(exist_ok=True)
    (proj / "inputs/aaa.srt").write_text("用户提供的字幕")

    res = deliver.build_delivery_bundle(proj, root=root)
    vdir = proj / "deliverables" / "v001" / "01-video"
    assert (vdir / "v001.srt").read_text(encoding="utf-8") == "1\n00:00:00,000 --> 00:00:01,500\n你好世界\n"
    assert not (vdir / "v000.srt").exists()
    entry = workbench_api._collect_deliverables(root, proj)[0]
    assert entry["srtUrl"].endswith("/v001/01-video/v001.srt")
    (vdir / "v001.srt").write_text("错版字幕")
    assert workbench_api._collect_deliverables(root, proj)[0]["srtUrl"] is None
    md = (proj / "deliverables" / "v001" / "DELIVERY.md").read_text(encoding="utf-8")
    assert "字幕：SRT 与渲染所用 timing 中的字幕逐条一致" in md
    assert "成片已烧录字幕" not in md          # 工程里没有字幕层，不能声称已烧录
    assert res.final_status() in ("pass", "needs-review")

    # 渲染后工程又改过：不生成，并在说明中写原因
    (proj / "composition" / "index.html").write_text("<html>改过</html>", encoding="utf-8")
    res2 = deliver.build_delivery_bundle(proj, root=root, version="v001-d2")
    assert not (proj / "deliverables" / "v001-d2" / "01-video" / "v001.srt").exists()
    second = next(r for r in workbench_api._collect_deliverables(root, proj) if r["version"] == "v001-d2")
    assert second["srtUrl"] is None and second["sourceExport"]["version"] == "v001"
    assert "未生成 SRT" in (proj / "deliverables" / "v001-d2" / "DELIVERY.md").read_text(encoding="utf-8")
    assert res2.final_status() == "needs-review"


def test_deliver_includes_alpha_master_and_verified_package(tmp_path: Path):
    """S12：透明母版与验证通过的作品包随版本进 01-video；sha256 不符或验证未过的不放入。"""
    root, proj = _seed_project(tmp_path, status="approved")
    (proj / "exports" / "v001.mov").write_bytes(b"fake-prores")
    (proj / "exports" / "v001.html").write_bytes(b"<!DOCTYPE html>pkg")
    pj = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    pj["exports"][0]["alphaMaster"] = {"path": "exports/v001.mov", "sha256": hashlib.sha256(b"fake-prores").hexdigest()}
    pj["exports"][0]["packages"] = [{"kind": "html", "path": "exports/v001.html",
                                     "sha256": hashlib.sha256(b"<!DOCTYPE html>pkg").hexdigest(), "verify": {"status": "pass"}}]
    (proj / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    res = deliver.build_delivery_bundle(proj, root=root)
    checks = {c.name: c for c in res.checks}
    assert checks["bundle_alpha"].state == "pass" and checks["bundle_html"].state == "pass"
    vdir = proj / "deliverables" / res.metrics["version"] / "01-video"
    assert (vdir / "v001.mov").is_file() and (vdir / "v001.html").is_file()

    # 母版被替换、作品包验证未过 → 不放入
    root2, proj2 = _seed_project(tmp_path / "b", status="approved")
    (proj2 / "exports" / "v001.mov").write_bytes(b"tampered")
    (proj2 / "exports" / "v001.html").write_bytes(b"x")
    pj = json.loads((proj2 / "project.json").read_text(encoding="utf-8"))
    pj["exports"][0]["alphaMaster"] = {"path": "exports/v001.mov", "sha256": hashlib.sha256(b"fake-prores").hexdigest()}
    pj["exports"][0]["packages"] = [{"kind": "html", "path": "exports/v001.html", "verify": {"status": "fail"}}]
    (proj2 / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    res2 = deliver.build_delivery_bundle(proj2, root=root2)
    checks2 = {c.name: c for c in res2.checks}
    assert checks2["bundle_alpha"].state == "fail" and checks2["bundle_html"].state == "needs-review"
    vdir2 = proj2 / "deliverables" / res2.metrics["version"] / "01-video"
    assert not (vdir2 / "v001.mov").exists() and not (vdir2 / "v001.html").exists()


def test_project_license_paths_restricted_purpose(tmp_path):
    root,proj=_seed_project(tmp_path)
    cfg=json.loads((proj/'project.json').read_text());cfg['purpose']='demo';(proj/'project.json').write_text(json.dumps(cfg))
    _set_scene_params(proj,dict(mediaSrc=f'projects/{proj.name}/assets/media/x.png'))
    item=dict(id='X',path='assets/media/x.png',license='restricted',commercialApproval=dict(approvedBy='fixture',projectId=proj.name,purpose='other'))
    _write_project_assets(proj,[item]);assert deliver.build_delivery_bundle(proj,root=root).final_status()=='blocked'
    item['commercialApproval']['purpose']='demo';_write_project_assets(proj,[item]);assert deliver.build_delivery_bundle(proj,root=root).final_status()=='pass'


def test_inline_claim_cannot_replace_registration(tmp_path):
    root, proj = _seed_project(tmp_path)
    _set_scene_params(proj, dict(mediaSrc='assets/media/unknown.png', license='commercial-ok'))
    assert deliver.build_delivery_bundle(proj, root=root).final_status() == 'blocked'


def test_conflicting_license_entries_block_delivery(tmp_path):
    root, proj = _seed_project(tmp_path)
    _set_scene_params(proj, dict(mediaSrc='assets/media/x.png'))
    _write_project_assets(proj, [dict(id='X', path='assets/media/x.png', license=lic)
                                 for lic in ('forbidden', 'commercial-ok')])
    assert deliver.build_delivery_bundle(proj, root=root).final_status() == 'blocked'
