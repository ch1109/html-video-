from produce import *
import shutil,tempfile
from tools import quick_take
from tools.engines.html_director import gate_implemented
from tools._privacy import privacy_env
import numpy as np
import soundfile as sf

def snapshot(p):return [(f.relative_to(p).as_posix(),hashlib.sha256(f.read_bytes()).hexdigest()) for f in sorted(p.rglob('*')) if f.is_file() and f.relative_to(p).parts[0]!='previews']
def trial(name,p,start,n,sound):
    before=snapshot(p);r=measured(name+'-take',[sys.executable,'tools/quick_take.py','--project',p,'--start',start,'--frames',n]);v=Path(r.stdout.strip().splitlines()[-1]);assert before==snapshot(p)
    streams=json.loads(measured(name+'-probe',['ffprobe','-v','error','-show_streams','-of','json',v]).stdout)['streams'];assert int(streams[0]['nb_frames'])==n;assert (len(streams)==2)==sound
    if sound:
        a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',v,'-ac','1','-ar','48000','-f','f32le','-']),dtype='<f4');assert np.max(abs(a))>.06
    measured(name+'-decode',['ffmpeg','-v','error','-xerror','-i',v,'-f','null','-']);shutil.copyfile(v,Q/(name+'.mp4'))
    return v

def go():
    with tempfile.TemporaryDirectory(dir=Q) as tmp:
        p=Path(tmp);src=Path('projects')/load(Q/'tide.json')['projectId'];cfg=load(src/'project.json');cfg.pop('exports',None);cfg['delivery']['frames']=540;save(p/'project.json',cfg)
        shutil.copyfile(src/'output_video.html',p/'output_video.html');assert not gate_implemented(p,cfg)
        trial('stillness',p,294,120,False)
        cfg['delivery']['audio']='required';save(p/'project.json',cfg);w=p/'assets/audio/mix.wav';w.parent.mkdir(parents=True)
        line='卖出一百杯，收了一千元。每杯六元的成本，先扣六百。';subprocess.run(['say','-v','Tingting','-r','235','-o',str(p/'voice.aiff'),line],check=True,env=privacy_env());subprocess.run(['ffmpeg','-v','error','-i',str(p/'voice.aiff'),'-ar','48000','-ac','1',str(w)],check=True)
        a,rate=sf.read(w);first=np.flatnonzero(abs(a)>.016)[0];z=np.zeros(48000*8);z[24000:24000+min(len(a),360000)]=a[:360000];sf.write(w,z,48000)
        # Locate a real middle pause around the break between the two clauses.
        level=np.sqrt((a[:len(a)//480*480].reshape(-1,480)**2).mean(axis=1));left=int(.34*len(level));right=int(.55*len(level));cut=.5+(left+np.argmin(np.convolve(level,np.ones(10),'same')[left:right]))/100
        print('voice seconds, onset, cut',len(a)/rate,first/rate,cut)
        base=(BASE/'canvas.html').read_text();(p/'output_video.html').write_text(base.replace('FILM_TITLE','一百杯').replace('// FILM_BODY','const cut='+str(cut)+';'+(BASE/'cups.js').read_text()))
        trial('speech',p,9,189,True)
        cfg['delivery']['audio']='none';save(p/'project.json',cfg);(p/'output_video.html').write_text(base.replace('FILM_TITLE','聚散').replace('// FILM_BODY',(BASE/'constellation.js').read_text()));trial('metaphor',p,36,135,False)
        measured('pilot-sheet',['ffmpeg','-y','-v','error','-i',Q/'stillness.mp4','-i',Q/'speech.mp4','-i',Q/'metaphor.mp4','-filter_complex','[0:v]fps=1,scale=384:-2,tile=4x1[a];[1:v]fps=2/3,scale=384:-2,tile=4x1[b];[2:v]fps=1,scale=384:-2,tile=4x1[c];[a][b][c]vstack=3','-frames:v','1','-q:v','2',Q/'pilots.jpg'])
if __name__=='__main__':go()
