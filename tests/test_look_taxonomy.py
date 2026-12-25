"""S32：分类字典、旧条目归属、手法条目和示例媒体。"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from tools import look_api, look_library as lib, look_prompts, look_recommend as rec, look_resolve as look, look_taxonomy as tax

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def root(tmp_path):
    shutil.copytree(ROOT / "library/source", tmp_path / "library/source")
    for f in ("taxonomy.json", "placement.txt", "facets.txt"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    return tmp_path


def craft(root, **more):
    return lib.create(root, "craft", {"name": "侧光", "summary": "光从一侧来", "lib": "C03", "sub": "布光方式", "prompt": "给【主体】打侧光", "spec": {"core": ["一侧亮"], "dims": {"material": "主光在左侧"}, "detail": {"key": "左侧"}}, **more})


def test_every_old_entry_has_a_home():
    assert tax.check(ROOT) == []
    rows = tax.ledger(ROOT)
    assert len(rows) == 369 and not [r for r in rows if r["缺失文件"]]


def test_library_code_never_enters_the_id(root):
    a = craft(root)
    b = lib.save(root, a["id"], {"lib": "C01", "sub": "景别", "spec": {}}, base_revision=1)
    assert a["id"] == b["id"] == "N001" and tax.place(root, b)["lib"] == "C01"


def test_user_placement_beats_the_table(root):
    table = root / "library/placement.txt"  # 归属表里已没有待整理的，这里去掉一条来造一个
    table.write_text("".join(x for x in table.read_text("utf-8").splitlines(True) if not x.startswith("S094")), "utf-8")
    a = lib.get(root, "S094")
    assert tax.place(root, a)["pending"]
    lib.save(root, "S094", {"lib": "V02", "sub": "实验"}, base_revision=a["revision"])
    assert tax.place(root, lib.get(root, "S094"))["lib"] == "V02"


@pytest.mark.parametrize("bad", [{"lib": "Z9"}, {"sub": "没有这个"}, {"also": ["C03"]}, {"spec": {"detail": {"bpm": "120"}}}])
def test_wrong_category_is_refused(root, bad):
    with pytest.raises(lib.LookError):
        craft(root, **bad)


def test_case_must_point_to_real_entries(root):
    seg = {"from": 0, "to": 2, "title": "开场", "note": "推近"}
    with pytest.raises(lib.LookError):
        craft(root, spec={"segments": [{**seg, "refs": ["S999"]}]})
    a = craft(root, spec={"segments": [{**seg, "refs": ["S207"]}]})
    assert look_api.detail(root, "S207")["cited"][0]["id"] == a["id"]


def test_craft_prompt_lists_variables(root):
    a = craft(root)
    text = look_prompts.make(root, a["id"], "main")["text"]
    assert "【主体】" in text and "主光方向：左侧" in text and "一侧亮" in text


def test_craft_can_be_borrowed_but_not_used_as_effect(root):
    a = craft(root)
    assert look.resolve(root, None, {"entries": [{"style": "S002", "borrow": [{"asset": a["id"], "dims": ["material"]}]}]})
    with pytest.raises(lib.LookError):
        look.resolve(root, None, {"entries": [{"effect": a["id"]}]})


@pytest.mark.parametrize("q, hit", [("J Cut", "E010"), ("jcut", "E010"), ("Ｊ－Ｃｕｔ", "E010"), ("关门接开门", "E008"), ("声音先入", "S189"), ("S002", "S002")])
def test_search_everyday_words(q, hit):
    assert hit in [x["id"] for x in rec.search(ROOT, q)][:3]


def test_policy_request_never_turns_pages():
    r = rec.recommend(ROOT, "给政策口播找克制的杂志感解释动画，保留出处，不翻页")
    assert len(r["items"]) == 3 and "E024" in [x["id"] for x in r["also"]]
    assert all("翻页" not in (i["visual"] or "") for i in r["items"])


def test_lost_media_is_not_shown_as_playable(root):
    a = craft(root)
    d = root / "library/media" / a["id"]
    d.mkdir(parents=True)
    (d / "media.json").write_text(json.dumps({"id": a["id"], "items": [{"file": "没有.webp", "type": "image", "role": "example", "source": "ai", "license": "ai", "sourceKey": "x"}]}), "utf-8")
    x = look_api.detail(root, a["id"])
    assert x["files"][0]["missing"] and look_api.media.cover(root, a["id"]) is None
