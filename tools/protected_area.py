"""Sample a user-selected area before and after a revision. No approval decisions."""
import json
import math
import subprocess
from pathlib import Path


def sample(path, sec, box):
    filt='crop=iw*{width}:ih*{height}:iw*{left}:ih*{top},scale=96:54:flags=area'.format(**{key:float(val) for key,val in box.items()})
    buf=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-ss',str(sec),'-i',str(path),'-frames:v','1','-vf',filt,'-pix_fmt','rgb24','-f','rawvideo','-'],timeout=15,stderr=subprocess.DEVNULL)
    if len(buf)!=96*54*3:raise ValueError('无法定位画面')
    return buf


def compare(project,item,version):
    project=Path(project).resolve()
    if not item.get('preserve'):return None
    try:
        cfg=json.loads((project/'project.json').read_text());exports={x['version']:x for x in cfg['exports']}
        src=item.get('exportVersion');paths=[(project/exports[v]['path']).resolve() for v in (src,version)]
        if src==version or not all(p.is_relative_to(project) for p in paths):raise ValueError('需要两个不同版本')
        box=(item.get('point') or {}).get('box') or dict(left=0,top=0,width=1,height=1)
        start = float(item.get('timeSec') or 0)
        end = float(item['endSec']) if item.get('endSec') is not None else start
        if item.get('range')=='all':
            start=0;end=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',paths[0]],text=True,timeout=10))
        if not math.isfinite(start+end) or start<0 or end<start:raise ValueError('时间不符')
        samples=[start+(end-start)*u for u in ([0,.25,.5,.75,.95] if end>start else [0])]
        scores=[]
        for t in samples:
            a,b=[sample(path,t,box) for path in paths]
            scores.append(round(sum(abs(x-y) for x,y in zip(a,b))/len(a),3))
        return dict(state='review' if max(scores)>3 else 'similar',version=version,samples=samples,meanAbsoluteErrors=scores)
    except (ValueError,KeyError,TypeError,OSError,subprocess.SubprocessError):
        return dict(state='unknown',version=version)
