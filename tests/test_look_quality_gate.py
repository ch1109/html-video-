"""详情页 v2 四档质量分层防退化门禁测试。"""
from __future__ import annotations

from pathlib import Path

from tools import (
    look_atlas as atlas,
    look_catalog as cat,
    look_pages as pages,
    look_views as views,
    look_works as works,
)

REPO = Path(__file__).resolve().parent.parent


def test_all_five_library_checks_clean() -> None:
    assert atlas.check(REPO) == []
    assert cat.check(REPO) == []
    assert pages.check(REPO) == []
    assert works.check(REPO) == []
    assert views.check(REPO) == []


def test_quality_gate_baselines_locked() -> None:
    # 图谱 01 域：1397 全量已考据，doubt 清零
    st01 = atlas.status(REPO, "01")
    assert st01["states"]["doubt"] == 0
    assert st01["states"]["raw"] == 0
    assert atlas.status(REPO)["studied"] == atlas.status(REPO)["total"]

    rep = pages.quality_report(REPO)
    tiers = rep["tiers"]
    # S 风格双语完整度底线
    assert rep["sTotal"] >= 240
    assert rep["sBilingual"]["enName"] >= 240
    assert rep["sBilingual"]["definition"] >= 235
    assert rep["sBilingual"]["whyItWorks"] >= 235
    assert rep["sBilingual"]["generalPromptZh"] >= 235
    assert rep["sBilingual"]["generalPromptEn"] >= 235

    # 四档质量防退化底线（S+A 合计 >= 1200，C 档不超过 75）
    assert tiers["S"] >= 150
    assert tiers["S"] + tiers["A"] >= 1200
    assert tiers["C"] <= 75

    # 12 类视图 full 覆盖率硬门禁
    v = rep["views"]
    for full_kind in ("T01", "T02", "T06", "T09", "T12"):
        assert v[full_kind]["full"] == v[full_kind]["total"], f"{full_kind} 必须保持 100% full: {v[full_kind]}"
    assert v["T08"]["full"] >= 127 and v["T08"]["none"] == 0, f"T08 真实作品基线退化或出现空证据: {v['T08']}"
    assert v["T11"]["full"] >= 28
    assert v["T10"]["full"] >= 42
