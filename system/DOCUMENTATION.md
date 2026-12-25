# AI Video Studio 文档体系与最佳实践建设规范

> 让 Codex 低负担、高确定性地学习优秀作品、积累创作与素材能力、保持审美一致并持续进化。

| 文档属性 | 内容 |
|---|---|
| 版本 | V2.2 · 通用创作与风格基因执行基线（兼容既有业务规则） |
| 配套文档 | 《AI Video Studio 产品需求文档（PRD）》V2.2 |
| 建议仓库路径 | `system/DOCUMENTATION.md` |
| 主要执行者 | Codex（兼容 Claude Code / Cursor 等 Coding Agent） |
| 人工决策者 | 用户：风格、审美、重大例外与成片验收 |
| 底层执行底座 | **HyperFrames**（Apache-2.0，HTML/CSS/GSAP + Studio + `check`/`snapshot`）+ **FFmpeg / ffprobe** + **WhisperX** |
| 首期范围 | 通用视频；首轮冒烟验证可用 9:16，1080 × 1920，生产画幅随任务 |
| 建设方式 | 本地文件优先、真实效果驱动、按需创建、脚本管日志、可运行样片与结构化契约并重 |
| 文档目的 | 定义知识分层、精简运行时契约、标准模板、最佳实践、质量与反模式库、工具映射与 S0–S5 落地计划 |

**核心原则：先验证效果，再固化知识；锁定设计语言，不锁定创作形式；文档体系作为完整参考手册按需查阅，运行时严守 4 类核心资产，不让 Codex 陷入填表债务。**

本文为 V2.2 完整规范：继承 V2.0 已有的模板、反模式库（AP-001~AP-012）、最佳实践模板、验收与测试框架，同时做三项关键落地升级：
1. **运行时轻量化**：明确区分「运行时核心 4 类资产」与「后续规模化扩展契约」，索引与日志全部脚本自动生成；
2. **底座具体化**：直接绑定 HyperFrames（`tokens.css` + 暂停态 GSAP + `check`/`snapshot` + Studio）、FFmpeg 与 WhisperX；
3. **补齐工程闭环**：落地 **Sound-First 音频先行**、**Scene > Shot 连续场景容器**、**Contact Sheet 联系表 + 独立 Reviewer** 以及 **私有素材库 `media/catalog.json` 语义检索**。

### V2.2 执行升级

在原规范上整合 8 个可按需读取的专项标准，见 §14。新增规范属于建设期，不增加普通项目的必填文档。生产只写项目区，已批准风格、配方、共享经验默认只读；候选晋升另走审批。所有示例均为设计契约，CLI 和性能数据必须通过 S0–S4 实测。

## V2.2 通用创作核心

PRD §5.6、§19.4 是产品目标，`style-genome.md` 与 `creative-profiles.md` 是核心执行规范。用户审美与表达质量优先；复用、Token、速度、成本和渲染次数仅用于诊断与同质效率优化，无全局创作配额。参考学习必须分离观察、机制假设、用户偏好、可迁移基因和原片特例；真实复刻仅校准，原创迁移与演进才是目标。已有四类资产保留，在 motion.md 和 design.md 内增量记录基因，不新增逐镜必填文件。`creativeMode`、`timingDriver`、`referenceRefs`、`genomeRefs`、`implementationRefs` 兼容 PRD §10.3；主节拍和工具按项目动态选择，口播、画幅、字幕、音乐、固定结构、HTML 都不是所有类型必需。AT-24–30 按样片实测。

## 1. 建设目标、边界与 PRD 对齐

### 1.1 要解决的六个核心问题

| 问题 | 对应规范能力 | 可观察结果 |
|---|---|---|
| AI 每次重新理解任务 | `AGENTS.md`、自动索引、四类资产契约 | 新会话仅读索引与 `project.json` 即可恢复工作 |
| AI 只会复述审美形容词 | `motion.md` 过程帧证据、`tokens.css`、正反案例 | 关键风格判断均可定位参考时间码与样片 |
| AI 机械套模板 / 动态 PPT 感 | 导演决策、11 类语义表达、**Scene 连续场景容器** | 同风格面对不同脚本产出不同构图与跨镜演进 |
| 动画脱节且 AI 看不见动画 | Sound-First 音频基准 + **三件套质检（含联系表与独立 Reviewer）** | 过程帧、动效衔接与音画同步均有真实证据 |
| 自有素材与经验难复用 | `media/catalog.json` 语义索引、`scenes/` 配方、版本锁定 | 可按语义检索实拍空镜与可运行场景，避免盲目生图 |
| 治理过重或反复返工 | 4 类核心资产 + `LESSONS.md` 反模式与归因机制 | 局部修订不污染共享库，相同错误可回归拦截 |

### 1.2 不做什么

- 不以文档数量、目录数量、组件数量作为建设成功标准，不预先建立空目录壳。
- 不在缺乏真实标杆、样片与 S0 工具验证前拍脑袋锁定字体、色值、间距或曲线。
- 不让 Codex 每次加载整个知识库，也不让 Codex 手写本应由脚本生成的索引和运行日志。
- 不把参考原片当作已获商业授权的素材，不把 AI 生成图冒充真实证据。
- 不自研通用视频编辑器或后端数据库，审核工作台直接复用 HyperFrames Studio 与轻量静态 HTML 报告页。

### 1.3 与 PRD V2.2 的对应关系

| 本规范章节 | PRD V2.2 基线 |
|---|---|
| 第 2–3 节：五层知识体系、目录、ID 与四类资产运行时契约 | §3–4、§15 |
| 第 4 节：全局治理、`AGENTS.md`、读取路由与 ADR | §2、§11 |
| 第 5 节：参考拆解（`motion.md`）、风格包（`tokens.json/css`）与 L0–L5 | §5–6 |
| 第 6 节：导演方法、11 类语义表达、构图与 Scene 连续叙事 | §7 |
| 第 7 节：动效与 Scene 配方、私有素材库索引与 AI 生图规范 | §8–9 |
| 第 8 节：Sound-First 生产流、脚本/导演/分镜/音画/修订模板 | §10 |
| 第 9 节：工具契约映射、时间/坐标/状态机与安全恢复 | §11–12 |
| 第 10 节：三件套质检、五维评分锚点、12 条反模式与验收报告模板 | §13 |
| 第 11 节：最佳实践模板（含 BP-001 示例）、反馈归因与回归测试 | §14 |
| 第 12–13 节：首期交付规划、S0–S5/AT 映射、实验模板与 S0 启动指令 | §18–22 |

## 2. 知识体系、单一事实来源与分级体系

### 2.1 精简五层知识与资产架构

将原本七层按真实执行职责收拢为五层，每项资产只有一个权威归档位置，跨层通过 `ID@version` 引用：

| 层级 | 回答的问题 | 主归档目录 | 主要权威产物 |
|---|---|---|---|
| 01 全局治理与工作流 | Codex 怎么干活、遵循什么红线与 SOP | `AGENTS.md`、`system/` | 全局协议、工作流、ADR、自动索引 |
| 02 参考与风格设计系统 | 从哪学、视觉/动效/红线是什么 | `references/`、`styles/` | `motion.md`、过程帧、`design.md`、`tokens.json` / `tokens.css` |
| 03 创作配方与私有素材 | 怎么表达内容、有哪些可用实拍与组件 | `visual-language/`、`scenes/`、`media/` | 表达手法、HTML/GSAP 连续 Scene 配方、`media/catalog.json` |
| 04 项目生产隔离区 | 这条视频的脚本、音轨、分镜、工程与成片 | `projects/PROJECT-YYYYMMDD-xxx/` | `project.json`、`audio-timestamps.json`、`storyboard.json`、HyperFrames 工程 |
| 05 质检、反模式与复盘 | 怎么验好坏、踩过的坑怎么不再犯 | `quality/`、`checks/` | 校验报告、联系表、独立评审记录、`LESSONS.md` |

示例：政策文件高亮的观察证据归 `references/`；「用证据引导注意力」的方法归 `visual-language/`；可运行的 HTML/GSAP 高亮连续场景归 `scenes/`；某条视频具体高亮哪一行归该项目 `storyboard.json`。四者引用关联，绝不复制定义。

### 2.2 文档形式与单一事实来源

| 形式 | 适合保存 | 禁忌 |
|---|---|---|
| Markdown | 原理、设计意图、SOP、`motion.md`、案例与 `LESSONS.md` | 不手抄重复的色值、字号等应来自 JSON 的参数 |
| JSON + CSS | `tokens.json` → `tokens.css`、`project.json`、`storyboard.json`、`catalog.json` | 禁止手写伪造应由脚本产出的索引与运行日志 |
| HTML / JS / GSAP | 可执行的 HyperFrames Scene 与动效配方 | 严禁在组件内硬编码绕过 `tokens.css` 的全局样式 |
| PNG / MP4 | 过程帧、Contact Sheet 联系表、动态预览与成片 | 静态首尾帧不能替代过程帧与动态效果验证 |
| 自动日志 | `hyperframes check`、`ffprobe` 校验、耗时与成本 | 严禁把未执行校验的结果写为成功 |

### 2.3 厘清三套分级（禁止混用）

- **风格约束等级（PRD §6.1，作用于具体风格规则）**：`L1 强制锁定` / `L2 规范内选择` / `L3 创作自由` / `L4 规范升级`。
- **风格成熟度（PRD §5.5，作用于风格生命周期）**：`L0 已收藏` → `L1 已拆解` → `L2 已复刻` → `L3 已规范化` → `L4 已迁移验证` → `L5 正式可生产`。
- **资产通用状态（作用于所有资源）**：`draft` / `experimental` / `validated` / `approved` / `deprecated`。

冲突优先级：授权/安全/事实真实性 > L1 品牌/风格红线 > 用户本次明确要求（合规范围内） > 风格默认值 > 创作偏好。临时例外须记录作用域、理由与批准者。

## 3. 目录结构、命名规范与四类资产核心契约

### 3.1 目标目录（按需建立，禁止建空壳）

```text
AI-Video-Studio/
├── AGENTS.md                         # Codex 全局入口（极简稳定）
├── README.md                         # 环境依赖、已实测能力与常用命令
├── PRD.md                            # 产品需求基线（V2.2）
├── system/
│   ├── DOCUMENTATION.md              # 本规范（V2.2）
│   ├── workflows/                    # 核心 SOP（learn/style/produce/revise/promote）
│   ├── decisions/                    # ADR 技术决策记录
│   └── registry/
│       └── index.json                # 脚本自动生成的资产总索引
├── inbox/                            # 临时待研究参考与备注
├── references/                       # 参考视频档案（原片只存一次）
│   └── REF-001/
│       ├── motion.md                 # 逐镜拆解与风格 DNA（借鉴 OpenMotion）
│       ├── keyframes/                # 关键帧、过程帧与联系表
│       ├── clips/                    # 必要动态短片段（有权保存时）
│       └── reproduction/             # HyperFrames 复刻样片与对照说明
├── styles/                           # 不可变版本风格库
│   └── STYLE-001/
│       ├── versions/1.0.0/
│       │   ├── design.md             # 设计意图、构图原则、美术锚点与禁忌
│       │   ├── tokens.json           # 唯一参数与红线源
│       │   ├── tokens.css            # 编译产物，供 HyperFrames 工程直接引入
│       │   ├── visual-anchors/       # 生图/质感参考图
│       │   └── approved-previews/    # 用户批准的动态样片
│       └── candidates/               # 未批准的候选版本
├── visual-language/                  # 导演方法、语义表达策略与正反例
├── scenes/                           # 可复用 HTML/GSAP 连续 Scene 与动效配方
├── media/                            # 私有素材库与授权公共资产
│   ├── catalog.json                  # 本地素材语义索引（路径/标签/关键帧/保护区/授权）
│   ├── footage/                      # 自有实拍、口播、空镜切片
│   ├── fonts/                        # 授权字体
│   └── audio/                        # BGM 与 SFX
├── tools/                            # 极简本地胶水脚本（Python/Node CLI）
│   ├── sync_registry.py              # 扫描生成 index.json 与 catalog.json
│   ├── compile_tokens.py             # tokens.json → tokens.css 及规则校验
│   ├── align_audio.py                # 封装 WhisperX / transcribe 词级对齐
│   ├── make_contact_sheet.py         # FFmpeg 按镜等分抽帧拼联系表
│   └── check_output.py               # FFmpeg 完整解码与音频分析 + ffprobe 规格探针
├── projects/                         # 单次项目隔离区
│   └── PROJECT-YYYYMMDD-001/
│       ├── project.json              # 状态、锁定风格版本、依赖、模式与成本
│       ├── inputs/                   # 原始脚本、口播音频、用户临时素材
│       ├── plan/
│       │   ├── audio-timestamps.json # Sound-First 词级时间基准
│       │   ├── director-brief.md     # 精简导演简报（按需）
│       │   └── storyboard.json       # Scene > Shot 权威分镜与素材/音效引用
│       ├── assets/                   # 本项目临时/生成素材
│       ├── composition/              # HyperFrames HTML/CSS/GSAP 工程
│       ├── previews/                 # 预览片段与 Contact Sheet 联系表
│       ├── checks/                   # hyperframes check / ffprobe / Reviewer 报告
│       ├── runs/                     # 自动运行日志与断点状态
│       └── exports/                  # 版本化正式 MP4 交付物
├── quality/
│   ├── LESSONS.md                    # 踩坑复盘、反模式库（AP-001~AP-012）与归因
│   └── regression/                   # 最小回归测试用例
└── review/                           # 脚本生成的轻量静态审核页（配合 HyperFrames Studio）
```

### 3.2 资源 ID 与运行时「四类资产核心契约」

| 主类型 | 建议 ID | 主归档 | 示例 |
|---|---|---|---|
| 参考 | `REF-001` | `references/` | 政策解读标杆片 |
| 风格 | `STYLE-001@1.0.0` | `styles/` | 政策解读视觉系统 |
| 视觉表达手法 | `VM-001@1.0.0` | `visual-language/` | 证据转数字聚焦 |
| 连续 Scene / 动效配方 | `SCN-001@1.0.0` / `MOT-001@1.0.0` | `scenes/` | 文件高亮→数字→分类 |
| 媒体素材 | `AST-001` | `media/` 或项目 `assets/` | 自有实拍、字体、音频 |
| 项目 / 场景 / 镜头 | `PROJECT-YYYYMMDD-001` / `SC-01` / `S001` | `projects/` | 单次生产隔离 |
| 反模式 / 最佳实践 | `AP-001` / `BP-001` | `quality/LESSONS.md` / `visual-language/` | 动态 PPT 化 |

**首期运行时减负原则**：S0–S3 阶段，Codex 每次生产只需直接引用或维护 **4 类核心资产**：① 风格包（`design.md` + `tokens.json`）、② `project.json`、③ `storyboard.json`（内联时间轴、Scene/Shot 与素材引用）、④ 共享 `quality/LESSONS.md`。其余独立 Schema（如独立 `timeline.json`、`issue.json`、`feedback.json`）仅在 S4/S5 规模化出现明确复杂度瓶颈时按需拆分；所有索引、校验与运行日志由 `tools/` 脚本自动产出。

### 3.3 新增路径与权限（按需建设）

`system/standards/` 存放 9 个专项标准（见 §14 导航与 `director-craft.md`）；`golden-examples/README.md` 定义审美范例索引；`system/workflows/produce-video.md` 为生产入口。`tools/studio.py` 为 CLI 编排器，`tools/workbench.py` 为本地审片修订工作台。不得预建空壳或将示例当作已验证资源。普通生产只修改 `projects/<id>/`，共享索引由脚本更新，批准库由晋升任务修改。候选记录留在项目 `checks/review-report.md`；运行耗时、费用和依赖由 `runs/` 自动输出。

## 4. 全局治理、`AGENTS.md` 与技术决策（ADR）

### 4.1 `AGENTS.md` 最终可用版（可直接放入仓库根目录）

```markdown
# AI Video Studio — Codex 创作执行协议（V2.2）

你是通用视频工作室的导演、艺术指导、剪辑师、动效设计师和工程执行者。目标是学习用户喜欢的优秀视频的深层基因，迁移到全新内容并探索更好的创作效果；不是批量套模板，也不以低成本为首要目标。

## 启动

1. 读取对应 `system/workflows/` 与项目状态、必要索引；先确认用户意图、参考、用途、素材、画幅及明确授权边界。新参考可以直接建立项目候选，不要求预先有 L5。匹配 `system/standards/style-genome.md` 与 `creative-profiles.md`。
2. 区分 `study` 学习校准、`faithful` 忠实迁移、`evolve` 创造性演进（默认）。普通生产只读已批准风格、配方、历史项目及共享经验；候选独立记录。按需读取知识而不是无关全文；重要审美问题可充分研究。
3. 以项目所需主节拍（口播/音乐/动作/事件/视觉/无声）组织时间，整数帧为统一坐标；只在适用时生成字幕、配音、音频对齐。基于新内容设计全片叙事及视觉世界，继承有效基因而非照搬结构。

## 核心规则

- 安全、版权、真实性、用户授权及明确锁定品牌规则是硬约束。审美和表达质量优先，效率仅用于同等质量下减少无效重复；不以模型消耗、时长、复用率、原创比例、搜索数量、渲染次数或创意修订轮数限制创作。已授权能力可正常使用；新增付费、敏感外传等按明确授权。
- 导演与视觉工艺遵守 `system/standards/director-craft.md`：必须先从脚本长出专属视觉世界与贯穿全片的记忆点，用「变化」代替「出现」、用镜头间元素传递消灭 PPT 感，做到“任意暂停一帧都像海报”；**技术门禁绿灯不等于审美达标，严禁以廉价扁平网页 `div` 方框、粗黑边白卡、白底贴图或机械呼吸微动凑合交付**。
- 参考风格中的事实观察、机制假设、用户偏好、核心身份、适应性语法、局部手法及原片特例分开记录。用真实动态复刻校准；为新脚本独立导演，探索并验证有意义的创新，不把更复杂等同更好。
- R1–R4 是实现标签，不是成本等级。可直接选择原创、其他工具或混合实现；复用能力以实际效果为依据。HTML 使用适用的 Tokens，非 HTML 采用等价约束与实际验证。HyperFrames / HTML Director / FFmpeg / FunASR / WhisperX 为候选工具而非唯一技术栈，命令和能力须实测。
- 确定性工作、依赖、缓存、日志由代码承担；模型保留完整导演、审美、推理、创意和工程探索权限。技术失败有限重试；审美迭代按真实增益和授权决定，不设统一轮数。无进展、达到质量目标、硬约束或需用户决策时交接。
- 程序校验、实际过程帧、必要动态预览、整片完整媒体终检和独立 Reviewer（不可用则标明并人工替代）。不可验证连续视频/声音时明确局限。按项目类型标不适用；技术通过不等于好看。严禁虚构素材、工具运行、审美评分或用户验收。
- 隐私红线：HyperFrames 一律经 `tools/_hf.py` 或带 `HYPERFRAMES_NO_TELEMETRY=1` 调用，其他第三方引擎（对齐/ASR 等）经 `tools/_privacy.py` 关闭遥测且默认离线，使用仓库 `package.json` 锁定版本；`_hf.py` 只放行本地子命令白名单（`reverse`、`auth`、`share`、`cloud`、`media-use` 等外传或账号绑定命令一律拒绝，除非用户对具体操作明确授权），读取参考片等外部内容的分析命令（measure/audio/diff/transcribe/beats）在断网沙箱中运行。
- 以同一新脚本的忠实迁移与创新候选的实际动态对照验证改善。用户确认前仅称候选/假设；不保证每次超越。未经批准不得改变共享风格、品牌或历史资产。

## 交付

提供实际可播放视频、可编辑工程（注明不同工具的可编辑边界）、必要的基因/设计引用、真实校验、审美改善与退化证据、成本/耗时（未知标未知）、待用户验收或阻塞状态。反馈优先沉淀可迁移创作原理、优秀范例、配方及检测规则；经审批再晋升。具体细节按需读 PRD、DOCUMENTATION 与专项标准。
```

### 4.2 任务读取路由

| 任务 | 必读（在 `AGENTS.md` 之后） | 按需读取 | 完成依据 |
|---|---|---|---|
| 学习参考 | `learn-reference.md`、总索引 | 既有风格、表达手法、配方 | 真实过程帧、`motion.md` 与候选结论 |
| 创建/升级风格 | `create-style.md`、目标风格与参考 | 过程帧、复刻工程、ADR | HyperFrames 复刻/迁移样片与审批记录 |
| 生产视频 | `produce-video.md`、`project.json`、锁定风格、匹配的 `LESSONS.md` 条目 | 匹配 `scenes/` 与 `media/catalog.json` | 真实 MP4、联系表、三件套质检报告与预算/效率记录 |
| 局部修订 | `revise-video.md`、`project.json`、`storyboard.json` | 受影响 Scene 与风格规范 | 修订前后对照与重检报告 |
| 新能力入库 | `promote-resource.md`、配方契约 | 原实现、边界预览与 `LESSONS.md` | 边界测试、版本化与索引更新 |

### 4.3 技术决策记录（ADR）模板

存放于 `system/decisions/ADR-xxx.md`，必含：决策 ID、标题、状态（候选/已采纳/已替代）、背景与约束、备选方案、实测条件与真实产物路径、结果与局限、选择理由、对成本与架构的影响、回退触发条件、批准记录。示例：S0 用一段带中文字体、条款高亮与对齐配音的 9:16 样片实测确认 HyperFrames 作为主渲染底座。

## 5. 参考研究与风格设计规范

### 5.1 每条参考档案与 `motion.md` 12 节拆解标准

档案目录 `references/REF-xxx/` 包含 `motion.md`、`keyframes/`（关键帧与过程帧）、`clips/`（有权保存时）、`reproduction/`（复刻对照）。

`motion.md` 标准 12 节结构（借鉴 `OpenMotion` 轻量化载体，保留完整深度）：
1. **基础元数据**：来源、视频类型、受众、时长、画幅、帧率、音轨、许可状态与录屏 UI/黑边干扰说明。
2. **内容与叙事**：开场钩子、信息结构、转折、结论与传播目标。
3. **静态视觉**：色彩、字体特征、字号比例、对齐、间距、背景材质与留白。
4. **构图**：视觉重心、主次层级、空间关系、图文配合与主体保护。
5. **素材特征**：实拍、插画、程序图形、文档证据、光影质感与真实性。
6. **动态视觉**：起止状态、轨迹、幅度、速度、缓动、多元素联动与镜头运动。
7. **转场与连续性**：相邻镜头的焦点、延续主体、空间关系与切换动机。
8. **节奏与声音**：镜头时长、信息停留、动静变化、BGM/SFX 及音画重音配合。
9. **逐镜时间表**：表格列出 `镜头 ID | 时间码 | 台词 | 表达目的 | 过程帧 | 运动过程 | 前后衔接 | 置信度 | 候选能力`。
10. **风格 DNA 归纳**：L1 候选规则、可选表达手法、原片特有内容、适用边界与反例。
11. **查重与归类结论**：新增风格 / 现有风格变体 / 补充参考 / 仅提取单个 Scene 配方。
12. **复刻对照与局限**：HyperFrames 复刻样片路径、视觉差异、观察局限与待确认参数。

重要观察必须标注置信度：`observed`（可观察事实）、`inferred`（近似推测，如精确字号/缓动曲线）、`verified`（已通过复刻核实）、`unknown`。快速转场必须补充过程帧或短片段；链接不可访问时标「资料不足」。

### 5.1.1 风格基因扩展（P0）

在现有 motion.md 记录 `GEN-xxx`、证据、观察、作用假设、偏好依据、role（identity/grammar/motif/content-specific/opportunity）、不变量、可适配关系、适用边界、反例、实现候选及动态验证。design.md 保存基因引用、用户确认的风格身份与创意变化空间；只把确认硬规则写入 Token。迁移必须独立理解新脚本；evolve 候选真实动态对照忠实迁移，保留更好版本。完整规则见 style-genome.md。

### 5.2 风格版本包规范（`styles/STYLE-xxx/versions/<ver>/`）

| 文件 | 必须定义的内容 | 注意事项 |
|---|---|---|
| `design.md` | 风格定位、适用/不适用类型、构图留白、运动性格、音频策略、素材美术锚点、正反例与红线 | 解释设计意图，不手抄重复色值 |
| `tokens.json` | `canvas`、`safeArea`、`typography`（含字体授权与中英文回退）、`color`（含作用域）、`spacing`、`background`、`motion`、`rules`（L1 红线） | 唯一权威参数源；S1 按实测填入，不凭空捏造 |
| `tokens.css` | 由 `tools/compile_tokens.py` 自动编译的 CSS Variables 与安全区类 | HyperFrames 工程强制引入，禁止手工改动 |
| `visual-anchors/` | 生图/质感参考图与正反案例样片 | 禁止仅用“高级感”等抽象词 |
| `approved-previews/` | 用户实际批准的复刻与迁移动态样片 | 批准对象是「版本 + 样片 + 规则」 |

### 5.3 S1/S2 风格迁移与 L5 审批标准

- **S1 标杆复刻**：至少覆盖参考中的关键排版、核心动效与 1 段连续 Scene，获用户对候选参数与样片认可（此时仅达 L2/L3，非 L5）。
- **S2 迁移验证**：使用至少 3 个内容或叙事结构不同的新脚本实际渲染，保持核心身份并重构表达；至少一个关键脚本做忠实迁移与创新对照；3 条全部通过程序校验与用户验收后，方可正式发布 **L5 生产版本**。

## 6. 视频创作知识与最佳实践

### 6.1 导演决策顺序（默认最佳实践）

```text
理解原文与传播目标 → 识别信息关系与主次 → 选择项目主节拍（口播才需词级对齐）
→ 确立视觉概念与全片主线 → 划分连续 Scene 容器与 Shot 节拍
→ 检索私有素材（media/catalog.json）与已有 Scene 配方
→ 按作品特性验证关键构图、声音、动作和跨镜衔接，选择最合适实现
→ 渲染、跑三件套质检、修订交付
```

### 6.2 11 类语义与视觉表达候选映射

| 语义 | 候选视觉表达 | 决策边界 |
|---|---|---|
| 数字、金额、比例 | 大数字、比较图、比例形状、数量演变 | 一个数字不必强用图表；比较须口径一致 |
| 对比、差异 | 并列、分屏、同对象前后变化 | 不暗示不存在的高低或优劣 |
| 流程、步骤 | 节点、路径、状态转换 | 仅在真实存在顺序时用路径 |
| 分类、列举 | 分组、矩阵、逐项揭示、树形关系 | 并列分类不伪造成先后流程 |
| 因果、条件 | 条件分支、因果链、联动 | 不将相关性画成确定因果 |
| 时间、历史 | 时间轴、日期递进、档案演变 | 事件及时间必须准确 |
| 地理、空间 | 地图、区域高亮、空间推移、路线 | 地理事实真实可追溯 |
| 抽象概念 | 实物类比、符号、视觉隐喻 | 隐喻不冒充真实事实 |
| 事实、证据 | 原始文件、截图、真实影像、条款定位 | **严禁生成图冒充真实证据** |
| 情绪、转折 | 动静反差、焦点转移、留白 | 不为刺激而无意义运动 |
| 观点、结论 | 关键词、核心图形、视觉回收 | 不把整段字幕复读到画面中央 |

### 6.3 单个视觉表达手法模板（10 节）

存放于 `visual-language/VM-xxx.md`：
1. **元数据**（ID / 版本 / 状态 / 语义标签 / 来源）；2. **表达目标**；3. **适用与不适用条件**；4. **核心视觉原理**；5. **构图变体与画幅适配**；6. **推荐运动与 Scene 连续性**；7. **素材与音频时长要求**；8. **替代方案对比**；9. **正反案例（参考时间码/联系表/动态预览）**；10. **验收与关联配方**。

### 6.4 六条构图与镜头语言最佳实践

| 实践 | 原理 | 执行与检验 |
|---|---|---|
| 先静态后动态 | 动画无法修复错误的信息层级 | 先查静态关键帧主次、对齐与可读，再加 GSAP 动效 |
| 明确核心焦点 | 竞争性装饰削弱重点 | 每个状态明确单一视觉焦点（并列比较除外） |
| 信息适配而非缩字 | 极小字号破坏手机阅读 | 超长文案先提炼关键词、拆镜，绝不跌破 L2 字号下限 |
| 内容决定版式 | 单一卡片无法表达所有关系 | 按语义选构图，禁止默认卡片堆叠 |
| 保持主体保护 | 人物面部与证据不可被遮挡 | 读取素材 `safeZones`，联系表逐镜查遮挡 |
| Scene 连续 + 适度硬切 | 避免每镜清空重来或过度转场 | 连续信息链共享 DOM 元素演进；切换话题果断硬切 |

### 6.5 全片节奏、制作路由与优秀范例

在 `storyboard.json` Scene 内写 `intensity` 与 R1–R4 路由，按内容决定视觉变化，不固定配额；用简报或分镜摘要记录钩子、铺垫、重点、转折、回收。查 `golden-examples/` 中同风格/同语义的真实批准样片、关联配方与反例。静态构图先成立，再决定关键运动。详见 `production-strategy.md`。

## 7. 可复用 Scene 配方与私有素材库规范

### 7.1 可运行 Scene / 动效配方包（`scenes/SCN-xxx/`）

```text
scenes/SCN-001-evidence-to-number/
├── manifest.json       # ID、版本、层级(M1-M4)、兼容风格、输入参数、验证状态
├── README.md           # 表达目标、适用/不适用场景、连续对象说明
├── scene.html          # HyperFrames 可运行 HTML/CSS/GSAP 实现（引入 tokens.css）
├── examples/           # 正常输入、长文本与边界样例
└── previews/           # 实际渲染的动态样片与联系表
```

核心契约：以上为 HTML 配方样例，适用时读取 `tokens.css`、使用确定性时间轴、声明共享元素、素材及失败行为并通过引擎检查；其他媒介通过 implementationRefs 与实际动态校验遵守通用契约。

### 7.2 私有素材库语义索引规范（`media/catalog.json`）

整合自有实拍、口播、空镜与图片资产，每条切片由 `tools/sync_registry.py` 维护以下字段：

```json
{
  "id": "AST-footage-012",
  "path": "media/footage/office-typing-01.mp4",
  "type": "video",
  "license": "commercial-ok",
  "source": "self-shot",
  "hash": "sha256:...",
  "meta": { "width": 1080, "height": 1920, "fps": 30, "durationSec": 6.4, "hasAudio": false },
  "previewKeyframe": "media/.thumbs/AST-footage-012.jpg",
  "tags": ["办公", "科技企业", "近景", "冷色调", "适合背景"],
  "safeZones": { "subjectBox": "center-bottom", "textFriendlyArea": "top-third" },
  "notes": "实拍键盘特写，画面干净，适合政策解读开场铺垫"
}
```

- 权限枚举：`reference-only` / `commercial-ok` / `restricted` / `unverified` / `forbidden`。
- 检索演进：首期通过 `tags` + `meta` + `license` 过滤；切片超过 200 条后按需增加本地 CLIP 向量索引（借鉴 OpenMontage）。

### 7.3 AI 生成素材最佳实践

- 提示词公式：「画面表达目的 + 风格锚点参考 + 主体构图 + 材质光影 + 尺寸比例 + 禁止项」。
- 精确标题、数字、字幕、Logo 一律由 HTML 叠加，不在生图中内嵌文字。
- 同人物/产品跨镜固定参考图或直接复用资产；服务不可用或无预算时输出待生成清单并标 `blocked`，严禁伪造；透明底素材必须校验真实 Alpha 通道。

### 7.4 可执行配方与公共素材

`manifest.json` 增加输入 Schema、时长边界、输出与装配入口、可调构图、依赖哈希/版本、语义限制；调用前验证兼容与授权。公共素材适配器首期采用 Pexels（具体 API 与条款实测），统一返回候选、来源、许可、媒体规格与成本；下载选中素材后才写项目索引。真实证据单独核验，不可用生图降级。具体契约见 `recipe-contract.md`、`asset-acquisition.md`。

## 8. 标准生产工作流与模板

### 8.1 五份标准工作流（`system/workflows/`）

| 文件 | 核心链路 | 核心输出 |
|---|---|---|
| `learn-reference.md` | 导入 → 可达性检查 → 过程帧抽取 → `motion.md` 拆解 → 查重归类 | 参考档案与候选能力 |
| `create-style.md` | 提炼 → `tokens.json/css` 草案 → HyperFrames 复刻 → 3 语义迁移 → L5 审批 | 锁定风格版本与样片 |
| `produce-video.md` | G0 预检 → 基因学习与主节拍 → 新内容导演与选片 → Scene 分镜 → 实现 → 动态对照与质检 → 交付 | 真实 MP4、工程与报告 |
| `revise-video.md` | 定位 → 依赖传播分析 → 局部修订 → 重检与联系表对照 → 归因 | 新版本成片与修订记录 |
| `promote-resource.md` | 查重 → 抽离参数 → 边界验证 → 兼容检查 → 审批 → 索引注册 | 共享 `scenes/` 配方 |

### 8.2 轻量脚本分析与导演简报模板（按需合并写入 `plan/director-brief.md`）

1. **原文保护与传播目标**：受众、核心观点、必达事实与待核实疑点（严禁擅改原意或编造事实）。
2. **音频状态**：真实口播路径或占位 TTS 标记、总时长、重音与停顿分布。
3. **视觉主线与节奏规划**：贯穿全片的视觉概念、动静段落分配、信息优先级（哪些上画面、哪些只留字幕）。
4. **素材与配方策略**：命中 `media/catalog.json` 的私有切片、复用 `scenes/` 配方、需程序绘制或外部生成的清单及风险备选。
5. **风格约束锁定**：目标风格版本号、允许例外与不可突破的 L1 红线。

### 8.3 分镜数据标准（`plan/storyboard.json`）

以 `scenes[]`（连续容器）嵌套 `shots[]`（项目适用节拍），保留原文覆盖映射、表达目的、视觉概念、`sharedElements`、左闭右开帧区间 `[startFrame, endFrameExclusive)`、素材 ID、音效触发点与审核状态（完整示例见 PRD §10.3）。

### 8.4 音频、交付与局部修订操作规程

- **Sound-First 对齐**：`tools/align_audio.py` 输出词级时间戳 JSON；需真实口播却缺音频的估时版须标 `timingSource: "estimate"`，仅限该口播项目的结构预览。非口播/无声项目可用经验证的音乐、视觉或动作时间轴正式交付。
- **局部修订 5 步**：定位 Scene/Shot → 分析时长与相邻转场依赖 → 保留未变更音频与素材 → 重渲受影响范围（若引擎整片重渲须如实说明） → 联系表前后对照 + `check_output.py` 终检 + 写入项目审核报告的候选归因。

### 8.5 V2.2 生产数据与混合剪辑

`project.json` 增加 inputMode、budget、permissions、toolchainRef；Scene 增加 route、recipeRef、params、intensity、sourceMapping；Shot 增加 displayMode、assetEdits。不适用字段省略；保留原分镜帧区间与字幕原义。已粗剪口播底片是可选输入模式之一（见下段与 PRD §9.6），不是默认或通用前提；采用该模式时源音轨和成片时间轴映射不可丢失。工作流以 `system/workflows/produce-video.md` 为操作入口，详见 `editing-grammar.md`。

## 9. 技术契约、工具映射与可恢复状态

### 9.1 统一时间、坐标与路径规则

- **时间基准**：项目确定帧率下的整数帧 `[startFrame, endFrameExclusive)`；外部音视频时间戳转换记录舍入规则。
- **坐标系**：基准像素坐标（按项目画布；冒烟示例 1080 × 1920），安全区与平台 UI 避让通过 `tokens.css` 统一注入，禁止混用未换算单位。
- **路径与隔离**：统一相对项目/仓库根目录，严禁越界读写；历史成片与已批准风格版本只读。

### 9.2 工具统一返回契约示例

`tools/` 下所有脚本统一输出结构化 JSON（失败时返回明确错误码与恢复建议）：

```json
{
  "status": "blocked",
  "runId": "RUN-20261205-003",
  "artifacts": [],
  "issues": [
    { "code": "ASSET_MISSING", "sceneId": "SC-01", "shotId": "S002", "message": "必需政策原件截图缺失", "retryable": false }
  ],
  "metrics": { "durationMs": 420 },
  "nextAction": "补充真实文件至 assets/ 后从 G2 素材核验恢复"
}
```

### 9.3 状态机与缓存键

状态流转遵循 PRD §11.3：`created → preflight → timing_ready → planned → assets_ready → implemented → previewed → checked → rendered → awaiting_review → approved`。缓存键涵盖输入摘要、风格版本、配方版本、素材哈希、帧率与渲染环境；外部生成保留原文件，确保局部修订零重复付费。

### 9.4 预算、装配入口与依赖失效

首期 `tools/studio.py` 作为拟建逻辑入口：doctor / plan / assemble / preview / check / render / resume / revise；S0 ADR 锁定真实引擎命令、版本和支持范围。预算与计量由程序负责，未获得费用数据标 unknown。每步以输入摘要、依赖及环境版本为缓存键；变化后仅失效依赖路径，并重检相邻转场与全局音画。最小缓存与预算在 S3 落地，S4 进行 3–5 条真实业务对比。见 `performance-budget.md`。

## 10. 三件套质检、五维评分锚点与 12 条反模式库

### 10.1 三件套质检执行标准

| 校验层 | 执行工具 | 阻断条件（Fail 即禁止交付） |
|---|---|---|
| **L1 工程与排版校验** | `hyperframes check` + `compile_tokens.py` | 字体未加载/违规回退、DOM 文字溢出裁切、侵入安全区、对比度不足、非确定性动画 |
| **L2 过程帧视觉自检** | `tools/make_contact_sheet.py`（普通 2–3 帧、复杂 6–9 帧或按变化加密） | 遮挡穿帮、连续对象跳变、明显动态 PPT 感、风格漂移 |
| **L3 成片媒体校验** | `tools/check_output.py`（FFmpeg/ffprobe） | 解码失败、分辨率/帧率不符、时长偏差、必需音轨缺失、削波或非预期静音（无声作品不适用） |
| **独立 Reviewer 复核** | 干净上下文对照 `design.md` 与联系表 | 五维加权 < 4.0/5 或单项 < 3/5 时，先定向修最弱 Scene 再交用户 |

每项校验显式标记 `pass` / `fail` / `not-tested` / `not-applicable` / `needs-review`，严禁将未覆盖项默认标为通过。

### 10.2 五维审美评分锚点表（沿用 PRD §13.3）

| 维度 | 权重 | 1 分：明显不合格 | 3 分：可用待改 | 5 分：达到标杆 |
|---|---:|---|---|---|
| 风格还原与一致性 | 25% | 字体、颜色、材质或运动明显漂移 | 大体一致，有局部偏差 | 同系列且规范稳定 |
| 脚本视觉表达 | 25% | 机械复读字幕或逻辑错误 | 重点基本清楚 | 画面显著增强理解 |
| 构图与视觉质感 | 20% | 混乱、拥挤、低质感 | 可读但普通 | 主次、留白、质感达参考 |
| 动效与镜头连续性 | 20% | 动态 PPT、割裂、穿帮 | 运动可用，连接普通 | Scene 连贯自然、服务推进 |
| 音画与信息节奏 | 10% | 明显错位或读不完 | 基本同步，停留可改 | 强调与语音、停留高度协调 |

### 10.3 反模式库（初始化写入 `quality/LESSONS.md`）

| ID | 反模式 | 识别线索 | 修正与检验 |
|---|---|---|---|
| AP-001 | 动态 PPT 化 | 镜镜标题+卡片，无语义差异 | 按语义重构 Scene；查 3 种迁移构图变化 |
| AP-002 | 无意义运动 | 所有元素重复弹入退场 | 为每个主要运动注明语义作用，删冗余动作 |
| AP-003 | 风格漂移 | 字体/色板/素材质感不统一 | 强制 `tokens.css` 注入 + 联系表对照 |
| AP-004 | 视觉拥挤 | 多个主次不明的图文装饰 | 建立单一焦点、阶段揭示、手机尺度核查 |
| AP-005 | 素材堆砌 | 多张配图重复同一含义 | 保留必要焦点，核查每项素材功能 |
| AP-006 | 机械转场 | 每镜清空画面重新入场 | 改用共享 DOM 元素的 Scene 连续演进或果断硬切 |
| AP-007 | 字幕复读 | 完整口播同时作为中心大标题 | 画面只留关键词/数据，完整句交字幕 |
| AP-008 | 虚假完成 | 只有代码/单张截图，无可播放 MP4 | 必须完成真实渲染、`ffprobe` 与联系表检查 |
| AP-009 | 过度模板化 | 新主题照搬旧场景顺序 | 按语义重选表达，跑迁移验证 |
| AP-010 | 虚构证据 | AI 生成图冒充政策原件或现场 | 替换合法真实资料并核查来源 |
| AP-011 | 隐性规则污染 | 单次局部反馈静默改全局样式 | 走归因、候选版本、回归与审批 |
| AP-012 | 无关资源重做 | 局部改字触发全片重新生图/配音 | 核查依赖与缓存，保留未变更资产 |

### 10.4 项目验收报告模板（自动汇总写入 `checks/review-report.md`）

```markdown
# 项目验收报告
- 项目 ID / 交付版本 / 锁定风格版本 / Run ID
- 输出 MP4 路径 / 媒体规格（ffprobe）/ 音频对齐状态 / 联系表路径
- 检查覆盖范围与感知局限说明

## 1. 三件套质检结果
- L1 `hyperframes check`：pass/fail + 详情
- L2 Contact Sheet 逐镜自检：关键发现
- L3 FFmpeg/ffprobe 媒体与响度校验：pass/fail + 数值

## 2. 独立 Reviewer / 人工五维评审
各维度得分、加权总分、最弱 1–3 处及参考对照。

## 3. 发现问题、修订与批准例外
问题 ID、Scene/Shot 时间码、证据路径、修复动作、重检结果。

## 4. 交付物清单与最终审批状态
成片、工程、分镜、素材授权清单；状态（候选/待审核/已批准）及阻塞项。

## 5. 沉淀候选（不自动晋升）
建议写入 `LESSONS.md` 的反模式、可抽离进 `scenes/` 的优秀配方或风格候选变更。
```

### 10.5 分级质检与停止条件

静态关键帧→变化驱动过程帧→复杂/修订 Scene 动态预览→整片终检；每个正式候选必须独立 Reviewer（缺能力则人工替代、状态明确）。错误区分自动确定性修复、审美重决策、事实/版权阻塞；确定性失败有界重试；审美探索与修订按增益和授权决定，不设统一轮数上限。每项写入已有审核报告，不另建手填问题表。具体执行见 `qa-repair.md`。

## 11. 最佳实践模板、反馈归因与回归测试

### 11.1 统一最佳实践模板（`BEST_PRACTICE_TEMPLATE`）

每条成熟实践按 12 节记录（无证据时标 `draft`，不伪造案例）：
1. 要解决的问题；2. 核心原理；3. 适用条件；4. 不适用条件；5. 决策逻辑；6. 执行步骤；7. 参数与约束引用；8. 正面案例（时间码/联系表）；9. 反面案例与修正；10. 验收标准；11. 关联配方/规则；12. 验证与版本变更。

**候选示例 BP-001：动画必须承担信息表达功能（draft）**
- 问题：每句口播套相同弹入动画，观众看到动效却未理解逻辑关系。
- 做法：每个 Scene 先写表达目的，为每个主要 GSAP 动画标注作用；无语义用途的装饰运动降强或移除（如文件高亮后延续数字成为分类标题，而非清空重弹）。
- 边界：环境微动与节奏过渡允许有适度氛围价值，不机械要求每像素均对应事实。

### 11.2 六类反馈归因与晋升流程

| 反馈范围 | 典型示例 | 正确处理 |
|---|---|---|
| 单镜/项目局部 | 这一镜图片太大 | 直接修当前 Scene，不动共享库 |
| 表达方法问题 | 并列事项画成先后流程 | 记录表达手法修订候选于项目审核报告 |
| 配方/组件问题 | 长标题折行溢出、揭示节奏怪 | 建配方候选版本 + 边界测试 |
| 风格规范问题 | 系列标题普遍偏大 | 建风格候选版 + 新旧样片对照 + 用户批准 |
| 全局审美偏好 | 禁用无意义卡片堆叠 | 用户确认后更新 `AGENTS.md` / `LESSONS.md` |
| 工程与工具问题 | 局部修改触发无关重算 | 修胶水脚本、依赖或缓存策略 |

入库顺序：记录归因 → 查重 → 沙盒验证 → 新旧对照 → 最小回归 → 用户批准 → 发布新版并跑 `sync_registry.py`。

### 11.3 MVP 最小回归测试集

按已验证类型覆盖；口播/图文样例包括短/长标题折行、中英文混排、真实证据引用、1 个跨镜连续 Scene、3 种不同内容或叙事结构的迁移、真实口播对齐、违规字体/安全区注入拦截、素材缺失恢复、局部修订与新会话断点恢复。

## 12. 阶段建设计划、验收映射与 S0 实验记录

### 12.1 与 PRD S0–S5 严格对齐

| 阶段 | 文档与工具建设重点 | 不可替代的实物门禁 |
|---|---|---|
| **S0 底座验证** | `AGENTS.md`、`README.md`、最小目录、`tools/` 3–5 个胶水脚本、ADR-001 | 跑通 HyperFrames + FFmpeg + WhisperX，输出 10–15 秒所选类型技术样片及联系表，按项目主节拍与格式测试 |
| **S1 标杆复刻** | `REF-001/motion.md`、过程帧、候选 `design.md` + `tokens.json/css` | 关键排版、动效与连续 Scene 复刻样片获用户认可 |
| **S2 迁移锁定** | 导演简报、表达手法、高频 `scenes/` 配方、兼容校验 | 3 条内容与表达需求不同的迁移短片（不限定数据/流程/对比）真实渲染且用户批准，正式发布 **L5 风格** |
| **S3 自动生产** | 完整 `produce-video.md`、Sound-First、公共素材、混合包装、配方装配、分级质检与独立 Reviewer、授权和断点恢复；补验证不同主节拍/媒介项目 | 1 条完整真实脚本端到端出片，记录耗时成本，通过失败恢复测试 |
| **S4 复用修订** | `media/catalog.json` 私有素材检索、复用率与效率测量、`LESSONS.md`、轻量审核页 | 3–5 条同风格业务视频与同质人工基线对比，局部修订零无关付费重做 |
| **S5 多风格扩展** | 第 2 种差异风格、外部生成适配器、可选本地 CLIP 搜片 | 不改通用契约跑通显著不同类型及工具；配方按质量适配 |
| **S6 工作台升级（W0–W4）** | `tools/workbench.py` + `workbench/` + `tools/workbench_revisions.py` + `tools/deliver.py`（W1 修订闭环、W3 审片交付与晋升、W2 从零创作） | 批注→复制修订指令→用户自己的 Agent 修订并标 fixed→对照确认→批准→五类交付包全闭环（ADR-013：工作台不拉起 Agent），且纯 CLI `AT-10` 持续成立 |

### 12.2 与 PRD 30 条验收用例（AT-01~AT-30）映射

| PRD 用例 | 本规范支撑的产物与工具 |
|---|---|
| AT-01、02 | `references/REF-xxx/motion.md`、过程帧、HyperFrames 复刻对照 |
| AT-03、05 | `tokens.css`、11 类表达手法、3 语义迁移样片、Scene 共享 DOM 联系表 |
| AT-04 | `tokens.json` 红线、`hyperframes check` 与违规注入拦截日志 |
| AT-06 | `tools/align_audio.py` 词级时间戳、字幕与关键动效对齐验证 |
| AT-07、08、09 | `project.json` 状态机、`storyboard.json` 依赖、断点恢复与局部修订对照 |
| AT-10、15 | `AGENTS.md` + CLI 全自动执行、真实成片与「待人工验收」标注 |
| AT-11、12 | 配方兼容检查、风格候选版本新旧样片对照与审批记录 |
| AT-13、14 | 外部生成适配器记录；无权限/不可用时 `blocked` 与人工交接清单 |
| AT-16 | `media/catalog.json` 私有素材检索调用 + 第 2 风格包独立验证 |

| 新增 PRD 用例 | 本规范支撑 |
|---|---|
| AT-17、21 | `recipe-contract.md`、装配调用、缓存与依赖重检 |
| AT-18 | `asset-acquisition.md`、合法公共素材适配与阻塞测试 |
| AT-19 | `editing-grammar.md`、已粗剪口播映射、混合画面模式 |
| AT-20、23 | `performance-budget.md`、授权与真实同质效率对照 |
| AT-24–26、29、30 | `style-genome.md`、基因证据、独立迁移、实际创新对照、新参考项目与多参考 |
| AT-27、28 | `creative-profiles.md`、不同主节拍/画幅、原创与工具开放性验证 |
| AT-22 | `qa-repair.md`、分级预览与修复上限 |

### 12.3 S0 技术实验记录模板（`system/decisions/ADR-001-s0-validation.md`）

记录内容：系统环境与工具版本（Node/Chrome/FFmpeg/Python/WhisperX/HyperFrames）、测试输入（口播/字体/本地素材）、实际执行命令与日志、渲染 MP4 规格与耗时、`hyperframes check` 与联系表结果、感知局限、是否锁死 HyperFrames 为主底座的理由、阻塞与进入 S1 的前提条件。严禁用空报告或未执行日志冒充通过。

## 13. 交给 Codex 的 S0 启动任务（直接可用）

将下面提示词连同两份 V2.2 文档交给 Codex 即可启动 S0：

```markdown
# AI Video Studio S0 环境与底座验证任务

先读 `AGENTS.md`、`PRD.md`（V2.2）§18、§22 与 `system/DOCUMENTATION.md`（V2.2）§12–13，严格按 S0 门禁执行，不要提前建设复杂界面或生成大量空目录：

1. **环境与底座核查**：检查本机 Node.js（22+）、Chrome/Chromium、FFmpeg/ffprobe、Python 3 及音频对齐工具（WhisperX / faster-whisper / hyperframes transcribe）；验证 HyperFrames CLI 与 `heygen-com/hyperframes` 技能的实际安装方法和版本；在授权范围内安装。保护已有工程与历史输出，输出简明环境与差距报告。
2. **初始化最小骨架与胶水脚本**：按需创建 `AGENTS.md`、最小目录（`styles/`、`media/`、`tools/`、`projects/`、`quality/LESSONS.md`），并编写最小可用脚本：
   - `tools/sync_registry.py`（扫描风格、配方与 `media/catalog.json` 自动生成 `system/registry/index.json`）
   - `tools/compile_tokens.py`（将 `tokens.json` 编译为 `tokens.css` 并校验红线）
   - `tools/make_contact_sheet.py`（用 FFmpeg 按时间等分抽帧拼出 Contact Sheet 联系表）
   - `tools/check_output.py`（用 ffprobe 检查规格、音轨与时长，FFmpeg 完整解码及响度检测）
3. **完成 S0 端到端冒烟样片**：
   - 在 `projects/PROJECT-S0-SMOKE/` 用一段 10–15 秒任意类型测试片（如有口播）（或本地占位 TTS）完成词级时间戳对齐；
   - 定义临时 `tokens.json` 编译为 `tokens.css`（9:16，1080×1920，中文字体）；
   - 用 HyperFrames 编写 1 个包含 2 个连续 Shot 的单一 Scene（演示「条款高亮 → 提取数字」跨镜延续，且混入 1 个本地素材）；
   - 依次跑通 `hyperframes check` → 渲染 MP4 → 生成 Contact Sheet 联系表 → 跑通 `tools/check_output.py`，记录 `ADR-001` 实验报告。
4. **交付物**：输出可播放 MP4 路径、联系表图片路径、所有真实校验日志与耗时数据、能力限制清单。确认 S0 通过后，提交证据并在已有合法标杆且获授权时进入 S1；否则标明所缺输入。
```
## 14. 专项执行规范导航（V2.2）

| 规范 | 触发读取条件 | 产物或执行依据 |
|---|---|---|
| `system/standards/style-genome.md` | 参考学习、迁移、创新比较 | 基因证据、用户偏好、真实动态对照 |
| `system/standards/master-director.md` | 正式新片通读；小样与返修按表选读 | 导演构思、制作流程、五个自查角度 |
| `system/standards/director-craft.md` | 一切视觉导演、布局与动效实现 | 先静态后动态、非卡片盒美学、反廉价看板红线 |
| `system/standards/creative-profiles.md` | 类型/主节拍/工具选择 | 开放 profile、时间映射、工具能力验证 |
| `system/standards/production-strategy.md` | 导演分镜、决定创意投入 | Scene 路由、全片节奏与验收 |
| `system/standards/recipe-contract.md` | 选择、装配、原创或晋升配方 | manifest、params、装配失败处理 |
| `system/standards/asset-acquisition.md` | 素材缺口或公共来源 | 统一查询、授权、下载与替代 |
| `system/standards/editing-grammar.md` | 真人口播与混合包装 | 源帧映射、B-roll、字幕、主体保护 |
| `system/standards/performance-budget.md` | 预检、预算、缓存与 S4 测量 | project budget、runs 指标、硬停止 |
| `system/standards/qa-repair.md` | 预览、检查、修订与交付 | 阶段化 QA、Reviewer、修复停止 |
| `golden-examples/README.md` | 风格学习、范例匹配 | 真实样片引用、正反例索引 |

不再为普通生产新增独立手工表。PRD 是业务目标与验收权威，本规范负责目录和治理，专项标准负责执行细节；遇到冲突先遵循安全与审批规则，再记录冲突并由用户确认，不自作主张改写已批准资产。
