"""Exercise human to agent handover on real media inside a disposable project."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import ops_registry as ops, workbench_api as api, workbench_feedback as feedback
from tools._fingerprint import file_sha256


def run():
    src = ROOT / 'projects/P-TASK-20261216-01'
    evidence = ROOT / 'quality/comfort'
    evidence.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        p = root / 'projects' / 'BAY'
        (p / 'exports').mkdir(parents=True)
        cfg = json.loads((src / 'project.json').read_text())
        cfg['projectId'] = p.name
        exports = cfg['exports']
        cfg['exports'] = []
        def expose(index):
            row = exports[index]
            shutil.copyfile(src / row['path'], p / row['path'])
            cfg['exports'].append(row)
            (p / 'project.json').write_text(json.dumps(cfg, ensure_ascii=False))
        def call(name, **params):
            # Each invocation has a fresh production context as it does across sessions.
            return ops.call('feedback.' + name, {'projectId':p.name, **params},
                            ops.Ctx(caller='test',root=root,scope_project=p.name))['result']
        expose(0)
        notes = ['开头海面亮斑再少一些', '请保留后半段船的运动']
        for i, note in enumerate(notes):
            api.add_feedback(root, p.name, dict(draft=True, comment=note, timeSec=(2,12)[i],
                exportVersion='v001', range='range', endSec=(4,16)[i], preserve=bool(i),
                point=dict(x=.5, y=.7, box=dict(left=.16,top=.52,width=.68,height=.35))))
        assert not call('resume')['ready']
        api.submit_drafts(root,p.name,{'drafts':feedback.load(p)})
        received = call('resume')
        claimed = call('claim', **received['claimArgs'])
        assert len(claimed['claimed']) == 2
        expose(1)
        session = call('resume')
        assert len(session['working'])==2 and session['version']=='v002'
        assert all(i['baseVersion']=='v001' for i in session['working'])
        args = dict(version='v002',claimId=session['working'][0]['claimId'],fixes=[
            dict(feedbackId=i['id'],note=('保留后半段运动。' if i.get('preserve') else '减少开头海面碎光。'))
            for i in session['working']])
        result = call('complete',**args)
        before = file_sha256(feedback.feedback_path(p))
        replay = call('complete',**args)
        assert len(result['fixed'])==2 and result['fixed']==replay['alreadyFixed']
        assert before==file_sha256(feedback.feedback_path(p))
        assert all(z['state']!='unknown' and len(z['samples'])==5 for z in result['areaReviews'].values())
        assert len(call('resume')['waitingForUser'])==2
        output = dict(projectCopy=True,first=exports[0]['sha256'],second=exports[1]['sha256'],
                      submitted=2,working=2,awaitingUser=2,repeatKeptHistory=True,areas=result['areaReviews'])
        (evidence/'handover.json').write_text(json.dumps(output, ensure_ascii=False, indent=2)+'\n')
        print('handover OK', output['areas'])


if __name__=='__main__':
    run()
