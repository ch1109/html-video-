#!/usr/bin/env python3
"""本地创作工作台端到端与安全隔离测试（S4）。

所有写入测试均在 tmp_path 沙箱根目录内运行，绝不修改真实仓内 media/catalog.json 或 projects/。
"""
from __future__ import annotations

import hashlib
import json
import shutil
import struct
import threading
import urllib.error
import urllib.request
import uuid
import wave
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



def test_list_projects_approved_version_and_deliverable_srt(tmp_path: Path):
    """S15 自测：首页写「验收的是第几版」要用项目的批准版本；下载面板单列打包时生成的字幕文件。"""
    root = _build_isolated_workspace(tmp_path)
    proj = root / "projects" / "PROJECT-APPROVED"
    (proj / "exports").mkdir(parents=True)
    (proj / "exports" / "v004.mp4").write_bytes(b"0" * 64)
    (proj / "project.json").write_text(json.dumps({
        "projectId": "PROJECT-APPROVED", "title": "验收版本号", "status": "approved", "engine": "hyperframes",
        "exports": [{"version": "v004", "path": "exports/v004.mp4"}],
        "approval": {"version": "v004", "approvedBy": "user"},
    }, ensure_ascii=False), encoding="utf-8")
    rows = {r["projectId"]: r for r in api.list_projects(root)}
    assert rows["PROJECT-APPROVED"]["approvedVersion"] == "v004"
    assert rows["PROJECT-DEMO-DIR"]["approvedVersion"] is None

    deliv = proj / "deliverables" / "v004"
    (deliv / "01-video").mkdir(parents=True)
    (deliv / "delivery-manifest.json").write_text(json.dumps({"version": "v004", "subtitles": "written"}), encoding="utf-8")
    (deliv / "01-video" / "v004.srt").write_text("1\n00:00:00,000 --> 00:00:01,000\n测试\n", encoding="utf-8")
    rows = api._collect_deliverables(root, proj)
    assert rows[0]["srtUrl"] == "/files/projects/PROJECT-APPROVED/deliverables/v004/01-video/v004.srt"
    assert rows[0]["subtitles"] == "written"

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
    assert upd["item"]["status"] == "verified"  # S6-W1：历史 resolved 统一映射为 verified
    assert upd["item"]["history"][-1]["by"] == "user"
    assert "没有待处理" in upd["agentPrompt"]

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
        assert "视频工作台".encode() in html_bytes  # S15：品牌改为大白话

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


def _make_wav_bytes(sec: float = 0.5, sr: int = 48000) -> bytes:
    import io
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = int(sec * sr)
        wf.writeframes(struct.pack("<" + "h" * (frames * 2), *([0] * (frames * 2))))
    return buf.getvalue()


def test_p0_p1_p2_extensions(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    proj_dir = root / "projects" / "PROJECT-DEMO-DIR"
    (proj_dir / "checks").mkdir(parents=True, exist_ok=True)
    (proj_dir / "checks" / "review-report.md").write_text("# 独立复核\n结论：通过", encoding="utf-8")
    (proj_dir / "runs").mkdir(parents=True, exist_ok=True)
    (proj_dir / "runs" / "RUN-01.json").write_text(json.dumps({
        "runId": "RUN-01", "tool": "check_output", "status": "pass", "metrics": {"durationMs": 120}
    }), encoding="utf-8")

    # P0: reviewReports 与 runSummary
    detail = api.get_project_detail(root, "PROJECT-DEMO-DIR")
    assert len(detail["reviewReports"]) == 1
    assert "独立复核" in detail["reviewReports"][0]["content"]
    assert detail["runSummary"]["runCount"] == 1
    assert detail["runSummary"]["totalDurationMs"] == 120

    # P2: 中文同义词检索
    (root / "media" / "catalog.json").write_text(json.dumps({
        "assets": [
            {
                "id": "AST-DARKROOM-01",
                "type": "video",
                "path": "media/footage/x.mp4",
                "license": "commercial-ok",
                "tags": ["obsidian", "macro"],
                "notes": "macro darkroom test",
            }
        ]
    }), encoding="utf-8")
    res_q = api.list_media(root, query="暗房")
    assert res_q["count"] == 1
    assert "darkroom" in res_q["expandedTerms"]

    # P2: 候选风格创建 + 锁定 STYLE-002 不可覆盖（需带仓内字体供 compile_tokens.build 使用）
    fonts_dir = root / "media" / "fonts"
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Regular.otf", fonts_dir / "NotoSansSC-Regular.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Black.otf", fonts_dir / "NotoSansSC-Black.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "fonts.json", fonts_dir / "fonts.json")

    with pytest.raises(api.WorkbenchError) as ei:
        api.create_style_candidate(root, {"styleId": "STYLE-002", "version": "0.1.0"})
    assert ei.value.status == 409

    created_style = api.create_style_candidate(root, {
        "styleId": "STYLE-003",
        "version": "0.1.0",
        "note": "S5 浅纸新风格",
        "width": 1920,
        "height": 1080,
    })
    assert created_style["style"]["ref"] == "STYLE-003@0.1.0"
    assert (root / "styles" / "STYLE-003" / "candidates" / "0.1.0" / "tokens.css").is_file()

    # P1: HTTP 上传项目真实配音 + /api/benchmark
    server = workbench.WorkbenchServer(("127.0.0.1", 0), root, REPO_ROOT / "workbench")
    port = server.server_address[1]
    th = threading.Thread(target=server.serve_forever, daemon=True)
    th.start()
    base = f"http://127.0.0.1:{port}"
    try:
        st, _, bm_raw = _http_req(f"{base}/api/benchmark")
        assert st == 200
        assert json.loads(bm_raw)["summary"]["projectCount"] == 1

        wav_bytes = _make_wav_bytes(0.4)
        boundary = f"----AUDIO{uuid.uuid4().hex}"
        body = (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"voice.wav\"\r\n"
            f"Content-Type: audio/wav\r\n\r\n"
        ).encode() + wav_bytes + f"\r\n--{boundary}--\r\n".encode()
        st, _, au_raw = _http_req(
            f"{base}/api/projects/PROJECT-DEMO-DIR/audio",
            method="POST",
            body=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        assert st == 201, au_raw.decode("utf-8", errors="ignore")
        au_json = json.loads(au_raw)
        assert au_json["meta"]["mediaType"] == "audio"
        assert (proj_dir / "inputs" / "voice.wav").is_file()

        # PRD §14.1 批注归因字段落盘
        fb_out = api.add_feedback(root, "PROJECT-DEMO-DIR", {
            "timeSec": 1.0,
            "attribution": "recipe",
            "comment": "配方字距微调",
        })
        assert fb_out["item"]["attribution"] == "recipe"
        assert "recipe" in fb_out["agentPrompt"]

        # AT-11 / AT-30 / asset_acquire HTTP 端点
        shutil.copytree(REPO_ROOT / "styles/STYLE-001/candidates/0.1.0", root / "styles/STYLE-001/candidates/0.1.0")
        st, _, compat_raw = _http_req(
            f"{base}/api/promote/compat",
            method="POST",
            body=json.dumps({"recipeId": "SCN-lightbox-dossier", "targetStyle": "STYLE-001@0.1.0"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200
        assert json.loads(compat_raw)["metrics"]["verdict"] == "rejected"

        st, _, mix_raw = _http_req(
            f"{base}/api/promote/mix",
            method="POST",
            body=json.dumps({"primaryStyle": "STYLE-002@1.0.0", "borrowStyle": "STYLE-003@0.1.0", "aspect": "color"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200
        assert json.loads(mix_raw)["metrics"]["verdict"] == "conflict"

        st, _, prov_raw = _http_req(f"{base}/api/acquire/providers")
        assert st == 200
        prov_map = {p["provider"]: p["state"] for p in json.loads(prov_raw)["providers"]}
        assert prov_map["local"] == "ready"
        assert prov_map["image-generation"] == "blocked"
        assert prov_map["video-generation"] == "blocked"

        st, _, tri_raw = _http_req(f"{base}/api/promote/triage")
        assert st == 200
        tri_obj = json.loads(tri_raw)
        assert "counts" in tri_obj and "recipe" in tri_obj["counts"]

        # 安全加固：CSRF 跨站 Origin / 非 JSON Content-Type / 隐藏路径 / 路径穿越写拦截
        st, _, _ = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({"action": "sync_registry"}).encode(),
            headers={"Content-Type": "application/json", "Origin": "https://evil.example"},
        )
        assert st == 403

        st, _, _ = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({"action": "sync_registry"}).encode(),
            headers={"Content-Type": "text/plain"},
        )
        assert st == 415

        for hidden in (".env", ".env.local", ".workbench/jobs/x.json", ".claude/PROJECT.md"):
            st, _, _ = _http_req(f"{base}/files/{hidden}")
            assert st == 403

        st, _, _ = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({
                "action": "draft_scene_preview",
                "projectId": "PROJECT-DEMO-DIR",
                "params": {"sceneId": "../../evil"},
            }).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 400
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()


def test_storyboard_save_to_assemble_and_voice_priority_and_approve(tmp_path: Path):
    """覆盖 P0-1(分镜保存→assemble装配)、P0-3(真实配音优先于voice-tts与approve门禁)。"""
    from tools import assemble

    root = _build_isolated_workspace(tmp_path)
    fonts_dir = root / "media" / "fonts"
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Regular.otf", fonts_dir / "NotoSansSC-Regular.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Black.otf", fonts_dir / "NotoSansSC-Black.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "fonts.json", fonts_dir / "fonts.json")

    created = api.create_project(root, {
        "projectId": "PROJECT-WB-E2E",
        "title": "工作台闭环集成",
        "width": 1080,
        "height": 1920,
        "fps": 30,
        "engine": "hyperframes",
        "timingDriver": "visual",
        "audioPolicy": "none",
        "styleRef": "STYLE-002@1.0.0",
        "createStarterStoryboard": False,
    })
    assert created["project"]["delivery"]["audio"] == "none"

    # 先造占位音，再上传真实配音：真实配音必须优先
    proj_dir = root / "projects" / "PROJECT-WB-E2E"
    (proj_dir / "inputs" / "voice-tts.wav").write_bytes(_make_wav_bytes(0.3))
    api.upload_project_audio(root, "PROJECT-WB-E2E", filename="real.wav", data=_make_wav_bytes(0.5))
    detail = api.get_project_detail(root, "PROJECT-WB-E2E")
    assert detail["audioInput"]["name"] == "voice.wav"
    assert detail["audioInput"]["source"] == "uploaded"

    # Scene 级配方绑定与参数校验落盘，然后运行 assemble_project 生成非空配方与参数
    sb = {
        "fps": 30,
        "timingDriver": "visual",
        "scenes": [{
            "sceneId": "SC01",
            "title": "暗房档案",
            "intensity": "high",
            "recipeRef": "SCN-lightbox-dossier@0.1.0",
            "params": {
                "caseCode": "CASE-88",
                "headline": "穿透审计闭环",
                "highlightMetric": "100%",
                "subnote": "工作台 Scene 级配方装配实测",
                "holdSec": 1.5,
            },
            "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 120, "displayMode": "evidence"}],
        }],
    }
    assert api.save_storyboard(root, "PROJECT-WB-E2E", sb)["ok"] is True
    ares = assemble.assemble_project(proj_dir, root=root)
    assert ares.final_status() in ("pass", "needs-review"), ares.issues
    sc01_html = (proj_dir / "composition/compositions/SC01.html").read_text(encoding="utf-8")
    sc01_params = (proj_dir / "composition/params/SC01.js").read_text(encoding="utf-8")
    assert "scn-ld" in sc01_html
    assert "穿透审计闭环" in sc01_params
    assert (proj_dir / "composition/tokens.css").is_file()

    # 未进入 awaiting_review 时 approve 必须被拒绝
    with pytest.raises(api.WorkbenchError) as ei:
        api.approve_project(root, "PROJECT-WB-E2E")
    assert ei.value.status == 409

    # 补齐 awaiting_review 所需门禁产物后再 approve
    (proj_dir / "exports").mkdir(parents=True, exist_ok=True)
    (proj_dir / "exports" / "v001.mp4").write_bytes(b"mp4bytes")
    (proj_dir / "checks").mkdir(parents=True, exist_ok=True)
    sha = hashlib.sha256(b"mp4bytes").hexdigest()
    (proj_dir / "checks" / "output.json").write_text(json.dumps({"status": "pass", "metrics": {"sha256": sha}}), encoding="utf-8")
    (proj_dir / "previews").mkdir(parents=True, exist_ok=True)
    (proj_dir / "previews" / "contact-sheet.png").write_bytes(b"png")
    pj = json.loads((proj_dir / "project.json").read_text(encoding="utf-8"))
    pj["status"] = "awaiting_review"
    pj["exports"] = [{"version": "v001", "path": "exports/v001.mp4", "sha256": sha}]
    (proj_dir / "project.json").write_text(json.dumps(pj, ensure_ascii=False, indent=2), encoding="utf-8")

    ap = api.approve_project(root, "PROJECT-WB-E2E", approved_by="tester", human_review=True, note="验收签收", version="v001")
    assert ap["ok"] is True
    assert ap["project"]["status"] == "approved"
    assert ap["project"]["approval"]["approvedBy"] == "tester"


def test_promote_style_http_and_immutable_guard(tmp_path: Path):
    root = _build_isolated_workspace(tmp_path)
    (root / "registry").mkdir(parents=True, exist_ok=True)
    # 通过工作台接口新建 1 个无外部证据依赖的候选风格
    api.create_style_candidate(root, {
        "styleId": "STYLE-TEST-W3",
        "version": "0.1.0",
        "note": "W3 晋升实测候选",
        "width": 1080,
        "height": 1920,
    })

    server = workbench.WorkbenchServer(("127.0.0.1", 0), root, REPO_ROOT / "workbench")
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        # 1. 未勾选 confirmLock 必须被 400 CONFIRM_LOCK_REQUIRED 拒绝
        st, _, raw = _http_req(
            f"{base}/api/styles/promote",
            method="POST",
            body=json.dumps({
                "styleId": "STYLE-TEST-W3",
                "fromCandidate": "0.1.0",
                "toVersion": "1.0.0",
                "approver": "reviewer",
                "confirmLock": False,
            }).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 400
        assert json.loads(raw)["code"] == "CONFIRM_LOCK_REQUIRED"

        # 2. 确认锁定并晋升为 L5 1.0.0
        st2, _, raw2 = _http_req(
            f"{base}/api/styles/promote",
            method="POST",
            body=json.dumps({
                "styleId": "STYLE-TEST-W3",
                "fromCandidate": "0.1.0",
                "toVersion": "1.0.0",
                "approver": "reviewer",
                "reason": "E2E 审核通过",
                "confirmLock": True,
            }).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st2 == 201, raw2.decode("utf-8", errors="ignore")
        res2 = json.loads(raw2)
        promoted = [s for s in res2["styles"] if s["ref"] == "STYLE-TEST-W3@1.0.0"]
        assert len(promoted) == 1 and promoted[0]["locked"] is True

        # 3. 同一正式版本不可原地覆写（409 IMMUTABLE_VERSION_EXISTS）
        st3, _, raw3 = _http_req(
            f"{base}/api/styles/promote",
            method="POST",
            body=json.dumps({
                "styleId": "STYLE-TEST-W3",
                "fromCandidate": "0.1.0",
                "toVersion": "1.0.0",
                "approver": "reviewer",
                "confirmLock": True,
            }).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st3 == 409
        assert json.loads(raw3)["code"] == "IMMUTABLE_VERSION_EXISTS"
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()


def test_w2_w4_http_endpoints_and_security(tmp_path: Path):
    """覆盖 S6-W2/W4 全部新 HTTP 路由、list_projects 升级字段、jobs first_cut 与 CSRF 拦截。"""
    import sys
    import time

    root = _build_isolated_workspace(tmp_path)
    fonts_dir = root / "media" / "fonts"
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Regular.otf", fonts_dir / "NotoSansSC-Regular.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "NotoSansSC-Black.otf", fonts_dir / "NotoSansSC-Black.otf")
    shutil.copy2(REPO_ROOT / "media" / "fonts" / "fonts.json", fonts_dir / "fonts.json")

    api.create_project(root, {
        "projectId": "PROJECT-W2W4",
        "title": "首版与账本集成测试",
        "width": 1080,
        "height": 1920,
        "fps": 30,
        "engine": "hyperframes",
        "timingDriver": "speech",
        "styleRef": "STYLE-002@1.0.0",
        "script": "第一幕：为什么合规系统需要自动编排。\n\n第二幕：三步实现脚本到首版可审片交付。",
        "createStarterStoryboard": False,
    })

    # 在隔离工作区写入最小 studio.py stub 供 /api/jobs action="first_cut" 子进程验证透传参数
    (root / "tools").mkdir(parents=True, exist_ok=True)
    stub_studio = root / "tools" / "studio.py"
    stub_studio.write_text(
        "import json, sys\nfrom pathlib import Path\n"
        "Path(sys.argv[sys.argv.index('--project') + 1], 'runs').mkdir(exist_ok=True)\n"
        "Path(sys.argv[sys.argv.index('--project') + 1], 'runs', 'last-cli.json').write_text(json.dumps(sys.argv[1:]), encoding='utf-8')\n"
        "print(json.dumps({'ok': True, 'argv': sys.argv[1:]}))\n",
        encoding="utf-8",
    )

    # 验证 _build_cli 对 first_cut 的白名单与参数校验
    jm_check = api.JobManager(root)
    cmd = jm_check._build_cli("first_cut", "PROJECT-W2W4", {
        "autoTts": True,
        "autoDraft": True,
        "overwriteStoryboard": True,
        "alignEngine": "whisperx",
        "stopAfter": "check",
        "changes": "测试首版",
    })
    assert "first-cut" in cmd
    for flag in ("--auto-tts", "--auto-draft", "--overwrite-storyboard", "--align-engine", "whisperx", "--stop-after", "check", "--changes", "测试首版"):
        assert flag in cmd
    for bad_params in ({"alignEngine": "evil"}, {"stopAfter": "rm"}, {"autoTts": "yes"}):
        with pytest.raises(api.WorkbenchError) as ei:
            jm_check._build_cli("first_cut", "PROJECT-W2W4", bad_params)
        assert ei.value.code == "INVALID_PARAM"

    server = workbench.WorkbenchServer(("127.0.0.1", 0), root, REPO_ROOT / "workbench")
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        # 1. GET /api/projects/<id>/pipeline
        st, _, raw = _http_req(f"{base}/api/projects/PROJECT-W2W4/pipeline")
        assert st == 200
        pipe = json.loads(raw)
        assert pipe["projectId"] == "PROJECT-W2W4"
        assert len(pipe["steps"]) == 7
        assert pipe["readyForFirstCut"] is True

        # 2. POST /api/projects/<id>/draft-storyboard（首次 200 -> 冲突 409 -> overwrite=true 200）
        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/draft-storyboard",
            method="POST",
            body=json.dumps({"maxScenes": 4}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200, raw.decode("utf-8", errors="ignore")
        drafted = json.loads(raw)
        assert drafted["written"] is True and drafted["sceneCount"] == 2

        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/draft-storyboard",
            method="POST",
            body=json.dumps({}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 409
        assert json.loads(raw)["code"] == "STORYBOARD_EXISTS"

        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/draft-storyboard",
            method="POST",
            body=json.dumps({"overwrite": True}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200

        # 3. POST /api/projects/<id>/clone（201 + 409 重名 + 400 非法 ID）
        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/clone",
            method="POST",
            body=json.dumps({"newProjectId": "PROJECT-W2W4-COPY", "title": "克隆副本", "includeAssets": False}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 201, raw.decode("utf-8", errors="ignore")
        cloned = json.loads(raw)
        assert cloned["projectId"] == "PROJECT-W2W4-COPY"
        assert cloned["clonedFrom"] == "PROJECT-W2W4"
        assert cloned["project"]["exports"] == []

        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/clone",
            method="POST",
            body=json.dumps({"newProjectId": "PROJECT-W2W4-COPY"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 409
        assert json.loads(raw)["code"] == "PROJECT_EXISTS"

        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4/clone",
            method="POST",
            body=json.dumps({"newProjectId": "../evil"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 400
        assert json.loads(raw)["code"] == "INVALID_ID"

        # 4. PATCH /api/projects/<id>/meta（200 归档/标签 + 400 FIELD_FORBIDDEN 拦截改 status）
        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4-COPY/meta",
            method="PATCH",
            body=json.dumps({"archived": True, "tags": ["S6", "演示"], "notes": "归档备注", "title": "新副本标题"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 200, raw.decode("utf-8", errors="ignore")
        meta_res = json.loads(raw)
        assert meta_res["project"]["archived"] is True
        assert meta_res["project"]["tags"] == ["S6", "演示"]

        st, _, raw = _http_req(
            f"{base}/api/projects/PROJECT-W2W4-COPY/meta",
            method="PATCH",
            body=json.dumps({"status": "approved"}).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 400
        assert json.loads(raw)["code"] == "FIELD_FORBIDDEN"

        # 验证 list_projects 补齐字段
        st, _, raw = _http_req(f"{base}/api/projects")
        assert st == 200
        by_id = {p["projectId"]: p for p in json.loads(raw)["projects"]}
        assert by_id["PROJECT-W2W4-COPY"]["archived"] is True
        assert by_id["PROJECT-W2W4-COPY"]["tags"] == ["S6", "演示"]
        assert by_id["PROJECT-W2W4-COPY"]["notes"] == "归档备注"
        assert by_id["PROJECT-W2W4-COPY"]["updatedAt"]

        # 5. POST /api/jobs action="first_cut"
        st, _, raw = _http_req(
            f"{base}/api/jobs",
            method="POST",
            body=json.dumps({
                "action": "first_cut",
                "projectId": "PROJECT-W2W4",
                "params": {"autoTts": True, "stopAfter": "plan"},
            }).encode(),
            headers={"Content-Type": "application/json"},
        )
        assert st == 202
        fc_job = json.loads(raw)["job"]
        deadline = time.monotonic() + 10.0
        while time.monotonic() < deadline:
            cur = server.job_manager.get_job(fc_job["id"])
            if cur["status"] != "running":
                fc_job = cur
                break
            time.sleep(0.05)
        assert fc_job["status"] == "done", fc_job.get("logs")
        cli_args = json.loads((root / "projects" / "PROJECT-W2W4" / "runs" / "last-cli.json").read_text(encoding="utf-8"))
        assert cli_args[0] == "first-cut" and "--auto-tts" in cli_args and "--stop-after" in cli_args

        # 7. GET /api/ledger（200 聚合校验）
        st, _, raw = _http_req(f"{base}/api/ledger")
        assert st == 200
        ledger = json.loads(raw)
        assert ledger["summary"]["totalProjects"] == 2
        assert ledger["summary"]["archivedProjects"] == 1
        assert ledger["summary"]["totalRevisions"] == 0  # ADR-013：工作台不再拉起 Agent，账本只统计历史记录
        assert ledger["summary"]["jobsTotal"] >= 1

        # 8. 新写路由 CSRF 拦截（跨站 Origin 返回 403）
        for route, mtd in (
            ("/api/projects/PROJECT-W2W4/draft-storyboard", "POST"),
            ("/api/projects/PROJECT-W2W4/clone", "POST"),
            ("/api/projects/PROJECT-W2W4/meta", "PATCH"),
            ("/api/jobs", "POST"),
        ):
            st, _, raw = _http_req(
                f"{base}{route}",
                method=mtd,
                body=b"{}",
                headers={"Content-Type": "application/json", "Origin": "https://evil.example"},
            )
            assert st == 403, f"{mtd} {route} 未拦截跨站 Origin"
            assert json.loads(raw)["code"] == "CSRF_ORIGIN_FORBIDDEN"
    finally:
        server.job_manager.shutdown()
        server.shutdown()
        server.server_close()


# ---------------------------------------------------------------- S6-W3b R2：批准绑定到具体版本

def _w3b_ws(tmp_path: Path, **kw):
    from tests.w3b_fixture import make_review_project
    root = tmp_path / "ws"
    proj = make_review_project(root, "PROJECT-W3B", **kw)
    return root, proj


def _approve_err(root, **kw):
    with pytest.raises(api.WorkbenchError) as ei:
        api.approve_project(root, "PROJECT-W3B", **kw)
    return ei.value


def test_approve_requires_version_latest_and_matching_video(tmp_path: Path):
    root, proj = _w3b_ws(tmp_path)
    assert _approve_err(root).code == "APPROVE_VERSION_REQUIRED"
    e = _approve_err(root, version="v000")
    assert (e.code, e.status) == ("APPROVE_NOT_LATEST", 409)
    (proj / "exports" / "v001.mp4").write_bytes(b"tampered")
    assert _approve_err(root, version="v001").code == "APPROVE_VIDEO_MISMATCH"
    assert json.loads((proj / "project.json").read_text(encoding="utf-8"))["status"] == "awaiting_review"


def test_approve_rejects_stale_check_and_unacknowledged_items(tmp_path: Path):
    root, proj = _w3b_ws(tmp_path, first_frame="needs-review")
    (proj / "composition" / "index.html").write_text("<html>检查后又改了</html>", encoding="utf-8")
    assert _approve_err(root, version="v001").code == "APPROVE_STALE_CHECK"

    root2, proj2 = _w3b_ws(tmp_path / "b", first_frame="needs-review")
    e = _approve_err(root2, version="v001")
    assert e.code == "APPROVE_NOT_ACKNOWLEDGED" and "首帧" in e.message
    assert e.details == ["output.json:first-frame"]

    root3, _ = _w3b_ws(tmp_path / "c", fail="spec")
    assert _approve_err(root3, version="v001", acknowledged=[]).code == "APPROVE_BLOCKED"


def test_approve_success_records_version_sha_and_acknowledged(tmp_path: Path):
    root, proj = _w3b_ws(tmp_path, first_frame="needs-review")
    out = api.approve_project(root, "PROJECT-W3B", approved_by="tester", human_review=True, version="v001",
                              acknowledged=["output.json:first-frame"])
    pj = out["project"]
    apv = pj["approval"]
    assert pj["status"] == "approved"
    assert apv["version"] == "v001" and apv["sha256"] == pj["exports"][0]["sha256"]
    assert apv["outputCheck"] == "review" and apv["acknowledged"] == ["output.json:first-frame"]
    assert apv["via"] == "workbench" and pj["exports"][0]["reviewStatus"] == "approved"
    assert out["detail"]["qc"]["verdict"] == "review"


def test_set_cover_api_validates_and_records(tmp_path: Path):
    from tests.media import make_video
    v = make_video(tmp_path / "src.mp4", seconds=1.0, audio=None)
    root, proj = _w3b_ws(tmp_path, video=v)
    out = api.set_project_cover(root, "PROJECT-W3B", {"version": "v001", "frame": 12.0})
    assert out["cover"]["frame"] == 12 and out["cover"]["url"].endswith("/review/covers/v001-f12.png")
    assert (out["cover"]["width"], out["cover"]["height"]) == (270, 480)
    assert api.get_project_detail(root, "PROJECT-W3B")["cover"]["version"] == "v001"
    for body, code in (({"version": "v009", "frame": 1}, "EXPORT_NOT_FOUND"),
                       ({"version": "v001", "frame": 999}, "INVALID_FRAME"),
                       ({"version": "v001", "frame": "3"}, "INVALID_FRAME"),
                       ({"version": "../x", "frame": 1}, "INVALID_VERSION")):
        with pytest.raises(api.WorkbenchError) as ei:
            api.set_project_cover(root, "PROJECT-W3B", body)
        assert ei.value.code == code


def test_independent_or_explicit_human_review(tmp_path):
    root, proj = _w3b_ws(tmp_path)
    assert _approve_err(root, version='v001').code == 'APPROVE_REVIEW_REQUIRED'
    path = proj / 'review/v001.independent.json'
    path.parent.mkdir(exist_ok=True)
    report = dict(version='v001',videoSha256='old',reviewer='fixture',conclusion='checked',status='pass')
    path.write_text(json.dumps(report))
    assert _approve_err(root, version='v001').code == 'APPROVE_REVIEW_REQUIRED'
    report['videoSha256'] = json.loads((proj/'project.json').read_text())['exports'][0]['sha256']
    path.write_text(json.dumps(report))
    assert api.approve_project(root,'PROJECT-W3B',version='v001')['project']['approval']['reviewEvidence']['kind']=='independent'
