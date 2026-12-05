import json

import pytest

from tools import compile_tokens as ct


def test_load_valid_tokens(tokens_file):
    t = ct.load_tokens(tokens_file)
    assert t["canvas"]["width"] == 1080


def test_schema_error_reports_field_path(tmp_path, tokens_dict):
    del tokens_dict["canvas"]["fps"]
    tokens_dict["color"]["palette"]["ink"] = "blue"
    p = tmp_path / "t.json"
    p.write_text(json.dumps(tokens_dict))
    with pytest.raises(ct.TokenError) as e:
        ct.load_tokens(p)
    msg = str(e.value)
    assert "canvas" in msg and "fps" in msg
    assert "color/palette/ink" in msg


def test_css_is_deterministic_and_complete(tokens_file):
    t = ct.load_tokens(tokens_file)
    css1, css2 = ct.render_css(t), ct.render_css(t)
    assert css1 == css2
    assert css1.startswith("/* 自动生成")
    for needle in ["--canvas-w: 1080px", "--safe-top: 220px", "--font-sans: 'Test Sans'",
                   "--fs-title: 112px", "--fs-min: 44px", "--color-accent: #E4472B",
                   "--space-2: 16px", "@font-face", "font-weight: 900",
                   "url('assets/fonts/font900.otf')", ".safe-box", ".caption-band"]:
        assert needle in css1, needle


def test_js_exports_motion(tokens_file):
    js = ct.render_js(ct.load_tokens(tokens_file))
    assert "window.TOKENS" in js
    assert '"enter": "power3.out"' in js


def test_build_copies_fonts_and_verifies_sha(tmp_path, tokens_file, tokens_dict):
    out = tmp_path / "comp"
    res = ct.build(tokens_file, out)
    assert (out / "tokens.css").exists() and (out / "tokens.js").exists()
    assert (out / "assets/fonts/font400.otf").read_bytes().startswith(b"FAKEFONT")
    assert res.final_status() == "pass"
    tokens_dict["typography"]["families"]["sans"]["files"][0]["sha256"] = "0" * 64
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps(tokens_dict))
    res2 = ct.build(bad, tmp_path / "comp2")
    assert res2.final_status() == "fail"
    assert res2.issues[0]["code"] == "FONT_SHA_MISMATCH"


def _comp(tmp_path, html, css=""):
    d = tmp_path / "composition"
    (d / "compositions").mkdir(parents=True)
    (d / "index.html").write_text(html, encoding="utf-8")
    if css:
        (d / "compositions" / "scene.html").write_text(css, encoding="utf-8")
    return d


GOOD = """<html><head><link rel="stylesheet" href="tokens.css"></head>
<body><style>.t{font-family: var(--font-sans); font-size: var(--fs-title); color: var(--color-ink);}
.x{background: rgba(228, 71, 43, 0.4); font-size: 64px;} #sc01-num5{color:#e4472b}</style>
<script>gsap.to("#sc01-num5", {fontSize: 112, color: "#F4EFE6"})</script></body></html>"""


def codes(res):
    return [i["code"] for i in res.issues]


def test_lint_clean(tmp_path, tokens_file):
    res = ct.lint(ct.load_tokens(tokens_file), _comp(tmp_path, GOOD))
    assert res.final_status() == "pass", res.issues


def test_lint_detects_violations_with_line_numbers(tmp_path, tokens_file):
    bad = """<template><style>
.a{font-family: "PingFang SC", sans-serif;}
.b{color: #00FF00;}
.c{font-size: 30px;}
.d{fill: rgb(1,2,3);}
.e{color: white;}
.f{font-size: 70px;}
.g{color: #123456;} /* tokens-lint: allow 用户批准例外 */
</style></template>"""
    res = ct.lint(ct.load_tokens(tokens_file), _comp(tmp_path, GOOD, bad))
    by = {(i["code"], i["line"]) for i in res.issues}
    assert ("TOKEN_FONT_UNAPPROVED", 2) in by
    assert ("TOKEN_COLOR_OUTSIDE_PALETTE", 3) in by
    assert ("TOKEN_FONT_SIZE_OUT_OF_RANGE", 4) in by
    assert ("TOKEN_COLOR_OUTSIDE_PALETTE", 5) in by
    assert ("TOKEN_COLOR_OUTSIDE_PALETTE", 6) in by
    assert ("TOKEN_FONT_SIZE_OFF_SCALE", 7) in by
    assert ("TOKEN_EXCEPTION", 8) in by
    sev = {i["code"]: i["severity"] for i in res.issues}
    assert sev["TOKEN_FONT_SIZE_OFF_SCALE"] == "warning"
    assert sev["TOKEN_EXCEPTION"] == "info"
    assert res.final_status() == "fail"
    assert all(i["location"].endswith("compositions/scene.html") for i in res.issues)


def test_lint_requires_tokens_css(tmp_path, tokens_file):
    res = ct.lint(ct.load_tokens(tokens_file), _comp(tmp_path, "<html><body></body></html>"))
    assert "TOKEN_CSS_MISSING" in codes(res)


def test_lint_ignores_id_selectors_and_tokens_css(tmp_path, tokens_file):
    d = _comp(tmp_path, GOOD + '<script>gsap.to("#bad", {x:1}); q("#add-1")</script>')
    (d / "tokens.css").write_text(".z{color:#FFFFFF}")
    res = ct.lint(ct.load_tokens(tokens_file), d)
    assert res.final_status() == "pass", res.issues


def test_zones_cover_four_margins(tokens_file):
    z = ct.zones(ct.load_tokens(tokens_file))
    assert len(z) == 4
    assert "x0=0;y0=0;x1=1;y1=0.114583" in z[0]
    assert all("severity=error" in s for s in z)


def test_caption_band_with_lateral_margins(tokens_file, tokens_dict, tmp_path):
    tokens_dict["safeArea"]["captionBand"].update({"left": 120, "right": 300})
    tokens_dict["safeArea"]["platforms"] = ["tiktok", "shorts"]
    p = tmp_path / "t2.json"
    p.write_text(json.dumps(tokens_dict))
    t = ct.load_tokens(p)
    css = ct.render_css(t)
    assert "--caption-left: 120px" in css and "--caption-right: 300px" in css
    assert "left: var(--caption-left)" in css
    z = ct.caption_zone(t)
    assert z == "x0=0.111111;y0=0.71875;x1=0.722222;y1=0.8125;severity=error;seek=.1,.3,.5,.7,.9"


def test_caption_zone_absent_without_band(tokens_file, tokens_dict, tmp_path):
    del tokens_dict["safeArea"]["captionBand"]
    p = tmp_path / "t3.json"
    p.write_text(json.dumps(tokens_dict))
    assert ct.caption_zone(ct.load_tokens(p)) is None


def test_bad_platform_rejected(tmp_path, tokens_dict):
    tokens_dict["safeArea"]["platforms"] = ["weibo"]
    p = tmp_path / "t4.json"
    p.write_text(json.dumps(tokens_dict))
    with pytest.raises(ct.TokenError):
        ct.load_tokens(p)


def _cstates(res):
    return {c.name: c.state for c in res.checks}


def test_lint_reports_one_check_per_rule(tmp_path, tokens_file):
    res = ct.lint(ct.load_tokens(tokens_file), _comp(tmp_path, GOOD))
    assert _cstates(res) == {"files-scanned": "pass", "tokens-css": "pass", "font-family": "pass",
                             "color-palette": "pass", "font-size": "pass"}
    bad = "<template><style>.b{color: #00FF00;} .f{font-size: 70px;}</style></template>"
    st = _cstates(ct.lint(ct.load_tokens(tokens_file), _comp(tmp_path / "b", GOOD, bad)))
    assert st["color-palette"] == "fail" and st["font-size"] == "needs-review" and st["font-family"] == "pass"


def test_lint_on_empty_dir_is_not_a_pass(tmp_path, tokens_file):
    (tmp_path / "empty").mkdir()
    res = ct.lint(ct.load_tokens(tokens_file), tmp_path / "empty")
    st = _cstates(res)
    assert st["files-scanned"] == "not-tested" and res.final_status() != "pass"
