"""风格集锦的点选、建单、换稿和装配回归。只在临时工作区创建项目。"""
import json
import shutil
from pathlib import Path

from tools import _recipe, assemble, compile_tokens, first_cut, style_plates, tasks, workbench_api

ROOT = Path(__file__).resolve().parents[1]


def test_all_plates_registered_and_resolvable():
    entries = [s for s in workbench_api.list_styles(ROOT) if s.get("plate")]
    refs = {s["plate"]["index"]: s["ref"] for s in entries}
    assert len(entries) == len(refs) == 30
    recipe = ROOT / "scenes/SCN-style-plate"
    assert _recipe.validate_manifest(recipe, ROOT) == []
    assert set(_recipe.load_manifest(recipe)["compatibleStyles"]) == set(refs.values())
    registered = json.loads((ROOT / "system/registry/index.json").read_text())
    assert set(refs.values()) <= {s["ref"] for s in registered["styles"]}
    for s in entries:
        item = s["plate"]
        n = item["index"]
        folder = ROOT / s["path"]
        assert refs[n] == f"STYLE-{100+n}@0.1.0"
        for key in [s["ref"], s["displayName"], str(n), f"集锦{n:02}号"]:
            assert style_plates.resolve(ROOT, key) == (s["ref"], folder)
        tokens = compile_tokens.load_tokens(folder / "tokens.json")
        evidence = json.loads((folder / "tokens.evidence.json").read_text())
        assert not compile_tokens.evidence_missing(tokens, evidence)
        assert (folder / "tokens.css").read_text() == compile_tokens.render_css(tokens)
        assert (folder / "tokens.js").read_text() == compile_tokens.render_js(tokens)
    for other in ("STYLE-002@1.0.0", "暗房审片台", "31", "00", "10秒", "../10", "STYLE-110@1.0.0"):
        assert style_plates.resolve(ROOT, other) is None


def test_plate_task_to_new_script(tmp_path):
    for folder in ("styles/STYLE-110", "scenes/SCN-style-plate"):
        shutil.copytree(ROOT / folder, tmp_path / folder, ignore=shutil.ignore_patterns("*.otf"))
    task = tasks.create(tmp_path, {
        "title": "四季", "styleRef": "水墨山水", "voice": "none",
        "brief": "春分，白昼渐长。\n\n夏至，日影变短。",
    }, by="agent", source="chat")
    ref = "STYLE-110@0.1.0"
    assert task["style"]["styleRef"] == ref
    pid = tasks.claim(tmp_path, task["id"])["projectId"]
    project = tmp_path / "projects" / pid
    cfg = json.loads((project / "project.json").read_text())
    assert cfg["styleRef"] == ref
    assert cfg["tokensPath"] == "styles/STYLE-110/candidates/0.1.0/tokens.json"
    assert (project / "style/preview.html").is_file()
    assert "水墨山水" in (project / "style/design.md").read_text()
    draft = first_cut.draft_storyboard_from_script(tmp_path, pid, overwrite=True)
    scenes = draft["storyboard"]["scenes"]
    assert [scene["params"]["value"] for scene in scenes] == ["春分", "夏至"]
    assert all(scene["recipeRef"] == "SCN-style-plate@0.1.0" for scene in scenes)
    result = assemble.assemble_project(project, root=tmp_path)
    assert not result.issues
    comp = project / "composition"
    assert (comp / "assets/plate.js").read_bytes() == (project / "style/plate.js").read_bytes()
    assert "夏至" in (comp / "params/SC02.js").read_text()
    assert "春分" not in (comp / "params/SC02.js").read_text()


def test_no_implicit_ratio_and_preview_escaping(tmp_path):
    data = style_plates.params("增长率达到 37.5%。")
    assert data["value"] == "37.5%" and "ratio" not in data
    style_plates.attach(tmp_path, style_plates.resolve(ROOT, "19")[1], '</script><img src=x>')
    preview = (tmp_path / "style/preview.html").read_text()
    assert "<img" not in preview and "</script><img" not in preview

