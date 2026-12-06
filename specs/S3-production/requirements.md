# S3 核心自动生产闭环 — 需求规格（requirements.md）

> 状态：**draft（待用户确认，2026-12-06）**｜阶段：S3｜依据：`PRD.md` §3.3、§9–§13、§18–§19（AT-06/07/08/09/10/13/14/15/16/17/18/19/20/21/22/27/28/29）；`director-craft.md`、`asset-acquisition.md`、`creative-profiles.md`、`editing-grammar.md`、`performance-budget.md`、`recipe-contract.md`、`qa-repair.md`；`ADR-003`
> S3 的目标是打通「脚本与主节拍规划 → 私有/公共/程序素材获取 → 暗房高质感风格与配方装配 → 门禁校验 → 双引擎渲染（HyperFrames / `html-director`）→ 失败恢复与局部修订」的端到端自动生产闭环，并通过真实完整长片与跨画幅非口播项目实物验收。

---

## 1. 目标

在 S0（工程底座）、S1（风格标杆学习）、S2（迁移验证与导演工艺标杆 `PROJECT-M3-DIRECTOR v002`）已验证的基础上，S3 聚焦四大核心突破：

1. **统一入口、缓存、断点恢复与预算守卫（`tools/studio.py`）**：补齐 `init / plan / assemble / preview / check / render / resume / revise / status` 全子命令，实现步骤级输入哈希缓存、按 Scene/Shot 依赖传播的局部修订、跨会话只靠工程文件无缝恢复、以及付费预算与故障重试硬守卫；
2. **私有素材库与统一供应链适配器（`tools/media_ingest.py`、`tools/asset_acquire.py`）**：落地私有素材入库与检索（`ffprobe` + 关键帧 + VFR→CFR 映射 + `media/catalog.json` 筛选）以及统一 `search / acquire / inspect` 契约，支持 `local / pexels / procedural / image-generation` 多源获取，并实测无密钥/无权限/限额/断网阻断机制；
3. **高质感风格资产化与参数化配方装配（`STYLE-002@0.1.0` + `tools/assemble.py`）**：承接 S2-T7 审美退回教训（`AP-013` / `AP-014`），严格按 `director-craft.md` 将 `PROJECT-M3-DIRECTOR` 暗房光学审片台工艺提炼为候选风格 `STYLE-002@0.1.0` 与高质感参数化配方，在不改动配方源码下完成替换文本与合法素材装配（AT-17）；
4. **两条不可替代的实物门禁验证**：
   - **实片一（`PROJECT-S3-FULL-OISP`）**：完成至少 1 条完整真实脚本自主出片（覆盖 Sound-First 词级对齐、混合包装 `displayMode`、`sourceMapping`/`assetEdits` 与主音轨连续性、真实局部修订与故障恢复）；
   - **实片二（`PROJECT-S3-VISUAL-16X9`）**：完成至少 1 条非口播、跨画幅（`16:9` 横屏）不同主节拍项目（AT-27），证明核心架构不绑定死竖屏口播模板。

---

## 2. 范围

| 在范围内（S3 必建） | 不在范围内（延后至 S4–S5） |
|---|---|
| `tools/studio.py` 扩展（`doctor/init/plan/assemble/preview/check/render/resume/revise/status`）与直出模式 `--direct`（AT-15） | S4：3–5 条新业务脚本与同质效率/成本基线正式对照（AT-23）与效率统计报表 |
| 依赖缓存 `tools/_cache.py` 与原子预算/有界重试守卫 `tools/_budget.py`（AT-07/08/20/21/22） | S4：脚本自动生成的轻量静态 HTML 审核工作台页面与反馈回写 |
| 私有素材入库 `tools/media_ingest.py` 与统一供应链适配器 `tools/asset_acquire.py`（`local` / `pexels` / `procedural` / `image-generation`，AT-13/14/16/18） | S5：本地 CLIP 语义向量检索（素材 > 200 条时按需启用）与多外部视频生成编排 |
| 双引擎统一流水线（`hyperframes` + `html-director` `export_html_video.mjs`）与通用时间/画幅兼容（非口播 `music/visual/event/silent`、`9:16` / `16:9` / `1:1`，AT-27/28/29） | S5：引入多个差异显著风格并行扩展、多画幅自动重排、实拍长片自动语义粗剪、三维渲染 |
| 混合包装 `displayMode` 与 `sourceMapping`/`assetEdits` 校验、`tools/assemble.py` 配方装配（AT-06/17/19） | 完整在线多轨剪辑 Web UI 或云端渲染服务 |
| 暗房审片台风格资产化 `STYLE-002@0.1.0` 候选包、高质量配方升级与 `scripts/s3_resilience.py` 注入回归 | — |
| 实片一 `PROJECT-S3-FULL-OISP` + 实片二 `PROJECT-S3-VISUAL-16X9` + 独立 Reviewer 复核 + `ADR-004` | — |

---

## 3. 验收标准（EARS）

### R1 统一入口、缓存、断点恢复与预算守卫（AT-07/09/10/15/20/21/22）
- **R1.1（统一项目入口）**：`tools/studio.py` 应提供面向单项目的标准化 CLI 子命令（`doctor/init/plan/assemble/preview/check/render/resume/revise/status`），每步输出统一契约结果（`status / runId / artifacts / issues / metrics / nextAction`）并追加记录到 `runs/`，使新会话仅凭 `project.json`、`storyboard.json` 与 `runs/` 即可执行 `resume` 无缝接续（AT-09、AT-10）。
- **R1.2（直出模式 `--direct`）**：`studio.py` 应支持 `--direct` 直出模式（AT-15），跳过非必要人工审批暂停，但**严禁**跳过或放宽任何强制技术、授权、真实性与安全门禁；成片交付物与 `project.json` 必须明确标注「待人工验收」。
- **R1.3（步骤哈希缓存与局部依赖失效）**：`tools/_cache.py` 应按输入媒体哈希、代码/配方、风格版本、时间映射、引擎版本、随机种子计算缓存键；命中仅当产物文件存在、完整性核验通过且无下游失效；仅修改某 Scene 文案或局部素材时，不得重跑上游音频对齐或未受影响 Scene 的已缓存素材生成（AT-21）。
- **R1.4（预算与分类重试守卫）**：`tools/_budget.py` 应在每次外部付费或外部生成调用前原子预留额度并在结束后（含失败/超时）实时对账至 `runs/budget-ledger.json`；无法获取外部 Token 或费用时如实写 `unknown`；达到 `maxExternalSpend` 或同根因确定性故障达到 `maxRetryPerTransientFailure` / 连续两轮未解上限时立即停止并置为 `blocked` 或 `needs_review`（AT-20、AT-22）。**同时**，不得对模型推理深度、导演探索或审美迭代设置统一上限配额。

### R2 双引擎与通用时间/画幅契约（AT-27/28/29）
- **R2.1（双渲染引擎统一状态机）**：`tools/render.py`、`tools/check_output.py` 与 `tools/project_state.py` 应同时支持 `engine: "hyperframes"`（既有 DOM 工程）与 `engine: "html-director"`（基于 `tools/export_html_video.mjs` 的单文件确定性逐帧导出与音频混流），共享同一条项目状态机、成片终检与联系表规范；若 `html-director` 或外部替代路线仍需整片重渲，应如实声明，不得将局部编辑冒充局部渲染。
- **R2.2（非口播时间驱动与多画幅兼容）**：`emit_timing.py` 与 `check_output.py` 应完整支持 `timingDriver` 为 `music / action / visual / event / silent` 且 `delivery.audio` 为 `required / optional / none`，允许画幅为 `1080×1920`（9:16）、`1920×1080`（16:9）与 `1080×1080`（1:1）；无声或非口播项目不强制执行 TTS 词级对齐、字幕带、响度与 `LABEL_REPEATS_CAPTION`（不适用检查按 `not-applicable` 标记），保证 AT-27 不被旧口播规则阻塞。

### R3 私有素材库与统一供应链适配器（AT-13/14/16/18）
- **R3.1（私有素材入库 `tools/media_ingest.py`）**：系统应支持导入本地视频/图像，通过 `ffprobe` 读取规格，自动检测可变帧率（VFR）并按需转 CFR 保存真实帧率与源 PTS 映射，抽取出入关键帧预览，支持人工或时间段切分片段，在 `media/footage/<ID>.meta.json` 写明来源、许可（`commercial-ok / restricted / reference-only`）、规格与标签，并自动调用 `sync_registry.py` 更新 `media/catalog.json`；分镜阶段可通过关键词/标签过滤检索调用自有素材（AT-16）。
- **R3.2（统一供应链适配器 `tools/asset_acquire.py`）**：系统应提供 `search(request)`、`acquire(candidate, permissions, budget)`、`inspect(localFile)` 统一契约与 CLI，覆盖 `local` / `pexels` / `procedural` / `image-generation`（外部生成按权限选配）。所有请求必须校验 `permissions`（`network / publicAssetSearch / paidGeneration`）与 `budget`；Pexels 或外部生图无密钥、断网、超额、许可为 `unverified`/`forbidden` 时，**必须返回结构化阻塞错误并将项目或该资产置为 `blocked`，严禁降级虚构为已获取（AT-14、AT-18）**。
- **R3.3（商业成片授权与真实性底线）**：商业成片必需资产严禁使用 `unverified`、`reference-only` 或 `forbidden`；政策文件与真实事实证据缺失时要么真实人工补件要么明确标为程序化示意（AP-010），AI 生图仅限抽象隐喻与统一质感底景且禁止图像内嵌精确文字与数字。

### R4 高质感风格资产化与参数化配方装配（AT-17）
- **R4.1（暗房审片台风格资产化）**：按照 `system/standards/director-craft.md` 与 `ADR-003`，将 `PROJECT-M3-DIRECTOR (v002)` 的实体暗房光学审片台美学提炼为候选风格包 `styles/STYLE-002/candidates/0.1.0/`（含完整 `design.md`、`tokens.json`、`tokens.evidence.json`、`tokens.css` 与 `compile_tokens lint/evidence` 100% 校验），避免 `AP-013` 廉价看板化与 `AP-014` 机械微动。
- **R4.2（参数化装配 `tools/assemble.py`）**：支持 R1/R2 按 `scenes/<SCN-id>/manifest.json` 校验 `params` 后装配 `composition/` 或导演工程占位片段（复用 `tools/_recipe.py`），并支持按 `AT-17` 在不修改配方代码的前提下仅通过替换文案参数与合法素材通过参数校验、边界检查与真实渲染。

### R5 混合包装与 Sound-First 完整脚本闭环（AT-06/19）
- **R5.1（六类语义画面模式与音画保护）**：`storyboard.json` 与配方/混合装配校验器应支持 `displayMode` 六类模式（`talk / talk-text / talk-media / broll / evidence / motion`）、`sourceMapping`（源 `assetId`、源帧区间、成片帧区间、源帧率）与 `assetEdits`（裁切、适配、声音策略 `mute / keep / mix`）；校验源区间不得越界超出源片真实时长、不得出现未经许可的静态冻结假冒连续视频，并保障混合包装下口播主音轨无非预期断裂。
- **R5.2（完整真实脚本长片闭环）**：在 `PROJECT-S3-FULL-OISP` 中从完整脚本（或真实配音 + 私有/公共实拍素材）完成 Sound-First 时间对齐、连续 Scene 编排、音效按帧混音（`-16±2 LUFS`、`TP ≤ -1.0 dBTP`）与完整 MP4 交付。

### R6 局部修订、故障恢复与分类修复回归（AT-07/08/20/21/22）
- **R6.1（故障恢复与修订自动化实测脚本 `scripts/s3_resilience.py`）**：在临时工作区运行真实注入回归，至少覆盖并全项通过以下 6 个场景：
  1. 删除 1 项必需素材或注入渲染失败 → 中断报错、保存断点、恢复后补件 `resume` 成功且不重跑上游音轨（AT-07）；
  2. 仅修改单 Scene 文本或局部素材触发 `revise` → 计算最小失效依赖集、命中未变更缓存并保留未受影响素材/音频/历史导出（AT-08、AT-21）；
  3. 模拟外部付费预算耗尽或临时失败重试耗尽 → 原子停机置为 `blocked`，账本费用真实对账、不产生无限重试或越权花费（AT-20）；
  4. 注入三类缺陷（确定性布局违规、审美退化标记、未授权资产）→ 分别触发规则修复、审美修订不设统一配额与硬阻塞不被降级覆盖（AT-22）；
  5. 模拟 Pexels 无密钥 / 超限额 / 许可未确认 → 明确报错阻塞（AT-18）；
  6. 模拟外部生成无权限或服务不可用 → 输出缺失清单、提示词与 `blocked` 状态（AT-14）。

### R7 端到端实物交付与独立 Reviewer 复核
- **R7.1（两项不可替代实物交付）**：完成并交付 `PROJECT-S3-FULL-OISP`（完整脚本长片，含局部修订前/后对比版次与断点恢复日志）与 `PROJECT-S3-VISUAL-16X9`（`16:9` 横屏非口播，AT-27），两者均须跑通真实预览快照、`check_output`、抽帧联系表并生成真实可播放 MP4。
- **R7.2（干净上下文独立复核）**：分别由独立 Reviewer 复核包（`review_packet.py`）对两条 S3 实片做出结构化审阅（重点核对质感是否摆脱 `AP-013`/`AP-014`、混装主体遮挡与主音轨连续性、横屏构图与节奏），并如实单列静态帧与音频数值以外的未覆盖局限。

### R8 隐私、版权、真实性与用户验收收尾
- **R8.1（离线与密钥红线）**：`HYPERFRAMES_NO_TELEMETRY=1` 与 `_privacy.py` 保持强制生效；所有第三方 API 密钥（如 `PEXELS_API_KEY`）仅从环境变量读取，严禁写入仓库、日志、`runs/` 或 `project.json`。
- **R8.2（用户终审与 `ADR-004`）**：仅当用户实际审看两项 S3 实物成片、局部修订前后对比与 `STYLE-002@0.1.0` 样片并给出批准后，方可执行可选 L5 风格固化发布；编写 `system/decisions/ADR-004-s3-production.md`，更新 `README.md`、`quality/LESSONS.md` 与 `.claude/PROJECT.md`，并请用户确认进入 S4（效率与复用对照）。

---

## 4. 待用户确认边界清单（T0 拍板事项 Q1–Q5）

启动 S3 编码（T1）前，需请用户明确以下 5 项范围与素材边界（其余工程设计按本规格默认落地）：

1. **Q1（实片一脚本、口播与混装素材口径）**：
   - 是否沿用已归档全稿 [1203-oisp-full.txt](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/specs/S2-migration/scripts/1203-oisp-full.txt) 作为 `PROJECT-S3-FULL-OISP` 剧本（约 2–3 分钟全片），还是另行指定一条新脚本？
   - 是否会提供真实录制的口播音/视频用于实测 `AT-06 / AT-19`，还是继续用 `tts-preview`（或本地离线实测片段模拟已粗剪真人口播 `edited-talk` + `broll`）并在验收报告中明确标注？
2. **Q2（暗房风格 `STYLE-002` 资产化方向）**：
   - 是否同意按 `director-craft.md` 将 `PROJECT-M3-DIRECTOR (v002)` 的暗房审片台视觉语言沉淀为 **`STYLE-002@0.1.0`** 候选风格（取代偏廉价网页感的 `STYLE-001@0.1.0` 作为 S3 重点验证风格）？
3. **Q3（Pexels 公共素材在线实测授权）**：
   - `AT-18` 要求测试「合法 Pexels 搜索、下载、许可记录 + 无密钥/超限阻断」：你是否授权在本地环境变量配置 `PEXELS_API_KEY` 并允许 S3 对 `pexels.com` 发起受控只读检索与免版税小样下载实测？若当前暂不接入真实密钥，则 S3 默认先验收离线 Mock + 真实无密钥/断网阻断路径，待接入密钥后再补一次在线实跑。
4. **Q4（实片二 AT-27 `16:9` 横屏非口播选题与主节拍）**：
   - 更偏好 **A. `music` 音乐/节拍驱动**（使用本地程序合成节奏音轨，无口播无字幕的 16:9 横屏视觉短片），还是 **B. `silent` 纯无声视觉驱动**（高质感商业数据/架构动态海报）？
5. **Q5（工作区并发目录的协调顺序）**：
   - 当前工作区存在未提交的并发修改：`tools/export_html_video.mjs` 与 `projects/PROJECT-M1-DIRECTOR/`、`projects/PROJECT-M2-DIRECTOR/`。S3 启动时是**先等你合并/收尾这批导演短片改动后再基于新基线开工**，还是 **S3 先在独立新增文件与测试上并行推进、互不覆盖你的未提交改动**？（2026-12-06 用户确认：并行推进——S3 先在独立新模块与测试上推进 T1–T4，不触碰工作区并发目录；Q1–Q4 待 T5–T7 开工前确认）
