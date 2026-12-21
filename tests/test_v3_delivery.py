import json
import pytest
from tools import tasks,workbench_api as api

def test_redelivery_keeps_original_and_refuses_same_cut(tmp_path,monkeypatch):
    t=api.create_task_api(tmp_path,{'title':'重交'})
    pid='A';p=tmp_path/'projects'/pid;p.mkdir(parents=True)
    (p/'project.json').write_text(json.dumps({'status':'awaiting_review','exports':[{'version':'v001'},{'version':'v002'}]}))
    tasks.transition(tmp_path,t['id'],'in_progress',by='agent',projectId=pid)
    tasks.transition(tmp_path,t['id'],'delivered',by='agent',deliveredVersion='v001',note='初剪')
    monkeypatch.setattr(api,'review_map_api',lambda *args:dict(version='v002',projectStatus='awaiting_review',verdict='pass',timelineMatched=True,warnings=[],attention=[],errors=[]))
    task=tasks.deliver(tmp_path,t['id'],version='v002',note='返修')
    assert [h['version'] for h in task['history'] if h.get('version')]==['v001','v002']
    with pytest.raises(tasks.TaskError):tasks.deliver(tmp_path,t['id'],version='v002',note='重复')
    assert tasks.accept_for_project(tmp_path,pid,'v002')==[t['id']]
    with pytest.raises(tasks.TaskError):tasks.deliver(tmp_path,t['id'],version='v002',note='不得回退')
