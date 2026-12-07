---
name: avs-style-library
description: AI Video Studio 的风格与片型库路由：要为新片选视觉风格/片型（扁平矢量、线稿、等距、3D 渲染、逐帧抖线、拼贴、液态、赛博 HUD、像素、手绘讲解、Kurzgesagt 式科普、2D 角色 3D 世界故事片、产品宣传片镜头卡、发布会动效片等），或要参考某种风格的提示词与实现源码时使用。汇总 mg-styles-15、claude-animation-skills、huashu-art-motion、anidoodle、claude-animated-shorts、sweety-handdraw-video、video-shotcraft、cinetic（third_party/skills，原样收录）。
---

# 风格与片型库（路由）

**先读 `third_party/skills/RULES.md`**（尤其是 §4 引擎映射、§6 风格与审美）。这里的风格是**候选与参考**：
- 用于新片时先写进项目的导演方案；
- 要沉淀为平台风格，须走 S1 风格学习流程，并经用户批准。

## 怎么选

| 想要 | 先看（路径相对 `third_party/skills/`） | 实现落点 |
|---|---|---|
| 15 种 MG 风格各一支 10 秒片：扁平矢量、线稿、等距 2.5D、3D 渲染、逐帧抖线、拼贴、液态、形变、包豪斯、合成波、极光玻璃、花字综艺、贴纸讲解、像素、HUD | `mg-styles-15/README.zh-CN.md` 总表 → `prompts/<编号>.md`（风格说明与完整提示词）→ `demos/<编号>/index.html`（`renderAt(t)` 源码）、`audio.py`（本地合成音效） | html-director（`seekTo` 包装 `renderAt`）；04-3d-render 的 Blender 部分见 `avs-3d` |
| 短视频单镜片型：爆炸图、极简线树、增长曲线、太空科普、低多边形、地图路线、方块建造、极简线稿、火柴人讲解、3D「what if」 | `claude-animation-skills/skills/<片型>/SKILL.md` + `template.html` | **hyperframes**（模板用 `window.__timelines`，与本平台约定相同）；stick-figure 的 ElevenLabs 配音不适用 |
| 艺术动画：35 种艺术风格、9 种解说动画语法、长卷穿越、口播驱动艺术短片（中文文档） | `huashu-art-motion/SKILL.md`（按「开阔档」读）→ `references/09-视频动画语法.md`、`references/风格配方/INDEX.md`、`references/镜头语言.md`、`references/色板.md`；实现库 `scripts/engine/lib/*.js` | html-director（复制所需 lib，`seekTo` 驱动）；镜头表思路可用于 `plan/storyboard.json` |
| 32 种代码绘画风格、讲解片、循环动画、3D 动效、品牌片，以及成熟的确定性与门禁方法 | `anidoodle/skills/anidoodle/SKILL.md` → `references/styles/INDEX.md`、`references/workflows/<类型>.md`、`references/motion-grammar.md`、`references/determinism-and-contract.md` | remotion（`engine/src/canvas-core` 与 DOM 无关，可复制进 `remotion/src/vendor/anidoodle/`，在 `<canvas>` 中按帧绘制）或 html-director |
| 2D 扁平角色 + 3D 彩绘世界的故事短片 | `claude-animated-shorts/SKILL.md`、`references/STYLE_BIBLE.md`、`references/reports/*.md`（角色、光照、景深、调色、描边、材质、运动） | remotion（`templates/bridge/*.ts` 需要 three；@remotion/three 可用后才能直接用）；`templates/audio/` 本地合成音乐 |
| 手绘讲解 / 白板动画：逐笔描线、按笔顺手写 | `sweety-handdraw-video/skills/sweety-handdraw-video/SKILL.md` → `references/style-and-drawing.md`、`motion-catalog.md`、`subtitle-design.md`、`story-design.md` | html-director；云端配音和生图不适用，汉字笔顺数据未收录 |
| 产品/网页宣传片：124 张镜头配方卡（运镜、数据、文字、UI 入场、转场、特效）、桥段模板、节拍对齐 | `video-shotcraft/SKILL.md`（「何时读哪个文件」）→ `references/shots/<类>/<卡>.md` 的 frontmatter → 选中卡全文 → `gallery/source/<卡>.md`；全片骨架 `references/sequences/`；审片 `references/aesthetic-rules.md`、`final-review.md` | remotion（组件只能用已安装的包）；思路也可迁移到 hyperframes |
| 发布会级产品动效片：故事五行、概念菜单、设计手法库、世界（色、字、光） | `cinetic/skills/cinetic/SKILL.md`（「The default path」「Hard rules」）→ `references/film-grammar.md`、`worlds.md`、`library.md`、`motion/*.md`、`taste.md` | remotion；`kit/scripts` 中的素材下载和 logo 抓取不执行 |

## 用法要点
1. 先按本平台流程确定脚本、口播与分镜，再从上表挑 1 种风格（全片只用一种画风），并在导演方案里写明出处（`仓库/路径`）。
2. 读 vendor 提示词时，只取**视觉世界、运动语法、节奏**。其中的品牌名、产品文案、示例数据都要换成本片内容。
3. 抄实现代码时：
   - 保留许可头，并注明来源 commit；
   - `Math.random` 换成种子随机；
   - 颜色和字体换成 tokens；
   - 远程资源换成项目本地素材。
4. 一种风格用在多部片子以后，可以向用户提议把它沉淀为平台配方或风格；不得自行写入风格库。
