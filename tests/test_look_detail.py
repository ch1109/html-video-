"""S31：详情页的拆解内容、提示词、局部借鉴与检索。改动都在临时工作区里跑；对真实资产只读。"""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import pytest

from tools import look_analysis as an, look_library as lib, look_prompts as lp, look_recommend as rec, look_resolve as look

ROOT = Path(__file__).resolve().parent.parent
DRAFT = {"S203": {"oneLine": "导入测试的一句话", "aliases": ["导入测试说法"]}}


@pytest.fixture()
def root(tmp_path):
    for d in ("source", "revisions"):
        shutil.copytree(ROOT / "library" / d, tmp_path / "library" / d)
    shutil.copytree(ROOT / "library/samples", tmp_path / "library/samples", ignore=shutil.ignore_patterns("*.webm", "*.jpg", "*.webp", "*.ogg"))
    for f in ("facets.txt", "facts.json"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    return tmp_path


@pytest.fixture()
def project(root):
    p = root / "projects/P-LOOK"
    (p / "plan").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": "P-LOOK", "title": "测试", "status": "planned", "delivery": {"width": 1920, "height": 1080, "fps": 30}}), "utf-8")
    shot = {"shotId": "SH1", "startFrame": 0, "endFrameExclusive": 300, "scriptText": "一句"}
    (p / "plan/storyboard.json").write_text(json.dumps({"fps": 30, "scenes": [{"sceneId": "SC01", "shots": [shot]}]}), "utf-8")
    return p


# ---------------------------------------------------------------- 导入不破坏已有内容

def test_import_keeps_favorites_recent_pins_and_history(root, project):
    lib.mark(root, favorite="S203")
    lib.mark(root, used="E024")
    look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    state, ctx, hist = lib.user_state(root), look.context(root, project)["sha"], lib.revisions(root, "S203")
    source = {p: p.read_bytes() for p in (root / "library/source").rglob("*") if p.is_file()}

    assert an.import_drafts(root, DRAFT)["saved"] == ["S203"]

    assert lib.user_state(root) == state and look.context(root, project)["sha"] == ctx
    assert lib.revisions(root, "S203")[: len(hist)] == hist
    assert {p: p.read_bytes() for p in source} == source
    assert lib.revisions(root, "S203")[-1]["basis"] == "ai"


def test_import_twice_adds_nothing(root):
    an.import_drafts(root, DRAFT)
    n = len(lib.revisions(root, "S203"))
    assert an.import_drafts(root, DRAFT)["same"] == ["S203"] and len(lib.revisions(root, "S203")) == n


def test_import_never_overwrites_what_the_user_wrote(root):
    a = lib.get(root, "S203")
    lib.save(root, "S203", {"spec": {"oneLine": "我自己写的"}}, base_revision=a["revision"], by="user", basis="human")
    r = an.import_drafts(root, DRAFT)
    spec = lib.get(root, "S203")["spec"]
    assert "oneLine" in r["kept"]["S203"] and spec["oneLine"] == "我自己写的" and spec["aliases"] == ["导入测试说法"]


def test_restore_brings_back_the_old_spec(root):
    before = lib.get(root, "S203")
    an.import_drafts(root, DRAFT)
    lib.restore(root, "S203", before["revision"], base_revision=before["revision"] + 1)
    now = lib.get(root, "S203")
    assert now["spec"] == before["spec"] and now["revision"] == before["revision"] + 2


@pytest.mark.parametrize("spec", [{"plain": "颜色 {c:#123456}"}, {"plain": "在 {t:99} 出现"}, {"plain": "写着 {x:画面里没有这句话}"}])
def test_import_rejects_facts_the_source_does_not_have(spec):
    r = an.import_drafts(ROOT, {"S158": spec}, dry_run=True)
    assert "S158" in r["failed"] and not r["saved"]


# ---------------------------------------------------------------- 提示词

def test_prompt_edit_is_separate_flagged_and_restorable(root):
    base = lp.make(root, "S203")
    assert lp.save_edit(root, "S203", "replica", "zh", "我的版本")["edited"]
    an.import_drafts(root, {"S203": {"core": ["源数据变了"]}})
    now = lp.make(root, "S203")
    assert now["text"] == "我的版本" and now["outdated"]
    assert not lp.save_edit(root, "S203", "replica", "zh", None)["edited"] and base["text"] != "我的版本"


def test_changed_params_reach_every_prompt_that_names_them():
    s = lp.subject(ROOT, "S201")
    color = next(p for p in s["manifest"]["params"] if p["type"] == "color" and str(p["default"]).lower() in lp.make(ROOT, "S201", original=True)["text"].lower())
    t = lp.make(ROOT, "S201", params={color["key"]: "#0a7bc3"}, original=True)["text"].lower()
    assert "#0a7bc3" in t and str(color["default"]).lower() not in t


def test_borrowing_camera_never_brings_color_font_or_material():
    seen = 0
    for aid, a in lib.load_all(ROOT).items():
        dims = (a.get("spec") or {}).get("dims") or {}
        if a["kind"] == "tech" or "camera" not in dims:
            continue
        seen += 1
        text = lp.make(ROOT, aid, "borrow", dims=["camera"], original=True)["text"]
        assert not re.search(r"#[0-9a-fA-F]{3,8}\b", text), aid
        for d in ("color", "type", "material", "graphics"):
            if d in dims and len(dims[d]) > 12:
                assert dims[d] not in text, (aid, d)
    assert seen >= 250


def test_unanalyzed_dim_says_so_instead_of_reusing_the_whole_description(root):
    a = lib.create(root, "style", {"name": "只有一句话的风格", "visual": "整句整体描述不该冒充镜头"})
    r = look.resolve(root, None, {"entries": [{"style": "S203"}, {"style": a["id"], "dims": ["camera"]}]})
    rule = r["segments"][0]["dims"]["camera"]["rule"]
    assert "还没拆解" in rule and "整句整体描述" not in rule


# ---------------------------------------------------------------- 全量内容

@pytest.mark.slow
def test_every_asset_is_analyzed_and_prompts_are_clean():
    g = an.gaps(ROOT)
    assert len(g["items"]) >= 369 and not [r["id"] for r in g["items"] if r["missing"]]
    assert an.check(ROOT)["problems"] == {}


def test_simulated_examples_are_never_called_real():
    for aid in ("T030", "T044", "T046"):
        t = lp.make(ROOT, aid, "html", original=True)["text"]
        assert "模拟" in t and lib.get(ROOT, aid)["spec"]["tech"]["timing"].startswith("待验证")


# ---------------------------------------------------------------- 自然语言检索

@pytest.mark.parametrize("text,want", [
    ("我想找一个镜头不断向前穿越的效果", {"S207"}),
    ("我需要适合产品功能介绍的高级转场", None),
    ("我想让数据像比赛一样动态变化", {"S201", "S211", "E022", "T054"}),
    ("我只想借鉴某种镜头推进方式", None),
])
def test_plain_sentences_find_something_useful(text, want):
    rows = rec.meaning(ROOT, text)
    assert rows and all(r["why"] for r in rows[:5])
    if want:
        assert want & {r["id"] for r in rows[:6]}
    else:
        dim = "transition" if "转场" in text else "camera"
        every = lib.load_all(ROOT)
        assert any((every[r["id"]]["spec"].get("dims") or {}).get(dim) for r in rows[:5])


def test_borrow_sentence_preselects_only_the_camera():
    assert rec.asked_dims("我只想借鉴某种镜头推进方式") == ["camera"]
