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
