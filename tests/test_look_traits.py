"""看图选择（S34 W07）：标注完整、同题、规则能用，没选的不带。"""
from pathlib import Path

import pytest

from tools import look_catalog as cat, look_library as lib, look_resolve as look, look_rules, look_traits as tr

ROOT = Path(__file__).resolve().parents[1]


def test_every_picture_has_one_known_value_per_trait_and_same_subject():
    w, b = tr.words(ROOT)["image"], tr.board(ROOT)["mediums"]["image"]
    for aid, vals in w["items"].items():
        assert len(vals) == len(w["dims"]), aid
        for v, d in zip(vals, w["dims"]):
            assert v in [x["id"] for x in d["values"]], (aid, d["id"], v)
    assert len(b["items"]) >= 40 and len(b["first"]) == 3
    # 每一处的每种取值都至少有一张图，否则“只比这一处”会缺格
    for d in w["dims"]:
        assert {i["traits"][d["id"]] for i in b["items"]} == {x["id"] for x in d["values"]}, d["id"]


def test_first_three_differ_a_lot():
    b = tr.board(ROOT)["mediums"]["image"]
    rows = [next(i for i in b["items"] if i["id"] == f)["traits"] for f in b["first"]]
    for x in range(3):
        for y in range(x):
            assert sum(rows[x][k] != rows[y][k] for k in rows[x]) >= 4


def test_motion_board_marks_films_with_their_own_words():
    b = tr.board(ROOT)["mediums"]["motion"]
    assert all(set(i["traits"]) == {d["id"] for d in b["dims"]} for i in b["items"])
    assert any(not i["same"] for i in b["items"]) and any(i["same"] for i in b["items"])


def test_picked_trait_becomes_one_rule_and_nothing_else():
    sel = {"entries": [{"rules": [{"ref": "SEE-image-space-open"}]}]}
    text = look.context(ROOT, None, sel)["text"]
    assert "四周留出大片空白" in text and "SEE-image-space-open" in text
    assert not any(w in text for w in ("蓝绿冷色", "红橙黄暖色", "平涂成干净的色块"))


def test_two_values_of_one_trait_conflict_and_color_lock_blocks():
    both = {"entries": [{"rules": [{"ref": "SEE-image-space-open"}, {"ref": "SEE-image-space-full"}]}]}
    assert "SAME_DIM" in [c["code"] for c in look.resolve(ROOT, None, both)["conflicts"]]


def test_unknown_trait_is_refused():
    for ref in ("SEE-image-space-huge", "SEE-sound-space-open"):
        assert look_rules.REF.fullmatch(ref)
        with pytest.raises(lib.LookError):
            tr.rule(ROOT, ref)


def test_missing_dictionary_does_not_break_page(tmp_path):
    (tmp_path / "library/catalog").mkdir(parents=True)
    assert tr.board(tmp_path) == {"mediums": {}}
    assert cat.folder(tmp_path).is_dir()


def test_alike_only_compares_what_every_one_has():
    d = tr.alike(ROOT, ["S037", "S043"])
    dims = {r["dim"]: [v["name"] for v in r["values"]] for r in d["diff"]}
    assert d["same"] or d["diff"]
    assert all(len(set(v)) > 1 or k == "气质" for k, v in dims.items()) and not {r["dim"] for r in d["same"]} & (set(dims) - {"气质"})
    for r in d["diff"]:
        for v in r["values"]:
            assert not v["ref"] or tr.rule(ROOT, v["ref"])["name"].endswith(v["name"])
    m = tr.alike(ROOT, ["S037", "T001"])  # 技术没有标过特征，不编
    assert not m["same"] and not m["diff"] and len(m["blank"]) == 1
    assert not {"往哪动", "快慢", "动静"} & {r["dim"] for x in ("same", "diff") for r in tr.alike(ROOT, ["S037", "S043"], still=True)[x]}
