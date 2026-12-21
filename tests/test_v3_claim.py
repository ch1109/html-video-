from concurrent.futures import ThreadPoolExecutor
from tools import workbench_feedback as fb, workbench_api as api, ops_registry as reg
import json

def test_two_producers_and_stale_versions(tmp_path):
    p=tmp_path/'projects/A';(p/'review').mkdir(parents=True)
    (p/'project.json').write_text(json.dumps({'exports':[{'version':'v001'},{'version':'v002'}]}))
    rows=[dict(id=str(i),status='open',exportVersion='v002',draft=True) for i in range(5)]
    rows[1].update(exportVersion='v001',draft=False);rows[2].update(author='agent',draft=False);rows[3].update(draft=False,exportVersion=None)
    fb.save(p,rows)
    def take(wait=0):return reg.call('feedback.claim',{'projectId':'A','waitSec':wait},reg.Ctx(caller='test',root=tmp_path))['result']
    assert {it['id'] for it in take()['review']}=={'1','3'}
    api.submit_drafts(tmp_path,'A',{'drafts':[fb.load(p)[0]]})
    with ThreadPoolExecutor(2) as ex:
        both=list(ex.map(take,[0,0]))
    assert [i['id'] for group in both for i in group['claimed']]==['0']
    assert [x['status'] for x in fb.load(p)]==['in_progress','open','open','open','open']
    assert fb.load(p)[-1]['draft']

def test_live_submission_after_wait_begins(tmp_path):
    p=tmp_path/'projects/A';(p/'review').mkdir(parents=True);(p/'project.json').write_text('{"exports":[{"version":"v002"}]}')
    fb.save(p,[dict(id='1',draft=True,status='open',exportVersion='v002')]);ctx=reg.Ctx(caller='test',root=tmp_path)
    with ThreadPoolExecutor() as pool:
        result=pool.submit(reg.call,'feedback.claim',{'projectId':'A','waitSec':3},ctx)
        api.submit_drafts(tmp_path,'A',{'drafts':fb.load(p)})
        assert result.result(timeout=5)['result']['claimed'][0]['status']=='in_progress'


def test_protect_area_compares_crop_and_full_frame(tmp_path):
    from tools.protected_area import compare
    import subprocess
    (tmp_path/'project.json').write_text(json.dumps(dict(exports=[dict(version='v001',path='a.mp4'),dict(version='v002',path='b.mp4')])))
    for path,color in [('a','black'),('b','white')]:
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=black:s=320x180:d=1','-vf',f'drawbox=x=0:y=0:w=140:h=180:c={color}:t=fill',str(tmp_path/(path+'.mp4'))],check=True)
    item=dict(preserve=True,exportVersion='v001',timeSec=.1,point={'box':dict(left=.55,width=.3,top=.15,height=.55)})
    assert compare(tmp_path,item,'v002')['state']=='similar'
    item['point']['box']['left']=.01
    assert compare(tmp_path,item,'v002')['state']=='review'
    assert compare(tmp_path,item,'v003')['state']=='unknown'


def test_wait_ignores_unselected_and_old_cuts_until_submission(tmp_path):
    from tools import revision_inbox
    p = tmp_path / 'projects' / 'A'
    (p / 'review').mkdir(parents=True)
    (p / 'project.json').write_text('{"exports":[{"version":"v001"},{"version":"v002"}]}')
    entries = [dict(id='old', status='open', exportVersion='v001'),
               dict(id='other', status='open', exportVersion='v002'),
               dict(id='mine', status='open', exportVersion='v002', draft=True)]
    for entry in entries:
        entry.update(createdAt='2026-12-16T11:10:00', updatedAt='2026-12-16T11:10:00', history=[])
    fb.save(p, entries)
    with ThreadPoolExecutor() as pool:
        pending = pool.submit(revision_inbox.claim, tmp_path, 'A', 3, ids=['old', 'mine'])
        import concurrent.futures
        assert not concurrent.futures.wait([pending], timeout=0.15).done
        api.submit_drafts(tmp_path, 'A', {'drafts': [next(it for it in fb.load(p) if it['id'] == 'mine')]})
        result = pending.result(timeout=4)
    assert [i['id'] for i in result['review']] == ['old']
    assert [i['id'] for i in result['claimed']] == ['mine']
    assert fb.load(p)[1]['status'] == 'open'


def test_reopened_uses_returned_version_for_inbox_and_claim(tmp_path):
    from tools import revision_inbox
    p = tmp_path / 'projects' / 'A'
    (p / 'review').mkdir(parents=True)
    (p / 'project.json').write_text('{"exports":[{"version":"v001"},{"version":"v002"}]}')
    fb.save(p, [dict(id='x', status='reopened', exportVersion='v001',
                     history=[{'to': 'fixed', 'version': 'v002'}, {'to': 'reopened', 'note': '多停一秒'}])])
    assert revision_inbox.read(tmp_path, 'A')['projects'][0]['checkVersion'] == []
    assert revision_inbox.claim(tmp_path, 'A')['claimed'][0]['id'] == 'x'
