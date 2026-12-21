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
        and b["keyframes"]["x"] == [dict(frame=-30, value=0), dict(frame=50, value=160)]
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


def test_scope_and_curve_history(project):
    p = project
    op = title()
    op['clip'].update(ease='in',start=361,duration=57)
    t = change(p, 0, op, dict(op='add',clip=dict(id='out',track='title',kind='text',text='old',start=0,duration=90)))
    scope = dict(start=361,end=418)
    inside = dict(op='update',id='a',patch=dict(text='new'))
    with pytest.raises(edit.Error) as ex:
        request(p,'apply',revision=1,scope=scope,operations=[inside,dict(op='delete',id='out')])
    assert ex.value.code == 'EDIT_OUT_OF_SCOPE' and ex.value.details['ids'] == ['out']
    assert edit.get(p) == t
    request(p,'apply',revision=1,scope=scope,operations=[inside])
    cut = change(p,2,dict(op='split',id='a',newId='b',frame=391))
    assert cut['clips'][1]['keyframes']['x'][0]['frame'] == -30
    request(p,'undo',revision=3)
    request(p,'redo',revision=4)
    assert edit.get(p)['clips'] == cut['clips']


def test_preview_dependency_filter():
    t = dict(tracks=[dict(id='video')], clips=[dict(id=str(i),track='video',start=i*10,duration=10,
        src=f'media/{i}.mp4') for i in range(100)])
    assert len(edit.refs(edit_render.preview_window(t,100,120))) == 2
    t['clips'][10].update(previous='9',transitionFrames=3,transition='left')
    assert edit.refs(edit_render.preview_window(t,100,120)) == {'media/9.mp4','media/10.mp4','media/11.mp4'}


def test_bound_handoff_cannot_be_omitted_or_expanded(project):
    p = project
    change(p,0,title())
    request(p,'scope',human=True,revision=1,start=10,end=20)
    assert request(p)['aiScope']['scope']==dict(start=10,end=20)
    for args in ({},dict(scope=dict(start=0,end=90)),dict(scope=dict(start=10,end=20))):
        with pytest.raises(edit.Error) as e:
            request(p,'apply',revision=1,operations=[dict(op='delete',id='a')],**args)
        assert e.value.code=='EDIT_OUT_OF_SCOPE'
    request(p,'scope',human=True,revision=1,clear=True,expectedScope=request(p)['aiScope'])
    assert change(p,1,dict(op='delete',id='a'))['revision']==2


def test_new_production_source_preserves_manual_layer(project,monkeypatch):
    p=project
    request(p,"open",human=True)
    original=title();original['clip']['locked']=True
    monkeypatch.setattr(edit.media,'meta',lambda path:dict(seconds=5,audio=True))
    for n in ['v001','v002']:
        (p/'exports').mkdir(exist_ok=True);(p/f'exports/{n}.mp4').write_bytes(b'fixture')
    change(p,0,original,dict(op='add',clip=dict(id='film',kind='video',track='video',start=0,duration=90,src='projects/P/exports/v001.mp4')),human=True)
    cfg=edit.read(p/'project.json');cfg['exports']=[dict(version='v002',path='exports/v002.mp4')];edit.write(p/'project.json',cfg)
    new=request(p)['sourceChange']['src']
    assert not request(p,'source',human=True,revision=1,src=new,keep=True)['sourceChange']
    request(p,'undo',human=True,revision=2)
    t=request(p,'source',human=True,revision=3,src=new)['timeline']
    assert t['clips'][0]['locked'] and t['clips'][1]['src']==new


def test_text_layout_in_browser(project):
    t=request(project)['timeline']
    t['clips']=[dict(id=str(i),kind='text',track='title',text='A',start=50,duration=60,**props)
                for i,props in enumerate([dict(x=900),dict(font='Forbidden'),dict(x=0)])]
    out=edit_render.text_layout(project,t,dict(editPolicy=dict(forbiddenFonts=['Forbidden'],protectedAreas=[[.4,.4,.2,.2]])))
    assert {(r['id'],r['reason']) for r in out['failures']}=={('0','文字超出画布'),('1','禁用字体'),('2','遮挡保护区')}
    assert all(50<=r['frame']<110 for r in out['failures'])


def test_scope_poll_and_concurrent_windows(project):
    p = project
    change(p, 0, title())
    first = request(p, 'scope', human=True, revision=1, start=10, end=20)['aiScope']
    assert request(p, since=1)['aiScope'] == first
    second = request(p, 'scope', human=True, revision=1, start=30, end=40, expectedScope=first)['aiScope']
    for update in (dict(clear=True), dict(start=0, end=90)):
        with pytest.raises(edit.Error) as exc:
            request(p, 'scope', human=True, revision=1, expectedScope=first, **update)
        assert exc.value.code == 'EDIT_SCOPE_CHANGED' and exc.value.details['aiScope'] == second
    assert request(p, since=1)['aiScope'] == second
    request(p, 'apply', revision=1, scope=second['scope'], operations=[
        dict(op='add', clip=dict(id='local', kind='text', track='caption', text='局部', start=30, duration=10))])
    assert request(p, since=2)['aiScope']['revision'] == 1
    with pytest.raises(edit.Error) as exc:
        request(p, 'apply', revision=2, scope=second['scope'], operations=[dict(op='delete', id='local')])
    assert exc.value.code == 'EDIT_OUT_OF_SCOPE'
    request(p, 'scope', human=True, revision=2, expectedScope=second, clear=True)
    assert request(p, since=2)['aiScope'] is None


def audio_clip():
    return dict(op='add', clip=dict(id='voice', track='voice', kind='audio', start=10, duration=90,
                                    src='projects/P/assets/voice.wav', fadeIn=10, fadeOut=10,
                                    keyframes={'volume': [dict(frame=0, value=1), dict(frame=89, value=0.4)]}))


def gain(start, end, factor=0.5):
    return dict(op='rangeGain', id='voice', start=start, end=end, gain=factor)


def test_local_gain_scope_and_history(project):
    p = project
    t = change(p, 0, audio_clip())
    scope = dict(start=30, end=50)
    request(p, 'scope', human=True, revision=1, **scope)
    def submit(*ops):
        return request(p, 'apply', revision=1, operations=list(ops), scope=scope)['timeline']
    for op in (gain(29, 40), gain(30, 51), dict(op='update', id='voice', patch={'volume': 0.2}),
               dict(op='update', id='voice', patch={'gainRanges': []})):
        with pytest.raises(edit.Error) as exc:
            submit(gain(30, 50), op)
        assert exc.value.code == 'EDIT_OUT_OF_SCOPE'
        assert edit.get(p) == t
    after = submit(gain(30, 50))
    assert after['clips'][0] == dict(t['clips'][0], gainRanges=[dict(start=20, end=40, gain=0.5)])
    event = after['history'][-1]
    assert (event['start'], event['end']) == (30, 50)
    assert request(p, 'undo', revision=2, human=True)['timeline']['clips'] == t['clips']
    assert request(p, 'redo', revision=3, human=True)['timeline']['clips'] == after['clips']


def test_local_gain_overlap_trim_split(project):
    p = project
    change(p, 0, audio_clip(), gain(20, 80), gain(30, 40, 0))
    t = change(p, 1, gain(30, 40), gain(50, 60, 1))
    assert t['clips'][0]['gainRanges'] == [dict(start=10, end=40, gain=0.5), dict(start=50, end=70, gain=0.5)]
    left, right = change(p, 2, dict(op='trim', id='voice', start=25, end=75),
                         dict(op='split', id='voice', frame=45))['clips']
    assert left['gainRanges'] == [dict(start=0, end=20, gain=0.5)]
    assert right['gainRanges'] == [dict(start=0, end=5, gain=0.5), dict(start=15, end=30, gain=0.5)]


def test_local_gain_validation_and_lock(project):
    p = project
    change(p, 0, audio_clip())
    for op in (gain(9, 50), gain(30, 101), gain(30, 30), gain(30, 40, -1), gain(30, 40, 1.1), gain(30, 40, True)):
        with pytest.raises(edit.Error) as exc:
            change(p, 1, op)
        assert exc.value.code == 'EDIT_INVALID'
    change(p, 1, dict(op='track', id='voice', patch={'locked': True}), human=True)
    with pytest.raises(edit.Error) as exc:
        change(p, 2, gain(30, 40))
    assert exc.value.code == 'EDIT_LOCKED'


def test_upload_default_is_draft_only(project):
    p = project
    item = edit.upload(p.parent.parent, p.name, '封面.png', b'cover')
    assert item['license'] == 'unknown'
    assert item['missingFields'] == ['来源', '用途', '授权']
    assert item in request(p, 'assets')['assets']
    inventory, violations = edit_render.check_assets(p, edit.read(p / 'project.json'), [item['src']])
    assert not violations and not inventory[0]['commercialEligible']
    assert inventory[0]['missingFields'] == item['missingFields']


def test_upload_preserves_registry_and_deduplicates(project):
    p = project
    registry = p / 'assets/assets.json'
    legacy = dict(id='first', path='assets/keep.png', license='restricted')
    edit.write(registry, dict(assets=[legacy], version=42))
    args = (p.parent.parent, p.name, '同名.png', b'content')
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(lambda _: edit.upload(*args), range(3)))
    assert len({item['src'] for item in results}) == 1
    with pytest.raises(edit.Error, match='登记不同'):
        edit.upload(*args, source='new')
    edit.upload(*args[:-1], b'different')
    doc = edit.read(registry)
    assert doc['assets'][0] == legacy and doc['version'] == 42
    assert len(doc['assets']) == 3 and len(list((p / 'edit/imports').iterdir())) == 2


def test_upload_supplement_is_explicit_and_only_fills_gaps(project):
    args = (project.parent.parent, project.name, 'a.jpg', b'abc')
    item = edit.upload(*args, source='作者')
    with pytest.raises(edit.Error, match='未覆盖'):
        edit.upload(*args, source='不同', supplement=True)
    with pytest.raises(edit.Error, match='没有匹配'):
        edit.upload(*args[:-1], b'other', supplement=True)
    updated = edit.upload(*args, source='作者', purpose='展示', license='commercial-ok', supplement=True)
    assert updated['src'] == item['src'] and updated['missingFields'] == []
    with pytest.raises(edit.Error, match='登记不同'):
        edit.upload(*args, supplement=True)


def test_upload_registration_failure_leaves_no_media(project, monkeypatch):
    p = project
    reg = p / 'assets/assets.json'
    edit.write(reg, {'assets': []})
    before = reg.read_bytes()
    def fail(*args):
        raise OSError('full')
    monkeypatch.setattr(edit, 'write', fail)
    with pytest.raises(OSError):
        edit.upload(p.parent.parent, p.name, 'a.jpg', b'a')
    assert reg.read_bytes() == before and not list((p / 'edit/imports').iterdir())
    reg.write_text('{')
    with pytest.raises(edit.Error, match='无法读取'):
        edit.upload(p.parent.parent, p.name, 'a.jpg', b'a')
    assert reg.read_text() == '{'


@pytest.mark.parametrize('fields', [dict(license='commercial-ok', source='  ', purpose='demo'),
                                    dict(license='commercial-ok', source='me'), dict(license='invalid')])
def test_upload_rejects_invalid_fields(project, fields):
    with pytest.raises(edit.Error, match='a.jpg'):
        edit.upload(project.parent.parent, project.name, 'a.jpg', b'a', **fields)


def test_upload_cli_roundtrip(project):
    root = project.parent.parent
    (root / 'inbox').mkdir(exist_ok=True)
    (root / 'inbox/a.jpg').write_bytes(b'jpg')
    ctx = ops_registry.Ctx(root=root, scope_project=project.name)
    args = dict(projectId=project.name, path='inbox/a.jpg', source='作者', purpose='展示', license='restricted')
    item = ops_registry.call('edit.upload', args, ctx)['result']
    assert item['missingFields'] == ['匹配项目和用途的受限许可']
    assert item in request(project, 'assets')['assets']
    assert 'commercialApproval' not in edit.read(project / 'assets/assets.json')['assets'][-1]


def test_legacy_import_visible_without_writing_registry(project):
    legacy = project / 'edit/imports/old.jpg'
    legacy.parent.mkdir(parents=True, exist_ok=True)
    legacy.write_bytes(b'old')
    registry = project / 'assets/assets.json'
    before = registry.read_bytes() if registry.exists() else None
    item = next(a for a in request(project, 'assets')['assets'] if a['name'] == 'old.jpg')
    assert item['missingFields'] == ['来源', '用途', '文件摘要', '授权']
    assert (registry.read_bytes() if registry.exists() else None) == before


@pytest.mark.parametrize('lock_op', [dict(op='track', id='title', patch={'locked': True}),
                                     dict(op='update', id='a', patch={'locked': True})])
def test_three_editors_and_ai_preserve_lock_and_reject_entire_batch(project, lock_op):
    from threading import Barrier
    change(project, 0, title())
    locked = change(project, 1, lock_op, human=True)
    barrier = Barrier(4, timeout=10)

    def attempt(writer):
        add = title()
        add['clip'].update(id=f'new-{writer}', track='caption')
        barrier.wait()
        with pytest.raises(edit.Error) as exc:
            change(project, locked['revision'], add,
                   dict(op='update', id='a', patch={'text': str(writer)}), human=writer != 3)
        assert exc.value.code == 'EDIT_LOCKED'

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(attempt, range(4)))
    assert request(project)['timeline'] == locked
    assert not (project / 'edit/history/3.ops.json').exists()


def ripple_fixture(p):
    # A gap of 10 frames after a must survive the ripple.
    change(p, 0, title(), dict(op='split', id='a', frame=30, newId='b'),
           dict(op='move', id='b', start=40),
           dict(op='add', clip=dict(id='sub', kind='text', track='caption',
                                    text='字幕', start=30, duration=20)),
           dict(op='add', clip=dict(id='static', kind='text', track='overlay',
                                    text='保持', start=60, duration=20)))
    return dict(op='rippleDelete', id='a', tracks=['title', 'caption'])


def test_ripple_tracks_and_history(project):
    op = ripple_fixture(project)
    before = request(project)['timeline']
    after = change(project, 1, op)
    assert after['revision'] == 2 and after['duration'] == 80
    assert after['clips'] == [dict(c, start=c['start'] - 30) if c['id'] != 'static' else c
                              for c in before['clips'] if c['id'] != 'a']
    assert after['history'][-1]['ids'] == ['a', 'b', 'sub']
    assert request(project, 'undo', revision=2)['timeline']['clips'] == before['clips']
    assert request(project, 'redo', revision=3)['timeline']['clips'] == after['clips']


@pytest.mark.parametrize('kind,ident', [('update','a'), ('update','sub'), ('track','title'), ('track','caption')])
def test_ripple_lock_is_atomic(project, kind, ident):
    op = ripple_fixture(project)
    change(project, 1, dict(op=kind, id=ident, patch={'locked': True}), human=True)
    before = request(project)['timeline']
    with pytest.raises(edit.Error) as err:
        change(project, 2, op, human=True)
    assert err.value.code == 'EDIT_LOCKED'
    assert request(project)['timeline'] == before


def test_ripple_scope_overlap_and_bad_tracks(project):
    op = ripple_fixture(project)
    with pytest.raises(edit.Error) as err:
        request(project, 'apply', revision=1, operations=[op], scope=dict(start=0, end=30))
    assert err.value.code == 'EDIT_OUT_OF_SCOPE'
    for bad in ([], ['caption'], ['title', 'unknown'], 'title', ['title', 'title']):
        with pytest.raises(edit.Error):
            change(project, 1, dict(op, tracks=bad))
    change(project, 1, dict(op='move', id='sub', start=29))
    before = request(project)['timeline']
    with pytest.raises(edit.Error, match='重叠'):
        change(project, 2, op)
    assert request(project)['timeline'] == before


def test_ripple_middle_retains_prefix_and_unselected_track(project):
    before = change(project, 0, title(),
                    dict(op='split', id='a', frame=30, newId='b'),
                    dict(op='split', id='b', frame=60, newId='c'),
                    dict(op='update', id='c', patch=dict(previous='b', transition='left',
                                                         transitionMode='motion', transitionFrames=5)),
                    dict(op='add', clip=dict(id='sub', kind='text', track='caption',
                                             start=60, duration=30, text='原位')))
    after = change(project, 1, dict(op='rippleDelete', id='b', tracks=['title']))
    a, c, sub = after['clips']
    assert a == before['clips'][0] and sub == before['clips'][-1]
    assert c['start'] == 30 and c['offset'] == 60
    assert not {'previous', 'transition', 'transitionMode', 'transitionFrames'}.intersection(c)
    assert request(project, 'undo', revision=2)['timeline']['clips'] == before['clips']


def test_gain_ramp_scope_and_preserved_edges(project):
    change(project, 0, audio_clip(), gain(20, 60, 0.25))
    scope = dict(start=30, end=50)
    after = request(project, 'apply', revision=1, scope=scope,
                    operations=[dict(gain(30, 50), rampFrames=3)])['timeline']
    left, mid, right = after['clips'][0]['gainRanges']
    assert left == dict(start=10, end=20, gain=0.25)
    assert right == dict(start=40, end=50, gain=0.25)
    assert mid['ramp'] == dict(start=20, end=40, frames=3, left=0.25, right=0.25)
    assert after['history'][-1]['scope'] == scope
    assert request(project, 'undo', revision=2)['timeline']['clips'][0]['gainRanges'] == [
        dict(start=10, end=50, gain=0.25)]


@pytest.mark.parametrize('invalid', [-1, 4, 1.5, True])
def test_gain_ramp_rejects_invalid_length(project, invalid):
    before = change(project, 0, audio_clip())
    with pytest.raises(edit.Error):
        change(project, 1, dict(gain(30, 50), rampFrames=invalid))
    assert edit.get(project) == before


def test_gain_ramp_short_and_disabled(project):
    change(project, 0, audio_clip())
    t = change(project, 1, dict(gain(20, 23), rampFrames=3))
    assert t['clips'][0]['gainRanges'][0]['ramp']['frames'] == 1
    t = change(project, 2, dict(gain(20, 23), rampFrames=0))
    assert t['clips'][0]['gainRanges'] == [dict(start=10, end=13, gain=0.5)]
    t = change(project, 3, dict(gain(20, 22, 0), rampFrames=3))
    assert t['clips'][0]['gainRanges'][0] == dict(start=10, end=12, gain=0)


def test_selection_readonly_context_and_boundaries(project):
    p = project
    caption = dict(op='add', clip=dict(id='sub', track='caption', kind='text', text='原字幕',
                                      start=20, duration=30))
    change(p, 0, title(), audio_clip(), caption, gain(30, 60),
           dict(op='split', id='a', frame=45, newId='b'),
           dict(op='update', id='b', patch=dict(previous='a', transition='left',
                                                transitionMode='motion', transitionFrames=14)),
           dict(op='update', id='a', patch=dict(locked=True)),
           dict(op='track', id='voice', patch=dict(locked=True, muted=True)), human=True)
    bound = request(p, 'scope', human=True, revision=1, start=10, end=45)['aiScope']
    def files():
        return {f.relative_to(p): f.read_bytes() for f in p.rglob('*') if f.is_file()}
    before = files()
    ctx = ops_registry.Ctx(root=p.parent.parent, scope_project='P', levels=('read',))
    result = ops_registry.call('edit.selection', dict(projectId='P', start=10, end=45, revision=1), ctx)['result']
    assert result['revision'] == 1 and result['aiScope'] == bound
    clips = edit.index(result['clips'])
    assert set(clips) == {'a', 'voice', 'sub'}
    assert clips['sub']['text'] == '原字幕' and clips['sub']['track'] == 'caption'
    assert clips['sub']['overlap'] == dict(start=20, end=45)
    assert clips['a']['locked'] and clips['a']['effectiveLocked']
    assert clips['voice']['effectiveLocked'] and clips['voice']['effectiveMuted']
    assert clips['voice']['gainRanges'] == [dict(start=20, end=50, gain=0.5)]
    assert clips['voice']['selectedKeys'] == {'volume': [dict(frame=10, value=1)]}
    assert clips['a']['selectedKeys'] == {}
    assert result['transitions'] == [dict(previous='a', id='b', start=45, end=59,
                                          transition='left', transitionMode='motion',
                                          overlaps=False, effectiveLocked=True)]
    incoming = request(p, 'selection', start=45, end=50)
    assert incoming['transitions'][0]['overlaps'] and incoming['transitions'][0]['effectiveLocked']
    assert set(edit.index(incoming['clips'])) == {'b', 'sub', 'voice'}
    assert not request(p, 'selection', start=59, end=60)['transitions'][0]['overlaps']
    tail = request(p, 'selection', start=50, end=90)
    assert edit.index(tail['clips'])['b']['selectedKeys'] == {'x': [dict(frame=80, value=160)]}
    assert 'sub' not in edit.index(tail['clips'])
    assert files() == before


def test_selection_empty_invalid_and_stale(project):
    p = project
    empty = request(p, 'selection', start=0, end=1)
    assert empty['clips'] == [] and empty['transitions'] == []
    assert not (p / 'edit/timeline.json').exists()
    change(p, 0, title())
    for lo, hi in [(-1, 1), (1, 1), (15, 12), (0, 91), (True, 3), (0, 1.5)]:
        with pytest.raises(edit.Error) as exc:
            request(p, 'selection', start=lo, end=hi)
        assert exc.value.code == 'EDIT_INVALID'
    with pytest.raises(edit.Error) as exc:
        request(p, 'selection', start=0, end=1, revision=0)
    assert exc.value.code == 'EDIT_CONFLICT'
    assert request(p, 'inspect', frame=0)['clips'] == edit.get(p)['clips']


def test_plan_readonly_ripple_matches_apply(project):
    p = project
    op = ripple_fixture(p)
    def files():
        return {f.relative_to(p): f.read_bytes() for f in p.rglob('*') if f.is_file()}
    before = files()
    ctx = ops_registry.Ctx(root=p.parent.parent, scope_project='P', levels=('read',))
    args = dict(projectId='P', revision=1, operations=[op])
    plan = ops_registry.call('edit.plan', args, ctx)['result']
    assert files() == before and plan['revision'] == 1
    assert plan['affectedClips'] == ['a', 'b', 'sub']
    assert plan['highImpact']['rippleDelete'] == ['a']
    assert plan['highImpact']['timing'] == ['b', 'sub']
    assert plan['highImpact']['delete'] == ['a']
    assert plan['rollbackRevision'] == 1 and plan['durationAfter'] == 80
    event = change(p, 1, op)['history'][-1]
    for key in ('ids', 'start', 'end'):
        assert plan[key] == event[key]


def test_plan_scope_locks_and_no_initialization(project):
    p = project
    assert request(p, 'plan', revision=0, operations=[title()])['ids'] == ['a']
    assert not (p / 'edit/timeline.json').exists()
    change(p, 0, title(), audio_clip(), dict(op='update', id='a', patch={'locked': True}), human=True)
    track = request(p, 'plan', revision=1, operations=[dict(op='track', id='voice', patch={'muted': True})])
    assert track['highImpact']['track'] == ['voice'] and track['affectedClips'] == ['voice']
    scope = dict(start=20, end=40)
    bound = request(p, 'scope', human=True, revision=1, **scope)['aiScope']
    before = edit.get(p)
    args = dict(revision=1, scope=scope, operations=[gain(20, 40)])
    plan = request(p, 'plan', **args)
    assert (plan['start'], plan['end'], plan['highImpact']) == (20, 40, {})
    for patch, code in [({'revision': 0}, 'EDIT_CONFLICT'), ({'scope': None}, 'EDIT_OUT_OF_SCOPE'),
                        ({'operations': [gain(19, 40)]}, 'EDIT_OUT_OF_SCOPE'),
                        ({'operations': [gain(20, 40), dict(op='delete', id='a')]}, 'EDIT_LOCKED')]:
        with pytest.raises(edit.Error) as exc:
            request(p, 'plan', **(args | patch))
        assert exc.value.code == code
    assert edit.get(p) == before and edit.active_scope(p) == bound


def test_plan_adjacent_transition_and_ai_permissions(project):
    p = project
    change(p, 0, title(), dict(op='split', id='a', frame=45, newId='b'),
           dict(op='update', id='b', patch=dict(previous='a', transition='left', transitionFrames=14)))
    args = dict(revision=1, operations=[dict(op='update', id='a', patch=dict(text='预演'))])
    plan = request(p, 'plan', **args)
    assert plan['ids'] == ['a'] and plan['affectedClips'] == ['a', 'b']
    assert plan['highImpact']['adjacentTransition'] == ['b']
    with pytest.raises(edit.Error) as exc:
        request(p, 'plan', human=True, scope=dict(start=0, end=45), **args)
    assert exc.value.code == 'EDIT_OUT_OF_SCOPE'
    with pytest.raises(edit.Error) as exc:
        request(p, 'plan', human=True, revision=1, operations=[dict(op='update', id='a', patch={'locked': True})])
    assert exc.value.code == 'EDIT_LOCKED'


def test_diff_matches_plan_and_preserves_history(project):
    p = project
    change(p, 0, title(), audio_clip())
    ops = [dict(op='update', id='a', patch=dict(y=12, text='新字幕', duration=85)),
           dict(op='update', id='voice', patch=dict(volume=0.4)), gain(20, 35)]
    plan = request(p, 'plan', revision=1, operations=ops)
    change(p, 1, *ops)
    change(p, 2, dict(op='update', id='a', patch=dict(text='后来')))
    ctx = ops_registry.Ctx(root=p.parent.parent, scope_project='P', levels=('read',))
    result = ops_registry.call('edit.diff', dict(projectId='P', target=2), ctx)['result']
    assert result['changes'] == plan['changes']
    fields = {(row['id'], row['field']): (row['before'], row['after']) for row in result['changes']}
    assert fields['a', 'text'] == ('标题', '新字幕') and fields['a', 'duration'] == (90, 85)
    assert fields['a', 'y'] == (0, 12) and fields['voice', 'volume'] == (1, 0.4)
    assert fields['voice', 'gainRanges'] == ([], [dict(start=10, end=25, gain=0.5)])
    assert edit.get(p)['revision'] == 3


def test_revert_ai_preserves_later_edits_and_undo(project):
    p = project
    op = ripple_fixture(p)
    original = edit.get(p)
    change(p, 1, op)
    later = change(p, 2, dict(op='update', id='static', patch=dict(text='人工保留')), human=True)
    result = request(p, 'revertai', human=True, revision=3, target=2)['timeline']
    assert result['clips'] == [dict(c, text='人工保留') if c['id'] == 'static' else c for c in original['clips']]
    assert result['revision'] == 4 and result['history'][-1]['action'] == 'revertai'
    assert request(p, 'undo', revision=4)['timeline']['clips'] == later['clips']


def test_revert_ai_conflict_is_atomic(project):
    p = project
    change(p, 0, title(), audio_clip())
    change(p, 1, dict(op='update', id='a', patch=dict(text='AI')), gain(20, 40))
    latest = change(p, 2, dict(op='update', id='a', patch=dict(text='人工')), human=True)
    for human, target, rev, code in [(True, 2, 3, 'EDIT_CONFLICT'), (True, 3, 3, 'EDIT_INVALID'),
                                     (True, 2, 2, 'EDIT_CONFLICT'), (False, 2, 3, 'EDIT_INVALID')]:
        with pytest.raises(edit.Error) as exc:
            request(p, 'revertai', human=human, revision=rev, target=target)
        assert exc.value.code == code
        if code == 'EDIT_CONFLICT':
            assert 'a' in exc.value.details['ids']
    assert edit.get(p) == latest and not (p / 'edit/history/4.ops.json').exists()


def test_revert_ai_track_and_deleted_order(project):
    p = project
    ripple_fixture(p)
    old = edit.get(p)
    change(p, 1, dict(op='delete', id='b'), dict(op='delete', id='sub'),
           dict(op='track', id='caption', index=0))
    changes = request(p, 'diff', target=2)['changes']
    assert any(row['field'] == 'order' for row in changes)
    restored = request(p, 'revertai', human=True, target=2, revision=2)['timeline']
    assert restored['tracks'] == old['tracks'] and restored['clips'] == old['clips']
    change(p, 3, dict(op='track', id='title', patch={'hidden': True}))
    current = change(p, 4, dict(op='update', id='a', patch={'text': '保留'}), human=True)
    with pytest.raises(edit.Error) as exc:
        request(p, 'revertai', human=True, target=4, revision=4)
    assert exc.value.code == 'EDIT_CONFLICT' and edit.get(p) == current


def test_revert_ai_missing_snapshot_and_later_lock(project):
    p = project
    change(p, 0, title())
    change(p, 1, dict(op='update', id='a', patch={'text': '新版'}))
    locked = change(p, 2, dict(op='update', id='a', patch={'locked': True}), human=True)
    with pytest.raises(edit.Error) as exc:
        request(p, 'revertai', human=True, target=2, revision=3)
    assert exc.value.code == 'EDIT_CONFLICT'
    (p / 'edit/history/1.json').unlink()
    for op in ('diff', 'revertai'):
        with pytest.raises(edit.Error) as exc:
            request(p, op, human=True, target=2, revision=3)
        assert exc.value.code == 'EDIT_INVALID'
    assert edit.get(p) == locked


def field_lock(cid, *keys):
    return dict(op='update', id=cid, patch=dict(fieldLocks=list(keys)))


@pytest.mark.parametrize('key,allowed,blocked', [
    ('text', {'y': 18}, {'text': '不允许'}),
    ('position', {'text': '可修改'}, {'x': 123}),
    ('timing', {'color': '#223344'}, {'duration': 70}),
    ('volume', {'name': '配音'}, {'volume': 0.5}),
])
def test_field_lock_independent(project, key, allowed, blocked):
    cid = 'voice' if key == 'volume' else 'a'
    change(project, 0, title(), audio_clip())
    change(project, 1, field_lock(cid, key), human=True)
    current = change(project, 2, dict(op='update', id=cid, patch=allowed))
    for op in [dict(op='update', id=cid, patch=blocked), field_lock(cid), dict(op='delete', id=cid)]:
        for action in ('plan', 'apply'):
            with pytest.raises(edit.Error) as exc:
                request(project, action, revision=3, operations=[op])
            assert exc.value.code == 'EDIT_LOCKED'
    assert edit.get(project) == current
    change(project, 3, field_lock(cid), human=True)
    change(project, 4, dict(op='update', id=cid, patch=blocked))


def test_field_lock_indirect_changes(project):
    change(project, 0, title(), audio_clip())
    change(project, 1, field_lock('a', 'position', 'timing'), field_lock('voice', 'volume'), human=True)
    for op in [dict(op='update', id='a', patch={'keyframes': {}}),
               dict(op='update', id='a', patch={'ease':'in'}),
               dict(op='split', id='a', frame=30), dict(op='move', id='a', start=1),
               dict(op='track', id='voice', patch={'muted':True}), gain(20,30),
               dict(op='update', id='voice', patch={'fadeIn':0})]:
        with pytest.raises(edit.Error) as exc:
            change(project, 2, op, human=True)
        assert exc.value.code == 'EDIT_LOCKED'
    with pytest.raises(edit.Error):
        request(project, 'undo', revision=2)
    assert not request(project, 'undo', revision=2, human=True)['timeline']['clips'][0].get('fieldLocks')


def visual(start, end, **values):
    return dict(op='rangeVisual', id='a', start=start, end=end, values=values)


def test_visual_scope_split_overlay_and_restore(project):
    change(project, 0, title(), dict(op='move', id='a', start=10))
    scope = dict(start=30, end=55)
    request(project, 'scope', revision=1, human=True, **scope)
    args = dict(revision=1, scope=scope, operations=[visual(30,55,x=40,y=5,opacity=0.4,scale=1.2)])
    for extra in [visual(29,35,x=1),dict(op='update', id='a', patch={'text':'越界'})]:
        with pytest.raises(edit.Error) as exc:
            request(project, 'plan', **dict(args, operations=args['operations']+[extra]))
        assert exc.value.code == 'EDIT_OUT_OF_SCOPE'
    plan = request(project, 'plan', **args)
    assert (plan['start'],plan['end']) == (30,55)
    first = request(project, 'apply', **args)['timeline']
    assert first['clips'][0]['keyframes'] == title()['clip']['keyframes']
    t = change(project, 2, visual(35,45,x=None), visual(38,40,x=99), human=True)
    assert t['clips'][0]['visualRanges']['x'] == [dict(start=20,end=25,value=40),dict(start=28,end=30,value=99),dict(start=35,end=45,value=40)]
    t = change(project, 3, dict(op='split', id='a', frame=42, newId='b'), human=True)
    assert t['clips'][1]['visualRanges']['opacity'] == [dict(start=0,end=13,value=0.4)]
    t = change(project, 4, dict(op='trim', id='b', start=45), human=True)
    assert t['clips'][1]['visualRanges']['x'] == [dict(start=0,end=10,value=40)]
    assert request(project, 'undo', revision=5, human=True)['timeline']['clips'][1]['start']==42


def test_visual_locks_and_invalid(project):
    change(project, 0, title(), field_lock('a','position'), human=True)
    for op in [visual(0,5,x=8),visual(0,5,y=0),visual(0,5,scale=0),visual(0,5,opacity=1.2),
               visual(0,5,text='x'),visual(0,0,x=8),visual(0,91,y=2),visual(0,1)]:
        with pytest.raises(edit.Error):
            change(project, 1, op)
    change(project, 1, visual(0,5,scale=2,opacity=0))


def test_field_lock_restore_and_atomic_batch(project):
    change(project, 0, title())
    change(project, 1, dict(op='update', id='a', patch={'text':'保留'}))
    locked = change(project, 2, field_lock('a','text'), human=True)
    for action, body in [('restore', dict(target=1)), ('revertai', dict(target=2)),
                         ('apply', dict(operations=[visual(12,28,x=24),dict(op='update', id='a', patch={'text':'更改'})]))]:
        with pytest.raises(edit.Error) as exc:
            request(project, action, revision=3, human=True, **body)
        assert exc.value.code in ('EDIT_LOCKED','EDIT_CONFLICT')
    assert edit.get(project) == locked
    result = change(project, 3, visual(12,28,x=24))
    assert result['clips'][0]['text'] == '保留'
    assert edit.get(project)['clips'][0]['fieldLocks'] == ['text']


def test_detach_link_move_and_lock(project):
    import subprocess
    path = project/'assets/av.mp4'
    path.parent.mkdir(exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=size=128x72:rate=30:duration=3',
                    '-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-c:a','aac',str(path)],check=True)
    c = dict(audio_clip()['clip'], id='film', track='video', kind='video', src='projects/P/assets/av.mp4',
             offset=7, duration=60, gainRanges=[dict(start=5,end=20,gain=0.5)], ease='smooth')
    change(project,0,dict(op='add',clip=c))
    detach = dict(op='detachAudio',id='film',newId='sound')
    plan = request(project,'plan',revision=1,operations=[detach])
    assert plan['ids'] == ['film','sound']
    t = change(project,1,detach)
    film,sound = t['clips']
    assert film['muted'] and not sound.get('muted') and not sound.get('group')
    for k in ('offset','src','duration','start','gainRanges','keyframes','fadeIn','fadeOut','ease'):
        assert sound[k] == c[k]
    with pytest.raises(edit.Error):
        change(project,2,dict(detach,newId='again'))
    change(project,2,dict(op='move',id='sound',start=25))
    linked = change(project,3,dict(op='linkAudio',id='film',audioId='sound'))
    a,b = linked['clips']
    assert a['start']==b['start']==10 and a['group']==b['group']
    move = dict(op='moveLinked',id='sound',start=32)
    moved = change(project,4,move)
    assert [(x['start'],x['offset']) for x in moved['clips']] == [(32,7),(32,7)]
    assert request(project,'undo',revision=5)['timeline']['clips']==linked['clips']
    locked = change(project,6,field_lock('film','timing'),human=True)
    with pytest.raises(edit.Error) as exc:
        change(project,7,move)
    assert exc.value.code=='EDIT_LOCKED' and edit.get(project)==locked


def test_caption_operations_and_srt(project):
    from tools import export_srt, project_timeline
    from tools._fingerprint import file_sha256
    sub = dict(id='sub',track='caption',kind='text',text='春风🌱又绿',start=3,duration=60)
    change(project,0,dict(op='add',clip=sub))
    split=dict(op='splitCaption',id='sub',frame=23,index=3,newId='second')
    merge=dict(op='mergeCaption',id='sub',nextId='second')
    parts=change(project,1,split)
    assert [c['text'] for c in parts['clips']]==['春风🌱','又绿']
    joined=change(project,2,merge)
    assert joined['clips'][0]['text']==sub['text'] and joined['clips'][0]['duration']==60
    request(project,'undo',revision=3)
    batch=dict(op='captions',ids=['sub','second'],delta=6,style=dict(fontSize=34,color='#123456'))
    t=change(project,4,batch)
    assert all(c['fontSize']==34 and c['color']=='#123456' for c in t['clips'])
    _,content=edit_render.review(t)
    dst=project/'exports/v001.mp4'
    dst.parent.mkdir(exist_ok=True)
    dst.write_bytes(b'snapshot fixture')
    record=dict(version='v001',path='exports/v001.mp4',sha256=file_sha256(dst),render=dict(engine='remotion-edit'))
    project_timeline.save_snapshot(project,record,content)
    change(project,5,merge)
    result=export_srt.build_srt(project,record)
    assert result.metrics['count']==2
    assert (project/'exports/v001.srt').read_text()=='1\n00:00:00,300 --> 00:00:00,967\n春风🌱\n\n2\n00:00:00,967 --> 00:00:02,300\n又绿\n'
    locked=change(project,6,field_lock('sub','text'),human=True)
    with pytest.raises(edit.Error) as exc:
        change(project,7,split)
    assert exc.value.code=='EDIT_LOCKED' and edit.get(project)==locked


def test_caption_batch_atomic_scope_and_style(project):
    subs = [dict(op='add',clip=dict(id=k,track='caption',kind='text',text='文字',start=i*30,duration=30))
            for i,k in enumerate(('one','two'))]
    initial=change(project,0,*subs)
    batch=dict(op='captions',ids=['one','two'],style={'fontSize':42})
    for op in [dict(batch,delta=-1),dict(batch,ids=['one','one']),dict(batch,style={'locked':False}),
               dict(op='splitCaption',id='one',index=0,frame=10),dict(op='mergeCaption',id='two',nextId='one')]:
        with pytest.raises(edit.Error):
            change(project,1,op)
    with pytest.raises(edit.Error) as exc:
        request(project,'apply',revision=1,scope={'start':0,'end':30},operations=[batch])
    assert exc.value.code=='EDIT_OUT_OF_SCOPE' and edit.get(project)==initial
    locked=change(project,1,dict(op='update',id='two',patch={'locked':True}),human=True)
    with pytest.raises(edit.Error) as exc:
        change(project,2,batch)
    assert exc.value.code=='EDIT_LOCKED' and edit.get(project)==locked


def test_detach_missing_and_silent(project):
    import subprocess
    c=dict(id='v',track='video',kind='video',start=0,duration=20,src='projects/P/assets/silent.mp4')
    original=change(project,0,dict(op='add',clip=c))
    for exists in (False, True):
        if exists:
            dst=project/'assets/silent.mp4'
            dst.parent.mkdir(exist_ok=True)
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=size=128x72:rate=30:duration=1',str(dst)],check=True)
        with pytest.raises(edit.Error,match='没有音轨'):
            change(project,1,dict(op='detachAudio',id='v'))
        assert edit.get(project)==original


def test_relink_batch_digest_and_rollback(project, monkeypatch):
    p = project
    inputs = p / 'inputs'
    inputs.mkdir(exist_ok=True)
    paths = []
    ops = []
    for i, name in enumerate(('a.png', 'b.png')):
        item = edit.upload(p.parent.parent, p.name, name, name.encode())
        paths.append(edit.media.source(p, item['src']))
        op = title()
        op['clip'].update(id=name[0], kind='image', start=i*90, src=item['src'])
        ops.append(op)
    t = change(p, 0, *ops)
    registry = (p/'assets/assets.json').read_bytes()
    paths[0].rename(inputs/'renamed.png')
    paths[1].rename(inputs/'b.png')
    plan = request(p, 'relinkcheck', revision=1)
    assert plan['ready'] and len(plan['items']) == 2
    (inputs/'b.png').write_bytes(b'wrong')
    bad = request(p, 'relinkcheck', revision=1)
    assert not bad['ready'] and any('摘要不符' in r['status'] for r in bad['items'])
    with pytest.raises(edit.Error):
        request(p, 'relink', revision=1, items=plan['items'])
    assert not any(x.exists() for x in paths)
    (inputs/'b.png').write_bytes(b'b.png')
    with monkeypatch.context() as m:
        link = edit.os.link
        def fail_second(src, dest):
            if any(x.exists() for x in paths):
                raise OSError('disk full')
            link(src, dest)
        m.setattr(edit.os, 'link', fail_second)
        with pytest.raises(edit.Error):
            request(p, 'relink', revision=1, items=plan['items'])
    assert not any(x.exists() for x in paths)
    request(p, 'relink', revision=1, items=plan['items'])
    assert request(p)['missing'] == [] and edit.get(p) == t
    assert registry == (p/'assets/assets.json').read_bytes()
    assert [x.read_bytes() for x in paths] == [b'a.png', b'b.png']
    assert (inputs/'renamed.png').is_file()


def test_editor_storage_counts(project):
    p = project
    edit.upload(p.parent.parent, p.name, 'a.png', b'abc')
    for folder in (p/'edit/cache', p.parent.parent/'previews/edit-cache/P'):
        folder.mkdir(parents=True, exist_ok=True)
        (folder/('a'*24+'.mp4')).write_bytes(b'1234')
        (folder/('b'*24+'.json')).write_bytes(b'12')
        (folder/'unrelated.mp4').write_bytes(b'other')
    assert request(p,'storage') == dict(originals=dict(files=1,bytes=3),
                                         proxies=dict(files=2,bytes=8),cache=dict(files=2,bytes=4))


def test_relink_scope_revision_and_unregistered(project):
    p = project
    item = edit.upload(p.parent.parent, p.name, 'a.png', b'a')
    op = title()
    op['clip'].update(kind='image', src=item['src'])
    change(p, 0, op)
    dest = edit.media.source(p, item['src'])
    (p/'inputs').mkdir(exist_ok=True)
    dest.rename(p/'inputs/new.png')
    plan = request(p, 'relinkcheck', revision=1)
    assert plan['ready']
    with pytest.raises(edit.Error, match='修订'):
        request(p, 'relink', revision=0, items=plan['items'])
    request(p, 'scope', human=True, revision=1, start=0, end=30)
    with pytest.raises(edit.Error) as exc:
        request(p, 'relink', revision=1, items=plan['items'])
    assert exc.value.code == 'EDIT_OUT_OF_SCOPE' and not dest.exists()
    (p/'assets/assets.json').unlink()
    assert not request(p,'relinkcheck',revision=1)['ready']
    with pytest.raises(edit.Error):
        request(p,'relink',human=True,revision=1,items=plan['items'])
    assert not dest.exists()


def test_layout_rotating_text_midway_blocks_export(project):
    clip = dict(id='spin', kind='text', track='title', start=20, duration=40,
                text='MMMMMMMM', y=250, loopMotion='rotate', period=40)
    change(project, 0, dict(op='add', clip=clip))
    with pytest.raises(edit.Error, match='文字超出画布'):
        edit_render.run(project, 'render', 1, 0, 60)
    report = edit.read(project/'edit/checks/1.json')
    layout = report['metrics']['layout']
    assert layout['native']['state'] == 'fail' and layout['native']['frames'] == 40
    spans = layout['failures']
    assert len(spans) == 2 and all(r['id']=='spin' for r in spans)
    assert 20 < spans[0]['frame'] <= 30 < spans[0]['end'] <= 40
    assert 40 < spans[1]['frame'] <= 50 < spans[1]['end'] <= 59
    assert report['issues'][0]['frame'] == spans[0]['frame']
    assert report['issues'][0]['end'] == spans[0]['end'] and report['issues'][0]['track']=='title'
    assert not list((project/'exports').glob('*.mp4'))


def test_layout_graphic_and_canvas_coverage(project):
    t = request(project)['timeline']
    t['clips'] = [dict(id='g', kind='shape', graphic='callout', data='标注', track='motion',
                       width=360,height=200,x=800,start=4,duration=6),
                  dict(id='world',kind='canvas',track='video',start=0,duration=10)]
    result = edit_render.text_layout(project,t,{})
    assert result['graphic']['state']=='fail' and result['graphic']['frames']==6
    assert result['canvas']['state']=='not-tested' and result['canvas']['ids']==['world']
    assert result['native']['state']=='not-applicable'
    assert result['failures'][0]['id']=='g' and result['failures'][0]['frame']==4
    t['clips'][0]['x']=0
    result = edit_render.text_layout(project,t,{})
    assert result['graphic']['state']=='pass' and result['state']=='partial'
    t['clips'] = t['clips'][1:]
    assert edit_render.text_layout(project,t,{})['state']=='not-tested'


def test_caption_protected_intervals(project):
    t = request(project)['timeline']
    t['clips'] = [dict(id='sub', kind='text', track='caption', text='字幕', start=50,
                       duration=20, x=-350, visualRanges={'x':[dict(start=a,end=b,value=0)
                                                            for a,b in [(2,6),(9,10)]]})]
    box = [.4,.4,.2,.2]
    result = edit_render.text_layout(project,t,dict(editPolicy=dict(protectedAreas=[box,box])))
    assert [(r['id'],r['track'],r['frame'],r['end']) for r in result['failures']] == [
        ('sub','caption',52,56),('sub','caption',59,60)]


def test_layout_hidden_and_transparent_layers(project):
    t = request(project)['timeline']
    next(tr for tr in t['tracks'] if tr['id']=='title')['hidden'] = True
    t['clips'] = [dict(id='hidden',kind='text',track='title',text='A',x=1000,start=0,duration=10),
                  dict(id='fade',kind='text',track='caption',text='B',x=1000,start=0,duration=4,opacity=0),
                  dict(id='letters',kind='text',track='caption',text='C',x=1000,start=4,duration=1,titleStyle='cascade'),
                  dict(id='percent',kind='shape',track='motion',graphic='ring',width=160,height=100,start=4,duration=4)]
    result = edit_render.text_layout(project,t,{})
    assert result['native']['ids'] == ['fade','letters']
    assert result['graphic']['frames'] == 4 and not result['failures']


def test_import_tags_duration_thumbnail_and_duplicates(project):
    from tests.media import make_video
    p = project
    data = make_video(p.parent.parent/'sample.mp4',seconds=1).read_bytes()
    fields = dict(license='restricted',source='自摄',purpose='预演')
    result = edit.upload(p.parent.parent,p.name,'片段.mp4',data,tags=' 夜景，街道,夜景 ',**fields)
    assert result['tags']==['夜景','街道'] and result['seconds']==pytest.approx(1)
    thumb = p.parent.parent/result['thumbnail']
    assert thumb.read_bytes().startswith(b'\xff\xd8')
    duplicate = edit.upload(p.parent.parent,p.name,'副本.mp4',data,tags='备用',**fields)
    assert duplicate['assetId']==result['assetId'] and duplicate['tags']==['夜景','街道','备用']
    assert duplicate in request(p,'assets')['assets']
    with pytest.raises(edit.Error, match='登记不同'):
        edit.upload(p.parent.parent,p.name,'副本.mp4',data,tags='冲突')
    assert edit.read(p/'assets/assets.json')['assets'][0]['tags']==duplicate['tags']
    thumb.unlink()
    assert not request(p,'assets')['assets'][0].get('thumbnail')
    assert request(p,'media',src=result['src'],mode='thumbnail')['src']==result['thumbnail']
    assert thumb.exists()


def test_asset_usage_bound_to_snapshot_and_scope(project):
    from tools import export_manifest, project_timeline
    p = project
    item = edit.upload(p.parent.parent,p.name,'图.png',b'fixture')
    op = title()
    op['clip'].update(kind='image',src=item['src'])
    t = change(p,0,op)
    request(p,'clone',newProjectId='P-COPY')
    video = p/'exports/v001.mp4'
    video.parent.mkdir(exist_ok=True)
    video.write_bytes(b'fixture export')
    rec = dict(version='v001',path='exports/v001.mp4',sha256=edit.file_sha256(video),
               contentFingerprint='test',compositionFingerprint='test')
    board, content = edit_render.review(t)
    project_timeline.save_snapshot(p,rec,content)
    export_manifest.save(p,rec,t,board,{},dict(metrics=dict(licenseInventory=[item|dict(ref=item['src'])])))
    cfg = edit.read(p/'project.json')
    edit.write(p/'project.json',dict(cfg,exports=[rec]))
    change(p,1,dict(op='delete',id='a'))
    args = dict(projectId='P',assetId=item['assetId'])
    def lookup(scope=None):
        ctx = ops_registry.Ctx(root=p.parent.parent,scope_project=scope)
        return ops_registry.call('edit.usage',args,ctx)['result']
    found = lookup()
    assert [(r['projectId'],r['version'],r['id']) for r in found['uses']]==[('P','v001','a'),('P-COPY',None,'a')]
    assert len(lookup('P')['uses'])==1
    video.write_bytes(b'different')
    assert lookup('P')['uses']==[] and lookup('P')['unverified']==[dict(projectId='P',version='v001')]


def test_audio_thumbnail_bad_preview_and_tag_limits(project):
    import subprocess
    p = project
    wav = subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i','sine=duration=1','-f','wav','-'])
    item = edit.upload(p.parent.parent,p.name,'音效.wav',wav,tags='声音')
    assert item['seconds']==pytest.approx(1) and not item['previewError']
    assert (p.parent.parent/item['thumbnail']).read_bytes().startswith(b'\xff\xd8')
    broken = edit.upload(p.parent.parent,p.name,'损坏.mp4',b'bad')
    assert broken['previewError'] and not broken['thumbnail'] and not broken['seconds']
    before = (p/'assets/assets.json').read_bytes()
    with pytest.raises(edit.Error,match='标签'):
        edit.upload(p.parent.parent,p.name,'音效.wav',wav,tags=','.join(map(str,range(21))))
    assert before==(p/'assets/assets.json').read_bytes()


def test_usage_shared_catalog_font(project):
    p = project
    root = p.parent.parent
    font = root/'media/fonts/sample.ttf'
    font.parent.mkdir(parents=True)
    font.write_bytes(b'font fixture')
    edit.write(root/'media/catalog.json',dict(assets=[dict(assetId='FONT-1',file='media/fonts/sample.ttf')]))
    op = title()
    op['clip']['fontSrc']='media/fonts/sample.ttf'
    change(p,0,op)
    assert request(p,'assets')['assets'][0]['assetId']=='FONT-1'
    use, = request(p,'usage',assetId='FONT-1')['uses']
    assert (use['projectId'],use['id'],use['track'],use['frame'],use['end'])==('P','a','title',0,90)


def test_preview_key_changes_only_with_window_inputs(project):
    p = project
    t = change(p,0,title())
    def key():
        return edit_render.preview_key(p,edit_render.preview_window(t,0,30),0,30,{'render':'one'})
    first = key()
    t = change(p,1,dict(op='add',clip=dict(id='later',track='title',kind='text',start=90,duration=60,text='later')))
    assert key()==first
    t = change(p,2,dict(op='rangeVisual',id='a',start=45,end=60,values={'opacity':0.3}))
    assert key()==first
    t = change(p,3,dict(op='rangeVisual',id='a',start=15,end=20,values={'opacity':0.5}))
    assert key()!=first
    current = key()
    t['clips'][0]['keyframes']['x'][1]['value']=50
    assert key()!=current
    assert key()!=edit_render.preview_key(p,edit_render.preview_window(t,0,30),0,30,{'render':'two'})


def test_cancel_may_not_interrupt_publication(project):
    jobs = workbench_api.JobManager(project.parent.parent)
    job = jobs.store.add(dict(id='JOB-000000-abc123',action='edit_render',projectId='P',status='running'))
    gate = jobs.store.dir/(job['id']+'.publish')
    gate.write_text('publishing')
    with pytest.raises(edit.Error,match='登记'):
        jobs.cancel_job(job['id'])
    assert jobs.get_job(job['id'])['status']=='running'
    assert not jobs.get_job(job['id']).get('cancelRequested')
    jobs.store.close()


def test_cancel_before_encoder_start(project):
    gate = project.parent.parent/'early.publish'
    gate.write_text('cancelled')
    with pytest.raises(edit.Error, match='取消'):
        edit_render.run(project,'render',0,0,1,publish_gate=gate)
    assert not list((project/'exports').glob('*'))


def test_preview_receipt_wrong_key(project):
    key = 'b'*64
    path = project/'previews'/('edit-1-0-30-'+'a'*64+'.mp4')
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(b'other preview')
    receipt = project/'edit/cache/preview.json'
    edit.write(receipt,dict(path=path.relative_to(project).as_posix(),sha256=edit.file_sha256(path)))
    assert edit_render.cached_preview(project,receipt,key) is None
