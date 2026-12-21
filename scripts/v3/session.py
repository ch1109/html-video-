"""Reproducible local production measurements. Run from the repository root."""
import datetime, hashlib, json, pathlib, subprocess, sys, time, os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
os.chdir(ROOT)
if str(ROOT) not in sys.path:sys.path.insert(0,str(ROOT))
Q=Path('quality/v3')
def save(path,data):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(path.suffix+'.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n');tmp.replace(path)
def load(p):return json.loads(Path(p).read_text())
def record(k,**kw):
    with (Q/'events.jsonl').open('a') as f:f.write(json.dumps(dict(at=datetime.datetime.now().astimezone().isoformat(timespec='milliseconds'),step=k,**kw),ensure_ascii=False)+'\n')
def measured(k,cmd,*,check=True):
    t=time.perf_counter();r=subprocess.run(list(map(str,cmd)),capture_output=True,text=True);elapsed=round(time.perf_counter()-t,3)
    dst=Q/(k+'.log');dst.write_text(r.stdout+'\n'+r.stderr);record(k,seconds=elapsed,code=r.returncode,log=str(dst),command=list(map(str,cmd[:6])))
    print(k,r.returncode,elapsed,flush=True)
    if r.returncode and check:raise RuntimeError((r.stdout+r.stderr)[-1600:])
    return r

def op(k,name,**params):
    r=measured(k,[sys.executable,'tools/ops.py','call',name,'--json',json.dumps(params,ensure_ascii=False)])
    d=json.loads(r.stdout)
    if d.get('status')!='pass' and not (name in ('project.review_map','project.evidence','project.cite') and d.get('status')=='needs-review'):raise ValueError(str(d)[:700])
    return d['metrics']['result']
def create(key,title,brief,dur,voice='none',aspect='16:9'):
    path=Q/(key+'.json')
    if path.exists():return load(path)
    data=op(key+'-create','task.create',title=title,brief=brief,purpose='原创制作与审片实测 · 待作者看片',aspect=aspect,targetSec=dur,voice=voice,claim=True)
    task=data.get('task',data);print('task',str(task)[:600]);save(path,task);return task
if __name__=='__main__':
    t=create('tide','潮汐来信','无人海湾，日轮从岛后升起。远方驶来一只折纸船，海鸟掠过，纸船沿金色晨光漂向右岸。无声一镜到底。',18)
    print((Path('projects')/t['projectId']/'project.json').read_text()[:1300])
