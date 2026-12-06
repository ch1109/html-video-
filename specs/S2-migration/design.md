# S2 风格迁移与演进验证 — 技术设计（design.md）

> 状态：**已确认（2026-12-06）**｜对应 `requirements.md` R1–R8

## 1. 流程总览

```text
STYLE-001@0.1.0（S1 候选，L2/L3）
  ├─▶ T1 工具补强（TDD）
  │     ├─ emit_timing.py 扩展：LC-S1-10 可读时长（LABEL_HOLD_TOO_SHORT）+ 复读告警（LABEL_REPEATS_CAPTION）
  │     ├─ tools/_compare.py + tools/compare_variants.py：双版本并排/盲序对照 + 度量
  │     ├─ review_packet.py --mode compare：盲序复核包
  │     └─ tools/sfx_lib.py + tools/audio_mix.py：程序化合规音效库 + 帧级混音（-16 LUFS）
  ├─▶ T2/T3 三条新脚本独立导演与忠实迁移（faithful）
  │     ├─ PROJECT-S2-MIG-1（M1 数据/比例对比）
  │     ├─ PROJECT-S2-MIG-2（M2 因果/流程，覆盖 AT-05 文件高亮→提取数字→展开分类）
  │     └─ PROJECT-S2-MIG-3（M3 观点对比/反直觉论证）
  │     └─ 全链路门禁：compile_tokens lint → emit_timing → hf_check → render → check_output → contact-sheet
  ├─▶ T4 创造性演进与动态对照（evolve）
  │     └─ PROJECT-S2-EVOLVE（同脚本同口播） ─▶ compare_variants --blind ─▶ 并排/盲序视频 + compare.md
  ├─▶ T5 独立上下文 Reviewer 复核（3 条迁移 + 盲序包） → 定向修订与重检
  ├─▶ T6 能力沉淀：scenes/<SCN-id>/（3–5 个配方包） + golden-examples/index.json → sync_registry
  └─▶ T7 用户审看验收 → 发布不可变 styles/STYLE-001/versions/1.0.0/（L5 approved, rules.locked=true） + ADR-003
```

## 2. 目录增量（按需创建，不预建空壳）

```text
tools/
  _compare.py                # 新增：从 compare_repro.py 抽出的共享媒体/度量/拼图逻辑（避免重复）
  compare_variants.py        # 新增：同脚本两候选的并排/盲序对照工具
  emit_timing.py             # 扩展：LC-S1-10 可读时长校验与 LABEL_REPEATS_CAPTION
  review_packet.py           # 扩展：--mode compare 盲序复核包
  sfx_lib.py                 # 新增：生成克制商务解说音效库（48 kHz 立体声 WAV + .meta.json）
  audio_mix.py               # 新增：按 sfxCues[] 帧级混音 + 两遍 loudnorm（-16 LUFS）
media/sfx/                   # T1.4 生成：SFX-*.meta.json 入库；*.wav 由 .gitignore 忽略不入库
scenes/                      # T6 创建：首批 3–5 个标准化配方包（sync_registry 扫描 scenes/*/manifest.json）
  SCN-person-card/
  SCN-keyword-label/
  SCN-evidence-to-number/
  SCN-graph-anchor/
  SCN-metaphor-meter/
golden-examples/
  index.json                 # T6 创建：首批审美范例索引（按 golden-examples/README.md 字段）
projects/
  PROJECT-S2-MIG-{1,2,3}/    # T3 创建：三条忠实迁移工程
  PROJECT-S2-EVOLVE/         # T4 创建：演进对比工程
  PROJECT-S2-EVOLVE/local/   # 盲序映射 blind-key.json、并排/盲序视频等（只留本地或对照产物）
styles/STYLE-001/
  versions/1.0.0/            # T7 用户批准后发布：L5 不可变风格包（status=approved, rules.locked=true）
```

> 注：`sync_registry.py` 第 56 行约定扫描路径为 `scenes/*/manifest.json`，因此配方目录必须直接放在 `scenes/<SCN-id>/manifest.json`（单层目录），不得再套一层版本子目录。

## 3. 核心工具设计

### 3.1 `emit_timing.py` 扩展：`LC-S1-10` 可读时长与标签复读检测（R1.1 / R1.2）
1. **数据结构扩展（向后兼容 S0/S1 所有既有 `storyboard.json`）**：
   - `cue.verify[]` 新增 `kind: "holdsFor"`：
     ```json
     {"kind": "holdsFor", "selector": "#lbl-reject", "minSec": 1.0, "untilCue": "swap-next"}
     ```
     - `untilCue`（可选）：指向同 Scene/后继 Shot 中令该元素退场或清场的 cue `id`；也可显式提供 `untilFrame`（整数帧）。
     - 计算可见窗口：`holdFrames = untilFrame - cue["frame"]`，`holdSec = holdFrames / fps`。若 `untilCue` 缺失则默认算到所属 Shot 的 `endFrameExclusive`（或项目末帧）。
     - 校验规则：当 `holdSec < minSec`（缺省 `1.0`）时，写入阻断级 issue `LABEL_HOLD_TOO_SHORT`，写明 `shotId`、`cueId`、实际在屏秒数与最小要求秒数，阻止生成 `timing.js` 与推进 `planned`。
   - 说明：HyperFrames 0.10.15 `*.motion.json` 原生仅支持 `appearsBy / before / staysInFrame / keepsMoving` 四类断言，因此 `holdsFor` 的可读时长阻断校验在 `emit_timing.validate()` 中执行；`build_motion(sb)` 对 `holdsFor` 仅写入 HyperFrames 原生支持的 `appearsBy` 断言，并在 `timing.js` 导出 `labelHolds` 供 `compare_variants` 统计。
2. **标签复读字幕检测（`LABEL_REPEATS_CAPTION`）**：
   - 若 `cue` 声明 `displayText`（或 `labelText`）与同一时间窗内 `subtitle` / `captions` 文本完全相同（去除标点空白后）：
     - 若字符数 `<= 5` 或命中 `storyboard.json` / `tokens.json` 配置的豁免类别（如人名、头衔、派系名等短词锚点），不报错或记为 `exempt`；
     - 否则输出 `severity: "warning"` 的 `LABEL_REPEATS_CAPTION` 提示，供导演与独立 Reviewer 核对是否违反 `GEN-002`（标签只放关键词）。

### 3.2 共享对比模块与 `tools/compare_variants.py`（R1.3）
- 为避免与 `tools/compare_repro.py` 重复，将可复用的 ffmpeg 并排合成、等相对时间成对帧拼图、`measure events --map` / `measure look --compare` 调用与事件密度/静止中位数统计抽离至 `tools/_compare.py`，`compare_repro.py` 保持原有 CLI 与输出不变并跑通现有 11 个单测。
- `tools/compare_variants.py --a <projA> --b <projB> --out <dir> [--version-a vNNN] [--version-b vNNN] [--blind] [--seed 42]`:
  1. 校验两工程来自同一脚本或显式允许对照，分别读取最新（或指定）交付 MP4、`checks/output.json`、`plan/storyboard.json`；
  2. 生成成对联系表（`local/pairs.png`）与左右并排视频（`local/side-by-side.mp4`）；
  3. 启用 `--blind` 时，依据 `--seed` 生成确定性匿名映射（如 `X = projB, Y = projA`），导出双盲并排视频 `local/blind-side-by-side.mp4`（画面仅标 `Version X` / `Version Y`）与匿名成对帧 `local/blind-pairs.png`，并把真实映射单独写入 `local/blind-key.json`；
  4. 输出 `compare.json` 与 `compare.md`：汇总时长、静止中位数（`static-run`）、转场空帧（`blank-run`）、事件密度、关键标签最小/中位可读时长、`measure look --compare` 色调一致性（`same_look`），底部保留 `<!-- CONCLUSION_START -->` 供 Reviewer 与用户填写 `better / equivalent / worse / mixed / unverified`。

### 3.3 `review_packet.py --mode compare`（R1.4）
- 新增 `--mode compare --compare-dir <dir>`：
  - 仅复制/链接 `blind-pairs.png`（若未开启盲序则 `pairs.png`）、X/Y 各自联系表、`compare-metrics.md`（剔除模型自评结论与 `innovationHypothesis`、`creativeRationale`）、`STYLE-001` `design.md` 摘要；
  - 严禁把 `blind-key.json` 放入复核包目录，确保独立 Reviewer 真正在盲序条件下做出结构化判断。

### 3.4 程序化音效库与帧级混音（R1.5）
1. **`tools/sfx_lib.py`**：使用 Python 标准库（固定随机种子，48 kHz 立体声 16-bit PCM，峰值归一化至约 -6 dBFS 并带平滑淡入淡出）生成 4 个商务解说克制音效：
   - `SFX-whip`（约 0.34 s，翻页气流转场，配 `GEN-007`）
   - `SFX-reveal`（约 0.16 s，标签清脆点击，配 `GEN-002`）
   - `SFX-hit`（约 0.32 s，低频下潜落点，配关键数字/红线）
   - `SFX-draw`（约 0.45 s，路径生长轻扫，配 `GEN-006`）
   - 同步输出 `media/sfx/SFX-*.meta.json`（含 `id / type="sfx" / path / license="commercial-ok" / source / sha256 / tags / meta`），`.wav` 被 `.gitignore` 忽略不入库，`.meta.json` 入库并由 `sync_registry.py` 收录到 `media/catalog.json`。
2. **`tools/audio_mix.py`**：
   - `resolve_sfx_cues(sb, sfx_dir)` 解析 `scene.sfxCues` / `shot.sfxCues`（支持直接 `frame` 或 `cue` + `offsetFrames`，缺失文件报 `SFX_MISSING`，无效 cue 报 `SFX_CUE_INVALID`）；
   - `mix_audio(...)` 复用 `tts_preview.py` 的两遍 EBU R128 `loudnorm`（`I=-16 / TP=-1.5 / LRA=11`）与 `adelay / amix` 滤镜链，将口播与多路音效混为 48 kHz 立体声 WAV（默认输出 `composition/assets/mix.wav`），并用 `ffprobe` 核验规格与总长。

## 4. 三条迁移脚本与演进实验设计（R2–R4）

| 代号 | 信息结构与主题示例 | 核心基因调用 | 连续 Scene / 差异化构图 |
|---|---|---|---|
| **M1**（`PROJECT-S2-MIG-1`） | **数据与比例对比型**：例如某行业成本结构/算力消耗/时间分配的三级对比（25–35 s） | `GEN-001/002/004/007/008/011` | **共享元素**：标尺/柱体在同一容器内从总量拆分为三段比例再聚焦关键差值，不采用人物卡 |
| **M2**（`PROJECT-S2-MIG-2`） | **因果与流程演进型（覆盖 AT-05）**：政策/规则文件高亮 → 提取关键数字「5」→ 数字位移转为五类主体逐项展开（30–40 s） | `GEN-001/002/006/007/008/012` | **共享 DOM 连续 Scene（AT-05）**：文件卡片 → 高亮条 → 数字「5」缩放位移成列表锚点 → 路径线逐项生长展开 |
| **M3**（`PROJECT-S2-MIG-3`） | **观点对比与反直觉论证型**：表象误区 vs 深层机制，含图谱/结构定位与转折结论（30–40 s） | `GEN-001/002/003/005/006/007/010` | **图谱定位 + 并列分屏对照**：先立双柱并列对比破除误区，再切入局部网络/人物关联得出结论 |

> 注：三份政策脚本草案分别归档于 `specs/S2-migration/scripts/m1-crossborder-tax.txt`、`m2-oisp-part851-core.txt`、`m3-offshore-myths.txt`（全文母本 `1203-oisp-full.txt`）；具体开工前由用户确认正本后再做 TTS 对齐与分镜。3 条脚本在开场方式、主视觉隐喻、构图重心和节奏分布上各自独立设计，禁止套用同一分镜模板。

### 4.1 AI 生成隐喻素材的边界与登记规范（R2.3）
- **生成范围**：允许使用 Codex、Antigravity（`image-generator`）或 Flow 生成抽象隐喻物件与质感底图（遵循 `GEN-004`/`GEN-009` 灰度金属风与冷灰主调）；
- **红线禁止**：严禁以生成图冒充真实政策官方文件或真实新闻/人物证据（AP-010），政策文件一律用程序化 HTML/SVG 示意卡片表达；提示词中禁止内嵌精确文字、数字或 Logo，文字层统一由 HTML/CSS 叠加；
- **可追溯登记**：每个生成资产在项目 `assets/assets.json` 必须记录 `id`、`path`、`sha256`、`provider`（`antigravity-image` / `flow` / `codex-svg`）、`prompt`、`license: "commercial-ok"` 与 `purpose`。

- **`evolve` 演进实验（`PROJECT-S2-EVOLVE`，覆盖 AT-26 / AT-28）**：
  - 选定 M3（或含图谱/复杂视觉表达的一条）在同一脚本、同一口播音频下构造 `evolve` 版本：
    1. 落实 `GEN-013`：图谱推近时当前分支成员名达到 `minSize`（≥ 40 px）且满足可读时长（≥ 1.0 s），其余非焦点分支保持幽灵纹理层次；
    2. 在不违背 `STYLE-001` 身份（冷灰底 + 单钴蓝 + 黑标签 + 快进快出性格）前提下，探索更有叙事张力的空间构图、信息分层或视觉隐喻（如动静反差停顿与空间推拉，取代机械连续平推）。
  - 通过 `compare_variants.py --blind` 产出盲序并排视频与 `compare.md`，交由独立 Reviewer 与用户盲评。

## 5. 首批配方包与审美范例设计（R6）

1. **配方包清单（`scenes/<SCN-id>/`，3–5 个）**：
   - `SCN-keyword-label`（M2，黑标签左侧揭示 + `holdsFor` 可读守卫）
   - `SCN-person-card`（M3，三拍人物卡 + 错位双层钴蓝块 + 网点）
   - `SCN-evidence-to-number`（M4，对应 AT-05：文档高亮 → 提取数字 → 列表展开连续 Scene）
   - `SCN-graph-anchor`（M4，图谱全景 → 推近 → 右缘常驻锚点 + 路径生长）
   - `SCN-metaphor-meter`（M2/M3，银灰隐喻容器 + 钴蓝信息量变化）
   - 每个配方包按 `recipe-contract.md` 包含 `manifest.json`（`status: "validated"`、`paramsSchema`、`durationFrames`、`compatibleStyles`）、可运行入口（读取 `tokens.css` 与项目帧坐标，不创建独立时钟）、`README.md` 与短/长文案边界示例 `examples/`。
2. **审美范例索引（`golden-examples/index.json`）**：
   - 收录来自 `REF-001` 标杆参考（标为 `reference-only`）、S1 复刻（`study`）与 S2 迁移/演进成片（待用户批准后才可设 `approved`，未批准前设 `validated` / `draft`）的 5–6 条代表性范例，按 `golden-examples/README.md` 写明 `visualReason`、`genomeRefs`、`recipeRefs`、`applicability` 与 `counterexample`。

## 6. L5 正式发布机制（R8）

仅在 T7 用户审看并批准 3 条迁移片及对照结果后执行：
1. 复制 `styles/STYLE-001/candidates/0.1.0/` 至不可变目录 `styles/STYLE-001/versions/1.0.0/`；
2. 更新 `versions/1.0.0/tokens.json`：`version: "1.0.0"`、`status: "approved"`、`rules.locked: true`，更新 `note` 与 `approval` 元信息；
3. 按需补充 S2 验证中确认的 `tokens.evidence.json`（如 S2 新增/调整了任何 token）；
4. 重新编译 `versions/1.0.0/tokens.css` 与 `tokens.js`，跑通 `compile_tokens.py lint` 与 `evidence` 100% 校验；
5. 更新 `versions/1.0.0/design.md`（状态升为 `L5 approved`，附批准时间、批准人、批准样片引用 `approved-previews`）；
6. 保持 `candidates/0.1.0/` 与所有既有项目（`PROJECT-S1-REPRO-*`、`PROJECT-S2-*`）原有引用只读不改；
7. 运行 `sync_registry.py`，确认 `system/registry/index.json` 同时清晰区分已批准版本 `STYLE-001@1.0.0` 与历史候选。

## 7. 测试策略与风险回退

| 类别 | 验证方式 |
|---|---|
| 纯函数与工具契约 | `emit_timing` 可读时长不足阻断、豁免/复读检测、盲序确定性洗牌、配方 `manifest.json` Schema 与边界校验全部入 `pytest` |
| 媒体集成测试 | 使用 ffmpeg `lavfi` 合成测试视频验证 `compare_variants.py` 与 `review_packet.py --mode compare`（不依赖参考片） |
| 回归保护 | 每次改动公共模块（`emit_timing` / `_compare` / `review_packet`）后重跑 S0/S1 全套 190+ 单测，确保向后兼容 |

| 风险 | 应对 |
|---|---|
| 3 条新脚本在视觉上退化为「同一套分镜换字」 | T2.2 在写 HTML 前先审查 3 份 `storyboard.json` 的结构差异表（开场/主隐喻/Scene 组织/布局重心），不同质不进 T3 |
| `evolve` 版本为了差异化而过度复杂、破坏风格辨识度 | `compare_variants --blind` 让独立 Reviewer 与用户盲评；若不如 `faithful` 则诚实判 `worse`/`mixed` 并保留 `faithful` |
| `LC-S1-10` 校验导致现有测试或合法极短过渡报错 | 仅对显式声明 `kind: "holdsFor"` 的关键标签/关键信息节点启用强阻断，既有 `appearsBy` 用例完全向后兼容 |
| 提取共享 `_compare.py` 破坏 `compare_repro.py` | 重构前确保现有 `tests/test_compare_repro.py` 与 `tests/test_review_packet.py` 全部绿灯作为回归基线 |
