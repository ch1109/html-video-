# S7 多引擎与工具箱 — 需求（requirements.md）

> 状态：**已确认（2026-12-07）** ｜ 设计：`design.md` ｜ 任务：`tasks.md` ｜ 规范来源：`PRD.md` §12.1（Remotion 原为备选）、`AT-10`、`AGENTS.md` 隐私红线

## 0. 用户原话与已确认决策

> 「工作台我希望集成 remotion 也作为前端工作台之一，然后收集一下 github 目前中辅助剪辑视频、制作动效、确定风格的各种优质高星开源项目和 skill 也集成进来作为工具」

| 编号 | 决策（2026-12-07，用户在问答中选定） |
|---|---|
| D1 | Remotion 许可：用户属于「个人或总人数 ≤3 人」，使用免费许可（Remotion License）。ADR 记录依据和核实日期 |
| D2 | 集成深度：**完整第三引擎**，与 HyperFrames 地位相同 |
| D3 | 开源工具和 skill：**分级评估后接入**。先建目录，逐个实测；只有实测有收益的才接入。由 trial 转为 adopt 前须向用户汇报结论 |
| D4 | 排期：先修 W3b-T1 交付取片缺陷，再做本阶段；W3b 其余部分放在 Remotion 之后 |

## 1. 功能需求

### R1 引擎注册表
现有 `hyperframes` 和 `html-director` 两个引擎收拢进统一的注册表，**行为零变化**。CLI、门禁、工作台和 Agent 提示词都从注册表读取引擎能力，不再在各处硬编码。

### R2 Remotion 引擎
1. 新建项目时可以选择 `engine: "remotion"`（React/TSX）。分镜、tokens、检查、预览、渲染、终检、审片、Agent 修订与首版、交付全流程可用。
2. 只用 CLI（`studio.py`）就能完整出片（AT-10）。
3. 工作台可以按项目打开 Remotion Studio。
4. 依赖版本精确锁定；不设置 licenseKey；运行时不外连。不外连以实测为准，不凭文档断言。
5. Agent 仍然只能通过 `studio.py` 子命令操作，写权限只到本项目目录。

### R3 Remotion 官方 skill
在通读、锁定版本、注明许可之后，提供给工作台的 Agent 使用。skill 中直接调用 npx 的写法，一律改为通过 `studio.py` 执行。

### R4 开源工具与 skill 目录
1. 建立 `system/toolbox/catalog.json` 和 `TOOLBOX.md`，覆盖剪辑、动效、风格、skill 四类。每个条目记录星标、许可、最近更新、用途、与现有工具的重叠、隐私风险和评级。
2. 每个 trial 条目出一份评估单，内容包括：隔离安装、隐私实测、固定样本对照、结论。
3. 评为 adopt 的工具须满足：有薄封装、经 `_privacy` 调用、版本锁定、CLI 可以独立运行，并在工作台「工具箱」页中可见、可运行。

## 2. 非目标
- 不把 14 个 HTML/GSAP 配方转写成 TSX。TSX 配方放到二期另起规格。
- 不安装需要外传数据或调用云端模型的工具和 skill。
- 不改已批准的风格和项目。

## 3. 验收

| 编号 | 内容 |
|---|---|
| S7-A1 | 注册表重构后，全量 pytest、`min_regression.py`、`e2e_workbench.mjs` **不改任何断言**即全部通过 |
| S7-A2 | 同一份脚本和配音，用 hyperframes 和 remotion 各出一条片，均只用 CLI 完成；对比效果、耗时和可编辑性，结论写入 ADR-010 |
| S7-A3 | render、still、studio 运行期间抓取外连记录，没有非本机连接 |
| S7-A4 | 在工作台里打开 Remotion Studio；remotion 项目完成审片对照、一轮 Agent 修订、交付草案包 |
| S7-A5 | 工具目录完整；每个 trial 有评估单；adopt 项有单测和一次真实运行记录 |
| S7-A6 | 真实使用由 Claude 模拟真实用户走查，文档注明「非用户本人确认」 |
