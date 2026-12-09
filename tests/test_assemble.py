"""S3-T3 参数化配方装配与源映射混装校验单元测试（AT-17 / AT-19）。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from tests.media import make_video
from tools import assemble, emit_timing, media_ingest
from tools._fingerprint import file_sha256

ROOT = Path(__file__).resolve().parent.parent


def _setup_recipe_project(tmp_path: Path, *, label_text: str = "穿透排雷", source_end: int = 30, license_str: str = "commercial-ok", audio_policy: str = "mute", overlay_box: list[float] | None = None) -> tuple[Path, Path]:
    p = tmp_path / "PROJECT-ASM"
    (p / "plan").mkdir(parents=True)
    (p / "assets/media").mkdir(parents=True)
    clip = make_video(p / "assets/media/broll.mp4", w=320, h=180, seconds=1.0, audio=None)  # 30 帧
    meta = media_ingest.probe_media_meta(clip)

    (p / "assets/assets.json").write_text(
        json.dumps({
            "assets": [{
                "id": "AST-BROLL-1",
                "provider": "local",
                "license": license_str,
                "path": "assets/media/broll.mp4",
                "sha256": file_sha256(clip),
                "meta": meta,
                "safeZones": {"subject": [0.1, 0.1, 0.5, 0.5]},
            }]
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    pj = {
        "projectId": "PROJECT-ASM",
        "status": "created",
        "tokensPath": "styles/STYLE-001/candidates/0.1.0/tokens.json",
        "delivery": {"width": 1080, "height": 1920, "fps": 30},
        "commercial": True,
    }
    (p / "project.json").write_text(json.dumps(pj, ensure_ascii=False, indent=2), encoding="utf-8")

    shot = {
        "shotId": "S001",
        "startFrame": 0,
        "endFrameExclusive": 60,
        "displayMode": "broll",
        "assetEdits": [{
            "assetId": "AST-BROLL-1",
            "sourceStartFrame": 0,
            "sourceEndFrameExclusive": source_end,
            "audio": audio_policy,
        }],
    }
    if overlay_box is not None:
        shot["overlayBox"] = overlay_box

    sb = {
        "fps": 30,
        "scenes": [{
            "sceneId": "SC01",
            "recipeRef": "SCN-keyword-label@0.1.0",
            "params": {"labelText": label_text, "position": "upper", "holdSec": 1.2},
            "shots": [shot],
        }],
    }
    (p / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False, indent=2), encoding="utf-8")
    return p, ROOT / "scenes/SCN-keyword-label/scene.html"


def test_assemble_at17_parameter_swap_and_preserves_shared_recipe(tmp_path):
    p, recipe_src = _setup_recipe_project(tmp_path, label_text="严防越界")
    before_sha = file_sha256(recipe_src)

    res = assemble.assemble_project(p, root=ROOT, direct=True)
    assert res.final_status() == "pass"
    assert file_sha256(recipe_src) == before_sha
    assert (p / "composition/compositions/SC01.html").is_file()
    params_text = (p / "composition/params/SC01.js").read_text(encoding="utf-8")
    assert "严防越界" in params_text
    pj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    assert pj["directMode"] is True and "待人工验收" in pj["reviewNotice"]

    # AT-17 越界参数 (>7 字) 被阻塞且不覆写 index.html
    p_bad, _ = _setup_recipe_project(tmp_path / "bad", label_text="超过七个字一定失败")
    res_bad = assemble.assemble_project(p_bad, root=ROOT)
    assert res_bad.final_status() == "fail"
    assert any(i["code"] == "RECIPE_PARAM_INVALID" for i in res_bad.issues)
    assert not (p_bad / "composition/index.html").exists()


def test_assemble_at19_source_mapping_and_safezone_checks(tmp_path):
    # 源区间超出 30 帧真实时长 (end=45) -> SOURCE_RANGE_EXCEEDS_MEDIA
    p_over, _ = _setup_recipe_project(tmp_path / "over", source_end=45)
    res_over = assemble.assemble_project(p_over, root=ROOT)
    assert any(i["code"] == "SOURCE_RANGE_EXCEEDS_MEDIA" for i in res_over.issues)

    # 非商用授权 -> ASSET_LICENSE_INVALID
    p_unlic, _ = _setup_recipe_project(tmp_path / "unlic", license_str="reference-only")
    res_unlic = assemble.assemble_project(p_unlic, root=ROOT)
    assert any(i["code"] == "ASSET_LICENSE_INVALID" for i in res_unlic.issues)

    # 主体保护区重叠 -> SAFEZONE_CONFLICT (warning, 不阻塞通过)
    p_warn, _ = _setup_recipe_project(tmp_path / "warn", overlay_box=[0.2, 0.2, 0.3, 0.2])
    res_warn = assemble.assemble_project(p_warn, root=ROOT)
    assert any(i["code"] == "SAFEZONE_CONFLICT" and i["severity"] == "warning" for i in res_warn.issues)
    assert res_warn.final_status() == "pass"


def test_assemble_skips_untouched_scene_cache_on_partial_invalidation(tmp_path):
    from tools import _cache

    p = tmp_path / "PROJECT-TWO"
    (p / "plan").mkdir(parents=True)
    (p / "assets").mkdir(parents=True)
    (p / "composition/compositions").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({
        "projectId": "PROJECT-TWO",
        "commercial": False,
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none"},
    }), encoding="utf-8")
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [
            {"sceneId": "SC01", "recipeRef": "SCN-keyword-label@0.1.0", "params": {"labelText": "排雷", "position": "upper", "holdSec": 1.0}, "shots": [{"shotId": "S1", "startFrame": 0, "endFrameExclusive": 30}]},
            {"sceneId": "SC02", "recipeRef": "SCN-keyword-label@0.1.0", "params": {"labelText": "核验", "position": "upper", "holdSec": 1.0}, "shots": [{"shotId": "S2", "startFrame": 30, "endFrameExclusive": 60}]},
        ],
    }, ensure_ascii=False), encoding="utf-8")

    assert assemble.assemble_project(p, root=ROOT).final_status() == "pass"
    params_sc01 = p / "composition/params/SC01.js"
    before_cache = _cache.load_cache(p)["steps"]
    assert before_cache["scene:SC01"]["outputs"][0]["sha256"] != "MISSING"

    # 仅失效 scene:SC02 并改参数重跑 assemble：SC01 params 文件与缓存条目不应被重写
    _cache.invalidate_steps(p, ["scene:SC02"])
    sb = json.loads((p / "plan/storyboard.json").read_text(encoding="utf-8"))
    sb["scenes"][1]["params"]["labelText"] = "改后"
    (p / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    import os
    os.utime(params_sc01, (1000000.0, 1000000.0))

    assert assemble.assemble_project(p, root=ROOT).final_status() == "pass"
    assert params_sc01.stat().st_mtime == 1000000.0
    after_cache = _cache.load_cache(p)["steps"]
    assert after_cache["scene:SC01"]["updatedAt"] == before_cache["scene:SC01"]["updatedAt"]
    assert "改后" in (p / "composition/params/SC02.js").read_text(encoding="utf-8")


_CAPTION_TIMING = {"fps": 30, "captions": [{"startFrame": 0, "endFrameExclusive": 60, "text": "穿透合规测试字幕"}]}


@pytest.mark.parametrize("timing_js", [
    "window.TIMING = " + json.dumps(_CAPTION_TIMING, ensure_ascii=False) + ";\n",
    # emit_timing.py 实际写出的格式：文件头注释 + Object.freeze 包装 + 缩进 JSON
    emit_timing.HEADER + "window.TIMING = Object.freeze(" + json.dumps(_CAPTION_TIMING, ensure_ascii=False, indent=2) + ");\n",
], ids=["plain-object", "emit-timing-freeze"])
def test_assemble_scopes_multi_instance_recipes_and_generates_captions_without_lint_errors(tmp_path, timing_js):
    from tools.compile_tokens import lint as lint_tokens, load_tokens

    p = tmp_path / "PROJECT-MULTI"
    (p / "plan").mkdir(parents=True)
    (p / "assets").mkdir(parents=True)
    (p / "composition").mkdir(parents=True)
    tok_rel = "styles/STYLE-002/versions/1.0.0/tokens.json"
    (p / "project.json").write_text(json.dumps({
        "projectId": "PROJECT-MULTI",
        "commercial": False,
        "tokensPath": tok_rel,
        "timingDriver": "speech",
        "delivery": {"width": 1080, "height": 1920, "fps": 30},
    }), encoding="utf-8")
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "composition/timing.js").write_text(timing_js, encoding="utf-8")
    (p / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [
            {
                "sceneId": "SC01",
                "recipeRef": "SCN-lightbox-dossier@0.1.0",
                "params": {"caseCode": "CASE 01", "headline": "首屏归档", "highlightMetric": "85%", "subnote": "实质生产链路初步核验条款一", "holdSec": 1.2},
                "shots": [{"shotId": "S1", "startFrame": 0, "endFrameExclusive": 90}],
            },
            {
                "sceneId": "SC02",
                "recipeRef": "SCN-lightbox-dossier@0.1.0",
                "params": {"caseCode": "CASE 02", "headline": "末屏复核", "highlightMetric": "00", "subnote": "原产地穿透复核裁决说明", "holdSec": 1.2},
                "shots": [{"shotId": "S2", "startFrame": 90, "endFrameExclusive": 180}],
            },
        ],
    }, ensure_ascii=False), encoding="utf-8")

    res = assemble.assemble_project(p, root=ROOT)
    assert res.final_status() == "pass"

    h1 = (p / "composition/compositions/SC01.html").read_text(encoding="utf-8")
    h2 = (p / "composition/compositions/SC02.html").read_text(encoding="utf-8")
    assert 'id="sc01-scn-ld-code"' in h1 and 'id="sc02-scn-ld-code"' in h2
    assert 'window.__timelines[\'SC01\']' in h1 and 'window.__timelines[\'SC02\']' in h2

    idx_html = (p / "composition/index.html").read_text(encoding="utf-8")
    assert 'id="captions"' in idx_html and 'class="clip"' in idx_html
    assert (p / "composition/compositions/captions.html").is_file()

    tok_res = lint_tokens(load_tokens(ROOT / tok_rel), p / "composition")
    assert tok_res.final_status() == "pass", tok_res.issues


def test_assemble_non_divisible_fps_has_zero_millisecond_gaps(tmp_path):
    """验证 30fps 非整除切点下相邻 Scene 的 data-start 与 data-duration 无毫秒缝隙或迟到进位。"""
    import re

    p = tmp_path / "PROJECT-GAPFREE"
    (p / "plan").mkdir(parents=True)
    (p / "assets").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({
        "projectId": "PROJECT-GAPFREE",
        "commercial": False,
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none"},
    }), encoding="utf-8")
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [
            {"sceneId": "SC01", "recipeRef": "SCN-lightbox-dossier@0.1.0", "params": {"caseCode": "C1", "headline": "第一幕", "highlightMetric": "01", "subnote": "非整除测试", "holdSec": 1.2}, "shots": [{"shotId": "S1", "startFrame": 0, "endFrameExclusive": 127}]},
            {"sceneId": "SC02", "recipeRef": "SCN-lightbox-dossier@0.1.0", "params": {"caseCode": "C2", "headline": "第二幕", "highlightMetric": "02", "subnote": "非整除测试", "holdSec": 1.2}, "shots": [{"shotId": "S2", "startFrame": 127, "endFrameExclusive": 249}]},
            {"sceneId": "SC03", "recipeRef": "SCN-lightbox-dossier@0.1.0", "params": {"caseCode": "C3", "headline": "第三幕", "highlightMetric": "03", "subnote": "非整除测试", "holdSec": 1.2}, "shots": [{"shotId": "S3", "startFrame": 249, "endFrameExclusive": 350}]},
        ],
    }, ensure_ascii=False), encoding="utf-8")

    res = assemble.assemble_project(p, root=ROOT)
    assert res.final_status() == "pass"
    html = (p / "composition/index.html").read_text(encoding="utf-8")
    clips = re.findall(r'id="(SC0\d)"[^>]*data-start="([0-9.]+)" data-duration="([0-9.]+)"', html)
    assert len(clips) == 3
    parsed = [(cid, float(st), float(dur)) for cid, st, dur in clips]
    # 127/30=4.233s, 249/30=8.300s, 350/30=11.666s (floor，不向上进位成11.667)
    for idx in range(len(parsed) - 1):
        _, st, dur = parsed[idx]
        _, nxt_st, _ = parsed[idx + 1]
        assert round(st + dur, 3) == nxt_st
    assert parsed[0][2] <= 127 / 30.0
    assert parsed[1][1] <= 127 / 30.0


def test_at11_assemble_blocks_incompatible_style_and_warns_undeclared(tmp_path):
    import shutil

    sbx = tmp_path / "sbx"
    for sub in ("styles/STYLE-001", "styles/STYLE-003", "scenes/SCN-lightbox-dossier", "scenes/SCN-optics-telemetry"):
        shutil.copytree(ROOT / sub, sbx / sub)

    # 1. 硬阻断：SCN-lightbox-dossier 绑定到缺少暗房变量的 STYLE-003@0.1.0
    p_bad = sbx / "projects/P-BAD"
    (p_bad / "plan").mkdir(parents=True)
    (p_bad / "assets").mkdir(parents=True)
    (p_bad / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p_bad / "project.json").write_text(json.dumps({
        "projectId": "P-BAD",
        "styleRef": "STYLE-003@0.1.0",
        "tokensPath": "styles/STYLE-003/candidates/0.1.0/tokens.json",
        "delivery": {"width": 1920, "height": 1080, "fps": 30},
    }), encoding="utf-8")
    ex_doc = json.loads((sbx / "scenes/SCN-lightbox-dossier/examples/short.json").read_text(encoding="utf-8"))
    (p_bad / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [{
            "sceneId": "SC01",
            "recipeRef": "SCN-lightbox-dossier@0.1.0",
            "params": ex_doc,
            "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 120, "displayMode": "evidence"}],
        }],
    }), encoding="utf-8")
    res_bad = assemble.assemble_project(p_bad, root=sbx)
    assert any(i["code"] == "RECIPE_STYLE_INCOMPATIBLE" for i in res_bad.issues)
    assert not (p_bad / "composition/index.html").exists()

    # 2. adaptable 告警但放行：把 STYLE-003 复制为 candidate 0.2.0（变量齐全但未在 manifest.compatibleStyles 中声明）
    shutil.copytree(sbx / "styles/STYLE-003/candidates/0.1.0", sbx / "styles/STYLE-003/candidates/0.2.0")
    p_adp = sbx / "projects/P-ADP"
    (p_adp / "plan").mkdir(parents=True)
    (p_adp / "assets").mkdir(parents=True)
    (p_adp / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p_adp / "project.json").write_text(json.dumps({
        "projectId": "P-ADP",
        "styleRef": "STYLE-003@0.2.0",
        "tokensPath": "styles/STYLE-003/candidates/0.2.0/tokens.json",
        "delivery": {"width": 1920, "height": 1080, "fps": 30},
    }), encoding="utf-8")
    ex_opt = json.loads((sbx / "scenes/SCN-optics-telemetry/examples/short.json").read_text(encoding="utf-8"))
    (p_adp / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [{
            "sceneId": "SC01",
            "recipeRef": "SCN-optics-telemetry@0.1.0",
            "params": ex_opt,
            "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 90, "displayMode": "motion"}],
        }],
    }), encoding="utf-8")
    res_adp = assemble.assemble_project(p_adp, root=sbx)
    assert res_adp.final_status() in ("pass", "needs-review")
    assert any(i["code"] == "RECIPE_STYLE_UNDECLARED" and i["severity"] == "warning" for i in res_adp.issues)
    assert (p_adp / "composition/index.html").is_file()


def test_assemble_copies_kit_and_scopes_sc01_params_and_default_tokens(tmp_path):
    """覆盖 P0-4：自动拷贝 STYLE-001 kit/、替换 .SC01 防止多幕串台、默认 style/tokens.json 编译。"""
    import shutil

    p = tmp_path / "PROJECT-KIT-AND-SC01"
    (p / "plan").mkdir(parents=True)
    (p / "assets").mkdir(parents=True)
    (p / "style").mkdir(parents=True)
    shutil.copy2(ROOT / "styles/STYLE-001/candidates/0.1.0/tokens.json", p / "style/tokens.json")
    # 故意不设置 project.json 的 tokensPath，验证自动探测 style/tokens.json
    (p / "project.json").write_text(json.dumps({
        "projectId": "PROJECT-KIT-AND-SC01",
        "commercial": False,
        "styleRef": "STYLE-001@0.1.0",
        "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "none"},
    }), encoding="utf-8")
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")

    ex_kw = json.loads((ROOT / "scenes/SCN-keyword-label/examples/short.json").read_text(encoding="utf-8"))
    ex_ed = json.loads((ROOT / "scenes/SCN-editorial-callout/examples/short.json").read_text(encoding="utf-8"))
    (p / "plan/storyboard.json").write_text(json.dumps({
        "fps": 30,
        "scenes": [
            {
                "sceneId": "SC01",
                "recipeRef": "SCN-keyword-label@0.1.0",
                "params": ex_kw,
                "shots": [{"shotId": "S1", "startFrame": 0, "endFrameExclusive": 90}],
            },
            {
                "sceneId": "SC02",
                "recipeRef": "SCN-editorial-callout@0.1.0",
                "params": ex_ed,
                "shots": [{"shotId": "S2", "startFrame": 90, "endFrameExclusive": 180}],
            },
        ],
    }, ensure_ascii=False), encoding="utf-8")

    res = assemble.assemble_project(p, root=ROOT)
    assert res.final_status() in ("pass", "needs-review"), res.issues
    assert (p / "composition/tokens.css").is_file()
    assert (p / "composition/kit/kit.js").is_file()
    assert (p / "composition/kit/grain.png").is_file()
    idx_html = (p / "composition/index.html").read_text(encoding="utf-8")
    assert "kit/kit.css" in idx_html and "kit/kit.js" in idx_html
    sc02_html = (p / "composition/compositions/SC02.html").read_text(encoding="utf-8")
    assert "RECIPE_PARAMS.SC01" not in sc02_html
    assert "RECIPE_PARAMS['SC02']" in sc02_html
