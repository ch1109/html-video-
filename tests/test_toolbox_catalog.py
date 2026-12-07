"""S7-I 工具目录：结构合法；adopt 项必须写明接入点；trial 项的评估单（若已写）必须存在。"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "system" / "toolbox" / "catalog.json"


def test_catalog_structure():
    cat = json.loads(CAT.read_text(encoding="utf-8"))
    items = cat["items"]
    ids = [i["id"] for i in items]
    assert len(ids) == len(set(ids))
    for i in items:
        assert i["rating"] in cat["ratings"], i["id"]
        assert i["category"] in {"engine", "motion", "edit", "style", "font", "skill", "index"}, i["id"]
        assert i["repo"].count("/") == 1 and isinstance(i["stars"], int) and i["reason"], i["id"]
        if i["rating"] == "adopt":
            assert i["integration"], f"{i['id']} 为 adopt 但未写接入点"
            target = i["integration"].split()[0]
            assert (ROOT / target).exists(), f"{i['id']} 接入点不存在：{target}"
        if i.get("evaluation"):
            assert (ROOT / i["evaluation"]).is_file(), f"{i['id']} 评估单不存在"


def test_toolbox_md_in_sync():
    import importlib.util
    spec = importlib.util.spec_from_file_location("toolbox_md", ROOT / "scripts" / "toolbox_md.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    cat = json.loads(CAT.read_text(encoding="utf-8"))
    assert (ROOT / "system/toolbox/TOOLBOX.md").read_text(encoding="utf-8") == mod.render(cat), "TOOLBOX.md 与 catalog.json 不同步，运行 scripts/toolbox_md.py"
