from session import *
from tools import shot_cache
import shutil,tempfile,math

def build(p,label='潮',x=0,hue='#cee8ed'):
    template=Path('scripts/v3/canvas.html').read_text().replace('1920','960').replace('1080','540').replace('FILM_TITLE','测试')
    data=[dict(frames=45,label='远岸',x=0),dict(frames=45,label=label,x=x),dict(frames=45,label='归港',x=0)]
    (p/'output_video.html').write_text(template.replace('// FILM_BODY','const shots='+shot_cache.timeline(data)+';const color='+json.dumps(hue)+''';
    function frame(t){let i=Math.min(2,Math.floor((t*30+.001)/45)),s=shots[i];fill('#1c2c41');for(let n=0;n<180;n++){let a=t*2+n*.1;disc(480+Math.cos(a)*(60+n)+s.x,270+Math.sin(a)*(60+n),5,color)}text(s.label,480,270,52,color)}'''))

def test():
    with tempfile.TemporaryDirectory(dir=Q) as tmp:
        p=Path(tmp).resolve();cfg=dict(engine='html-director',delivery=dict(width=960,height=540,fps=30,audio='required'));save(p/'project.json',cfg);save(p/'plan/storyboard.json',dict(fps=30,scenes=[dict(shots=[dict(startFrame=45*i,endFrameExclusive=45*(i+1)) for i in range(3)])]));audio=p/'assets/audio/mix.wav';audio.parent.mkdir(parents=True)
        def tone(f):subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i',f'sine=f={f}:d=4.5:r=48000',audio],check=True)
        tone(440);build(p);rows={}
        def run(name,expected,force=False,notify=None):
            dst=p/(name+'.mp4')
            with (Q/(name+'-bench.log')).open('w') as log:r=shot_cache.encode(p,cfg,dst,log,audio=audio,force=force,notify=notify)
            assert r['rendered']==expected,r
            r['pixels']=hashlib.sha256(subprocess.check_output(['ffmpeg','-v','error','-i',dst,'-map','0:v','-f','rawvideo','-pix_fmt','yuv420p','-'])).hexdigest()
            r['audio']=hashlib.sha256(subprocess.check_output(['ffmpeg','-v','error','-i',dst,'-map','0:a','-f','s16le','-'])).hexdigest()
            rows[name]=r;save(Q/'bench.json',rows);print(name,r['rendered'],r['wallSec'],flush=True);return r
        all3=[1,2,3];base=run('cold',all3);build(p,'汐');letter=run('label',[2]);assert letter['pixels']!=base['pixels'];tone(660);voice=run('voice',[]);assert voice['pixels']==letter['pixels'] and voice['audio']!=letter['audio'];build(p,'汐',55);local=run('local',[2]);full=run('fresh',all3,True);assert local['pixels']==full['pixels'] and local['audio']==full['audio'];build(p,'汐',55,'#ffc391')
        def interrupt(i):
            if i==1:raise InterruptedError('simulated')
        try:run('interrupted',[],notify=interrupt)
        except InterruptedError:pass
        assert not (p/'interrupted.mp4').exists();resumed=run('resume',[2,3]);global_change=run('global',all3,True);assert resumed['pixels']==global_change['pixels']
        for f in (p/'.render-cache').rglob('*.mkv'):f.write_bytes(b'bad')
        fixed=run('repair',all3);assert fixed['pixels']==global_change['pixels']
        print('ok',flush=True)
if __name__=='__main__':test()
