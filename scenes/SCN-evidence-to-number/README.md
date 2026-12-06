# SCN-evidence-to-number@0.1.0（文档高亮→提取数字→展开列表连续 Scene）

- **能力粒度**：`scene`（`M4`，直接落实 `AT-05`）
- **兼容风格**：`STYLE-001@0.1.0`
- **参考预览**：[contact-sheet.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S2-MIG-2/previews/contact-sheet.png)

## 1. 适用语义与演进结构
用于政策条款拆解、白皮书重点提取与多主体扩围说明：
1. **文件框规范（`AP-010`）**：严格采用程序化 HTML/CSS 法规示意卡，严禁以 AI 生成假图片充当官方文件；高亮条使用 `clipPath` 从左向右揭示，禁止对文字盒用 `scaleX(0)` 引发裁切溢出。
2. **AT-05 连续变形**：文件框缩小停泊至右上角常驻锚点（`scale: 0.26`）同时抽出核心数字块，并位移至左上角合并标题锚点；数字口径须与口播精准一致（如「3 大方向」对应 `extractedNumber: 3`）。
3. **路径分段生长**：主干垂直线与分支线按每个条目节奏逐段绘制展开（禁止预先悬空绘制到空白位置）。

## 2. 边界测试实测
- `examples/short.json`（2 条目、无旧条款划线）与 `examples/long.json`（6 条目、带旧条款划除及长标题）均通过 `compile_tokens lint` 与离线 `hyperframes check`。
