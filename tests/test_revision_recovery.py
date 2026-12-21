"""Recovery crosses sessions and must not lose edits or apply a stale fix."""
import json
import pytest
from tools import ops_registry as ops, workbench_api as api, workbench_feedback as fb


@pytest.fixture
def workspace(tmp_path):
    project = tmp_path / 'projects' / 'film'
    project.mkdir(parents=True)
    ctx = ops.Ctx(caller='test', root=tmp_path, scope_project='film')

    def export(n):
        from tools._fingerprint import file_sha256
        cfg = {'exports': []}
        for i in range(1, n + 1):
            path = project / f'v{i:03d}.mp4'
            if not path.exists():
                path.write_bytes(f'film {i}'.encode())
            cfg['exports'].append(dict(version=path.stem, path=path.name, sha256=file_sha256(path)))
        (project / 'project.json').write_text(json.dumps(cfg))

    def call(name, **params):
        return ops.call('feedback.' + name, {'projectId': 'film', **params}, ctx)['result']

    export(1)
    fb.save(project, [dict(id=str(i), status='open', comment='修改' + str(i), exportVersion='v001', timeSec=i) for i in (1, 2)]
            + [dict(id='3', draft=True, comment='私有草稿', exportVersion='v001', timeSec=3),
               dict(id='4', author='agent', comment='自查', exportVersion='v001', timeSec=4),
               dict(id='5', comment='旧版', exportVersion='v000', timeSec=5)])
    return project, export, call


def test_resume_and_atomic_complete(workspace):
    project, export, call = workspace
    before = fb.feedback_path(project).read_bytes()
    session = call('resume')
    assert fb.feedback_path(project).read_bytes() == before
    assert session['claimArgs']['ids'] == ['1', '2']
    assert [r['id'] for r in session['review']] == ['5']
    assert not any(x in str(session) for x in ['自查', '私有草稿'])
    with pytest.raises(ops.OpError) as err:
        call('resume', projectId='other')
    assert err.value.code == 'SCOPE_DENIED'
    batch = call('claim', **session['claimArgs'])
    token = batch['claimId']
    fixes = [dict(feedbackId=str(i), note='已改' + str(i)) for i in (1, 2)]
    with pytest.raises(ops.OpError, match='导出新片'):
        call('complete', version='v001', claimId=token, fixes=fixes)
    export(2)
    fresh = call('resume')
    assert {row['claimId'] for row in fresh['working']} == {token}
    assert fresh['version'] == 'v002' and fresh['working'][0]['baseVersion'] == 'v001'
    with pytest.raises(ops.OpError):
        call('complete', version='v002', claimId=token, fixes=fixes + [dict(feedbackId='3', note='误报')])
    assert len(call('resume')['working']) == 2
    result = call('complete', version='v002', claimId=token, fixes=fixes)
    assert result['fixed'] == ['1', '2'] and not result['alreadyFixed']
    after = fb.feedback_path(project).read_bytes()
    assert call('complete', version='v002', claimId=token, fixes=fixes)['alreadyFixed'] == ['1','2']
    assert fb.feedback_path(project).read_bytes() == after
    assert len(call('resume')['waitingForUser']) == 2
    assert api.workbench_revisions.fix_rounds(project)[0]['feedbackIds'] == ['1', '2']


def test_reclaim_and_reopened_version(workspace, tmp_path):
    project, export, call = workspace
    token = call('claim', ids=['1'])['claimId']
    export(2)
    call('complete', claimId=token, version='v002', fixes=[dict(feedbackId='1', note='延长镜头')])
    api.update_feedback(tmp_path, 'film', '1', dict(status='reopened', note='再慢一拍'))
    old = call('claim')['claimed'][0]
    assert call('resume')['working'][0]['returnNote'] == '再慢一拍'
    api.update_feedback(tmp_path, 'film', '1', dict(expected=old, takeBack=True))
    assert call('resume')['ready'][0]['baseVersion'] == 'v002'
    new = call('claim')['claimId']
    assert new != old['revisionId']
    with pytest.raises(api.WorkbenchError):
        api.update_feedback(tmp_path, 'film', '1', dict(expected=old, takeBack=True))
    export(3)
    fixes = [dict(feedbackId='1', note='加长半秒')]
    with pytest.raises(ops.OpError):
        call('complete', version='v003', claimId=old['revisionId'], fixes=fixes)
    with pytest.raises(ops.OpError):
        call('mark', feedbackId='1', version='v003', status='fixed', note='过期操作')
    assert call('complete', version='v003', claimId=new, fixes=fixes)['fixed'] == ['1']


def test_two_windows_cannot_erase_an_edit_or_sent_note(workspace, tmp_path):
    project, export, call = workspace
    initial = fb.load(project)[2]
    edited = api.update_feedback(tmp_path, 'film','3', dict(expected=initial,editDraft=True,comment='新说明'))['item']
    for patch in [dict(editDraft=True,comment='旧的'),dict(discardDraft=True)]:
        with pytest.raises(api.WorkbenchError) as err:
            api.update_feedback(tmp_path, 'film','3',dict(expected=initial, **patch))
        assert err.value.status == 409
    assert fb.load(project)[2]['comment']=='新说明'
    api.submit_drafts(tmp_path, 'film', {'drafts':[edited]})
    with pytest.raises(api.WorkbenchError):
        api.update_feedback(tmp_path, 'film','3',dict(expected=edited,discardDraft=True))
    assert len(call('resume')['ready']) == 3


def test_take_back_during_region_comparison(workspace, tmp_path, monkeypatch):
    from tools import protected_area
    project, export, call = workspace
    rows = fb.load(project)
    rows[0]['preserve'] = True
    fb.save(project, rows)
    batch = call('claim')
    export(2)
    def reclaim(*args):
        api.update_feedback(tmp_path, 'film','2',dict(takeBack=True,expected=batch['claimed'][1]))
        return dict(state='similar')
    monkeypatch.setattr(protected_area, 'compare', reclaim)
    with pytest.raises(ops.OpError):
        call('complete',claimId=batch['claimId'],version='v002',fixes=[dict(feedbackId=k,note='已核对') for k in ['1','2']])
    assert [it['status'] for it in fb.load(project)[:2]] == ['in_progress','open']


def test_use_same_canonical_workspace_for_read_and_claim(workspace, tmp_path):
    project, _, call = workspace
    alias = tmp_path / 'workspace-link'
    alias.symlink_to(tmp_path, target_is_directory=True)
    ctx = ops.Ctx(caller='test', root=alias, scope_project='film')
    def local(name, **kw):
        return ops.call('feedback.'+name, {'projectId':'film',**kw}, ctx)['result']
    assert local('inbox')['projects'][0]['projectId'] == 'film'
    assert len(local('claim', **local('resume')['claimArgs'])['claimed']) == 2
    assert len(call('resume')['working']) == 2


def test_changed_export_and_wrong_generation_retain_claims(workspace):
    project, export, call = workspace
    batch = call('claim')
    export(2)
    captured = fb.feedback_path(project).read_bytes()
    fixes = [dict(feedbackId='1',note='已改')]
    with pytest.raises(ops.OpError) as ex:
        call('complete', claimId=batch['claimId'], version='v001', fixes=fixes)
    assert ex.value.code == 'STALE_VERSION'
    (project / 'v002.mp4').write_bytes(b'changed')
    with pytest.raises(ops.OpError) as ex:
        call('complete', claimId=batch['claimId'], version='v002', fixes=fixes)
    assert ex.value.code == 'EXPORT_CHANGED'
    assert fb.feedback_path(project).read_bytes() == captured


@pytest.fixture
def annotated(workspace):
    from tools import edit, edit_media
    p, _, call = workspace
    cfg = json.loads((p / 'project.json').read_text())
    cfg['exports'][0]['render'] = dict(editRevision=1, engine='remotion-edit')
    (p / 'project.json').write_text(json.dumps(cfg))
    def clip(key, **kw):
        return dict(dict(id=key, kind='shape', track='overlay', start=0, duration=60,
                         width=100, height=100, offset=0), **kw)
    timeline = dict(revision=1, history=[], undo=[], redo=[], width=1000, height=500, fps=30,
                    duration=60, background='#000000', tracks=[dict(id=k, name=k) for k in edit_media.TRACKS],
                    clips=[clip('left', x=-300, locked=True), clip('right', x=300),
                           clip('edge', start=30, duration=30, x=-300),
                           clip('moving', keyframes={'x': [dict(frame=0, value=0), dict(frame=59, value=-300)]}),
                           clip('voice', track='voice', kind='audio', src='projects/film/assets/voice.wav')])
    edit.write(p / 'edit/timeline.json', timeline)
    scope = dict(revision=1, scope=dict(start=20, end=35))
    edit.write(p / 'edit/ai-scope.json', scope)
    rows = fb.load(p)
    rows[0].update(range='range', timeSec=0.5, endSec=1, preserve=True,
                   point=dict(x=0.2, y=0.5, box=dict(left=0.18, top=0.45, width=0.04, height=0.1)))
    rows[1].update(timeSec=1, frame=30)
    rows.append(dict(id='6', status='verified', preserve=True, comment='保留全片', range='all', exportVersion='v001'))
    fb.save(p, rows)
    return p, call, scope


def test_box_scope_and_resume(annotated):
    p, call, scope = annotated
    before = {f: f.read_bytes() for f in p.rglob('*') if f.is_file()}
    session = call('resume')
    assert session['editing']['revision'] == 1 and session['editing']['aiScope'] == scope
    card = session['ready'][0]
    location = card['editing']
    assert location['interval'] == dict(start=15, end=30)
    assert location['scopeOverlap'] == dict(start=20, end=30)
    assert location['clipIds'] == ['left'] and location['lockedIds'] == ['left']
    assert location['uncertainIds'] == ['moving']
    assert session['ready'][1]['editing']['interval'] == dict(start=30, end=31)
    assert 'edge' in session['ready'][1]['editing']['clipIds']
    assert session['review'][0]['editing']['state'] == 'unmapped'
    assert {r['id'] for r in session['preserve']} == {'1','6'}
    assert {f: f.read_bytes() for f in p.rglob('*') if f.is_file()} == before
    batch = call('claim', ids=['1'])
    assert batch['references'][0]['editing'] == location
    fresh = call('resume')
    assert fresh['working'][0]['claimId'] == batch['claimId']
    assert fresh['working'][0]['point'] == card['point'] and fresh['working'][0]['preserve']
    assert fresh['working'][0]['editing'] == location and fresh['editing'] == session['editing']


def test_stale_and_missing_mapping(annotated):
    from tools import edit
    p, call, _ = annotated
    t = edit.get(p)
    edit.write(p / 'edit/history/1.json', edit.snapshot(t))
    t['revision'] = 2
    t['clips'][0]['x'] = 300
    edit.write(p / 'edit/timeline.json', t)
    session = call('resume')
    assert session['editing']['scopeState'] == 'stale'
    mapped = session['ready'][0]['editing']
    assert mapped['state'] == 'historical' and mapped['clipIds'] == ['left']
    assert mapped['scopeOverlap'] is None
    (p / 'edit/history/1.json').unlink()
    assert call('resume')['ready'][0]['editing']['state'] == 'unmapped'
    (p / 'edit/timeline.json').unlink()
    assert call('resume')['editing'] is None
    assert not (p / 'edit/timeline.json').exists()


def test_resume_in_new_process_with_scope_change(annotated):
    import subprocess
    import sys
    from tools import edit
    p, call, scope = annotated
    claimed = call('claim', ids=['1'])
    script = '''from tools import ops_registry as ops
from pathlib import Path
import json, sys
ctx = ops.Ctx(root=Path(sys.argv[1]), levels=('read',), scope_project='film')
print(json.dumps(ops.call('feedback.resume', {'projectId':'film'}, ctx)['result']))'''
    def fresh():
        return json.loads(subprocess.check_output([sys.executable, '-c', script, str(p.parent.parent)]))
    data = fresh()
    assert data['working'][0]['claimId'] == claimed['claimId']
    assert data['editing']['aiScope'] == scope and data['preserve'] == claimed['preserve']
    edit.dispatch(p.parent.parent, 'film', 'scope', dict(revision=1, expectedScope=scope, clear=True), human=True)
    latest = fresh()
    assert latest['editing']['scopeState'] == 'unbound'
    assert latest['working'][0]['editing']['scopeOverlap'] is None
    assert latest['working'][0]['point'] == data['working'][0]['point']


def test_rotated_point_hidden_track_and_readonly(annotated):
    from tools import edit
    p, call, _ = annotated
    t = edit.get(p)
    t['clips'][0].update(width=200, height=20, rotation=90)
    t['clips'][1].update(track='title', x=-300, width=200, height=200)
    edit.index(t['tracks'])['title']['hidden'] = True
    edit.write(p / 'edit/timeline.json', t)
    rows = fb.load(p)
    for r in rows:
        if r['id'] in ('1', '2'):
            r['point'] = dict(x=0.2 if r['id']=='1' else 0.25, y=0.65)
        if r['id'] in ('3','4'):
            r['preserve'] = True
    fb.save(p, rows)
    cfg = json.loads((p / 'project.json').read_text())
    edit.write(p / 'project.json', dict(cfg, archived=True))
    result = call('resume')
    assert result['editing']['readonly']
    a, b = result['ready']
    assert a['editing']['clipIds'] == ['left'] and a['editing']['scopeOverlap'] is None
    assert 'left' not in b['editing']['clipIds']
    assert {r['id'] for r in result['preserve']} == {'1','6'}
    assert next(r for r in result['preserve'] if r['id']=='6')['editing']['interval'] == dict(start=0,end=60)


def test_transition_and_invalid_scope(annotated):
    from tools import edit
    p, call, _ = annotated
    t = edit.get(p)
    t['clips'][0]['duration'] = 30
    t['clips'][2].update(previous='left', transition='left', transitionFrames=6)
    edit.write(p / 'edit/timeline.json', t)
    mapped = call('resume')['ready'][1]['editing']
    assert 'left' in mapped['uncertainIds'] and 'left' in mapped['lockedIds']
    edit.write(p / 'edit/ai-scope.json', dict(revision=1, scope=dict(start=3,end=90)))
    result = call('resume')
    assert result['editing']['scopeState'] == 'invalid'
    assert all(r['editing']['scopeOverlap'] is None for r in result['ready'])
    assert len(result['preserve']) == 2
