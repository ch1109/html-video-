# S4 效率与复用对照 — 架构与契约设计（design.md）

> 状态：**已确认（2026-12-06）**｜配套实现：`tools/benchmark_s4.py`、`tools/assemble.py`、`scenes/SCN-lightbox-{steps,broll}/`、`workbench/js/projects.js`

---

## 1. 数据契约设计

### 1.1 项目努力账本 `runs/effort-ledger.json`
由生产流程与复核完成后落盘于 `<project>/runs/effort-ledger.json`（只读采集脚本 `benchmark_s4.py` 兼容缺失情况，缺失标 `null` / `"unknown"`）：
```json
{
  "version": 1,
  "cohort": "s4-reuse",
  "creativeMode": "faithful",
  "humanMinutes": {"prep": null, "review": null, "rework": null},
  "modelTokens": "unknown",
  "unrelatedReruns": 0,
  "failedRuns": 0,
  "notes": "可附实测观察摘要或非口播/预览说明",
  "reviewerScore": {
    "weighted": 4.35,
    "minDim": 4.0,
    "dimensions": {
      "styleConsistency": 4.5,
      "scriptExpression": 4.5,
      "compositionCraft": 4.0,
      "motionContinuity": 4.2,
      "avRhythm": 4.2
    }
  },
  "userApproved": false
}
```

### 1.2 同质对照基线账本 `specs/S4-efficiency/baselines.json`
- 记录从仓内 `S2/S3` 真实已导出工程提取的冷启动对照基线（不走 `scenes/` 配方，全部为冷启动编排：`totalRecipeShots = 0`）：
  - `s2-hyperframes-9x16`：`PROJECT-S2-MIG-{1,2,3}`（35–43s 竖屏口播政策短片，渲染墙钟中位数 `16.96s`，累计跑次中位数 `89` 次 / `548,058 ms`，导出次数中位数 `9` 次）；
  - `s3-director-long`：`PROJECT-S3-FULL-OISP`（189s 长篇混装，`v003` `242.65s`，`17` 跑次 / `856,710 ms`）；
  - `s3-director-music-16x9`：`PROJECT-S3-VISUAL-16X9`（20s 16:9 非口播，`v002` `219.54s`，`14` 跑次 / `449,530 ms`）；
- `externalHumanBaseline`：未采集用户人工实测数据时显式维持 `{"status": "unknown"}`。

---

## 2. `tools/benchmark_s4.py` 扩展设计

1. **向后兼容原则**：完全保留既有返回键（`policyNote`, `summary`, `projects`）与既有子字段，保障 `tools/workbench_api.py`（`/api/benchmark`）、`scripts/min_regression.py` 及旧测试零回归。
2. **新增统计逻辑**：
   - 统计 `medianRenderWallSec`（使用 `statistics.median`）与 `maxRenderWallSec`；
   - 按 `cohort`（来自 `effort-ledger.json` 或按项目名自动推断 `s2-coldstart` / `s3-production` / `s4-reuse` / `s4-evolve` / `other`）、`engine`、`aspect` 分组汇总 `byGroup`；
   - 质量前置资格 `qualityQualified` 判定规则：
     - `exportCount > 0` 且 `output.json` 存在且状态不为 `"fail"`（所有必需检查不含 `"fail"`）；
     - 若存在 `effort-ledger.json` 且记录了 `reviewerScore`，要求 `weighted >= 4.0` 且 `minDim >= 3.0`；若未复核（`reviewerScore` 缺失）则标 `null`（不直接算达标）。
   - `compare_against_baselines(data, baselines_path)`：以 `s2-hyperframes-9x16` 作为同引擎（`hyperframes` 9:16 30–45s）客观冷启动对照；仅当 `s4-reuse` 队列内至少 1 条通过 `qualityQualified == True` 时输出客观差值对比，若未达标或尚无合资格样本，明确标 `"unverified-quality-gap"`，绝不输出虚构提效比例。

---

## 3. 多 Scene HyperFrames 参数化装配链路（`tools/assemble.py`）

针对此前多 Scene 配方未能端到端串联渲染的问题，在 `engine != "html-director"` 分支执行项目侧沙盒化装配（共享 `scenes/` 源码保持只读零变更，保障 `AT-17`）：
1. **DOM 与时间轴作用域改写**：将复制进 `composition/compositions/{sc_id}.html` 的 `#sc01` / `data-composition-id="sc01"` / `window.__timelines["sc01"]` / `window.RECIPE_PARAMS.SC01` 替换为实际 `{sc_id}`，并为内部 `scn-*` ID 加上 `{sc_id.lower()}-` 命名空间防止跨幕冲突，同步容器 `data-width` / `data-height` 为项目交付宽高。
2. **本地依赖与纯 Token 字幕装配**：
   - 将仓库 `media/fonts/NotoSansSC-{Regular,Black}.otf` 与 `assets/vendor/gsap-3.15.0.min.js` 复制进 `composition/assets/`（禁连外网）；
   - `composition/index.html` 加载 `tokens.css`、`assets/vendor/gsap-3.15.0.min.js`、`tokens.js`、`timing.js` 及全部 `params/{sc_id}.js`，按时间起止 `[startSec, durSec]` 挂载 `<div data-composition-id="{sc_id}">`、`captions` 字幕轨及 `<audio id="mix" src="assets/mix.wav">`。
   - 为保证 100% 通过 `compile_tokens.lint`，生成的 `index.html` 与默认 `compositions/captions.html` 仅引用 `tokens.css` 中的 `--bg-color`、`--font-sans`、`--caption-*`、`--fs-caption`、`--el-caption-*` 变量，零硬编码色值或字号。
3. **无局部渲染能力如实边界**：HyperFrames 以整片编排导出（`hyperframes render`），局部修订缓存跳过未改场景文件写入并保留 `emit_timing` 与上游音轨/素材，仅触发终版视频重渲。
