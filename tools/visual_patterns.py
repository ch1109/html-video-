"""Advisory comparisons of sampled shot layouts and version-bound edit metadata."""
from collections import defaultdict
import math
import unicodedata

from tools import export_manifest


def signature(data, w, h):
    # Exclude the subtitle band. Normalize exposure before comparing spatial patterns.
    cells = []
    for row in range(6):
        for col in range(8):
            block = [data[y*w+x] for y in range(row*h//8, (row+1)*h//8)
                     for x in range(col*w//8, (col+1)*w//8)]
            cells.append(sum(block)/len(block))
    mean = sum(cells)/len(cells)
    norm = math.sqrt(sum((v-mean)**2 for v in cells))
    if norm < 12*math.sqrt(len(cells)):
        return None
    return [(v-mean)/norm for v in cells]


def layers(project, record, frames, fps):
    if not record.get('manifestSha256'):
        return None
    try:
        t = export_manifest.load(project, record)['timeline']
        if t['fps'] != fps or t['duration'] != frames:
            return None
        visible = {tr['id'] for tr in t['tracks'] if not tr.get('hidden')}
        return [c for c in t['clips'] if c['track'] in visible and c['kind'] != 'audio'
                and (c.get('opacity',1) or c.get('keyframes',{}).get('opacity')
                     or c.get('visualRanges',{}).get('opacity'))]
    except (ValueError, KeyError, TypeError, OSError):
        return None


def compare(timeline, clips, samples, fps, add):
    previous, structures, motions, rows = [], {}, {}, []
    by_id = {c['id']:c for c in clips or []}
    for shot in timeline.get('shots',[]):
        start, end = shot['startFrame'], shot['endFrameExclusive']
        if not 0 <= start < end <= timeline['totalFrames']:
            continue
        sid = shot.get('shotId')
        clip = by_id.get(sid, {})
        row = dict(id=sid, title=shot.get('title',''), frame=start, endFrameExclusive=end,
                   recipe=shot.get('recipe'),kind=clip.get('kind'),transition=clip.get('transition'),
                   sec=start/fps, motion=[], sampleFrame=None, comparable=False)
        rows.append(row)
        candidates = [f for f in samples if start <= f < end]
        if candidates:
            frame = min(candidates, key=lambda f: abs(f-(start+end)/2))
            row['sampleFrame'] = frame
            vector = samples[frame]
            row['comparable'] = vector is not None
            if vector:
                score, reference = max(((sum(a*b for a,b in zip(vector, other)), origin)
                                        for origin,other in previous),default=(0,None))
                if score >= .96:
                    add('composition-repeat',start,end,'构图相近',
                        f'与第 {reference} 帧开始的镜头明暗布局相近，请对比主体位置。',
                        referenceFrame=reference, similarity=round(score,3),sampleFrame=frame)
                previous.append((start,vector))
        cues = [(c['frame'], c['name']) for c in shot.get('cues',[]) if c.get('name') and
                isinstance(c.get('frame'),int) and start<=c['frame']<end]
        structure = (end-start, shot.get('recipe'), clip.get('kind'), clip.get('transition'),
                     tuple(f-start for f,_ in cues))
        if any(structure[1:]):
            ref = structures.setdefault(structure,start)
            if ref != start:
                add('structure-repeat',start,end,'镜头结构重复',
                    f'与第 {ref} 帧起的镜头同为 {end-start} 帧，类型、转场和已记录的节拍位置一致。',referenceFrame=ref)
        for frame,name in cues:
            row['motion'].append(dict(frame=frame,kind='cue',name=name))
        for c in clips or []:
            for key in ('enter','exit','loopMotion','animation','transition','fx'):
                name = c.get(key)
                if not name or name=='none':
                    continue
                frame = c['start']
                if key=='exit':
                    frame += max(0,c['duration']-(c.get('exitFrames') or math.floor(fps/2+.5)))
                if start <= frame < end:
                    row['motion'].append(dict(frame=frame,kind=key,name=name,id=c['id']))
        row['motion'].sort(key=lambda m:m['frame'])
        for m in row['motion']:
            key = (m['kind'],m['name'],m['frame']-start)
            ref, origin = motions.setdefault(key,(m['frame'],start))
            if origin != start:
                add('motion-repeat',m['frame'],min(end,m['frame']+round(fps*.5)), '动效落点重复',
                    f'与第 {ref} 帧使用相同的 {m["name"]}，距镜头开始均为 {key[-1]} 帧。',referenceFrame=ref)
    return rows


def reading(timeline, clips, fps, add):
    changes = defaultdict(list)
    def register(cid,start,end,text,caption):
        if not text or not text.strip() or not 0<=start<end<=timeline['totalFrames']:
            return
        changes[start].append((cid,True))
        changes[end].append((cid,False))
        n = sum(not c.isspace() and not unicodedata.category(c).startswith('P') for c in text)
        sec = (end-start)/fps
        if caption and n/sec>8:
            add('caption-dense',start,end,'字幕过密',f'{n} 字，约每秒 {n/sec:.1f} 字。核对是否需要拆句。',ids=[cid])
        if sec<.55:
            add('short-hold',start,end,'文字停留短',f'仅显示 {sec:.2f} 秒，核对是否读得完。',ids=[cid])
    if clips is not None:
        for c in clips:
            if c['kind']=='text':
                register(c['id'],c['start'],c['start']+c['duration'],c.get('text'),c['track']=='caption')
            elif c.get('graphic') in ('callout','ring'):
                register(c['id'],c['start'],c['start']+c['duration'],c.get('data') or '标注',False)
            elif c['kind']=='canvas':
                register(c['id'],c['start'],c['start']+c['duration'],c.get('params',{}).get('sub'),True)
    elif timeline.get('sentenceSource') in ('edit','director-captions','timing-captions'):
        for i,s in enumerate(timeline.get('sentences',[])):
            register(f'caption-{i}',s.get('startFrame',round(s['startSec']*fps)),
                     s.get('endFrameExclusive',round(s['endSec']*fps)),s['text'],True)
    active = set()
    times = sorted(changes)
    for start,end in zip(times,times[1:]):
        for cid,on in changes[start]:
            (active.add if on else active.discard)(cid)
        if len(active)>=3:
            add('text-stack',start,end,'文字信息堆叠',f'{len(active)} 层文字同时出现，核对阅读顺序。',ids=sorted(active))
