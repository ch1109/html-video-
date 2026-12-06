#!/usr/bin/env python3
"""本地创作工作台端到端与安全隔离测试（S4）。

所有写入测试均在 tmp_path 沙箱根目录内运行，绝不修改真实仓内 media/catalog.json 或 projects/。
"""
from __future__ import annotations

import json
import shutil
import threading
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import pytest

from tools import workbench, workbench_api as api

REPO_ROOT = Path(__file__).resolve().parent.parent


def _build_isolated_workspace(tmp_path: Path) -> Path:
    """搭建带最小 style、配方、导演工程与标准工程的隔离根目录。"""
    root = tmp_path / "studio_ws"
    (root / "projects").mkdir(parents=True)
    (root / "media" / "fonts").mkdir(parents=True)
    (root / "media" / "footage").mkdir(parents=True)
    (root / "media" / "catalog.json").write_text(json.dumps({"assets": []}, indent=2), encoding="utf-8")

    # 拷贝 1 个真实配方供 paramsSchema 动态校验测试
    src_recipe = REPO_ROOT / "scenes" / "SCN-lightbox-dossier"
    dst_recipe = root / "scenes" / "SCN-lightbox-dossier"
    shutil.copytree(src_recipe, dst_recipe)

    # 拷贝 STYLE-002@1.0.0 供只读与新建关联测试
    src_style = REPO_ROOT / "styles" / "STYLE-002" / "versions" / "1.0.0"
    dst_style = root / "styles" / "STYLE-002" / "versions" / "1.0.0"
    shutil.copytree(src_style, dst_style)

    # 构造 1 个无 project.json 的 html-director 导演工程
    dir_proj = root / "projects" / "PROJECT-DEMO-DIR"
    (dir_proj / "exports").mkdir(parents=True)
    (dir_proj / "output_video.html").write_text("<title>导演样片测试</title>", encoding="utf-8")
    (dir_proj / "exports" / "v002.mp4").write_bytes(b"0123456789" * 20)
    (dir_proj / "script.txt").write_text("第一句测试旁白\n", encoding="utf-8")
    return root


def _http_req(url: str, *, method: str = "GET", body: bytes | None = None, headers: dict[str, str] | None = None):
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers), exc.read()


def test_safe_resolve_blocks_traversal_and_sensitive_dirs(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    for bad in ("../etc/passwd", "/etc/passwd", "projects/../../secret", ".git/HEAD", ".venv/bin/python", "node_modules/x"):
        with pytest.raises(api.WorkbenchError) as ei:
            api.safe_resolve(root, bad)
        assert ei.value.status == 403

    ok_p = api.safe_resolve(root, "projects/PROJECT-DEMO-DIR/script.txt")
    assert ok_p.is_file()


def test_list_and_create_project_and_script(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    listed = api.list_projects(root)
    assert len(listed) == 1
    assert listed[0]["projectId"] == "PROJECT-DEMO-DIR"
    assert listed[0]["engine"] == "html-director"
    assert listed[0]["exportCount"] == 1

    created = api.create_project(root, {
        "projectId": "PROJECT-NEW-TEST",
        "title": "新建浅色工作台测试片",
        "width": 1920,
        "height": 1080,
        "fps": 30,
        "engine": "hyperframes",
        "timingDriver": "speech",
        "styleRef": "STYLE-002@1.0.0",
        "script": "测试开场第一句。",
        "createStarterStoryboard": True,
    })
    assert created["project"]["projectId"] == "PROJECT-NEW-TEST"
    assert created["project"]["tokensPath"] == "styles/STYLE-002/versions/1.0.0/tokens.json"
    assert "测试开场第一句" in created["script"]
    assert len(created["storyboard"]["scenes"]) == 1

    saved = api.save_script(root, "PROJECT-NEW-TEST", "修改后的脚本内容一共十二个字")
    assert saved["chars"] > 0


def test_storyboard_validation_and_recipe_schema_enforcement(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    api.create_project(root, {"projectId": "PROJECT-SB", "title": "分镜校验测试"})

    valid_sb = {
        "fps": 30,
        "timingDriver": "speech",
        "scenes": [
            {
                "sceneId": "SC01",
                "title": "第一幕",
                "intensity": "high",
                "shots": [
                    {
                        "shotId": "S001",
                        "startFrame": 0,
                        "endFrameExclusive": 120,
                        "recipeRef": "SCN-lightbox-dossier@0.1.0",
                        "params": {
                            "caseCode": "CASE-01",
                            "headline": "穿透核查",
                            "highlightMetric": "120+",
                            "subnote": "全球自动情报交换网络合拢",
                            "holdSec": 2.0,
                        },
                    }
                ],
            }
        ],
    }
    res = api.save_storyboard(root, "PROJECT-SB", valid_sb)
    assert res["ok"] is True

    # 越界帧序 + 缺少配方必填项 + 字符串超 maxLength 必须阻断
    bad_sb = {
        "fps": 30,
        "scenes": [
            {
                "sceneId": "SC01",
                "shots": [
                    {
                        "shotId": "S001",
                        "startFrame": 100,
                        "endFrameExclusive": 50,
                        "recipeRef": "SCN-lightbox-dossier",
                        "params": {"caseCode": "A"},  # 短于 minLength 且缺必填字段
                    }
                ],
            }
        ],
    }
    with pytest.raises(api.WorkbenchError) as ei:
        api.save_storyboard(root, "PROJECT-SB", bad_sb)
    assert ei.value.status == 400
    assert len(ei.value.details) >= 3


def test_feedback_crud_and_agent_prompt(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    out = api.add_feedback(root, "PROJECT-DEMO-DIR", {
        "timeSec": 12.5,
        "fps": 30,
        "sceneId": "SC02",
        "category": "质感",
        "severity": "must",
        "comment": "卡片边缘太亮，压暗并增加发丝线",
    })
    assert out["item"]["id"] == "FB-001"
    assert out["item"]["frame"] == 375
    assert "FB-001" in out["agentPrompt"]
    assert "12.50s" in out["agentPrompt"]

    upd = api.update_feedback(root, "PROJECT-DEMO-DIR", "FB-001", {"status": "resolved"})
    assert upd["item"]["status"] == "resolved"
    assert "无未处理" in upd["agentPrompt"]

    d = api.delete_feedback(root, "PROJECT-DEMO-DIR", "FB-001")
    assert d["items"] == []


def test_http_server_range_upload_and_jobs(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    # 准备一张真实最小 PNG 用于 multipart 上传测试（1x1 像素合法 PNG）
    import base64
    tiny_png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAADUlEQVR4nGP4z8CABwAB/wABuJ4jkgAAAABJRU5ErkJggg=="
    )

    server = workbench.WorkbenchServer(("127.0.0.1", 0), root, REPO_ROOT / "workbench")
    port = server.server_address[1]
    th = threading.Thread(target=server.serve_forever, daemon=True)
    th.start()
    base = f"http://127.0.0.1:{port}"
    try:
        # 1. HTML 首页与 Overview
        st, _, html_bytes = _http_req(f"{base}/")
        assert st == 200
        assert b"AI VIDEO STUDIO" in html_bytes

        st, _, ov_raw = _http_req(f"{base}/api/overview")
        assert st == 200
        assert json.loads(ov_raw)["stats"]["projects"] == 1

        # 2. HTTP Range 206 视频流切片验证
        st, hdrs, part = _http_req(
            f"{base}/files/projects/PROJECT-DEMO-DIR/exports/v002.mp4",
            headers={"Range": "bytes=10-29"},
        )
        assert st == 206
        assert hdrs.get("Content-Range") == "bytes 10-29/200"
        assert part == b"01234567890123456789"

        # 3. 越权路径返回 403
        st, _, _ = _http_req(f"{base}/files/.git/config")
        assert st == 403

        # 4. multipart/form-data 上传素材并经 media_ingest 真实探针入库
        boundary = f"----WB{uuid.uuid4().hex}"
        parts = [
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"assetId\"\r\n\r\nAST-TEST-PNG\r\n".encode(),
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"license\"\r\n\r\ncommercial-ok\r\n".encode(),
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"tags\"\r\n\r\ndarkroom,macro\r\n".encode(),
            (
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"sample.png\"\r\n"
                f"Content-Type: image/png\r\n\r\n"
            ).encode() + tiny_png + f"\r\n--{boundary}--\r\n".encode(),
        ]
        body = b"".join(parts)
        st, _, up_raw = _http_req(
            f"{base}/api/media/upload",
            method="POST",
            body=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        assert st == 201, up_raw.decode("utf-8", errors="ignore")
        up_json = json.loads(up_raw)
        assert up_json["asset"]["id"] == "AST-TEST-PNG"
        assert (root / "media" / "footage" / "AST-TEST-PNG.meta.json").is_file()

        st, _, media_raw = _http_req(f"{base}/api/media?q=AST-TEST")
        assert st == 200
        assert json.loads(media_raw)["count"] == 1

        # 5. 非法任务动作拦截 + 合法静态审核页导出
        st, _, _ = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({"action": "rm_rf"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 400

        st, _, job_raw = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({"action": "export_static_review", "projectId": "PROJECT-DEMO-DIR"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200
        job_data = json.loads(job_raw)
        assert job_data["job"]["status"] == "done"
        assert (root / "projects" / "PROJECT-DEMO-DIR" / "review" / "index.html").is_file()
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()
