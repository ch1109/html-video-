"""我的审美：只记明说的，范围小的优先，能关能清，不越过这次的要求（T54，PRD §7.3）。"""
import json
import shutil
from pathlib import Path

import pytest

from tools import look_api, look_library as lib, look_taste as ta, look_trials

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def base(tmp_path_factory):
    root = tmp_path_factory.mktemp("taste")
    shutil.copytree(REPO / "library", root / "library", ignore=shutil.ignore_patterns("*.mp4", "*.webm", "*.webp", "*.wav", "*.mp3", "production", "trials", "techdemos"))
    for pid, title in (("P-COLD", "新规解读：办事指南"), ("P-OTHER", "周末去哪儿")):
        (root / "projects" / pid).mkdir(parents=True)
        (root / "projects" / pid / "project.json").write_text(json.dumps({"projectId": pid, "title": title}), encoding="utf-8")
    return root


@pytest.fixture
def root(base):
    for f in (base / "research" / "local" / "taste.json", base / "research" / "other" / "taste.json", base / ".workbench" / "library.json"):
        f.unlink(missing_ok=True)
    return base


def pref(value, sign=1, scope="global", target="", key="image-hue"):
    return {"key": key, "value": value, "sign": sign, "scope": scope, "target": target, "why": "我说的"}


def hue(root, i):
    return ta.features(root, lib.get(root, i)).get("image-hue")


def test_project_beats_global_and_switch_restores_the_base_order(root):
    """T54：全局喜欢暖、这部作品喜欢冷 → 作品优先；关闭后没有任何加减分，收藏不动。"""
    lib.mark(root, favorite="S002")
    ta.act(root, {"do": "add", "items": [pref("warm"), pref("cool", scope="project", target="P-COLD")]})
    here, there = ta.rank(root, "P-COLD"), ta.rank(root, "P-OTHER")
    assert here["scores"] and all(hue(root, i) == {"cool"} for i in here["scores"]) and here["used"] == ["色调：偏冷"]
    assert "这部作品里记的是色调：偏冷，先按那条" in here["over"][0]  # 写明为什么
    assert there["scores"] and all(hue(root, i) == {"warm"} for i in there["scores"])
    p = ta.act(root, {"do": "switch", "on": False})
    off = ta.rank(root, "P-COLD")
    assert not p["on"] and off["scores"] == {} and off["used"] == [] and len(p["items"]) == 2
    assert lib.user_state(root)["favorites"] == ["S002"]
    assert ta.act(root, {"do": "switch", "on": True})["on"] and ta.rank(root, "P-COLD")["scores"] == here["scores"]


def test_scene_sits_between_project_and_global(root):
    ta.act(root, {"do": "add", "items": [pref("warm"), pref("mono", scope="scene", target="政策"), pref("温暖", key="mood"), pref("冷静", key="mood", scope="scene", target="政策")]})
    on = ta.active(root, "P-COLD")  # 名字里写着“新规”，算政策内容
    assert on["scenes"] == ["政策"] and {ta.say(r) for r in on["items"]} == {"色调：单色或黑白", "温暖", "冷静"}  # 不同气质可以并存
    assert {ta.say(r) for r in ta.active(root, "P-OTHER")["items"]} == {"色调：偏暖", "温暖"}
    ta.act(root, {"do": "add", "items": [pref("温暖", -1, "project", "P-COLD", "mood")]})
    assert "不要温暖" in {ta.say(r) for r in ta.active(root, "P-COLD")["items"]} and "温暖" not in {ta.say(r) for r in ta.active(root, "P-COLD")["items"]}


def test_only_spoken_words_count(root):
    """收藏、看过、复制、用过都不算喜好；反复用到只问一句，说不用就不再问。"""
    warm = [i for i, a in lib.load_all(root).items() if a["kind"] == "style" and hue(root, i) == {"warm"}][:4]
    for i in warm:
        lib.mark(root, favorite=i, seen=i, copied=i, used=i)
    p = ta.act(root, {"do": "page"})
    assert p["items"] == [] and ta.rank(root)["scores"] == {} and p["records"] == {"favorites": 4, "seen": 4, "copied": 4, "recent": 4, "worked": 0}
    ask = next(x for x in p["often"] if x["key"] == "image-hue")
    assert (ask["value"], ask["n"], ask["of"]) == ("warm", 4, 4)
    p = ta.act(root, {"do": "skip", "key": "image-hue", "value": "warm"})
    assert p["items"] == [] and not any(x["key"] == "image-hue" for x in p["often"])
    with pytest.raises(lib.LookError):
        ta.act(root, {"do": "add", "items": [{**pref("warm"), "why": ""}]}, by="agent")  # Agent 要带用户原话
    for do in ("move", "drop", "clear", "switch"):
        with pytest.raises(lib.LookError):
            ta.act(root, {"do": do, "confirm": True}, by="agent")


def test_edit_scope_drop_and_clear_touch_nothing_else(root):
    lib.mark(root, favorite="S002")
    (root / "library" / "recipes").mkdir(exist_ok=True)
    before = {str(f): f.read_bytes() for f in (root / "library").rglob("*.json")}
    p = ta.act(root, {"do": "add", "items": [pref("warm"), pref("dark", -1, key="image-light")]})
    one = next(x for x in p["items"] if x["value"] == "dark")
    p = ta.act(root, {"do": "move", "id": one["id"], "scope": "project", "target": "P-COLD"})
    assert next(x for x in p["items"] if x["id"] == one["id"])["where"] == "新规解读：办事指南" and "不要明暗：大部分压暗" not in ta.rank(root)["used"]
    assert len(ta.act(root, {"do": "add", "items": [pref("warm", -1)]})["items"]) == 2  # 同一处改了主意，以最后说的为准
    assert len(ta.act(root, {"do": "drop", "id": one["id"]})["items"]) == 1
    with pytest.raises(lib.LookError):
        ta.act(root, {"do": "clear"})
    assert ta.act(root, {"do": "clear", "confirm": True})["items"] == []
    assert lib.user_state(root)["favorites"] == ["S002"] and before == {str(f): f.read_bytes() for f in (root / "library").rglob("*.json")}
    for bad in (pref("purple"), pref("warm", 0), pref("warm", scope="scene", target="没有这类"), pref("warm", scope="project", target="P-GONE")):
        with pytest.raises(lib.LookError):
            ta.act(root, {"do": "add", "items": [bad]})


def test_said_now_beats_taste_and_bans_still_hold(root):
    """喜好只在合适的里面排先后：这次说不要的，喜好再合也不会冒出来。"""
    ask = {"text": "政策解读，权威一点，不要卡通"}
    plain = look_api.suggest(root, ask)
    ta.act(root, {"do": "add", "items": [pref("活泼", key="mood"), pref("high", key="energy")]})
    warm = look_api.suggest(root, ask)
    assert plain["excluded"] == warm["excluded"] and plain["taste"] == [] and warm["taste"]
    names = {i["id"] for i in warm["items"]}
    assert names and not any("卡通" in lib.get(root, i)["name"] for i in names) and all("政策" in "".join(i["why"]) for i in warm["items"])
    hit = [i for i in warm["items"] if any("合你记下的喜好" in w for w in i["why"])]
    assert all(i["score"] - next((p["score"] for p in plain["items"] if p["id"] == i["id"]), i["score"]) <= 1.2 for i in hit)


def test_explore_is_different_and_skips_what_was_refused(root):
    ta.act(root, {"do": "add", "items": [pref("warm"), pref("dark", -1, key="image-light")]})
    lib.mark(root, seen="S002")
    rows = ta.act(root, {"do": "page"})["explore"]
    assert len(rows) == 6 and "S002" not in {r["id"] for r in rows}
    f = [ta.features(root, lib.get(root, r["id"])) for r in rows]
    assert not any("dark" in x.get("image-light", ()) for x in f) and sum(x.get("image-hue") == {"warm"} for x in f) <= 1


def test_two_people_keep_separate_tastes(root):
    ta.act(root, {"do": "add", "items": [pref("warm")]})
    assert ta.act(root, {"do": "page"}, owner="other")["items"] == [] and ta.rank(root, owner="other")["scores"] == {}
    with pytest.raises(lib.LookError):
        ta.load(root, "../x")


def test_measured_tones_cover_every_style_and_match_a_real_picture():
    rows = [x.split() for x in (REPO / "library/catalog/tones.txt").read_text("utf-8").splitlines() if x[0] != "#"]
    styles = {i for i, a in lib.load_all(REPO).items() if a["kind"] == "style"}
    assert len(rows) >= 0.8 * len(styles) and {r[0] for r in rows} <= styles
    assert all(h in ("warm", "cool", "mono", "many") and li in ("bright", "dusk", "dark") and (REPO / p).is_file() for _, h, li, p in rows)


def test_worked_counts_only_what_the_user_confirmed(root):
    assert look_trials._own(root, "local") == [] and ta.page(root)["records"]["worked"] == 0


def test_links_are_checked_for_real_and_missing_ones_say_so(root):
    from tools import look_links
    rows = {x["id"]: x for x in look_links.listing(root)["links"]}
    assert rows["agent"]["on"] and not any(rows[k]["on"] for k in ("image", "video", "similar", "fetch")) and all(x["now"] for x in rows.values())
    before = sorted(str(f) for f in (root / "research").rglob("*") if f.is_file() and f.name != ".lock")
    r = look_links.check(root)
    assert r["ok"] and "没有领取" in r["say"], r
    assert before == sorted(str(f) for f in (root / "research").rglob("*") if f.is_file() and f.name != ".lock")
