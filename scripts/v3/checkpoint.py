from session import *
import re

def close(n,proof,description):
    if n>1:assert (Q/f'pass-{n-1}.json').exists()
    files={}
    for rel in proof:
        f=Q/rel
        assert f.stat().st_size>0,rel
        files[rel]=hashlib.sha256(f.read_bytes()).hexdigest()
    save(Q/f'pass-{n}.json',dict(stage=n,checkedAt=datetime.datetime.now().astimezone().isoformat(),scope=description,files=files));record('stage-'+str(n),scope=description);print('stage',n,description)

def first():
    baseline=load(Q/'baseline.json');st=load(Q/'tide-v001-proof.json');assert st['frames']==540 and not st['audio'] and not st['warnings'] and st['review']=='pass'
    assert 'STYLE_PACK' in (Q/'tide-assemble-no-pack.log').read_text()
    projects=baseline['projects'];issues=[]
    for f in sorted(Path('workbench/js').glob('*.js')):
        s=f.read_text();themes=[]
        for rx,action in [('复制.*指令|发到对话|发给 Agent','只保留跨会话手动交接'),('setInterval|setTimeout','重查刷新条件和草稿保护'),('feedback|批注|修改意见','共用意见状态与版本标识'),('styleRef|配方|素材','放在选材时打开'),('approve|验收','保留本人决策')]:
            if re.search(rx,s):themes.append(action)
        issues.append(f'| {f.name} | {"、".join(themes) or "保留现有入口，随使用场景打开"} |')
    (Q/'pages.md').write_text('| 界面模块 | 对应建议 |\n|---|---|\n'+'\n'.join(issues)+'\n')
    rules=[]
    for x in (Q/'constraints.md').read_text().splitlines()[2:]:
        path,ln,s=x.strip('|').split('|');category='复查上下文，保留现状'
        for rule,action in [('版权|许可|授权|外传|权限|审批|批准|真实性|捏造|隐私','保留，用户权利与授权'),('STYLE_PACK|海报|模板|风格|字幕复读|必答|过冲|三方向|PPT|统一摄影|构图','按题材参考，取消通用审美强制'),('复制|发给 Agent|对话','移出默认返修流程'),('指纹|校验|门禁|静止|STATIC|BLANK|素材|字幕|检查|时间|音频|播放|缓存|同步|帧|快照|SHA|ARTIFACT|渲染','程序承担，区分错误与回看提示'),('手工|手动|记录|整理|登记','合并进制作步骤')]:
            if re.search(rule,s):category=action;break
        rules.append(f'| {path} | {ln} | {category} |')
    (Q/'rule-routing.md').write_text('| 文件 | 行 | 初筛处理方向 |\n|---|---|---|\n'+'\n'.join(rules)+'\n');assert len(rules)==baseline['flags']
    obs=[json.loads(x) for x in (Q/'events.jsonl').read_text().splitlines()];a=next(x for x in obs if x['step']=='tide-create');b=next(x for x in obs if x['step']=='tide-render-a');span=(datetime.datetime.fromisoformat(b['at'])-datetime.datetime.fromisoformat(a['at'])).total_seconds()
    (Q/'01.md').write_text(f'''# 第一批  ·  实际制作与流程体检

[文件清单](inventory.md)  ·  [规则原文](constraints.md)  ·  [逐项分流](rule-routing.md)  ·  [接口](operations.md)  ·  [页面](pages.md)  ·  [历史工程](history.md)  ·  [运行记录](events.jsonl)

覆盖 {baseline['count']} 个源文件或说明、{baseline['ops']} 个登记操作、{len(issues)} 个页面脚本、{len(projects)} 个带配置的历史项目。规则检索有 {len(rules)} 处命中。清单按文本初筛，包含重复和正常检查。下面的决策基于实际调用与代码核对。历史记录中的 approved 沿用原状态，不能推断审美认同。

| 范围 | 发现与处理 | 验证方式 |
|---|---|---|
| AGENTS、CLAUDE、启动与历史教训 | 原有长清单每次注入，外层经验仍要求三选一与海报化。保留授权、真实核验和项目入口，专项说明按需读取。 | 轻量试拍时检查实际加载内容 |
| 学习、建风格、晋升 | 三项属于专项任务，晋升仍需本人决定。把试验经验留在项目中。 | 跨项目隔离测试 |
| 制作与修订 | 视觉项目可无口播。已分镜且自包含 HTML 的项目实际被 STYLE_PACK 拦截。去除文档依赖，保留缺文件、授权、时长、脚本检查。 | tide-assemble-no-pack.log 及第二批同场复测 |
| 画面与配方 | 早期作品偏重模板，历史验收无法证明固定风格更好。保留三种现有引擎，开放无模板路径。 | 新作品按相同时间基准对照 |
| 渲染与检查 | 导出器并行进程逐帧推进完整时间轴，时间轴已有缓存，画面尚无片段级复用。仅对明确独立的片段缓存。静止是回看提示，不能删去完整性终检。 | 等价帧校验、篡改与中断测试 |
| 素材与配音 | 搜索对整句命中少，现有来源、音轨检查可复用。对相同原件和不同准备参数独立测冷热耗时。 | 命中、失效及重复准备测试 |
| 审片 | 一页可接收状态，待办与批注有两个入口。制作端读取后仍需逐条接手，两个会话会同时看见待处理项。 | 原子接手、旧窗口、音画同步、退回与重开 |
| 工具接口 | task.note 用 text，task.deliver 用 note。studio 要路径，ops 要编号。试制时两次错误都已复现并恢复。统一制作调用，保留原接口兼容性。 | 记录失败与修复后的调用 |

## 首片

[潮汐来信](../../{st['file']})  ·  [十二帧](tide-v001.jpg)  ·  [原始终检](tide-v001-review.log)

建单到导出返回约 {span:.1f} 秒，包含创作、文件准备和两次参数纠错。渲染及终检命令 {b['seconds']} 秒。全片 1920×1080、30 帧、无声，解码与哈希匹配。船从左下驶入中景，日轮升高后倒影与船身在中后段交汇。前半段反光密度偏高，下一版减少暗部亮斑。画面检查基于抽帧，无独立外部审阅人，保留作者验收权。整片制作时间不等于首个试拍时间，效率目标须同条件测量。
''')
    op('tide-v001-deliver','task.deliver',taskId=load(Q/'tide.json')['id'],version='v001',note='无声长镜头，纸船从晨光下漂过。')
    close(1,['01.md','pages.md','inventory.md','rule-routing.md','history.md','operations.md','tide-v001-deliver.log','tide-v001-proof.json','tide-v001.jpg'],'原流程实片、门禁复现、历史导出清点、技术终检和抽帧检查')
if __name__=='__main__':first()
