# S6-W2 从脚本到首版 — 需求文档（w2-requirements.md）

> 状态：**定稿（核心引擎与 CLI 已就绪，前端/E2E 待后续波次）** ｜ 前置：`specs/S6-workbench/{requirements,design,tasks}.md`（W1）｜ 规范来源：`PRD.md §9.4`、`§11.4`、`§19（AT-10）`

## 1. 背景与目标

W1 打通了「批注 → Agent 修订 → 对照确认」，W3 打通了「审片 → 五类交付物归档」。然而新建项目后，从「录入脚本文案」到「生成首版可审成片」之间仍需要手工串联对齐、草拟分镜、绑定风格兼容配方、装配、预览、检查与渲染多条命令。

W2 的目标是建设 **AT-10 独立的「从脚本到首版」核心引擎与 CLI 链路**：

1. **7 步流水线状态诊断（W2-A1）**：给定项目，只读汇总 `script → audio → align → storyboard → assemble → check → render` 七个环节的当前状态、缺失项与精确 `nextAction` / `nextLabel` / `readyForFirstCut`。
   - 音频优先级：真实配音 `inputs/voice.*` 优先于占位配音 `inputs/voice-tts.*`。
   - 非口播模式（`timingDriver != "speech"`）或静音策略（`audioPolicy == "none"`）下，`audio` 与 `align` 自动标记为 `optional`。
2. **脚本到分镜自动草拟（W2-A2）**：根据 `inputs/script.txt`（非口播无脚本时按 `project.title` 生成 3 幕标准结构）拆分场景与镜头，计算连续无缺口、无重叠的左闭右开整数帧区间，并按目标画幅与风格兼容性自动匹配配方及填充合规参数。
   - 若存在有效 `plan/audio-timestamps.json`（含 `durationSec`/`audioDurationSec`、`words`/`tokens` 或 `segments`/`sentences`），优先按音频总帧数与各幕字数比例切分帧区间，并为 `speech` 模式自动绑定合法 `anchor` 锚点；否则按 `max(75, round(chars / 4.5 * fps))` 估算。
   - 仅当 `engine == "hyperframes"` 时绑定配方，且 `recipeRef` 与 `params` 严格写在 Scene 级（禁止写在 Shot 级）；以 `examples/short.json` 为底座安全填入提炼文本并经 `tools._recipe.validate_params` 验证 0 错误。
   - 已有非空 `plan/storyboard.json` 时默认阻断覆盖（`STORYBOARD_EXISTS`，409），仅在显式 `overwrite=True` 时允许重写。
3. **一键首版出片编排器（W2-A3）**：提供 `run_first_cut(...)` 顺序驱动「可选 TTS 占位 → 语音对齐 → 分镜草拟 → `plan`（口播默认开启 `rebase`）→ `assemble`（仅 `hyperframes`）→ `preview` → `check` → `render`」，支持 `stop_after` 分段截断（`plan` / `assemble` / `preview` / `check` / `render`）。
   - **门禁清晰失败不绕过**：`speech` 模式无音轨且 `auto_tts=False` 时返回阻断 `Result`（issue code `AUDIO_MISSING`）；任一步出现 `blocking` 问题立即中止并返回精确 `nextAction`。
4. **双轨独立原则（AT-10）**：`tools/first_cut.py` 与 `python tools/studio.py {draft-storyboard, first-cut}` 绝不依赖 `workbench.py`、HTTP 服务或导入 `workbench_api.py`，纯 CLI 即可独立完整执行与验收。
