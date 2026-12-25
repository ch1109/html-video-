"""开源资源流水线（S35）：等级由证据算、授权不靠猜、外部代码出不了隔离区。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import look_library as lib
from tools import open_fonts, open_source as osrc, open_transitions as trans

ROOT = Path(__file__).resolve().parents[1]
MIT = "Permission is hereby granted, free of charge, to any person obtaining a copy of this software"
C = "a" * 40


def _box(tmp_path: Path) -> Path:
    (tmp_path / "library/open").mkdir(parents=True)
    (tmp_path / "library/samples/E900").mkdir(parents=True)
    (tmp_path / "library/samples/E900/manifest.json").write_text("{}")
    return tmp_path


def _rec(**kw):
    return {"id": "OS-demo", "name": "示例", "url": "https://github.com/a/b", "commit": C, "types": ["E"], "use": "转场", "checked": {"at": "2026-12-25"},
            "rights": [{"part": "code", "state": "clear", "from": "LICENSE", "at": "2026-12-25"}], "parts": [], **kw}


@pytest.mark.parametrize("name,text,kind", [
    ("LICENSE", MIT, "MIT"),
    ("LICENSE.md", "Permission is hereby granted, free of charge, to any person eligible for the \"Free License\"", osrc.LOOK),
    ("LICENSE", "Apache License\n   Version 2.0, January 2004", "Apache-2.0"),
    ("LICENSE", "Apache License Version 2.0\nGNU AFFERO GENERAL PUBLIC LICENSE\nGNU General Public License", osrc.LOOK),
    ("LICENSE", "Mozilla Public License Version 2.0 … GNU General Public License", "MPL-2.0"),
    ("OFL.txt", "SIL OPEN FONT LICENSE Version 1.1\n" + MIT, "OFL-1.1"),
    ("CREDITS.md", "distributed under the Apache License, Version 2.0", osrc.LOOK),
    ("LICENSE", "All rights reserved.", osrc.LOOK),
])
def test_licence_is_recognised_only_from_its_own_words(name, text, kind):
    assert osrc.licence_kind(name, text) == kind


def test_level_needs_every_step_below_it(tmp_path):
    root = _box(tmp_path)
    shot = tmp_path / "a.jpg"
    shot.write_bytes(b"x" * 10)
    ev = osrc.keep(root, "OS-demo", shot, "run.jpg")
    assert osrc.level(root, {"url": "https://github.com/a/b"}) == 0
    assert osrc.level(root, _rec(rights=[])) == 1
    assert osrc.level(root, _rec(commit="main")) == 1
    assert osrc.level(root, _rec()) == 2
    part = {"ran": {**ev, "saw": "看过六帧"}}
    assert osrc.level(root, _rec(), part) == 3
    part["used"] = {**ev, "project": "p", "version": "v001"}
    assert osrc.level(root, _rec(), part) == 3, "没改造过，不能直接跳到作品里用过"
    part["adapted"] = {**ev, "asset": "E900"}
    assert osrc.level(root, _rec(), part) == 5
    assert osrc.level(root, _rec(rights=[{"part": "code", "state": "reference", "from": "x", "at": "y"}]), part) == 3, "只能参考的资源不能算可用资产"


def test_level_drops_when_evidence_is_gone_or_changed(tmp_path):
    root = _box(tmp_path)
    shot = tmp_path / "a.jpg"
    shot.write_bytes(b"x")
    ev = osrc.keep(root, "OS-demo", shot, "run.jpg")
    rec = _rec(parts=[{"name": "甲", "ran": {**ev, "saw": "看过"}}])
    (root / "library/open/OS-demo.json").write_text(json.dumps(rec))
    assert osrc.rows(root)[0]["level"] == 3 and osrc.check(root) == []
    (root / "library/open/evidence/OS-demo/run.jpg").write_bytes(b"changed")
    assert osrc.rows(root)[0]["level"] == 2 and "证据" in osrc.check(root)[0]


def test_ledger_rejects_unknown_rights_and_handwritten_levels(tmp_path):
    root = _box(tmp_path)
    rec = _rec(level=5, rights=[{"part": "code", "state": "unknown", "from": "", "at": ""}], parts=[{"name": "甲", "adapted": {"asset": "E900"}}])
    (root / "library/open/OS-demo.json").write_text(json.dumps(rec))
    said = "\n".join(osrc.check(root))
    assert "等级是算出来的" in said and "不能改成可用资产" in said


def test_strictest_part_decides_the_whole():
    assert osrc.rights({"rights": [{"state": "clear"}, {"state": "credit"}]}) == "credit"
    assert osrc.rights({"rights": [{"state": "clear"}, {"state": "unknown"}]}) == "unknown"
    assert osrc.rights({}) == "unknown"


def test_rule_files_are_renamed_not_loaded(tmp_path):
    for f in ("CLAUDE.md", "a/AGENTS.md", "b/SKILL.md", ".claude/settings.json", "src/x.js"):
        (tmp_path / f).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / f).write_text("x")
    osrc.set_aside(tmp_path)
    names = {p.name for p in tmp_path.rglob("*")}
    assert not names & osrc.RULE_NAMES and "x.js" in names


def test_audit_reports_install_scripts_without_running_them(tmp_path):
    (tmp_path / "package.json").write_text(json.dumps({"scripts": {"postinstall": "touch ran"}}))
    (tmp_path / "a.js").write_text("fetch('https://x')")
    got = osrc.audit(tmp_path)
    assert got["installHooks"] == ["package.json：postinstall = touch ran"] and "联网" in got["found"] and not (tmp_path / "ran").exists()


def test_outside_code_runs_offline_and_cannot_write_elsewhere(tmp_path, monkeypatch):
    monkeypatch.setenv("AVS_OPEN_LAB", str(tmp_path / "lab"))
    monkeypatch.setenv("SECRET_TOKEN", "s")
    code = "import os,socket\nprint(os.environ.get('SECRET_TOKEN'))\ntry:\n socket.create_connection(('1.1.1.1',443),2); print('net')\nexcept OSError: print('no-net')\n" \
           "try:\n open(os.path.expanduser(%r),'w'); print('wrote')\nexcept OSError: print('no-write')" % str(ROOT / ".should-not-exist")
    got = osrc.sealed(["/usr/bin/python3", "-I", "-c", code], tmp_path, write=[tmp_path]).stdout.split()
    assert got == ["None", "no-net", "no-write"] and not (ROOT / ".should-not-exist").exists()


# ---------------------------------------------------------------- 真实台账与资产

def test_real_ledger_is_clean():
    assert osrc.check(ROOT) == []


def test_every_open_transition_keeps_author_and_licence():
    known = trans._known(ROOT)
    table = {f"transitions/{r['file']}.glsl": r for r in trans.rows(ROOT)}
    assert len(known) >= 60 and set(known) == set(table)
    for rel, aid in known.items():
        m, code = lib.manifest_of(ROOT, aid) if hasattr(lib, "manifest_of") else lib.samples(ROOT)[aid], (ROOT / "library/samples" / aid / "effect.js").read_text("utf-8")
        assert m["source"]["license"] in trans.OPEN_OK and m["source"]["author"] and f"Author: {m['source']['author']}" in code, aid
        assert m["title"] == table[rel]["name"] and m["fit"] and m["unfit"]
        assert lib.read_json(ROOT / "library/samples" / aid / "loop.json")["sampleSha"] == lib.sample_sha(ROOT, aid), f"{aid} 的预览不是现在这份代码渲染的"


def test_font_table_is_locked():
    lock = lib.read_json(ROOT / open_fonts.LOCK)
    assert lock["licence"] == "OFL-1.1" and {r["file"] for r in open_fonts.rows(ROOT)} == set(lock["files"])
    with pytest.raises(lib.LookError):
        open_fonts.pick(ROOT, ["没有这个字体"])


def test_shader_prompts_carry_the_original_code_and_credit():
    from tools import look_prompts as lp
    t = lp.make(ROOT, "E061", "replica", original=True)["text"]
    assert "// Author: gre" in t and "vec4 transition(vec2 uv)" in t and "MIT 许可证" in t
    assert "\\`" not in t and "## 运动与节奏\n\n" not in t


def test_prompt_works_out_numbers_written_in_the_copy():
    from tools import look_prompts as lp
    t = lp.make(ROOT, "S240", "replica", original=True, params={"price": 30, "cups": 50})["text"]
    assert "一杯 30 元，老板只剩 4 元" in t and "卖满 50 杯" in t and "{" not in t


def test_choices_are_written_the_way_the_page_reads_them():
    for aid, m in lib.samples(ROOT).items():
        for p in m.get("params") or []:
            assert p["type"] != "choice" or isinstance(p["options"], dict) and p["default"] in p["options"], f"{aid} {p['key']}"


def test_only_light_files_are_taken_by_default():
    files = [{"path": "src/a.js", "size": 9_000}, {"path": "videos/film.mp4", "size": 90_000_000}, {"path": "art/big.png", "size": 3_000_000}, {"path": "font/x.ttf", "size": 9_000}, {"path": "LICENSE", "size": 1_000}]
    got = osrc.choose(files)
    assert got["files"] == ["src/a.js", "LICENSE"] and got["skipped"] == 3 and got["skippedMb"] > 90 and got["largest"][0].startswith("videos/film.mp4")
    assert osrc.choose(files, ["art"])["files"] == ["art/big.png", "LICENSE"], "点名要的目录才取大图"
    with pytest.raises(lib.LookError, match="先问用户"):
        osrc.choose(files, ["videos"])


def test_fonts_are_fetched_only_when_a_sample_needs_them():
    need = open_fonts.used(ROOT)
    assert need and len(need) < 8 and need <= {r["family"] for r in open_fonts.rows(ROOT)}


def test_open_samples_stay_light():
    for aid, m in lib.samples(ROOT).items():
        if not (m.get("source") or {}).get("open"):
            continue
        folder = ROOT / "library/samples" / aid
        total = sum(f.stat().st_size for f in folder.rglob("*") if f.is_file())
        assert total <= 2_500_000 and (folder / "loop.webm").stat().st_size <= 1_000_000, f"{aid} 太大：{total / 1e6:.1f} MB"
