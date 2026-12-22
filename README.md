# AI Video Studio · V3.0 本地候选版

[六条原创片初稿与改稿](quality/v3/index.html) · [使用和恢复指南](specs/V3/README.md) · [看片与中断续改](specs/V3/comfort.md) · [七阶段实测](quality/v3/STATUS.md) · [看片与返修验证](quality/comfort/README.md)

[三片初稿与改稿对照](specs/V3/review-three.html) · [剪辑、复核与交付验证](specs/V3/editor-validation.md) · [持续研发与验收台账](specs/V3/loop.md)

本机直接打开对照页，记录偏好后点「导出我的记录」。页面需要本地作品文件。更新代码后请重启已运行的工作台，重新打开剪辑页。

保留 V2.2 工程目录与历史记录。试拍、返修接手、偏好和镜头缓存的用法见上方指南。

> **从这里开始**
> 1. 启动工作台：`.venv/bin/python tools/workbench.py --open`（只监听本机）。
> 2. 在首页写想法或导入脚本，选择风格和素材，点「整理创作需求」。确认建单后，复制制作指令并发到当前项目的 AI 对话。也可以直接在对话中提出需求。
> 3. 在「制作进度」查看是否接手。在「我的作品」打开成片，暂停点画面写意见。提交后留在看片页即可查看进度和前后对比。在线等候的制作会话可直接收到意见。若会话已结束，在项目对话说「接着改」。验收后点「交付」下载。专业功能常驻侧栏。
>
> **[人机协同剪辑台](specs/edit.md)**　在「我的作品」「制作进度」「分镜」或「看片」打开。通过 `edit.get`、`edit.apply` 共用剪辑工程，使用 `edit.render` 导出剪辑修订并交回审片。
>
> **[看片与返修指南](specs/S17-review/README.md)**　按镜头或台词定位、循环检查转场、找回草稿、核对交付版本。AI 可通过 `project.review_map` 读取审片清单。
>
> **[配音、来源与改动核对](specs/S18-creator/README.md)**　逐句比较两份录音、登记脚本依据、查看返修涉及的画面和音轨。
>
> **[导演选稿](specs/S25-director-trials/README.md)**　同一脚本试拍三版，逐镜组合、试修和复核，可载入摄影棚继续编辑。
>
> **[逐镜摄影与重音帧审片](specs/S24-lens/README.md)**　在画面点选转焦位置，比较原图和试拍，定位构图与高光问题。
>
> **[原创布景与自动审片](specs/S23-scenes/README.md)**　从几何部件搭景，试拍后逐帧定位停留与突跳。
>
> **[三维摄影棚与导演试拍](specs/S22-cinema/README.md)**　按台词试道具、布光和机位，先看副本，再决定是否保存。
>
> **[转场试修与成片回看](specs/S21-continuity/README.md)**　同步对照硬切和连续动作，保护台词重音，试修副本后逐处回看。
>
> **[美术选稿与画面检查](specs/S20-art/README.md)**　同镜对比三稿，调整主词和动作落点，回看成片中需要留意的时间段。
>
> **[导演预演、创作偏好与画幅副本](specs/S19-direction/README.md)**　先听分镜节奏，记下希望保留或避免的做法，再试多种画幅。
>
> 当前在做的事和等你决定的事见 [持续研发台账](specs/V3/loop.md)；范围见 PRD 开头的「V3.0 本地候选范围」。S13 的决定记录保留在 `specs/S13-polish/decisions.md`。

通用 Agent-First 视频创作工作室：**学习优秀作品的风格基因 → 面向新内容独立创作 → 忠实迁移与创造性演进 → 用实际视频验证质量**。质量优先，效率仅优化无效重复。所有已实现能力、适用范围与超越结论须真实验证。

- `AGENTS.md`：全局执行入口；`START_CODEX.md`：启动任务。
- `PRD.md`：完整产品基线；`system/DOCUMENTATION.md`：知识、资产和工程契约。
- `system/standards/style-genome.md`：核心学习、迁移、超越机制；`creative-profiles.md`：不同视频类型、时间轴与工具适配。
- 其余六个专项标准与五个工作流按需读取，`golden-examples/README.md` 定义审美范例。
- HyperFrames、FFmpeg、WhisperX 等是候选工具；没有单一工具、固定口播、固定画幅、固定场景配方或统一创作配额。权限、真实性、版权及明确预算不可越权。未验证的能力如实标记。

V2.2 保留 V2.1 原文件与版本；本目录是新的完整文档基线。合并前核对已有仓库，保护历史资产。详见 CHANGELOG.md。

## 已实测能力（S0，2026-12-05）

只列出经过真实运行验证的能力；细节、耗时和局限见 `system/decisions/ADR-001-s0-validation.md`。**技术通过不等于好看**：S0 样片只是技术冒烟，没有经过审美验收。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 环境自检 | `tools/studio.py doctor` | 12 项：Node、FFmpeg/ffprobe、Python、HyperFrames、Chrome、HyperFrames 遥测已关、三个对齐引擎、字体 sha256 |
| Token 编译与红线 lint | `tools/compile_tokens.py build\|lint\|zones` | 未批准字体、色板外颜色（hex/rgb/hsl/命名色）、字号越界或不在阶梯上，定位到文件:行 |
| 中文口播对齐 | `tools/align_audio.py --engine funasr` | FunASR fa-zh 强制对齐（停顿边界平均误差 46 ms）+ ASR 内容核对；WhisperX、hf transcribe 作为备选；全部可离线 |
| 时间轴与分镜校验 | `tools/emit_timing.py [--rebase]` | 整数帧左闭右开；镜头缺口/重叠、锚点漂移、字幕按词边界拆分且与脚本逐字一致、尾留上限、工程时长一致、motion 断言生成 |
| 合成检查 | `tools/hf_check.py` | HyperFrames check + 平台安全区升级为阻断 + 字幕带 + 运动断言 + 快照 + 稳态对比度（按帧号补采，绕开 HyperFrames 每次 5 个时刻的上限） |
| 门禁化渲染 | `tools/render.py` | 仅 checked 且检查报告与当前工程指纹一致时渲染；HyperFrames 0.10.15，1080×1920 竖屏，同一工程渲染结果逐字节一致 |
| 成片终检 | `tools/check_output.py` | 规格、帧数、完整解码、响度、真峰值、中段静音、首尾静音（50 ms 精度）、首帧空白、画面静止（排除颗粒）、成片 sha256 |
| 联系表 | `tools/make_contact_sheet.py` | 按镜头采样 + 转场 cue 加密采样，带 SMPTE 时码 |
| 项目状态机 | `tools/project_state.py` | 门禁基于真实产物；倒退须经 revising 并写原因 |
| 索引 | `tools/sync_registry.py` | 重复 ID、失效路径、授权缺失 |
| 违规注入回归 | `scripts/s0_injection.py` | 6 类违规 + 对照组 + 检查后改动，8/8 符合预期 |
| 独立 Reviewer | `tools/review_packet.py` + 干净上下文子代理 | 复核包含覆盖范围、注入反例、运动断言、尾留声明与渲染来源指纹；S0 进行了 4 轮（v004–v007）；只能看静态帧和音频包络，连续运动与听感无法验证 |

## 已实测能力（S1，2026-12-06）

细节见 `system/decisions/ADR-002-s1-benchmark.md`。**S1 已验收关闭（2026-12-06）**：`STYLE-001@0.1.0` 已通过 **L2/L3 候选初审**（三段复刻 A v005 / B v007 / C v009 获 `approved-study`），待 S2 迁移验收后发布 L5 正式版。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 参考片导入 | `tools/ref_import.py` | 原片只在 `references/<ID>/source/` 存一份（不入库），记录 sha256 与授权 |
| 参考片解析 | `tools/ref_analyze.py` | 镜头切分、事件地图、转写（繁转简、按停顿成句）、响度、逐帧过程帧、定点测量（curve / ink / look）；全部在断网沙箱内，带输入哈希缓存 |
| 风格 tokens 扩展与证据 | `tools/compile_tokens.py build\|lint\|evidence` | background / elements / layout / rules / audio 节编译为 CSS 变量；每个值须有证据（测量文件或 GEN-xxx），覆盖率检查 |
| 占位口播 | `tools/tts_preview.py` | macOS say → 48 kHz 立体声 → 两遍 loudnorm（-16 LUFS） |
| 复刻对照 | `tools/compare_repro.py` | 相对时间缩放对齐；事件窗口按序配对（未配对与连续运动单列）；色调与缓动对照；含原片画面的并排视频与成对帧只留本地 |
| 复刻复核包 | `tools/review_packet.py --mode repro` | 原段过程帧、成对帧、对照度量（去掉模型自评）、候选 design/tokens、相关 GEN；写到 `local/`（不入库） |
| 三段复刻 | `projects/PROJECT-S1-REPRO-{A,B,C}` | 人物开场、隐喻物件、组织图谱连续 Scene；全部走完门禁链 |

## 已实测能力（S2，2026-12-06）

细节见 `system/decisions/ADR-003-s2-migration.md`。**S2 已于 T7 验收收口（2026-12-06）**：工具补强与三条迁移+演进流程全门禁跑通；用户审看后因旧版网页看板质感偏廉价与动效呆板（`AP-013`/`AP-014`），**暂缓 `STYLE-001@1.0.0` L5 发布**，认可先以 `PROJECT-M3-DIRECTOR (v002)`（暗房审片台 + `director-craft.md`）为新审美标杆方向重铸风格工艺。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 可读时长与复读检测（`BP-031`） | `tools/emit_timing.py` | `holdsFor` 校验关键标签在屏完整可读时长（默认 ≥ 1.0 s，阻断 `LABEL_HOLD_TOO_SHORT`）；同期字幕复读告警 `LABEL_REPEATS_CAPTION`（≤ 5 字短词与白名单豁免） |
| 双版本盲序对照 | `tools/compare_variants.py` | 同脚本两候选并排/盲序视频、`blind-key.json` 隔离、节奏/空帧/可读时长/色调汇总；复核包 `review_packet.py --mode compare` |
| 程序化音效与混音 | `tools/sfx_lib.py`、`tools/audio_mix.py` | 48 kHz 立体声商务音效（`SFX-whip/reveal/hit/draw`）、`sfxCues[]` 按帧混音 + 两遍 loudnorm（-16 LUFS） |
| 迁移、演进与配方沉淀 | `projects/PROJECT-S2-{MIG-1..3,EVOLVE}`、`scenes/SCN-*`、`scripts/validate_recipes.py` | 3 条政策新脚本独立导演与 `evolve` 盲审对照；5 个单级配方包通过 10/10 短/长边界 `hf_check`；6 条范例索引暂保持 `validated`（`approval: null`） |
| 导演工艺与确定性帧导出 | `system/standards/director-craft.md`、`tools/export_html_video.mjs`、`projects/PROJECT-M3-DIRECTOR` | 暗房审片台标杆短片 `m3-director-v002.mp4` 单轴确定性逐帧导出并通过 `check_output` 与同脚本并排对照 |

## 已实测能力（S3，2026-12-06）

细节见 `system/decisions/ADR-004-s3-production.md`。**S3 已验收收口（2026-12-06）**：打通统一 CLI、步骤级缓存与局部修订、私有素材入库与混装、以及非口播跨画幅全链路；两项异构实物成片（`PROJECT-S3-FULL-OISP v003` 与 `PROJECT-S3-VISUAL-16X9 v002`）与 `GEX-007`/`GEX-008` 均经独立上下文复核并推进至 `approved`。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 统一生产工作流 CLI | `tools/studio.py` | `init / plan / assemble / preview / check / render / resume / revise / status` 与 `--direct`（保留全部强制门禁并标注待人工验收）；支持 `hyperframes` / `html-director` / `remotion` 三个渲染引擎（S7 引擎注册表 `tools/engines/`） |
| 缓存失效与预算守卫 | `tools/_cache.py`、`tools/_budget.py` | 步骤输入 SHA-256 指纹、`scene_text`/`shot_asset` 仅失效受影响 Scene 并保护 `emit_timing` 与历史导出；原子账本预算硬阻断与三类错误重试上限 |
| 私有素材入库与供应链 | `tools/media_ingest.py`、`tools/asset_acquire.py` | `ffprobe` 探针、VFR 转 CFR、目录检索、保护区标注；覆盖 `local` / `pexels`（离线 Mock + 无密钥阻断）/ `procedural` / `image-generation`（HTTP 503 诚实降级与无权阻断） |
| 参数化装配与跨画幅配方 | `tools/assemble.py`、`scenes/SCN-*` | 9 个配方通过 18/18 边界测试（含跨画幅 `SCN-editorial-callout` 与 `SCN-hybrid-broll-frame`）；`sourceMapping` 源帧区间与 `safeZones.subject` 冲突检测 |
| 故障恢复回归 | `scripts/s3_resilience.py` | 6 类注入回归全部通过（缺素材恢复 `AT-07`、局部修订缓存命中 `AT-08/21`、预算停机 `AT-20`、分类修复 `AT-22`、Pexels 阻断 `AT-18`、生图鉴权阻断 `AT-14`） |
| 异构双成片实战验证 | `projects/PROJECT-S3-FULL-OISP`、`projects/PROJECT-S3-VISUAL-16X9` | 189s 竖屏全稿混装长片（`-16.0 LUFS / TP -3.8 dBTP`）与 20s 16:9 横屏 120 BPM 非口播片（11/11 全 `pass`），均获 `approved` 与独立复核归档 |

## 已实测能力（S4–S5，2026-12-06）

细节见 `system/decisions/ADR-005-s4-s5-reuse-and-multistyle.md`、`system/decisions/ADR-005-s4-efficiency.md` 与 `system/decisions/ADR-006-s5-multistyle.md`。**S4 与 S5 已全部验收收口（2026-12-06）**：
- **S4**：`PROJECT-S4-{A,B,C,C-EVOLVE}`（`4.17–4.59`）与 4 个暗房配方 `SCN-lightbox-{steps,broll,dossier,balance}` 全部晋升 `approved`；`PROJECT-S4-REUSE-{1,2,3}` 留存 `awaiting_review` 待小修。
- **S5**：正式发布不可变 L5 **`STYLE-003@1.0.0`**（精密光学实验室 16:9 120 BPM 非口播）、晋升 3 个光学配方 `SCN-optics-{telemetry,waveform,matrix}` 与 `PROJECT-S5-{OPTICS-FULL,MIX-CHECK,V100-BASE,V110-CAND,OPTICS-DEMO}` 至 `approved`，并入库 `GEX-009` 与 `BP-039`–`BP-041`；`STYLE-002@1.0.0` SHA-256 保持不变，`1.1.0` 盲审等效留档 `candidate`；`assemble.py` 接入 `AT-11` 硬拦截，`scripts/min_regression.py` 达 9/9、全仓 14 配方 / 28 边界用例通过。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 本地可视化创作工作台 | `tools/workbench.py`、`workbench/` | 极简浅色编辑室，支持项目新建与总览、视频播放与 A/B 并排同步对照、时间码批注（含 `/api/promote/triage`）、动态 `paramsSchema` 表单、9:16/16:9 安全区与主体保护区叠加、配音上传与全链路步骤、私有素材拖拽入库与任务控制台；8 大用户旅程（J1–J8）Headless Chrome 端到端通过 |
| S4 批量复用与局部修订实证 | `tools/assemble.py`、`tools/benchmark_s4.py`、`projects/PROJECT-S4-REUSE-{1,2,3}` | 零改 `SCN-lightbox-{dossier,balance,steps}` 源码经 `studio.py` 导出 3 条 `STYLE-002@1.0.0` 竖屏短片（墙钟 `6.69s–7.20s`）；`REUSE-1` 单场景 `SC02` 局部修订实测命中上游缓存并保留 `v001.mp4` 不变 |
| 版本治理、装配强拦截与多参考借用 | `tools/promote.py`、`tools/assemble.py`、`tools/studio.py`、`scripts/min_regression.py` | `AT-11` 装配期硬拦截（`RECIPE_STYLE_INCOMPATIBLE`）、`AT-30` 多参考合法动效借用（`PROJECT-S5-MIX-CHECK v004` `9.48/10`）、`AT-12` 不可变升级锁（`1.0.0` SHA-256 零变、`1.1.0` 盲审等效）与 9/9 最小回归集 |
| 第 2 种 L5 风格与原生配方矩阵 | `styles/STYLE-003/versions/1.0.0/`、`scenes/SCN-optics-*`、`projects/PROJECT-S5-OPTICS-FULL` | 全仓 **14 配方 / 28 边界用例**通过 `validate_recipes.py --check-hf`；20s 四幕 16:9 非口播标杆片 `v004` 通过 `check_output` 11/11、`107/107` 稳态对比度与独立评审 `4.31/5.0` 并入库 `GEX-009` |
| P1 离线生视频契约与语义同义词检索 | `tools/asset_acquire.py`、`tools/media_ingest.py` | 支持 `video-generation` 权限/预算守卫与回调解码核验（离线零外费）；支持轻量化离线同义词检索（显式标 `clipEnabled: false`） |

## 工作台修订闭环（S6-W1 建立，2026-12-08 按 ADR-013 改为交接）

细节见 `system/decisions/ADR-013-agents-work-in-repo.md`（原内置 Agent 设计见 ADR-007，已被取代）。启动：`.venv/bin/python tools/workbench.py`，浏览器打开提示的地址。

**分工**：系统主要给 Agent 用。Agent（Codex / Claude Code）直接在本仓库里工作，用 MCP 服务 `avs` 或 `tools/ops.py` 以及仓库里的上下文与素材，快速完成用户下发的视频任务；浏览器工作台供用户审片和验收，不拉起任何 Agent。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 批注 → 修订指令 | 审片页勾选批注 →「复制修订指令」（`GET /api/projects/<id>/handoff`，操作 `feedback.handoff`） | 指令写明边界与闭环做法；粘贴到自己的 Agent 会话 |
| Agent 修完 → 待你确认 | Agent 经 `feedback.mark` 标 in_progress → fixed（必须带已导出版本） | 工作台按版本归并为 `FIX-vNNN` 轮次；Agent 中途放弃时用户可「收回」 |
| 逐条对照确认 / 退回 | 修订卡片「逐条对照确认」、总览页「待你确认」 | 左右同步跳到批注时间点；退回须附说明，再复制指令交给 Agent |
| 任务持久化与取消 | 任务控制台 | `.workbench/jobs/` 跨进程共享（工作台与 Agent 的 MCP 服务可同时运行），进程组取消、超时强杀、同项目互斥 409 |

## 全链路加固与审片交付闭环（S6-W3，2026-12-07）

细节见 `system/decisions/ADR-008-s6-w3-delivery-and-hardening.md` 与 `specs/S6-workbench/w3-tasks.md`。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 正式五类交付归档与 ZIP（AT-10 独立） | `tools/deliver.py`、`python tools/studio.py deliver --project ...`、`POST /api/projects/<id>/deliver` | 按 PRD §12.3 生成 `deliverables/<ver>/`（`01-video/`、`02-editable/`、`03-storyboard-assets/`、`04-quality-reports/`、`DELIVERY.md` + `delivery-manifest.json`）及可下载 ZIP；默认要求 `approved`（可 `--allow-draft` 导草案），递归拦截 `unverified`/`reference-only`/`forbidden` 与 `references/` 未授权素材（`LICENSE_VIOLATION`） |
| 审片签收、六类分诊与交付台 | 审片页顶部「批准为正式成片」+ 右侧「交付与分诊」Tab | 经 `project_state` 门禁签收后一键导出正式交付包并下载 ZIP；聚合 `promote.triage_feedback` 展示 PRD §14.1 六类归因分布；并排模式独立 A/B 音轨切换与非破坏性 `<video>` 局部刷新 |
| 质检结论与跳帧（S6-W3b） | `tools/qc_explain.py --project ... [--text]`、审片页「质检」 | 一句结论（可以交付 / 需要你看 N 处 / 有 N 项阻断）+ 中文逐项解释 +「跳到 mm:ss.cc」；报告与当前成片或工程不对应时判阻断 |
| 批准绑定版本（S6-W3b） | 审片页「批准为正式成片」 | 写明批的是哪一版；需复核项须勾选「已看过」；版本非最新、sha 不符、报告过期一律拒绝；记录 sha256 与已知情项 |
| 封面与 SRT（S6-W3b） | 播放器「设为封面」/ 快捷键 C；`tools/export_srt.py --project ...` | 封面按帧精确抽原尺寸 PNG，同版本才进交付包；SRT 取自渲染用的 timing 文件，工程改动过则不生成；非口播项目不适用 |
| 候选风格晋升 L5 正式版（AT-12） | 资产中心 → 风格系统「晋升为 L5 正式版」（`POST /api/styles/promote`） | 必填目标 SemVer、审批人与不可变锁定确认框后晋升至 `versions/<ver>/` 并锁定，既有 L5 版本 sha256 与历史项目引用零改动 |

## 从脚本到首版与日常管理（S6-W2 / S6-W4，2026-12-07）

细节见 `system/decisions/ADR-009-s6-w2-w4-first-cut-and-ops.md`、`specs/S6-workbench/w2-tasks.md` 与 `specs/S6-workbench/w4-tasks.md`。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 7 步首版向导与智能拆幕（AT-10 独立） | `tools/first_cut.py`、`python tools/studio.py {draft-storyboard, first-cut}`、分镜页 `#sb-pipeline-strip` / `#sb-btn-draft-sb` | 识别 `voice.*` > `voice-tts.*` 音轨优先级及非口播 `optional` 状态；按脚本分段/时间戳估算连续帧区间，自动绑定兼容风格的 Scene 级配方与合法参数（409 防误覆盖）；分镜页支持确定性 `stopAfter` 流水线与受控 `Agent` 首版双模式弹窗 |
| 成熟项目安全克隆与标签归档（S6-W4） | `tools/workbench_ledger.py`、`POST /api/projects/<id>/clone`、`PATCH /api/projects/<id>/meta`、总览页卡片操作 | 白名单拷贝创意输入并剥离历史导出、审片批注、交付包、隐藏文件与符号链接，源项目保持零改动；元数据仅开放 `title`/`archived`/`tags`/`notes` 原子写回，拦截 `status`/`exports`/`approval` 等禁止字段（`400 FIELD_FORBIDDEN`） |
| 跨项目成本与运行可观测性账本 | `GET /api/ledger`、总览页「成本与运行账本 (W4)」 | 聚合全仓项目/归档/批准数、交付与导出产出、修订花费/耗时（缺失费用诚实标为 `unknown`）、待改/待确认批注与后台任务成功率；全栈浏览器 E2E 第 1–7 步（含真实 `first_cut` 至 `checked` 与 W4 账本）及 332 项 `pytest` 全绿通过 |

真实沙箱验收：2 条批注经 REV-001（$1.41 / 320s）与续修 REV-002（$1.82 / 95s）后均 `verified`，沙箱外零改动。随后经用户授权由 Claude 模拟真实用户再跑 3 轮（含含糊批注、超出能力的批注），据此修复 Agent 被拒后放弃、渲染后无法再迭代等问题，修复后全新会话 0 次被拒一次修好（详见 ADR-007 §6）。沙箱已删除，证据在 `specs/S6-workbench/evidence/`。

审片快捷键：空格 播放/暂停，←/→ 逐帧，Shift+←/→ ±1 秒，M 在此帧记批注；并排对照可「循环 ±1.5s」反复看批注处动效。

## Remotion 第三引擎（S7，2026-12-07）

细节见 `system/decisions/ADR-010-s7-remotion-engine.md` 与 `specs/S7-engines-toolbox/`。许可：Remotion License 的 Free License（用户确认属个人 / ≤3 人组织），锁定 4.0.549。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| Remotion 工程全链路 | `studio.py init --engine remotion` → `plan` → `assemble` → `preview` → `check` → `render` | 工程在 `projects/<PID>/remotion/`（React/TSX）；`generated/` 由工具生成（timing/tokens/fonts/project/scenes）；check = tokens lint（含确定性规则）+ tsc + Composition 规格核对；220 帧 1080×1920 带配音约 4–6 秒出片 |
| 工作台打开引擎 Studio | 审片页按钮（按引擎显示 HyperFrames 预览 / Remotion Studio / 打开导演 HTML） | Remotion Studio 服务端断网、只监听 127.0.0.1、关闭 Ask AI；Studio 页面打开时会向 bugs.remotion.dev 查询本版本已知缺陷（只带版本号，无开关），任务日志如实提示 |
| Agent 与 skill | `.claude/skills/remotion-avs`（Agent 可 `Skill(remotion-avs)`） | 中文路由 + 原样收录官方 v4.0.549 方法论 7 个文件；Agent 子进程实测可加载 |
| 双引擎对照片 | `projects/PROJECT-S7-RMT-CMP`（对照 `PROJECT-S4-REUSE-1`） | 同脚本/分镜/混音；对照图在 `review/compare-hf-v002-vs-remotion-v001.png`；结论由 Claude 给出，待用户审看 |

## 动效工具包（S8，2026-12-08）

细节见 `system/decisions/ADR-011-s8-motion-toolkit.md` 与 `specs/S8-motion-toolkit/`。目录与评级见 `system/toolbox/TOOLBOX.md`，工作台入口为「资产与基因库 → 工具箱」。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 第三方动效/风格 skill | `third_party/skills/`（19 个仓库锁 commit，2790 个文件带 sha256）+ 5 个中文路由 `.claude/skills/avs-*` | 工作台 Agent 可经 Skill 加载；共享硬规则在 `third_party/skills/RULES.md`；rnskill 仅限非商用 |
| 动效库 | `studio.py libs`（three / three.quarks / postprocessing / lottie / tweakpane，本地 import map） | html-director 与 Remotion 各一条 three.js 片段，两次渲染逐字节一致；种子随机见 `tools/runtime/seeded.js` |
| Blender 素材 | `tools/blender_render.py`（`scripts/install/blender.sh`） | 断网沙箱、项目内脚本 → 透明 ProRes 4444 |
| Manim 公式镜头 | `tools/manim_clip.py`（`scripts/install/manim.sh`） | 中文 Text + LaTeX + ctex 中文公式 → 透明 ProRes 4444 |
| 抠像 / 超分 | `tools/matte.py`、`tools/upscale.py`（`scripts/install/{rembg,realesrgan}.sh`） | 本地模型、断网沙箱；派生素材继承源授权 |
| EffectCraft 合成 | `tools/effectcraft_render.py`（`scripts/install/effectcraft.sh`，本地编译 CLI） | 项目内 AE 式 JSX → 透明 ProRes，中文 OFL 字体，两次渲染逐帧一致；保留 `.ecproj` 可再编辑 |
| blender-mcp | `scripts/install/blender-mcp.sh`；已按用户决定注册到 Claude Code（user 级） | 外部资产与生成默认关闭、遥测双重关闭；仅供用户交互使用，工作台 Agent 不可用 |
| 参考片取色 | `ref_analyze.py --steps palette` → `analysis/palette.json`；`tools/palette.py --images <目录> [--tokens <tokens.json>]` | colorthief + culori 锁版本、断网沙箱；REF-001 51 帧 0.4 s，比对 STYLE-001 命中 6/8；只作候选证据，需人工筛选 |

重依赖工具装在 `~/.avs-tools/`（不进仓库）。`studio.py doctor` 显示各工具是否就绪；工作台 Agent 不能直接调用这些工具。

## Agent 标准接口层（S10，2026-12-08）

细节见 `system/decisions/ADR-012-s10-agent-interface.md` 与 `specs/S10-agent-interface/`。工作台里人能做的操作，Agent 都有对应接口；属于用户决策权的操作被显式标为 human，接口不提供。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 操作注册表 | `tools/ops_registry.py` → `system/registry/ops.json` | 138 个操作（V3.0），分五级：read / project / library-add / external / human；`tests/test_ops_parity.py` 保证工作台每条路由都已登记 |
| 通用 CLI | `tools/ops.py list \| describe \| call <op> --json '{…}'` | 对克隆的临时项目跑通 plan → render → 质检结论，结果与 `studio.py` 一致；拒绝类错误码结构化返回 |
| MCP 服务 | `tools/mcp_server.py`（`.mcp.json` 登记为 `avs`，`mcp==2.3.0`，`scripts/install/mcp.sh`） | stdio 传输，自身零网络连接；长任务返回 jobId，`job.get` 可带 `waitSec` 等待；只挂 MCP 的全新 Claude 会话从零做到 checked |
| 与工作台同时运行 | `.workbench/jobs/` 跨进程共享 | 任务互相可见；同项目写任务跨进程互斥；任意一方重启都不误标另一方的运行中任务 |

尚未实测（不可当作可用）：真人正式配音替换 `tts-preview`、配置真实 `PEXELS_API_KEY` 在线搜索下载、外部付费生图/生视频真实配额调用、基于神经网络权重的 CLIP 检索（当前 `clipEnabled: false`），以及与外部纯人工制作团队的同等难度耗时盲测（`benchmark_s4.py` 对外部基线诚实标为 `unknown`）。

隐私：所有第三方工具经 `tools/_privacy.py` 关闭遥测；HyperFrames 外传类子命令被拦截；Remotion 经 `tools/_remotion.py` 调用（子命令白名单、禁 licenseKey、Node 断网、只监听本机）。

## 任务单与开工上下文包（S11，2026-12-08）

细节见 `system/decisions/ADR-014-s11-agent-workbench.md` 与 `specs/S11-agent-workbench/`。系统主要给 Agent 用：用户下发视频任务，Agent 用这里的工具、上下文和素材完成，浏览器工作台供用户审片验收。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 任务单 | 工作台「任务」页，或在对话里直接下达（Agent 用 `task.create` 记单）；`tasks/TASK-*.json`，素材在 `inbox/<任务号>/` | Agent 侧：`task.next` → `task.claim`（自动建项目）→ `task.deliver`；验收、退回、取消由用户在工作台操作。审片页批准成片时，关联任务一并验收（e2e 覆盖） |
| 开工上下文包 | `studio.brief`（`tools/brief.py --query "<任务>"`） | 审美红线、风格、配方（含候选版本）、素材、导演直写要点、范例、项目现状，每项附原文路径；同一任务少 6 轮 |
| 草拟分镜占位 | `project.first_cut` | 填不出的配方参数写「〔待填〕」，装配会拦下，首版停在 plan 等补写 |
| 配方候选版本 | `scenes/<id>/candidates/<版本>/`，分镜 `recipeRef` 写 `@版本` | 已批准版本不动；`SCN-lightbox-balance@0.1.1` 为对比度修正候选，**未晋升**（ADR-014 §4） |
| 导演直写工程 | `project.preview` 自动按幕截图；`project.update_meta` 可改引擎 | 第一条真实任务全程只用接口，从建单做到交付（`evidence/t3-first-task.md`） |

第一条真实任务 TASK-20261208-01：脚本由 Claude 按用户授权自拟。交付物 v002 **待用户本人验收和打分**。

## 输出格式：透明 MOV 与 HTML 作品包（S12，2026-12-09）

细节见 `system/decisions/ADR-015-s12-output-formats.md` 与 `specs/S12-output-formats/`。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 透明成片 | 建项目时设 `alpha: true`，或用 `project.update_meta` 修改（已批准的项目不能改） | 三个引擎都输出 ProRes 4444 母版 `exports/vNNN.mov`，再叠在预览底色上派生审片版 MP4；渲染前铺满底色会被 `ALPHA_OPAQUE` 拦下；终检追加 alpha 五项，并生成三底联系表 |
| 三底联系表 | 终检自动生成 `checks/alpha-sheet-vNNN.png`；也可单独调用 `project.alpha_sheet` | 交付前必须看过，确认没有黑边或白边 |
| HTML 作品包 | `project.export_html_package`（长任务） | 单个 HTML 文件，双击离线可播；HyperFrames 和导演直写作品可用，Remotion 不支持；与源工程逐幕比较 SSIM ≥ 0.99，零外部请求；审片页可下载 |

样例：`projects/PROJECT-S12-ALPHA-SAMPLE`（透明叠加片 v002）。Final Cut Pro、Premiere、Safari 中的实际效果**待用户本人查看**。

## 配音：本机 AI 配音与真人配音（S13-P2，2026-12-10）

细节见 `system/decisions/ADR-016-s13-voice.md` 与 `specs/S13-polish/p2-*.md`。所有合成都在本机离线完成，不克隆任何真人声音。

| 能力 | 入口 | 说明 |
|---|---|---|
| 安装 | `scripts/install/qwen3tts.sh`，再运行 `scripts/install/cosyvoice3.sh` | 两个模型都是 Apache-2.0；版本固定、依赖带哈希锁定、大文件可续传并核对 sha256；装到 `~/.avs-tools/` |
| AI 配音 | `project.tts_local`；工作台「AI 配音」按钮 | 默认 CosyVoice3 音色 serena，没装时用 Qwen3-TTS；带语气指令或换音色时用 Qwen3-TTS。目标语速 4.5 字/秒，读音词表写在 `inputs/pronounce.json`，逐句回听字错率；产出 `inputs/voice-tts.wav` 和 `.json` |
| 真人配音 | 工作台「导入配音」；`project.voice_prepare` | 自动派生响度归一版 `voice-norm.wav`，原件不动；有脚本时核对内容，对不上就停下 |
| 盲听 | `tools/listen_test.py build/reveal` | 随机标成 A/B/C，评分只记用户本人给的分 |

配音来源在工作台和交付说明里分成三种：真人 / AI / 占位。默认引擎由 Claude 受用户委托按客观测量选定，**没有真人听过**，用户可随时改听后再定（见 ADR-016 §5）。

## 工作台改版：同一句话、同一个镜头、同一个版本（S14，2026-12-10）

细节见 `system/decisions/ADR-017-s14-workbench-craft.md` 与 `specs/S14-workbench-craft/`。精修用混合方式：时间点、文字在工作台里直接改并写回工程，其他改动生成批注交给 Agent。

| 能力 | 入口 | 说明 |
|---|---|---|
| 项目时间线 | `project.timeline` | 版本、镜头、旁白短句、cue、批注和版本绑定状态的只读视图，审片、分镜、精修台共用 |
| 镜头精修台 | 分镜与配方 → 镜头精修 | 分四个区：脚本、带声音的实时舞台、检视器、时间线。导演工程可直接调 `AVS:CUES` / `AVS:TEXT`（写法见 `system/standards/director-craft.md`）；保存只改动过的值，项目进入修订，点「出新版本」 |
| 版本差异 | `project.version_diff`；对照页差异条 | 比较画面、声音和台词，按新版镜头汇总变化 |
| 批注 | 审片页暂停后点画面 | 自动带上正在看的版本、镜头、旁白、截图和点击位置；没有鼠标时用九宫格 |
| 配方 / 风格 / 参考 | 资产与基因库 | 配方有中文意图和循环预览，可套到一镜试；风格合成一张卡，配成片片段；参考条目对应原片时间段，可只借用部分维度 |
| 素材 | `project.media_use`、`project.media_still` | 「加入本镜」：有素材位就只换这一幕，没有就导入并记批注。「去背景 / 放大」完成后前后对照 |
| 任务与首页 | 任务页、项目总览 | 任务第一步三选一（`firstDeliverable` / `sampleRange`）；首页分「我的作品」和「标杆与测试」，每张卡一个主按钮；运行分析写明统计范围，未记到的费用显示「未采集」 |

验收演示在克隆项目 `P-TASK-20261208-01-S14DEMO` 上做（Claude 执行，非用户本人）。原项目 v002 仍**待用户本人打分**。

## 提速：生成视频从 5 分半到 45 秒（S16，2026-12-11）

细节见 `system/decisions/ADR-019-s16-speed.md` 与 `specs/S16-speed/`。

| 能力 | 入口 | 说明 |
|---|---|---|
| 导演直写多进程渲染 | `tools/export_html_video.mjs --workers N\|auto`；项目 `delivery.renderWorkers` | 默认自动选进程数，最多 6 个。每个进程逐帧走全片，只截分给自己的帧，结果与串行一致（只有个别帧差 ±1 色阶）。26 秒的片子从 322 秒降到 44 秒 |
| 一致性比对 | `scripts/render_equiv.py --project <ID> [--seconds 3] [--workers 1,6]` | 导出无损 FFV1，逐帧比较 SSIM、PSNR 和透明通道，每帧 ≥ 50 dB 算一致 |
| 预览看首末帧 | `project.preview`（导演工程） | 每幕中点之外，加截第一帧和最后一帧，片头片尾的问题渲染前就能看到 |
| 进度与用时 | 工作台「任务进度」 | 生成视频时显示「大约还要 N 秒」。交付后显示「从交代到第 N 版，用了…，其中生成视频…」，时间线上每一版附这一轮的用时；不显示花费 |

- [全片美术试拍](specs/S26-worlds/README.md) 支持在三维摄影棚同帧对照暗房铜器、朱日山水和深蓝星图，查看推荐依据并试拍副本。

- [场景导演](specs/S27-spaces/README.md) 可按原文为各镜试配河港、卷宗柜、拱顶柱廊、机械时轮与金库舱门。

- [主体追光与接触阴影](specs/S28-light/README.md) 支持以重音为目标的三维追光、同帧开关与焦区明暗复核。


## 制作分镜图同步

接手制作时尽早把任务关联到实际项目。Codex、Claude 和其他制作工具每完成一张可审阅的分镜图，就把它保存到 `projects/<项目编号>/previews/storyboard/`。按镜头顺序命名，例如 `S001.png`、`S002-A.jpg`、`S002-B.webp`。先写临时文件，完整后改名。修订同一张图时可直接替换同名文件。工作台每约 5 秒读取一次，首页、制作进度、我的作品和分镜页可直接查看。仅有分镜拼图时使用 `previews/contact-sheet.png`。这里仅存放实际制作图，分镜脚本和网页草图不充当原图。
