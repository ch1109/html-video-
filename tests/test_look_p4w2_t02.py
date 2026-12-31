"""Phase 4 第二波：T02 8 条零冲突 V02/V03 layoutCompare（对齐 main f02b66c2 16→24）与 T05 剩余 6 条 part 核查单测。"""
from __future__ import annotations

import json
import re
from pathlib import Path

from tools import look_intake_ft as ft, look_library as lib, look_pages as pages, look_views as views

ROOT = Path(__file__).resolve().parents[1]
TARGETS = ("S006", "S007", "S008", "S015", "S018", "S077", "S080", "S086")
EXISTING_WITH_COPY = ("S006", "S007", "S008", "S015", "S018")
MAIN_PRESETS = (
    "swiss-asym",
    "centered-card",
    "rule-of-thirds",
    "whitespace-focus",
    "title-reserve",
    "color-split",
    "bento-grid",
    "even-grid",
    "dense-stack",
    "sidebar-notes",
    "giant-crop",
    "archive-card",
    "retro-newspaper",
    "classic-desktop",
    "zen-margin",
    "bauhaus-geo",
    "editorial-spread",
    "four-panel-comic",
    "infographic-flow",
)
NEW_8_PRESETS = (
    "memphis-pop",
    "glass-frost",
    "neumorph-soft",
    "terminal-cli",
    "blueprint-grid",
    "promo-burst",
    "corp-blue",
    "constructivist-diag",
)


def _t02_css() -> str:
    parts = [ROOT / "workbench/look-v2.css", ROOT / "workbench/styles/isolated/demo-sandbox.css"]
    return "\n".join(p.read_text("utf-8") for p in parts if p.is_file())


def test_p4w2_t02_8_layout_compare_valid_and_safe() -> None:
    css = _t02_css()
    for aid in TARGETS:
        data = pages.load(ROOT, aid)
        assert data is not None, f"缺少页面文件：{aid}"
        lc_raw = data.get("layoutCompare")
        assert isinstance(lc_raw, dict), f"{aid} 缺少 layoutCompare"
        lc = pages._layout_compare(lc_raw)
        assert len(lc["content"]["longTitle"]) >= 24, f"{aid} longTitle 不足 24 字"
        assert len(lc["modes"]) >= 2, f"{aid} modes 少于 2 个"
        bad, _ = ft._check_text_safety(lc_raw)
        assert not bad, f"{aid} 安全/空话校验未通过：{bad}"
        for mode in lc["modes"]:
            assert f".lk2-ly-canvas.is-{mode['id']}" in css, f"CSS 缺少预设 .lk2-ly-canvas.is-{mode['id']}"
            steps = [pt["step"] for pt in mode["order"]]
            assert steps == sorted(steps) and steps and steps[0] == 1, f"{aid}/{mode['id']} order 步骤非法"
            for pt in mode["order"]:
                assert 0 <= pt["x"] <= 100 and 0 <= pt["y"] <= 100
        pages.clean(ROOT, data)


def test_p4w2_t02_preserves_existing_copy_fields() -> None:
    required_keys = ("definition", "fitLimit", "whyItWorks", "generalPromptZh", "coreTraits", "howToMake", "commonPitfalls")
    for aid in EXISTING_WITH_COPY:
        data = pages.load(ROOT, aid)
        assert data is not None
        for k in required_keys:
            assert data.get(k), f"{aid} 原有字段 {k} 被意外清空或丢失"


def test_p4w2_t02_css_keeps_main_19_and_adds_8_presets() -> None:
    css = _t02_css()
    for preset in MAIN_PRESETS:
        assert f".lk2-ly-canvas.is-{preset}" in css, f"main 已有预设被改动或删除：{preset}"
    for preset in NEW_8_PRESETS:
        assert re.search(rf"\.lk2-ly-canvas\.is-{re.escape(preset)}\b", css), f"缺少新增预设：{preset}"
        if preset != "terminal-cli":
            assert f".lk2-ly-canvas.is-{preset} .lk2-ly-inner" in css


def test_p4w2_t02_total_count_reaches_24() -> None:
    count = 0
    for f in (ROOT / "library/pages").glob("*.json"):
        d = json.loads(f.read_text("utf-8"))
        if d.get("layoutCompare"):
            count += 1
    assert count >= 24, f"预期 T02 layoutCompare 至少 24 条（main 16 + 本分支 8），实际 {count}"


def test_p4w2_t05_remaining_6_part_guarded_by_library_default() -> None:
    """确认 T05 剩余 6 条 part 确属库级默认/共享条目约束，experience.csv 未误伤。"""
    exp = views.table(ROOT)
    assert exp["M04-05"]["type"] == "T05"
    assert views.by_lib(ROOT)["M04"]["type"] == "T05"
    assert views.by_lib(ROOT)["C03"]["type"] == "T05"
    items = lib.load_all(ROOT)
    for aid in ("S013", "S125", "S147", "S152", "S210", "N191"):
        plan = views.plan(ROOT, items[aid])
        assert plan is not None and plan["type"] == "T05"
