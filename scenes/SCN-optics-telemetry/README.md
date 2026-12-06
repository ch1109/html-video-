# SCN-optics-telemetry@0.1.0（精密光学实验室 16:9 游标遥测场景）

- **能力粒度**：`scene`（`M3`）
- **兼容风格**：`STYLE-003@0.1.0`（精密光学实验室 Precision Dark Optics）
- **支持画幅**：`16:9`（`1920×1080` 横屏专用，由 `AT-11` 与 `STYLE-002` 竖屏/暗房系严格隔离）
- **驱动模式**：音乐节拍（默认 120 BPM 非口播）或独立插片

## 1. 视觉规范与工艺细节
- **色彩**：严格采用 `STYLE-003@0.1.0` 的碳黑 `#0B0F17`、板岩 `#131A26`、细线 `#1E293B`、钛白 `#E2E8F0`、钢灰 `#94A3B8`、冰蓝脉冲 `#38BDF8` 与钨金刻度 `#D4AF37`。
- **空间结构**：顶部游标标尺（`96px..1824px` 安全区内）+ 左区读数主体（标题 / 冰蓝激光扫描线 / 超大号 `metricValue` + 钨金 `metricUnit` / 钢灰技术附注）+ 右区同心校准十字环与光学干涉波形 SVG。
- **多实例隔离**：脚本基于 `document.currentScript` 与 `compEl.querySelector` 实现实例局部 DOM 查询与 `window.__timelines[cid]` 注册，同一工程中多幕复用互不覆盖。

## 2. 参数契约（`paramsSchema`）
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `channelCode` | string | 必填，2–20 字符 | 左上光学通道编号 |
| `headline` | string | 必填，2–18 字符 | 主审或校准标题 |
| `metricValue` | string | 必填，1–12 字符 | 超大号核心读数 |
| `metricUnit` | string | 必填，1–16 字符 | 读数物理量纲（钨金显示） |
| `phaseTag` | string | 必填，2–24 字符 | 右上节拍/相位标识 |
| `subnote` | string | 可选，0–42 字符 | 底部技术说明 |
| `sweepDeg` | number | 可选，-45..45 | 右侧角度游标指针目标偏角 |
| `holdSec` | number | 必填，0.8–5.0 | 稳态驻留最短秒数 |
| `exitMode` | string | 可选，`fade / none` | 退场模式（默认 `none` 直切） |
