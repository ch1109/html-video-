from checkpoint import *
logs=['claim-tests.log','review-python.log','review-browser.log']
for f in logs:
    s=(Q/f).read_text();print(f,s[-600:]);assert ('full-passed' in s if f.endswith('browser.log') else ' passed' in s and 'failed' not in s)
(Q/'04.md').write_text('''# 第四批 · 从框选到对比

首页可直接进入新建、进度、待处理与作品。暂停后点选或拖动框选，注明一刻、一段或全片，可选择保留范围。标记保留的意见由制作端对照原版与修订版取样。区间抽五个时间点，缩到 96×54 核对色差，并排结果以本人观看为准。它不能保证逐像素锁定，也无法跟踪移动主体。

浏览器测试在隔离工作区覆盖新建、定位、拖框、重载、重复提交冲突、返修、退回、并排切换声音、再次修改、验收和打包。测试采用模拟制作端。另用实际批注接口验证两路并发接手、提交后唤起正在等待的读取操作、旧版留待核对。接手操作的 waitSec 最长 30 秒，活跃制作会话可以续等。已退出会话没有接收进程，工作台提供「接着改」的恢复提示。未启动常驻代理。''')
close(4,logs+['04.md'],'浏览器全流程、并发接手、保留区域、人工确认及离线恢复检查')