---
name: avs-reanimate
description: AI Video Studio 的参考动画拆解复刻路由：要把一段参考动画/参考片中的镜头逐帧拆解（时长、缓动曲线、元素运动、层级）并在本平台复刻、再逐帧对照验证时使用。汇总 reanimate 与 huashu-art-motion 拆解方法（third_party/skills，原样收录）。
---

# 参考动画拆解与复刻（路由）

**先读 `third_party/skills/RULES.md`。** 本平台的参考学习主流程是 S1：`references/REF-xxx/`，加上 `ref_analyze` 和 hyperframes 的 measure 系列分析。本路由补充「单个动效逐帧复刻」的方法。

## 流程（本平台版）
1. **参考源只用本地文件**：`references/REF-xxx/source` 或用户放入项目的 mp4、gif、lottie。不抓取在线 URL，不录制在线网页。
2. **抽帧与测量**：
   - 用本平台工具：`tools/workbench_frames.py`、`ref_analyze`（关键帧、镜头切点、`palette` 关键帧主色候选 → `analysis/palette.json`；可用 `tools/palette.py --images <目录> --tokens <tokens.json>` 与某个风格色板比对，结果只作证据，须人工剔除照片/肤色色）；
   - 方法读 `third_party/skills/reanimate/skills/reanimate/references/capture.md`、`analysis.md`；
   - 曲线拟合思路见 `reanimate/skills/reanimate/scripts/easing.ts`，只读，不运行。
3. **写 motion spec**：按 `reanimate/skills/reanimate/SKILL.md` 的 §3，写出每个元素的起止帧、属性、缓动和层级。中文拆解方法见 `huashu-art-motion/references/01-拆解.md`、`02-机制.md`。
4. **实现**：
   - 在当前项目的引擎里实现，参照 `reanimate/.../references/implementation.md`；WebGL 类参考读 `webgl.md`；
   - 颜色和字体先按参考测量值做出复刻版，再换成项目 tokens。
5. **逐帧对照**：
   - 本平台渲染后，用同一时刻抽帧与参考并排比较（`studio.py preview` 快照 + `workbench_frames`）；
   - 判断标准见 `reanimate/.../references/verify.md`；
   - 差异写进报告，结论注明是「目测」还是有数值依据。

## 注意
- 复刻用于学习和校准（S1 的 study / faithful 模式）。用到新片时须重新导演（evolve），不照搬原片的结构和识别性元素。
- `references/REF-*/source.json` 中写明授权范围的，严格遵守，例如「仅本地学习」。含原片画面的对照图不对外发布。
