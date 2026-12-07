# S7 多引擎与工具箱 — 设计（design.md）

> 状态：**已确认（2026-12-07，用户审批规划即确认规格）** ｜ 需求：`requirements.md` ｜ 任务：`tasks.md`

## 阶段 0：W3b-T1 交付取片缺陷（先做，单独提交）

- **缺陷**：`tools/deliver.py` 读取的是 `exports[-1].get("file")`，而实际字段名是 `path`，于是总是退回到 `exports/*.mp4` 按文件名排序取最后一个。
- **修复**（按 `w3b-design.md` §4）：
  - 正式交付取 `approval.version`，草案交付或旧记录取最新版本；
  - 按 `exp["path"]` 定位文件，校验 sha256，不一致时报 `DELIVERY_VIDEO_MISMATCH`；
  - 删除按文件名排序的兜底；
  - `output_video.html` 的逻辑保持不变。
- **测试**：先在 `tests/test_deliver.py` 补 3 个失败用例，再修代码。

## 阶段 1：引擎注册表重构（零行为变化）

**问题**：目前引擎分支是散落各处的 `if engine == "html-director"`，涉及 studio.py（init choices、preview、check、doctor）、render.py、project_state._gate、first_cut.py、workbench_api（create_project 白名单、list_projects、detail、open_hf_studio）以及前端 projects.js 中写死的引擎列表。

**先写特征测试，再搬代码**：用现有项目加 mock 的 `_hf.run`，把指纹值、门禁 issue 文本、`render_meta.command` 和 engine 字符串都固定下来；搬完后这些输出必须逐字节一致。

**新增 `tools/engines/__init__.py`、`registry.py`，以及 `hyperframes.py`、`html_director.py`**：
- `tools/engines/` 目录已存在，里面的 `whisperx_runner.py` 是对齐引擎，在注释中注明它与本注册表无关。
- 门禁依赖的公共函数放进 `engines/_common.py`，避免与 studio 循环 import。
- `get(None)` 返回 hyperframes，与现有默认一致；未知 id 报 `UNKNOWN_ENGINE`。
- `project.json` 中只出现过 hyperframes 和 html-director 两个值，没有脏数据需要兼容。

每个引擎声明以下字段，现有两个引擎迁移进来，行为不变：
- `id`、`label`
- `fingerprint(proj)`：复用 `tools/_fingerprint.py`
- `implemented_gate(proj, cfg)`、`checked_gate(proj, cfg)`：从 `project_state._gate` 原样搬入
- `preview(proj)`、`check(proj)`、`render(proj, out, changes)`：从 studio.py 和 render.py 搬入
- `studio_cmd(proj, port)`：可以为 None
- `supports`：`{"recipes": bool, "assemble": bool, "firstCut": bool}`
- `agent_notes`：供修订提示词按引擎取用

**调用点改为查注册表**：
- `studio.py`、`render.py`、`project_state.py`、`first_cut.py`、`workbench_agent.build_prompt`；
- `workbench_api` 新增 `GET /api/engines`，前端 projects.js 的筛选和新建表单都从这个接口读取。

**验收**：全量 pytest、`min_regression.py` 和 `e2e_workbench.mjs` 不改断言就全部通过。

## 阶段 2：Remotion 引擎（完整第三引擎）

### 2.1 依赖与隐私
- 在根 `package.json` 精确锁定以下包，版本统一为 `4.0.549`（4.x，暂不跟进 5.0 的许可变更）：`remotion`、`@remotion/cli`、`@remotion/renderer`、`@remotion/bundler`、`react`、`react-dom`、`typescript`。
- 另外显式加入 `puppeteer-core`，补上 `export_html_video.mjs` 依赖它却没有声明的隐患。
- **新增 `tools/_remotion.py`**，参照 `_hf.py`：
  - 只调用 `ROOT/node_modules/.bin/remotion`；
  - 子命令白名单：`studio`、`render`、`still`、`compositions`、`bundle`、`browser`，拒绝 `lambda`、`cloudrun`、`upgrade`、`skills` 等；
  - 另配一个 `tools/remotion_probe.mjs`，用 `@remotion/bundler` 加 `selectComposition` 输出 composition 元数据 JSON；
  - 环境变量来自 `privacy_env`，并设 `BROWSER=none`。
- **不设置 licenseKey**：官方文档说明，不设置时服务端渲染不发送遥测。
- **外连实测**：不套 `sandbox-exec`，因为 HyperFrames 已经实测过 Chrome 在沙箱里会崩溃。改为在 render、still、studio 运行时用 `lsof -i` 或 `nettop` 抓外连。逐项确认：
  1. 有没有连 remotion.pro；
  2. Studio 有没有向 npm 查更新；
  3. Headless Shell 会不会自动下载。
  
  Headless Shell 只在 doctor 中显式执行一次 `browser ensure`，之后用 `--browser-executable` 固定路径。`_privacy` 中只登记实测确认过的开关。
- 在 `tools/_privacy.py` 的 TELEMETRY_OFF 中登记 Remotion，在 `studio.py doctor` 中加入版本锁检查。

### 2.2 项目结构（`projects/<PID>/`）
```
remotion/
  package.json        仅 {"private":true}：把 remotionRoot 定在项目内（否则落到仓库根，publicDir/缓存错位；需实测）
  remotion.config.ts、tsconfig.json   ← init 生成
  src/index.ts        registerRoot
  src/Root.tsx        <Composition id="Main" fps width height durationInFrames>（取自 generated/）
  src/Video.tsx       按 storyboard 的 Scene/Shot 排 <Sequence>
  src/scenes/*.tsx    导演直写
  src/generated/tokens.ts   ← compile_tokens 生成，禁止手改
  src/generated/timing.ts   ← emit_timing 生成，禁止手改（与 timing.js 同源）
  public/             → 软链或复制 assets/
```
- **依赖解析**：所有项目共用仓库根目录的 `node_modules`。Node 和 webpack 会从项目目录逐级向上查找，自然能找到，不需要另加 alias。
- **字体**：复用 OFL 中文字体。`assemble` 把字体复制进 `public/`；`generated/fonts.ts` 用 `loadFont(staticFile())` 加载。禁止使用 `@remotion/google-fonts`，因为它需要联网。
- **素材**：`assemble` 把 `mix.wav` 和素材复制进 `public/`，该目录加入 gitignore。

### 2.3 工具链改动
- `compile_tokens.py`：
  - 新增 `render_ts`，输出 `export const TOKENS = {...} as const`；
  - 同时生成 `fonts.ts`；
  - lint 的 `SCAN_EXT` 加入 `.ts`、`.tsx`；
  - 新增禁用规则：`Math.random`、`Date.now`、CSS 的 `animation` 和 `transition`、不在 token 中的字体族。理由是逐帧渲染要求结果确定，动画只能由 `useCurrentFrame` 驱动。
- `emit_timing.py`：在 `build_timing` 结果的基础上额外写出 `remotion/src/generated/timing.ts`，与 `timing.js` 同源。
- 新增 `remotion_fingerprint(proj)`，覆盖 `remotion/src/**`、`remotion.config.ts`、`assets/`（不含 vendor）。
- 注册表中的 remotion 引擎：
  - **implemented 门禁**：`remotion/src/index.ts`、`Root.tsx`、`generated/tokens.ts` 都存在。
  - **check**：
    1. 用 `tsc --noEmit` 做类型检查；
    2. `remotion compositions --json` 校验 Main 存在，且 fps、宽高、帧数与 storyboard 和 delivery 一致；
    3. tokens lint；
    4. 产出 `checks/remotion-check.json`，其中带 fingerprint。
  - **preview**：`remotion still` 按 storyboard 的 Shot 中点抽帧，写入 `checks/snapshots/`，之后复用 `make_contact_sheet`。
  - **render**：`remotion render Main <out.mp4> --codec h264` 加上 delivery 参数；导出登记复用 `render.next_version` 的现有逻辑；之后的 `check_output`、`awaiting_review`、审片、交付全部原样复用，这些环节与引擎无关。
  - **studio_cmd**：`remotion studio src/index.ts --port P`，工作目录为项目内的 `remotion/`。
    - 工作台中的 `open_hf_studio` 改为通用的 `open_engine_studio`，旧名保留为别名。
    - 进程管理复用 `_pick_free_port` 和 `_hf_procs`，后者改名为 `_studio_procs`。
    - 在 Studio 里点 Render 导出的文件不会进入导出登记，界面上要注明这一点。

### 2.4 配方与首版
- **第一期**：导演直接写 TSX，`supports.recipes=False`。
  - `init --engine remotion` 生成 `Video.tsx` 骨架：每幕一个 `<Sequence>`，再加字幕层和 `<Audio>`。
  - `assemble` 只负责生成 `generated/` 下的文件，并复制 `public/` 素材。
  - `first_cut`（Agent 首版）用于 remotion 时，先生成纯时间轴分镜，不选 HTML 配方。之后新增一个 `scaffold` 步骤，为每幕生成 `scenes/SCxx.tsx` 占位，只含标题文字和基础入场；再照常走 plan、preview、check、render。占位画面由 Agent 首版重写为正式画面。
- **第二期**（另起规格）：写 2–3 个 TSX 配方，与现有配方共用 `manifest.json` 契约，`tools/_recipe.validate_params` 直接复用。

### 2.5 Agent
- `STUDIO_SUBCOMMANDS` 不变：Agent 仍然只通过 `studio.py` 操作，不直接执行 npx 或 node。
- 修订提示词按引擎从注册表取 `agent_notes`，包括 Remotion 的确定性要求：禁止 `Math.random` 和 `Date`、动画只能由 `useCurrentFrame` 驱动等。
- Remotion 官方 skills 来自 `remotion-dev/skills`，实际位于 monorepo 的 packages/skills，与 Remotion 同一许可，共 14 个，其中 remotion-best-practices 涵盖其余各项。
  - **安装**：锁定 commit 后通读内容，放到仓库根 `.claude/skills/remotion-*`（Agent 的工作目录就是仓库根），并一并入库来源说明和许可文件。
  - **权限**：`workbench_agent.allowed_tools()` 目前不含 `Skill`，即使 skill 被加载也无法调用，所以需要加入 `Skill(remotion-best-practices)`。
  - **需实测**：在 `--setting-sources project` 下，项目级 skills 能否被加载。
  - **保底方案**：提示词直接要求 Agent 用 Read 读取 `SKILL.md` 和 `rules/*.md`。
  - skill 中出现的 `npx remotion …` 会被白名单拒绝，提示词要明确写出「渲染、检查一律通过 studio.py」。

### 2.6 验收
- 用同一份脚本和配音（复制自 PROJECT-S4-REUSE-1）新建两个项目，各在 hyperframes 和 remotion 上出一条片，对比画面效果、渲染耗时和可编辑性，结论写进 ADR。
- 新建 `tests/test_remotion_engine.py`，覆盖白名单与断网、tokens.ts 和 timing.ts 生成、门禁与指纹过期、compositions 校验、导出登记，渲染部分用小尺寸真实渲染。
- `e2e_workbench.mjs` 增加流程：新建 remotion 项目 → 渲染 → 审片 → 交付。
- 全量 pytest、`min_regression.py`（新增 `remotion_engine_smoke`）。
- 真实使用由 Claude 模拟真实用户走查，并注明「非用户本人确认」。

## 阶段 3：开源工具与 Skill 目录及分级接入

### 3.1 目录：`system/toolbox/catalog.json` 与 `TOOLBOX.md`
每个条目记录：仓库、星标、许可、最近更新、用途、与现有工具的重叠情况、隐私风险、评级（adopt / trial / watch / reject）及理由。初始数据于 2026-12-07 通过 `gh api` 查询得到。

| 类别 | 候选（星标 / 许可） | 初评 |
|---|---|---|
| 引擎 | Remotion 78.1k / Remotion License | **adopt**（阶段 2） |
| 引擎 | HyperFrames 96.9k / Apache-2.0 | 已在用 |
| 动效 | Manim CE 43.7k / MIT | trial：数理图解镜头，渲染后作为素材使用 |
| 动效 | lottie-web 32.8k / MIT（最近更新 2025-09）、dotlottie-web / MIT | trial：导入 Lottie 动态素材（Remotion 有 @remotion/lottie） |
| 动效 | three.js 120k、react-three-fiber 34k / MIT | watch：3D 镜头，Remotion 有 @remotion/three |
| 动效 | Motion Canvas 20.8k、Revideo 4.3k / MIT | watch：功能与 Remotion 重叠，主仓库维护放缓 |
| 动效 | Theatre.js 13.3k / Apache | reject：2024-08 起停更 |
| 动效 | anime.js 75.5k、Motion 36k / MIT | reject：与 GSAP 重叠，且不适合逐帧确定性渲染 |
| 剪辑 | PySceneDetect 5.8k / BSD-3 | trial：与现有 `hyperframes measure cuts` 的镜头切分做对照 |
| 剪辑 | auto-editor 6.3k / Unlicense | trial：用户提供实拍或口播素材时，按静音或运动自动粗剪 |
| 剪辑 | librosa 9.7k / ISC | trial：音乐驱动项目的节拍和段落检测，与 `hyperframes beats` 对照 |
| 剪辑 | demucs（adefossez 分支）3.7k、python-audio-separator 1.5k / MIT | trial：参考片人声与 BGM 分离；依赖 torch，体积大 |
| 剪辑 | WhisperX 26.6k、faster-whisper 27.3k、FunASR 21.2k | 已在用（FunASR、WhisperX） |
| 剪辑 | LosslessCut 46.8k / GPL-2、Shotcut 15.9k / GPL-3 | watch：桌面 GUI，作为外部工具列入目录，不集成 |
| 风格 | PaddleOCR 93.9k / Apache | trial：提取参考片屏幕中文文字的位置、字号和出现节奏，用于风格学习 |
| 风格 | color-thief 13.7k、culori 1.3k / MIT，material-color-utilities 2.3k / Apache | trial：参考片色板提取，换算到 OKLCH 后生成 tokens 候选 |
| 风格 | open_clip 14.3k | watch：现有语义检索是同义词表（clipEnabled=false）；体积大 |
| 字体 | LXGW WenKai 27.4k / OFL、Source Han Sans / OFL | 作为字体来源记入目录 |
| Skill | remotion-dev/skills 8.9k（Remotion 许可） | **adopt**（阶段 2.5） |
| Skill | heygen-com/hyperframes skills（Apache）：style-sampling、reverse-any-video、remotion-to-hyperframes、media-use | trial：**这些 skill 内置 `hyperframes events` 使用量上报，并会调用 HeyGen 云端**。只摘取方法论，不原样安装；`_hf.py` 白名单本身也不放行 `events` |
| Skill | howseen-ai/claude-motion-design 935 / MIT | trial：通读后挑出可迁移的动效原则，补进 director-craft |
| Skill | digitalsamba/agent-video-toolkit 3k / MIT | reject：依赖云端模型，需要外传 |
| 索引 | zhuyansen/awesome-claude-video-skills 3.5k | 作为后续扫描的来源 |

### 3.2 评估流程：每个 trial 一张评估单，存于 `system/toolbox/evals/`
1. 在 scratchpad 的隔离环境中安装：Python 用独立的 uv venv，Node 用独立目录；
2. **隐私实测**：在断网沙箱中运行，并检查遥测开关；
3. 在固定样本上与现有方案对照，样本为本地参考片 REF-001 和 PROJECT-S4-REUSE-1，记录质量、耗时和体积；
4. 给出结论：adopt、watch 或 reject。只有 adopt 才进入下一步。

### 3.3 adopt 之后如何接入
- **工具**：在 `tools/` 下写薄封装，经 `_privacy` 运行；版本锁定在 `pyproject`/uv lock 或 `package.json`；挂到对应的 `studio.py` 子命令或 `ref_analyze` 步骤上，保证 CLI 能独立运行（AT-10）。
- **工作台**：在「资产与基因库」下新增「工具箱」页，读取 `catalog.json` 展示评级和评估结论；adopt 的工具可以作为后台任务对项目或参考片运行，复用 JobManager。
- **Skill**：通读、确认无外传后放进项目级 `.claude/skills/`，并注明来源、版本和许可。

## 关键文件

- **修改**：`tools/deliver.py`、`tools/studio.py`、`tools/render.py`、`tools/project_state.py`、`tools/first_cut.py`、`tools/compile_tokens.py`、`tools/emit_timing.py`、`tools/_fingerprint.py`、`tools/_privacy.py`、`tools/workbench_api.py`、`tools/workbench_agent.py`、`workbench/js/{projects,review}.js`、`workbench/app.js`、`package.json`
- **新增**：`tools/engines/registry.py`、`tools/_remotion.py`、`system/toolbox/`、`specs/S7-engines-toolbox/`、`system/decisions/ADR-010-*.md`、`tests/test_engine_registry.py`、`tests/test_remotion_engine.py`
- **复用**：
  - `_hf.NO_NETWORK_PROFILE` 与 `build_cmd` 模式
  - `_privacy.privacy_env`
  - `_pick_free_port` 与 `_hf_procs`
  - `render.next_version` 与导出登记
  - `check_output`
  - `make_contact_sheet`
  - `workbench_frames`
  - `_recipe.validate_params`
  - `compile_tokens.load_tokens`
  - `emit_timing.build_timing`

## 验证

- 每阶段结束都跑：全量 `.venv/bin/pytest -q`（看退出码）、`scripts/min_regression.py`、`node tests/e2e_workbench.mjs`。
- 阶段 1 必须做到测试断言一处不改即全绿。
- 阶段 2 的真实验收：
  - 两引擎同脚本对照出片，`check_output` 结果为 pass 或 needs-review，并附说明；
  - 在 render、still、studio 运行期间抓取外连，没有非本机的连接；
  - 在工作台中打开 Remotion Studio，完成审片对照、Agent 修订一轮、交付草案包。
- 阶段 3：每个 trial 都有评估单；adopt 的工具有单测，并有一次真实运行的记录。

## 分批提交（每批测试全绿）

| 批 | 内容 | 需实测或主要风险 |
|---|---|---|
| A | W3b-T1 修复交付取片缺陷 | — |
| B | 特征测试 → 引擎注册表 → 前端改为读取 `/api/engines` | 能否做到零变化 |
| C | 锁定依赖、`_remotion.py`、`_privacy` 登记、doctor、显式声明 puppeteer-core | 外连实测，Headless Shell 下载 |
| D | init 骨架；生成 timing.ts、tokens.ts、fonts.ts；lint 扩展到 .tsx | remotionRoot 定位 |
| E | remotion 的 check、preview、render、指纹、门禁；纯 CLI 出片 | 每次重新 bundle 太慢（可先 bundle 一次再复用） |
| F | 工作台：打开 Studio、新建项目；first_cut 的 scaffold 步骤 | Studio 热重载与 Agent 同时写文件 |
| G | Agent 的 brief 与 skills | 项目级 skill 能否加载 |
| H | 两引擎对照出片，写 ADR-010（含许可依据） | — |
| I | 工具目录、评估单，adopt 项逐个接入，工作台「工具箱」页 | 各工具隐私与体积 |
| 二期 | TSX 配方、W3b 其余部分 | — |

## 需实测的风险项

1. **remotionRoot 定位**：靠项目内空 `package.json` 锁定，备选方案是显式传 `--public-dir` / `--config`。
2. **外连**：未配置 licenseKey 时是否请求 remotion.pro；Studio 是否会查更新；Headless Shell 是否会自动下载。
3. **项目级 skill**：Agent 子进程能否加载，能否通过 `Skill` 调用。
4. **许可**：Remotion 5.0 会调整许可条款。本次锁定 4.x，暂不升级，并在 ADR 中记录。
