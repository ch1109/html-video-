"""S36：18 个领域、专业词条、组合案例，以及词条怎么和别的规则一起用。"""
from __future__ import annotations

import csv
import json
import shutil
from pathlib import Path

import pytest

from tools import look_api as api, look_atlas as atlas, look_library as lib, look_resolve as look, look_taxonomy as tax, look_traits as traits

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def root(tmp_path):
    for d in ("source", "revisions", "catalog", "atlas"):
        shutil.copytree(ROOT / "library" / d, tmp_path / "library" / d)
    for f in ("taxonomy.json", "placement.txt", "facets.txt"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    return tmp_path


def wid(name: str) -> str:
    return next(i for i, t in atlas.terms(ROOT).items() if t["name"] == name)


def pick(*refs):
    return {"entries": [{"scope": {"level": "project"}, "rules": [{"ref": r} for r in refs]}]}


def says(root, *refs):
    return {c["code"]: c for c in look.resolve(root, None, pick(*refs))["conflicts"]}


def own(name: str, **k) -> dict:
    """一条写得合格的考据。"""
    src = [{"title": "甲", "url": "https://a.example.org/x", "says": "讲了它的画面特征"}, {"title": "乙", "url": "https://b.example.org/y", "says": "讲了它和相近画法的区别"}]
    t = atlas.term(ROOT, wid(name))
    return {"state": "own", "sub": t["sub"], "axis": t["axis"], "say": "一句话说清它的画面长什么样子", "signs": ["第一条看得见的特征", "第二条看得见的特征", "第三条看得见的特征"], "near": [{"id": wid("速写"), "diff": "一个松散，一个工整"}], "sources": src, **k}


# ---------------------------------------------------------------- 18 个领域

def test_everything_in_the_library_checks_out():
    assert atlas.check(ROOT) == []


def test_eighteen_fields_hold_every_library_once():
    v = tax.view(ROOT)
    rows = tax.load(ROOT)["fields"]
    assert [f["id"] for f in rows] == [f"{n:02}" for n in range(1, 19)]
    held = [c for f in rows for c in f["libs"]]
    assert len(held) == len(set(held)) == 31 and set(tax.libs(ROOT)) - set(held) == {"X02", "X03", "X04"}
    assert {x["group"] for x in v["libs"] if x["domain"] == "craft"} <= {g["id"] for g in v["groups"]}
    assert "style" not in [d["id"] for d in v["domains"]] and [x["code"] for x in v["libs"]] == [x["code"] for x in tax.load(ROOT)["libs"]]


def test_removing_fields_goes_back_to_the_old_way(root):
    f = root / "library/taxonomy.json"
    d = json.loads(f.read_text("utf-8"))
    del d["fields"]
    f.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
    assert tax.view(root) == tax.load(root) and "style" in [x["id"] for x in tax.view(root)["domains"]]
    assert atlas.terms(root) == {} and atlas.find(root, "水彩") == []


def test_every_word_of_the_article_has_a_place():
    with open(ROOT / "library/atlas/source-01.csv", encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))
    every = atlas.terms(ROOT)
    assert len(rows) == 571 and len({r["词条"] for r in rows}) == 567 and all(r["词条"] in every for r in rows)
    assert every[wid("刺绣")]["also"] == ["L01"]


# ---------------------------------------------------------------- 自由组合

def test_the_fairy_tale_book_can_be_put_together():
    c = atlas.view(ROOT)["combos"][0]
    parts = c["parts"]
    assert c["name"] == "复古欧洲童话绘本" and len({p["axis"] for p in parts}) >= 7
    assert says(ROOT, *[p["ref"] for p in parts]) == {}


def test_every_combo_applies_without_conflict():
    rows = atlas.view(ROOT)["combos"]
    assert len(rows) >= 13
    for c in rows:
        assert not look.resolve(ROOT, None, pick(*[p["ref"] for p in c["parts"]]))["blocked"], c["name"]


def test_two_media_are_stopped_but_two_schools_only_warned():
    # 动态选取领域 01 已考据确认的媒介独立词，避免词条考据调整维度（如厚涂油画归为技法）导致夹具失效
    media = [
        tid for tid, t in atlas.terms(ROOT).items()
        if t.get("field") == "01" and t.get("axis") == "medium" and t.get("state") == "own"
    ]
    assert len(media) >= 2
    hit = says(ROOT, media[0], media[1])["SAME_AXIS"]
    assert hit["block"] and "媒介" in hit["message"]
    hit = says(ROOT, wid("新艺术运动"), wid("象征主义"))["SAME_AXIS"]
    assert not hit["block"]
    assert says(ROOT, media[0], wid("新艺术运动"), wid("美好年代")) == {}


def test_old_picture_entries_count_as_a_medium():
    med_id = next(
        tid for tid, t in atlas.terms(ROOT).items()
        if t.get("field") == "01" and t.get("axis") == "medium" and t.get("state") == "own"
    )
    assert says(ROOT, "V01-02", med_id)["SAME_AXIS"]["block"]
    assert says(ROOT, "V01-02", wid("美好年代")) == {}
    assert "SAME_KIND" in says(ROOT, "V01-02", "V01-03")  # 原来的规则不变


def test_unstudied_words_say_so_and_moved_words_are_refused(root):
    raw_id = next((i for i, t in atlas.terms(root).items() if t["state"] == "raw"), None)
    if raw_id is None:
        # 全库 100% 考据清零后，在隔离副本中构造一条未考据词条以继续验证 raw 行为
        d = atlas.load(root, "01")
        raw_id = d["terms"][0]["id"]
        d["terms"][0] = {k: v for k, v in d["terms"][0].items() if k in ("id", "name", "sub", "axis")}
        d["terms"][0]["state"] = "raw"
        atlas._write(root, "01", d)
    r = atlas.rule(root, raw_id)
    assert "还没有写过说明" in r["items"][0]["keep"] and r["basis"].startswith("只有名称")
    assert "不用排线" in atlas.rule(ROOT, wid("清线风格"))["items"][0]["keep"]
    assert atlas.rule(ROOT, wid("蓝晒摄影"))["name"] == "蓝晒"  # 别名换成本名
    with pytest.raises(lib.LookError) as e:
        atlas.rule(ROOT, wid("航拍摄影"))
    assert e.value.code == "TERM_MOVED" and "摄影与镜头语言" in e.value.message


def test_context_carries_the_words(root):
    text = look.context(root, None, pick(f"{wid('清线风格')}@2", "SEE-image-shape-ornate"))["text"]
    assert "清线风格" in text and "暗处不用排线" in text and "形体带花纹" in text


# ---------------------------------------------------------------- 考据写回

def test_a_studied_word_becomes_a_new_version_and_old_works_keep_theirs(root):
    i = wid("针管笔画")
    was = atlas.term(root, i)["rev"]
    first = atlas.rule(root, i)["items"][0]["keep"]
    assert atlas.save(root, i, own("针管笔画"))["rev"] == was + 1
    assert "第一条看得见的特征" in atlas.rule(root, i)["items"][0]["keep"]
    assert atlas.rule(root, i, was)["items"][0]["keep"] == first
    assert atlas.check(root) == []


@pytest.mark.parametrize("change,say", [
    ({"signs": ["第一条看得见的特征"]}, "至少 3 条"), ({"near": []}, "和谁混"), ({"sources": own("速写")["sources"][:1]}, "两个不同网站"),
    ({"state": "alias"}, "没写是哪个词"), ({"state": "moved", "dest": "01", "why": "说的不是画面长什么样"}, "移到哪个领域"),
    ({"state": "variant", "to": wid("蓝晒摄影"), "why": "只多一个特点而已"}, "已经并走"), ({"axis": "sound"}, "维度只能是"), ({"near": [{"id": "W9999", "diff": "一个松散，一个工整"}]}, "不在词表里"),
])
def test_weak_research_is_refused(root, change, say):
    with pytest.raises(lib.LookError) as e:
        atlas.save(root, wid("针管笔画"), own("针管笔画", **change))
    assert say in e.value.message


def test_a_word_others_point_to_cannot_leave(root):
    with pytest.raises(lib.LookError) as e:
        atlas.save(root, wid("蓝晒"), {**own("蓝晒"), "state": "moved", "dest": "11", "why": "试着把它移走看看"})
    assert "正指着它" in e.value.message


def test_undo_puts_back_exactly_what_was_there(root):
    f = root / "library/atlas/01.json"
    before, i = f.read_bytes(), wid("针管笔画")
    old = {k: v for k, v in atlas.term(root, i).items() if k != "field"}
    new = atlas.save(root, i, own("针管笔画"))
    assert atlas.restore(root, i, old, {**new, "say": "后来又改过"})  # 改过的不硬撤
    assert atlas.restore(root, i, old, new) == "" and f.read_bytes() == before


# ---------------------------------------------------------------- 找

def test_words_are_found_by_name_alias_and_look():
    top = lambda q: [r["name"] for r in atlas.find(ROOT, q, 5)]  # noqa: E731
    assert top("水彩晕染")[0] == "水彩晕染" and "清线风格" in top("clear line") and "蓝晒" in top("蓝晒摄影") and "蒸汽波" in top("Vaporwave")
    assert "清线风格" in top("线条干净清楚 不要阴影") or "清线风格" in top("干净清楚的墨线，颜色平涂")
    assert "航拍摄影" not in top("航拍摄影") and atlas.find(ROOT, "") == []


def test_plain_questions_are_written_down_before_the_research():
    """20 句大白话和答案先写好，考据交回后才能算命中多少。现在只保证题目站得住。"""
    asks = json.loads((ROOT / "library/atlas/asks.json").read_text("utf-8"))["items"]
    every = atlas.terms(ROOT)
    assert len(asks) == 20 and all(set(a["want"]) <= set(every) and a["want"] for a in asks)
    assert not [a["say"] for a in asks if any(every[w]["name"] in a["say"] for w in a["want"])]  # 问题里不能直接写出答案


# ---------------------------------------------------------------- 特征、组合配图、接口

def test_marks_and_pictures_can_be_added_and_taken_back(root):
    (root / "library/catalog/feel.txt").unlink(missing_ok=True)
    before = {f: f.read_bytes() for f in (root / "library").rglob("*") if f.is_file() and f.parent.name in ("atlas", "catalog")}
    traits.mark(root, "S037", {"shape": "real"})
    atlas.link(root, wid("针管笔画"), "S037", "demo", "测试用")
    atlas.show(root, "CB02", "S037")
    c = next(c for c in atlas.view(root)["combos"] if c["id"] == "CB02")
    assert (c["asset"], c["role"]) == ("S037", "demo") and atlas.view(root)["feel"]["items"]["S037"]["shape"] == "real"
    with pytest.raises(lib.LookError):
        traits.mark(root, "S037", {"shape": "乱写"})
    traits.mark(root, "S037", {"shape": ""})
    f = root / "library/atlas/links.txt"
    f.write_text(f.read_text("utf-8").replace(f"{wid('针管笔画')} S037 demo 测试用\n", ""), "utf-8")
    atlas.show(root, "", "S037", drop=True)
    after = {f: f.read_bytes() for f in before}
    combos = root / "library/atlas/combos.json"
    assert json.loads(after.pop(combos)) == json.loads(before.pop(combos)) and after == before and not (root / "library/catalog/feel.txt").exists()


def test_page_and_agent_read_the_same_words():
    v = api.act(ROOT, "atlas", {})
    assert len(v["terms"]) == 597 and len(v["subs"]) == 41 and v["status"]["states"]["raw"] + v["status"]["studied"] == 597
    assert [d["id"] for d in v["feel"]["dims"]][-1] == "shape"
    one = api.act(ROOT, "atlas", {"id": wid("清线风格")})
    assert one["near"][0]["name"] == "黑色漫画" and "不用排线" in one["rule"]
    assert api.act(ROOT, "atlas", {"id": wid("航拍摄影")})["stateName"] == "移到别的领域"


# ---------------------------------------------------------------- M2 多领域图谱（01 / 09 / 18）

def test_multi_field_atlas_views_and_check():
    """三个启用 atlas 的领域（01/09/18）全部通过 check，且各自返回独立维度、词表和统计。"""
    assert atlas.check(ROOT) == []
    v01 = api.act(ROOT, "atlas", {"field": "01"})
    v09 = api.act(ROOT, "atlas", {"field": "09"})
    v18 = api.act(ROOT, "atlas", {"field": "18"})
    assert v01["status"]["total"] == 597 and len(v01["combos"]) >= 24
    assert v09["field"] == "09" and len(v09["groups"]) == 8 and len(v09["subs"]) == 21 and len(v09["terms"]) >= 80
    assert v09["status"]["total"] == len(v09["terms"]) and v09["combos"] == [] and v09["feel"]["dims"] == []
    assert "narrative_function" in v09["axes"] and v09["axes"]["narrative_function"]["one"] is True and len(v09["axes"]["narrative_function"]["values"]) >= 4
    assert v18["field"] == "18" and len(v18["groups"]) == 7 and len(v18["subs"]) == 20 and len(v18["terms"]) >= 90
    assert v18["status"]["total"] == len(v18["terms"]) and v18["combos"] == [] and v18["boundaries"]


def test_cross_field_dim1_does_not_collide_but_same_field_single_axis_blocks():
    """领域 09 的 dim1 与领域 18 的 dim1 互不碰撞；同领域单选维度（09:dim1）选两个会拦下。"""
    t09 = [t["id"] for t in atlas.load(ROOT, "09")["terms"]]
    t18 = [t["id"] for t in atlas.load(ROOT, "18")["terms"]]
    # 09 的一条 + 18 的一条（均挂载在各自领域的 dim1）不产生 SAME_AXIS 冲突
    cross_conflicts = says(ROOT, t09[0], t18[0])
    assert "SAME_AXIS" not in cross_conflicts
    # 同领域 09 两条均为单选轴 narrative_function（叙事功能与切口显隐）必拦下
    same_field = says(ROOT, t09[0], t09[1])
    assert same_field["SAME_AXIS"]["block"] is True and "叙事功能与切口显隐" in same_field["SAME_AXIS"]["message"]


def test_find_matches_plain_and_one_handles_named_near():
    """大白话字段 plain 参与检索，且无 id 的 near 项可正常解析不报错。"""
    hits = atlas.find(ROOT, "两个画面慢慢融在一起", limit=5, field="09")
    assert hits and hits[0]["field"] == "09" and hits[0]["name"] == "交叉叠化"
    # 全域检索返回项带 field
    all_hits = atlas.find(ROOT, "交叉叠化", limit=5)
    assert any(h["field"] == "09" and h["name"] == "交叉叠化" for h in all_hits)
    # 领域 09/18 词条 one() 和 rule() 均正常解析 near（含只有 name 的项）
    hits_hier = atlas.find(ROOT, "视觉层次", limit=12)
    assert any(h["field"] == "03" and h["id"] == "W0783" for h in hits_hier), hits_hier[:5]
    w09 = atlas.load(ROOT, "09")["terms"][0]["id"]
    detail09 = api.act(ROOT, "atlas", {"id": w09})
    assert detail09["field"] == "09" and detail09["axisName"] == "叙事功能与切口显隐" and detail09["near"] and detail09["rule"]
    r09 = atlas.rule(ROOT, w09)
    assert r09["field"] == "09" and r09["axisMeta"]["one"] is True and r09["items"][0]["failure"]
