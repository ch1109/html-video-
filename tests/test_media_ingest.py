"""S3-T2 私有素材入库与目录检索单元测试（AT-16）。"""
from __future__ import annotations

import json
import subprocess

from tests.media import make_video
from tools import media_ingest as mi
from tools._fingerprint import file_sha256


def test_ingest_video_segment_extracts_keyframe_and_updates_catalog(tmp_path):
    root = tmp_path / "studio_root"
    root.mkdir()
    raw = make_video(tmp_path / "raw_office.mp4", w=320, h=180, seconds=3.0, audio=None)
    raw_sha = file_sha256(raw)

    res = mi.ingest(
        root,
        source=raw,
        asset_id="AST-FTG-001",
        license_str="commercial-ok",
        source_label="private-shoot",
        tags=["office", "technology"],
        segment=(0.5, 2.0),
        safe_zones={"subject": [0.2, 0.2, 0.6, 0.6]},
        notes="办公室横向空镜切片",
    )
    assert res.final_status() == "pass"
    # 源文件保持只读未改
    assert file_sha256(raw) == raw_sha
    assert (root / "media/footage/AST-FTG-001.mp4").is_file()
    assert (root / "media/footage/AST-FTG-001.meta.json").is_file()
    assert (root / "media/footage/thumbs/AST-FTG-001.png").is_file()

    # 检查转切后时长约 1.5s 且同步进 catalog.json
    meta = json.loads((root / "media/footage/AST-FTG-001.meta.json").read_text(encoding="utf-8"))["meta"]
    assert 1.3 <= meta["durationSec"] <= 1.7
    cat = json.loads((root / "media/catalog.json").read_text(encoding="utf-8"))
    assert len(cat["assets"]) == 1 and cat["assets"][0]["id"] == "AST-FTG-001"

    # 关键词、标签、分辨率检索命中与过滤
    hits = mi.search_local_catalog(root / "media/catalog.json", keywords=["office"], min_width=320)
    assert [h["id"] for h in hits] == ["AST-FTG-001"]
    assert mi.search_local_catalog(root / "media/catalog.json", min_width=1920) == []


def test_ingest_rejects_invalid_license_and_vfr_conversion(tmp_path):
    root = tmp_path / "studio_root"
    root.mkdir()
    raw = make_video(tmp_path / "clip.mp4", w=320, h=180, seconds=1.0, audio=None)

    bad = mi.ingest(root, source=raw, asset_id="AST-BAD", license_str="pirated")
    assert any(i["code"] == "INVALID_LICENSE" for i in bad.issues)

    # 测参考专用资产不会在 commercial_only=True 搜索中返回
    res_ref = mi.ingest(root, source=raw, asset_id="AST-REF-001", license_str="reference-only", tags=["office"])
    assert res_ref.final_status() == "pass"
    assert mi.search_local_catalog(root / "media/catalog.json", keywords=["office"], commercial_only=True) == []
    assert len(mi.search_local_catalog(root / "media/catalog.json", keywords=["office"], commercial_only=False)) == 1

    # 测 VFR→CFR 转码链路输出固定帧率副本
    cfr_out = tmp_path / "cfr.mp4"
    cfr_info = mi.convert_to_cfr(raw, cfr_out, 24)
    assert cfr_out.is_file() and abs(cfr_info["actualFps"] - 24.0) < 0.1


def test_offline_semantic_synonym_search(tmp_path):
    cat = tmp_path / "catalog.json"
    cat.write_text(json.dumps({
        "assets": [
            {
                "id": "AST-DESK-01",
                "type": "video",
                "license": "commercial-ok",
                "source": "private-shoot",
                "tags": ["broll", "audit", "workspace"],
                "notes": "real shot",
                "meta": {"width": 1080, "height": 1920},
            }
        ]
    }), encoding="utf-8")

    # 同义词检索（中文“桌面”→“workspace/broll/desk”）默认命中
    hits = mi.search_local_catalog(cat, keywords=["桌面"], semantic=True)
    assert [h["id"] for h in hits] == ["AST-DESK-01"]
    # 关闭同义词严格字面检索不命中
    assert mi.search_local_catalog(cat, keywords=["桌面"], semantic=False) == []
    # 不相关词依然不误匹配
    assert mi.search_local_catalog(cat, keywords=["激光干涉"], semantic=True) == []
