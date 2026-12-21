from session import *
from concurrent.futures import ThreadPoolExecutor
keys=['tide','pulse','iris','swarm','ledger','route']
def strip(key):
    if not (Q/(key+'.json')).exists():return
    t=load(Q/(key+'.json'));p=Path('projects')/t['projectId'];cfg=load(p/'project.json');exports=cfg.get('exports',[])
    if not exports:return
    x=exports[-1];src=p/x['path'];out=Q/(key+'-strip.jpg');duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src],text=True))
    vf=f'fps=5/{duration},scale=336:190:force_original_aspect_ratio=decrease,pad=336:190:(ow-iw)/2:(oh-ih)/2,tile=5x1:padding=3:margin=2'
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i',src,'-vf',vf,'-frames:v','1','-q:v','2',out],check=True);return out
with ThreadPoolExecutor(2) as pool:images=list(filter(None,pool.map(strip,keys)))
args=['ffmpeg','-y','-v','error']
for f in images:args+=['-i',str(f)]
if len(images)>1:subprocess.run(args+['-filter_complex','vstack='+str(len(images)),'-frames:v','1','-q:v','2',str(Q/'current.jpg')],check=True)
