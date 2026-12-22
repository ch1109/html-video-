"""Build a disposable, self-contained Safari test page. Never reads a user project."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

from tools import html_package
from tools._fingerprint import director_fingerprint

PAGE = '''<!DOCTYPE html><html><head><meta charset="utf-8"><title>离线验证</title>
<style>@font-face{font-family:T;src:url('T.otf') format('opentype');font-weight:900}
html,body{margin:0;width:640px;height:360px;background:#162435;color:white;overflow:hidden}
main{padding:36px;font:900 20px T}img{width:60px;border-radius:12px}#clock{font:36px monospace;color:#59d9bb}</style></head>
<body><main><img src="tile.png" id="tile"><p id="res">资源加载中</p><p id="sound">音轨等待播放</p><div id="clock"></div></main>
<script>
// Observe the real detached player audio without changing its source or playback.
const nativeAudio=window.Audio;
window.Audio=function(...args){
 const a=new nativeAudio(...args);
 const report=()=>{document.getElementById('sound').textContent='音轨 '+a.currentTime.toFixed(2)+' 秒 · '+
    (a.paused?'暂停':'播放中')+' · '+(a.muted||!a.volume?'静音':'未静音')+' · '+a.readyState;};
 for(const event of ['timeupdate','pause','playing','seeked']) a.addEventListener(event,report);
 return a;
};
window.seekTo=t=>{document.getElementById('clock').textContent=t.toFixed(2)+' s';
 document.getElementById('tile').style.transform='translateX('+(t*40)+'px)'};
Promise.all([document.fonts.load('900 20px T'),document.getElementById('tile').decode(),fetch('plan/cues.json').then(r=>r.json())]).then(([fonts,_,cue])=>{
 if(fonts.length && cue.value===42){document.getElementById('res').textContent='字体、图片、数据已载入';seekTo(0);window.__ready=true;}
}).catch(e=>document.getElementById('res').textContent=String(e));
</script></body></html>'''


def build_fixture(folder, audio_sec=12):
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp).resolve()
        for name in ('exports','assets/audio','plan'):
            (p/name).mkdir(parents=True)
        font = next(Path(__file__).resolve().parents[1].glob('styles/*/*/*/assets/fonts/NotoSansSC-Black.otf'))
        shutil.copyfile(font,p/'T.otf')
        (p/'plan/cues.json').write_text('{"value":42}')
        (p/'output_video.html').write_text(PAGE)
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=0x59d9bb:s=60x60','-frames:v','1',str(p/'tile.png')],check=True)
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f'sine=frequency=330:duration={audio_sec}:sample_rate=48000',
                        '-af','volume=0.08',str(p/'assets/audio/mix.wav')],check=True)
        cfg = dict(projectId='F07',title='离线验证',engine='html-director',delivery=dict(width=640,height=360,fps=30,frames=360,audio='required'),
                   exports=[dict(version='v001',path='exports/v001.mp4',compositionFingerprint=director_fingerprint(p))])
        (p/'project.json').write_text(json.dumps(cfg))
        pkg,_,info = html_package.build(p,'v001')
        doc = pkg.read_text()
        scan = html_package.privacy_scan(doc)
        assert not scan['leaks'] and not scan['staticUrls']
        assert info['audio'] and 'data:image/png;base64,' in doc and 'plan/cues.json' in info['jsonInlined']
        dest = folder/'F07.html'
        with dest.open('xb') as out:
            out.write(pkg.read_bytes())
        return dest


if __name__=='__main__':
    print(build_fixture(Path(tempfile.mkdtemp(prefix='avs-safari-')).resolve()))
