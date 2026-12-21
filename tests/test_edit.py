"""Shared editor service invariants, using only temporary projects."""

from concurrent.futures import ThreadPoolExecutor

import pytest

from tools import edit, edit_render, ops_registry, workbench_api


@pytest.fixture
def project(tmp_path):
    root = tmp_path.resolve()
    workbench_api.create_project(
        root,
        dict(
            projectId="P",
            title="校验",
            width=1280,
            height=720,
            fps=30,
            timingDriver="silent",
            createStarterStoryboard=False,
        ),
    )
    return root / "projects/P"


def request(p, action="get", human=False, **body):
    return edit.dispatch(p.parent.parent, p.name, action, body, human=human)


def change(p, r, *ops, human=False):
    return request(p, "apply", revision=r, operations=list(ops), human=human)[
        "timeline"
    ]


def title():
    return dict(
        op="add",
        clip=dict(
            id="a",
            kind="text",
            text="标题",
            track="title",
            start=0,
            duration=90,
            keyframes={"x": [dict(frame=0, value=0), dict(frame=80, value=160)]},
        ),
    )


def test_edit_history_and_frame_precision(project):
    p = project
    assert (
        request(p)["timeline"]["revision"] == 0
        and not (p / "edit/timeline.json").exists()
    )
    change(p, 0, title())
    t = change(
        p,
        1,
        dict(op="split", id="a", frame=30, newId="b"),
        dict(op="move", id="b", start=40),
    )
    a, b = t["clips"]
    assert (
        a["duration"] == 30
        and b["duration"] == 60
        and b["offset"] == 30
        and b["keyframes"]["x"][0]["value"] == 60
    )
    assert request(p, "inspect", frame=32)["clips"] == []
    assert request(p, "undo", revision=2)["timeline"]["duration"] == 90
    assert request(p, "redo", revision=3)["timeline"]["duration"] == 100
    assert request(p, "restore", revision=4, target=0)["timeline"]["clips"] == []
    assert request(p, "get", target=2)["timeline"]["clips"] == [a, b]
    assert request(p, "get", since=5)["unchanged"]
    assert request(p, "history")["history"][-1]["source"] == "ai"


def test_lock_undo_and_transaction(project):
    p = project
    change(p, 0, title())
    lock = dict(op="update", id="a", patch=dict(locked=True))
    change(p, 1, lock, human=True)
    for action, body in [
        ("undo", {}),
        ("restore", dict(target=0)),
        ("apply", dict(operations=[dict(op="delete", id="a")])),
        (
            "apply",
            dict(operations=[dict(op="update", id="a", patch={"locked": False})]),
        ),
    ]:
        with pytest.raises(edit.Error):
            request(p, action, revision=2, **body)
    assert request(p)["timeline"]["revision"] == 2
    request(p, "undo", human=True, revision=2)
    change(p, 3, dict(op="track", id="title", patch=dict(locked=True)), human=True)
    with pytest.raises(edit.Error):
        change(p, 4, dict(op="move", id="a", start=10))
    change(p, 4, dict(op="track", id="title", patch=dict(locked=False)), human=True)
    with pytest.raises(edit.Error):
        change(
            p,
            5,
            dict(op="move", id="a", start=11),
            dict(op="split", id="a", frame=30.5),
        )
    assert request(p)["timeline"]["clips"][0]["start"] == 0


def test_concurrent_writers(project):
    p = project
    change(p, 0, title())

    def move(frame):
        try:
            return change(p, 1, dict(op="move", id="a", start=frame))["revision"]
        except edit.Error as exc:
            assert exc.code == "EDIT_CONFLICT" and exc.details == dict(
                revision=2, ids=["a"]
            )
            return 0

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(move, [10, 20])) == [0, 2]


def test_missing_files_paths_and_fingerprint(project):
    p = project
    item = title()
    item["clip"].update(kind="image", src="projects/P/assets/a.png")
    t = change(p, 0, item)
    assert request(p)["missing"] == ["projects/P/assets/a.png"]
    with pytest.raises(edit.Error):
        edit_render.run(p, "preview", 1, 0, 1)
    for path in (
        "projects/P/../private.png",
        "projects/OTHER/file.png",
        "file:///file.png",
        "https://example.org/file.png",
    ):
        with pytest.raises(edit.Error):
            change(p, 1, dict(op="update", id="a", patch={"src": path}))
    f = p / "assets/a.png"
    f.parent.mkdir(exist_ok=True)
    f.write_bytes(b"a")
    fp = edit_render.fingerprint(p, t)
    assert edit_render.matches(p, fp)
    f.write_bytes(b"b")
    assert not edit_render.matches(p, fp)


def test_approved_clone_and_scope(project):
    p = project
    change(p, 0, title())
    cfg = edit.read(p / "project.json")
    cfg.update(status="approved", approval=dict(approvedBy="test"))
    edit.write(p / "project.json", cfg)
    with pytest.raises(edit.Error):
        request(p, "undo", human=True, revision=1)
    assert request(p, "clone", newProjectId="P-COPY")["projectId"] == "P-COPY"
    assert request(p.parent / "P-COPY")["timeline"]["clips"][0]["text"] == "标题"
    assert edit.read(p / "project.json") == cfg
    ctx = ops_registry.Ctx(root=p.parent.parent, scope_project="P")
    with pytest.raises(ops_registry.OpError):
        ops_registry.call("edit.inspect", dict(projectId="P-COPY", frame=0), ctx)


def test_paired_transition_and_shared_presets(project):
    p = project
    change(p, 0, title(), dict(op='split', id='a', frame=45, newId='b'))
    cut = dict(previous='a', transition='left', transitionMode='motion', transitionFrames=14)
    t = change(p, 1, dict(op='update', id='b', patch=cut))
    assert t['duration'] == 90
    with pytest.raises(edit.Error):
        change(p, 2, dict(op='move', id='b', start=47))
    with pytest.raises(edit.Error):
        change(p, 2, dict(op='update', id='b', patch=dict(transitionFrames=46)))
    change(p, 2, dict(op='update', id='a', patch=dict(locked=True)), human=True)
    with pytest.raises(edit.Error) as e:
        change(p, 3, dict(op='update', id='b', patch=dict(transition='fade')))
    assert e.value.code == 'EDIT_LOCKED'
    preset = request(p, 'publish', name='漂浮', patch=dict(enter='rise',loopMotion='float',fx='spark'))
    assert request(p, 'effects')['shared']==[preset]
    with pytest.raises(edit.Error):
        request(p, 'publish', name='无效', patch=dict(locked=False))
