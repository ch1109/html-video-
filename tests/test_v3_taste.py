import json
from tools import workbench_feedback as fb, taste,brief

def test_verified_lessons_are_project_or_style_bound(tmp_path):
    for name,style in [('A','COL'),('B','COL'),('C','BLACK')]:
        p=tmp_path/'projects'/name;p.mkdir(parents=True);(p/'project.json').write_text(json.dumps(dict(projectId=name,styleRef=style,exports=[dict(version='v001'),dict(version='v002')])))
    it=dict(id='1',status='verified',exportVersion='v001',fixedIn='v002',comment='多给一拍',attribution='style-spec',history=[dict(to='fixed',note='延长了半秒',version='v002')])
    fb.save(tmp_path/'projects/A',[it,dict(it,id='2',draft=True),dict(it,id='3',author='agent'),dict(it,id='4',status='open'),dict(it,id='5',attribution='local-project')]);assert len(taste.lessons(tmp_path,'A')[1])==2
    assert [e['id'] for e in taste.lessons(tmp_path,'B')[1]]==['1']
    assert not taste.lessons(tmp_path,'C')[1] and not taste.lessons(tmp_path,None)[1]
    assert '延长了半秒' in '\n'.join(brief.sec_taste(tmp_path,[],'B'))
    assert '多给一拍' not in '\n'.join(brief.sec_taste(tmp_path,[],'C'))

def test_edits_keep_scope_and_inactive_state(tmp_path):
    r=dict(projectId='A',scope='project',target='A',id='pref',category='节奏',note='慢一点',direction='keep',active=False,version='v001',timeSec=2)
    p=tmp_path/'.workbench/preferences.json';p.parent.mkdir();p.write_text(json.dumps([r]))
    data=taste.change(tmp_path,dict(revision=taste.load(tmp_path)['revision'],action='edit',id='pref',note='停一秒',scope='global'))['items'][0]
    assert data['scope']=='project' and not data['active'] and data['note']=='停一秒'
