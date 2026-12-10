# ADR-010 · S7 Remotion 第三引擎与引擎注册表

- **日期**：2026-12-07
- **状态**：已实施（S7 批次 B–H），全量单测、最小回归、工作台 E2E 通过；对照片待用户审看
- **前置**：ADR-007/008/009（工作台、Agent 修订、交付）；规格 `specs/S7-engines-toolbox/`

## 1. 背景与用户决定

用户希望把 Remotion 集成为工作台引擎之一，并分级接入 GitHub 上的剪辑、动效、风格类开源工具与 skill。2026-12-07 用户确认：

- **许可**：用户属于 Remotion License「Free License」适用对象（个人 / ≤3 人营利组织），可免费商用；
- **深度**：完整第三引擎（分镜、tokens、检查、渲染、审片、Agent、交付全部打通，可在工作台打开 Remotion Studio）；
- **工具**：先评估后接入，trial → adopt 前须向用户汇报由用户决定（批次 I，尚未开始）。

## 2. 许可依据

- 锁定 `remotion` 及 `@remotion/{cli,renderer,bundler,fonts}` **4.0.549**（仓库根 package.json 精确版本）。
- 许可全文取自 `remotion-dev/remotion@v4.0.549` 仓库根 LICENSE.md，收录于 `.claude/skills/remotion-avs/vendor/LICENSE-remotion.md`。
  Free License 适用：个人、≤3 名员工的营利组织、非营利组织、评估期；允许商用制作视频与图片。
- LICENSE.md 注明 **Remotion 5.0 将调整许可**。本仓库暂不升级到 5.x；升级前须重新核对条款并经用户确认。
- 若用户组织规模超过 3 人，需改购 Company License。届时应修改本 ADR，**不需要改代码**。
- **不设置 licenseKey**（实测源码：licenseKey 为 null 时渲染不上报使用事件；传 `free-license` 仍会上报），`tools/_remotion.py` 禁止 `--license-key` / `--api-key`。

## 3. 架构决策

### 3.1 引擎注册表（零行为变化重构）
- **注册表**：`tools/engines/registry.py` 汇总 hyperframes、html-director、remotion 三个 `EngineSpec`。每个引擎提供：
  - 指纹与门禁（implemented / checked）；
  - 预览、检查、渲染；
  - 可选的骨架（scaffold）、装配（assemble）、Studio 启动；
  - 能力声明（supports）、timing 输出位置（timing_file）、给 Agent 的说明（agent_brief）。
- **调用方**：CLI（studio / render / project_state / first_cut）、工作台 API（`GET /api/engines`）、前端与 Agent 提示词统一查注册表，不再写死 `if engine == ...`。
- **验证**：先写特征测试固定原行为，迁移后不改任何既有断言即全部通过。

### 3.2 Remotion 工程约定
- 位置：`projects/<PID>/remotion/`。内置空 `package.json {"private": true}`，把 remotionRoot 定在项目内；依赖统一由仓库根 `node_modules` 提供，因此工程**必须位于仓库内**，否则明确阻断。
- **生成物**（`src/generated/`，禁止手改）：
  - `plan` 生成 `timing.ts`，与 HTML 引擎的 `timing.js` 同源于 `build_timing`；
  - `assemble` 生成以下文件：
    - `tokens.ts`、`fonts.ts`：字体从 `public/fonts` 本地加载，并核对 sha256；
    - `project.ts`；
    - `scenes.ts`。

  `assemble` 还会复制音轨到 `public/`，并为新幕补占位组件。
- **可编辑**：`src/scenes/SCxx.tsx`、`components/`、`Video.tsx`。
- **检查**：依次执行三项，报告带 Remotion 指纹，检查后工程被改动即判 STALE_CHECK：
  1. tokens lint，在 HTML 规则之外新增确定性规则，阻断 `Math.random`、`Date`、`setTimeout`、CSS `animation` / `transition`；
  2. tsc 类型检查；
  3. bundle + compositions，核对 `Main` 的尺寸、帧率、总帧数与交付规格和分镜一致。
- **预览与渲染**：preview 按每幕中点帧生成 still；render 输出 h264。导出登记、成片终检、审片、交付复用既有链路，与引擎无关。

### 3.3 隐私（实测）
| 环节 | 措施 / 结论 |
|---|---|
| Node 服务端外连 | `NODE_USE_ENV_PROXY=1` + 本机死端口代理（`_privacy.NODE_OFFLINE`）。实测 https 与 fetch 立即失败，阻断了 Studio 向 registry.npmjs.org 查更新 |
| 监听地址 | Remotion Studio 与 webpack lazyCompilation 写死监听全部网卡。通过 `tools/node_loopback_only.cjs` 预加载改为 127.0.0.1，并用 lsof 实测验证 |
| 浏览器 | 固定使用本机 Chrome Headless Shell（`--browser-executable`），不自动下载 |
| render / still / compositions | 运行期间 lsof 未见任何非本机连接 |
| Studio 页面（运行在用户浏览器，不受 Node 断网约束） | 用 puppeteer 拦截（只记录、不放行）：打开时向 `bugs.remotion.dev/api/4.0.549` 查询已知缺陷，只带版本号，没有开关可关；仅在时间轴字体字段中编辑字体时请求 fonts.googleapis.com；Ask AI 已用 `--disable-ask-ai` 关闭。以上外连均如实写入工作台任务日志 |

### 3.4 Agent 与 skill
- 新增项目级 skill `.claude/skills/remotion-avs`：一个中文路由 skill，写明本仓库对 Remotion 官方方法论的覆盖规则；`vendor/` 原样收录 v4.0.549 `packages/skills` 中已通读、且与已安装能力相符的 7 个文件（来源、摘要、未收录原因见 SOURCE.md）。
- 官方 best-practices 等 skill 要求直接运行 npx，与「一律经 studio.py」冲突，因此不原样安装。
- 实测（claude 2.1.337，`--setting-sources project`、dontAsk）：Agent 子进程可以发现并调用 `remotion-avs`；`allowedTools` 增加 `Skill(remotion-avs)`，子命令白名单增加 `preview`。
- 修订与首版提示词按引擎追加 agent_brief；hyperframes 与 html-director 的提示保持不变。

## 4. 双引擎对照（同一脚本、分镜与混音）

**偏差说明**：规划原定新建两个项目分别出片。HyperFrames 一侧直接沿用 `PROJECT-S4-REUSE-1` v002，因为它的脚本、配音、分镜完全相同，且不应改动既有项目；只新建了 `PROJECT-S7-RMT-CMP`。

| 维度 | HyperFrames（S4-REUSE-1 v002） | Remotion（S7-RMT-CMP v001） |
|---|---|---|
| 实现方式 | 两个配方（lightbox-dossier / lightbox-balance）参数化装配 | 导演直写 TSX：两个幕组件 + 跨幕光束 + 灯箱台 |
| 渲染墙钟 | 6.8 s | 6.31 s（含 bundle） |
| 成片 | 1080×1920，220 帧，0.73 MB | 1080×1920，220 帧，3.2 MB（默认 CRF，可调） |
| 终检 | needs-review：首帧黑；空白段 0.63 s + 1.23 s（转场处） | needs-review：首帧黑；空白段 0.4 s + 0.23 s |
| 可编辑边界 | 改配方参数（文本 / 数值）；画面结构由配方决定 | 任意改组件；Remotion Studio 时间轴逐帧查看；tokens 与时序由生成物约束 |
| 记忆点 | 两幕元素各自出现 | 同一道朱红光束扫过档案卡 → 平移旋转为天平横梁，秤盘挂在横梁两端随倾斜运动 |

对照图：`projects/PROJECT-S7-RMT-CMP/review/compare-hf-v002-vs-remotion-v001.png`（上排 HF，下排 Remotion，同帧号）。

**判断**（**由 Claude 做出，未经用户本人审看确认**）：Remotion 版的跨幕传递更符合 director-craft 中「用变化代替出现」的要求，转场空白也更短。代价是每条片都需要导演或 Agent 写代码，没有配方可以复用（TSX 配方列为二期）。两个引擎并存：

- 追求复用与批量时，选 HyperFrames 配方；
- 追求定制动效与 Studio 逐帧调试时，选 Remotion。

## 5. 后续

- 批次 I：工具目录与 trial 评估，adopt 前向用户汇报；
- 二期：TSX 配方（与现有 manifest 契约共用）、W3b 其余部分；
- 对照片待用户审看后，再决定是否把 Remotion 作为某类项目的默认引擎。

## 2026-12-10 后续决定（S13，用户授权 Claude 按推荐，见 `specs/S13-polish/decisions.md`）

- **不设 Remotion 为默认引擎**，按任务选择。第一条真实任务里 Agent 自己选了导演直写（ADR-014）。Remotion 适合数据或组件化场景。
- 二期 TSX 配方**搁置**（符合冻结工具扩张），等真实任务证明需要时再议。
