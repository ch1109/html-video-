"""路线 C1（D5/D6/D7/D8）后端工程债专项单元测试。"""
from __future__ import annotations

import math
import re
import shutil
from pathlib import Path

import pytest

from tools import look_library as lib, look_pages as pages, look_prompts as prompts

REPO = Path(__file__).resolve().parents[1]
CJK = re.compile(r"[\u3400-\u9fff]")


@pytest.fixture
def root(tmp_path):
    """只读目录符号链接到临时工作区，pages 独立复制以便安全写入。"""
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        if f.name in ("pages", "works", "front", "open"):
            shutil.copytree(f, dst, ignore=shutil.ignore_patterns("evidence", "media", "audio"))
        else:
            dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


def _s056_pick(case_id: str, dim: str) -> dict[str, str]:
    page = pages.build(REPO, "S056")
    case = next(c for c in page["cases"] if c["id"] == case_id)
    trait = next(t for t in case["traits"] if t["dim"] == dim)
    return {"caseId": case_id, "dim": dim, "label": trait["label"]}


# ---------------------------------------------------------------- D7 英文指令台防混中文

def test_d7_en_whole_with_en_spec_has_no_cjk_leak():
    for target in ("general", "image", "video", "code"):
        out = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": True, "target": target, "duration": 6, "brief": "Launch film"})
        assert not CJK.search(out["text"]), (target, out["text"])
        assert "keep quoted Chinese verbatim" not in out["text"]
        assert "秒" not in out["text"]


def test_d7_en_keep_quoted_chinese_note_only_when_user_inputs_cjk():
    pick = {"caseId": "", "dim": "material", "label": "材质光影"}
    plain = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [pick], "brief": "Product shot", "keep": "logo", "avoid": "blur"})["text"]
    assert "keep quoted Chinese verbatim" not in plain

    with_brief = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [pick], "brief": "新品发布"})["text"]
    assert with_brief.count("keep quoted Chinese verbatim") == 1
    assert "新品发布" in with_brief

    with_keep = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [pick], "brief": "Launch", "keep": "保留徽标"})["text"]
    assert with_keep.count("keep quoted Chinese verbatim") == 1
    assert "## Must keep (keep quoted Chinese verbatim)" in with_keep


def test_d7_general_prompt_en_supported_for_craft_and_missing_en_spec():
    for aid in ("N008", "S218", "S056", "S180", "S211", "S233"):
        s = prompts.subject(REPO, aid)
        assert "general" in prompts.kinds(REPO, s, "en"), aid
        txt = prompts.make(REPO, aid, "general", lang="en", original=True)["text"]
        assert not CJK.search(txt), (aid, txt)
        desk_txt = prompts.desk(REPO, {"id": aid, "lang": "en", "whole": True, "brief": "Clean launch"})["text"]
        assert not CJK.search(desk_txt), (aid, desk_txt)
        assert "keep quoted Chinese verbatim" not in desk_txt

    # N008（craft）与 S218（无 spec.en）只输出手写 generalPromptEn，不混入中文
    n008 = prompts.make(REPO, "N008", "general", lang="en", original=True)["text"]
    assert "restrained piano bed" in n008 and "## Must hold" not in n008
    s218 = prompts.make(REPO, "S218", "general", lang="en", original=True)["text"]
    assert "Pencil Engineering Notebook" in s218 and "## Must hold" not in s218
    # 有 spec.en 的 S056 仍附英文 Must hold / Avoid
    s056 = prompts.make(REPO, "S056", "general", lang="en", original=True)["text"]
    assert "Isometric Miniature" in s056 and "## Must hold" in s056 and "## Avoid" in s056


def test_d7_en_whole_missing_spec_raises_prompt_not_ready(monkeypatch):
    # 基于隔离夹具移除目标条目的 spec.en 与 generalPromptEn，确保全库 100% 补齐英文提示词后依然稳固验证 409 拦截规则
    orig_subject = prompts.subject
    orig_load = pages.load

    def _subject_no_en(r, aid, revision=None):
        s = dict(orig_subject(r, aid, revision))
        if aid == "S037":
            s["spec"] = {k: v for k, v in (s.get("spec") or {}).items() if k != "en"}
        return s

    def _page_no_en(r, aid):
        p = dict(orig_load(r, aid) or {})
        if aid == "S037":
            p.pop("generalPromptEn", None)
        return p

    monkeypatch.setattr(prompts, "subject", _subject_no_en)
    monkeypatch.setattr(pages, "load", _page_no_en)
    with pytest.raises(lib.LookError) as exc:
        prompts.desk(REPO, {"id": "S037", "lang": "en", "whole": True})
    assert exc.value.code == "PROMPT_NOT_READY"
    assert exc.value.status == 409
    assert exc.value.message == "这一条还没有英文提示词，请切回中文"


def test_d7_en_pick_asset_vs_case_trait_strictness():
    # 资产级 trait（caseId == ""）有 spec.en.dims 时可回退
    asset_ok = {"caseId": "", "dim": "material", "label": "材质光影"}
    res = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [asset_ok]})
    assert not CJK.search(res["text"])
    assert "Matte card or toy blocks" in res["text"]

    # 资产级 trait 若无英文 dim，直接拦截
    asset_missing = {"caseId": "", "dim": "rhythm", "label": "节奏停留"}
    with pytest.raises(lib.LookError) as exc:
        prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [asset_missing]})
    assert exc.value.code == "PROMPT_NOT_READY"
    assert exc.value.status == 409
    assert exc.value.message == "选中的局部特点暂无英文版本，请切回中文"

    # 案例级 trait 即使资产有 spec.en.dims["material"]，缺 valueEn/en 也绝不冒充
    case_mat = _s056_pick("boutique", "material")
    case_rhy = _s056_pick("parcel", "rhythm")
    for pick in (case_mat, case_rhy):
        for whole in (False, True):
            with pytest.raises(lib.LookError) as exc:
                prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": whole, "picks": [pick]})
            assert exc.value.code == "PROMPT_NOT_READY"
            assert exc.value.status == 409
            assert exc.value.message == "选中的局部特点暂无英文版本，请切回中文"


def test_d7_en_pick_prefers_value_en_and_respects_other_style_owner(monkeypatch):
    fake_page = {
        "id": "S056",
        "traits": [],
        "cases": [
            {"id": "c1", "styleId": "S056", "duration": 8, "traits": [{"dim": "rhythm", "label": "停顿", "value": "中文节奏", "valueEn": "Hold 1 s after each reveal"}]},
            {"id": "c2", "styleId": "S056", "duration": 8, "traits": [{"dim": "rhythm", "label": "短停", "value": "中文短停", "en": "Brief pause between beats"}]},
        ],
        "variants": [],
        "nearStyles": [
            {"id": "near-s037", "styleId": "S037", "duration": 5, "traits": [{"dim": "material", "label": "纸纹", "value": "中文纸纹"}]},
        ],
    }
    monkeypatch.setattr(pages, "build", lambda *_a, **_k: fake_page)

    t1 = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [{"caseId": "c1", "dim": "rhythm", "label": "停顿"}]})["text"]
    assert "Hold 1 s after each reveal" in t1 and not CJK.search(t1)

    t2 = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [{"caseId": "c2", "dim": "rhythm", "label": "短停"}]})["text"]
    assert "Brief pause between beats" in t2 and not CJK.search(t2)

    # 相近风格 S037 无英文 material，不应串用 S056 的 material
    with pytest.raises(lib.LookError) as exc:
        prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [{"caseId": "near-s037", "dim": "material", "label": "纸纹"}]})
    assert exc.value.code == "PROMPT_NOT_READY"


# ---------------------------------------------------------------- D6 clipRange 左闭右开校验

def test_d6_valid_clip_range_zh_and_en():
    pick = _s056_pick("parcel", "motion")  # parcel duration = 11s
    zh_txt = prompts.desk(REPO, {"id": "S056", "lang": "zh", "whole": False, "picks": [{**pick, "clipRange": [1.25, 4.5]}]})["text"]
    assert "（片段 [1.25, 4.5) 秒）" in zh_txt

    # 英文 clipRange：资产级 trait（caseId == ""）回退 spec.en.dims["motion"]
    en_asset_pick = {"caseId": "", "dim": "motion", "label": "运动规律", "clipRange": (0, 11)}
    en_txt = prompts.desk(REPO, {"id": "S056", "lang": "en", "whole": False, "picks": [en_asset_pick]})["text"]
    assert "(clip [0, 11) s only)" in en_txt
    assert not CJK.search(en_txt)

    # 容差 +0.05 允许通过
    tol_txt = prompts.desk(REPO, {"id": "S056", "lang": "zh", "whole": False, "picks": [{**pick, "clipRange": [2, 11.05]}]})["text"]
    assert "（片段 [2, 11.05) 秒）" in tol_txt

    # 省略 clipRange 不带片段标记
    plain_txt = prompts.desk(REPO, {"id": "S056", "lang": "zh", "whole": False, "picks": [{**pick, "clipRange": None}]})["text"]
    assert "片段 [" not in plain_txt

    # 页面级特点无单案例 duration，合法区间直接接受
    page_pick = {"caseId": "", "dim": "layout", "label": "构图网格", "clipRange": [0.5, 3]}
    assert "（片段 [0.5, 3) 秒）" in prompts.desk(REPO, {"id": "S056", "lang": "zh", "whole": False, "picks": [page_pick]})["text"]


@pytest.mark.parametrize("bad_range", [
    "0-2",
    {"start": 0, "end": 2},
    [],
    [1],
    [1, 2, 3],
    [True, 2],
    [0, False],
    [float("nan"), 2],
    [0, float("inf")],
    [float("-inf"), 2],
    [-0.1, 2],
    [2, 2],
    [5, 2],
    [0, 11.06],
    [2, 20],
])
def test_d6_invalid_clip_range_rejected(bad_range):
    pick = _s056_pick("parcel", "motion")
    with pytest.raises(lib.LookError) as exc:
        prompts.desk(REPO, {"id": "S056", "lang": "zh", "whole": False, "picks": [{**pick, "clipRange": bad_range}]})
    assert exc.value.code == "INVALID_PARAM"


@pytest.mark.parametrize("bad_sec", [True, float("nan"), float("inf"), 0, 61])
def test_d6_invalid_duration_rejected(bad_sec):
    with pytest.raises(lib.LookError) as exc:
        prompts.desk(REPO, {"id": "S056", "lang": "zh", "duration": bad_sec})
    assert exc.value.code == "INVALID_PARAM"


# ---------------------------------------------------------------- D5 comparisons syncMode/anchors

def test_d5_existing_pages_stay_backward_compatible():
    assert pages.check(REPO) == []
    s = pages.build(REPO, "S056")
    for c in s["comparisons"]:
        assert "syncMode" not in c and "anchors" not in c


def test_d5_valid_sync_modes_and_anchors(root):
    raw = {
        "id": "S037",
        "cases": [
            {"id": "a", "title": "甲", "media": "sample:S056"},  # duration = 11s
            {"id": "b", "title": "乙", "media": "sample:S180"},
        ],
        "comparisons": [
            {"id": "c-ind", "defaultA": "a", "defaultB": "b", "syncMode": "independent"},
            {"id": "c-start", "defaultA": "a", "defaultB": "b", "syncMode": "same_start"},
            {"id": "c-time", "defaultA": "a", "defaultB": "b", "syncMode": "same_timeline"},
            {"id": "c-anc", "defaultA": "a", "defaultB": "b", "syncMode": "anchor", "anchors": {"a": 1.5, "b": 0}},
        ],
    }
    saved = pages.save(root, raw)
    assert saved["comparisons"][3]["syncMode"] == "anchor"
    assert saved["comparisons"][3]["anchors"] == {"a": 1.5, "b": 0.0}
    built = pages.build(root, "S037")["comparisons"]
    by_id = {c["id"]: c for c in built}
    assert by_id["c-ind"]["syncMode"] == "independent" and "anchors" not in by_id["c-ind"]
    assert by_id["c-anc"]["anchors"] == {"a": 1.5, "b": 0.0}
    assert pages.check(root) == []


@pytest.mark.parametrize("comp_patch", [
    {"syncMode": "locked"},
    {"syncMode": ""},
    {"syncMode": "anchor"},
    {"syncMode": "anchor", "anchors": {"a": 1}},
    {"syncMode": "anchor", "anchors": {"a": 1, "b": 2, "c": 3}},
    {"syncMode": "anchor", "anchors": {"a": True, "b": 0}},
    {"syncMode": "anchor", "anchors": {"a": -0.1, "b": 0}},
    {"syncMode": "anchor", "anchors": {"a": math.nan, "b": 0}},
    {"syncMode": "anchor", "anchors": {"a": math.inf, "b": 0}},
    {"syncMode": "anchor", "anchors": {"a": 11.1, "b": 0}},  # 超出 S056 11s
    {"anchors": {"a": 99, "b": 0}},
])
def test_d5_invalid_sync_mode_or_anchors_rejected(root, comp_patch):
    raw = {
        "id": "S037",
        "cases": [
            {"id": "a", "title": "甲", "media": "sample:S056"},
            {"id": "b", "title": "乙", "media": "sample:S180"},
        ],
        "comparisons": [{"id": "c-bad", "defaultA": "a", "defaultB": "b", **comp_patch}],
    }
    with pytest.raises(lib.LookError) as exc:
        pages.clean(root, raw)
    assert exc.value.code == "INVALID_INPUT"


# ---------------------------------------------------------------- D8 归档文件确认

def test_d8_archive_files_present():
    arch = REPO / "specs/archive"
    for name in (
        "AI_Video_Studio_全类型详情页重构_PRD_v2.0.md",
        "AI_Video_Studio_393项详情页映射_v2.0.csv",
        "AI_Video_Studio_创作灵感库_PRD_v1.0.md",
        "README.md",
    ):
        p = arch / name
        assert p.is_file() and p.stat().st_size > 0, name
