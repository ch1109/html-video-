# 风格集锦 · 动态主词

在「高级功能 → 风格与素材库」试字，点「用此风格」新建竖屏项目。也可在对话中指定集锦编号或名称。调用 task.create 或 project.create 时，styleRef 可传 "10"、"水墨山水"、"STYLE-110@0.1.0"。30 号用 "30" 或 "暗房审片台（票据）"，原正式版继续使用 STYLE-002@1.0.0。

项目附有 style/design.md、style/preview.html 与独立的 style/plate.js。HyperFrames 竖屏默认草稿可编辑 value 主词、title 标题、headline 结论、detail 说明、kicker 眉题、tag 小标、badge 印章与 footer 页脚。主词建议 1–4 字。19–21 号可传真实的 ratio 占比（0–1），省略时不表达具体比例。小标和印章只在相应构图中使用。成片需根据新稿编排镜头、节拍与声音，检查文字截断和图表含义。

导演直写页可加载项目下的 style/plate.js，使用 1080 × 1920 的 canvas 和归一化的镜头进度 u。

```js
drawPlate(canvas, u, {title: "夏季夜空", value: "银河", headline: "远离城市灯光"});
```

选用范围为用户指定的 30 个候选版本。未自动晋升正式风格。样式源自《同一笔账，30 种风格》第二版。预览图为新稿渲染，原稿和音频不进入新项目。
