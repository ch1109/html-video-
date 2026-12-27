"""M4：T07 剪点三通道自动化测算、接触表导出与增量写回测试。"""
import shutil
from pathlib import Path

import pytest

from tools import look_library as lib, look_pages as pages, look_views as views, measure_cuts as mc

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        shutil.copytree(f, dst) if f.name == "pages" else dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


def test_three_channel_measurement_accuracy(tmp_path):
    # 单切点无音轨：N031（3.5s）与 E008（1.9s）
    r_n031 = mc.measure_one(REPO, "N031", contacts_dir=tmp_path)
    assert r_n031["suggestion"]["kind"] == "single"
    assert abs(r_n031["suggestion"]["at"] - 3.5) <= 0.04
    assert r_n031["audio"]["hasAudio"] is False and r_n031["suggestion"]["sound"] is None
    assert len(r_n031["contacts"]) == 1 and Path(r_n031["contacts"][0]).stat().st_size > 1000

    r_e008 = mc.measure_one(REPO, "E008")
    assert r_e008["suggestion"]["kind"] == "single" and abs(r_e008["suggestion"]["at"] - 1.9) <= 0.04
    assert 1.9 in r_e008["code"]["namedCuts"]

    # 九宫格同屏无硬切：N251
    r_n251 = mc.measure_one(REPO, "N251")
    assert r_n251["suggestion"]["kind"] == "na" and r_n251["fusedCuts"] == []

    # 仅简化示意：E010
    r_e010 = mc.measure_one(REPO, "E010")
    assert r_e010["suggestion"]["kind"] == "na" and r_e010["sourceKind"] == "sketch"

    # 带真实音轨校准：N284（3.0s 切点 + 音轨突变）
    r_n284 = mc.measure_one(REPO, "N284")
    assert r_n284["audio"]["hasAudio"] is True and r_n284["audio"]["audioCuts"]
    assert abs(r_n284["suggestion"]["at"] - 3.0) <= 0.04


def test_all_43_t07_items_are_verified_and_honest():
    every = lib.load_all(REPO)
    all_pages = pages.load_all(REPO)
    t07 = [aid for aid, a in sorted(every.items()) if (views.plan(REPO, a) or {}).get("type") == "T07"]
    # 885d4be0 跨库迁移后 T07 由 43 条调整为 36 条，改为动态对照 look_views.ledger 实盘条目
    expected_t07 = sorted(row["id"] for row in views.ledger(REPO) if row["type"] == "T07")
    assert t07 == expected_t07 and len(t07) >= 36

    kinds = {"single": 0, "rhythm": 0, "na": 0}
    for aid in t07:
        p = all_pages.get(aid) or {}
        cuts = [c["cut"] for c in (p.get("cases") or []) if c.get("cut")]
        assert cuts, f"{aid} 缺少核查后的 cut 字段"
        k = cuts[0].get("kind", "single")
        assert k in kinds, f"{aid} 的 cut.kind 非法: {k}"
        kinds[k] += 1
        if aid not in ("N283", "N284"):
            assert cuts[0]["hasAudio"] is False and cuts[0]["sound"] is None, f"{aid} 无音轨不应虚构 sound"

    assert sum(kinds.values()) == len(t07)
    assert all(v > 0 for v in kinds.values()), kinds
    # 确认 N141 既有 story 字段未被覆盖
    n141 = all_pages["N141"]
    assert n141.get("story", {}).get("topic") == "谁打翻了花瓶" and len(n141["cases"][0]["cut"]["cuts"]) == 3


def test_apply_plan_preserves_existing_fields_and_is_idempotent(root):
    plan = [{"id": "N141", "kind": "rhythm", "at": 2.5, "cuts": [2.5, 4.5, 7.5], "hasAudio": False, "note": "保留原有叙事并更新切点"}]
    before_story = pages.load(root, "N141")["story"]
    mc.apply_plan(root, plan)
    mc.apply_plan(root, plan)  # 幂等重跑
    after = pages.load(root, "N141")
    assert after["story"] == before_story
    assert len(after["cases"]) == 1
    assert after["cases"][0]["cut"]["cuts"] == [2.5, 4.5, 7.5]
