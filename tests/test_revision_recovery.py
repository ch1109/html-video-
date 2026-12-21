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
