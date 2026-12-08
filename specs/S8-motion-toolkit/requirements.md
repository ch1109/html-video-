# S8 动效工具包 — 需求（requirements.md）

> 状态：**已确认（2026-12-07）** ｜ 设计：`design.md` ｜ 任务：`tasks.md` ｜ 前置：S7（引擎注册表、Remotion、工具箱目录）

## 0. 用户原话与已确认决策

用户粘贴了 6 份社媒清单（约 40 个 GitHub 项目、skill 与网站），原话：
> 「主要安装这些内容集成进平台，这个平台主要就是用来生成动效片、mg、html视频」

| 编号 | 决策（2026-12-07，用户在问答中选定） |
|---|---|
| E1 | skill 接入方式：**审计后入库，并配中文路由**。每个仓库锁定 commit，原样收录 skill 实际用到的文本和代码，附来源和许可。中文路由 skill 说明三件事：什么片型用哪个 skill；如何改走平台的引擎和关卡出片；哪些步骤已禁用。工作台 Agent 和用户在 Claude Code 中都能调用 |
| E2 | 重依赖：**全部安装**，包括 Blender + blender-mcp/blender-skills、Manim + TinyTeX、rembg + Real-ESRGAN、EffectCraft。每项都先在隔离环境实测，再接入 |
| E3 | 联网：**全部保持离线**。配音用平台已有的 macOS say 占位或用户录音；字体用本地 OFL 字体；CDN 上的库改为本地 npm 包；Openverse 和 ElevenLabs 不接入 |
| E4 | 参考片取色（color-thief + culori）：**暂不接入**，仍为 trial。2026-12-08 用户改为**接入**，实施见 ADR-011 §8 |

## 1. 功能需求

### R1 skill 收录（third_party/skills/）
1. 用 `gh api` 核实来源清单中的每个仓库，并记入工具箱目录（星标、许可、最近更新、用途、隐私风险、评级）。
2. 收录方式：
   - 锁定 commit，原样复制，不修改；
   - 只收文本和代码；
   - 不收：媒体文件、第三方库副本、其他 Agent 平台的重复目录、测试、站点和营销页；
   - 单个文件不超过 512 KB；
   - 每个文件记录 sha256，测试校验收录内容未被改动。
3. 每个仓库给出审计记录：
   - 联网点（域名、云端 API、npx 或 pip 安装、遥测）；
   - 与平台规则冲突的步骤；
   - 许可约束，例如 CC BY-NC（仅限非商用）、AGPL、GPL。
   
   审计方式须如实写明：自动扫描全部收录文件，Claude 通读入口 SKILL.md。参考文件**未逐行通读**。

### R2 中文路由 skill（.claude/skills/avs-*）
1. 按用途分组，每组一个路由：动效与审美打磨、风格与片型库、参考拆解复刻、3D 与数理、口播剪辑。
2. 每个路由写明两部分：
   - **本仓库硬约束**：
     - 不运行 npx 或 npm；
     - 不联网；
     - 只经 `studio.py` 出片；
     - 遵守 tokens 和确定性规则；
     - 配音用 tts_preview 或用户录音。
   - **映射表**：vendor 的运行方式如何对应到本平台。例如：
     - `renderAt(t)` 网页 → html-director；
     - GSAP 时间线 → hyperframes；
     - Remotion 工程 → remotion 引擎；
     - Blender、Manim 的产物 → 作为素材接入。
3. 工作台 Agent 的 `allowed_tools` 加入这些路由的 `Skill(...)`。实测确认 Agent 能加载和调用。

### R3 动效库（本地锁版本，不走 CDN）
1. 在根 `package.json` 精确锁定以下包：
   - three、three.quarks、postprocessing；
   - @react-three/fiber、@react-three/postprocessing；
   - @remotion/three、@remotion/lottie（与 remotion 4.0.549 同版本）；
   - lottie-web、@lottiefiles/dotlottie-web、tweakpane；
   - @theatre/core（仅调试；@theatre/studio 为 AGPL，只在本地调试时使用）。
2. HTML 引擎（hyperframes、html-director）由 assemble 按项目声明复制到 `assets/vendor/`；Remotion 引擎直接 import。
3. 确定性：
   - three.js 场景的时间只来自 seek 或帧号；
   - 粒子系统使用固定种子的伪随机；
   - lint 规则覆盖新增的写法；
   - 两个引擎各跑一条含 three.js 的真实渲染。

### R4 重依赖工具（本机安装 + 薄封装）
| 工具 | 用途 | 接入形态 |
|---|---|---|
| Blender + blender-mcp + blender-skills | 3D 镜头、产品、场景 | 命令行（`blender -b` + Python 脚本）渲成透明或普通视频素材；blender-mcp 作为可选的交互 MCP，关闭外部资产源和遥测 |
| Manim CE + TinyTeX | 公式、数理图解 | 渲染场景脚本 → 透明 MOV/WebM 素材 |
| rembg | 抠图 | 模型一次性下载并校验后离线运行 |
| Real-ESRGAN | 图像和视频超分 | 优先用 ncnn-vulkan 预编译版（不需要 torch） |
| EffectCraft | 合成与动效 | 本地编译，CLI 可用的部分接入；纯桌面 GUI 的部分只登记为外部工具 |

对每个工具的要求：
- 版本锁定；
- 安装脚本可重复执行；
- 运行环境来自 `privacy_env`；
- 在断网沙箱中实测无外连（Blender 的 GPU 和沙箱兼容性以实测为准）；
- 有单元测试，并有一次真实运行的记录。

### R5 工作台「工具箱」页
读取 `catalog.json`，展示评级、评估单和已接入工具。素材类工具（抠图、超分、Manim、Blender 渲染）可以对项目素材作为后台任务运行，复用 JobManager。

## 2. 非目标
- 不接入任何需要外传数据的能力：云端配音、云端生图、Openverse、Google Fonts、在线资产库。
- 不把 Motion Canvas 或 Theatre.js 做成第四个引擎。Motion Canvas 的能力与 Remotion 重叠；Theatre.js 自 2024-08 起停更。两者只登记在目录中，Theatre 仅作为调试库。
- 不修改已批准的风格和项目；不把 vendor skill 的风格直接写入风格库，进入风格库仍须走 S1 风格学习流程。
- 不收录社媒账号或网站本身（大师的AI小灶、Yihui、motionface.cc），只在目录中记为参考来源。
