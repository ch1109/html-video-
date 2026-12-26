"""S37 D1：详情页先看什么。配置齐全、先后顺序、证据核对、降级说明、标注校验。"""
import shutil
from pathlib import Path

import pytest

from tools import look_catalog as cat, look_library as lib, look_pages as pages, look_views as views

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        shutil.copytree(f, dst) if f.name == "pages" else dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


def page(root, aid, **k):
    return pages.build(root, aid, **k)


def test_every_entry_has_a_view_and_ids_match_the_catalog():
    assert views.check(REPO) == []
    rows = views.table(REPO)
    assert len(rows) == 393 and set(rows) == set(cat.entries(REPO)) and sum(r["own"] for r in rows.values()) == 49
    assert len(views.by_lib(REPO)) == 34


def test_order_is_address_then_entry_then_library():
    assert page(REPO, "S056")["view"]["type"] == "T01"
    assert page(REPO, "S056", view="T12")["view"]["type"] == "T12"
    hit = next(x for x in cat.links(REPO) if views.table(REPO)[x["entry"]]["type"] != views.plan(REPO, lib.get(REPO, x["asset"]))["type"] and lib.get(REPO, x["asset"])["kind"] != "tech" and views.plan(REPO, lib.get(REPO, x["asset"])))
    v = page(REPO, hit["asset"], entry=hit["entry"])["view"]
    assert v["base"] == views.table(REPO)[hit["entry"]]["type"] and v["entry"] == hit["entry"]
    assert page(REPO, hit["asset"], entry="M06-02")["view"]["from"] != "entry"  # 没有关联的条目不算入口


def test_missing_evidence_is_said_and_not_faked():
    v = page(REPO, "N001", view="T09")["view"]
    assert v["type"] == "T01" and "不能听声音" in v["note"]
    assert page(REPO, "N001", view="乱写")["view"]["type"] == "T01"
    x = dict.fromkeys(("still", "pair", "moving", "join", "film", "segments", "cut", "live", "swap", "interactive", "audio", "scene", "story", "camera", "text"), False)
    assert all(views.proof(k, x)[0] == "none" and views.proof(k, x)[1] for k in views.TYPES if k != "T12")
    assert views.proof("T05", {**x, "still": True}) == ("part", "没有处理前的原图，只能看结果，不能比前后")
    assert views.proof("T11", {**x, "moving": True})[0] == "part"
    assert views.proof("T09", {**x, "moving": True})[0] == "none"


def test_tech_uses_the_plain_page():
    assert page(REPO, "T001")["view"] is None


def test_other_views_only_when_there_is_something_to_see():
    v = page(REPO, "E068")["view"]
    assert v["type"] == "T04" and v["state"] == "full" and v["able"]["swap"]
    assert "T09" not in [x["type"] for x in v["others"]]


def test_span():
    assert views.span("2-5", 11) == [2, 5]
    assert views.span("5-2", 11) is views.span("2-50", 11) is views.span("x", 11) is None


def story(**k):
    f = [{"id": "a", "text": "花瓶碎了"}, {"id": "b", "text": "猫碰倒了花瓶"}]
    v = [{"id": "one", "title": "顺着讲", "beats": [{"fact": "b", "role": "起因"}, {"fact": "a", "role": "结果"}]}, {"id": "two", "title": "倒着讲", "beats": [{"fact": "a", "role": "疑问"}, {"fact": "b", "role": "答案"}]}]
    return {"topic": "谁打碎了花瓶", "facts": f, "versions": v, **k}


def test_story_versions_share_the_same_facts(root):
    d = pages.save(root, {"id": "N141", "story": story()})
    assert [b["fact"] for b in d["story"]["versions"][1]["beats"]] == ["a", "b"]
    assert page(root, "N141", view="T10")["view"]["type"] == "T10"
    s = story()
    s["versions"][1]["beats"].pop()
    with pytest.raises(lib.LookError, match="没有把同样的事实讲全"):
        pages.save(root, {"id": "N141", "story": s})
    s = story()
    s["versions"][0]["beats"][0]["fact"] = "c"
    with pytest.raises(lib.LookError, match="没列出的事实"):
        pages.save(root, {"id": "N141", "story": s})


def test_marks_must_point_at_real_moments(root):
    ref = page(root, "N024")["cases"][0]["media"]
    case = {"id": "one", "title": "环绕", "media": ref}
    with pytest.raises(lib.LookError, match="切点"):
        pages.save(root, {"id": "N024", "cases": [{**case, "cut": {"at": 99}}]})
    pages.save(root, {"id": "N024", "cases": [{**case, "cut": {"at": 3, "sound": 2.6}}], "camera": {"kind": "orbit"}, "views": {"T07": {"case": "one", "line": "看切点"}}})
    p = page(root, "N024", view="T07")
    assert p["view"]["type"] == "T07" and p["view"]["state"] == "full" and p["cases"][0]["cut"]["sound"] == 2.6 and p["camera"]["name"]
    with pytest.raises(lib.LookError, match="机位只认"):
        pages.save(root, {"id": "N024", "camera": {"kind": "飞"}})
    with pytest.raises(lib.LookError, match="角度"):
        pages.save(root, {"id": "N024", "views": {"T07": {"case": "没有"}}})


def test_cut_supports_silent_rhythm_and_na_and_rejects_fakes(root):
    ref = page(root, "N031")["cases"][0]["media"]
    case = {"id": "demo", "title": "测试", "media": ref}
    # 无音轨严禁虚构 sound
    with pytest.raises(lib.LookError, match="虚构声音切点"):
        pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "single", "at": 3.5, "hasAudio": False, "sound": 3.5, "note": "测试"}}]})
    # 多切点必须递增且至少 2 个
    with pytest.raises(lib.LookError, match="至少要 2 个"):
        pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "rhythm", "cuts": [3.5], "hasAudio": False, "note": "测试"}}]})
    with pytest.raises(lib.LookError, match="按先后顺序递增"):
        pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "rhythm", "cuts": [4.0, 2.0], "hasAudio": False, "note": "测试"}}]})
    # na 不能写秒数且必须写明原因
    with pytest.raises(lib.LookError, match="不能同时写切点秒数"):
        pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "na", "at": 2.0, "note": "不适用"}}]})
    with pytest.raises(lib.LookError, match="必须写明原因"):
        pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "na", "note": ""}}]})

    # 合法多切点无音轨 -> T07 full
    pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "rhythm", "at": 2.0, "cuts": [2.0, 5.0], "hasAudio": False, "note": "两处硬切"}}]})
    p_r = page(root, "N031")
    assert p_r["view"]["type"] == "T07" and p_r["view"]["state"] == "full" and p_r["cases"][0]["cut"]["sound"] is None

    # 合法 na -> T07 part 并诚实展示原因
    pages.save(root, {"id": "N031", "cases": [{**case, "cut": {"kind": "na", "hasAudio": False, "note": "全片单镜无硬切"}}]})
    p_na = page(root, "N031")
    assert p_na["view"]["type"] == "T07" and p_na["view"]["state"] == "part" and "全片单镜无硬切" in p_na["view"]["lack"]
