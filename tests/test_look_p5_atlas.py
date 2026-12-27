"""Phase 5 组 2A：图谱 doubt / moved / unfit 去债治理专项回归测试。"""
from __future__ import annotations

from collections import Counter
from pathlib import Path

from tools import look_atlas as atlas, look_library as lib

ROOT = Path(__file__).resolve().parent.parent


def test_atlas_check_clean():
    assert atlas.check(ROOT) == []


def test_field01_count_strictly_567_and_states():
    d01 = atlas.load(ROOT, "01")
    terms01 = d01["terms"]
    assert len(terms01) == 567
    counts = Counter(t["state"] for t in terms01)
    assert counts["doubt"] == 0
    assert counts["own"] == 348
    assert counts["variant"] == 60
    assert counts["alias"] == 17
    assert counts["moved"] == 40
    assert counts["archive"] == 102
    assert sum(counts.values()) == 567


def test_a_class_promotions_and_honest_retentions():
    every = atlas.terms(ROOT)
    # 升格为 own 的 4 条
    for wid in ("W0124", "W0130", "W0132", "W0184"):
        t = every[wid]
        assert t["state"] == "own", wid
        assert atlas.clean(ROOT, wid, t) == []
        hosts = {s["url"].split("/")[2].removeprefix("www.") for s in t["sources"]}
        assert len(hosts) >= 2, wid
    # 升格为 W0119 变体的 1 条
    w0121 = every["W0121"]
    assert w0121["state"] == "variant" and w0121["to"] == "W0119"
    assert atlas.clean(ROOT, "W0121", w0121) == []
    # W5A 终裁：W0120 升格为 own（3 个权威源），W0141 已归档（含来源与理由）
    assert every["W0120"]["state"] == "own" and len(every["W0120"]["sources"]) >= 2
    assert atlas.clean(ROOT, "W0120", every["W0120"]) == []
    assert every["W0141"]["state"] == "archive" and len(every["W0141"]["sources"]) >= 1
    assert atlas.clean(ROOT, "W0141", every["W0141"]) == []


def test_b_class_moved_cleanly_with_zero_links_or_combos():
    expected = {
        "W0282": "13",
        "W0333": "15",
        "W0500": "18",
        "W0502": "18",
        "W0503": "18",
        "W0504": "18",
        "W0531": "16",
        "W0540": "10",
    }
    every = atlas.terms(ROOT)
    links = atlas.links(ROOT)
    combos = atlas.combos(ROOT)
    for wid, dest in expected.items():
        t = every[wid]
        assert t["state"] == "moved" and t["dest"] == dest, wid
        assert atlas.clean(ROOT, wid, t) == []
        assert not any(x["term"] == wid for x in links), wid
        assert not any(wid in c.get("parts", []) for c in combos), wid


def test_new_target_domain_terms_for_moved_gaps():
    every = atlas.terms(ROOT)
    new_specs = {
        "W1395": ("02", "复古票据版式", "C01"),
        "W1396": ("02", "网络粗野主义界面", "D01"),
        "W1397": ("12", "色彩脚本", "F01"),
    }
    for wid, (fid, name, sub) in new_specs.items():
        t = every[wid]
        assert t["field"] == fid and t["name"] == name and t["sub"] == sub
        assert t["state"] == "own" and t.get("sourceKey")
        assert atlas.clean(ROOT, wid, t) == []


def test_unfit_assets_linked_to_correct_own_domains_only():
    every = atlas.terms(ROOT)
    all_ids = set(lib.all_ids(ROOT))
    links = atlas.links(ROOT)
    # C04-03 不在库内，不得出现在 links 中
    assert "C04-03" not in all_ids
    assert not any(x["asset"] == "C04-03" for x in links)

    expected_links = {
        "E076": ("W1298", "08", "demo"),
        "E085": ("W0731", "07", "near"),
        "E113": ("W1127", "14", "demo"),
        "N259": ("W1341", "08", "near"),
        "S072": ("W1071", "14", "near"),
        "S139": ("W1207", "15", "near"),
        "S232": ("W0662", "07", "near"),
        "S236": ("W0729", "07", "demo"),
    }
    for aid, (wid, fid, role) in expected_links.items():
        assert aid in all_ids
        hits = [x for x in links if x["asset"] == aid]
        assert len(hits) == 1, f"{aid}: {hits}"
        lk = hits[0]
        assert lk["term"] == wid and lk["role"] == role
        t = every[wid]
        assert t["field"] == fid and t["state"] == "own"
