"""前沿研究：跨站去重、热度只在同口径里比、趋势按证据判、随库专题与网页预览（T57–T59）。"""
import shutil
from pathlib import Path

import pytest

from tools import look_front as fr, look_library as lib, look_web, ops_registry as reg

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    shutil.copytree(REPO / "library" / "front", tmp_path / "library" / "front", ignore=shutil.ignore_patterns("media"))
    shutil.copytree(REPO / "library" / "works", tmp_path / "library" / "works")
    return tmp_path


def view(root, i):
    return fr.view(root, fr.load(root, i))


def batch(root, text, **k):
    r = fr.create(root, {"title": "测试", "text": text, **k})
    return r["id"], r


def shot(url, value, at="2026-12-01", metric="点赞", **k):
    return {"url": url, "metric": metric, "value": value, "at": at, "basis": "页面显示", **k}


def test_reposts_count_once_and_keep_their_own_numbers(root):
    """T57：同一作品跨站转载只算一件，各平台快照分开存，看不到的数字不补零。"""
    i, r = batch(root, "https://www.bilibili.com/video/BV1?spm=1 | 纸船 | 阿木 | 2026-11-02\nhttps://www.xiaohongshu.com/a | 纸船 | 阿木\nhttps://vimeo.com/9 | 转载：纸船 | 搬运号 | | https://www.bilibili.com/video/BV1\nhttps://x.com/1 | 纸船 | 另一个人")
    assert (r["added"], r["merged"]) == (2, 2)
    a, b = view(root, i)["works"]
    assert [x["platform"] for x in a["links"]] == ["哔哩哔哩", "小红书", "Vimeo"] and a["author"] == "阿木" and a["published"] == "2026-11-02"
    assert b["maybe"] == [a["id"]]  # 只有标题一样，留给人认定
    fr.fill(root, i, {"works": [{"id": a["id"], "heat": [shot("https://www.bilibili.com/video/BV1", 900), shot("https://www.xiaohongshu.com/a", None), shot("https://vimeo.com/9", 12)]}, {"id": b["id"], "heat": [shot("https://x.com/1", None)]}]})
    h = fr.act(root, {"do": "heat", "id": i})
    assert {g["name"] for g in h["groups"]} == {"哔哩哔哩，点赞，累计", "Vimeo，点赞，累计"} and all(g["count"] == 1 for g in h["groups"])  # 不同平台不相加
    h = fr.act(root, {"do": "heat", "id": i, "group": "哔哩哔哩，点赞，累计"})
    assert [(x["work"], x["value"]) for x in h["ranked"]] == [(a["id"], 900)] and [x["work"] for x in h["unverified"]] == [b["id"]] and all("0" not in x["why"] for x in h["unverified"])
    fr.join(root, i, b["id"], a["id"])
    v = view(root, i)
    assert len(v["works"]) == 1 and len(v["works"][0]["links"]) == 4 and len(v["works"][0]["heat"]) == 4


def test_only_same_platform_metric_and_window_are_ranked(root):
    i, _ = batch(root, "https://a.com/1 | 甲 | 甲\nhttps://a.com/2 | 乙 | 乙\nhttps://a.com/3 | 丙 | 丙")
    fr.fill(root, i, {"works": [{"id": "w1", "heat": [shot("https://a.com/1", 5, "2026-12-01"), shot("https://a.com/1", 9, "2026-12-08")]}, {"id": "w2", "heat": [shot("https://a.com/2", 50, "2026-10-01")]}, {"id": "w3", "heat": [shot("https://a.com/3", 99, window="近 7 天")]}]})
    h = fr.act(root, {"do": "heat", "id": i, "group": "a.com，点赞，累计"})
    assert [(x["work"], x["value"], (x["growth"] or {}).get("delta")) for x in h["ranked"]] == [("w1", 9, 4)]
    assert "隔得太久" in next(x["why"] for x in h["unverified"] if x["work"] == "w2")
    for bad in (shot("https://a.com/1", -1), shot("https://a.com/1", "1万"), shot("https://b.com/1", 1), shot("https://a.com/1", 1, "2099-01-01"), shot("https://a.com/1", 1, metric="人气"), {**shot("https://a.com/1", 1), "basis": ""}):
        with pytest.raises(lib.LookError):
            fr.fill(root, i, {"works": [{"id": "w1", "heat": [bad]}]})


def test_a_trend_needs_three_verifiable_creators(root):
    """T58：只有一件，或缺发布日期，写成趋势也会降级，并列出缺什么。"""
    i, _ = batch(root, "https://a.com/1 | 甲 | 小林 | 2026-01\nhttps://a.com/2 | 乙 | 小林 | 2026-02\nhttps://a.com/3 | 丙 | 阿木\nhttps://a.com/4 | 丁 | 老周 | 2026-03-01")
    ok = [{"id": f"w{n}", "access": "ok"} for n in range(1, 5)]
    claim = lambda ids: {"text": "都用纸", "level": "trend", "points": {w: "看到纸" for w in ids}}
    got = fr.fill(root, i, {"works": ok, "claims": [claim(["w1"]), claim(["w1", "w2", "w4"]), claim(["w1", "w3", "w4"])]})["claims"]
    assert [c["level"] for c in got] == ["single", "unverified", "unverified"]
    assert "「丙」缺发布日期" in got[2]["missing"] and "2 位" in got[1]["missing"][-1]  # 同一位作者的两件只算一位
    assert fr.fill(root, i, {"works": [{"id": "w3", "published": "2026-05"}]})["claims"][2]["level"] == "trend"
    assert fr.fill(root, i, {"works": [{"id": "w3", "access": "gone", "block": "页面没了"}]})["claims"][2]["level"] == "unverified"  # 来源没了要跟着降


def test_steps_show_where_it_is_stuck(root):
    i, r = batch(root, "https://a.com/1 | 甲 | 小林 | 2026-01\n不是链接\nhttps://a.com/2", target=5)
    assert [x["line"] for x in r["rejected"]] == [2]
    s = {x["name"]: x for x in view(root, i)["steps"]}
    assert len(s) == 8 and "还差 3 件" in s["发现候选"]["stuck"] and s["记录原始来源"]["done"] == 1
    fr.fill(root, i, {"works": [{"id": "w2", "access": "blocked", "block": "要登录"}]})
    assert "要登录" in {x["name"]: x for x in view(root, i)["steps"]}["核对访问条件"]["stuck"]
    with pytest.raises(lib.LookError):
        fr.fill(root, i, {"works": [{"id": "w1", "access": "blocked"}]})  # 打不开要写原因


def test_scores_need_eyes_and_picks_ignore_heat(root):
    i, _ = batch(root, "https://a.com/1 | 甲 | 小林 | 2026-01")
    rv = lambda *s: {"scores": dict(zip(fr.SCORES, s)), "why": {k: "依据" for k in fr.SCORES}}
    with pytest.raises(lib.LookError):
        fr.fill(root, i, {"works": [{"id": "w1", "seen": "text", "review": rv(2, 2, 2, 2, 2)}]})
    fr.fill(root, i, {"works": [{"id": "w1", "seen": "page", "review": rv(2, 2, 2, 2, 0), "heat": [shot("https://a.com/1", 99999)]}]})
    mine = lambda: [x for x in fr.act(root, {"do": "picks"})["items"] if x["topic"] == i]
    assert not mine()  # 有一项是 0，热度再高也不进精选
    fr.fill(root, i, {"works": [{"id": "w1", "review": rv(2, 2, 2, 1, 1)}]})
    assert mine()[0]["total"] == 8


TEN = ["FT-faceless", "FT-adcreative", "FT-kinetic", "FT-aifilm", "FT-dense", "FT-hook", "FT-texture", "FT-sound", "FT-motion", "FT-newtech"]


def test_ten_topics_say_what_they_still_lack():
    """十个专题按用户给的顺序列出；没到标准的写清还差什么，空专题不装作做完。"""
    items = [t for t in fr.listing(REPO)["items"] if t["id"].startswith("FT-")]
    assert [t["id"] for t in items] == TEN
    for t in items:
        d = fr.load(REPO, t["id"])
        assert t["question"] and t["gain"] and d["accept"] and d["reject"] and d["look"]
        assert t["lack"] == fr.lack(d)
        if sum(bool(w.get("ready")) for w in d["works"]) < fr.MIN_WORKS:
            assert any("至少要 5 件" in x for x in t["lack"])
        with pytest.raises(lib.LookError):
            fr.paste(REPO, t["id"], "https://a.com")


def test_retired_topics_stay_readable():
    """下架的两个专题不再列出，但旧链接还能打开，结论照旧按证据判。"""
    shown, every = {t["id"] for t in fr.listing(REPO)["items"]}, lib.load_all(REPO)
    for i in ("FT-portfolio", "FT-vibe"):
        v = view(REPO, i)
        assert i not in shown and v["retired"]
        assert set(v["answers"]) == set(fr.ASKS) and any(c["level"] == "trend" for c in v["claims"])
        assert all(c["against"] or c["note"] or c["level"] != "trend" for c in v["claims"])
        for w in v["works"]:
            assert w["links"] and all(x["url"].startswith("https://") for x in w["links"]) and (not w.get("like") or w["like"] in every)
            assert not (w.get("review") and w["seen"] != "page")


def test_hot_only_counts_video_platforms():
    from tools import look_works as works
    h = fr.act(REPO, {"do": "heat"})
    assert set(h["kinds"]) == {"ai", "faceless", "edit"}
    assert not {"GitHub", "Hacker News"} & {x["platform"] for w in h["ranked"] for x in w.get("heat", [])}
    assert works.check(REPO) == []


def test_agents_can_fill_but_not_merge_or_promote(root):
    i = fr.act(root, {"do": "create", "title": "测试", "text": "https://a.com/1 | 甲 | 小林\nhttps://b.com/1 | 甲 | 小周"}, by="agent")["id"]
    with pytest.raises(lib.LookError):
        fr.act(root, {"do": "join", "id": i, "work": "w2", "into": "w1"}, by="agent")
    assert [x["id"] for x in fr.waiting(root)] == [i] and fr.waiting(root, "other") == []
    with pytest.raises(lib.LookError):
        fr.load(root, i, "other")
    ids = {o.id: o for o in reg._research_ops()}
    assert {"front.get", "front.add", "front.fill"} <= set(ids) and ids["front.get"].level == "read" and not any("join" in x for x in ids)
    with pytest.raises(lib.LookError):
        fr.load(root, "../../x")


def test_collected_pages_run_with_a_probe_only():
    p = look_web.page("<!doctype html><html><body><script src='https://cdn.example.com/three.min.js'></script></body></html>")
    assert p.lower().startswith("<!doctype html><script>") and look_web.facts(p) == {"gpu": True, "outside": 1}
    assert look_web.facts("<div>你好</div>") == {"gpu": False, "outside": 0} and not look_web.is_page("const a = 1;")
