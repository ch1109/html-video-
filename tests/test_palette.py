"""S8-E4 参考帧色板提取：tokens 色板解析、合成图取色与比对、确定性、缺依赖报错、ref_analyze palette 步骤与缓存。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from tools import _local_tools as lt
from tools import palette as pal
from tools import ref_analyze as ra

INSTALLED = all(v != "missing" for v in pal.versions().values())
needs_deps = pytest.mark.skipif(not INSTALLED, reason="colorthief / culori 未安装（npm ci --ignore-scripts）")


def _solid(path: Path, color: str, size: str = "96x96") -> Path:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={color}:s={size}", "-frames:v", "1",
                    str(path)], check=True)
    return path


def test_tokens_palette_keeps_only_hex(tmp_path):
    t = tmp_path / "tokens.json"
    t.write_text(json.dumps({"color": {"palette": {"red": "#df3628", "bad": "red", "short": "#fff", "n": 3}}}),
                 encoding="utf-8")
    assert pal.tokens_palette(t) == {"red": "#DF3628"}
    t.write_text(json.dumps({"canvas": {}}), encoding="utf-8")
    assert pal.tokens_palette(t) == {}


def test_extract_reports_missing_deps(monkeypatch, tmp_path):
    monkeypatch.setattr(pal, "versions", lambda: {"colorthief": "missing", "culori": "4.0.2"})
    with pytest.raises(lt.ToolError) as e:
        pal.extract([_solid(tmp_path / "a.png", "red")])
    assert e.value.code == "TOOL_MISSING"


@needs_deps
def test_extract_rejects_empty_input():
    with pytest.raises(lt.ToolError) as e:
        pal.extract([])
    assert e.value.code == "NO_INPUT"


@needs_deps
def test_extract_finds_colors_and_matches_target(tmp_path):
    imgs = [_solid(tmp_path / f"r{i}.png", "0xDF3628") for i in range(3)] + [_solid(tmp_path / "b.png", "0x2136D3")]
    target = {"vermilion": "#DF3628", "cobalt": "#2136D3", "green": "#00FF00"}
    d = pal.extract(imgs, target=target)
    assert d["frames"] == 4
    top = d["colors"][0]
    assert top["frames"] == 3 and top["share"] == 0.75   # 同一帧内多次命中同一簇只计一次
    assert d["match"]["vermilion"]["hit"] and d["match"]["cobalt"]["hit"] and not d["match"]["green"]["hit"]
    assert (d["matched"], d["total"]) == (2, 3)
    assert len(top["oklch"]) == 3 and 0 < top["oklch"][0] < 1
    assert d["versions"] == {"colorthief": "3.5.0", "culori": "4.0.2"}
    assert pal.extract(list(reversed(imgs)), target=target)["colors"] == d["colors"]   # 输入顺序不影响结果


@needs_deps
def test_cli_writes_json(tmp_path):
    d = tmp_path / "frames"
    d.mkdir()
    _solid(d / "a.png", "0xDF3628")
    (d / "notes.txt").write_text("x", encoding="utf-8")
    out = tmp_path / "out" / "palette.json"
    assert pal.main(["--images", str(d), "--out", str(out)]) == 0
    assert json.loads(out.read_text(encoding="utf-8"))["frames"] == 1


@needs_deps
def test_ref_analyze_palette_step_and_cache(tmp_path):
    ref = tmp_path / "REF-P"
    (ref / "keyframes").mkdir(parents=True)
    (ref / "source.json").write_text(json.dumps({"id": "REF-P", "path": "source/ref.mp4", "sha256": "p"}),
                                     encoding="utf-8")
    _solid(ref / "keyframes" / "shot-00.jpg", "0xDF3628")
    _solid(ref / "keyframes" / "shot-01.jpg", "0x2136D3")
    (ref / "keyframes" / "keyframes.json").write_text(json.dumps({"frames": [
        {"i": 0, "t": 1.0, "file": "shot-00.jpg"}, {"i": 1, "t": 3.0, "file": "shot-01.jpg"}]}), encoding="utf-8")
    res = ra.analyze(ref, steps=["palette"])
    assert res.final_status() == "pass", res.issues
    data = json.loads((ref / "analysis" / "palette.json").read_text(encoding="utf-8"))
    assert data["frames"] == 2 and data["inputs"]["step"] == "palette" and "params" not in data
    assert len(data["colors"]) == 2
    assert ra.analyze(ref, steps=["palette"]).checks[0].value == "cached"


def test_references_api_exposes_palette(tmp_path):
    from tools import workbench_api as api
    ref = tmp_path / "references" / "REF-X"
    (ref / "analysis").mkdir(parents=True)
    (ref / "source.json").write_text("{}", encoding="utf-8")
    (ref / "analysis" / "palette.json").write_text(json.dumps({"colors": [
        {"hex": "#df3628", "share": 0.5}, {"hex": "red;x:url(a)", "share": 1}, "bad"]}), encoding="utf-8")
    (tmp_path / "references" / "REF-Y").mkdir()
    refs = {r["id"]: r for r in api.list_references_and_examples(tmp_path)["references"]}
    assert refs["REF-X"]["palette"] == [{"hex": "#df3628", "share": 0.5}]   # 非法色值不进前端内联样式
    assert refs["REF-Y"]["palette"] == []


def test_references_api_lists_jpg_keyframes(tmp_path):
    """ref_analyze 产出的关键帧是 .jpg；总览拼图 overview.* 不作为缩略图。"""
    from tools import workbench_api as api
    kf = tmp_path / "references" / "REF-K" / "keyframes"
    kf.mkdir(parents=True)
    for name in ("overview.jpg", "shot-01.jpg", "shot-00.jpg", "shot-02.png", "keyframes.json", "notes.txt"):
        (kf / name).write_bytes(b"x")
    ref = api.list_references_and_examples(tmp_path)["references"][0]
    assert ref["keyframes"] == [f"/files/references/REF-K/keyframes/{n}"
                                for n in ("shot-00.jpg", "shot-01.jpg", "shot-02.png")]
