#!/usr/bin/env python3
"""S14-T2.1：导演可调块 AVS:CUES / AVS:TEXT 的解析、校验与原子写回。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from tools import director_cues as dc

HTML = """<!doctype html><title>t</title>
<div id="a">x</div>
<script>
/* AVS:CUES */
const CUES = {
  "rightIn": {"t": 20.15, "label": "右侧数字出现", "scene": "SC05"},
  "free": {"t": 1.0, "label": "无镜头约束"}
};
/* /AVS:CUES */
/* AVS:TEXT */
const TEXT = {"noteR": {"v": "≈ 一个月 · 卡住", "label": "右侧注释", "maxLen": 10}};
/* /AVS:TEXT */
tl.fromTo("#daysR", {opacity: 0}, {opacity: 1}, CUES.rightIn.t);
</script>
"""


def _proj(tmp_path: Path, html: str = HTML) -> Path:
    p = tmp_path / "P"
    (p / "plan").mkdir(parents=True)
    (p / "output_video.html").write_text(html, encoding="utf-8")
    sb = {"fps": 30, "scenes": [
        {"sceneId": "SC04", "shots": [{"shotId": "S004", "startFrame": 0, "endFrameExclusive": 510}]},
        {"sceneId": "SC05", "shots": [{"shotId": "S005", "startFrame": 510, "endFrameExclusive": 645}]}]}
    (p / "plan" / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    return p


def test_describe_lists_ranges(tmp_path: Path):
    d = dc.describe(_proj(tmp_path))
    assert d["declared"] is True
    right = next(c for c in d["cues"] if c["key"] == "rightIn")
    assert (right["min"], right["max"]) == (17.0, 21.5)
    assert d["text"][0]["maxLen"] == 10


def test_write_changes_only_block_and_logs(tmp_path: Path):
    p = _proj(tmp_path)
    res = dc.write(p, {"rightIn": 20.45}, {"noteR": "一个月"}, note="晚半拍", base_version="v002")
    assert res["changed"] is True
    assert {d["key"]: d["to"] for d in res["diff"]} == {"rightIn": 20.45, "noteR": "一个月"}
    new = (p / "output_video.html").read_text(encoding="utf-8")
    assert dc.parse(new)["cues"]["rightIn"]["t"] == 20.45
    # 块外内容逐字节不变
    assert new.split("/* /AVS:TEXT */")[1] == HTML.split("/* /AVS:TEXT */")[1]
    assert new.split("/* AVS:CUES */")[0] == HTML.split("/* AVS:CUES */")[0]
    log = json.loads((p / "review" / "local-edits.json").read_text(encoding="utf-8"))
    assert log["items"][0]["baseVersion"] == "v002" and len(log["items"][0]["changes"]) == 2


def test_no_change_does_not_write(tmp_path: Path):
    p = _proj(tmp_path)
    assert dc.write(p, {"rightIn": 20.15}, None) == {"changed": False, "diff": []}
    assert not (p / "review" / "local-edits.json").exists()


@pytest.mark.parametrize("cues,texts,needle", [
    ({"rightIn": 22.0}, None, "超出允许范围"),
    ({"rightIn": "20"}, None, "必须是数字"),
    ({"nope": 1.0}, None, "没有这个时间点"),
    (None, {"noteR": "这是一段明显超过十个字的注释文字"}, "超过上限"),
    (None, {"noteR": "a\nb"}, "控制字符"),
])
def test_invalid_rejected_without_write(tmp_path: Path, cues, texts, needle):
    p = _proj(tmp_path)
    with pytest.raises(dc.CueError) as ei:
        dc.write(p, cues, texts)
    assert ei.value.code == "CUE_INVALID"
    assert any(needle in e for e in ei.value.details)
    assert (p / "output_video.html").read_text(encoding="utf-8") == HTML


def test_script_close_tag_escaped(tmp_path: Path):
    p = _proj(tmp_path, HTML.replace('"maxLen": 10', '"maxLen": 30'))
    dc.write(p, None, {"noteR": "</script><b>"})
    new = (p / "output_video.html").read_text(encoding="utf-8")
    assert "</script><b>" not in new
    assert dc.parse(new)["text"]["noteR"]["v"] == "</script><b>"


def test_undeclared_project(tmp_path: Path):
    p = _proj(tmp_path, "<title>x</title><script>tl.to('#a', {}, 20.15)</script>")
    d = dc.describe(p)
    assert d["declared"] is False and "AVS:CUES" in d["reason"]
    with pytest.raises(dc.CueError) as ei:
        dc.write(p, {"x": 1}, None)
    assert ei.value.code == "CUE_NOT_DECLARED"


def test_preview_does_not_touch_disk(tmp_path: Path):
    p = _proj(tmp_path)
    html = dc.preview_html(p, {"rightIn": 20.5}, None)
    assert dc.parse(html)["cues"]["rightIn"]["t"] == 20.5
    assert (p / "output_video.html").read_text(encoding="utf-8") == HTML


def test_apply_keeps_author_formatting():
    """写回只动改掉的那个值：作者的缩进、换行、注释位置保持不变，diff 只有一行。"""
    html = ('<script>\n/* AVS:CUES */ const CUES = {\n    "a": {"t": 1.5, "label": "A"},\n    "b": {"t": 2.0, "label": "B"}\n  }; /* /AVS:CUES */\n'
            '/* AVS:TEXT */ const TEXT = {\n    "x": {"v": "旧\\"字", "label": "X"}\n  }; /* /AVS:TEXT */\n</script>')
    new, diff = dc.apply(html, {"b": 2.4}, {"x": "新<字"})
    changed = [(o, n) for o, n in zip(html.splitlines(), new.splitlines()) if o != n]
    assert len(html.splitlines()) == len(new.splitlines())
    assert changed == [('    "b": {"t": 2.0, "label": "B"}', '    "b": {"t": 2.4, "label": "B"}'),
                       ('    "x": {"v": "旧\\"字", "label": "X"}', '    "x": {"v": "新\\u003c字", "label": "X"}')]
    assert dc.parse(new)["text"]["x"]["v"] == "新<字"
    assert len(diff) == 2


def test_save_api_moves_project_to_revising(tmp_path: Path):
    """T2.5：工作台保存有实际变化时项目进入 revising 并记原因；没变化不动状态。"""
    from tools import workbench_api as api
    root = tmp_path
    p = _proj(tmp_path)
    (root / "projects").mkdir()
    p = p.rename(root / "projects" / "P")
    (p / "project.json").write_text(json.dumps({"projectId": "P", "status": "awaiting_review", "engine": "html-director",
                                                "statusHistory": []}), encoding="utf-8")
    same = api.save_cues_api(root, "P", {"cues": {"rightIn": 20.15}})
    assert not same["changed"]
    assert json.loads((p / "project.json").read_text(encoding="utf-8"))["status"] == "awaiting_review"
    out = api.save_cues_api(root, "P", {"cues": {"rightIn": 20.45}})
    cfg = json.loads((p / "project.json").read_text(encoding="utf-8"))
    assert out["changed"] and out["status"] == "revising" and cfg["status"] == "revising"
    assert "右侧数字出现" in json.dumps(cfg.get("statusHistory") or cfg, ensure_ascii=False)
