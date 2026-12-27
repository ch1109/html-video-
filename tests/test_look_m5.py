"""Wave 2 · M5 四大专用主画面（T02/T05/T11/T12）与 E125 交互沙盒后端契约测试。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import look_api as api, look_catalog as cat, look_library as lib, look_pages as pages, look_taxonomy as tax, look_views as views

REPO = Path(__file__).resolve().parents[1]


def test_m5_all_pages_and_catalog_checks_pass():
    assert pages.check(REPO) == []
    assert views.check(REPO) == []


def test_m5_s002_t02_layout_compare():
    p = pages.build(REPO, "S002")
    assert p["view"]["type"] == "T02"
    assert p["view"]["state"] == "full"
    assert p["view"]["able"]["layoutCompare"] is True
    lc = p["layoutCompare"]
    assert lc and lc["content"]["longTitle"] and len(lc["modes"]) == 2
    assert {m["id"] for m in lc["modes"]} == {"swiss-asym", "centered-card"}
    for m in lc["modes"]:
        assert len(m["order"]) >= 3
        for s in m["order"]:
            assert 0 <= s["x"] <= 100 and 0 <= s["y"] <= 100


def test_m5_n069_t05_grade_notes_and_strict_c05_near_styles():
    p = pages.build(REPO, "N069")
    assert p["view"]["type"] == "T05"
    assert p["view"]["state"] == "full"
    assert p["view"]["able"]["pair"] is True
    gn = p["gradeNotes"]
    assert gn and gn["summary"]
    assert {c["zone"] for c in gn["checks"]} == {"skin", "shadow", "highlight", "accent"}
    # 相近风格铁律：严禁跨库凑数，只能推 C05 同库，且封面必须取调色后效果图（含波次二B新增 N358）
    assert len(p["nearStyles"]) >= 3
    assert {"N070", "N181", "N271"} <= {c["styleId"] for c in p["nearStyles"]}
    for c in p["nearStyles"]:
        assert tax.place(REPO, lib.get(REPO, c["styleId"]))["lib"] == "C05"
        assert "after-" in (c.get("imageUrl") or c.get("posterUrl") or ""), c


def test_m5_e125_t11_interactive_sample_and_assets():
    p = pages.build(REPO, "E125")
    assert p["view"]["type"] == "T11"
    assert p["view"]["state"] == "full"
    assert p["view"]["able"]["interactive"] is True
    inter = p["interactive"]
    assert inter and inter["kind"] == "drag-snap"
    assert set(inter["states"]) == {"idle", "dragging", "hover", "dropped", "cancelled", "error"}
    assert len(inter["items"]) >= 2 and len(inter["zones"]) >= 2

    folder = REPO / "library/samples/E125"
    for name in ("manifest.json", "sample.js", "effect.js", "loop.json", "loop.webm", "poster.jpg"):
        f = folder / name
        assert f.is_file() and f.stat().st_size > 0, name
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    assert manifest["interactive"] is True
    assert api.detail(REPO, "E125")["sample"]["interactive"] is True
    assert api.detail(REPO, "S056")["sample"]["interactive"] is False
    assert (REPO / "library/evidence/E125.json").is_file()
    assert any(x["entry"] == "M06-02" and x["asset"] == "E125" for x in cat.links(REPO))


def test_m5_s056_t12_template_meta_and_five_views_preserved():
    p = pages.build(REPO, "S056", view="T12")
    assert p["view"]["type"] == "T12"
    assert p["view"]["state"] == "full"
    assert p["view"]["able"]["live"] is True
    meta = p["templateMeta"]
    manifest = json.loads((REPO / "library/samples/S056/manifest.json").read_text("utf-8"))
    assert [s["key"] for s in meta["slots"]] == [x["key"] for x in manifest["params"]]
    assert meta["locked"] and meta["deps"] and meta["outputNote"]
    # 既有 5 个入口与结构零丢失
    others = [x["type"] for x in p["view"]["others"]]
    assert {"T01", "T03", "T06", "T10", "T12"} <= set(others)
    assert p["story"] and p["camera"] and len(p["cases"]) >= 4 and len(p["variants"]) == 3 and len(p["comparisons"]) >= 3


def test_m5_degradation_rules_for_missing_pair_and_noninteractive():
    empty = dict.fromkeys(("still", "pair", "moving", "join", "film", "segments", "cut", "cutNa", "live", "swap", "interactive", "layoutCompare", "audio", "scene", "story", "camera", "text"), False)
    assert views.proof("T05", {**empty, "still": True}) == ("part", "没有处理前的原图，只能看结果，不能比前后")
    assert views.proof("T11", {**empty, "moving": True}) == ("part", "只有录好的演示，还不能动手试")
    assert views.proof("T11", {**empty, "interactive": True}) == ("full", "")
    assert views.proof("T12", {**empty, "live": True}) == ("full", "")


@pytest.mark.parametrize("patch,match", [
    ({"layoutCompare": {"content": {"title": "短", "longTitle": "长"}, "modes": [{"id": "only", "name": "单排法", "order": []}]}}, "至少需要 2 种排法"),
    ({"layoutCompare": {"content": {"title": "短", "longTitle": "长"}, "modes": [{"id": "a", "name": "一", "order": [{"step": 1, "label": "超", "x": 120, "y": 10}]}, {"id": "b", "name": "二", "order": []}]}}, "0 到 100"),
    ({"gradeNotes": {"summary": "概述", "checks": [{"zone": "bg", "label": "错", "before": "前", "after": "后"}]}}, "zone"),
    ({"interactive": {"kind": "drag-snap", "title": "t", "guide": "g", "items": [{"id": "a", "label": "x", "group": "v"}], "zones": [{"id": "z", "label": "y", "accept": "v", "x": 50, "y": 50}], "states": ["bogus"]}}, "未知状态"),
    ({"interactive": {"kind": "drag-snap", "title": "t", "guide": "g", "items": [], "zones": [{"id": "z", "label": "y", "accept": "v", "x": 50, "y": 50}]}}, "非空"),
    ({"templateMeta": {"slots": [], "locked": [], "deps": [], "outputNote": "x"}}, "至少需要 1 个槽位"),
])
def test_m5_schema_rejects_invalid_payloads(patch, match):
    with pytest.raises(lib.LookError, match=match):
        pages.clean(REPO, {"id": "S037", **patch})
