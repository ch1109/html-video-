"""S11-T1 开工上下文包：只从现有文件生成、路径真实存在、篇幅受控、任务相关条目排前。"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from tools import brief, ops_registry as reg

ROOT = Path(__file__).resolve().parents[1]


def _paths(text: str) -> list[str]:
    return [t for t in re.findall(r"`([^`\s]+)`", text) if "/" in t and not re.search(r"[<>*{}]", t)]


def test_default_brief_covers_sections_within_budget():
    out = brief.build(ROOT)
    text = out["text"]
    assert out["chars"] == len(text) <= brief.DEFAULT_MAX_CHARS
    for head in ("## 用户审美红线与偏好", "## 风格", "## 素材库", "## 引擎与本机工具", "## 按需展开阅读"):
        assert head in text, head
    assert "AP-013" in text and "STYLE-002@1.0.0［approved］" in text


def test_every_referenced_path_exists():
    text = brief.build(ROOT, max_chars=30000)["text"]
    paths = _paths(text)
    assert len(paths) >= 20
    missing = [p for p in paths if not (ROOT / p).exists()]
    assert missing == []


def test_query_ranks_relevant_recipe_first():
    text = brief.build(ROOT, query="两种税率对比", max_chars=30000)["text"]
    recipes = text.split("## 场景配方")[1]
    first = re.search(r"`scenes/(SCN-[^`]+)`", recipes).group(1)
    assert first == "SCN-lightbox-balance"
    steps = brief.build(ROOT, query="合规流程步骤", max_chars=30000)["text"].split("## 场景配方")[1]
    assert re.search(r"`scenes/(SCN-[^`]+)`", steps).group(1) == "SCN-lightbox-steps"


@pytest.mark.parametrize("limit", [2000, 4000, 8000])
def test_small_budget_truncates_and_says_so(limit):
    out = brief.build(ROOT, max_chars=limit)
    assert out["chars"] <= limit
    if out["truncated"]:
        assert "已截断" in out["text"] or "已省略" in out["text"]


@pytest.mark.parametrize("focus", ["full", "sketch", "revise"])
def test_director_hint_in_every_focus(focus):
    text = brief.build(ROOT, focus=focus, max_chars=2000)["text"]
    assert f"`{brief.DIRECTOR_DOC}`：{brief.DIRECTOR_HINTS[focus]}" in text
    assert (ROOT / brief.DIRECTOR_DOC).is_file()
    assert len(brief.DIRECTOR_HINTS[focus]) + len(brief.DIRECTOR_DOC) < 300


def test_project_section_and_op():
    out = reg.call("studio.brief", {"projectId": "PROJECT-S4-REUSE-1", "maxChars": 30000}, reg.Ctx(caller="test"))
    text = out["result"]["text"]
    assert out["ok"] and "## 项目现状 PROJECT-S4-REUSE-1" in text and "状态 " in text
    assert reg.OPS["studio.brief"].level == "read"
