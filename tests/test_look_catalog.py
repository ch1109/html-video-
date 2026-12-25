"""S34：目录 2.1、归属迁移、条目搜索、通用字段、单独借用的规则。"""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import pytest

from scripts import s34_migrate as mig
from tools import look_api, look_catalog as cat, look_library as lib, look_recommend as rec, look_resolve as look, look_rules as rules, look_taxonomy as tax

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def root(tmp_path):
    for d in ("source", "revisions", "catalog"):
        shutil.copytree(ROOT / "library" / d, tmp_path / "library" / d)
    for f in ("taxonomy.json", "placement.txt", "facets.txt"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    return tmp_path


def names(rows):
    return [r["name"] for r in rows]


def hits(lib_id, **want):
    """按库内三个字段筛主例。键是字段名里的一段，值是取值。"""
    d = cat.load(ROOT)
    L = next(x for x in d["libraries"] if x["id"] == lib_id)
    at = [next(n for n, f in enumerate(L["facets"]) if v in f["values"]) for v in want.values()]
    return [e["name"] for e in d["entries"] if e["lib"] == lib_id and all(e["values"][n] == v for n, v in zip(at, want.values()))]


# ---------------------------------------------------------------- T21–T27 目录

def test_counts_match_the_spec_and_no_media_is_invented():
    d = cat.load(ROOT)
    assert [len(d[k]) for k in ("groups", "libraries", "entries", "tasks", "common", "measured", "illustration")] == [6, 34, 393, 12, 91, 16, 96]
    assert len({e["id"] for e in d["entries"]}) == 393
    assert sum(len(x["facets"]) for x in d["libraries"]) == 102 and sum(len(e["values"]) for e in d["entries"]) == 1179
    assert sum(len(x["advanced"]) for x in d["libraries"]) == 82
    assert cat.check(ROOT) == []
    assert not any(k in e for e in cat.browse(ROOT)["entries"] for k in ("media", "cover", "poster"))


def test_every_entry_can_be_found_by_its_own_three_fields():
    d = cat.load(ROOT)
    for e in d["entries"]:
        same = [x["id"] for x in d["entries"] if x["lib"] == e["lib"] and x["values"] == e["values"]]
        assert e["id"] in same
        L = next(x for x in d["libraries"] if x["id"] == e["lib"])
        assert all(v in f["values"] for f, v in zip(L["facets"], e["values"]))


def test_named_field_combinations_hit_only_the_expected_entry():
    assert hits("C02", a="固定", b="焦点") == ["移焦"]
    assert hits("M03", a="任意", b="间隔") == ["淡黑间隔"]
    assert hits("D01", a="声音", b="提前") == ["J 切"]
    assert hits("A04", a="相位") == ["单声道兼容"]
    assert hits("X04", a="语音", b="错位") == ["口型同步"]


def test_unlabelled_fields_never_count_as_a_match(root):
    f = cat.fields(root)
    assert len(f["open"]) + len(f["waiting"]) == 107 and f["advanced"] == 82
    ids = lib.all_ids(root)
    assert cat.sift(root, ids, {"g51": ["无人"]}) == (set(), len(ids))
    (root / "library/catalog/marks.txt").write_text("S001 g51 无人\nS002 g51 露脸\n", "utf-8")
    assert cat.sift(root, ids, {"g51": ["无人"]}) == ({"S001"}, len(ids) - 2)
    assert cat.sift(root, ids, {}, {"g51": ["露脸"]}) == ({"S001"}, len(ids) - 2)
    note = {}
    assert [r["id"] for r in rec.search(root, "不要人物", report=note)] == ["S001"] and note["unknown"] == len(ids) - 2


def test_zero_is_a_value_and_unknown_is_not_zero(root, monkeypatch):
    monkeypatch.setattr(cat, "marks", lambda _: {"S001": {"m06": 0}, "S002": {"license": "own"}, "S003": {"license": "unknown"}, "S004": {"license": "reference"}})
    assert cat.sift(root, ["S001", "S002"], cat.parse_marks("m06:0-0")) == ({"S001"}, 1)
    assert cat.sift(root, ["S001", "S002", "S003", "S004"], cat.parse_marks("license:commercial")) == ({"S002"}, 2)


def test_old_illustration_words_all_resolve_without_swapping():
    d = cat.load(ROOT)
    rows = [cat.history(ROOT, x["name"]) for x in d["illustration"]]
    assert all(any(r["id"] == x["id"] for r in got) for x, got in zip(d["illustration"], rows))
    assert sum(bool(x["entry"]) for x in d["illustration"]) == 72
    assert cat.find(ROOT, "银尖细描") == [] and cat.history(ROOT, "银尖细描")[0]["entry"] is None


def test_twelve_tasks_resolve_and_nothing_is_preselected():
    d = cat.browse(ROOT)
    ids = {e["id"] for e in d["entries"]}
    assert len(d["tasks"]) == 12 and all(set(t["ids"]) <= ids for t in d["tasks"])
    blue = next(t for t in d["tasks"] if "蓝色绘本" in t["name"])
    assert blue["ids"][:3] == ["V01-02", "V01-03", "V01-09"]
    res = look.resolve(ROOT, None, {"entries": [{"rules": [{"ref": i} for i in blue["ids"][:3]]}]})
    assert res["blocked"] and "SAME_KIND" in {c["code"] for c in res["conflicts"]}


# ---------------------------------------------------------------- T04、T05 搜索

@pytest.mark.parametrize("q, hit", [("E008", "E008"), ("关门接开门", "E008"), ("J-Cut", "E010"), ("声音先入", "E010")])
def test_known_phrases(q, hit):
    assert hit in [r["id"] for r in rec.search(ROOT, q)][:3]


def test_negated_page_turning_is_excluded_from_results():
    rows = rec.search(ROOT, "杂志感政策动画，不翻页")
    assert rows and not any("翻页" in rec.asset_concepts(lib.get(ROOT, r["id"])) for r in rows)


def test_words_it_does_not_know_are_handed_back_not_dropped():
    r = rec.recommend(ROOT, "杂志感政策动画，不翻页，要有薄荷味，不要紫砂壶")
    assert r["items"] and r["unheard"] == ["要有薄荷味", "不要紫砂壶"]
    assert rec.recommend(ROOT, "给政策口播找克制的杂志感解释动画，保留出处，不翻页")["unheard"] == []


def test_entry_names_find_their_demo_assets():
    demo = next(x for x in cat.links(ROOT) if x["role"] == "demo")
    assert demo["asset"] in [r["id"] for r in rec.search(ROOT, cat.entries(ROOT)[demo["entry"]]["name"])]


# ---------------------------------------------------------------- T02、T34 迁移与回滚

def test_migration_is_repeatable_and_rollback_restores(root, capsys):
    (root / "library/catalog/switch.json").unlink(missing_ok=True)
    run = lambda k: (mig.main([f"--{k}", "--root", str(root)]), json.loads(capsys.readouterr().out))[1]["当前归属摘要"]
    before = mig.digest(mig.placed(root))
    first = run("apply")
    assert first != before and run("apply") == first
    a = lib.create(root, "craft", {"name": "新收录", "summary": "迁移后新增", "lib": "C04", "sub": "道具"})
    lib.save(root, "S094", {"lib": "V07", "sub": "手作"}, base_revision=lib.get(root, "S094")["revision"])
    run("rollback")
    assert tax.place(root, lib.get(root, "N003"))["lib"] == "V03"
    left = {k: v for k, v in mig.placed(root).items() if k not in (a["id"], "S094")}
    assert mig.digest(left) == mig.digest({k: v for k, v in mig.compare(ROOT)[0].items() if k != "S094"}), "回滚后其余归属应与迁移前完全一致"
    assert lib.get(root, a["id"])["name"] == "新收录" and tax.place(root, lib.get(root, "S094"))["lib"] == "V07"
    run("apply")
    assert tax.place(root, lib.get(root, "S094"))["lib"] == "V07", "用户自己改过的归属优先于新表"


def test_dry_run_lists_every_old_id_and_changes_nothing(root):
    before = mig.digest(mig.placed(root))
    out = mig.write_table(root, root / "migration.csv")
    text = (root / "migration.csv").read_text("utf-8-sig")
    assert out["全部旧编号"] == len(lib.all_ids(root)) and all(f"\n{i}," in text for i in lib.all_ids(root))
    assert mig.digest(mig.placed(root)) == before


def test_moved_entries_keep_the_old_library_as_related():
    old, new = mig.compare(ROOT)
    for i in old:
        if old[i]["lib"] != new[i]["lib"]:
            assert old[i]["lib"] in new[i]["also"], f"{i} 从旧库里找不到了"


# ---------------------------------------------------------------- 快照缓存

def test_snapshot_sees_new_revisions_and_is_safe_to_change(root):
    a = lib.load_all(root)
    a["S001"]["name"] = "被改坏"
    assert lib.load_all(root)["S001"]["name"] != "被改坏"
    lib.save(root, "S001", {"name": "新名字"}, base_revision=a["S001"]["revision"])
    assert lib.load_all(root)["S001"]["name"] == "新名字"
    n = lib.create(root, "craft", {"name": "甲", "summary": "乙"})["id"]
    assert n in lib.load_all(root) and lib.makers(root)[n] == "user" and lib.makers(root)["S001"] == "source"


# ---------------------------------------------------------------- 单独借用的规则

E = lambda *r, **k: {"entries": [{"rules": [{"ref": x} for x in r]}], **k}


def test_borrowing_one_action_brings_nothing_else():
    ctx = look.context(ROOT, None, E("M01-02"))
    assert "原句牵出" in ctx["text"] and "证据型" not in ctx["text"] and "网格" not in ctx["text"].split("## 4")[0].split("单独借用")[1]
    assert "主风格「" not in ctx["text"]


def test_exclusion_that_conflicts_blocks_and_unknown_one_is_passed_on():
    bad = look.resolve(ROOT, None, {"entries": [{"style": "S060"}], "exclude": ["翻页"]})
    assert bad["blocked"] and any(c["code"] == "EXCLUDED" for c in bad["conflicts"])
    ctx = look.context(ROOT, None, E("M01-02", exclude=["page_flip", "客户的旧标志"]))
    assert "不要出现：翻页\n" in ctx["text"] and "不要出现：客户的旧标志（程序认不出" in ctx["text"]


def test_locked_dimension_beats_a_rule():
    res = look.resolve(ROOT, None, E("V05-01", locks=[{"dim": "color"}, {"dim": "material"}]))
    assert any(c["code"] in ("RULE_LOCKED", "RULE_PART") for c in res["conflicts"])


def test_selection_without_rules_keeps_its_old_checksum():
    a = look.resolve(ROOT, None, {"entries": [{"style": "S002"}]})
    assert "exclude" not in a["selection"] and "rules" not in a["selection"]["entries"][0] and "rules" not in a["segments"][0]


def test_unknown_or_forged_rule_is_refused():
    for ref in ("V01-99", "Z01-01", "../x", ""):
        with pytest.raises(lib.LookError):
            look.resolve(ROOT, None, E(ref))
    forged = {"entries": [{"rules": [{"ref": "V01-99@2.1", "gone": True, "items": [{"id": "r1", "keep": "伪造"}], "rules": ["r1"]}]}]}
    with pytest.raises(lib.LookError):
        look.resolve(ROOT, None, forged)


def test_general_prompt_has_no_example_leftovers_in_the_ask():
    # 换用途只换媒介相关的几句，做法、任务和禁止项一字不改
    every = {k: cat.prompt(ROOT, "M01-02", "政策解读", k)["text"] for k in cat.TARGETS}
    core = every["general"].split("【不要】")[0]
    assert len(set(every.values())) == 5 and all(t.startswith(core) and "【不要】" in t for t in every.values())
    assert "减弱动态" in every["code"] and "入点和出点" in every["edit"] and "起始画面" in every["video"] and "静态图只画最关键" in every["image"]
    assert "减弱动态" not in every["video"] and "入点" not in every["image"]
    with pytest.raises(lib.LookError):
        cat.prompt(ROOT, "A01-01", "", "image")
    p = cat.prompt(ROOT, "V01-02", "山顶车站")["text"]
    assert p.startswith("【要做的】山顶车站") and not re.search(r"归 [VMCDAX]\d\d", p)
