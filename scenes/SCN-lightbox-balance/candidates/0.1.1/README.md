# SCN-lightbox-balance@0.1.0（暗房黄铜天平与双柱失衡对比）

- **能力粒度**：`scene`（`M3`）
- **兼容风格**：`STYLE-002@1.0.0`、`STYLE-002@0.1.0`
- **支持画幅**：`9:16`（竖屏）、`16:9`（横屏）
- **参考预览**：[v002-grid.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-M1-DIRECTOR/previews/v002-grid.png)

## 1. 适用语义与暗房工艺约束
用于税务/成本/规则双端失衡对比，避免把对比做成两张普通并排网页表格卡片（`AP-013`）：
- 黄铜支点 + 天平横梁按 `tiltDeg` 带物理微过冲（`back.out(1.2)`）倾斜，左右磨砂柱伴随重量错位形成机械失衡反馈；
- 严格采用 `STYLE-002` 色板与无描边高对比排版，支持 `mediaAsset` 无改源码注入底图（`AT-17`）。

## 2. 参数契约（`paramsSchema`）
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `sectionTag` | string | 必填，2–16 字符 | 对比维度标签 |
| `leftTitle` / `rightTitle` | string | 必填，2–10 字符 | 左右对照标题 |
| `leftValue` / `rightValue` | string | 必填，1–10 字符 | 左右数值/核心词 |
| `verdictText` | string | 必填，2–20 字符 | 朱红左锚裁决结论 |
| `tiltDeg` | number | 必填，-16..16 | 天平倾斜角度（正值偏向右侧高权重） |
| `holdSec` | number | 必填，1.0–6.0 | 裁决结论最短驻留可读秒数 |
| `mediaAsset` | string | 可选，0–200 字符 | 可选合法背景证据图路径 |


## 候选 0.1.1（S11-T2.3，待用户批准晋升）

- 来源：A7 冒烟与 T1.4 实测，`#scn-lb-rval` 在场景首帧对比度 2.74:1（低于 3:1）。原因是右栏入场从 0.88 透明度淡入，朱红数值字叠在半透明纸底上。
- 改动：左右栏入场只保留位移，不再淡入；配色、版式、参数契约与 0.1.0 完全相同。
- 使用：分镜写 `SCN-lightbox-balance@0.1.1` 即可试用；晋升前已批准的 0.1.0 不变。
