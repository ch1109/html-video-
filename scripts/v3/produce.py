from session import *
BASE=Path('scripts/v3')
def html(key,body=None):
    t=load(Q/(key+'.json'));p=Path('projects')/t['projectId'];source=(BASE/'canvas.html').read_text().replace('FILM_TITLE',t['title']).replace('// FILM_BODY',body or (BASE/(key+'.js')).read_text());(p/'output_video.html').write_text(source);return p

def setup(key,shots,body=None):
    task=load(Q/(key+'.json'));pid=task['projectId'];p=Path('projects')/pid
    if load(p/'project.json')['engine']!='html-director':op(key+'-engine','project.update_meta',projectId=pid,engine='html-director')
    cfg=load(p/'project.json');f=cfg['delivery']['fps'];scenes=[];n=0
    for i,(title,d) in enumerate(shots,1):
        last=n+round(d*f);scenes.append(dict(sceneId=f'SC{i:02}',title=title,intensity='medium',shots=[dict(shotId=f'S{i:03}',startFrame=n,endFrameExclusive=last,displayMode='motion',cues=[])]));n=last
    board=dict(fps=f,timingDriver=cfg['timingDriver'],audioOffsetFrames=0,scenes=scenes)
    op(key+'-board','project.save_storyboard',projectId=pid,storyboard=board)
    op(key+'-plan-note','task.note',taskId=task['id'],text='分镜已排好，准备试拍。')
    return html(key,body)

def studio(key,step,version='a',message=''):
    t=load(Q/(key+'.json'));cmd=[sys.executable,'tools/studio.py',step,'--project','projects/'+t['projectId']]
    if step=='render':cmd+=['--changes',message]
    r=measured(key+'-'+step+'-'+version,cmd,check=False)
    try:d=json.loads(r.stdout)
    except Exception:raise RuntimeError((r.stderr+r.stdout)[-900:])
    print(step,d.get('status'),str(d.get('issues'))[:760],flush=True)
    return d.get('status') in ('pass','needs-review') and r.returncode==0

def preflight(key,version='a'):
    return all(studio(key,step,version) for step in ['preview','check'])

if __name__=='__main__':
    p=setup('tide',[('海湾拂晓，纸船驶过日光',18)])
    print('gate',preflight('tide','no-pack'))
    (p/'STYLE_PACK.md').write_text('# 潮汐来信\n镜头固定在海面。玫瑰色远山提供纵深，船身由珊瑚与象牙黄的折面构成。靠近镜头时船速与水面反射宽度同步增长。全片无声。\n')
    if preflight('tide'):studio('tide','render','a','纸船经过晨光的无声长镜头。')
