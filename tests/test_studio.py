import hashlib
import json

from tools import studio


def test_version_parse_and_compare():
    assert studio.parse_version("v24.9.0") == (24, 9, 0)
    assert studio.parse_version("ffmpeg version 7.1.1 Copyright") == (7, 1, 1)
    assert studio.version_ge((24, 9, 0), (22, 19, 0))
    assert not studio.version_ge((22, 18, 9), (22, 19, 0))


def test_font_check_detects_mismatch(tmp_path):
    (tmp_path / "media/fonts").mkdir(parents=True)
    f = tmp_path / "media/fonts/a.otf"
    f.write_bytes(b"abc")
    good = hashlib.sha256(b"abc").hexdigest()
    (tmp_path / "media/fonts/fonts.json").write_text(json.dumps({"fonts": [
        {"id": "A", "path": "media/fonts/a.otf", "sha256": good},
        {"id": "B", "path": "media/fonts/a.otf", "sha256": "0" * 64},
        {"id": "C", "path": "media/fonts/none.otf", "sha256": good}]}))
    checks = studio.check_fonts(tmp_path)
    assert [c.state for c in checks] == ["pass", "fail", "fail"]
