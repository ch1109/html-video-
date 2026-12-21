import pytest
from tools import ops_registry as reg, workbench_feedback as fb, workbench_api as api


def test_real_submit_scope_reopen(tmp_path):
    ctx = reg.Ctx(root=tmp_path, caller='test', scope_project='P1')
    for pid in ('P1', 'P2'):
        proj = tmp_path / 'projects' / pid
        (proj / 'review').mkdir(parents=True)
        (proj / 'project.json').write_text('{"exports":[{"version":"v002"}]}')
        fb.save(proj, [{'id':'FB-001', 'status':'open', 'exportVersion':'v001', 'draft':True},
                       {'id':'FB-002', 'status':'open', 'author':'agent'},
                       {'id':'FB-003', 'status':'in_progress'}])
    def inbox():
        return reg.call('feedback.inbox', {}, ctx)['result']['projects']
    assert not inbox()
    for pid in ('P1','P2'):
        api.submit_drafts(tmp_path,pid,{'drafts':[api.list_feedback(tmp_path,pid)[0]]})
    group, = inbox()
    assert group['handoff'] == {'projectId':'P1','ids':'FB-001'}
    assert group['checkVersion'] == ['FB-001']
    with pytest.raises(reg.OpError, match='只允许操作项目'):
        reg.call('feedback.inbox', {'projectId':'P2'}, ctx)
    proj = tmp_path / 'projects/P1'
    items = fb.load(proj)
    fb.transition(items[0], 'in_progress', by='agent')
    fb.save(proj,items)
    assert not inbox()
    fb.transition(items[0], 'fixed', by='agent', version='v002')
    fb.transition(items[0], 'reopened', by='user', note='再慢一点')
    fb.save(proj,items)
    assert inbox()[0]['items'][0]['history'][-1]['note'] == '再慢一点'
