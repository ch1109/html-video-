"""S8-J1 第三方 skill 收录：内容未被改动、许可齐全、不会被 Claude Code 自动注册为 skill。"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TP = ROOT / "third_party" / "skills"


def _mod():
    spec = importlib.util.spec_from_file_location("vendor_skills", ROOT / "scripts" / "vendor_skills.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_manifest_integrity():
    assert _mod().verify() == []


def test_sources_complete():
    src = json.loads((TP / "sources.json").read_text(encoding="utf-8"))["repos"]
    routers = {p.name for p in (ROOT / ".claude" / "skills").iterdir() if p.is_dir()}
    for name, s in src.items():
        assert len(s["commit"]) == 40, name
        assert s["license"] and s["disabled"], name
        assert s["router"] in routers, f"{name} 的路由 {s['router']} 不存在"


def test_no_hidden_or_registrable_paths():
    """vendor 内不得出现 .claude/ 等隐藏目录（嵌套 .claude/skills 可能被自动注册，绕过路由）。"""
    hidden = [p for p in TP.rglob(".*")]
    assert hidden == []


def test_select_rules():
    mod = _mod()
    files = ["LICENSE", "skills/a/SKILL.md", "skills/a/x.png", "skills/a/node_modules/m.js", "docs/b.md",
             "skills/a/vendor/three.module.js", "skills/a/run.py"]
    keep, _ = mod.select(files, {"include": ["skills/*"], "exclude": []})
    assert keep == ["LICENSE", "skills/a/SKILL.md", "skills/a/run.py"]


def test_scan_flags_cloud_and_keys():
    hits = _mod().scan("export ELEVENLABS_API_KEY=x; curl https://api.elevenlabs.io/v1 ; npx remotion render")
    assert "elevenlabs" in hits["云端服务"] and "ELEVENLABS_API_KEY" in hits["密钥变量"]
    assert "api.elevenlabs.io" in hits["外部域名"] and "npx" in hits["安装命令"] and "curl" in hits["下载命令"]


def test_router_paths_exist():
    """路由 skill 里以仓库名开头的反引号路径必须真实存在（模板占位如 <编号> 除外）。"""
    import re
    repos = set(json.loads((TP / "sources.json").read_text(encoding="utf-8"))["repos"])
    bad = []
    for f in (ROOT / ".claude" / "skills").glob("avs-*/SKILL.md"):
        for tok in re.findall(r"`([^`\s]+)`", f.read_text(encoding="utf-8")):
            tok = tok.removeprefix("third_party/skills/")
            if tok.split("/")[0] in repos and not re.search(r"[<*…]|\.\.\.", tok) and not (TP / tok).exists():
                bad.append(f"{f.parent.name}: {tok}")
    assert bad == []


def test_routers_well_formed():
    """路由 skill 放在仓库 .claude/skills/，在本仓库里打开的 Claude Code 会自动发现（ADR-013）。"""
    routers = sorted(p.parent.name for p in (ROOT / ".claude" / "skills").glob("avs-*/SKILL.md"))
    assert len(routers) == 5
    for r in routers:
        head = (ROOT / ".claude" / "skills" / r / "SKILL.md").read_text(encoding="utf-8").split("---")[1]
        assert f"name: {r}" in head and "description:" in head
        assert "third_party/skills/RULES.md" in (ROOT / ".claude" / "skills" / r / "SKILL.md").read_text(encoding="utf-8")


def test_remotion_skill_vendor_integrity():
    """remotion-avs 的 vendor 文件与 SOURCE.md 记录的 sha256 一致（原在 test_workbench_agent.py）。"""
    import hashlib
    import re
    skill = ROOT / ".claude" / "skills" / "remotion-avs"
    head = (skill / "SKILL.md").read_text(encoding="utf-8").split("---")[1]
    assert "name: remotion-avs" in head
    rows = re.findall(r"^\| (\S+) \| ([0-9a-f]{64}) \|$", (skill / "SOURCE.md").read_text(encoding="utf-8"), re.M)
    assert len(rows) == 8
    for rel, digest in rows:
        assert hashlib.sha256((skill / "vendor" / rel).read_bytes()).hexdigest() == digest, rel
    listed = {r for r, _ in rows}
    actual = {p.relative_to(skill / "vendor").as_posix() for p in (skill / "vendor").rglob("*") if p.is_file()}
    assert actual == listed
