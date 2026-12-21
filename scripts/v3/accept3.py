from checkpoint import *
d=load(Q/'bench.json');m=load(Q/'material.json');print('cached',[(k,v['wallSec']) for k,v in d.items()]);print(m)
assert d['repair']['pixels']==d['global']['pixels']==d['resume']['pixels'];assert d['local']['pixels']==d['fresh']['pixels'] and d['local']['audio']==d['fresh']['audio'];assert d['voice']['rendered']==[] and d['label']['rendered']==d['local']['rendered']==[2];assert d['voice']['audio']!=d['label']['audio'];assert d['voice']['pixels']==d['label']['pixels'];assert ' passed' in (Q/'backend-tests.log').read_text() and 'failed' not in (Q/'backend-tests.log').read_text()
rows='\n'.join(f"| {k} | {v['rendered']} | {v['reused']} | {v['wallSec']} |" for k,v in d.items())
(Q/'03.md').write_text(f'''# 第三批 · 局部重算和素材准备

同一 960×540、30 帧、4.5 秒工程含三个独立镜头，先改文字，再换声音，再移动中间一镜。对最后一次修改，用相同输入强制全片重算，对比解码后的全部像素和音频哈希。两项一致，局部处理节省 {100*(1-d['local']['wallSec']/d['fresh']['wallSec']):.1f}%。这是合成阶段的单次测量，不能推算整条制作周期。更换全局配色时三镜都失效。中断首镜后恢复，损坏缓存后全部重建，两次结果均与重算相同。

| 场景 | 重做镜头 | 复用镜头 | 秒 |
|---|---|---|---|
{rows}

[输出哈希](bench.json) · [素材准备](material.json) · [自动测试](backend-tests.log)

原始素材按内容、目标宽度、截取时间和类型区分。不同路径的相同素材保留来源记录。缩略图、保留透明度的 PNG、48 kHz 单声道 WAV 合计冷处理 {sum(x['cold'] for x in m):.3f} 秒，重复 {sum(x['warm'] for x in m):.3f} 秒。原件不变，衍生物损坏后重新生成。中文检索加入本地短语召回，许可和标签仍先过滤。

片段缓存限显式声明的独立、自包含、确定性 Canvas。普通网页、透明母版、依赖播放顺序的项目沿用已有路径。完整合成和终检仍运行。项目内 .render-cache/shots-v1 保存可再生的无损片段，体积随版本增加。''');close(3,['03.md','bench.json','material.json','backend-tests.log'],'局部与全片像素音轨一致、恢复、损坏隔离、素材准备和异常测试')