# 既有待审项目只读盘点审计报告（Reviewer C）

> **只读边界声明**：本报告仅基于仓内既有静态制品（`project.json`、`checks/output.json`、`checks/hf-check.result.json`、`previews/contact-sheet.png` 及 `exports/` 文件）完成盘点，**未修改这 4 个并发待审工程的任何文件**；且本次审校**基于静态联系表、关键帧与音频客观统计，未进行实机连续播放与客观听感试听**。

---

## 1. 横向总览表

| 项目 ID | 主题与规格 | 现行终版 | 哈希/指纹对齐 | `check_output` (11项) | `hf_check` 状态 | 联系表核心直观问题 | 五维参考分 (均分) | 裁决建议 |
|---|---|---|---|---|---|---|---|---|
| **PROJECT-S4-REUSE-1** | 跨境资金池税负双地对照<br>`1080×1920@30` · 口播 · `STYLE-002@1.0.0` | `v002` (715K) | ✅ 完全一致 | `needs-review` (9 pass / 2 review) | `needs-review` (2 warning) | 首帧黑屏；`f119–f120` 达 **1.233s** 空帧断档；入场字面横切 | **19/25** (3.8) | **建议先小修后晋升** |
| **PROJECT-S4-REUSE-2** | 数据跨境合规三道审查线<br>`1080×1920@30` · 口播 · `STYLE-002@1.0.0` | `v001` (1.0M) | ✅ 完全一致 | `needs-review` (8 pass / 3 review) | `needs-review` (2 warning) | 首帧黑屏；S001 **2.933s** 静止；`f118` 孤点空帧；S002 尾卡差 0.04s 触发 `line_unread` | **19/25** (3.8) | **建议先小修后晋升** |
| **PROJECT-S4-REUSE-3** | 离岸架构审计实拍混装简报<br>`1080×1920@30` · 口播 · `STYLE-002@1.0.0` | `v001` (893K) | ✅ 完全一致 | `needs-review` (9 pass / 2 review) | `needs-review` (1 warning) | 首帧黑屏；中段**无空帧**；S002 背景表格纹理叠在卡片后略杂；S001 副注偏赶 (`2.13s < 2.40s`) | **20/25** (4.0) | **建议先小修后晋升（或实播确认后酌情批核）** |
| **PROJECT-S5-OPTICS-DEMO** | 光学相位校准遥测演示<br>`1920×1080@30` · 音乐 · `STYLE-003@0.1.0` | `v002` (585K) | ✅ 完全一致 | **`pass` (11/11 全绿)** | `needs-review` (1 warning) | 首帧完整、无空帧、两幕独立动效清晰；仅 `#SC02` 存在 `rotation_pivot_drift` 33px 告警 | **23/25** (4.6) | **建议实播确认后可 `approved`（兼作 16:9 演示基线）** |

---

## 2. 逐项关键技术核查与直观证据摘要

### 2.1 `PROJECT-S4-REUSE-1`（终版 `v002`，SHA-256 `86e632c7...`）
- **`check_output`（9 pass / 2 needs-review）**：`1080×1920@30fps`、`220` 帧、`-15.9 LUFS` / `TP -4.0 dBTP`、无中段静音、`static-run = 2.367s`（`pass`）；告警项为 `first-frame = 0.0`（黑屏封面）及 `blank-run` 两段（片头 `0–18` 帧 `0.633s`，中段 `106–142` 帧 **`1.233s`**）。
- **`hf_check`（2 warning）**：`container_overflow`（`#scn-ld-card @ 3.667s`）与 `first_frame_empty`（`@ 0s`）；`contrast-steady` `23/23 pass`。
- **联系表问题**：`f0` 接近黑屏，`f119/f120` 转场断档明显，稳态 `f39–f99` 与 `f153–f219` 无压字或孤字。

### 2.2 `PROJECT-S4-REUSE-2`（终版 `v001`，SHA-256 `e4ef4cdc...`）
- **`check_output`（8 pass / 3 needs-review）**：`1080×1920@30fps`、`198` 帧、`-15.8 LUFS` / `TP -4.2 dBTP`；告警项为 `first-frame = 0.0`、`static-run = 2.933s`（`30–117` 帧 > 2.5s）、`blank-run` 两段（`0–17` 帧 `0.600s`，`118–137` 帧 `0.667s`）。
- **`hf_check`（2 warning）**：`line_unread`（`#scn-lb-rtitle` 与 `#scn-lb-rval @ 4.639s` 仅驻留 `1.96s < 2.00s`）；`contrast-steady` `17/17 pass`。
- **建议**：调整 S001/S002 切幕节奏并增加 S001 静态微动，可一次消除 5 项告警。

### 2.3 `PROJECT-S4-REUSE-3`（终版 `v001`，SHA-256 `06667c75...`）
- **`check_output`（9 pass / 2 needs-review）**：`1080×1920@30fps`、`180` 帧、`-16.0 LUFS` / `TP -4.5 dBTP`、`static-run = 2.033s`（`pass`）；中段切幕**无空帧**，仅片头 `0–15` 帧 (`0.533s`) 触发 `blank-run` 与 `first-frame = 0.0`。
- **`hf_check`（1 warning）**：`line_unread`（`#scn-ld-subnote @ 0.867s`，在屏 `2.13s < 2.40s`）；`contrast-steady` `26/26 pass`。
- **联系表**：三部复用片中指标最干净，无溢出/压字/孤字，仅 S002 背景表格横线略显底噪。

### 2.4 `PROJECT-S5-OPTICS-DEMO`（终版 `v002`，SHA-256 `7f4d9c9f...`）
- **`check_output`（11/11 全 `pass`）**：`1920×1080@30fps`、`180` 帧、`-15.9 LUFS` / `TP -3.3 dBTP`、`first-frame = 0.0469`（完整首帧）、`static-run = 2.433s`（`pass`）、`blank-run = []`（`pass`）。
- **`hf_check`（1 warning）**：`contrast-steady` `40/40 pass`，仅 `#SC02` 存在 `rotation_pivot_drift` (`33px @ 6s`)。
- **建议**：工作台实播核查第 2 幕指针旋转是否视觉居中无晃轴、音画节奏自然，确认后可批准为 `approved` 兼作 16:9 演示基线（注：若 `STYLE-003` 独立正式发布，建议结合四幕长片 `PROJECT-S5-OPTICS-FULL` 作为 L5 发布依据）。
