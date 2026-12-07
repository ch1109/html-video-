---
name: avs-3d
description: AI Video Studio 的 3D 与数理镜头路由：需要 3D 物体/场景/产品/字体、粒子特效、电影感后期，或公式与数学图解镜头时使用。涵盖 Blender（blender-skills，命令行渲染成素材）、three.js / three.quarks / postprocessing（引擎内 3D）、Manim（公式动画）在本平台的用法与约束。
---

# 3D 与数理镜头（路由）

**先读 `third_party/skills/RULES.md`。** 先选形态，**能在引擎内实时绘制就不出离线素材**，这样画面可以随分镜和 tokens 一起调整。

| 需要 | 形态 | 参考 |
|---|---|---|
| 简单到中等的 3D：立体字、几何体、产品外形、粒子、景深和辉光 | **引擎内 three.js**。remotion 用 `@remotion/three`；html-director 由 assemble 按 `project.json` 的 `vendorLibs` 复制 three | anidoodle `references/workflows/three-d.md`；motionmaxxing `runtime/hero3d/hero3d.js`（思路）；claude-animated-shorts `references/reports/lighting.md`、`depth.md` |
| 高质量写实或风格化 3D：材质、灯光、布料、流体、角色、复杂场景 | **Blender 命令行渲染**，产出带透明通道的序列或视频作为素材 | `third_party/skills/blender-skills/skills/<主题>/SKILL.md`：先读 `blender-core`，再按需读 `blender-rendering`、`blender-lighting-lookdev`、`blender-pbr-materials`、`blender-animation`、`blender-stylized-npr`、`blender-simulation`、`blender-weather-fx` 等；mg-styles-15 `demos/04-3d-render/` 是一支完整的 Blender MG 片 |
| 公式推导、几何、函数图像、数据图解 | **Manim CE** 渲成透明 MOV 素材 | Manim 官方文档（本地安装后自带示例） |

## 约束
- **确定性**：
  - three.js 的时间只来自 `seekTo` 参数或 `useCurrentFrame()`；禁止 `THREE.Clock`、`renderer.setAnimationLoop`；
  - three.quarks 的 `update(delta)` 用固定步长推进到目标时间；
  - 粒子发射一律用种子随机。
  
  验证方法：同一帧渲两次，结果必须一致。
- **离线**：
  - Blender 不用在线资产库：Poly Haven、Sketchfab、BlenderKit、Hyper3D；
  - HDRI、贴图只用项目本地文件；
  - 外部 GLTF 须是用户提供的或程序生成的。
- **素材接入**：
  - Blender、Manim 的产物写到 `projects/<PID>/assets/generated/<工具>/`，并在 `assets.json` 中登记来源脚本和参数；
  - 合成时与 tokens 配色对齐，Blender 材质颜色取自 tokens 的 hex。
- **工具就绪**：Blender、Manim 由 S8-J4 安装到本机（`~/.avs-tools/`），封装脚本见 `tools/`。用 `studio.py doctor` 查看就绪状态。尚未就绪时如实说明，不得假装已渲染。
- **blender-mcp**：交互式 MCP，只供用户在 Claude Code 中手动使用，已关闭外部资产源和遥测；工作台 Agent 不能使用。
