"""波次二A 工程升级单测：4 种新 T11 交互原语与 5 套新 T02 版式预设校验（含 ft 通道兼容性）。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import look_intake_ft as ft, look_library as lib, look_pages as pages

ROOT = Path(__file__).resolve().parent.parent


def _write_json(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), "utf-8")


# ---------------------------------------------------------------- 4 种新 T11 交互原语

def test_new_interactive_primitives_valid():
    """四种新原语（scroll-drive / hover-focus / compare-wipe / skeleton-load）全部通过 _interactive 校验。"""
    sd = pages._interactive({
        "kind": "scroll-drive",
        "title": "下潜深度驱动",
        "guide": "拖动模拟滚动进度，观察各深度停靠阶段。",
        "axis": "depth",
        "subject": "探测器",
        "stops": [
            {"id": "surface", "label": "海面", "at": 0, "detail": "浅蓝透光区"},
            {"id": "mid", "label": "中层", "at": 50, "detail": "光线迅速减弱"},
            {"id": "deep", "label": "深海锁定区", "at": 100, "detail": "暂不可直跳", "locked": True},
        ],
    })
    assert sd["kind"] == "scroll-drive" and sd["axis"] == "depth" and len(sd["stops"]) == 3
    assert sd["states"] == list(pages.INTERACT_STATES)

    hf = pages._interactive({
        "kind": "hover-focus",
        "title": "工具坞邻项让位",
        "guide": "悬停或点击体验缩放与让位。",
        "variant": "dock",
        "items": [
            {"id": "a", "label": "画笔", "tag": "常用", "detail": "主绘制工具"},
            {"id": "b", "label": "橡皮", "detail": "擦除笔画"},
            {"id": "c", "label": "图层锁", "detail": "当前禁用不可选", "disabled": True},
        ],
    })
    assert hf["kind"] == "hover-focus" and hf["variant"] == "dock" and hf["items"][2]["disabled"] is True

    cw = pages._interactive({
        "kind": "compare-wipe",
        "title": "改版前后擦除",
        "guide": "拖动中线比较两版结构差异。",
        "beforeLabel": "旧版",
        "afterLabel": "新版",
        "stops": [
            {"id": "head", "label": "页头层级", "at": 25, "before": "信息拥挤", "after": "留白清晰"},
            {"id": "lock", "label": "归档区", "at": 80, "before": "不可编辑", "after": "锁定对照", "locked": True},
        ],
    })
    assert cw["kind"] == "compare-wipe" and cw["beforeLabel"] == "旧版" and len(cw["stops"]) == 2

    sk = pages._interactive({
        "kind": "skeleton-load",
        "title": "骨架渐进加载",
        "guide": "切换正常或失败模式观察过渡。",
        "blocks": [
            {"id": "hero", "kind": "hero", "title": "头图区", "meta": "优先显现"},
            {"id": "c1", "kind": "card", "title": "卡片一", "meta": "正常加载"},
            {"id": "c2", "kind": "stat", "title": "指标块", "meta": "模拟失败节点", "fail": True},
        ],
        "modes": [
            {"id": "normal", "label": "正常加载"},
            {"id": "error", "label": "模拟失败重试"},
        ],
    })
    assert sk["kind"] == "skeleton-load" and len(sk["blocks"]) == 3 and sk["blocks"][2]["fail"] is True


@pytest.mark.parametrize("payload,expect", [
    ({"kind": "scroll-drive", "title": "t", "guide": "g", "axis": "diag", "stops": [
        {"id": "s1", "label": "一", "at": 0, "detail": "d"},
        {"id": "s2", "label": "二", "at": 50, "detail": "d"},
        {"id": "s3", "label": "三", "at": 100, "detail": "d"},
    ]}, "axis"),
    ({"kind": "scroll-drive", "title": "t", "guide": "g", "stops": [
        {"id": "s1", "label": "一", "at": 0, "detail": "d"},
        {"id": "s2", "label": "二", "at": 50, "detail": "d"},
    ]}, "至少需要 3 个"),
    ({"kind": "scroll-drive", "title": "t", "guide": "g", "stops": [
        {"id": "s1", "label": "一", "at": -5, "detail": "d"},
        {"id": "s2", "label": "二", "at": 50, "detail": "d"},
        {"id": "s3", "label": "三", "at": 100, "detail": "d"},
    ]}, "0 到 100"),
    ({"kind": "hover-focus", "title": "t", "guide": "g", "variant": "bad", "items": [
        {"id": "a", "label": "a", "detail": "d"},
        {"id": "b", "label": "b", "detail": "d"},
        {"id": "c", "label": "c", "detail": "d"},
    ]}, "variant"),
    ({"kind": "hover-focus", "title": "t", "guide": "g", "variant": "dock", "items": [
        {"id": "a", "label": "a", "detail": "d"},
        {"id": "b", "label": "b", "detail": "d"},
    ]}, "至少需要 3 项"),
    ({"kind": "compare-wipe", "title": "t", "guide": "g", "beforeLabel": "前", "afterLabel": "", "stops": [
        {"id": "c1", "label": "一", "at": 20, "before": "b", "after": "a"},
        {"id": "c2", "label": "二", "at": 80, "before": "b", "after": "a"},
    ]}, "beforeLabel"),
    ({"kind": "compare-wipe", "title": "t", "guide": "g", "beforeLabel": "前", "afterLabel": "后", "stops": [
        {"id": "c1", "label": "一", "at": 20, "before": "b", "after": "a"},
    ]}, "至少需要 2 个"),
    ({"kind": "skeleton-load", "title": "t", "guide": "g", "blocks": [
        {"id": "b1", "kind": "card", "title": "一", "meta": "m"},
        {"id": "b2", "kind": "card", "title": "二", "meta": "m"},
    ], "modes": [{"id": "n", "label": "正常"}, {"id": "e", "label": "失败"}]}, "至少需要 3 块"),
    ({"kind": "skeleton-load", "title": "t", "guide": "g", "blocks": [
        {"id": "b1", "kind": "badkind", "title": "一", "meta": "m"},
        {"id": "b2", "kind": "card", "title": "二", "meta": "m"},
        {"id": "b3", "kind": "card", "title": "三", "meta": "m"},
    ], "modes": [{"id": "n", "label": "正常"}, {"id": "e", "label": "失败"}]}, "kind"),
    ({"kind": "skeleton-load", "title": "t", "guide": "g", "blocks": [
        {"id": "b1", "kind": "card", "title": "一", "meta": "m"},
        {"id": "b2", "kind": "card", "title": "二", "meta": "m"},
        {"id": "b3", "kind": "card", "title": "三", "meta": "m"},
    ], "modes": [{"id": "n", "label": "正常"}]}, "至少需要 2 种"),
])
def test_new_interactive_primitives_reject_invalid(payload: dict, expect: str):
    with pytest.raises(lib.LookError, match=expect):
        pages._interactive(payload)


def test_existing_interactive_primitives_unchanged():
    """原有四种原语仍可正常校验，保持零破坏。"""
    assert pages._interactive({
        "kind": "drag-snap", "title": "拖放", "guide": "拖放指引",
        "items": [{"id": "a", "label": "卡", "group": "g1"}],
        "zones": [{"id": "z1", "label": "区", "accept": "g1", "x": 50, "y": 50}],
    })["kind"] == "drag-snap"
    assert pages._interactive({
        "kind": "card-expand", "title": "展开", "guide": "展开指引",
        "cards": [{"id": "c1", "title": "卡", "summary": "内容", "tag": "t"}],
    })["kind"] == "card-expand"
    assert pages._interactive({
        "kind": "inline-validate", "title": "校验", "guide": "校验指引",
        "fields": [{"id": "f1", "label": "邮箱", "rule": "email", "placeholder": "p", "example": "a@b.cn", "errorHint": "错"}],
    })["kind"] == "inline-validate"
    assert pages._interactive({
        "kind": "toggle-switch", "title": "切换", "guide": "切换指引",
        "modes": [{"id": "m1", "label": "浅", "theme": "light", "summary": "s"}, {"id": "m2", "label": "深", "theme": "dark", "summary": "s"}],
    })["kind"] == "toggle-switch"


# ---------------------------------------------------------------- 5 套新 T02 版式预设

@pytest.mark.parametrize("aid,preset", [
    ("S001", "zen-margin"),
    ("S003", "bauhaus-geo"),
    ("S078", "editorial-spread"),
    ("S096", "four-panel-comic"),
    ("S065", "infographic-flow"),
])
def test_new_t02_presets_pass_pages_and_ft_scan(tmp_path: Path, aid: str, preset: str):
    """五套新 T02 预设直接通过 pages._layout_compare 与 ft.scan_layout_compare。"""
    work = tmp_path / "work"
    d = work / "任务" / "T02-W2TEST" / "交付"
    lc = {
        "content": {
            "eyebrow": "版式对照",
            "title": "同一组内容两种排法",
            "longTitle": "这是一段超过二十四个字的长中文标题用来检验各版式在手机端与桌面端是否溢出",
            "lead": "只改网格结构、字级与留白节奏，不改动文案内容。",
            "stat": "42%",
            "statLabel": "视线首落",
            "imageNote": "示意图占位",
            "items": [
                {"label": "字级", "value": "主副差 2 倍"},
                {"label": "留白", "value": "四成空域"},
            ],
        },
        "modes": [
            {"id": preset, "name": "预设排法", "hint": "按主结构排布", "order": [{"step": 1, "label": "标题", "x": 20, "y": 25}, {"step": 2, "label": "重点", "x": 75, "y": 60}]},
            {"id": "dense-stack", "name": "紧凑堆叠", "hint": "对照平铺", "order": [{"step": 1, "label": "顶部", "x": 50, "y": 20}]},
        ],
    }
    assert pages._layout_compare(lc)["modes"][0]["id"] == preset
    _write_json(d / "条目.json", {"任务": "T02-W2TEST", "条目": [{"编号": aid, "layoutCompare": lc}]})
    (d / "完成.txt").write_text("ok\n", "utf-8")
    res = ft.scan_layout_compare(ROOT, d, task_id="T02-W2TEST")
    assert res["ok"] is True, res["bad"]


def test_new_t02_css_presets_exist():
    parts = [ROOT / "workbench/look-v2.css", ROOT / "workbench/styles/isolated/demo-sandbox.css"]
    css = "\n".join(p.read_text("utf-8") for p in parts if p.is_file())
    for preset in ("zen-margin", "bauhaus-geo", "editorial-spread", "four-panel-comic", "infographic-flow"):
        assert f".lk2-ly-canvas.is-{preset}" in css
