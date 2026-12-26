"""从喜欢到能用（S35）：按效果找、找得到能做的样片、找不到就记缺口。"""
import json
import shutil
from pathlib import Path

import pytest

from tools import look_api, look_like as like, look_slots as slots, look_works as works

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    (tmp_path / "library").symlink_to(REPO / "library")
    return tmp_path


def test_every_want_points_at_real_things_and_most_can_be_seen():
    assert like.check(REPO) == []
    d = look_api.act(REPO, "entries", {})
    assert len(d["wants"]) >= 10 and all(w["ways"] and w["why"] for w in d["wants"])


def test_makers_put_the_thing_itself_first_and_say_why(root):
    r = like.makers(root, "E061")
    assert r["items"][0]["id"] == "E061" and r["items"][0]["self"] and len(r["items"]) > 1
    assert all(x["why"] for x in r["items"]) and any("同一种做法" in x["why"] for x in r["items"])
    r = like.makers(root, "S056", ["color", "motion"])
    assert set(r["said"]) == {"color", "motion"}


def test_nothing_makes_it_then_it_becomes_the_next_job(root):
    """库里做不出来的不拿别的凑，记一条，派任务时排到前面；撤回就没了。"""
    r = like.makers(root, "WK-0003")
    assert r["items"] == [] and r["source"]["name"] == "《Air Head》"
    ref = "N008"
    base = next((x["score"] for x in slots.gaps(root) if x["id"] == ref), 0)
    row = like.want(root, {"ref": ref, "dims": ["camera", "乱写的"], "note": "停住那一下", "at": [2, 3.5]})
    like.want(root, {"ref": ref, "note": "再点一次"})
    items = json.loads((root / "research/local/wanted.json").read_text())["items"]
    assert row["dims"] == ["camera"] and row["seconds"] == [2.0, 3.5] and len(items) == 1
    assert next(x["score"] for x in slots.gaps(root) if x["id"] == ref) == base + 20
    assert like.unwant(root, ref) == {"left": 0} and slots.wanted(root) == []
    with pytest.raises(like.LookError):
        like.want(root, {"ref": ref, "at": [3, 1]})


def test_a_clip_leads_to_what_can_make_it(tmp_path):
    for d in ("works", "front"):
        shutil.copytree(REPO / "library" / d, tmp_path / "library" / d, ignore=shutil.ignore_patterns("media"))
    for f in (REPO / "library").iterdir():
        if not (tmp_path / "library" / f.name).exists():
            (tmp_path / "library" / f.name).symlink_to(f)
    w = works.save(tmp_path, {"title": "咖啡与地球", "author": "测试", "kinds": ["faceless"], "links": [{"url": "https://www.bilibili.com/video/BV1GJ411x7h7"}], "seen": "page", "access": "ok",
                              "clips": [{"from": 12, "to": 15.5, "title": "咖啡豆接地球", "see": "黑底上一颗咖啡豆落下，碰到杯沿时画面切到同一位置的地球", "why": "一眼明白两样东西有关", "refs": ["D01-02", "M03-03"], "dims": ["transition"]}]})
    r = like.makers(tmp_path, f"{w['id']}#c1")
    assert r["items"] and r["source"]["url"].startswith("https://www.bilibili.com") and any("甩镜衔接" in x["why"] for x in r["items"])
