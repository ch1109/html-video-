# SCN-lightbox-dossier@0.1.0（暗房机密卷宗与朱红穿透揭示）

- **能力粒度**：`scene`（`M3`）
- **兼容风格**：`STYLE-002@1.0.0`、`STYLE-002@0.1.0`
- **支持画幅**：`9:16`（竖屏）、`16:9`（横屏）
- **参考预览**：[v002-grid.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-M3-DIRECTOR/previews/v002-grid.png)

## 1. 适用语义与暗房工艺约束
用于权威规则穿透、核心条款阈值揭示与机密证据落版：
- 严格采用 `STYLE-002` 曜石审片台 `#0A0D12` / `#141922`、暖象牙 `#EFE9DC`、黄铜标尺 `#C8A86B` 与朱红激光 `#DF3628`，禁用粗黑边白卡（`AP-013`）与无语义呼吸晃动（`AP-014`）。
- 支持 `mediaAsset` 参数无改源码注入合法压暗证据底图（`AT-17`）。
- 核心指标揭示后强制维持 `holdSec >= 1.0` s 可读窗口，退场采用左滑平移干净清场，避免原地淡出残影。

## 2. 参数契约（`paramsSchema`）
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `caseCode` | string | 必填，2–18 字符 | 档案编号/条款标号 |
| `headline` | string | 必填，2–14 字符 | 主审标题 |
| `highlightMetric` | string | 必填，1–10 字符 | 超大号核心结论/指标 |
| `subnote` | string | 必填，2–28 字符 | 说明副注 |
| `holdSec` | number | 必填，1.0–6.0 | 稳态驻留最短秒数 |
| `mediaAsset` | string | 可选，0–200 字符 | 可选合法背景证据图片路径 |
| `beamAngleDeg` | number | 可选，-12..12 | 朱红穿透光束入场倾角 |
| `exitDirection` | string | 可选，`left / none` | 退场动作 |
