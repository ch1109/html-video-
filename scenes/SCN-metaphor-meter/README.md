# SCN-metaphor-meter@0.1.0（隐喻度量与量化扫描组件）

- **能力粒度**：`component`（`M2`）
- **兼容风格**：`STYLE-001@0.1.0`
- **参考预览**：[contact-sheet.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S2-MIG-1/previews/contact-sheet.png)

## 1. 适用语义与核查原则
用于参数核验、税率/比例条对比及硬件/金属雕塑旁边的「量化信息点」（`GEN-004`）：
- **禁止无字横条**：每条蓝色量化槽上方必须配有清晰 `40px`（`--fs-node`）条目名称，且卡片宽 `520px` 保证 12 字以内不折行、不产生孤字。
- **物件量化呼应**：金属/几何载体内须同步承载钴蓝状态量化变化（进度条填充/准星环缩放），避免装饰性静止贴纸。

## 2. 边界测试实测
- `examples/short.json`（2 项短标签、`#172597`）与 `examples/long.json`（3 项 10–12 字标签、`#2136D3`）均通过 `compile_tokens lint` 与离线 `hyperframes check`。
