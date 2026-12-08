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
- **工具就绪**：重依赖由 S8-J4 安装到本机（`~/.avs-tools/`），`studio.py doctor` 的 `metrics.localTools` 显示就绪状态。
  未就绪时如实说明，不得假装已渲染。

## Blender 用法（已接入：Blender 5.3.0）
1. 在项目内写渲染脚本，例如 `projects/<PID>/assets/blender/<名>.py`，约定如下：
   - 从 `sys.argv` 的 `--` 之后读取 `--out <目录>` 和自定义参数；
   - 把带透明通道的 PNG 写进该目录，单帧或 `f0001.png` 式连续序列都可以；
   - 颜色取 tokens 的 hex，换算为线性值，即 `(c/255)**2.2`；
   - 完整示例见 `tests/fixtures/blender_spin.py`。
2. 运行：`.venv/bin/python tools/blender_render.py --project projects/<PID> --script assets/blender/<名>.py --name <名> [--encode mov|webm|none] [--args k=v ...]`。
   - 在断网沙箱里执行，并带 `--factory-startup --offline-mode`；
   - 序列会自动编码为 ProRes 4444 带透明（`.mov`）；
   - 产物登记到 `assets.json`，id 为 `blender-<名>`。
3. 工作台 Agent **没有**这个命令的权限。需要 Blender 素材时，Agent 先写好脚本，再在报告 notes 里写明运行命令，由用户执行。
4. 写脚本前按主题读 `third_party/skills/blender-skills/skills/<主题>/SKILL.md`。其中的资产下载（Poly Haven 等）一律不做。

## Manim 用法（已接入：Manim CE 0.22.1 + TinyTeX v2026.12.04）
1. 在项目内写场景脚本，例如 `projects/<PID>/assets/manim/<名>.py`，示例见 `tests/fixtures/manim_formula.py`：
   - **中文正文**：用 `Text(...)`，包在 `with register_font(os.environ["AVS_FONTS_DIR"] + "/NotoSansSC-Black.otf")` 里，不依赖系统字体；字重用 `HEAVY`、`BOLD` 等 Pango 名称；
   - **公式**：用 `MathTex`（latex）；
   - **公式里的中文**：用 `Tex(..., tex_template=ZH)`，其中 `ZH = TexTemplate(tex_compiler="xelatex", output_format=".xdv")` 并加 `\usepackage[UTF8]{ctex}`；
   - **颜色**：直接用 tokens 的 hex；
   - **结尾**：必须 `self.wait(...)`。Manim 不渲染动画终点帧，不停一下最后一笔会缺。
2. 运行：`.venv/bin/python tools/manim_clip.py --project projects/<PID> --script assets/manim/<名>.py --scene <类名> --name <名> [--quality l|m|h|k] [--opaque]`
   - 在断网沙箱里执行，固定 `--silent`，关闭 PyPI 版本检查；
   - 默认输出透明 ProRes 4444，登记为 `manim-<名>`。
3. 工作台 Agent 同样没有这个命令的权限：写好脚本后，在 notes 里写明运行命令，由用户执行。
4. Manim 自带的 `labeled.py` 示例会从 jsdelivr 拉地图数据，不要照抄任何联网示例。

## blender-mcp（可选、交互式）
- 用 `scripts/install/blender-mcp.sh` 安装（commit 69efd711，GPL-3.0）；
- 用 `~/.avs-tools/blender-mcp/bin/blender-gui` 打开带 addon 的 Blender；
- 已按用户决定（2026-12-08）以 user 级注册到 Claude Code，服务名 `blender`；需先在 Blender 侧栏「MCP for Blender」点连接；
- 启动器已关闭遥测；
- 它提供的 `generate_3d`、`generate_image`、`generate_video`、`search_assets`、`import_asset` 等工具依赖云端或在线资产库：**不要在 addon 中开启这些开关**（S8-E3 全部离线）。
- **blender-mcp**：交互式 MCP，只供用户在 Claude Code 中手动使用，已关闭外部资产源和遥测；工作台 Agent 不能使用。
