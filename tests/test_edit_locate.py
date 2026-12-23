"""质检问题对应到剪辑片段：归因、移动、删除、重叠与非剪辑台版本。"""
import pytest

from tests.test_edit import change, project, request  # noqa: F401
from tools import edit, edit_locate


def shape(cid, start, duration, track="video"):
    return dict(op="add", clip=dict(id=cid, kind="shape", track=track, start=start, duration=duration, name=cid))


@pytest.fixture
def cut(project):  # noqa: F811
    p = project
    change(p, 0, shape("a", 0, 30), shape("b", 40, 30), shape("over", 0, 70, "overlay"))
    cfg = edit.read(p / "project.json")
    cfg["exports"] = [dict(version="v001", path="exports/v001.mp4", render=dict(engine="html-director")),
                      dict(version="v002", path="exports/v002.mp4", render=dict(engine="remotion-edit", editRevision=1))]
    edit.write(p / "project.json", cfg)
    return p


def find(p, frame, kind="black", version="v002"):
    return request(p, "locate", version=version, frame=frame, kind=kind)


def test_attributes_only_when_certain(cut):
    p = cut
    hit = find(p, 45)
    assert (hit["clipId"], hit["track"], hit["frame"], hit["note"]) == ("b", "video", 45, "")
    other = find(p, 45, version="v001")
    assert other["clipId"] is None and "不是从剪辑台导出" in other["note"]
    assert "空隙" in find(p, 35)["note"]  # 两段之间没有画面
    assert "没有正在发声" in find(p, 45, "peak")["note"]
    change(p, 1, shape("c", 40, 5))
    assert find(p, 42)["clipId"] == "b"  # 按出问题那一版判断，不受后来新增片段影响


def test_follows_moves_and_reports_deletion(cut):
    p = cut
    change(p, 1, dict(op="move", id="b", start=100))
    hit = find(p, 45)
    assert (hit["clipId"], hit["frame"]) == ("b", 105) and "第 45 帧" in hit["note"]
    change(p, 2, dict(op="delete", id="b"))
    gone = find(p, 45)
    assert gone["clipId"] is None and "已被删除" in gone["note"]


def test_overlap_and_bad_input(cut):
    p = cut
    source = edit.historical(p, edit.get(p), 1)
    source["clips"].append(dict(source["clips"][0], id="a2"))
    assert len(edit_locate.candidates(source, 10, "black")) == 2
    source["tracks"] = [dict(tr, hidden=tr["id"] == "video") for tr in source["tracks"]]
    assert not edit_locate.candidates(source, 10, "black")
    for args in (dict(version="v009", frame=1), dict(version="v002", frame=999), dict(version="v002", frame=1, kind="x")):
        with pytest.raises(edit.Error):
            find(p, **args)


def test_layout_issues_belong_to_revision(cut):
    p = cut
    rows = [dict(id=i, frame=3, end=9, track="video", reason="文字超出画布") for i in ("a", "gone")]
    edit.write(p / "edit/checks/1.json", dict(metrics=dict(layout=dict(failures=rows))))
    assert [x["id"] for x in request(p, "issues")["issues"]] == ["a"]
    change(p, 1, dict(op="move", id="a", start=1))
    assert request(p, "issues")["issues"] == []


def test_sound_jump_considers_both_sides_of_a_cut():
    tracks = [dict(id="sfx")]
    def audio(cid, start, duration, **kw):
        return dict(id=cid, kind="audio", track="sfx", start=start, duration=duration, **kw)
    t = dict(fps=30, tracks=tracks, clips=[audio("a", 10, 20), audio("b", 50, 20), audio("c", 70, 5), audio("m", 0, 99, muted=True)])
    ids = lambda frame, kind: [c["id"] for c in edit_locate.candidates(t, frame, kind)]
    assert ids(30, "click") == ["a"] and ids(70, "click") == ["b", "c"]
    assert ids(48, "peak") == ["b"] and ids(30, "peak") == []


def test_playhead_round_trip(cut):
    p = cut
    def go(frame, **kw):
        return request(p, "locate", frame=frame, **kw)
    assert go(45, version="v002")["frame"] == 45
    change(p, 1, dict(op="move", id="b", start=100))
    there = go(45, version="v002")
    assert there["frame"] == 105 and not there["note"]
    back = go(105, back=True)  # 不写版本就按最新一版
    assert (back["version"], back["frame"]) == ("v002", 45)
    change(p, 2, dict(op="trim", id="b", start=110))
    cutoff = go(45, version="v002")
    assert cutoff["frame"] == 110 and "已被剪掉" in cutoff["note"]
    change(p, 3, dict(op="delete", id="b"))
    gone = go(45, version="v002")
    assert gone["frame"] == 45 and "没有" in gone["note"]
    assert go(9999, version="v001")["frame"] < 9999  # 引擎出的版本按剪辑工程刚建立时换算
