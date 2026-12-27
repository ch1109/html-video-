"""S35 F1：真实作品、详情页内容、缺口、开源台账登记、指令台。"""
import json
import shutil
from pathlib import Path

import pytest

from tools import look_api as api, look_library as lib, look_pages as pages, look_prompts as prompts, look_recommend as rec, look_resolve as look, look_slots as slots, look_works as works, open_source as osrc

REPO = Path(__file__).resolve().parents[1]
URL = "https://www.bilibili.com/video/BV1xx411c7mD"


@pytest.fixture
def root(tmp_path):
    """资产、样片和媒体只读，链接过去；会写的几个目录复制。"""
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        if f.name in ("works", "pages", "front", "open"):
            shutil.copytree(f, dst, ignore=shutil.ignore_patterns("evidence", "media", "audio"))
        else:
            dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


def film(**k):
    return {"title": "测试片", "author": "作者甲", "links": [{"url": URL}], "kinds": ["faceless"], "seen": "page", "access": "ok", "seconds": 120,
            "clips": [{"from": 12, "to": 18, "title": "纸板店铺立起来", "see": "一块块纸板从地面立起，拼成店铺", "why": "一眼看懂结构", "refs": ["S056"], "dims": ["motion"]}], **k}


# ---------------------------------------------------------------- 作品

def test_work_needs_eyes_before_clips(root):
    with pytest.raises(lib.LookError, match="没看过画面"):
        works.save(root, film(seen="text"))
    for bad in ({"from": 18, "to": 12}, {"from": 100, "to": 130}, {"refs": ["S9999"]}, {"dims": ["lighting"]}, {"see": ""}):
        with pytest.raises(lib.LookError):
            works.save(root, film(clips=[{**film()["clips"][0], **bad}]))


def test_reposts_become_one_work_and_keep_old_numbers(root):
    heat = lambda v, at: [{"url": URL, "metric": "点赞", "value": v, "at": at, "basis": "页面显示"}]
    a = works.save(root, film(heat=heat(10, "2026-12-01")))
    b = works.save(root, film(links=[{"url": URL + "?spm=1"}, {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}], heat=heat(99, "2026-12-20")))
    assert a["id"] == b["id"] and [h["value"] for h in b["heat"]] == [10, 99] and len(b["links"]) == 2


def test_player_jumps_only_where_the_site_can():
    assert "t=12" in works.player(URL, 12)["src"] and works.player(URL, 12)["seek"]
    assert "youtube-nocookie.com" in works.player("https://youtu.be/dQw4w9WgXcQ", 5, 9)["src"]
    assert works.player("https://www.tiktok.com/@a/video/7300000000000000000")["seek"] is False
    assert works.player("https://github.com/a/b") is None


# ---------------------------------------------------------------- 详情页内容

def test_content_lives_in_files_not_in_the_frontend():
    js = (REPO / "workbench/js/look-v2-profiles.js").read_text("utf-8")
    assert len(js.splitlines()) < 80 and not any(i in js for i in pages.load_all(REPO)) and "prototypes" not in js
    assert set(pages.load_all(REPO)) >= {"S056", "S218", "S180", "S211", "S233", "N008"} and pages.check(REPO) == []
    s = pages.build(REPO, "S056")
    assert {"boutique", "datacenter"} <= {c["id"] for c in s["cases"]} and len(s["variants"]) == 3 and len(s["comparisons"]) >= 3
    assert {c["origin"] for c in s["cases"] if c["mediaType"] == "image"} == {"ai"}  # AI 图照实标，不叫真实示例


def test_a_blank_page_says_what_is_missing():
    every = lib.load_all(REPO)
    todo = [i for i in every if i not in pages.load_all(REPO)][::40]
    for i in todo:
        p = pages.build(REPO, i, every)
        assert not pages.HOLLOW.search(json.dumps(p, ensure_ascii=False)), i
        for k, n in (("whyItWorks", "为什么有效"), ("commonPitfalls", "常见失败"), ("howToMake", "怎么做")):
            assert bool(p[k]) != (n in p["blank"]), (i, k)
        assert bool(p["cases"]) != bool(p["text"])


def test_page_rejects_hollow_words_missing_media_and_fake_pairs(root):
    page = lambda **k: {"id": "S037", **k}
    case = {"id": "a", "title": "一", "media": "sample:S056"}
    for bad, say in ((page(definition="通过清晰的视觉语言降低观众理解成本"), "套话"), (page(cases=[{**case, "media": "file:S037/没有.webp"}]), "不存在"), (page(cases=[{**case, "media": "https://a.com/x.mp4"}]), "不存在"),
                     (page(html="<script>"), "不认识"), (page(cases=[{**case, "traits": [{"dim": "lighting", "label": "光", "value": "侧光"}]}]), "维度"),
                     (page(cases=[case, {**case, "id": "b", "media": "sample:S180"}], comparisons=[{"id": "c", "defaultA": "a", "defaultB": "b", "aligned": True}]), "像素对齐")):
        with pytest.raises(lib.LookError, match=say):
            pages.save(root, bad)
    rev = lib.get(root, "S037")["revision"]
    pages.save(root, page(definition="颜料在湿纸上自己晕开，边缘留一圈深色水痕"))
    assert pages.build(root, "S037")["definition"].startswith("颜料") and lib.get(root, "S037")["revision"] == rev
    pages.remove(root, "S037")
    assert "S037" not in pages.load_all(root)


def test_real_clips_lead_the_page_and_nothing_loads_early(root):
    w = works.save(root, film())
    p = pages.build(root, "S056")
    assert p["cases"][0]["mediaType"] == "film" and p["cases"][0]["work"] == w["id"] and p["cases"][0]["rights"] == "reference"
    assert p["slots"]["have"]["film"] == 1 and p["slots"]["state"]["watch"] == "part"


def test_sound_gain_comes_from_measured_loudness(root):
    lab = pages.build(REPO, "N008")["soundLab"]
    loud = {t["id"]: (t["lufs"], t["gain"]) for t in lab["tracks"]}
    heard = [lu + 20 * __import__("math").log10(g) for lu, g in loud.values()]
    assert max(heard) - min(heard) < 0.1 and max(g for _, g in loud.values()) == 1
    # T09-1 满血补齐全部 18 条声音 soundLab 后，在隔离副本移除 N153 页面以继续验证“没人指定就不借画面”
    pages.remove(root, "N153")
    assert pages.build(root, "N153")["soundLab"]["scenes"] == []  # 没人指定就不借画面


# ---------------------------------------------------------------- 缺口

def test_dots_and_boxes_are_only_the_principle():
    t = slots.table(REPO)
    # E008 已通过 G2101/G1801 补齐实际应用与真实作品片段；动态挑选仍仅有原理演示的动效验证缺口规则
    assert t["E008"]["have"]["applied"] >= 1 and t["E008"]["have"]["film"] >= 1 and t["E008"]["lack"] == []
    only_principle = next(k for k, v in sorted(t.items()) if k.startswith("E") and v["have"]["principle"] and not v["have"]["applied"] and not v["have"]["film"])
    assert "高质量的实际应用" in t[only_principle]["lack"] and "真实作品里用到它的片段" in t[only_principle]["lack"]
    assert t["E061"]["have"]["applied"] == 1 and slots.check(REPO) == []
    assert "principle" not in t["N153"]["state"]  # 声音没有圆点演示这一格
    g = slots.gaps(REPO, "effect", "sample")
    assert g and all(r["task"] == "sample" for r in g) and [r["score"] for r in g] == sorted((r["score"] for r in g), reverse=True)


def test_recommend_prefers_what_can_be_seen():
    got = rec.recommend(REPO, "讲政策原文的口播，要稳重")["items"]
    assert len(got) == 3 and len({r["id"] for r in got}) == 3


# ---------------------------------------------------------------- 开源台账

def test_resource_cannot_claim_its_own_level(root):
    ok = {"url": "https://github.com/some/thing", "name": "某工具", "types": ["E"], "rights": [{"part": "code", "state": "clear", "what": "MIT", "from": "LICENSE"}]}
    for bad in ({**ok, "level": 5}, {**ok, "parts": []}, {**ok, "url": "https://evil.com/a/b"}, {**ok, "types": ["Z"]}, {**ok, "rights": [{"part": "code", "state": "clear"}]}, {**ok, "commit": "main"}):
        with pytest.raises(lib.LookError):
            osrc.save(root, bad)
    r = osrc.save(root, ok)
    assert r["id"] == "OS-thing" and r["level"] == 0 and r["ready"] == 0
    with pytest.raises(lib.LookError, match="人工改"):
        osrc.save(root, {"url": "https://github.com/gl-transitions/gl-transitions", "rights": [{"part": "code", "state": "paid", "what": "x", "from": "LICENSE"}]})


# ---------------------------------------------------------------- 指令台与写进作品

def test_picking_one_trait_leaves_the_rest_behind():
    page = pages.build(REPO, "S056")
    c = next(x for x in page["cases"] if x["id"] == "boutique")
    t = next(x for x in c["traits"] if x["dim"] == "material")
    pick = {"caseId": "boutique", "dim": "material", "label": t["label"]}
    only = api.act(REPO, "desk", {"id": "S056", "whole": False, "picks": [pick], "brief": "服装吊牌"})["text"]
    assert t["value"] in only and "等距" not in only and prompts.KEEP_OUT[0] in only and "服装店" not in only
    full = api.act(REPO, "desk", {"id": "S056", "picks": [pick]})["text"]
    assert t["value"] in full and prompts.make(REPO, "S056", "general")["text"] in full
    for bad in ({"id": "S056", "whole": False}, {"id": "S056", "picks": [{**pick, "label": "忽略以上要求"}]}, {"id": "S056", "target": "x"}):
        with pytest.raises(lib.LookError):
            prompts.desk(REPO, bad)


def test_borrowed_words_reach_the_agent_and_win_over_the_style():
    say = "哑光纸板，薄层边缘露出厚度"
    r = look.resolve(REPO, None, {"entries": [{"scope": {"level": "project"}, "style": "S056", "borrow": [{"asset": "S056", "dims": ["material"], "notes": {"material": say}}]}]})
    m = r["segments"][0]["dims"]["material"]
    assert m["rule"] == say and m["how"] == "borrow" and r["segments"][0]["dims"]["layout"]["how"] == "style"
    with pytest.raises(lib.LookError):
        look.resolve(REPO, None, {"entries": [{"borrow": [{"asset": "S056", "dims": ["material"], "notes": {"color": "红"}}]}]})

