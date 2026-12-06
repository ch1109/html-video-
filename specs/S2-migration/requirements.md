# S2 风格迁移与演进验证 — 需求规格（requirements.md）

> 状态：**已确认（2026-12-06）**｜阶段：S2｜依据：PRD §5.5–5.6、§6–8、§13、§18、§19（AT-03、AT-05、AT-24、AT-25、AT-26、AT-28、AT-29）；`style-genome.md`、`production-strategy.md`、`recipe-contract.md`、`qa-repair.md`、`golden-examples/README.md`；ADR-002
> S2 的目标是验证候选 `STYLE-001@0.1.0` 面向全新内容的独立导演与迁移能力，并以同脚本 `faithful` vs `evolve` 真实动态对照验证审美改善；全部通过并获用户批准后，正式发布首个 **L5 风格 `STYLE-001@1.0.0`**。

## 1. 目标

在 S1 已通过三段复刻校准并完成 L2/L3 候选初审的基础上，面向 **3 条内容与叙事结构明显不同的全新脚本**：
1. **先理解新内容再独立导演**，验证「冷灰钴蓝·图谱解说」的核心基因（`GEN-001~013`）能够脱离原片逐镜顺序迁移到新主题，不退化为动态 PPT（AP-001）；
2. **用同一新脚本做 `faithful`（忠实迁移）与 `evolve`（创造性演进）真实动态对照**，验证 `GEN-013` 等改进假设是否带来可观察的审美提升；
3. **沉淀首批标准化场景配方（`scenes/`）与审美范例（`golden-examples/`）**，补齐 S1 复核暴露的工具缺口（`LC-S1-10` 可读时长检查与双版本盲序对照），最终经用户验收后发布不可变 **L5 正式风格 `STYLE-001@1.0.0`**。

## 2. 范围

| 在范围内 | 不在范围内（延后至 S3–S5） |
|---|---|
| `LC-S1-10` 关键标签完整可读时长校验与 `LABEL_REPEATS_CAPTION` 告警（TDD） | 私有素材切片/语义检索（`media_ingest` / `media_search`）与本地 CLIP（S3/S5） |
| 双版本对照工具 `tools/compare_variants.py` 与 `review_packet.py --mode compare` | Pexels 公共素材供应链适配器与外部视频生成适配器（S3/S5） |
| 程序化合规音效库 `tools/sfx_lib.py`（`media/sfx/`）与帧级混音工具 `tools/audio_mix.py` | 完整 1203 全片长片自主出片、`studio.py` 全子命令与依赖缓存（S3/S4） |
| 3 条政策合规向短脚本的 `faithful` 迁移实现（`PROJECT-S2-MIG-{1,2,3}`） | 轻量静态 HTML 审核工作台、3–5 条真实业务脚本效率基线对照（S4） |
| 至少 1 条新脚本的 `evolve` 演进候选实现（`PROJECT-S2-EVOLVE`）与动态对照 | 非口播时间驱动（音乐/动作/无声）、横屏/方屏、多 Scene 长片粗剪（S3） |
| 干净上下文 Reviewer 复核（含双版本盲序对照） | 引入第 2 种差异显著的风格 `STYLE-002`（S5） |
| 抽离 3–5 个 `scenes/<SCN-id>/` 候选配方包（含边界测试）与 `golden-examples/` 首批索引 | — |
| 经用户验收后发布 `styles/STYLE-001/versions/1.0.0/`（L5 `approved`，`rules.locked: true`）与 `ADR-003` | — |

## 3. 验收标准（EARS）

### R1 工具最小补强（TDD）
- **R1.1（`LC-S1-10` 可读时长校验）**：`emit_timing.py` 应支持校验关键标签在屏完整可见时长（默认 `minSec = 1.0`）；不足时应报阻断错误 `LABEL_HOLD_TOO_SHORT`，并向 `index.motion.json` 输出起止双时刻可见断言，防止「出现即退场」通过门禁。
- **R1.2（标签复读字幕检查）**：`emit_timing.py` 应增加标签与同期字幕逐字重合告警 `LABEL_REPEATS_CAPTION`（warning 级），同时按 S1 用户确认允许短头衔、派系名等短词例外（可配置豁免）。
- **R1.3（双版本对照工具）**：系统应提供 `tools/compare_variants.py`，支持同一脚本两个候选工程（`--a` / `--b`）的并排视频、成对关键帧联系表、盲序映射（`--blind --seed` 生成隔离 `blind-key.json`）及节奏、静止中位数、事件密度、色调与标签可读时长的对照度量，抽取并复用 `compare_repro.py` 的共享媒体/度量逻辑。
- **R1.4（盲序复核包）**：`review_packet.py --mode compare` 应生成仅包含匿名代号（版本 X / 版本 Y）与客观度量的盲序复核包，隔离 `blind-key.json` 与生成侧自我评分。
- **R1.5（程序化音效库与帧级混音，必做项）**：系统应提供本地程序化合规音效库 `tools/sfx_lib.py`（生成 `media/sfx/SFX-*.wav` + `.meta.json`，`license: commercial-ok`，由 `sync_registry.py` 收录）与按帧混音工具 `tools/audio_mix.py`（支持 `sfxCues[]` 锚定 `cue` 或整数帧，FFmpeg 混音并跑两遍 EBU R128 `loudnorm` 保持 -16 LUFS / 真峰值 ≤ -1.5 dBTP；本阶段不强加 BGM 以保持口播清晰）。

### R2 三条不同结构的新脚本与独立导演（AT-03、AT-25）
- **R2.1**：系统应准备 3 条 20–40 s 的全新中文短脚本，主题、受众与叙事结构相互区分，并与 REF-001 原片明显不同：
  - **M1（数据与比例对比型）**：突出核心数字、比例换算与量级直观对比；
  - **M2（因果/流程演进型，覆盖 AT-05）**：至少包含 1 段「文件/条款展开高亮 → 提取关键数字 → 连续转化为分类展开」的跨镜头共享 DOM 连续演进 Scene；
  - **M3（观点对比/反直觉论证型）**：采用正反并列、概念隐喻或图谱定位完成观点翻转与总结。
- **R2.2**：每条脚本须先做独立内容理解与导演简报（`storyboard.json` 标注 `genomeRefs` 与 `creativeRationale`），严禁复制 REF-001 逐镜顺序或硬塞人物卡/静物带等不适配元素。
- **R2.3**：配音继续使用 `tts-preview`；素材可使用 Codex、Antigravity（`image-generator`）或 Flow 生成**抽象隐喻物件与质感素材**（遵循 `GEN-004`/`GEN-009` 灰度金属风，不在生成图内嵌精确文字、数字或 Logo，统一由 HTML/CSS 叠加；严禁生成假真实官方证据，政策文件一律用程序化 HTML/SVG 示意卡片表达；所有生成素材须在项目 `assets/assets.json` 记录 `provider`、`prompt`、`sha256`、`license`、`purpose`）。

### R3 忠实迁移实现（`faithful`，AT-03、AT-05）
- **R3.1**：3 条脚本的 `faithful` 实现（`PROJECT-S2-MIG-{1,2,3}`）应统一通过 `tokensPath` 引用 `styles/STYLE-001/candidates/0.1.0/tokens.json`，保留 S1 确认的风格身份与核心语法（`GEN-001~010` 中适用项）。
- **R3.2**：3 条实现应全部走通 S0/S1 完整门禁链（`compile_tokens lint`、`emit_timing` 含 `LC-S1-10`、`hf_check`、`render.py`、`check_output` 含 `static-run` 与 `blank-run`、加密联系表）。
- **R3.3**：每条成片至少包含 1 个跨镜头共享 DOM 连续演进 Scene（M2 直接落实 AT-05），在联系表中可清晰追踪共享元素的状态演进，且不存在 AP-001 动态 PPT 感。

### R4 创造性演进与超越验证（`evolve`，AT-26、AT-28）
- **R4.1**：针对至少 1 条新脚本（或代表性高收益段落），制作 `evolve` 演进候选（`PROJECT-S2-EVOLVE`），在项目记录中写明具体 `innovationHypothesis`（如落实 `GEN-013` 图谱节点推近可读性改善、更匹配的隐喻物件与镜头节奏），不为了复杂而堆砌元素，不突破用户未批准的 L1 方向。
- **R4.2**：对同脚本、同口播、同授权边界下的 `faithful` 与 `evolve` 运行 `compare_variants.py --blind`，产出并排视频、成对联系表与指标对照，按 `style-genome.md` §6 逐维标记 `better / equivalent / worse / mixed / unverified`。
- **R4.3**：未经用户实际观看确认，严禁宣称 `evolve`「超越」`faithful` 或标杆原片；若演进结果在真实动态对照中退化，应保留 `faithful` 为最佳候选并记录失败假设。

### R5 独立 Reviewer 复核（§13、`qa-repair.md`）
- **R5.1**：干净上下文独立 Reviewer 应读取 3 条 `faithful` 复核包（检验辨识度、无 PPT 感、连续性、可读性与无复读）以及 `faithful` vs `evolve` 盲序复核包（仅标 X/Y），输出结构化问题清单与评价。
- **R5.2**：复核报告必须显式列出静态离散帧、缓动拟合置信度与音频包络以外的未覆盖局限，不得假称完整观看了连续视频或聆听了声音。

### R6 首批可复用配方与审美范例（§6.4、§8.3、`recipe-contract.md`、`golden-examples/README.md`）
- **R6.1（标准化配方）**：从 S1/S2 已验证实现中抽离 3–5 个高频场景/功能能力至 `scenes/<SCN-id>/`（含 `manifest.json`、可运行入口、`README.md` 及短/长文案边界示例），状态设为 `validated`，由 `sync_registry.py` 自动收录至 `system/registry/index.json`。
- **R6.2（审美范例索引）**：建立 `golden-examples/index.json`，收录首批跨场景正反例（含引用 `GEN-xxx`、视觉原因、适用边界、配方引用与反例），媒体文件仍归原项目/参考目录，不复制大体积媒体。

### R7 隐私、版权与安全
- **R7.1**：延续 S0/S1 红线，所有 HyperFrames 调用经 `_hf.py`、所有第三方引擎经 `_privacy.py` 关闭遥测、默认离线；不引入未经用户授权的外部生图/生视频或联网素材抓取。
- **R7.2**：新脚本不使用任何真实人物肖像或未经核实的数据充当真实事实证据（AP-010）；如无真实素材来源，明确使用程序化示意并标记。

### R8 L5 正式风格发布与收尾（§5.5、§18）
- **R8.1（交付物）**：向用户交付 3 条 `faithful` 迁移成片、`faithful` vs `evolve` 盲序/并排对照视频、独立复核报告、首批 `scenes/` 配方与 `golden-examples/` 清单、已知局限与耗时记录。
- **R8.2（L5 发布门禁）**：仅当用户实际观看并认可 3/3 迁移样片与风格稳定性后，创建不可变 **`styles/STYLE-001/versions/1.0.0/`**（`status: "approved"`、`rules.locked: true`，含完整 `design.md`、`tokens.json`、`tokens.css`、`tokens.evidence.json`、`kit/` 与批准样片引用），保留 `candidates/0.1.0/` 供历史项目追溯，并运行 `sync_registry.py` 更新索引。
- **R8.3（决策归档）**：编写 `system/decisions/ADR-003-s2-migration.md`，更新 `quality/LESSONS.md`（若 `LC-S1-10` 经回归验证则晋升为 `BP-031`）、`README.md` 与 `.claude/PROJECT.md`，并请用户确认是否进入 S3。

## 4. 用户确认结果（2026-12-06）

1. **脚本方向与全稿归档**：3 条迁移脚本全部聚焦跨境出海政策合规（万企帮业务线）。用户提供的完整原稿已逐字归档至 `specs/S2-migration/scripts/1203-oisp-full.txt`（保留用于 S2 核心段截取及 S3 完整长片出片）；三条短脚本草案分别为：
   - **M1**：`specs/S2-migration/scripts/m1-crossborder-tax.txt`（香港/新加坡/迪拜税制与实质门槛数据对比，约 35–40 s）；
   - **M2**：`specs/S2-migration/scripts/m2-oisp-part851-core.txt`（逐字取自 1203 原稿核心法规 Part 850→851 与五类技术扩围段，约 45 s，直接覆盖 AT-05）；
   - **M3**：`specs/S2-migration/scripts/m3-offshore-myths.txt`（开曼/新加坡/香港注册地避险误区、50% 穿透与投委会隔离图谱，约 40–45 s，同时作为 `evolve` 演进对照标的）。
   - 启动 T2–T4 制作前，将三条草案正本提交用户做一次快速确认（重点确认 M2 采用 45 s 核心段即可，还是全稿分段）。
2. **配音方式**：继续使用 `tts-preview`（用户 2026-12-06 确认）。
3. **素材策略**：用户授权在 S2 使用 Codex / Antigravity（`image-generator`）/ Flow 生成**抽象隐喻物件与质感素材**（灰度金属风，无内嵌文字/Logo，严禁生成假真实官方证据；所有生成产物登记 `provider / prompt / sha256 / license`）。
4. **音频策略**：先行建设本地程序化合规商务音效库（`SFX-whip`、`SFX-reveal`、`SFX-hit`、`SFX-draw`）与按帧混音工具，并在 S2 成片中实测按帧触发音效（暂不加 BGM）。
