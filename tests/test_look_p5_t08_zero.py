"""Phase 5 组 3 裁剪入库：校验顺延合入的 WK-0059..WK-0064、T08 none == 0 及 F15 16/16 覆盖。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_atlas as atlas, look_pages as pages, look_views as views, look_works as works  # noqa: E402

T08_ADDED_TARGETS = ["N215", "N216", "N218", "N222", "N223", "N231"]
NEW_WORKS = [f"WK-{n:04d}" for n in range(59, 65)]


def test_p5_t08_works_valid_and_unique_authors() -> None:
    all_works = works.load_all(ROOT)
    assert all(wid in all_works for wid in NEW_WORKS)
    authors = [all_works[wid]["author"] for wid in NEW_WORKS]
    assert len(authors) == len(set(authors)) == 6
    old_authors = {w["author"] for wid, w in all_works.items() if wid not in NEW_WORKS}
    assert not (set(authors) & old_authors)
    assert works.check(ROOT) == []
    for wid in NEW_WORKS:
        w = all_works[wid]
        assert works.ready(w), f"{wid} 未达到 ready"
        assert w["seen"] == "page"
        assert w["access"] == "ok"
        assert w["links"] and w["links"][0]["platform"] == "哔哩哔哩"
        assert len(w["clips"]) >= 1
        assert len(w["heat"]) >= 1


def test_t08_targets_full_and_global_none_zero() -> None:
    for nid in (*T08_ADDED_TARGETS, "N224"):
        p = pages.build(ROOT, nid)
        st, note = views.proof("T08", views.able(p, None))
        assert st == "full", f"{nid} 期望 T08 full，实际 {st} ({note})"

    rows = views.ledger(ROOT)
    t08_rows = [r for r in rows if r.get("type") == "T08"]
    assert len(t08_rows) >= 96
    none_rows = [r for r in t08_rows if r.get("state") == "none"]
    assert none_rows == [], f"T08 仍有未清零 none: {none_rows}"
    assert sum(1 for r in t08_rows if r.get("state") == "full") >= 39


def test_f15_all_sixteen_subcategories_covered() -> None:
    f15 = atlas.load(ROOT, "15")
    subs = {s["id"] for s in f15["subs"]}
    assert len(subs) == 16
    own_terms = {t["id"]: t["sub"] for t in f15["terms"] if t.get("state") == "own"}
    covered = {own_terms[x["term"]] for x in atlas.links(ROOT) if x["term"] in own_terms}
    assert covered == subs, f"F15 仍缺小类: {sorted(subs - covered)}"
