"""S6-W2「从脚本到首版」核心引擎与 AT-10 CLI 隔离沙箱单元测试。"""
from __future__ import annotations

import ast
import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import pytest

from tests.media import make_video
from tools import _recipe, assemble, first_cut, promote, studio, workbench_api
from tools._contract import Check, Result

REPO_ROOT = Path(__file__).resolve().parent.parent
VENV_PY = sys.executable


def _make_wav(path: Path, *, seconds: float = 4.0, sample_rate: int = 48000) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    frames = int(seconds * sample_rate)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00\x00\x00" * frames)
    return path


def _make_sandbox(tmp_path: Path, *, with_repo_assets: bool = True) -> Path:
    """在 tmp_path 创建隔离沙箱工作区；只读软链 scenes/media，复制 styles 避免 tokens_path 路径穿越拦截。"""
    ws = tmp_path / "ws"
    (ws / "projects").mkdir(parents=True)
    if with_repo_assets:
        for folder in ("scenes", "media"):
            src = REPO_ROOT / folder
            if src.exists():
                (ws / folder).symlink_to(src)
        styles_src = REPO_ROOT / "styles"
        if styles_src.exists():
            shutil.copytree(styles_src, ws / "styles")
    return ws


def _fake_timestamps(script_text: str, *, fps: int = 30, dur_sec: float = 6.0) -> dict:
    """构造与 align_audio 输出同构的逐字时间戳。"""
    chars = [ch for ch in script_text if not ch.isspace() and ch not in "，。！？!?；;、：:\n"]
    n = max(1, len(chars))
    step = dur_sec / n
    tokens = []
    for idx, ch in enumerate(chars):
        s = idx * step
        e = (idx + 1) * step
        sf = int(s * fps)
        ef = max(sf + 1, int(-(-e * fps // 1)))
        tokens.append({
            "text": ch,
            "punct": "",
            "lead": "",
            "start": round(s, 4),
            "end": round(e, 4),
            "source": "aligned",
            "startFrame": sf,
            "endFrameExclusive": ef,
        })
    return {
        "engine": "funasr",
        "model": "funasr/fa-zh",
        "fps": float(fps),
        "audioDurationSec": dur_sec,
        "tokens": tokens,
        "sentences": [{"text": script_text, "tokenRange": [0, len(tokens)], "startFrame": 0, "endFrameExclusive": tokens[-1]["endFrameExclusive"]}],
        "diffs": [],
        "coverage": 1.0,
    }


def test_first_cut_module_has_no_workbench_dependency():
    """AT-10：tools/first_cut.py 严禁导入 workbench 或 workbench_api。"""
    tree = ast.parse((REPO_ROOT / "tools" / "first_cut.py").read_text(encoding="utf-8"))
    imported: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imported.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            imported.add(mod)
            for alias in node.names:
                imported.add(f"{mod}.{alias.name}" if mod else alias.name)
    for name in imported:
        assert "workbench" not in name, f"禁止依赖工作台模块：{name}"


def test_pipeline_status_steps_audio_priority_and_optional(tmp_path: Path):
    ws = _make_sandbox(tmp_path, with_repo_assets=False)

    with pytest.raises(first_cut.FirstCutError) as exc_nf:
        first_cut.get_project_pipeline_status(ws, "MISSING-PROJ")
    assert exc_nf.value.code == "PROJECT_NOT_FOUND" and exc_nf.value.status == 404

    with pytest.raises(first_cut.FirstCutError) as exc_bad:
        first_cut.get_project_pipeline_status(ws, "../evil")
    assert exc_bad.value.code == "INVALID_ID" and exc_bad.value.status == 400

    # 1. 口播项目空工程
    proj = ws / "projects" / "P-SPEECH"
    studio.init_project(proj, title="口播测试", timing_driver="speech", audio="required")
    st0 = first_cut.get_project_pipeline_status(ws, "P-SPEECH")
    assert [s["key"] for s in st0["steps"]] == ["script", "audio", "align", "storyboard", "assemble", "check", "render"]
    assert st0["readyForFirstCut"] is False
    assert st0["nextAction"] == "write_script"
    assert st0["steps"][0]["state"] == "pending"

    # 2. 写入脚本与占位 TTS
    (proj / "inputs" / "script.txt").write_text("第一幕重点解析合规边界。\n第二幕展示落地方案。", encoding="utf-8")
    (proj / "inputs" / "voice-tts.wav").write_bytes(b"RIFFtts")
    st1 = first_cut.get_project_pipeline_status(ws, "P-SPEECH")
    assert st1["readyForFirstCut"] is True
    assert st1["steps"][0]["state"] == "done"
    assert st1["steps"][1]["state"] == "done"
    assert "voice-tts.wav" in st1["steps"][1]["detail"]
    assert st1["nextAction"] == "align_audio"

    # 3. 上传真实 voice.mp3 后优先级高于 voice-tts.wav
    (proj / "inputs" / "voice.mp3").write_bytes(b"ID3real")
    st2 = first_cut.get_project_pipeline_status(ws, "P-SPEECH")
    assert "voice.mp3" in st2["steps"][1]["detail"]
    assert "真实配音" in st2["steps"][1]["detail"]

    # 4. 非口播或 audio=none 时 audio/align 标记为 optional
    proj_silent = ws / "projects" / "P-SILENT"
    studio.init_project(proj_silent, title="纯视觉节奏片", timing_driver="silent", audio="none")
    st_silent = first_cut.get_project_pipeline_status(ws, "P-SILENT")
    steps_by_key = {s["key"]: s for s in st_silent["steps"]}
    assert steps_by_key["audio"]["state"] == "optional"
    assert steps_by_key["align"]["state"] == "optional"
    assert st_silent["readyForFirstCut"] is True


def test_draft_storyboard_splitting_timestamps_and_recipe_compat(tmp_path: Path):
    ws = _make_sandbox(tmp_path, with_repo_assets=True)

    # 1. STYLE-001 9:16 + 单段多句拆分 + 时间戳切分
    p1 = ws / "projects" / "P-DRAFT-1"
    studio.init_project(
        p1,
        title="跨境穿透合规",
        style_ref="STYLE-001@0.1.0",
        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json",
        width=1080,
        height=1920,
        fps=30,
    )
    script = "很多企业以为海外注册就能规避审查！其实穿透规则已经覆盖多层离岸架构？核心要求只有两点：真实研发与股权透明。请务必提前完成尽调档案。"
    (p1 / "inputs" / "script.txt").write_text(script, encoding="utf-8")
    ts = _fake_timestamps(script, fps=30, dur_sec=10.0)
    (p1 / "plan" / "audio-timestamps.json").write_text(json.dumps(ts, ensure_ascii=False, indent=2), encoding="utf-8")

    res = first_cut.draft_storyboard_from_script(ws, "P-DRAFT-1", max_scenes=3, prefer_recipes=["SCN-keyword-label"])
    assert res["ok"] is True and res["written"] is True
    assert res["usedAudioTimestamps"] is True
    assert res["sceneCount"] == 3 and res["shotCount"] == 3
    assert res["totalFrames"] == 300

    sb = res["storyboard"]
    assert sb["scenes"][0]["recipeRef"].startswith("SCN-keyword-label@")
    # 校验全部场景均为 Scene 级绑定，Shot 级绝无 recipeRef/params，且全过兼容性与参数校验
    prev_end = 0
    for sc in sb["scenes"]:
        assert "recipeRef" in sc and "params" in sc
        rid = sc["recipeRef"].split("@")[0]
        compat = promote.check_recipe_compatibility(ws, rid, "STYLE-001@0.1.0")
        assert not any(i["code"] == "STYLE_INCOMPATIBLE_VARS" for i in compat.issues)
        mf = json.loads((ws / "scenes" / rid / "manifest.json").read_text(encoding="utf-8"))
        assert _recipe.validate_params(sc["params"], mf["paramsSchema"]) == []
        for sh in sc["shots"]:
            assert "recipeRef" not in sh and "params" not in sh
            assert sh["startFrame"] == prev_end
            assert sh["endFrameExclusive"] > sh["startFrame"]
            prev_end = sh["endFrameExclusive"]
    assert prev_end == 300

    # 与 workbench_api / emit_timing 校验 100% 对齐
    assert workbench_api.validate_storyboard_payload(ws, sb) == []
    plan_res = studio.plan_project(p1, rebase=True)
    assert plan_res.final_status() in ("pass", "needs-review"), plan_res.issues
    assert (p1 / "composition" / "timing.js").is_file()

    # 2. 已存在分镜默认报 409 STORYBOARD_EXISTS；dry-run (write=False) 与 overwrite=True 放行
    with pytest.raises(first_cut.FirstCutError) as exc_exists:
        first_cut.draft_storyboard_from_script(ws, "P-DRAFT-1")
    assert exc_exists.value.code == "STORYBOARD_EXISTS" and exc_exists.value.status == 409

    dry = first_cut.draft_storyboard_from_script(ws, "P-DRAFT-1", write=False)
    assert dry["written"] is False

    # 3. 极端短文本与超长文本安全截断/回退，不得触发 minLength/maxLength 错误
    (p1 / "inputs" / "script.txt").write_text("A\n\n" + "长" * 200, encoding="utf-8")
    (p1 / "plan" / "audio-timestamps.json").unlink()
    est = first_cut.draft_storyboard_from_script(ws, "P-DRAFT-1", overwrite=True)
    assert est["usedAudioTimestamps"] is False
    assert est["sceneCount"] == 2
    assert est["storyboard"]["scenes"][0]["shots"][0]["endFrameExclusive"] == 75
    assert est["storyboard"]["scenes"][1]["shots"][0]["endFrameExclusive"] > 75
    assert workbench_api.validate_storyboard_payload(ws, est["storyboard"]) == []

    # 4. 16:9 STYLE-003 仅选 16:9 兼容配方
    p2 = ws / "projects" / "P-OPTICS-16X9"
    studio.init_project(
        p2,
        title="光学锁相实验室",
        style_ref="STYLE-003@1.0.0",
        tokens_rel="styles/STYLE-003/versions/1.0.0/tokens.json",
        timing_driver="music",
        audio="none",
        width=1920,
        height=1080,
        fps=30,
    )
    res2 = first_cut.draft_storyboard_from_script(ws, "P-OPTICS-16X9")
    assert res2["sceneCount"] == 3  # 非口播无脚本生成 3 幕标准结构
    for sc in res2["storyboard"]["scenes"]:
        rid = sc["recipeRef"].split("@")[0]
        mf = json.loads((ws / "scenes" / rid / "manifest.json").read_text(encoding="utf-8"))
        assert "16:9" in mf["aspectRatios"]
        assert "STYLE-003@1.0.0" in mf["compatibleStyles"]
    assert studio.plan_project(p2).final_status() == "pass"

    # 5. html-director 不绑定 recipeRef/params；无 styleRef/tokens 时可选全画幅配方
    p3 = ws / "projects" / "P-DIR"
    studio.init_project(p3, title="导演项目", engine="html-director", timing_driver="silent", audio="none")
    res3 = first_cut.draft_storyboard_from_script(ws, "P-DIR")
    assert all("recipeRef" not in sc and "params" not in sc for sc in res3["storyboard"]["scenes"])

    p4 = ws / "projects" / "P-NOSTYLE"
    studio.init_project(p4, title="无风格项目", timing_driver="silent", audio="none")
    res4 = first_cut.draft_storyboard_from_script(ws, "P-NOSTYLE")
    assert all("recipeRef" in sc for sc in res4["storyboard"]["scenes"])


def _paced_timestamps(sentences: list[tuple[str, int, int]], *, fps: int = 30) -> dict:
    """每句 (文字, 起始帧, 结束帧)，句内逐字均分，句间留停顿：模拟语速不均的真实配音。"""
    tokens, sents = [], []
    for text, s_f, e_f in sentences:
        chars = [ch for ch in text if first_cut.NON_TEXT_RE.sub("", ch)]
        step = (e_f - s_f) / len(chars)
        t0 = len(tokens)
        for i, ch in enumerate(chars):
            sf = s_f + int(i * step)
            tokens.append({"text": ch, "punct": "", "lead": "", "source": "aligned",
                           "start": sf / fps, "end": (s_f + int((i + 1) * step)) / fps,
                           "startFrame": sf, "endFrameExclusive": max(sf + 1, s_f + int((i + 1) * step))})
        sents.append({"text": text, "tokenRange": [t0, len(tokens)], "startFrame": s_f, "endFrameExclusive": e_f})
    return {"engine": "funasr", "model": "funasr/fa-zh", "fps": float(fps),
            "audioDurationSec": (sentences[-1][2] + 10) / fps, "tokens": tokens, "sentences": sents,
            "diffs": [], "coverage": 1.0}


def test_draft_cuts_scenes_at_sentence_onsets_when_pacing_is_uneven(tmp_path: Path):
    """有对齐时间戳时，每幕从对应句子的第一个字开始，锚点就是这个字；不按字数比例切到句子中间。"""
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / "P-PACE"
    studio.init_project(p, title="节奏", style_ref="STYLE-001@0.1.0",
                        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json", width=1080, height=1920, fps=30)
    sents = [("发票和合同对不上钱就付不出去。", 3, 240),      # 慢
             ("第一步核对金额和期限。", 251, 300),            # 快
             ("第二步留好验收记录。", 317, 360)]
    (p / "inputs" / "script.txt").write_text("".join(t for t, _, _ in sents), encoding="utf-8")
    ts = _paced_timestamps(sents)
    (p / "plan" / "audio-timestamps.json").write_text(json.dumps(ts, ensure_ascii=False), encoding="utf-8")

    res = first_cut.draft_storyboard_from_script(ws, "P-PACE", max_scenes=3)
    shots = [sc["shots"][0] for sc in res["storyboard"]["scenes"]]
    assert [sh["startFrame"] for sh in shots] == [0, 251, 317]
    assert [sh["cues"][0]["anchor"]["text"] for sh in shots] == ["发", "第", "第"]
    assert [sh["cues"][0]["frame"] for sh in shots] == [3, 251, 317]
    assert shots[-1]["endFrameExclusive"] == res["totalFrames"]


def test_draft_synthetic_duration_sec_timestamps(tmp_path: Path):
    """验证含 durationSec/segments 的非 tokens 时间戳也能正确按字数比例切分帧区间。"""
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / "P-SYNTH-TS"
    studio.init_project(p, title="合成时间戳", timing_driver="speech", audio="required")
    (p / "inputs" / "script.txt").write_text("一二三\n\n四五六七八九", encoding="utf-8")
    (p / "plan" / "audio-timestamps.json").write_text(
        json.dumps({"fps": 30, "durationSec": 6.0, "segments": [{"start": 0.0, "end": 6.0, "text": "all"}]}),
        encoding="utf-8",
    )
    res = first_cut.draft_storyboard_from_script(ws, "P-SYNTH-TS")
    assert res["usedAudioTimestamps"] is True
    assert res["totalFrames"] == 180
    s0 = res["storyboard"]["scenes"][0]["shots"][0]
    s1 = res["storyboard"]["scenes"][1]["shots"][0]
    assert (s0["startFrame"], s0["endFrameExclusive"]) == (0, 60)
    assert (s1["startFrame"], s1["endFrameExclusive"]) == (60, 180)


def test_run_first_cut_gates_and_full_pipeline(tmp_path: Path, monkeypatch):
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / "P-FULL"
    studio.init_project(
        p,
        title="全流程首版验证",
        style_ref="STYLE-001@0.1.0",
        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json",
        width=270,
        height=480,
        fps=30,
        audio="required",
    )
    script = "新政策第三条明确提出重点支持五类科技企业。\n这五类企业将获得专项资金支持。"
    (p / "inputs" / "script.txt").write_text(script, encoding="utf-8")

    # 1. 无音轨且 auto_tts=False 时清晰阻断（AUDIO_MISSING）
    blk = first_cut.run_first_cut(ws, "P-FULL", auto_tts=False)
    assert blk.final_status() == "blocked"
    assert any(i["code"] == "AUDIO_MISSING" for i in blk.issues)

    # 2. 沙箱替身：TTS / align_audio / HyperFrames snapshot+check+render，其余全真跑
    def fake_make_voice(text_path, out_path, voice="Tingting", rate=200):
        out_p = Path(out_path)
        _make_wav(out_p, seconds=4.0)
        r = Result(tool="tts_preview")
        r.add_check(Check("loudness", "pass", -16.0, "mocked"))
        r.artifacts.append(str(out_p))
        return r

    def fake_align_main(argv=None):
        out_idx = argv.index("--out") + 1
        ts_out = Path(argv[out_idx])
        ts_out.parent.mkdir(parents=True, exist_ok=True)
        ts_out.write_text(json.dumps(_fake_timestamps(script, fps=30, dur_sec=4.0), ensure_ascii=False), encoding="utf-8")
        r = Result(tool="align_audio.funasr")
        r.add_check(Check("coverage", "pass", 1.0, "mocked"))
        print(json.dumps(r.to_dict(), ensure_ascii=False))
        return 0

    def fake_hf_run(args, cwd, timeout=900):
        cmd_name = args[0]
        cwd_p = Path(cwd)
        if cmd_name == "snapshot":
            out_dir = Path(args[args.index("--out") + 1])
            out_dir.mkdir(parents=True, exist_ok=True)
            (out_dir / "at-0s.png").write_bytes(b"\x89PNG\r\n\x1a\nmock")
            return subprocess.CompletedProcess(args, 0, stdout="ok\n", stderr="")
        if cmd_name == "check":
            snap_abs = cwd_p.parent / "previews" / "snap-check.png"
            snap_abs.parent.mkdir(parents=True, exist_ok=True)
            snap_abs.write_bytes(b"\x89PNG\r\n\x1a\nmock")
            rep = {
                "browserSkipped": False,
                "snapshots": {"files": [str(snap_abs)]},
                "lint": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
                "runtime": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
                "layout": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
                "motion": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
                "contrast": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": [], "samples": [0.5], "checked": 1, "passed": 1},
                "craft": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
                "audio": {"enabled": True, "errorCount": 0, "warningCount": 0, "findings": []},
            }
            return subprocess.CompletedProcess(args, 0, stdout=json.dumps(rep), stderr="")
        if cmd_name == "render":
            out_rel = args[args.index("-o") + 1]
            out_mp4 = (cwd_p / out_rel).resolve()
            make_video(out_mp4, w=270, h=480, seconds=4.0, audio="sine")
            return subprocess.CompletedProcess(args, 0, stdout="rendered in 0.5s\n", stderr="")
        return subprocess.CompletedProcess(args, 1, stdout="", stderr=f"unexpected {args}")

    monkeypatch.setattr(first_cut.tts_preview, "make_voice", fake_make_voice)
    monkeypatch.setattr(first_cut.tts_local, "installed", lambda: {})  # 与本机是否装了 TTS 无关，走占位路径
    monkeypatch.setattr(first_cut.align_audio, "main", fake_align_main)
    monkeypatch.setattr(studio._hf, "run", fake_hf_run)
    monkeypatch.setattr(studio.hf_check._hf, "run", fake_hf_run)
    monkeypatch.setattr(studio.render_tool._hf, "run", fake_hf_run)

    logs: list[str] = []
    full = first_cut.run_first_cut(ws, "P-FULL", auto_tts=True, auto_draft=True, log_cb=logs.append)
    assert full.final_status() in ("pass", "needs-review"), full.issues
    assert full.metrics["executedSteps"] == ["tts_preview", "align_audio", "draft_storyboard", "plan", "assemble", "preview", "check", "render"]
    assert full.metrics["finalStatus"] == "awaiting_review"
    assert full.metrics["latestExport"] == "v001"
    assert (p / "exports" / "v001.mp4").is_file()
    assert (p / "checks" / "output.json").is_file()
    assert (p / "previews" / "contact-sheet.png").is_file()
    assert len(logs) >= 5

    # 3. 遇 check blocking 立即中止，绝不进入 render
    p_blk = ws / "projects" / "P-CHK-BLK"
    studio.init_project(
        p_blk,
        title="阻断测试",
        engine="html-director",
        timing_driver="silent",
        audio="none",
        width=270,
        height=480,
    )
    (p_blk / "STYLE_PACK.md").write_text("# S", encoding="utf-8")
    (p_blk / "output_video.html").write_text("<html><body>no hooks</body></html>", encoding="utf-8")
    (p_blk / "checks" / "snapshots").mkdir(parents=True, exist_ok=True)
    (p_blk / "checks" / "snapshots" / "f0.png").write_bytes(b"png")
    blk2 = first_cut.run_first_cut(ws, "P-CHK-BLK", auto_draft=True)
    assert blk2.final_status() in ("fail", "blocked")
    assert "render" not in blk2.metrics["executedSteps"]
    assert any(i["code"] == "DIRECTOR_HOOK_MISSING" for i in blk2.issues)
    assert blk2.nextAction

    # 4. 同时存在真实配音 voice.wav 与占位 voice-tts.wav 时，align_audio 必须优先选择 voice.wav
    p_prio = ws / "projects" / "P-AUDIO-PRIO"
    studio.init_project(
        p_prio,
        title="音轨优先级测试",
        style_ref="STYLE-001@0.1.0",
        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json",
    )
    (p_prio / "inputs" / "script.txt").write_text(script, encoding="utf-8")
    _make_wav(p_prio / "inputs" / "voice-tts.wav", seconds=4.0)
    _make_wav(p_prio / "inputs" / "voice.wav", seconds=4.0)
    seen_audio: list[str] = []

    def spy_align_main(argv=None):
        seen_audio.append(argv[argv.index("--audio") + 1])
        return fake_align_main(argv)

    monkeypatch.setattr(first_cut.align_audio, "main", spy_align_main)
    from tools import voice_prepare
    monkeypatch.setattr(voice_prepare, "asr_text", lambda f: script)
    r_prio = first_cut.run_first_cut(ws, "P-AUDIO-PRIO", stop_after="plan")
    assert r_prio.final_status() in ("pass", "needs-review"), r_prio.issues
    # S13-P2：真人配音仍优先于占位；对齐用它的响度归一派生版（原件不改）
    assert len(seen_audio) == 1 and Path(seen_audio[0]).name == "voice-norm.wav"
    assert json.loads((p_prio / "inputs" / "voice-norm.json").read_text())["source"] == "inputs/voice.wav"


def test_cli_studio_draft_storyboard_and_first_cut_standalone(tmp_path: Path):
    """AT-10 验证：不启动工作台，纯 CLI 执行 studio.py draft-storyboard 与 first-cut --stop-after plan。"""
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    proj = ws / "projects" / "P-CLI-AT10"
    studio.init_project(
        proj,
        title="AT10独立CLI验证",
        style_ref="STYLE-001@0.1.0",
        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json",
        timing_driver="silent",
        audio="none",
    )
    (proj / "inputs" / "script.txt").write_text("第一段验证独立命令行。\n第二段验证无工作台出片规划。", encoding="utf-8")

    p_draft = subprocess.run(
        [VENV_PY, str(REPO_ROOT / "tools" / "studio.py"), "draft-storyboard", "--project", str(proj)],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_draft.returncode == 0, p_draft.stderr + p_draft.stdout
    draft_json = json.loads(p_draft.stdout)
    assert draft_json["status"] == "pass"
    assert draft_json["metrics"]["sceneCount"] == 2
    assert (proj / "plan" / "storyboard.json").is_file()

    p_fc = subprocess.run(
        [
            VENV_PY,
            str(REPO_ROOT / "tools" / "studio.py"),
            "first-cut",
            "--project",
            str(proj),
            "--stop-after",
            "plan",
        ],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_fc.returncode == 0, p_fc.stderr + p_fc.stdout
    fc_json = json.loads(p_fc.stdout)
    assert fc_json["status"] in ("pass", "needs-review")
    assert fc_json["metrics"]["executedSteps"] == ["plan"]
    assert fc_json["metrics"]["finalStatus"] == "planned"
    assert (proj / "composition" / "timing.js").is_file()


def _string_leaves(v):
    if isinstance(v, str):
        yield v
    elif isinstance(v, dict):
        for x in v.values():
            yield from _string_leaves(x)
    elif isinstance(v, list):
        for x in v:
            yield from _string_leaves(x)


def test_a7_draft_never_leaks_recipe_example_text(tmp_path: Path):
    """S11-T2.1（A7 卡点 K2）：示例文案只借结构不借内容；单句转折拆两幕；填不出的标占位并阻断装配。"""
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / "P-A7"
    studio.init_project(p, title="名义税率之外", style_ref="STYLE-002@1.0.0",
                        tokens_rel="styles/STYLE-002/versions/1.0.0/tokens.json", width=1080, height=1920, fps=30)
    script = "同样一笔跨境研发留存资金，名义税率看起来相差不大，放进真实回流账本对比却立判高下。"
    (p / "inputs" / "script.txt").write_text(script, encoding="utf-8")
    (p / "plan" / "audio-timestamps.json").write_text(
        json.dumps(_fake_timestamps(script, fps=30, dur_sec=7.0), ensure_ascii=False), encoding="utf-8")
    res = first_cut.draft_storyboard_from_script(ws, "P-A7", overwrite=True)
    assert res["sceneCount"] >= 2
    assert res["storyboard"]["scenes"][1]["shots"][0]["scriptText"].startswith("放进真实回流账本")

    example_text = set()
    for ex in (REPO_ROOT / "scenes").glob("*/examples/short.json"):
        example_text |= {s for s in _string_leaves(json.loads(ex.read_text(encoding="utf-8"))) if len(s) >= 2}
    for sc in res["storyboard"]["scenes"]:
        for val in _string_leaves(sc.get("params") or {}):
            assert val in ("", first_cut.PLACEHOLDER) or val in script or val not in example_text, (sc["sceneId"], val)

    # 占位一旦出现，装配必须阻断（不能把「〔待填〕」渲染进成片）
    sb = res["storyboard"]
    sb["scenes"][0]["params"] = {**sb["scenes"][0]["params"]}
    key = next(k for k, v in sb["scenes"][0]["params"].items() if isinstance(v, str) and v and v in script)
    sb["scenes"][0]["params"][key] = first_cut.PLACEHOLDER
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    studio.plan_project(p, rebase=True)
    r = assemble.assemble_project(p, root=ws)
    assert any(i["code"] == "PARAM_PLACEHOLDER" for i in r.to_dict()["issues"])


def test_recipe_candidate_version_resolution(tmp_path: Path):
    """S11-T2.3：`@版本` 指向 candidates/<版本>/；未知版本不再静默退回主目录；候选不能自标 approved。"""
    root = tmp_path
    main = root / "scenes" / "SCN-x"
    cand = main / "candidates" / "0.2.0"
    cand.mkdir(parents=True)
    (main / "manifest.json").write_text(json.dumps({"id": "SCN-x", "version": "0.1.0", "status": "approved"}), encoding="utf-8")
    (cand / "manifest.json").write_text(json.dumps({"id": "SCN-x", "version": "0.2.0", "status": "approved"}), encoding="utf-8")
    assert _recipe.resolve_recipe_dir(root, "SCN-x") == main
    assert _recipe.resolve_recipe_dir(root, "SCN-x@0.1.0") == main
    assert _recipe.resolve_recipe_dir(root, "SCN-x@0.2.0") == cand
    assert _recipe.resolve_recipe_dir(root, "SCN-x@9.9.9") is None
    assert _recipe.resolve_recipe_dir(root, "SCN-nope@0.1.0") is None
    errs = _recipe.validate_manifest(cand, root)
    assert any("不能自标 approved" in e for e in errs)
    assert not any("应与目录名一致" in e for e in errs)


def test_lightbox_balance_candidate_keeps_contract():
    """真实候选 SCN-lightbox-balance@0.1.1：参数契约与已批准版一致，只改入场透明度。"""
    main = REPO_ROOT / "scenes" / "SCN-lightbox-balance"
    cand = main / "candidates" / "0.1.1"
    assert _recipe.validate_manifest(cand, REPO_ROOT) == []
    m0, m1 = _recipe.load_manifest(main), _recipe.load_manifest(cand)
    assert m0["status"] == "approved" and m1["status"] != "approved"
    assert m0["paramsSchema"] == m1["paramsSchema"]
    html = (cand / "scene.html").read_text(encoding="utf-8")
    assert "opacity: 0.88" not in html


def test_draft_falls_back_to_proportional_cuts_with_warning_when_alignment_text_differs(tmp_path: Path):
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / "P-PACE2"
    studio.init_project(p, title="节奏", style_ref="STYLE-001@0.1.0",
                        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json", width=1080, height=1920, fps=30)
    (p / "inputs" / "script.txt").write_text("发票和合同对不上。第一步核对金额。第二步留好记录。", encoding="utf-8")
    ts = _paced_timestamps([("发票合同不上。", 0, 100), ("第一步核对。", 110, 200), ("第二步记录。", 210, 300)])
    (p / "plan" / "audio-timestamps.json").write_text(json.dumps(ts, ensure_ascii=False), encoding="utf-8")
    res = first_cut.draft_storyboard_from_script(ws, "P-PACE2", max_scenes=3)
    assert res["sceneCount"] == 3
    assert any("按字数比例" in w for w in res["warnings"])


def _speech_project(tmp_path: Path, pid: str, script: str) -> tuple[Path, Path]:
    ws = _make_sandbox(tmp_path, with_repo_assets=True)
    p = ws / "projects" / pid
    studio.init_project(p, title="配音路径", style_ref="STYLE-001@0.1.0",
                        tokens_rel="styles/STYLE-001/candidates/0.1.0/tokens.json",
                        width=270, height=480, fps=30, audio="required")
    (p / "inputs" / "script.txt").write_text(script, encoding="utf-8")
    return ws, p


def _fake_align(script: str):
    def fake(argv=None):
        ts_out = Path(argv[argv.index("--out") + 1])
        ts_out.parent.mkdir(parents=True, exist_ok=True)
        ts_out.write_text(json.dumps(_fake_timestamps(script, fps=30, dur_sec=4.0), ensure_ascii=False), encoding="utf-8")
        fake.audio = argv[argv.index("--audio") + 1]
        print(json.dumps(Result(tool="align_audio.funasr").to_dict(), ensure_ascii=False))
        return 0
    return fake


def test_first_cut_auto_tts_prefers_local_tts_when_installed(tmp_path: Path, monkeypatch) -> None:
    """S13-P2：本机 TTS 已安装时 autoTts 走 tts_local，不再用 say 占位。"""
    script = "新政策第三条明确提出重点支持五类科技企业。"
    ws, p = _speech_project(tmp_path, "P-LOCALTTS", script)
    calls: list[str] = []

    def fake_synth(project, **kw):
        calls.append(str(project))
        _make_wav(Path(project) / "inputs" / "voice-tts.wav", seconds=4.0)
        (Path(project) / "inputs" / "voice-tts.json").write_text(json.dumps({"engine": "qwen3-tts"}), encoding="utf-8")
        r = Result(tool="tts_local")
        r.add_check(Check("loudness", "pass", -16.0, "mocked"))
        return r

    monkeypatch.setattr(first_cut.tts_local, "installed", lambda: {first_cut.tts_local.DEFAULT_ENGINE: True})
    monkeypatch.setattr(first_cut.tts_local, "synthesize", fake_synth)
    monkeypatch.setattr(first_cut.tts_preview, "make_voice", lambda *a, **k: pytest.fail("不应走 say 占位"))
    monkeypatch.setattr(first_cut.align_audio, "main", _fake_align(script))
    res = first_cut.run_first_cut(ws, "P-LOCALTTS", auto_tts=True, auto_draft=True, stop_after="plan")
    assert calls and res.metrics["executedSteps"][:2] == ["tts_local", "align_audio"], (res.metrics, res.issues)
    assert first_cut._resolve_audio_track(p, json.loads((p / "project.json").read_text()))[1] == "tts-local"


def test_first_cut_prepares_uploaded_voice_and_aligns_normalized(tmp_path: Path, monkeypatch) -> None:
    """S13-P2：上传录音先派生响度归一版并核对脚本，对齐用派生版；原件不改。"""
    from tools import voice_prepare
    script = "新政策第三条明确提出重点支持五类科技企业。"
    ws, p = _speech_project(tmp_path, "P-UPLOAD", script)
    src = _make_wav(p / "inputs" / "voice.wav", seconds=4.0)
    before = src.read_bytes()
    monkeypatch.setattr(voice_prepare, "asr_text", lambda f: "新政策第三条明确提出重点支持五类科技企业")
    fake = _fake_align(script)
    monkeypatch.setattr(first_cut.align_audio, "main", fake)
    res = first_cut.run_first_cut(ws, "P-UPLOAD", auto_draft=True, stop_after="plan")
    assert res.metrics["executedSteps"][:2] == ["voice_prepare", "align_audio"], (res.metrics, res.issues)
    assert Path(fake.audio).name == "voice-norm.wav"
    assert src.read_bytes() == before


def test_first_cut_stops_on_script_mismatch(tmp_path: Path, monkeypatch) -> None:
    from tools import voice_prepare
    script = "新政策第三条明确提出重点支持五类科技企业。"
    ws, p = _speech_project(tmp_path, "P-MISMATCH", script)
    _make_wav(p / "inputs" / "voice.wav", seconds=4.0)
    monkeypatch.setattr(voice_prepare, "asr_text", lambda f: "今天天气不错我们出去走走")
    monkeypatch.setattr(first_cut.align_audio, "main", lambda argv=None: pytest.fail("对不上不应对齐"))
    res = first_cut.run_first_cut(ws, "P-MISMATCH", auto_draft=True, stop_after="plan")
    assert any(i["code"] == "SCRIPT_MISMATCH" for i in res.issues)
    assert res.metrics["executedSteps"] == ["voice_prepare"]
