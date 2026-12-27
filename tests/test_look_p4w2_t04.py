"""Phase 4 第二波 T04（S193、S211、E014）双输入升级专项单元测试。"""
from __future__ import annotations

import base64
import json
import re
from pathlib import Path

import pytest

from tools import look_pages as pages, look_samples as smp, look_views as views

REPO = Path(__file__).resolve().parents[1]
TARGETS = ("S193", "S211", "E014")
PNG_1X1 = (
    "data:image/png;base64,"
    + base64.b64encode(
        base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        )
    ).decode()
)
FORBIDDEN_JS = re.compile(r"\b(?:Math\.random|Date\.now|performance\.now|fetch\s*\(|requestAnimationFrame\s*\(|setTimeout\s*\(|setInterval\s*\()")


@pytest.mark.parametrize("sid", TARGETS)
def test_t04_manifest_has_standard_from_to_with_real_files(sid: str):
    m = smp.manifest(REPO, sid)
    by_key = {p["key"]: p for p in m["params"]}
    assert {"from", "to"} <= set(by_key), sid
    for k in ("from", "to"):
        p = by_key[k]
        assert p["type"] == "image"
        assert p.get("file"), f"{sid}.{k} 缺少默认 file，join.js 硬切对比将裂图"
        fpath = (REPO / p["file"]).resolve()
        assert fpath.is_relative_to((REPO / "library").resolve()) and fpath.is_file(), fpath
        assert fpath.stat().st_size > 1000, fpath


def test_t04_existing_params_preserved_and_s211_migrated():
    s211 = smp.manifest(REPO, "S211")
    keys211 = {p["key"] for p in s211["params"]}
    assert {"from", "to", "capA", "capB", "dir", "power", "film"} == keys211
    assert "imgA" not in keys211 and "imgB" not in keys211
    assert s211["duration"] == 8 and s211["aspects"] == ["16:9", "9:16", "1:1"]

    s193 = smp.manifest(REPO, "S193")
    keys193 = {p["key"] for p in s193["params"]}
    assert {"from", "to", "folder", "title", "p1", "p2", "p3", "ask", "result"} == keys193
    assert s193["duration"] == 10 and s193["uses"] == ["E014"]

    e014 = smp.manifest(REPO, "E014")
    keys014 = {p["key"] for p in e014["params"]}
    assert {"from", "to", "title"} == keys014
    assert e014["duration"] == 4 and e014["effect"] is True and e014["uses"] == ["E014"]


def test_s211_page_template_meta_synced_with_manifest():
    p = json.loads((REPO / "library/pages/S211.json").read_text("utf-8"))
    slot_keys = [s["key"] for s in p["templateMeta"]["slots"]]
    manifest_keys = [x["key"] for x in smp.manifest(REPO, "S211")["params"]]
    assert "imgA" not in slot_keys and "imgB" not in slot_keys
    assert slot_keys == manifest_keys
    assert pages.check(REPO) == []


def test_t04_views_upgrade_to_full_swap():
    assert views.check(REPO) == []
    for sid in TARGETS:
        v = pages.build(REPO, sid)["view"]
        assert v["type"] == "T04", sid
        assert v["state"] == "full", sid
        assert v["able"]["swap"] is True, sid
    t04_full = [r for r in views.ledger(REPO) if r["type"] == "T04" and r["state"] == "full"]
    assert len(t04_full) >= 63, len(t04_full)


@pytest.mark.parametrize("sid", TARGETS)
def test_t04_custom_image_swap_and_default_data_url(sid: str):
    m = smp.manifest(REPO, sid)
    defaults = smp.clean_params(m, {}, REPO)
    assert defaults["from"].startswith("data:image/") and defaults["to"].startswith("data:image/")

    swapped = smp.clean_params(m, {"from": PNG_1X1, "to": PNG_1X1}, REPO)
    assert swapped["from"] == PNG_1X1 and swapped["to"] == PNG_1X1

    page_html = smp.html(REPO, sid, params={"from": PNG_1X1, "to": PNG_1X1}, width=1920, height=1080)
    assert f'"from": "{PNG_1X1}"' in page_html
    assert f'"to": "{PNG_1X1}"' in page_html


@pytest.mark.parametrize("sid", TARGETS)
def test_t04_sample_js_is_deterministic_and_clean(sid: str):
    js = (REPO / "library/samples" / sid / "sample.js").read_text("utf-8")
    assert not FORBIDDEN_JS.search(js), sid
    assert "filter:" not in js and "blur(" not in js, sid
    if sid == "S211":
        assert "imgA" not in js and "imgB" not in js and '"img" +' not in js
        assert "p.from" in js and "p.to" in js
    else:
        assert "params.from" in js and "params.to" in js
