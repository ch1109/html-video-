# AI Video Studio V2.2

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
| 统一生产工作流 CLI | `tools/studio.py` | `init / plan / assemble / preview / check / render / resume / revise / status` 与 `--direct`（保留全部强制门禁并标注待人工验收）；支持 `hyperframes` / `html-director` 双渲染引擎 |
| 缓存失效与预算守卫 | `tools/_cache.py`、`tools/_budget.py` | 步骤输入 SHA-256 指纹、`scene_text`/`shot_asset` 仅失效受影响 Scene 并保护 `emit_timing` 与历史导出；原子账本预算硬阻断与三类错误重试上限 |
| 私有素材入库与供应链 | `tools/media_ingest.py`、`tools/asset_acquire.py` | `ffprobe` 探针、VFR 转 CFR、目录检索、保护区标注；覆盖 `local` / `pexels`（离线 Mock + 无密钥阻断）/ `procedural` / `image-generation`（HTTP 503 诚实降级与无权阻断） |
| 参数化装配与跨画幅配方 | `tools/assemble.py`、`scenes/SCN-*` | 9 个配方通过 18/18 边界测试（含跨画幅 `SCN-editorial-callout` 与 `SCN-hybrid-broll-frame`）；`sourceMapping` 源帧区间与 `safeZones.subject` 冲突检测 |
| 故障恢复回归 | `scripts/s3_resilience.py` | 6 类注入回归全部通过（缺素材恢复 `AT-07`、局部修订缓存命中 `AT-08/21`、预算停机 `AT-20`、分类修复 `AT-22`、Pexels 阻断 `AT-18`、生图鉴权阻断 `AT-14`） |
| 异构双成片实战验证 | `projects/PROJECT-S3-FULL-OISP`、`projects/PROJECT-S3-VISUAL-16X9` | 189s 竖屏全稿混装长片（`-16.0 LUFS / TP -3.8 dBTP`）与 20s 16:9 横屏 120 BPM 非口播片（11/11 全 `pass`），均获 `approved` 与独立复核归档 |

## 已实测能力（S4–S5，2026-12-06）

细节见 `system/decisions/ADR-005-s4-s5-reuse-and-multistyle.md` 与 `system/decisions/ADR-005-s4-efficiency.md`。**S4 效率与复用对照已于 T6.2 验收收口（2026-12-06）**：`PROJECT-S4-{A,B,C,C-EVOLVE}`（终版 `4.17–4.59`，`userApproved: true`）与 4 个暗房审片台配方 `SCN-lightbox-{steps,broll,dossier,balance}` 全部晋升至 `approved`，`BP-036`–`BP-038` 沉淀入库；同期工作台与 S5 第二差异风格 `STYLE-003@0.1.0` 原生横屏实片已完成闭环（其中 `PROJECT-S4-REUSE-{1,2,3}` 与 `PROJECT-S5-OPTICS-DEMO` 待人工观看及听感确认后推进晋升）。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 本地可视化创作工作台 | `tools/workbench.py`、`workbench/` | 极简浅色编辑室，支持项目新建与总览、视频播放与 A/B 并排同步对照、时间码批注（含 PRD §14.1 六类归因）、动态 `paramsSchema` 表单、9:16/16:9 安全区与主体保护区叠加、配音上传与全链路步骤、私有素材拖拽入库与任务控制台；8 大用户旅程（J1–J8）Headless Chrome 端到端通过 |
| S4 批量复用与局部修订实证 | `tools/assemble.py`、`tools/benchmark_s4.py`、`projects/PROJECT-S4-REUSE-{1,2,3}` | 零改 `SCN-lightbox-{dossier,balance,steps}` 源码经 `studio.py` 导出 3 条 `STYLE-002@1.0.0` 竖屏短片（墙钟 `6.69s–7.20s`）；`REUSE-1` 单场景 `SC02` 局部修订实测命中上游缓存并保留 `v001.mp4` 不变 |
| 版本治理与差异多风格验证 | `tools/promote.py`、`scripts/min_regression.py`、`styles/STYLE-003/candidates/0.1.0` | `AT-11` 跨风格强隔离、`AT-30` 多参考混合检查、`AT-12` 不可变版本晋升锁与 6/6 最小回归集；新增 16:9 精密光学实验室风格 `STYLE-003@0.1.0`（`84/84` 证据覆盖） |
| 第 2 种风格原生配方与横屏实片 | `scenes/SCN-optics-telemetry/`、`projects/PROJECT-S5-OPTICS-DEMO` | 全仓 **12 配方 / 24 边界用例**通过 `validate_recipes.py --check-hf`；1920×1080 120 BPM 非口播实片 `v002`（`6.01s` 导出）通过 `check_output` 11/11 全项 `pass` |

尚未实测（不可当作可用）：真人正式配音替换 `tts-preview`、配置真实 `PEXELS_API_KEY` 在线搜索下载、外部生图正常可用配额下的实单费用结算、真人连续全片观看与听感验收，以及与外部纯人工制作团队的同等难度耗时盲测（`benchmark_s4.py` 对外部基线诚实标为 `unknown`）。

隐私：所有第三方工具经 `tools/_privacy.py` 关闭遥测；HyperFrames 外传类子命令被拦截。
