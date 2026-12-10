# S7 二期 · Remotion TSX 配方 — 需求（p2-requirements.md）

> 状态：**搁置**（2026-12-10，S13 决策 B4，用户授权 Claude 按推荐：冻结工具扩张，等真实任务证明需要再议）；原为草案（2026-12-08）｜ 前置：S7 一期（ADR-010）｜ 规范来源：`specs/S7-engines-toolbox/design.md` §2.4「第二期」

## 0. 背景

S7 一期让 Remotion 成为第三个引擎。现状（2026-12-08 实查）：

- Remotion 项目 `supports.recipes = False`。每一幕都由导演或 Agent 直写 `scenes/SCxx.tsx`，`assemble` 只给新幕补一个「标题文字 + 淡入」的占位组件。
- 14 个现有配方（`scenes/SCN-*`）全部是 HyperFrames 的 HTML/GSAP 实现，Remotion 用不了。
- ADR-010 的双引擎对照里，Claude 判断 Remotion 版的跨幕传递更好（朱红光束扫过档案卡后变成天平横梁），代价是「每条片都要写代码，没有配方可以复用」。**这条判断没有经过用户审看。**

二期目标：让 Remotion 项目也能像 HyperFrames 一样，在分镜里写 `recipeRef + params` 就装配出成片画面；需要定制时仍可直接改 TSX。

## 1. 功能需求

### R1 配方契约共用
1. TSX 配方与现有配方共用 `manifest.json` 契约（`REQUIRED_MANIFEST_KEYS` 不变），`_recipe.validate_params` 原样复用。
2. manifest 新增可选字段 `engine`，取值为 `hyperframes`（缺省，兼容现有 14 个配方）或 `remotion`；`entry` 指向 `Scene.tsx`。
3. 分镜引用配方时，配方的 `engine` 必须与项目引擎一致，否则装配报错（`RECIPE_ENGINE_MISMATCH`），不能静默降级成占位画面。

### R2 装配
1. 分镜里某幕有 `recipeRef` 时，`assemble` 为该幕生成组件：把配方源码复制进项目的 `remotion/src/recipes/<配方ID>@<版本>/`，再生成 `scenes/SCxx.tsx`，传入经过校验的 `params`。
2. 没有 `recipeRef` 的幕保持现状（占位组件，导演或 Agent 直写）。
3. **不覆盖手写代码**：`scenes/SCxx.tsx` 已存在且不是装配生成的，装配不改它，只给提示。
4. 提供「转为手写」操作：把某幕从配方生成改为可自由编辑的副本，之后装配不再管理它（对应 HyperFrames 一侧「改配方参数 vs 改工程代码」的可编辑边界）。

### R3 首批配方（2–3 个，见 Q1）
建议从一期对照片 `PROJECT-S7-RMT-CMP` 已写好的两幕中提炼，参数化后成为配方；可选再加一个三维配方，体现 Remotion 相对 HTML 配方的差异。

### R4 校验与门禁
1. `scripts/validate_recipes.py` 对 `engine: remotion` 的配方：校验清单、`short.json` / `long.json` 两个边界样例，并用临时项目实际执行类型检查、合成参数校验、tokens lint 与抽帧。
2. 同一帧渲染两次必须逐字节一致（确定性）；抽帧不能是空画面。
3. 新配方状态从 `draft` 开始；`validated` 需要通过上面全部校验；`approved` 必须由用户审看后决定。

### R5 工作台与 Agent
1. 工作台分镜编辑器的配方下拉框按项目引擎过滤。
2. Remotion 首版（first_cut）在有匹配配方时优先使用配方，没有才生成占位组件。
3. Agent 修订提示词说明：配方生成的幕要改参数就改分镜 `params`；要改结构先「转为手写」。

## 2. 非目标

- 不把现有 14 个 HTML/GSAP 配方逐个改写成 TSX。
- 不做跨幕转场配方（例如光束从第一幕传到第二幕）。这类跨幕记忆点目前仍由导演直写；是否抽象成转场配方另议。
- 不改变默认引擎（仍是 HyperFrames）。

## 3. 验收

| 编号 | 内容 |
|---|---|
| P2-A1 | 每个首批配方的 short/long 样例通过类型检查、合成参数校验、tokens lint，抽帧非空，同帧两次渲染逐字节一致 |
| P2-A2 | 用同一份脚本与配音（复制 PROJECT-S4-REUSE-1 的输入）新建 Remotion 项目，全部幕用配方装配，走完 plan → assemble → preview → check → render，终检结果与说明齐全 |
| P2-A3 | 单测：引擎不符报错；手写组件不被覆盖；「转为手写」后装配不再接管；参数越界被拦截 |
| P2-A4 | 全量 pytest、`min_regression.py`、`e2e_workbench.mjs`、`validate_recipes.py` 全部通过 |
| P2-A5 | 配方装配片与一期手写片（PROJECT-S7-RMT-CMP）并排对照，结论写进 ADR-010 追补，并注明判断者 |

## 4. 待确认

- **Q1 首批做哪几个配方**：建议从对照片提炼两个：①「档案卡 + 光束扫描」揭示证据；②「天平 / 双值对比」。可选第三个：三维物件展示（@remotion/three）。只做前两个，工作量和风险都小一些。
- **Q2 方向是否成立**：首批配方取材于对照片，而对照片的结论（Remotion 版更好）只是 Claude 的判断。**建议你先看一眼对照图** `projects/PROJECT-S7-RMT-CMP/review/compare-hf-v002-vs-remotion-v001.png`。如果你不认同那个方向，首批配方应换成别的题材。
- **Q3 配方源码复制进项目，还是从仓库直接引用**：建议复制。好处：项目自包含，交付包里的可编辑工程能单独打开；以后配方升级不会悄悄改变旧项目的画面（与 L5 风格只读的原则一致）。代价是同一配方在多个项目里各有一份副本。
