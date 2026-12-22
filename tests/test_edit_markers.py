"""时间线标记随工程保存，不增加修订，不改成片指纹。"""
import pytest

from tests.test_edit import project  # noqa: F401
from tools import edit, edit_render


def test_markers_leave_revision_and_fingerprint_alone(project):  # noqa: F811
    p = project
    root = p.parent.parent
    act = lambda name, **a: edit.dispatch(root, p.name, name, a)
    before = act("open")["timeline"]
    mark = edit_render.fingerprint(p, before)
    assert act("markers", set=[dict(frame=9, name=" 结尾 "), dict(frame=3, name="起")])["markers"] == [
        dict(frame=3, name="起"), dict(frame=9, name="结尾")]
    act("markers", set=[dict(frame=3, name="旧"), dict(frame=4, name="新")], keep=True)
    assert act("markers", remove=[9])["markers"] == [dict(frame=3, name="起"), dict(frame=4, name="新")]
    now = act("get")
    assert now["timeline"] == before and len(now["markers"]) == 2
    assert len(act("get", since=before["revision"])["markers"]) == 2
    assert edit_render.fingerprint(p, now["timeline"]) == mark


@pytest.mark.parametrize("bad", [dict(frame=1, name=" "), dict(frame=-1, name="x"), dict(frame=1, name="字" * 61)])
def test_bad_marker_changes_nothing(project, bad):  # noqa: F811
    p = project
    root = p.parent.parent
    with pytest.raises(edit.Error):
        edit.dispatch(root, p.name, "markers", dict(set=[dict(frame=5, name="好"), bad]))
    assert edit.markers(p) == []
