from films import *
from checkpoint import close
from tools import tasks
from evidence_v3 import cite
films=[('tide','无声长镜头',0,'开场减少水面碎光，纸船靠近日出时再让海面亮起来。','全片无声。初稿也作为同一脚本的制作基准。'),('iris','产品概念',18,'最后六秒将镜头名称换成一句邀请，其他镜头与配乐保留。','虚构镜头，金属表面、十一片光圈与反射由程序绘制。'),('pulse','动态图形',8,'第三段铅字换成片名，降低鼓点峰值。','原创电子节拍，每分钟 120 拍。含快速运动和黑白高对比画面。'),('ledger','虚构账例',6,'重算时逐项扣减开销，公布平衡点前留出心算时间。','虚构收支演算，未计税费。使用本机合成语音。'),('route','参考风格迁移',1,'把编辑圈词拆成两次落笔，并用箭头标明声音之间的接续。','采用冷灰底色、钴蓝流线和黑色标签。原片只用于学习。本机合成语音。'),('swarm','粒子实验',12.8,'第三段转为蓝紫色，突出蝶翼化成旋涡的瞬间。','三千六百颗光点，五个相互衔接的空间形态。')]
def build():
    records=[];rows=[];proof=[]
    for key,kind,seek,change,notes in films:
        p=artwork(key);cfg=load(p/'project.json');d=cfg['delivery'];e=cfg['exports'][-1];assert len(cfg['exports'])>=2 and cfg['status']=='awaiting_review',key
        cite(key);r=verify(key);assert r['review']!='blocked';v=r['version'];src=p/e['path'];original=cfg['exports'][0];first=p/original['path'];assert first.exists() and hashlib.sha256(first.read_bytes()).hexdigest()==original['sha256'];assert e['sha256']!=original['sha256']
        board=load(p/'plan/storyboard.json')['scenes'];seek=(board[seek]['shots'][0]['startFrame']/30 if key in ('ledger','route') else seek);poster=Q/(key+'-poster.jpg');postertimes={'tide':11,'iris':21,'pulse':10,'ledger':3,'route':2,'swarm':11};measured(key+'-poster',['ffmpeg','-y','-v','error','-ss',postertimes[key],'-i',src,'-frames:v','1','-vf','scale=960:-2','-q:v','2',poster]);record=dict(key=key,project=p.name,title=cfg['title'],kind=kind,first=os.path.relpath(first,Q),final=os.path.relpath(src,Q),poster=poster.name,seek=seek,number=int(v[1:]),seconds=round(r['seconds'],2),width=d['width'],height=d['height'],audio=r['audio'],notes=notes,change=change);records.append(record)
        proof.append(key+'-'+v+'-proof.json');rows.append('| ['+cfg['title']+']('+record['final']+') | '+str(record['seconds'])+' | ['+'初稿]('+record['first']+') · [工程]('+os.path.relpath(p,Q)+') | '+str(original['render']['wallSec'])+' → '+str(e['render']['wallSec'])+' | '+change+' | '+('、'.join(r['warnings']) or '无额外文字提示')+' |')
    save(Q/'films.json',records);(Q/'index.html').write_text((BASE/'gallery.html').read_text().replace('FILM_DATA',json.dumps(records,ensure_ascii=False).replace('<',r'\u003c')))
    (Q/'06.md').write_text('''# 第六批 · 六条原创片与实际改稿

[进入看片室](index.html) · [汇总画面](current.jpg) · [七处原声核听](listen.md) · [第二批试拍](02.md)

| 作品 | 秒数 | 对照及源文件 | 首版至当前渲染秒数 | 主要改动 | 审片提示 |
|---|---:|---|---|---|---|
'''+ '\n'.join(rows)+'''\n
时间为各版本的引擎记录，运行时有并行工作，不用于宣称总体提速。海湾基准另存 [相同输入重算结果](control.json) 和 [重算成片](tide-control.mp4)。海湾重做只改前段反光，后半段船的运动不变。其余项目按独立镜头编排，参数与分镜可在 plan 查看，output_video.html 可继续编辑，previews/sources 保存各轮画面源文件。改动来自自查，未代填用户意见或验收。

音频方面，声画均做了时长、解码、音量检查，中文用本机 Tingting 合成和离线对齐。语音识别仍有七处同音或近音差异，详见核听表。未以录音棚人声或独立人工听审名义交付。画面经抽帧检查，完整播放和审美偏好由作者确认。《来信如何变成声音》只使用本地 REF-001 记录的色彩、流线和信息推进方法，画面另绘，无原片内容。''');return proof
