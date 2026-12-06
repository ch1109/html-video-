"""S3-T5 AT-17 通用高质感配方参数化装配与零源码篡改替换验证。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tools import assemble
from tools._fingerprint import file_sha256

ROOT = Path(__file__).resolve().parent.parent


def test_at17_cross_aspect_recipe_swap_without_modifying_source(tmp_path):
    p = tmp_path / "PROJECT-AT17"
    (p / "plan").mkdir(parents=True)
    (p / "assets/media").mkdir(parents=True)
    frame = p / "assets/media/broll-thumb.png"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=slategray:s=320x180:d=0.1", "-frames:v", "1", str(frame)],
        check=True,
    )
    (p / "assets/assets.json").write_text(
        json.dumps({
            "assets": [{
                "id": "AST-IMG-1",
                "provider": "local",
                "license": "commercial-ok",
                "path": "assets/media/broll-thumb.png",
                "sha256": file_sha256(frame),
                "meta": {"mediaType": "image", "frames": 1},
            }]
        }),
        encoding="utf-8",
    )
    (p / "project.json").write_text(
        json.dumps({
            "projectId": "PROJECT-AT17",
            "status": "created",
            "tokensPath": "styles/STYLE-001/candidates/0.1.0/tokens.json",
            "delivery": {"width": 1920, "height": 1080, "fps": 30},
            "commercial": True,
        }),
        encoding="utf-8",
    )
    sb = {
        "fps": 30,
        "scenes": [
            {
                "sceneId": "SC01",
                "recipeRef": "SCN-editorial-callout@0.1.0",
                "params": {
                    "indexCode": "CROSS 16:9",
                    "headline": "横屏参数替换",
                    "metricValue": "120",
                    "metricCaption": "BPM 精密脉冲",
                    "points": ["无改配方源码装配", "跨画幅 16:9 通过"],
                    "holdSec": 1.4,
                },
                "shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 90}],
            },
            {
                "sceneId": "SC02",
                "recipeRef": "SCN-hybrid-broll-frame@0.1.0",
                "params": {
                    "displayMode": "talk-media",
                    "sourceTag": "本地素材替换",
                    "calloutLabel": "光学视窗混装",
                    "audioPolicy": "mute",
                    "mediaSrc": "assets/media/broll-thumb.png",
                    "holdSec": 1.4,
                },
                "shots": [{
                    "shotId": "S002",
                    "startFrame": 90,
                    "endFrameExclusive": 180,
                    "displayMode": "talk-media",
                    "assetEdits": [{"assetId": "AST-IMG-1", "audio": "mute"}],
                }],
            },
        ],
    }
    (p / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")

    ec_sha = file_sha256(ROOT / "scenes/SCN-editorial-callout/scene.html")
    hb_sha = file_sha256(ROOT / "scenes/SCN-hybrid-broll-frame/scene.html")

    res = assemble.assemble_project(p, root=ROOT)
    assert res.final_status() == "pass"
    assert file_sha256(ROOT / "scenes/SCN-editorial-callout/scene.html") == ec_sha
    assert file_sha256(ROOT / "scenes/SCN-hybrid-broll-frame/scene.html") == hb_sha
    assert "横屏参数替换" in (p / "composition/params/SC01.js").read_text(encoding="utf-8")
    assert "assets/media/broll-thumb.png" in (p / "composition/params/SC02.js").read_text(encoding="utf-8")
    assert 'data-width="1920" data-height="1080"' in (p / "composition/index.html").read_text(encoding="utf-8")
