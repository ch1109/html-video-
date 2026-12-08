# S7 二期 · Remotion TSX 配方 — 设计（p2-design.md）

> 状态：**草案，待用户确认** ｜ 需求：`p2-requirements.md`

## 1. 配方包结构

```
scenes/SCN-rmt-<名称>/
  manifest.json      现有契约 + "engine": "remotion"，"entry": "Scene.tsx"
  Scene.tsx          默认导出组件：({ params }: { params: P }) => JSX
  README.md          用途、参数说明、可编辑边界
  examples/short.json, long.json
```

- 组件只用**幕内本地时间**：在 `<Sequence>` 里 `useCurrentFrame()` 从 0 起算（与 HTML 配方的 `timeOrigin: "scene-local"` 一致）。幕内节奏全部由 `params`（如 `holdSec`）和 `useVideoConfig().durationInFrames` 推出，不读项目级 `TIMING.cues`。
- 颜色、字体、字号只能取自 `../../generated/tokens`（复制进项目后的相对路径固定，见 §2）。一期手写片里有写死的色值（如 `#0A0D12`），提炼成配方时要改成 tokens 角色。
- 确定性约束与一期相同：禁止 `Math.random`、`Date`、CSS 动画；需要随机用 `generated/seeded.ts`。

## 2. 装配（`tools/engines/remotion.py: assemble`）

对分镜里每一幕：

| 情况 | 行为 |
|---|---|
| 有 `recipeRef` | 解析 `SCN-x@ver` → 校验 `engine == remotion`（否则 `RECIPE_ENGINE_MISMATCH`）→ `validate_params` → 复制配方源码到 `remotion/src/recipes/SCN-x@ver/`（已存在且 sha 一致则跳过；不一致说明被改过，报 `RECIPE_COPY_MODIFIED`）→ 生成 `scenes/SCxx.tsx` |
| 无 `recipeRef` | 保持现状：缺文件才补占位组件 |

生成的 `scenes/SCxx.tsx` 第一行带标记 `// @generated-by-assemble recipe=SCN-x@ver`，内容只有一行导入与参数：

```tsx
// @generated-by-assemble recipe=SCN-rmt-dossier@0.1.0
import Scene from "../recipes/SCN-rmt-dossier@0.1.0/Scene";
const PARAMS = { ... } as const;   // 来自分镜 params，已校验
export default function SC01() { return <Scene params={PARAMS} />; }
```

- **不覆盖手写**：`SCxx.tsx` 存在但没有该标记 → 不改，给 `SCENE_HANDWRITTEN` 提示（warning）。
- **转为手写**（`studio.py eject --project P --scene SC01`）：把配方源码内联进 `scenes/SC01.tsx`、去掉标记，并在分镜该幕写 `"ejected": true`，之后装配不再接管。工作台分镜页加按钮。
- 指纹：`remotion_fingerprint` 已覆盖 `remotion/src/**`，`recipes/` 副本自动计入，不用改。

## 3. 引擎注册表

- `remotion.SPEC.supports["recipes"] = True`。
- `_recipe.load_manifest` 读到缺省 `engine` 时视为 `hyperframes`；HyperFrames 的 `assemble.py` 遇到 `engine: remotion` 的配方报同一个 `RECIPE_ENGINE_MISMATCH`。
- 工作台 `GET /api/recipes` 增加 `engine` 字段；分镜编辑器按项目引擎过滤。

## 4. 校验（`scripts/validate_recipes.py --check-rmt`）

对每个 `engine: remotion` 配方、每个边界样例：

1. 在 `projects/ZZ-RECIPE-CHECK-<随机>/` 建临时 Remotion 项目（Remotion 需要在仓库内才能解析 node_modules），单幕分镜，时长取 `durationFrames.min` / `max`。
2. `assemble` → `check`（tsc、compositions、tokens lint）→ 在幕的 10%、50%、90% 处各抽一帧。
3. 断言：抽帧非空（灰度极差 > 阈值）；50% 处两次抽帧逐字节一致。
4. 结束后删除临时项目。

## 5. 首批配方（按 Q1 建议）

| 配方 | 来源 | 参数（草拟） |
|---|---|---|
| `SCN-rmt-dossier-beam` | PROJECT-S7-RMT-CMP SC01：卷宗落位 → 光束扫过 → 指标钢印砸落 | caseCode、headline、metric、subnote、holdSec、exitDirection |
| `SCN-rmt-balance` | PROJECT-S7-RMT-CMP SC02：天平横梁倾斜、两侧秤盘数值对比 | leftLabel、leftValue、rightLabel、rightValue、verdict、tiltDeg |
| （可选）`SCN-rmt-object-turntable` | 新写：@remotion/three 物件转台 + 标注 | title、callouts[]、spinTurns |

一期的「光束从第一幕延续到第二幕」是跨幕元素，不属于单幕配方（见需求非目标）；拆成配方后两幕各自完整，跨幕传递需要导演在 `Video.tsx` 里另加。

## 6. 测试

- `tests/test_remotion_recipes.py`：引擎不符、参数越界、手写不覆盖、副本被改报错、eject 后不接管（纯文件操作，不渲染）。
- `validate_recipes.py --check-rmt`：真实渲染（每个样例约 20–30 秒），放进 `min_regression.py` 作为新的一项。
- e2e：新建 Remotion 项目 → 分镜选配方 → 装配 → 预览出图。
