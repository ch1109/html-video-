"""Phase 2 战线 2 后端工程提质单元测试。"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

import pytest

from tools import (
    look_api as api,
    look_intake_ft as ft,
    look_library as lib,
    look_pages as pages,
    look_recommend as rec,
    look_views as views,
    look_works as works,
)

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        if f.name in ("pages", "works", "media", "production"):
            shutil.copytree(f, dst, ignore=shutil.ignore_patterns("evidence"))
        else:
            dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


# ---------------------------------------------------------------- 1. N029 / N030 T04 样片打通

@pytest.mark.parametrize("aid,param_key", [("N029", "direction"), ("N030", "exposure")])
def test_n029_n030_t04_full_and_swap_enabled(aid, param_key):
    p = pages.build(REPO, aid)
    assert p["view"]["type"] == "T04"
    assert p["view"]["state"] == "full"
    assert p["view"]["able"]["swap"] is True
    assert p["view"]["able"]["live"] is True
    smp = api.detail(REPO, aid)["sample"]
    assert smp["kind"] == "craft"
    keys = {x["key"] for x in smp["params"]}
    assert {"from", "to", "seconds", "ease", param_key} <= keys
    folder = REPO / "library/samples" / aid
    for name in ("manifest.json", "effect.js", "sample.js", "loop.json", "loop.webm", "poster.jpg"):
        f = folder / name
        assert f.is_file() and f.stat().st_size > 0, (aid, name)
    ev = json.loads((REPO / "library/evidence" / f"{aid}.json").read_text("utf-8"))
    assert ev and ev[-1]["offShare"] <= 0.001


# ---------------------------------------------------------------- 2. 性能与等价性

def test_ledger_performance_and_t02_grading():
    t0 = time.perf_counter()
    rows = views.ledger(REPO)
    dt = time.perf_counter() - t0
    assert len(rows) >= 719
    assert dt < 3.0, f"ledger 耗时 {dt:.2f}s，未压到 3s 内"
    t02 = [r for r in rows if r["type"] == "T02"]
    assert t02 and all("layoutCompare" in r for r in t02)
    assert sum(1 for r in t02 if r["layoutCompare"]) >= 1
    assert any(r["id"] == "S002" and r["layoutCompare"] is True for r in t02)
    # S2-migrate 按 classify-09 裁决迁出 M03 非转场条目后，T04 满血收敛至 60 条
    t04_full = sum(1 for r in rows if r["type"] == "T04" and r["state"] == "full")
    assert t04_full >= 60


def test_similar_cache_returns_identical_copy_and_respects_count():
    a = rec.similar(REPO, "S056", count=6)
    b = rec.similar(REPO, "S056", count=6)
    assert a == b and a is not b
    # 修改返回值不应污染缓存
    a[0]["score"] = -999
    c = rec.similar(REPO, "S056", count=6)
    assert c[0]["score"] != -999
    assert rec.similar(REPO, "S056", count=3) == c[:3]


def test_pages_build_with_near_false_skips_near_styles():
    p = pages.build(REPO, "S002", with_near=False)
    assert p["nearStyles"] == []
    p2 = pages.build(REPO, "S002", with_near=True)
    assert len(p2["nearStyles"]) >= 1


# ---------------------------------------------------------------- 3. X 平台热度支持

def test_look_works_recognizes_x_platform():
    assert "X" in works.VIDEO


# ---------------------------------------------------------------- 4. pages._interactive 新 3 类

def test_pages_interactive_new_three_kinds():
    ce = pages._interactive({
        "kind": "card-expand",
        "title": "卡片展开",
        "guide": "点击卡片原地展开，Esc 收起",
        "cards": [
            {"id": "c-a", "title": "订单明细", "summary": "显示金额与状态", "tag": "可展开", "locked": False},
            {"id": "c-b", "title": "权限受限", "summary": "需审批后查看", "tag": "锁定", "locked": True},
        ],
    })
    assert ce["kind"] == "card-expand" and len(ce["cards"]) == 2 and ce["cards"][1]["locked"] is True

    iv = pages._interactive({
        "kind": "inline-validate",
        "title": "行内校验",
        "guide": "输错当场提示",
        "fields": [
            {"id": "email", "label": "邮箱", "rule": "须含 @", "placeholder": "name@example.com", "example": "hi@studio.cn", "errorHint": "请补全 @ 和域名"},
        ],
    })
    assert iv["kind"] == "inline-validate" and iv["fields"][0]["id"] == "email"

    ts = pages._interactive({
        "kind": "toggle-switch",
        "title": "昼夜切换",
        "guide": "拨动切换主题",
        "modes": [
            {"id": "day", "label": "白天", "theme": "light", "summary": "明亮纸面"},
            {"id": "night", "label": "夜晚", "theme": "dark", "summary": "柔和暗色"},
        ],
        "lockedOption": {"label": "高对比模式", "hint": "需在设置中解锁"},
    })
    assert ts["kind"] == "toggle-switch" and len(ts["modes"]) == 2 and ts["lockedOption"]["label"] == "高对比模式"

    with pytest.raises(lib.LookError, match="只认"):
        pages._interactive({"kind": "unknown-kind", "title": "x", "guide": "g"})
    with pytest.raises(lib.LookError, match="恰有 2 项"):
        pages._interactive({"kind": "toggle-switch", "title": "x", "guide": "g", "modes": [{"id": "only", "label": "一", "theme": "light", "summary": "s"}]})
    with pytest.raises(lib.LookError, match="非空 cards"):
        pages._interactive({"kind": "card-expand", "title": "x", "guide": "g", "cards": []})
    with pytest.raises(lib.LookError, match="非空 fields"):
        pages._interactive({"kind": "inline-validate", "title": "x", "guide": "g", "fields": []})


# ---------------------------------------------------------------- 5. ft scan --kind layout_compare

def _sample_lc(long_title: str = "跨部门年度采购账单里每支付一千元就有一百元没有流向真实履约环节的核验说明"):
    return {
        "content": {
            "eyebrow": "示例",
            "title": "短标题",
            "longTitle": long_title,
            "lead": "同一份内容比较两种排法。",
            "stat": "10%",
            "statLabel": "差异",
        },
        "modes": [
            {"id": "rule-of-thirds", "name": "三分偏置", "hint": "重点放右侧三分线。", "order": [{"step": 1, "label": "看数据", "x": 68, "y": 30}]},
            {"id": "centered-card", "name": "居中卡片", "hint": "居中对称排布。", "order": [{"step": 1, "label": "看标题", "x": 50, "y": 24}]},
        ],
    }


def test_ft_layout_compare_scan_and_idempotent_import(root, tmp_path):
    task_dir = tmp_path / "T02-test" / "交付"
    task_dir.mkdir(parents=True)
    (task_dir / "完成.txt").write_text("T02-test 完成", "utf-8")
    payload = {"任务": "T02-test", "条目": [{"编号": "N003", "layoutCompare": _sample_lc()}]}
    (task_dir / "条目.json").write_text(json.dumps(payload, ensure_ascii=False), "utf-8")

    res = ft.scan(root, tmp_path, str(task_dir), kind="layout_compare")
    assert res["ok"] is True and res["bad"] == []

    # 幂等导入
    r1 = ft.import_layout_compare(root, task_dir, task_id="T02-test")
    assert r1[0]["done"] is True and r1[0]["same"] is False
    r2 = ft.import_layout_compare(root, task_dir, task_id="T02-test")
    assert r2[0]["done"] is True and r2[0]["same"] is True
    assert pages.build(root, "N003")["layoutCompare"]["modes"][0]["id"] == "rule-of-thirds"

    # 反例：longTitle < 24 字被拦截
    bad_dir = tmp_path / "T02-bad" / "交付"
    bad_dir.mkdir(parents=True)
    (bad_dir / "完成.txt").write_text("bad", "utf-8")
    bad_payload = {"任务": "T02-bad", "条目": [{"编号": "N003", "layoutCompare": _sample_lc("不够长的标题")}]}
    (bad_dir / "条目.json").write_text(json.dumps(bad_payload, ensure_ascii=False), "utf-8")
    bad_res = ft.scan(root, tmp_path, str(bad_dir), kind="layout_compare")
    assert bad_res["ok"] is False and any(">= 24" in x for x in bad_res["bad"])
