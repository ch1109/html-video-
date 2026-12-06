"""S3-T3 参数化配方装配与源映射混装校验单元测试（AT-17 / AT-19）。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tests.media import make_video
from tools import assemble, media_ingest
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
