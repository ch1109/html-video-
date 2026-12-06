# ADR-005 S4 效率与复用对照专项验收与共享配方演进决议

- 状态：**S4（效率与复用对照）已于 2026-12-06 经用户实播验收关闭（T0–T6.2 全部完成，4 条 S4 成片与 4 个暗房配方全部推进至 `approved`）**
- 日期：2026-12-06
- 关联：`specs/S4-efficiency/{requirements,design,tasks,benchmark-report}.md`、`tools/{benchmark_s4,assemble}.py`、`workbench/js/projects.js`、`scenes/SCN-lightbox-{steps,broll,dossier,balance}/`、`projects/PROJECT-S4-{A,B,C,C-EVOLVE}/`、`quality/LESSONS.md`（`BP-036`–`BP-038`）、`ADR-004`
- 并发并存说明：本决议专注归档 S4 同类新剧本复用意图、对照基准、三轮独立复核、三轮双盲反超（`AT-26`）与全套成片/配方晋升；与同期并发落盘的 [`ADR-005-s4-s5-reuse-and-multistyle.md`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/system/decisions/ADR-005-s4-s5-reuse-and-multistyle.md) 并存互补，互不覆盖各自域内证据与产物。

---

## 1. 核心结论

1. **同名同风格不同剧本高效低错复用落地**：以不可变 L5 风格 `STYLE-002@1.0.0`（暗房审片台）和 4 个 `approved` 暗房配方（`SCN-lightbox-{steps,broll,dossier,balance}@0.1.0`）为基础，产出三部不同题材竖屏短片 `PROJECT-S4-A`、`PROJECT-S4-B`、`PROJECT-S4-C` 与高工艺对照演进片 `PROJECT-S4-C-EVOLVE`；四片均通过 `check_output` 11/11 `pass`、`hf_check`（含 300 采样 `motion`）零错误与三轮独立评审，经用户工作台实播验收全部推进至 `approved`（`userApproved: true`）。
2. **局部修订物理隔离与单 Scene 缓存命中实证（`AT-08 / AT-21`）**：对 `PROJECT-S4-C` 执行单 Scene 局部修订 `studio.py revise --scene SC07`，实测 `exports/v001.mp4`（`sha256: 7cfd2075ffdc0c4b9fe64f6883b1e0e5fdf547869e5942574c708f8ff69c8dd4`）保持原封不动，`runs/cache-index.json` 中 `emit_timing` 与 `scene:SC01..SC06` 的 `updatedAt=2026-12-06T21:24:19` 均未刷新，仅重跑 `SC07`，`unrelatedReruns = 0`。
3. **配方反哺复利与三轮双盲逆转实证（`AT-26`）**：`PROJECT-S4-C`（配方复用）与 `PROJECT-S4-C-EVOLVE`（全定制 R3 演化）采用完全相同的脚本、TTS 音频与混音文件进行双盲对照：
   - 第 1 轮（`seed=42`，`X=S4-C, Y=EVOLVE`）：独立评审盲选 **Y（全定制 EVOLVE）**；
   - 第 2 轮（`seed=88`，`X=EVOLVE, Y=S4-C`）：互换盲标签后仍盲选 **X（全定制 EVOLVE）**；
   - 基于上述两轮对照暴露的工艺差距，团队将全定制片验证有效的 `#EAE2D1` 暖棉纸实体叠层卡、扫描红线零溢出约束与中文印章/抬头规则直接回灌至共享配方 `SCN-lightbox-{dossier,balance,steps}`；第 3 轮（`seed=99`，`X=EVOLVE 4.50, Y=S4-C 4.59`）独立评审最终盲选 **Y（复用进化后的 S4-C）**，证明“配方沉淀 → 反哺复用”在保持复用效率的同时可达到并反超一次性定制质量。

---

## 2. S4 四部验收成片实测对照（T3–T6.2）

| 工程与终版（状态） | 制作模式与结构 | 导出墙钟 | 独立评审三轮加权演进 | 终版五维最低分与明细 | 异常/无关重跑记录 |
|---|---|---:|---|---|---|
| **`PROJECT-S4-A`**<br/>《欧盟CBAM隐含碳成本与毛利比对》<br/>`v003`（**`approved`**） | 纯配方 `faithful`<br/>7 幕 `SCN-lightbox-dossier/balance/steps` | `12.16s` | `3.50 → 3.75 →` **`4.17`** | `minDim=3.90`<br/>V `4.10` / M `3.95` / S `3.90` / R `4.60` / T `4.55` | `failedRuns=0`<br/>`unrelatedReruns=0` |
| **`PROJECT-S4-B`**<br/>《跨境数据出境四步合规自查》<br/>`v003`（**`approved`**） | 6 配方 + 主动 R3 定制高潮 `SC05`（`AT-28`） | `12.31s` | `2.89 → 3.75 →` **`4.29`** | `minDim=4.00`<br/>V `4.20` / M `4.20` / S `4.00` / R `4.65` / T `4.55` | `failedRuns=3`（如实记录早期 3 次异常：`RUN-20261206-212404-b667`、`RUN-20261206-212417-fc2f`、`RUN-20261206-212518-c04f`）<br/>`unrelatedReruns=0` |
| **`PROJECT-S4-C`**<br/>《原产地规则穿透审查与实景留痕核验》<br/>`v004`（**`approved`**） | 配方复用 + `AST-S3-BROLL-DESK` 实拍混装 + `SC07` 局部修订 | `15.77s` | `3.74 → 4.025 →` **`4.59`** | `minDim=4.40`<br/>V `4.60` / M `4.40` / S `4.80` / R `4.50` / T `4.80` | `failedRuns=0`<br/>`unrelatedReruns=0` |
| **`PROJECT-S4-C-EVOLVE`**<br/>《原产地穿透审查（S4-C 高工艺演进版）》<br/>`v003`（**`approved`**） | 同脚本 `evolve` 对照（7 幕全定制 R3 暗房演出） | `12.79s` | `4.35 → 4.505 →` **`4.50`** | `minDim=4.20`<br/>V `4.60` / M `4.20` / S `4.30` / R `4.80` / T `4.80` | `failedRuns=0`<br/>`unrelatedReruns=0` |

> 终版四片 `check_output` 均达 11/11 全 `pass`，`hf_check`（含 `motion = pass` 与 300 采样 `appearsBy` 校验）均为 0 问题 0 告警。

---

## 3. T5 工程根因修复与沉淀准则（BP-036–BP-038）

1. **30fps 整数帧向下取整零缝隙装配（`BP-036`）**：修复 `tools/assemble.py` 多幕边界浮点四舍五入导致的毫秒缝隙与切幕重影，改为 `math.floor(frames * 1000 / fps)` 左闭右开毫秒区间对齐，并在 `tests/test_assemble.py` 补齐边界单测。
2. **暗房实体质感与溢界消歧（`BP-037`）**：在 `SCN-lightbox-{dossier,balance,steps}` 及 `PROJECT-S4-B/SC05.html` 落地 `#EAE2D1` 暖棉纸实体叠层卡与中文印章/抬头，收敛 `xPercent: 0→160` 扫描线消除 `container_overflow`，修正 `03 项` 编号歧义与 `S4-C` 口播正文完结句（`加倍罚回`），并补全 `checks/align/funasr.result.json` 与 `index.motion.json`。
3. **配方复利机制与诚实台账（`BP-038`）**：所有全定制高分视觉策略若经盲测证明有效，必须回灌至 `scenes/SCN-*` 并以盲序逆转验证；同时 `runs/effort-ledger.json` 对真实异常跑次（如 `S4-B` 计 `failedRuns=3`）与未知消耗（`modelTokens: "unknown"`）坚持零隐瞒记录。

---

## 4. 效率账本与诚实边界声明

1. **效率统计口径**：详细实时队列汇总见 [`specs/S4-efficiency/benchmark-report.md`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/specs/S4-efficiency/benchmark-report.md)；`s4-reuse` 队列聚焦同等 `hyperframes` 引擎、相似暗房工程复杂度的效率与无效重跑归零（`unrelatedReruns = 0`、缓存命中复用），不拿短时 `hyperframes` 导出机械等同于长耗时 `html-director` 重定制渲染。
2. **诚实声明与待替换项**：
   - 本批 4 条 S4 成片配音仍使用 `tts-preview`（`formal: false`）占位，后续若作正式对外发布需替换为真人配音并重跑强制对齐与成片门禁；
   - `effort-ledger.json` 中 `modelTokens` 与外部纯人工制作团队对照基线均按实标记为 `unknown`，不作估算外推；
   - T5 三轮独立子代理复核基于联系表、关键帧与音频包络静态审计（非听音盲审），最终听感与动态连贯观感由用户在 T6 工作台实播验收环节拍板确认。
3. **S5 延续就绪**：随着 S4 验收关闭与 4 个 `approved` 暗房配方沉淀完毕，系统已完整具备继续推进 **S5（多风格差异化与版本治理）** 的全量回归底座。
