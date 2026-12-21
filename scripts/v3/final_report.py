"""Close the local release only if staged evidence, fresh tests and media all agree."""
import re
import subprocess
import sys
from xml.etree import ElementTree as ET
from pathlib import Path
from session import Q, ROOT, load, save
from checkpoint import close
from verify_candidate import receipts, inspect, source_hashes


def main():
    assert __debug__
    suite = Q / 'candidate/suite.log'
    print(suite.read_text()[-680:])
    xml = Q / 'candidate/regression.xml'
    assert xml.exists() and (Q / 'candidate-browser.log').exists(), '等待回归完成'
    all_tests = ET.parse(xml).findall('.//testcase')
    assert len(all_tests) >= 697 and not any(t.find(k) is not None for t in all_tests for k in ('failure','error','skipped'))
    assert f'{len(all_tests)} passed' in suite.read_text()
    browser = (Q / 'candidate-browser.log').read_text()
    print(browser[-420:])
    assert 'workbench-w4-full-passed' in browser
    assert all('PASS:' in (Q / f'browser-{n}.log').read_text() for n in ('production_artwork','shot_plan'))
    assert 'phone and desktop OK' in (Q / 'package-browser.log').read_text()
    assert sum(receipts(6)) == 41
    cuts = inspect()
    assert len(cuts) == 14 and sum(r['frames'] for r in cuts) == 15111
    assert cuts == load(Q / 'verified-cuts.json')
    assert sum(r['verdict']=='pass' for r in cuts if r['latest']) == 4
    bench = load(Q/'repeat/bench.json')
    assert all(bench['local'][k] == bench['fresh'][k] for k in ('audio','pixels'))
    assert bench['repair']['pixels'] == bench['resume']['pixels'] == bench['global']['pixels']
    assert bench['local']['rendered'] == [2] and bench['voice']['rendered'] == []
    assert bench['voice']['audio'] != bench['label']['audio']
    shots = load(Q/'retention.json')
    assert all(r['afterBytes']==0 and not r['skipped'] for r in shots)
    assert sum(r['preserved'] for r in shots) == 287
    assert sum(r['removedBytes'] for r in shots) == 17697283109
    handoff = load(Q / 'live-revision.json')
    assert handoff['submitted']==3 and handoff['revision']['rendered']==[2] and not handoff['userApproved']
    assert all(z['state']=='similar' for z in handoff['areas'])
    assert load(Q/'legacy-clone.json')['status']=='awaiting_review'
    first = load(Q/'first-view.json')
    assert len(first['trials']) == 3 and all(r['meanLumaError'] < 1 for r in first['trials'])
    med = first['medianSec']
    lens = {x['focus']:x['chars'] for x in load(Q/'context-size.json')}
    assert lens['sketch'] < lens['full'] and lens['revise'] < lens['full']
    subprocess.run(['git','diff','--check'],check=True)
    save(Q / 'source-hashes.json', source_hashes())
    (Q/'07.md').write_text(f'''# 第七阶段 · 兼容性、恢复与交付

[看片室](index.html) · [使用指南](../../specs/V3/README.md) · [成片索引](verified-cuts.json) · [源码摘要](source-hashes.json)

本机候选版通过工程自测。六条作品均等待作者观看。首轮 [测试原始记录](suite.log) 为 688 通过、2 失败。旧断言把等待接手显示成修改中，也要求刚提交的意见出现在跨项目偏好里。现已按提交、领取、用户确认三个不同状态核对。新增对旧版和指定意见的等待、二次交付、清理与并发保护测试。

[最终回归](candidate/suite.log) 共 {len(all_tests)} 项通过，0 项失败，0 项跳过。[逐项结果](candidate/regression.xml) · [工作台全流程](candidate-browser.log) · [分镜同步](browser-production_artwork.log) · [镜头方案](browser-shot_plan.log)。工作台浏览器测试在隔离目录中模拟制作方与验收。真实项目没有写入模拟验收。

[历史核对](legacy.json) 包含 28 个配置工程与 4 个推断工程。113 个已有导出的视频流可读取，108 个有先前记录的 SHA-256 全部一致，5 个缺少旧摘要。[隔离重导出](legacy-clone.json) 从一部旧工程的副本完成修改、预览、检查、渲染及解码。原页使用运行时钟，逐帧重现存在差异风险。没有对 32 个历史工程全部重新渲染。

| 实验 | 结果 | 适用范围 |
|---|---|---|
| [开工资料](context-size.json) | 完整 {lens['full']} 字符，试拍 {lens['sketch']}，返修 {lens['revise']} | 同一片名、项目和查询，完整模式受默认篇幅限制 |
| [首次看到指定片段](first-view.json) | {med['full']:.3f} 秒 → {med['take']:.3f} 秒 | 现成 1080p 工程，完整 18 秒与局部 4 秒各三次取中位数。对照 120 帧缩小亮度，平均差 0.197/255 |
| [独立镜头复测](repeat/bench.json) | 全部重算 {bench['fresh']['wallSec']:.3f} 秒，改单镜 {bench['local']['wallSec']:.3f} 秒 | 同一 4.5 秒工程，解码后画面和声音摘要一致。全局改动、缓存损坏及中断恢复均重验 |
| [实际返修](live-revision.json) | 同一组三条意见接手由 3 次调用减至 1 次 | 隔离工程实际重新生成两版，第二镜改字，首尾镜复用，两处保留区域抽样相近。仅统计接手环节 |
| [清理记录](retention.json) | 清理 56 对可再生片段与记录，释放 17,697,283,109 字节 | 限本次六个样片工程。其余 287 个文件清理前后摘要相同，包含所有 14 个版本。下次渲染需重建缓存 |

[离线包清单](screening.json) 覆盖六部初稿、六部最新稿、封面和播放器。[解压后测试](package-browser.log) 逐片验证播放、跳转、对照与切换，检查手机和桌面两种视口。中间版本和源文件保存在本机工程。全部数字限于本次实测环境。

批注等待依赖活跃制作会话。框选比对只抽样，不追踪物体。两条中文配音存在 [七处转写差异](listen.md)，由作者复听。独立外部审片人未参与。保留这次结果时可在仓库根目录运行 .venv/bin/python scripts/v3/verify_candidate.py 核对各阶段记录、源文件和交付版本。之后如继续修改工程或批准作品，核对程序会报告与本次快照的差异。
''')
    stages = [('流程体检','原流程制作、拦截条件和历史工程'),('动态试拍','无声、中文口播、粒子动画'),('局部重算','画面和声音等价、恢复、素材准备'),('审片返修','拖框、接手、退回与对照'),('偏好管理','可编辑、可停用、按适用范围读取'),('实际制作','六条原创片，14 个独立导出版本'),('兼容与交付',f'{len(all_tests)} 项测试通过，离线包解压播放通过')]
    lines = ['# AI Video Studio V3.0 · 七阶段交付记录', '',
             '[打开看片室](index.html) · [离线看片包](AVS-V3-screening.zip) · [一页看六部片](current.jpg) · [使用和恢复指南](../../specs/V3/README.md)', '',
             '七个阶段已按顺序完成工程自测。看片室可切换初稿与最新稿，跳到改动位置。需要写意见时，在工作台打开「我的作品」。', '',
             '| 阶段 | 验证范围 | 证据 |','|---|---|---|']
    for n,(title,scope) in enumerate(stages,1):
        lines.append(f'| [{n} · {title}](0{n}.md) | {scope} | [验收记录](pass-{n}.json) |')
    lines.extend(['','[六片逐项说明与源工程](06.md) · [配音复听](listen.md) · [技术复测与首轮失败原因](07.md)','',
        '四部最新稿的自动审片结果为通过。《一百杯之后》68.40 秒和《来信如何变成声音》34.17 秒短于试制时拟定的 70 秒和 36 秒，系统保留了节奏提醒。两条中文配音使用本机合成语音。六部均为候选作品，待作者验收。',''])
    (Q/'STATUS.md').write_text('\n'.join(lines))
    for f in [Q/'STATUS.md',Q/'07.md',ROOT/'specs/V3/README.md',*(Q/f'0{i}.md' for i in range(1,7))]:
        for link in re.findall(r'\]\(([^)]+)\)',f.read_text()):
            if link=='pass-7.json' or link.startswith(('http','#')):continue
            assert (f.parent / link).exists(), (f,link)
    proof=['07.md','STATUS.md','candidate/suite.log','candidate/regression.xml','candidate-browser.log','browser-production_artwork.log',
           'browser-shot_plan.log','verified-cuts.json','source-hashes.json','legacy.json','legacy-clone.json','context-size.json',
           'first-view.json','repeat/bench.json','live-revision.json','retention.json','screening.json','package-browser.log','current.jpg','listen.md','listen.wav']
    close(7,proof,'历史兼容、真实局部返修、首个预览耗时、缓存保护、全量回归与离线看片验证')
    subprocess.run([sys.executable,'scripts/v3/verify_candidate.py'], check=True)


if __name__=='__main__':
    main()
