from gallery import *
from tools._fingerprint import file_sha256
from tools import tasks
from concurrent.futures import ThreadPoolExecutor
import importlib
ctrl=load(Q/'control.json');assert ctrl['baseline']==ctrl['updated']
for key,*_ in films:
    p=artwork(key);cfg=load(p/'project.json');assert len(cfg['exports'])>=2 and cfg['status']=='awaiting_review',(key,cfg['status']);assert len({e['version'] for e in cfg['exports']})==len(cfg['exports']);assert all(e['sha256']==file_sha256(p/e['path']) for e in cfg['exports'])
proof=build();import sheets
measured('gallery-browser',['node','scripts/v3/screen.mjs'])
for i,(k,kind,_,change,notes) in enumerate(films):
    p=artwork(k);cfg=load(p/'project.json');tid=load(Q/(k+'.json'))['id'];task=tasks.get(ROOT,tid);version=cfg['exports'][-1]['version'];assert task['projectId']==p.name
    if task['status']=='in_progress':op(k+'-send','task.deliver',taskId=tid,version=version,note=change)
    elif task['status']=='delivered' and task['deliveredVersion']!=version:
        op(k+'-revision-note','task.note',taskId=tid,text=change)
    task=tasks.get(ROOT,tid);assert task['status']=='delivered';print(tid,version,task['deliveredVersion'])
    summary=load(Q/(k+'-evidence.json'))['summary'];assert summary['flaggedWithoutSource']==0,summary
    assert load(Q/proof[i])['frames']==sum(x['shots'][-1]['endFrameExclusive']-x['shots'][0]['startFrame'] for x in load(p/'plan/storyboard.json')['scenes'])
close(6,proof+['gallery-browser.log','control.json','films.json','index.html','06.md','listen.json'],'六个独立项目有初稿和改稿、全片解码、检查来源、相同输入重算、浏览器对照与待用户审片')
