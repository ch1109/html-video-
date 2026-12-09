from tools._fingerprint import composition_fingerprint


def test_fingerprint_tracks_content_paths_and_ignores_cache(tmp_path):
    (tmp_path / "index.html").write_text("a")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets/x.css").write_text("b")
    fp = composition_fingerprint(tmp_path)
    (tmp_path / ".hyperframes").mkdir()
    (tmp_path / ".hyperframes/cache").write_text("z")
    assert composition_fingerprint(tmp_path) == fp
    (tmp_path / "assets/x.css").write_text("c")
    assert composition_fingerprint(tmp_path) != fp
    (tmp_path / "assets/x.css").write_text("b")
    (tmp_path / "assets/x.css").rename(tmp_path / "assets/y.css")
    assert composition_fingerprint(tmp_path) != fp
    (tmp_path / "assets/y.css").unlink()
    assert composition_fingerprint(tmp_path) != fp


def _director_project(tmp_path):
    import json
    p = tmp_path / "P"
    (p / "composition" / "assets").mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": "P", "engine": "html-director"}), encoding="utf-8")
    (p / "output_video.html").write_text('<link rel="stylesheet" href="composition/tokens.css">', encoding="utf-8")
    (p / "composition" / "tokens.css").write_text(":root{--a:1}", encoding="utf-8")
    (p / "composition" / "assets" / "mix.wav").write_bytes(b"RIFF")
    return p


def test_director_fingerprint_tracks_composition_dir(tmp_path):
    """导演 HTML 引用 composition/ 下的 tokens、字体、混音：改了它们，指纹必须变。"""
    from tools._fingerprint import director_fingerprint
    p = _director_project(tmp_path)
    fp = director_fingerprint(p)
    (p / "composition" / "tokens.css").write_text(":root{--a:2}", encoding="utf-8")
    assert director_fingerprint(p) != fp
    (p / "composition" / "tokens.css").write_text(":root{--a:1}", encoding="utf-8")
    (p / "composition" / "assets" / "mix.wav").write_bytes(b"RIFF2")
    assert director_fingerprint(p) != fp


def test_director_fingerprint_accepts_records_made_by_previous_algorithm(tmp_path):
    """旧版本记录（不含 composition/ 的算法）仍按原强度视为一致，已导出的版本不会突然全部「过期」。"""
    from tools._fingerprint import director_fingerprint, director_fingerprint_legacy, director_fingerprint_matches
    p = _director_project(tmp_path)
    legacy, cur = director_fingerprint_legacy(p), director_fingerprint(p)
    assert legacy != cur
    assert director_fingerprint_matches(p, cur)
    assert director_fingerprint_matches(p, legacy)
    assert not director_fingerprint_matches(p, None)
    assert not director_fingerprint_matches(p, "sha256:deadbeef")
    # 新记录：composition/ 一改就不再一致
    (p / "composition" / "tokens.css").write_text(":root{--a:9}", encoding="utf-8")
    assert not director_fingerprint_matches(p, cur)
    # 旧记录改 output_video.html 也照旧失效
    (p / "output_video.html").write_text("<html>改过</html>", encoding="utf-8")
    assert not director_fingerprint_matches(p, legacy)


def test_engine_spec_fingerprint_matches(tmp_path):
    from tools._fingerprint import director_fingerprint_legacy
    from tools.engines import registry
    p = _director_project(tmp_path)
    spec = registry.get("html-director")
    assert spec.matches_fingerprint(p, director_fingerprint_legacy(p))
    assert spec.matches_fingerprint(p, spec.fingerprint(p))
    hf = registry.get("hyperframes")
    assert hf.matches_fingerprint(p, hf.fingerprint(p)) and not hf.matches_fingerprint(p, director_fingerprint_legacy(p))


def test_director_gate_accepts_legacy_check_report(tmp_path):
    import json
    from tools._fingerprint import director_fingerprint_legacy
    from tools.engines import html_director
    p = _director_project(tmp_path)
    (p / "checks").mkdir()
    rep = {"status": "pass", "metrics": {"fingerprint": director_fingerprint_legacy(p)}}
    (p / "checks" / "director-check.json").write_text(json.dumps(rep), encoding="utf-8")
    assert html_director.gate_checked(p, {}) == []
