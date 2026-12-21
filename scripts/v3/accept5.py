from checkpoint import *
from tools import taste,brief,workbench_feedback as fb
from tools._fingerprint import file_sha256
import tempfile,shutil
assert (Q/'pass-4.json').exists() and '17 passed' in (Q/'taste-tests.log').read_text()
with tempfile.TemporaryDirectory(dir=Q) as temp:
    root=Path(temp).resolve();src=Q/'speech.mp4';sha=file_sha256(src)
    for pid,style in [('example','ink'),('match','ink'),('other','dusk')]:
        p=root/'projects'/pid;save(p/'project.json',dict(projectId=pid,styleRef=style,engine='html-director',delivery=dict(width=1920,height=1080,fps=30,frames=126,audio='none'),exports=[] if pid!='example' else [dict(version='v001',sha256=sha,path='v001.mp4')]))
    shutil.copyfile(src,root/'projects/example/v001.mp4');body=dict(action='add',projectId='example',version='v001',sha256=sha,timeSec=2.6,scope='style',direction='keep',category='节奏',note='数字先停一秒，再揭晓结果。',revision=taste.load(root)['revision']);entry=taste.change(root,body)['items'][0]
    notes={}
    for pid in ['match','other']:
        p=root/'projects'/pid;known=taste.lessons(root,pid)[0];notes[pid]=[x['note'] for x in known];delay=1 if known else 0
        isink=pid=='match';topic='末班车' if isink else '最后一场放映';left='21:46' if isink else '19:30';answer='还剩 14 分钟' if isink else '还有 12 个空位';sub='22:00 发车' if isink else '80 席  /  已售 68 席';color='#1e36c7' if isink else '#ff9d56';bg='#e8e8e6' if isink else '#17112d';fg='#0a1425' if isink else '#fff4e8'
        settings=json.dumps([topic,left,answer,sub,color,bg,fg,delay],ensure_ascii=False);js='const [topic,left,answer,sub,color,bg,fg,delay]='+settings+''';function frame(t){fill(bg);text(topic,166,126,53,fg,'left',700);text(sub,1755,126,38,fg,'right');fill(fg,164,206,1590,3);let u=ease((t-1.4-delay)/.58);text(left,960,532-u*102,286-u*76,fg,'center',800,'Helvetica Neue');for(let i=0;i<80;i++){let a=(i+.5)/80;fill(a<ease(t/1.4)?color:fg,170+i*19.8,776+sin(i*.12+t*3)*25,9,40)}c.globalAlpha=u;text(answer,960,636,85,color,'center',700);c.globalAlpha=1;c.globalCompositeOperation='multiply';fill(paper)}''';(p/'output_video.html').write_text(Path('scripts/v3/canvas.html').read_text().replace('FILM_TITLE',topic).replace('// FILM_BODY',js));r=measured('experience-'+pid,[sys.executable,'tools/quick_take.py','--project',p,'--frames','126']);shutil.copyfile(Path(r.stdout.strip().splitlines()[-1]),Q/(pid+'.mp4'))
    assert notes['match']==[body['note']] and not notes['other'];taste.change(root,dict(action='pause',id=entry['id'],revision=taste.load(root)['revision']));assert not taste.lessons(root,'match')[0];save(Q/'experience.json',dict(testOnly=True,preferences=notes,pausedResult=[]))
    measured('experience-decode',['ffmpeg','-v','error','-xerror','-i',Q/'match.mp4','-i',Q/'other.mp4','-map','0:v','-map','1:v','-f','null','-'])
(Q/'05.md').write_text('''# 第五批 · 偏好与已确认案例

[末班车](match.mp4) · [最后一场放映](other.mp4) · [适用范围记录](experience.json)

在隔离工作区，用已生成的口播样片作定位依据，模拟作者给同风格项目保存一条节奏偏好。新脚本《末班车》读到“数字先停一秒，再揭晓结果”，在 2.4 秒开始揭晓。另一风格的《最后一场放映》用自己的 1.4 秒节奏。停用后同风格也不再返回该偏好。两个片段都已解码。测试记录没有写进你的偏好库。

原版与修订版都能定位、本人确认过的修改案例，只在原项目或用户选择的同风格项目中提示。它们保留版本、时间、意见和解决方式。拟议、单次和自查意见不自动变成长期偏好。文字可以修正、暂停或删除，版本冲突保留较新记录。案例说明可迁移的选择，实际喜好仍由你决定。''');close(5,['05.md','experience.json','match.mp4','other.mp4','taste-tests.log'],'隔离偏好编辑、跨脚本试拍、同风格命中、不同风格隔离、停用复测')