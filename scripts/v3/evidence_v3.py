from films import *
from tools import evidence

def cite(key):
    p=artwork(key)
    msg={'pulse':'原创节拍，合成代码 scripts/v3/films.py 中 pulse 每 0.5 秒触发一次，60 ÷ 0.5 = 120 拍/分钟。','iris':'原创镜头概念设计，scripts/v3/iris.js 中的 lens 函数逐片绘制 11 片叶片。','swarm':'原创程序生成。scripts/v3/swarm.js 逐帧为 3600 个光点计算投影。','ledger':'为这条影片设定的虚构小店。每杯卖 10 元，材料 6 元，100 杯收入 1000 元，材料 600 元。固定开销按 150 + 100 + 50 = 300 元计算。结余 100 元，平衡点 300 ÷ 4 = 75 杯。未计税费。','route':'本片原创故事。来信、编辑、车站、面包房、混音顺序和时间均为示意，画面参考已存的 REF-001 叙事分析，不使用原片素材。','tide':'原创无声场景，纸船和海面均由画布程序绘制。'}[key]
    state=evidence.inspect(p)
    for row in state['lines']:
        if not row['flags'] or row['source']:continue
        state=evidence.inspect(p)
        evidence.update(p,{'revision':state['revision'],'scriptSha256':state['scriptSha256'],'lineId':row['id'],'id':row['id'],'source':msg})
    after=evidence.inspect(p);save(Q/(key+'-evidence.json'),after);print('sources',key,after.keys(),flush=True)

def control():
    p=artwork('tide');src=p/'previews/sources/v001/output_video.html';assert src.exists();dest=Q/'tide-control.mp4'
    with tempfile.TemporaryDirectory(dir=Q) as td:
        tmp=Path(td);cfg=load(p/'project.json');cfg['exports']=[];cfg['status']='created';save(tmp/'project.json',cfg);save(tmp/'assets/assets.json',{'assets':[]});save(tmp/'plan/storyboard.json',load(p/'plan/storyboard.json'));shutil.copyfile(src,tmp/'output_video.html')
        from tools import studio as api
        start=time.perf_counter();assert not any(x['severity']=='blocking' for x in api.plan_project(tmp).issues)
        r=api.rebuild_project(tmp,reason='同脚本、同画面、移除可选文档后的全片对照');elapsed=round(time.perf_counter()-start,3)
        assert load(tmp/'project.json')['status']=='awaiting_review',r.issues;shutil.copyfile(tmp/'exports/v001.mp4',dest)
    def md5(v):return hashlib.sha256(subprocess.check_output(['ffmpeg','-v','error','-i',v,'-map','0:v','-f','framemd5','-'])).hexdigest()
    cmp=dict(seconds=elapsed,baseline=md5(p/'exports/v001.mp4'),updated=md5(dest));print(cmp);save(Q/'control.json',cmp);assert cmp['baseline']==cmp['updated']

def fix_pulse():
    p=artwork('pulse');cite('pulse');cfg=load(p/'project.json');assert cfg['status']=='awaiting_review'
    if len(cfg['exports'])==1:
        verify('pulse');a=bed(24,'pulse');a=np.tanh(2.3*a);master(p,.6*a);import do_pulse
