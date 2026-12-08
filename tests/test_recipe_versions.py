"""S11-T2.4 配方版本归档：晋升候选时旧批准版本原样归档，`@旧版本` 引用继续可用，归档只读。"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

from tools import _recipe, promote

ROOT = Path(__file__).resolve().parent.parent
RID = "SCN-lightbox-balance"


def _ws(tmp_path: Path) -> Path:
    ws = tmp_path / "ws"
    shutil.copytree(ROOT / "scenes" / RID, ws / "scenes" / RID)
    prev = ws / "projects/PROJECT-M1-DIRECTOR/previews/v002-grid.png"
    prev.parent.mkdir(parents=True)
    prev.write_bytes(b"png")
    return ws


def test_promote_archives_old_version_and_keeps_refs(tmp_path):
    ws = _ws(tmp_path)
    main = ws / "scenes" / RID
    before = _recipe.file_digests(main)
    assert _recipe.load_manifest(main)["version"] == "0.1.0"

    res = promote.promote_recipe_version(ws, RID, version="0.1.1", approver="用户本人", reason="对比度修正")
    assert res.final_status() == "pass", res.issues

    mf = _recipe.load_manifest(main)
    assert (mf["version"], mf["status"]) == ("0.1.1", "approved")
    assert mf["promotion"]["previousVersion"] == "0.1.0" and "candidateOf" not in mf
    assert not (main / "candidates").exists()
    archive = main / "versions" / "0.1.0"
    assert _recipe.file_digests(archive) == before  # 旧批准版本逐字节不变
    sealed = json.loads((archive / _recipe.ARCHIVE_MANIFEST).read_text(encoding="utf-8"))
    assert sealed["files"] == before and sealed["supersededBy"] == "0.1.1"

    assert _recipe.resolve_recipe_dir(ws, f"{RID}@0.1.0") == archive
    assert _recipe.resolve_recipe_dir(ws, f"{RID}@0.1.1") == main
    assert _recipe.resolve_recipe_dir(ws, RID) == main
    assert _recipe.resolve_recipe_dir(ws, f"{RID}@9.9.9") is None
    assert _recipe.validate_manifest(archive, ws) == []
    assert _recipe.validate_manifest(main, ws) == []
    assert json.loads((ws / "system/registry/index.json").read_text(encoding="utf-8"))["recipes"][0]["ref"] == f"{RID}@0.1.1"


def test_promote_refusals(tmp_path):
    ws = _ws(tmp_path)
    assert promote.promote_recipe_version(ws, RID, version="0.1.1", approver=" ").issues[0]["code"] == "APPROVER_REQUIRED"
    assert promote.promote_recipe_version(ws, RID, version="0.2.0", approver="u").issues[0]["code"] == "CANDIDATE_MISSING"
    cand = ws / "scenes" / RID / "candidates" / "0.1.1"
    mf = json.loads((cand / "manifest.json").read_text(encoding="utf-8"))
    (cand / "manifest.json").write_text(json.dumps({**mf, "status": "approved"}), encoding="utf-8")
    res = promote.promote_recipe_version(ws, RID, version="0.1.1", approver="u")
    assert res.issues[0]["code"] == "CANDIDATE_INVALID"
    assert _recipe.load_manifest(ws / "scenes" / RID)["version"] == "0.1.0"  # 拒绝时不动主目录
    assert not (ws / "scenes" / RID / "versions").exists()


def test_archive_tamper_is_detected(tmp_path):
    ws = _ws(tmp_path)
    assert promote.promote_recipe_version(ws, RID, version="0.1.1", approver="u").final_status() == "pass"
    archive = ws / "scenes" / RID / "versions" / "0.1.0"
    (archive / "scene.html").write_text("<!-- 改过 -->", encoding="utf-8")
    errs = _recipe.validate_manifest(archive, ws)
    assert any("sha256 不一致" in e for e in errs)
