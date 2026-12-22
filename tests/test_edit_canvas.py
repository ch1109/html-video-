"""画布版本固定与逐镜升级：Agent 改动画源文件后，剪辑仍可保存，旧修订可还原。"""
import json

import pytest

from tools import edit, edit_media as media, edit_render, export_manifest, workbench_api

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#123}
h1{position:absolute;left:40px;top:60px;color:#fff;font:48px sans-serif}</style></head><body><h1 id="t"></h1><script>
const cues=/* AVS independent canvas v1 */%s/* end AVS shots */;
window.seekTo=s=>{let f=Math.round(s*30),i=0;while(i<cues.length-1&&f>=cues[i].frames){f-=cues[i].frames;i++}
document.getElementById('t').textContent=cues[i].title+' '+f;document.body.style.background=`rgb(${f*4},${40+i*60},90)`};window.__ready=true;
</script></body></html>"""
CUES = [dict(title=f"标题{i}", sub=f"字幕{i}", frames=30) for i in range(3)]


def page(p, cues):
    (p / "output_video.html").write_text(PAGE % json.dumps(cues, ensure_ascii=False), encoding="utf-8")


def board(p, ids, frames):
    pos, scenes = 0, []
    for i, n in zip(ids, frames):
        scenes.append(dict(sceneId="SC" + i, title=i, shots=[dict(shotId=i, startFrame=pos, endFrameExclusive=pos + n)]))
        pos += n
    edit.write(p / "plan/storyboard.json", dict(fps=30, scenes=scenes))


def make(root, *, pinned=False):
    workbench_api.create_project(root, dict(projectId="P", title="画布", width=320, height=240, fps=30,
                                            timingDriver="silent", audioPolicy="none", createStarterStoryboard=False))
    p = root / "projects/P"
    page(p, CUES)
    board(p, "ABC", [30] * 3)
    clips = [dict(id=k, kind="canvas", track="video", start=i * 30, duration=30, offset=i * 30, cue=i, name="镜头" + k,
                  shotId=k, params={f: CUES[i][f] for f in ("title", "sub")}) for i, k in enumerate("ABC")]
    t = dict(schema=1, revision=0, width=320, height=240, fps=30, duration=90, background="#101114",
             tracks=[dict(id=k, name=v) for k, v in media.TRACKS.items()], clips=clips, undo=[], redo=[], history=[])
    edit.write(p / "edit/timeline.json", t)
    if pinned:
        call(p, "open")
    return p


@pytest.fixture
def project(tmp_path):
    return make(tmp_path.resolve())


def call(p, action="get", human=True, **body):
    return edit.dispatch(p.parent.parent, p.name, action, body, human=human)


def apply(p, rev, *ops, human=True, **body):
    return call(p, "apply", human, revision=rev, operations=list(ops), **body)["timeline"]


def clip(t, cid):
    return next(c for c in t["clips"] if c["id"] == cid)


def shorten(p):
    cues = [dict(c) for c in CUES]
    cues[0].update(frames=25)
    cues[1].update(title="新标题1", sub="新字幕1")
    page(p, cues)
    board(p, "ABC", [25, 30, 30])


def test_pinning_keeps_revision_and_content(project):
    p = project
    before = edit_render.fingerprint(p, edit.get(p))
    raw = (p / "edit/timeline.json").read_bytes()
    assert "canvasSrc" not in clip(call(p)["timeline"], "A")  # 只读查询不写文件
    assert (p / "edit/timeline.json").read_bytes() == raw
    doc = call(p, "open")
    sha = clip(doc["timeline"], "A")["canvasSrc"]
    assert doc["timeline"]["revision"] == 0 and doc["canvasChange"] is None
    assert list(doc["canvases"]) == [sha] and (p / f"edit/canvas/{sha}.html").is_file()
    assert edit_render.matches(p, before)


def test_source_edit_no_longer_blocks_other_clips(project):
    p = project
    apply(p, 0, dict(op="update", id="A", patch=dict(x=1)))
    shorten(p)
    t = apply(p, 1, dict(op="update", id="C", patch=dict(params=dict(title="人工标题"))))
    assert t["revision"] == 2 and clip(t, "A")["duration"] == 30
    change = call(p)["canvasChange"]
    assert [(x["id"], x["status"]) for x in change["items"]] == [("A", "short"), ("B", "ready"), ("C", "ready")]
    assert "25 帧" in change["items"][0]["reason"]


def test_upgrade_merges_text_and_restores(project):
    p = project
    apply(p, 0, dict(op="update", id="B", patch=dict(params=dict(title="人工标题"))))
    shorten(p)
    src = call(p)["canvasChange"]["src"]
    plan = call(p, "plan", revision=1, operations=[dict(op="upgradeCanvas", id="B", src=src)])
    assert plan["highImpact"]["source"] == ["B"] and not (p / f"edit/canvas/{src}.html").exists()
    t = apply(p, 1, dict(op="upgradeCanvas", id="B", src=src), dict(op="upgradeCanvas", id="C", src=src), human=False)
    b = clip(t, "B")
    assert b["params"] == dict(title="人工标题", sub="新字幕1") and b["offset"] == 25 and b["canvasSrc"] == src
    assert clip(t, "A")["canvasSrc"] != src and len(call(p)["canvases"]) == 2
    with pytest.raises(edit.Error, match="25 帧"):
        apply(p, 2, dict(op="upgradeCanvas", id="A"))
    t = apply(p, 2, dict(op="trim", id="A", end=25), dict(op="upgradeCanvas", id="A"))
    assert call(p)["canvasChange"] is None and clip(t, "A")["duration"] == 25
    t = call(p, "restore", revision=3, target=1)["timeline"]
    assert clip(t, "B")["offset"] == 30 and clip(t, "B")["params"]["sub"] == "字幕1"


def test_reordered_and_removed_shots(project):
    p = project
    call(p, "open")
    cues = [CUES[2], CUES[0]]
    page(p, cues)
    board(p, "CA", [30, 30])
    status = {x["id"]: x["status"] for x in call(p)["canvasChange"]["items"]}
    assert status == dict(A="ready", B="missing", C="ready")
    t = apply(p, 0, dict(op="upgradeCanvas", id="C"))
    assert clip(t, "C")["cue"] == 0 and clip(t, "C")["offset"] == 0


def test_locks_and_stale_source(project):
    p = project
    apply(p, 0, dict(op="update", id="A", patch=dict(locked=True)),
          dict(op="update", id="B", patch=dict(fieldLocks=["text"])),
          dict(op="update", id="C", patch=dict(fieldLocks=["timing"])))
    shorten(p)
    assert {x["id"]: x["status"] for x in call(p)["canvasChange"]["items"]}["B"] == "locked"
    for cid in "BC":
        with pytest.raises(edit.Error) as e:
            apply(p, 1, dict(op="upgradeCanvas", id=cid))
        assert e.value.code == "EDIT_LOCKED"
    with pytest.raises(edit.Error, match="又有变化"):
        apply(p, 1, dict(op="upgradeCanvas", id="C", src="0" * 64))


def test_legacy_history_uses_migration_page(project):
    """固定之前留下的旧修订没有画布编号，恢复时按迁移那一刻的画面，而不是当前源文件。"""
    p = project
    t = edit.get(p)
    edit.write(p / "edit/history/0.json", edit.snapshot(t))
    edit.write(p / "edit/timeline.json", dict(t, revision=1, undo=[0], history=[dict(
        revision=1, source="human", action="apply", ids=["A"], start=0, end=30, note="", at="")]))
    sha = clip(call(p, "open")["timeline"], "A")["canvasSrc"]
    shorten(p)
    assert "canvasSrc" not in edit.read(p / "edit/history/0.json")["clips"][0]
    assert clip(call(p, "undo", revision=1)["timeline"], "A")["canvasSrc"] == sha


def test_tampered_or_missing_page_is_rejected(project):
    p = project
    sha = clip(call(p, "open")["timeline"], "A")["canvasSrc"]
    recorded = edit_render.fingerprint(p, edit.get(p))
    shorten(p)
    path = p / f"edit/canvas/{sha}.html"
    path.write_text(path.read_text() + "<!-- -->")
    assert not edit_render.matches(p, recorded)
    with pytest.raises(edit.Error, match="已变化"):
        apply(p, 0, dict(op="update", id="A", patch=dict(x=1)))
    path.unlink()
    with pytest.raises(edit.Error, match="已丢失"):
        apply(p, 0, dict(op="update", id="A", patch=dict(x=1)))
    for bad in ("../../x", "A" * 64, 3):
        with pytest.raises(edit.Error):
            media.canvas_path(p, bad)


def test_clone_and_backup_carry_pinned_pages(project, monkeypatch):
    p = project
    call(p, "open")
    shorten(p)
    apply(p, 0, dict(op="upgradeCanvas", id="B"))
    edit.write(p / "plan/storyboard.json", edit.read(p / "plan/storyboard.json"))
    root = p.parent.parent
    call(p, "clone", newProjectId="COPY")
    copy = root / "projects/COPY"
    pages = {f.name for f in (p / "edit/canvas").glob("*.html")}
    assert len(pages) == 2 and {f.name for f in (copy / "edit/canvas").glob("*.html")} == pages
    t = edit.get(p)
    env = export_manifest.environment()
    evidence = dict(version="v001", content=edit_render.fingerprint(p, t), environment=env, assets=[],
                    timeline=edit.snapshot(t), storyboard={})
    info = export_manifest.create_backup(p, edit.read(p / "project.json"), evidence, {}, "v001")
    restored = export_manifest.restore_backup(root / info["path"], root / "restored", info["manifestSha256"])
    assert {f.name for f in (restored / "edit/canvas").glob("*.html")} == pages


def render_check():
    """真实渲染（由 `python -m tests.test_edit_canvas` 运行）：升级后恢复旧修订，逐帧摘要与旧版一致。"""
    import subprocess
    import tempfile
    from pathlib import Path

    with tempfile.TemporaryDirectory() as tmp:
        p = make(Path(tmp).resolve(), pinned=True)

        def frames(rev):
            edit_render.run(p, "render", rev, 0, edit.get(p)["duration"])
            out = p / edit.read(p / "project.json")["exports"][-1]["path"]
            return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(out), "-map", "0:v:0", "-f", "framemd5", "-"])
        first = frames(0)
        shorten(p)
        apply(p, 0, dict(op="trim", id="A", end=25), *[dict(op="upgradeCanvas", id=k) for k in "ABC"])
        second = frames(1)
        call(p, "restore", revision=1, target=0)
        third = frames(2)
        assert first != second and first == third
        print("restored frames identical", len(first.splitlines()))


if __name__ == "__main__":
    render_check()
