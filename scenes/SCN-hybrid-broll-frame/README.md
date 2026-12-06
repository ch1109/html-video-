# SCN-hybrid-broll-frame@0.1.0（混合包装光学视窗组件）

- **能力粒度**：`component`（`M3`）
- **支持画幅**：`9:16`、`16:9`
- **兼容风格**：`STYLE-001@0.1.0`、`STYLE-002@0.1.0`

## 1. 设计意图
用于真人口播/解说中的 `broll` / `talk-media` / `evidence` 混合包装：把实拍或合法证据素材装入统一细框光学视窗，显式标注来源、模式与音频策略（默认 `mute` 防串音），花字条停靠在安全区外侧避免遮挡主体区域。

## 2. 参数契约
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `displayMode` | string | 必填，`broll / talk-media / evidence` | 混合画面语义模式 |
| `sourceTag` | string | 必填，2–18 字符 | 素材来源或实拍说明（不虚构真实公文） |
| `calloutLabel` | string | 必填，2–12 字符 | 安全区外侧关键短标注 |
| `audioPolicy` | string | 必填，`mute / keep / mix` | 混音策略 |
| `mediaSrc` | string | 可选 | 本地已登记媒体相对路径 |
| `holdSec` | number | 必填，1.0–6.0 | 完整驻留在屏最短秒数 |
