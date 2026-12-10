# S14 工作台改版 — 任务（tasks.md）

> 状态：**已实施**（走查由 Claude 模拟，待用户本人走查） ｜ 需求：`requirements.md` ｜ 设计：`design.md`
> 规则：每个功能单元一次原子提交，只 `git add` 本阶段文件（同日另一会话在并发实现 S13-P2）。改 UI 后跑 `baseline-ui`，表单与弹窗跑 `fixing-accessibility`。

## M1 打通版本、分镜、旁白、批注
- [x] T1.1 元数据推断统一：`first_cut._load_project_cfg` 复用 `_infer_director_meta`；根目录 `script.txt` 回退；首版渲染一步认 `_collect_exports`
- [x] T1.2 写保护：归档项目与无 `project.json` 项目的分镜保存、草稿快渲、cue 保存返回 `409 PROJECT_READONLY`
- [x] T1.3 `tools/project_timeline.py` + `GET /api/projects/<pid>/timeline` + 操作 `project.timeline`；director 指纹纳入 storyboard（兼容旧记录）
- [x] T1.4 分镜页：去掉默认模板、缺失状态与「按幕生成草稿」、页头版本绑定
- [x] T1.5 跨页互跳：审片「在分镜中打开此处」、分镜「在审片中看此镜」
- [x] T1.6 批注：点位置、自动截图、正确版本、旁白句；高级字段折叠，作用范围开关
- [x] T1.7 对照：待确认入口默认 ±2 秒循环；`tools/version_diff.py` + 操作 `project.version_diff` + 对照页差异条
- [x] T1.8 质检缺记录说明；交付区按用途列出；HTML 作品包生成按钮
- [x] T1.9 全片关键帧（联系表改造）

## M2 单镜头精修
- [x] T2.1 `AVS:CUES` / `AVS:TEXT` 约定写入 `director-craft.md`；`tools/director_cues.py`（解析、校验、原子写回）+ 单测
- [x] T2.2 小样迁移 CUES（原项目，SSIM 1.0 证据）
- [x] T2.3 实时舞台：`/preview/<pid>/stage.html` 注入桥接 + `tools/runtime/avs_clock.js`；审片页 HTML 模式改用桥接
- [x] T2.4 分镜页四区重做（脚本｜舞台｜检视器｜时间线，波形缓存）
- [x] T2.5 cue 保存 API + 操作 `project.cues_get` / `project.cues_set`；保存后进入 revising；「出新版本」后直达对照
- [x] T2.6 验收演示（克隆项目，Claude 执行，非用户本人；证据 `evidence/t2.6-acceptance.md`）
- [x] T2.6b e2e J9（点镜头 → 改 cue → 舞台带覆盖值重载 → 保存只改这个数 → 进入修订、页头变为可出新版本；出版 → 对照因整片渲染耗时由 T2.6 实证覆盖）

## M3 风格、配方、参考可试用
- [x] T3.1 配方中文意图名 + 循环预览批量生成 + 并排试两个配方、只改本镜
- [x] T3.2 风格合卡 + 成片片段主视觉
- [x] T3.3 参考条目绑定原片时间段、循环、只借用某维度
- [x] T3.4 素材首屏预览与「加入本镜 / 替换」
- [x] T3.5 素材卡直接调用工具 + 前后对比

## M4 任务页与首页
- [x] T4.1 任务 `firstDeliverable` / `sampleRange` + brief；任务卡改造与执行者状态
- [x] T4.2 首页：待我处理、我的作品 / 标杆与测试、单一主按钮、更多菜单
- [x] T4.3 运行分析：统计范围说明、「未采集」与 `$0.00` 分开

## 收尾
- [x] ADR-017、README、PROJECT.md、全量回归（2026-12-10：pytest 576 通过；min_regression 10/10；validate_recipes 15 个配方 0 错误；e2e 含 J9 通过）
