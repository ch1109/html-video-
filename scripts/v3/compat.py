from session import *
from tools import project_meta,workbench_api as api,studio
from tools._fingerprint import file_sha256
import tempfile,shutil,traceback
from concurrent.futures import ThreadPoolExecutor
assert (Q/'pass-6.json').is_file()
ids=[x[0] for x in load(Q/'baseline.json')['projects']]
ids+=sorted(x.name for x in Path('projects').iterdir() if x.is_dir() and not (x/'project.json').exists() and (x/'output_video.html').is_file())

def audit(pid):
    p=Path('projects')/pid;cfg=project_meta.load_cfg(p);data={'project':pid,'inferred':not (p/'project.json').exists(),'engine':cfg.get('engine','hyperframes'),'issues':[]};records=cfg.get('exports') or project_meta.scanned_exports(p)
    try:
        detail=api.get_project_detail(ROOT,pid);data['opened']=True;data['readableExports']=len(detail.get('exports') or [])
    except Exception as e:data.update(opened=False,error=str(e))
    data['exports']=len(records);data['hashed']=0;data['probe']=0
    for e in records:
        src=p/e['path']
        if not src.is_file():data['issues'].append(str(src)+' missing');continue
        if e.get('sha256'):
            if file_sha256(src)!=e['sha256']:data['issues'].append(str(src)+' digest mismatch')
            else:data['hashed']+=1
        result=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height','-of','json',src],capture_output=True,text=True)
        if result.returncode==0 and json.loads(result.stdout)['streams']:data['probe']+=1
        else:data['issues'].append(str(src)+' probe failed')
    return data
with ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(audit,ids))
save(Q/'legacy.json',rows);print('legacy',len(rows),sum(x['exports'] for x in rows),sum(x['hashed'] for x in rows),sum(x['probe'] for x in rows),[x for x in rows if x['issues'] or not x['opened']],flush=True)
# Exercise an old full project in isolation. Keep all original content and approval intact.
def oldcopy(pid):
    src=ROOT/'projects'/pid;rec=load(src/'project.json');before=file_sha256(src/'project.json')
    with tempfile.TemporaryDirectory(dir=Q) as td:
        base=Path(td).resolve();p=base/'projects'/pid;p.mkdir(parents=True)
        for name in ('inputs','assets','plan','style','composition','STYLE_PACK.md','tokens.css','output_video.html','project.json','timing.json'):
            f=src/name
            if f.is_dir():shutil.copytree(f,p/name,ignore=shutil.ignore_patterns('node_modules','.render-cache'))
            elif f.is_file():shutil.copy2(f,p/name)
        for folder in ('system','styles','tools','media','scenes','references'): (base/folder).symlink_to(ROOT/folder,target_is_directory=True)
        # Workbench clone strips approvals, revision history, outputs, and feedback.
        api.clone_project_api(base,pid,{'newProjectId':'QC-LEGACY','title':'历史工程兼容验证'})
        copy=base/'projects/QC-LEGACY';file=copy/'output_video.html';s=file.read_text();assert '<' in s
        file.write_text(s.replace('</body>','<div style="position:fixed;bottom:5%;left:5%;font:28px sans-serif;color:white;background:#282a2b99;padding:12px;z-index:2147483000">历史工程副本 · 试映</div></body>') if '</body>' in s else s+'<span>兼容测试</span>')
        r=studio.rebuild_project(copy,reason='历史工程隔离副本重导出',root=ROOT);state=load(copy/'project.json');save(Q/'legacy-clone.json',dict(source=pid,issues=r.issues,steps=r.metrics.get('executedSteps'),status=state['status'],exports=state['exports']))
        assert state['status']=='awaiting_review',str(r.issues)[:800]
        out=copy/state['exports'][-1]['path'];measured('legacy-decode',['ffmpeg','-v','error','-xerror','-i',out,'-f','null','-']);assert file_sha256(src/'project.json')==before
        measured('legacy-still',['ffmpeg','-nostdin','-y','-v','error','-ss','1','-i',out,'-frames:v','1','-vf','scale=640:-2',Q/'legacy.jpg'])
oldcopy('PROJECT-S3-VISUAL-16X9')
