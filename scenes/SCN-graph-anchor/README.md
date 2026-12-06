# SCN-graph-anchor@0.1.0（穿透图谱与右缘常驻锚点场景）

- **能力粒度**：`scene`（`M4`，落实 `GEN-005` + `GEN-013`）
- **兼容风格**：`STYLE-001@0.1.0`
- **参考预览**：[contact-sheet.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S2-EVOLVE/previews/contact-sheet.png)

## 1. 适用语义与双模式设计
用于股权穿透、上下游关联网络与跨境多层控股结构说明：
- **`gen013-chain` 模式**：落实 `GEN-013` 焦点节点可读规范——主链 2–4 个关键节点均采用 `40px`（`--fs-node`）实名卡片逐级点亮连线，右侧非焦点旁支保持 `flowGhost` 幽灵层次；
- **`anchor-right` 模式**：落实 `GEN-005`——左侧多源节点通过粗曲线汇流至右侧锚点并可缩泊停靠到后续镜头的右上角。

## 2. 边界测试实测
- `examples/short.json`（`anchor-right` 双节点）与 `examples/long.json`（`gen013-chain` 四级长节点）均通过 `compile_tokens lint` 与离线 `hyperframes check`。
