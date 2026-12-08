---
name: avs-motion-craft
description: AI Video Studio 的动效与审美打磨路由：给 MG/动效片/HTML 视频设计或修动效节奏、缓动、编排、转场、版式与字体，或在审片前做「去 AI 味」自检时使用。汇总 motionmaxxing、LottieFiles motion-design、rossark 有机动效、sakuga 冲击特效、impeccable/hallmark/unslop 版式审美（third_party/skills，原样收录）。
---

# 动效与审美打磨（路由）

**先读 `third_party/skills/RULES.md`（硬约束，与 vendor 冲突时以它为准）**，再按下表只读需要的文件。
本平台审美总纲仍是 `system/standards/director-craft.md`；下列 vendor 是补充的工艺细节。

## 何时读哪份

| 任务 | 读（路径相对 `third_party/skills/`） |
|---|---|
| 判断一条片「像不像 AI 做的」：禁用清单（角标、计数器、PPT 版式、口号文案、卡片悬空…）、12 条工艺律、5 道门槛 | `motionmaxxing/SKILL.md`（「Never ship」「Craft laws」「Gates」三节）；细则 `motionmaxxing/references/slop.md`、`judgment.md` |
| 入场/出场的帧数与缓动（落地减速、离场加速、从超尺寸落定、每片最多一次弹簧） | `motionmaxxing/references/motion.md`；对照表 `motion-design-skill/skills/motion-design/reference/timing-easing-tables.md` |
| 镜头间交接（上一镜末帧 = 下一镜首帧、动中切） | `motionmaxxing/references/transitions.md`；`motion-design-skill/skills/motion-design/director/choreography.md` |
| 字的节奏（整词 2–12 帧间隔）、字体与版式 | `motionmaxxing/references/type.md`、`layout.md` |
| 动效原则体系（迪士尼十二法则、情绪映射、动效性格、多元素编排） | `motion-design-skill/skills/motion-design/SKILL.md` → `director/*.md`、`patterns/*.md`；自检 `reference/quality-checklist.md` |
| 角色/生物/布料/火/水/机械等「活着」的细微运动（呼吸、眨眼、惯性、跟随） | `rossark-motion-skill/SKILL.md`、`MOTION.md`（模板是 SwiftUI/RN，只取原理与参数） |
| 动漫式冲击：挤压回弹、手绘烟、爆裂、斩击、拟声字 | `sakuga-vfx/skills/sakuga-vfx/SKILL.md`、`core.js`（原为点击触发的 UI，用于视频须改为时间驱动，见 RULES §5） |
| 画面版式/排版/配色的审美打磨（HTML 视频每一帧当海报看） | `impeccable/skills/impeccable/SKILL.md` → `reference/typeset.md`、`layout.md`、`colorize.md`、`bolder.md`、`animate.md`、`critique.md` |
| 反模板审美、字体选择、版式宏结构 | `hallmark/skills/hallmark/SKILL.md` → `references/fonts.md`、`layout.md`、`craft.md`、`gates.md` |
| 去 AI 味清单、中文排版 | `unslop/skills/unslop/SKILL.md` → `references/signs.md`、`references/cjk.md`、`references/effects.md` |

## 本平台的落地方式

- 规则落到**项目代码**里，而不是另起工程：
  - hyperframes 写在 composition 与配方参数里；
  - html-director 写在 `output_video.html`；
  - remotion 写在 `remotion/src/scenes`。
- vendor 门槛（如 motionmaxxing G0–G5）中，本平台已有等价检查的部分用本平台的：
  - `studio.py check`：时长、空帧、音频；
  - 输出终检；
  - 审片。
  
  其余部分（G1 证据可读、G4 每帧一个主体、G5 无页面装饰）在审片时**看图判断**，并写明「目测」。
- 凡 vendor 要求「用某字体、某色」的地方，一律换成项目 tokens 中的对应角色。
- impeccable、hallmark、unslop 原本面向网页/App 界面。用于视频时只取版式、字体、配色、层级的判断，交互、状态、响应式等章节不适用。它们也可用于**工作台前端**（`workbench/`）的界面改进。

## EffectCraft（AE 式合成器，S8-J4d，本机离线）
用于做 AE 式的图层合成镜头：文字动画、形状层、遮罩与轨道遮罩、粒子、辉光等。EffectCraft 共 308 个效果，并支持 3D 摄像机和灯光。产物是带透明通道的素材，交给三个引擎中的任一个合成。
1. **写脚本**：在项目内写 After Effects 风格的 ExtendScript，例如 `projects/<PID>/assets/effectcraft/<名>.jsx`，示例见 `tests/fixtures/effectcraft_title.jsx`。
   - 合成名用 `Main`；结尾必须 `app.project.save(new File(AVS_OUT))`，`AVS_OUT` 由封装注入；
   - 字体用仓库 OFL 字体名（`NotoSansSC-Black`、`NotoSansSC-Regular`），由封装通过 `EFFECTCRAFT_FONT_DIRS` 提供，不用系统字体；
   - 颜色取 tokens 的 hex，换算到 0–1；
   - 动画只用关键帧或表达式（`time`），不用随机数。如果一定要用 `wiggle`，必须固定 `seedRandom`。
2. **运行**：`.venv/bin/python tools/effectcraft_render.py --project projects/<PID> --script assets/effectcraft/<名>.jsx --name <名> [--format prores|webm] [--opaque]`
   - 在断网沙箱里执行；默认输出 ProRes 4444 带透明，登记为 `effectcraft-<名>`；
   - 同时保留可再编辑的 `.ecproj`，用户可以用 EffectCraft 桌面版打开。桌面版没有编译，需要时用户自行安装。
3. **权限**：工作台 Agent 没有这个命令的权限。写好脚本后，在 notes 里写明运行命令，由用户执行或在工具箱页发起。
4. **禁止**：`Socket`、`system.callSystem`、文件写入类 API，以及 `effectcraft-cli mcp`。
