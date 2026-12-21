"""Opt-in pure canvas shots. Cache lossless frame streams and always remux the current mix.

A shot receives only its own parameters, local seconds, duration, index and global time.
Shared code and every non-audio asset are common dependencies. Other pages go through
normal export. Do not opt in if a shot uses playback history or reads other shots.
"""
from __future__ import annotations
import hashlib, json, os, re, subprocess, tempfile, time, platform
from pathlib import Path
from tools._fingerprint import director_fingerprint, file_sha256
from tools._privacy import privacy_env
from tools.render_cache import locked_store, pair_info

MARKER='/* AVS independent canvas v1 */'
END='/* end AVS shots */'
ROOT=Path(__file__).resolve().parents[1]
EXPORTER=ROOT/'tools/export_html_video.mjs'


def timeline(shots):
    payload=json.dumps(shots,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')
    return MARKER+payload+END


def plan(p, cfg):
    p = Path(p)
    d = cfg.get('delivery') or {}
    doc = (p / 'output_video.html').read_text(encoding='utf-8')
    if (doc.count(MARKER)!=1 or doc.count(END)!=1 or d.get('alpha') or d.get('exportFormat')
            or d.get('renderWorkers')==1 or not (p/'plan/storyboard.json').is_file()):return None
    head, tail = doc.split(MARKER)
    if END not in tail:
        return None
    payload, foot = tail.split(END)
    shared = head + MARKER + END + foot
    if re.search(r'\b(?:Math\s*\.\s*random|(?:Date|performance)\s*\.\s*now|fetch|url|import|'
                 r'(?:new\s+)?(?:Date|Audio|Image|Worker|WebSocket|Clock)|setAnimationLoop|'
                 r'requestAnimationFrame|setTimeout|setInterval)\s*\(|\b(?:src|srcset|href)\s*=|'
                 r'@import|\b(?:XMLHttpRequest|localStorage|sessionStorage|import\s+|FontFace)\b', doc, re.I):
        return None
    try:
        specs=json.loads(payload);board=json.loads((p/'plan/storyboard.json').read_text());shots=[x for s in board['scenes'] for x in s['shots']]
        if not isinstance(specs,list) or not specs or len(specs)!=len(shots) or board['fps']!=d['fps']:return None
        start=0;rows=[]
        for i,(s,sh) in enumerate(zip(specs,shots)):
            n=s['frames']
            if type(n)!=int or n<1 or sh['startFrame']!=start or sh['endFrameExclusive']!=start+n:return None
            rows.append((start,n,i,s));start+=n
    except (IndexError,KeyError,ValueError,TypeError):return None
    return shared,rows


def keybase(p,cfg,shared):
    from tools.engines.html_director import mix_rel
    deps=[file_sha256(EXPORTER),file_sha256(Path(__file__)),shared,cfg['delivery'],platform.platform()]
    for cmd in (['node','--version'],['ffmpeg','-version']):
        deps.append(subprocess.check_output(cmd,text=True).splitlines()[0])
    # Use the exact runtime selected by the exporter, including CHROME_PATH overrides.
    browser = subprocess.check_output(['node', str(EXPORTER), '--browser-path'], text=True, env=privacy_env(), timeout=30).strip()
    exe = Path(browser).resolve(strict=True)
    deps.append([str(exe), exe.stat().st_size, exe.stat().st_mtime_ns])
    for dep in (ROOT/'node_modules/puppeteer-core/package.json', p/'tokens.css', p/'STYLE_PACK.md'):
        if dep.is_file():
            deps.append([dep.name, file_sha256(dep)])
    for name in ('assets','composition','style'):
        for f in sorted((p/name).rglob('*')):
            if f.is_file() and f!=p/mix_rel(p,cfg):deps.append([str(f.relative_to(p)),file_sha256(f)])
    return hashlib.sha256(json.dumps(deps,sort_keys=True).encode()).hexdigest()


def valid(path, key):
    return path.stem == key and pair_info(path, verify=True) is not None


def encode(p,cfg,out,log,*,audio=None,force=False,notify=None):
    p = Path(p).resolve()
    out = Path(out).resolve()
    if out.suffix.lower() != '.mp4' or os.getenv('AVS_SHOT_CACHE') == '0':
        return None
    if not all(k in (cfg.get('delivery') or {}) for k in ('width', 'height', 'fps')):
        return None
    if not plan(p, cfg):
        return None
    initial = director_fingerprint(p)
    with locked_store(p, create=True) as store:
        stamp = director_fingerprint(p)
        if stamp != initial:
            raise RuntimeError('等待缓存期间工程已变更')
        specs = plan(p, cfg)
        if not specs:
            return None
        if director_fingerprint(p) != stamp:
            raise RuntimeError('读取镜头期间工程已变更')
        return _encode_locked(p, cfg, out, log, store, stamp, specs, audio, force, notify)


def _encode_locked(p, cfg, out, log, store, stamp, specs, audio, force, notify):
    d = cfg['delivery']
    fps = d['fps']
    start_time = time.monotonic()
    shared, rows = specs
    base = keybase(p, cfg, shared)
    out.parent.mkdir(exist_ok=True, parents=True)
    keys=[];reused=[];made=[];total=sum(r[1] for r in rows)
    with tempfile.TemporaryDirectory(dir=store) as tmp:
        folder=Path(tmp)
        for start,n,i,spec in rows:
            key=hashlib.sha256(json.dumps([base,start,n,i,spec],sort_keys=True,ensure_ascii=False).encode()).hexdigest()
            seg=store/(key+'.mkv');keys.append(seg.name)
            if seg.is_symlink() or seg.with_suffix('.json').is_symlink():
                raise ValueError('片段缓存不能使用符号链接')
            if not force and valid(seg,key):reused.append(i+1)
            else:
                temp=folder/seg.name
                cmd=['node',str(EXPORTER),'--html',str(p/'output_video.html'),'--fps',str(fps),'--start-frame',str(start),'--duration',str(n/fps),'--out',str(temp),'--lossless','--independent','--width',str(d['width']),'--height',str(d['height'])]
                if d.get('renderWorkers'):cmd+=['--workers',str(d['renderWorkers'])]
                subprocess.run(cmd,env=privacy_env(),check=True,stdout=log,stderr=log,timeout=1800)
                actual=int(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-count_packets','-show_entries','stream=nb_read_packets','-of','csv=p=0',temp],text=True))
                if actual!=n:raise RuntimeError('片段帧数不匹配')
                if director_fingerprint(p)!=stamp:raise RuntimeError('渲染期间工程已变更')
                meta=temp.with_suffix('.json');meta.write_text(json.dumps(dict(key=key,sha=file_sha256(temp))))
                temp.replace(seg);meta.replace(seg.with_suffix('.json'));made.append(i+1)
            print(f'[export] {start+n}/{total} frames',file=log,flush=True)
            if notify:notify(i+1)
        listing=folder/'parts.txt';listing.write_text(''.join('file ../'+name+'\n' for name in keys))
        video=folder/'complete.mp4';cmd=['ffmpeg','-nostdin','-v','error','-f','concat','-safe','0','-i',str(listing)]
        if audio:cmd+=['-i',str(audio),'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','192k']
        else:cmd+=['-an']
        cmd+=['-vf',f'setpts=N/({fps}*TB),scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv','-r',str(fps),'-c:v','libx264','-pix_fmt','yuv420p','-crf','17','-preset','medium','-movflags','+faststart','-t',str(total/fps),str(video)]
        subprocess.run(cmd,check=True,stderr=log,timeout=1800)
        if director_fingerprint(p)!=stamp or keybase(p,cfg,shared)!=base:raise RuntimeError('渲染期间输入发生变化')
        actual=int(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',video],text=True))
        if actual!=total:raise RuntimeError('合成帧数不匹配')
        os.replace(video,out)
    return dict(reused=reused,rendered=made,frames=total,wallSec=round(time.monotonic()-start_time,3),fingerprint=stamp)
