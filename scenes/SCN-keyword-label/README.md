# SCN-keyword-label@0.1.0（关键词黑标签揭示组件）

- **能力粒度**：`component`（`M2`）
- **兼容风格**：`STYLE-001@0.1.0`
- **参考预览**：[contact-sheet.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S2-MIG-2/previews/contact-sheet.png)

## 1. 适用语义与核心规则
用于政策解读、结论提炼与关键动作前的关键词钉桩（`GEN-002`）：
- **不复读字幕**：文案严格限定 **2–7 字**关键词，禁止整句复制字幕（超出 7 字在 86px 字高下易触发右安全区紧贴或 `LABEL_REPEATS_CAPTION`）。
- **可读守卫（`LC-S1-10`）**：`holdSec >= 1.0` s（自左向右 `clipPath` 揭示完成后完整驻留时长）。
- **干净退场（`GEN-007`）**：仅允许向左平推出画（`x: -1200`）或保留落版（`exitDirection: "none"`），严禁原地透明度淡出留下低对比度灰块残影。

## 2. 参数契约（`paramsSchema`）
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `labelText` | string | 必填，2–7 字符 | 关键词文本（如 `穿透监管`、`条款前穿透排雷`） |
| `position` | string | 必填，`top / upper / lower` | 垂直停靠带（避开右上保护区与 y 1360–1490 字幕带） |
| `holdSec` | number | 必填，1.0–5.0 | 完整驻留在屏最短秒数 |
| `exitDirection` | string | 可选，`left / none` | 退场动作（左滑出或落版停留） |

## 3. 正反例说明
- **正例**：M2 `851替代850`（短于 5 字不复读，向左滑出）；M3 `条款前穿透排雷`（86px 留白 ≥ 72px）。
- **反例**：使用 128px `labelXL` 渲染 7 字长标导致左右贴边；使用 `opacity: 0` 原地淡出导致稳态帧检出灰残影。

## 4. 边界测试实测（见 `scripts/validate_recipes.py`）
- `examples/short.json`（2–4 字最短合法文案）与 `examples/long.json`（7 字最大宽度上限）均通过 `compile_tokens lint` 与离线 `hyperframes check`（0 blocking errors，0 安全区或文本盒溢出）。
