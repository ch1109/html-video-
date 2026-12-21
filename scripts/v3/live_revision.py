"""Exercise handoff and scoped claiming on an isolated, genuinely rerendered film."""
import concurrent.futures
import hashlib
import math
from pathlib import Path
import subprocess
import tempfile
import time
from session import Q, ROOT, save, load
from bench import build
from tools import ops_registry as reg, workbench_api as api, workbench_feedback as fb, shot_cache
from tools._fingerprint import file_sha256


def check():
    with tempfile.TemporaryDirectory(dir=Q) as tmp, (Q / 'live-revision.log').open('w') as log:
        root = Path(tmp).resolve()
        pid = 'SCREENING'
        project = root / 'projects' / pid
        (project / 'exports').mkdir(parents=True)
        cfg = dict(projectId=pid, title='远岸', status='awaiting_review', engine='html-director',
                   delivery=dict(width=960,height=540,fps=30,audio='none'),exports=[])
        save(project / 'project.json', cfg)
        shots = [dict(shotId=f'S00{i+1}',startFrame=45*i,endFrameExclusive=45*(i+1)) for i in range(3)]
        save(project/'plan/storyboard.json', dict(fps=30, scenes=[dict(sceneId='SC01',shots=shots)]))
        ctx = reg.Ctx(root=root,caller='test')
        def call(op, **kw):
            return reg.call(op, dict(projectId=pid, **kw), ctx)['result']
        def render(version, word):
            build(project, word)
            path = project / 'exports' / (version+'.mp4')
            info = shot_cache.encode(project, cfg, path, log)
            assert info and info['frames'] == 135
            subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',path,'-f','null','-'],check=True)
            cfg['exports'].append(dict(version=version, path=str(path.relative_to(project)), sha256=file_sha256(path)))
            save(project/'project.json', cfg)
            return info
        first = render('v001', '潮')
        draft = []
        for t, comment, preserve in [(0.45, '保留开头的文字', True), (2.05, '把潮换成汐', False), (3.75, '结尾也保留', True)]:
            entry = api.add_feedback(root, pid, dict(timeSec=t, fps=30, exportVersion='v001', draft=True,
                                     comment=comment, preserve=preserve,
                                     point=dict(x=.50,y=.5,box=dict(left=.32,top=.28,width=.36,height=.44))))['item']
            draft.append(entry)
        assert not call('feedback.inbox')['projects']
        before_submit = fb.load(project)
        with concurrent.futures.ThreadPoolExecutor() as executor:
            future = executor.submit(call, 'feedback.claim', waitSec=8)
            assert not concurrent.futures.wait([future], timeout=.2).done
            api.submit_drafts(root, pid, dict(drafts=before_submit))
            acquired = future.result(timeout=10)
        notes = acquired['claimed']
        assert len(notes) == 3 and not acquired['review']
        assert not call('feedback.claim')['claimed']
        revised = render('v002', '汐')
        assert revised['rendered'] == [2] and revised['reused'] == [1,3]
        for row in notes:
            call('feedback.mark', feedbackId=row['id'],status='fixed', version='v002',
                 note='保留原画面。' if row.get('preserve') else '中间的字改为汐。')
        done = fb.load(project)
        assert all(row['status']=='fixed' and row['fixedIn']=='v002' for row in done)
        areas = [row['areaReview'] for row in done if row.get('preserve')]
        assert len(areas)==2 and all(a['state']=='similar' for a in areas), areas
        assert cfg['exports'][0]['sha256'] != cfg['exports'][1]['sha256']
        for e in cfg['exports']:
            assert e['sha256'] == file_sha256(project/e['path'])
        # Same submitted batch, isolated legacy acquisition, no duplicate production notes.
        old = root / 'projects' / 'MANUAL'
        old.mkdir()
        save(old / 'project.json', dict(cfg,projectId=old.name,exports=cfg['exports'][:1]))
        baseline = [dict(row, draft=False) for row in before_submit]
        fb.save(old, baseline)
        for row in baseline:
            reg.call('feedback.mark',dict(projectId=old.name,feedbackId=row['id'],status='in_progress'),ctx)
        assert [r['id'] for r in fb.load(old) if r['status']=='in_progress'] == [r['id'] for r in notes]
        save(Q/'live-revision.json',dict(sandbox=True,submitted=3,individualCalls=len(baseline),batchCalls=1,
             initial=first,revision=revised,versions=cfg['exports'],areas=areas,finalStatus='fixed',userApproved=False))
        print('live revision', len(notes), revised['rendered'], areas)


if __name__=='__main__':
    check()
