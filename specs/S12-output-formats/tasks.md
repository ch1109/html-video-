# S12 输出格式补齐 — 任务（tasks.md）

> 状态：**已确认（2026-12-09，Q1–Q5 按建议）**。顺序：先用试片验证可行性，再实现透明成片，然后做作品包，最后用两条样例验收。

## T0 规格确认与可行性试片
- [x] T0.1 用户确认 Q1–Q5；把三份文件的状态头改为「已确认」（2026-12-09，按建议）
- [x] T0.2 三个引擎各做一条 3 秒透明试片（根节点不铺底，带半透明阴影），用 ffprobe 和 alpha 统计核实输出确实透明；结果记入 `evidence/t0-spike.md`
- [x] T0.3 HyperFrames 的 `snapshot` 能否保留透明（决定渲染前检查的抽帧方式）
- [x] T0.4 HyperFrames 作品展开内联、加入运行时后，能否双击离线播放，画面与 MP4 是否一致（决定 R3.6 里 hyperframes 做还是标为不支持）
- [x] T0.5 安装 fontTools（须 Q4 允许），锁定版本；用 TASK-20261208-01 实测子集化后的体积（见 `evidence/t0-spike.md`：三引擎均通过，hyperframes 作品包可行，字体 17 MB → 194 KB）

## T1 透明项目（R1）
- [x] T1.1 `delivery.alpha` 和 `previewBackground` 字段：schema、`project.update_meta`、指纹、已批准项目拒绝修改
- [x] T1.2 渲染前检查：`ALPHA_OPAQUE` 阻断；对比度检查在中灰底上评估并在报告中注明
- [x] T1.3 `studio.brief` 给透明项目加创作约束一节；测试：路径存在、只对透明项目出现

## T2 透明成片（R2）
- [x] T2.1 `tools/alpha.py`：由母版派生审片版、alpha 统计、三底联系表
- [x] T2.2 导演引擎：`export_html_video.mjs --alpha` 分支，`engines/html_director.render` 接入
- [x] T2.3 hyperframes 和 remotion 两个引擎接入（按 T0 结果；不通过的如实报 `ENGINE_UNSUPPORTED`）
- [x] T2.4 `render.py`：导出条目写入 `alphaMaster`；`check_output` 追加五项 alpha 检查，`blank-run` 改用预览底色
- [x] T2.5 交付包与审片页：放入母版，显示下载链接和三底联系表；e2e 断言
- [x] T2.6 单元测试与集成测试（三种合成 alpha 片段，以及 `ZZ-PYTEST-S12-ALPHA` 临时项目）

## T3 HTML 作品包（R3）
- [x] T3.1 `tools/html_package.py build`：资源收集、字体子集化（WOFF2）、AAC 音频、JSON 内嵌与 fetch 垫片、路径改写、说明注释
- [x] T3.2 播放器外壳：缩放、音频时钟、控件、键盘、首帧和播放按钮
- [x] T3.3 `verify`：断网打开、请求拦截、逐幕 SSIM、隐私扫描、体积判定；用真实任务校准 SSIM 阈值（改为与源工程无损截图比较 ≥0.99，MP4 比较 ≥0.90 只防版本错配）
- [x] T3.4 hyperframes：调用 HyperFrames 自带的 `bundleToSingleHtml`，再内联字体和音频；播放器走 `__player` 接口（T0.4 已通过）
- [x] T3.5 注册 `project.export_html_package`（长任务）和 `project.alpha_sheet`；版本绑定，指纹不一致报 `VARIANT_STALE`
- [x] T3.6 单元测试与集成测试

## T4 验收样例（R4.4）
- [x] T4.1 透明叠加片 `PROJECT-S12-ALPHA-SAMPLE`：约 10 秒，标题花字 + 人名条，STYLE-002；渲染出母版与审片版，终检通过，Agent 看过三底联系表并写下结论
- [x] T4.2 TASK-20261208-01 v002 的作品包：verify 通过（SSIM、零外部请求、隐私扫描）

## T5 实际软件实测（R4.2、R4.3，按 Q2 决定执行人）
- [~] T5.1 （Claude 用 Apple 解码栈替代验证，发现并修复颜色标记问题；FCP 界面实测**待用户**，见 evidence/t5-software.md）Final Cut Pro：导入母版，放在彩色画面上方，检查透明、边缘、音画同步和时长；截图存入 `evidence/`
- [ ] T5.2 （**待用户**：本次会话 computer-use 不可用）Premiere Pro 2024：同上（如果 Q2 决定由用户来做，就标为待用户）
- [~] T5.3 （Chrome 由 Claude 实测通过；Safari **待用户**：没有开启「允许远程自动化」）Safari 双击打开作品包：能播放、拖动，有声音；Chrome 同样检查；截图留证
- [x] T5.4 每条记录都写明执行人（用户本人还是 Claude）；发现暗边或兼容问题时，按 design §5 的预案处理后重测

## T6 收尾
- [x] T6.1 全量回归：pytest、min_regression、validate_recipes、e2e_workbench
- [x] T6.2 ADR-015（各引擎支持矩阵、SSIM 阈值、alpha 处理结论）、README、PROJECT.md 踩坑记录、AGENTS.md 交付一节补一句；勾选本文件
- [x] T6.3 向用户交付：两条样例，以及待用户审看的事项
