---
name: remotion-avs
description: AI Video Studio 中 Remotion 引擎项目（projects/<PID>/remotion/）的编写规范：在编写或修改 remotion/src 下的 TSX 幕组件、字幕、动效时使用。汇总 Remotion 官方方法论（vendor/，v4.0.549）并给出本仓库的覆盖规则。
---

# Remotion 引擎项目编写规范（AI Video Studio）

本 skill 是路由：先读完本文的**本仓库规则**，再按需读 `vendor/` 下的 Remotion 官方方法论（原样收录自 remotion-dev/remotion@v4.0.549 `packages/skills`，见 `SOURCE.md`）。
**本仓库规则与 vendor 文件冲突时，一律以本仓库规则为准。**

## 本仓库规则（硬约束）

1. **命令**：不运行任何 `npx` / `bunx` / `remotion` / `npm` 命令（会被权限拒绝）。打包、检查、预览、渲染一律经
   `.venv/bin/python tools/studio.py {plan|assemble|preview|check|render} --project projects/<PID>`。
   vendor 中「打开 Studio」「npx remotion render」「npx remotion add」等指令**全部不适用**；Studio 由用户在工作台打开。
2. **可用的包只有**：`remotion`（核心，含 `Interactive`、`Track`、`Sequence`、`Series`、`Easing`、`interpolate`、`spring`、
   `Img`、`CanvasImage`、`AnimatedImage`、`HtmlInCanvas`、`Solid`、`Audio`、`OffthreadVideo`、`staticFile`）、`@remotion/fonts`、`react`；
   S8 新增（均精确锁版本）：`@remotion/three`（`ThreeCanvas`）+ `three` + `@react-three/fiber` + `postprocessing`（后期）
   + `three.quarks`（粒子）、`@remotion/lottie`（`Lottie`，动画数据用 `staticFile` 本地 JSON）、
   `@theatre/core`（仅以 `sequence.position = frame / fps` 驱动）。3D 场景的时间只来自 `useCurrentFrame()`，不用 `useFrame`
   的 delta 累加、`THREE.Clock`、`setAnimationLoop`；随机用 `generated/seeded.ts` 的 `mulberry32` / `rngAt`
   （three.quarks 的 `update(delta)` 须按帧号从 0 定步长重放到目标帧，或只用确定性的发射参数）。
   **后期不要用 `@react-three/postprocessing` 的 `<EffectComposer>`**（未安装；实测渲染时每帧只 advance 一次，它异步组装通道
   会错过，输出空画面）。写法：组件内 `useThree()` 取 `gl/scene/camera`，`useMemo` 同步建
   `new EffectComposer(gl)` + `RenderPass` + `EffectPass(camera, new BloomEffect(...))`，`useFrame(() => composer.render(), 1)`
   接管渲染（完整示例见 `tests/fixtures/remotion_three_scene.tsx`）。
   vendor 提到的 `@remotion/media`、`@remotion/effects`、`@remotion/transitions`（`TransitionSeries`）、`@remotion/shapes`、
   `@remotion/paths`、`@remotion/google-fonts` 等**未安装**，不要 import；确有需要写进报告的 notes，由用户决定是否引入。
   音频用核心包的 `<Audio>`（`Video.tsx` 已接好配音，一般不用再加）。
3. **不联网**：素材只用 `staticFile()` 引用 `remotion/public/` 下由 assemble 复制进来的文件；禁止远程 URL（vendor 示例中的
   `https://remotion.media/...` 不可照抄）。字体只用 `generated/fonts.ts` 已加载的 tokens 字体，**禁止 Google Fonts**。
4. **生成物禁止手改**：`remotion/src/generated/`（timing / tokens / fonts / project / scenes）由 `studio.py plan` 与 `assemble` 生成。
   新增或删除幕 → 改 `plan/storyboard.json` 后重跑 plan 与 assemble（会为新幕补占位组件 `scenes/SCxx.tsx`）。
5. **时间以分镜为准**：每幕的起止帧来自 `TIMING.scenes`（storyboard），不要在组件里另写一套幕边界；幕内元素的相对时序
   可以内联写在 JSX 上（`from={0.4 * fps}` 等）。口播节点用 `TIMING.cues` 中的帧值对齐（相对幕起点要减去幕的 from）。
   `Root.tsx` 中 `Main` 的尺寸、帧率、总帧数保持取自 `generated/project.ts`（check 会核对）；可以另外注册调试用 Composition。
6. **确定性**：动效只能由 `useCurrentFrame()` + `interpolate()` / `spring()` / `Easing` 驱动；禁止 `Math.random`、`Date`、
   `setTimeout`、`requestAnimationFrame`、CSS `animation` / `transition`（tokens lint 会阻断）。需要「随机」用固定种子自写伪随机。
7. **风格 tokens**：颜色、字体、字号必须来自项目 tokens。两种写法都能通过 lint：
   - 引用常量：`ROLE.text`、`FONT.sans`、`TOKENS.scale.caption`、`TOKENS.palette.crimson`；
   - **内联字面值**：色板内的 hex（如 `"#DF3628"`）、scale 内的字号（如 `72`）、已批准的字体名（如 `"'Noto Sans SC'"`）。
   需要在 Remotion Studio 里可视化编辑的元素（vendor/remotion-interactivity 要求样式内联、不引用常量）用内联字面值；
   字面值必须逐个取自 `generated/tokens.ts`，不得自创颜色或字号。
8. **审美标准不变**：遵守 `system/standards/director-craft.md`——专属视觉世界、记忆点、用「变化」代替「出现」、
   任意暂停一帧都像海报；占位组件（居中标题 + 淡入）只是起点，必须重写。

## 何时读哪份 vendor 文件

| 任务 | 读 |
|---|---|
| 写幕组件、动效的总原则（`useCurrentFrame` 放在最小组件、优先 `scale`/`translate`/`rotate` 而非 `transform`） | `vendor/remotion-markup/SKILL.md`（只看与上表可用包相符的部分） |
| `interpolate` 关键帧、`Easing.bezier` / `Easing.spring`、`perceptual-scale`、`posterize` | `vendor/remotion-markup/timing.md` |
| `from` / `trimBefore` / `durationInFrames` / `playbackRate` / `loop` 的叠加顺序 | `vendor/remotion-markup/timing-props.md` |
| 多幕结构、`Track` 与共享时间边界的取舍 | `vendor/remotion-markup/sequencing.md`、`multi-scene-video.md`（`TransitionSeries` 不可用） |
| 让元素在 Studio 时间轴里可选中、可编辑（`Interactive.Div`、`Interactive.create`、命名、内联样式） | `vendor/remotion-interactivity/SKILL.md`、`timeline-structure.md` |

vendor 文件中链接到未收录文件（如 effects.md、video-editing.md、remotion-render 等）的内容在本仓库不可用。

## 验证

改完运行 `studio.py check`（tokens lint → tsc 类型检查 → Composition 规格核对），再 `studio.py preview` 看每幕中点帧快照；
渲染后用 `tools/workbench_frames.py` 抽帧逐张看图。技术门禁通过不等于好看。
