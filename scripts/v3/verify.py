"""Check full decodability, provenance, duration, sound policy and filmstrip before delivery."""
from session import *
def verify(key,ver=None,deliver=None):
    task=load(Q/(key+'.json'));pid=task['projectId'];p=Path('projects')/pid;cfg=load(p/'project.json');export=cfg['exports'][-1];ver=ver or export['version'];assert ver==export['version'];out=p/export['path'];k=key+'-'+ver
    d=cfg['delivery'];review=op(k+'-review','project.review_map',projectId=pid)
    assert not review['errors'] and review['version']==ver and review['timelineMatched'],str(review)[:530]
    media=json.loads(measured(k+'-probe',['ffprobe','-v','error','-show_streams','-of','json',out]).stdout)['streams'];video=next(s for s in media if s['codec_type']=='video');audio=next((s for s in media if s['codec_type']=='audio'),None)
    assert int(video['nb_frames'])==review['totalFrames'] and (video['width'],video['height'])==(d['width'],d['height'])
    assert d['audio']!='required' or (audio and abs(float(audio['duration'])-float(video['duration']))<.11)
    assert d['audio']!='none' or not audio
    assert hashlib.sha256(out.read_bytes()).hexdigest()==export['sha256'];measured(k+'-decode',['ffmpeg','-v','error','-xerror','-i',out,'-map','0:v','-map','0:a?','-f','null','-'])
    measured(k+'-strip',['ffmpeg','-y','-v','error','-i',out,'-vf',f"fps=12/{video['duration']},scale=432:-2,tile=3x4:margin=4:padding=4:color=0x191d24",'-frames:v','1','-q:v','2',Q/(k+'.jpg')]);
    for i,sc in enumerate(review.get('shots',[]),1):
        dest=p/'previews/storyboard'/f'S{i:03}.jpg';dest.parent.mkdir(parents=True,exist_ok=True);tmp=dest.with_suffix('.part.jpg');subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-ss',str((sc['startFrame']+sc['endFrameExclusive'])/2/d['fps']),'-i',out,'-vf','scale=960:-2','-frames:v','1','-q:v','2',tmp],check=True);tmp.replace(dest)
    summary=dict(project=pid,version=ver,file=str(out),review=review['verdict'],frames=int(video['nb_frames']),seconds=float(video['duration']),audio=bool(audio),hash=export['sha256'],time=export['render'].get('wallSec'),warnings=review['warnings']);print(summary,flush=True);save(Q/(k+'-proof.json'),summary)
    if deliver:op(k+'-deliver','task.deliver',taskId=task['id'],version=ver,note=deliver)
    return summary
