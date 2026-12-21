"""Local short film production exercise. Track each candidate, never auto-approve."""
from produce import *
from verify import verify
from tools import studio,shot_cache,align_audio
from tools._privacy import privacy_env
import numpy as np, soundfile as sf
import shutil,tempfile,math
assert (Q/'pass-5.json').is_file()


def artwork(key):return Path('projects')/load(Q/(key+'.json'))['projectId']

def music_task(key,title,brief,seconds):
    if not (Q/(key+'.json')).exists():
        d=op(key+'-create','task.create',title=title,brief=brief,purpose='原创音乐与动态设计试片',aspect='16:9',targetSec=seconds,voice='none',claim=False);t=d.get('task',d);save(Q/(key+'.json'),dict(t,projectId='P-'+t['id']))
    t=load(Q/(key+'.json'));pid=t['projectId'];p=artwork(key)
    if not (p/'project.json').is_file():op(key+'-project','project.create',projectId=pid,title=title,engine='html-director',timingDriver='visual',width=1920,height=1080,fps=30,audioPolicy='required')
    if t['status']=='queued':
        d=op(key+'-claim','task.claim',taskId=t['id'],projectId=pid);t=d.get('task',d);save(Q/(key+'.json'),t)
    if not (p/'inputs/script.txt').is_file():op(key+'-script','project.save_script',projectId=pid,script=brief)
    return t


def bed(sec,key):
    sr=48000;n=round(sec*sr);a=np.zeros(n);seed=np.random.default_rng(411);tempo={'pulse':.5,'iris':.75,'swarm':.8,'ledger':.6,'route':.5}[key]
    tones={'pulse':[110,110,164.81,220,130.81,164.81,246.94,146.83], 'iris':[146.83,220,277.18,329.63,440,554.37,329.63,220], 'swarm':[130.81,196,246.94,293.66,369.99,349.23,293.66,196], 'route':[146.83,220,293.66,369.99,440,392,329.63,220], 'ledger':[110,164.81,220,261.63,293.66,329.63,220,164.81]}[key]
    for j in range(math.ceil(sec/tempo)):
        start=round(j*tempo*sr);x=np.arange(min(int(sr*3),n-start))/sr
        if not len(x):break
        f=tones[(j+(j//16)*3)%8];s=np.sin(2*np.pi*f*x);accent=1 if j%4==0 else .55
        if key=='pulse':
            drum=np.sin(2*np.pi*(49*x+2.7*(1-np.exp(-39*x))))*np.exp(-x*9)*.52
            noise=seed.normal(0,1,len(x))*np.exp(-40*x)*(.03 if j%2==0 else .085)
            hit=drum+noise+.16*np.tanh(1.5*s)*np.exp(-6*x)*(1-np.exp(-100*x));hit+=.05*np.sin(4*np.pi*f*x)*np.exp(-8*x)
        else:
            hit=(.34*s+.10*np.sin(2*np.pi*f*2.001*x)+.035*np.sin(2*np.pi*f*3.006*x))*(1-np.exp(-x*60))*np.exp(-x*2.1)*accent
            if j%4==0:hit+=.24*np.sin(np.pi*f*x)*(1-np.exp(-x*3.2))*np.exp(-x*.94)
        hit*=np.clip((len(x)/sr-x)/.05,0,1)*np.clip(x/.002,0,1);a[start:start+len(x)]+=hit
    a[10320:]+=a[:-10320].copy()*.16;a[-sr:]*=np.linspace(1,0,sr);return a/max(1e-5,np.max(abs(a)))


def master(p,a):
    path=p/'assets/audio/mix.wav';path.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        raw=Path(tmp)/'raw.wav';sf.write(raw,a,48000,subtype='FLOAT');subprocess.run(['ffmpeg','-y','-nostdin','-v','error','-i',raw,'-af','loudnorm=I=-16:TP=-1.8:LRA=8','-ar','48000','-c:a','pcm_s24le',path],check=True)


def page(key,shots,body=None):
    task=load(Q/(key+'.json'));p=artwork(key);cfg=load(p/'project.json');d=cfg['delivery'];base=(BASE/'canvas.html').read_text().replace('width="1920" height="1080"',f'width="{d["width"]}" height="{d["height"]}"').replace('FILM_TITLE',task['title']);code=body or (BASE/(key+'.js')).read_text()
    program='const cues='+shot_cache.timeline(shots)+''';
function frame(time){const f=Math.floor(time*30+.0001);let offset=0;for(let j=0;j<cues.length;j++){let q=cues[j];if(f<offset+q.frames || j===cues.length-1){paint(j,(f-offset)/30,q.frames/30,q,time);return}offset+=q.frames}}
'''+code
    (p/'output_video.html').write_text(base.replace('// FILM_BODY',program));save(p/'plan/canvas-shots.json',shots)


def install(key,shots):
    p=artwork(key);setup(key,[(x['title'],x['frames']/30) for x in shots]);page(key,shots)
    if not (p/'assets/assets.json').exists():save(p/'assets/assets.json',{'assets':[]})
    if not studio_step(key,'plan'):raise ValueError('plan failed')


def studio_step(key,step):
    from produce import studio as cli
    return cli(key,step,'film')


def render(key,reason):
    import fcntl
    p=artwork(key)
    with (p/'.production.lock').open('a') as lock:
        fcntl.flock(lock.fileno(),fcntl.LOCK_EX | fcntl.LOCK_NB)
        return _render_locked(key,reason)


def _render_locked(key,reason):
    p=artwork(key);t=load(Q/(key+'.json'));cfg=load(p/'project.json');v='v%03d'%(len(cfg['exports'])+1);k=key+'-'+v
    assert cfg['status']!='approved'
    op(k+'-note','task.note',taskId=t['id'],text='画面已完成，正在检查并生成视频。')
    archive=p/'previews'/'sources'/v;archive.mkdir(parents=True,exist_ok=True)
    for file in ['output_video.html','plan/canvas-shots.json','plan/storyboard.json']:
        if (p/file).exists():shutil.copy2(p/file,archive/Path(file).name)
    start=time.perf_counter();res=studio.rebuild_project(p,reason=reason);elapsed=round(time.perf_counter()-start,3);record(k+'-rebuild',seconds=elapsed,status=load(p/'project.json')['status']);save(Q/(k+'-rebuild.json'),dict(issues=res.issues,metrics=res.metrics,status=load(p/'project.json')['status']));print(key,v,res.status,elapsed,str(res.issues)[:520],flush=True)
    if load(p/'project.json')['status']!='awaiting_review':raise RuntimeError('请查看 '+k+'-rebuild.json')
    return verify(key,v)


def revise(key,idx,changes,note):
    import fcntl
    p=artwork(key)
    with (p/'.production.lock').open('a') as lock:
        fcntl.flock(lock.fileno(),fcntl.LOCK_EX | fcntl.LOCK_NB)
        shots=load(p/'plan/canvas-shots.json')
        cfg=load(p/'project.json')
        if cfg['status']=='approved':raise ValueError('已批准版本请先复制')
        if all(shots[idx].get(k)==v for k,v in changes.items()) and cfg['status']=='awaiting_review':
            from tools._fingerprint import director_fingerprint
            if cfg['exports'][-1].get('compositionFingerprint')==director_fingerprint(p):return verify(key)
        shots[idx].update(changes);page(key,shots);return _render_locked(key,note)


def score(key,title,desc,shots):
    sec=sum(row['frames'] for row in shots)/30;t=music_task(key,title,desc,sec);p=artwork(key)
    if not load(p/'project.json')['exports']:
        master(p,bed(sec,key)*.6);install(key,shots);render(key,desc)


def take_tide():
    p=artwork('tide');archive=p/'previews/sources/v001';archive.mkdir(exist_ok=True,parents=True);src=p/'output_video.html'
    if not (archive/src.name).exists():shutil.copy2(src,archive/src.name)
    if len(load(p/'project.json')['exports'])==1:
        body=(BASE/'tide.js').read_text().replace('c.globalAlpha=.12+.42*hit;', 'c.globalAlpha=(.12+.42*hit)*(.44+.56*ease((t-4)/5));');html('tide',body);render('tide','前四秒减少海面碎光，晨光渐强，后半段维持原有船速与构图。')

if __name__=='__main__':take_tide()
