"""Render a frame-accurate local director preview, leaving project state untouched."""
from __future__ import annotations
import argparse, json, os, subprocess, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:sys.path.insert(0,str(ROOT))
from tools.engines.html_director import DIRECTOR_EXPORTER, duration_sec, mix_rel
from tools._privacy import privacy_env
from tools._fingerprint import director_fingerprint


def run(project, start, count, *, sound=True, width=None):
    p=Path(project).resolve()
    cfg=json.loads((p/'project.json').read_text())
    d=cfg['delivery'];fps=int(d['fps']);total=round(duration_sec(p,cfg)*fps)
    if cfg.get('engine')!='html-director':raise ValueError('局部拍摄目前支持导演直写工程')
    if not 0<=start<start+count<=total:raise ValueError(f'请在 0 到 {total-1} 帧之间选择有效片段')
    target = p / 'previews/takes'
    if target.resolve() != target:
        raise ValueError('预览路径不能包含符号链接')
    w=int(width or d['width']);h=2*round(w*d['height']/d['width']/2)
    if not 2<=w<=d['width'] or w%2 or h<2:raise ValueError('预览宽度须为不超过原片的偶数')
    audio=(p/mix_rel(p,cfg)).resolve();mode=d.get('audio','required')
    if not audio.is_relative_to(p):raise ValueError('音轨需位于项目内')
    if sound and mode=='required' and not audio.is_file():raise FileNotFoundError('缺少混音，使用 --silent 仅预览画面')
    audible=sound and mode!='none' and audio.is_file()
    target.mkdir(parents=True, exist_ok=True)
    stamp=director_fingerprint(p)
    dst=target/f'{start}-{start+count}-{w}-{"mix" if audible else "silent"}.mp4'
    with tempfile.TemporaryDirectory(dir=target) as tmp:
        raw=Path(tmp)/'full.mp4';out=Path(tmp)/'out.mp4'
        cmd = ['node', str(DIRECTOR_EXPORTER), '--html', str(p / 'output_video.html'),
               '--start-frame', str(start), '--duration', str(count / fps), '--fps', str(fps),
               '--width', str(d['width']), '--height', str(d['height']), '--out', str(raw)]
        if d.get('renderWorkers') is not None:
            cmd += ['--workers', str(d['renderWorkers'])]
        subprocess.run(cmd, check=True, env=privacy_env(), stdout=subprocess.DEVNULL, timeout=1800)
        args=['ffmpeg','-nostdin','-v','error','-i',str(raw)]
        if audible:args+=['-ss',str(start/fps),'-t',str(count/fps),'-i',str(audio),'-map','0:v','-map','1:a:0','-af','apad','-c:a','aac','-b:a','192k']
        if w!=d['width']:args+=['-vf',f'scale={w}:{h}:flags=lanczos','-c:v','libx264','-crf','17']
        else:args+=['-c:v','copy']
        subprocess.run(args+['-t',str(count/fps),'-movflags','+faststart',str(out)],check=True)
        if stamp != director_fingerprint(p) or cfg != json.loads((p / 'project.json').read_text()):
            raise RuntimeError('拍摄期间工程变动，请重试')
        os.replace(out,dst)
    return dst

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--project',type=Path,required=True);ap.add_argument('--start',type=int,default=0);ap.add_argument('--frames',type=int,required=True);ap.add_argument('--silent',action='store_true');ap.add_argument('--width',type=int);a=ap.parse_args();print(run(a.project,a.start,a.frames,sound=not a.silent,width=a.width))
