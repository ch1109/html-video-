import json

from tools import sync_registry as sr


def _w(p, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data), encoding="utf-8")


def test_empty_root_gives_empty_index(tmp_path):
    res, index, catalog = sr.sync(tmp_path)
    assert res.final_status() == "pass"
    assert index["styles"] == [] and index["recipes"] == [] and catalog["assets"] == []


def test_collects_and_validates(tmp_path):
    _w(tmp_path / "styles/STYLE-001/versions/1.0.0/tokens.json",
       {"id": "STYLE-001", "version": "1.0.0", "status": "approved"})
    _w(tmp_path / "scenes/SCN-a/manifest.json", {"id": "SCN-a", "version": "0.1.0", "status": "draft",
                                                 "semanticTags": ["number"]})
    (tmp_path / "media/fonts").mkdir(parents=True)
    (tmp_path / "media/fonts/a.otf").write_bytes(b"x")
    _w(tmp_path / "media/fonts/fonts.json", {"fonts": [
        {"id": "AST-a", "path": "media/fonts/a.otf", "license": "commercial-ok"},
        {"id": "AST-b", "path": "media/fonts/missing.otf", "license": "commercial-ok"},
        {"id": "AST-a", "path": "media/fonts/a.otf", "license": "weird"}]})
    res, index, catalog = sr.sync(tmp_path)
    assert index["styles"][0]["ref"] == "STYLE-001@1.0.0"
    assert index["recipes"][0]["ref"] == "SCN-a@0.1.0"
    codes = sorted(i["code"] for i in res.issues)
    assert codes == ["DUPLICATE_ID", "INVALID_LICENSE", "PATH_MISSING"]
    assert len(catalog["assets"]) == 3
    assert res.final_status() == "fail"


def test_write_is_deterministic(tmp_path):
    sr.run(tmp_path)
    a = (tmp_path / "system/registry/index.json").read_text()
    sr.run(tmp_path)
    assert a == (tmp_path / "system/registry/index.json").read_text()
