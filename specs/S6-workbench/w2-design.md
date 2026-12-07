# S6-W2 从脚本到首版 — 设计文档（w2-design.md）

> 对应需求：`specs/S6-workbench/w2-requirements.md` ｜ 架构对齐：`tools/studio.py`、`tools/_recipe.py`、`tools/promote.py`、`tools/emit_timing.py`

## 1. 模块边界与依赖方向

```text
CLI 路径（AT-10 独立）:
  tools/studio.py {draft-storyboard, first-cut}
      └── tools/first_cut.py（纯后端引擎，不导入 workbench.py / workbench_api.py）
             ├── get_project_pipeline_status(root, project_id)
             ├── draft_storyboard_from_script(root, project_id, ...)
             │      ├── tools/promote.check_recipe_compatibility（校验样式变量兼容性）
             │      └── tools/_recipe.validate_params（校验填充参数 0 错误）
             └── run_first_cut(root, project_id, ...)
                    ├── tools/tts_preview.make_voice（auto_tts=True 占位配音）
                    ├── tools/align_audio.main（缺失时间戳时对齐，捕获 stdout 保持契约纯净）
                    ├── draft_storyboard_from_script（缺分镜或 auto_draft=True）
                    └── studio.{plan_project, assemble_cmd, preview_project, check_project, render_project}
```

## 2. 核心数据结构与异常契约

### 2.1 `FirstCutError`
- 继承 `Exception`，携带 `.code: str`、`.message: str`、`.status: int = 400`、`.details: Any = None`，并提供 `.to_dict()`。
- 常见错误码：
  - `INVALID_ID` (400)：项目 ID 非法或存在路径穿越风险；
  - `PROJECT_NOT_FOUND` (404)：`projects/<project_id>` 目录不存在；
  - `STORYBOARD_EXISTS` (409)：`plan/storyboard.json` 已有非空 `scenes` 且 `overwrite=False`、`write=True`；
  - `SCRIPT_MISSING` (400)：`speech` 模式缺失有效 `inputs/script.txt`；
  - `RECIPE_PARAM_INVALID` (400)：配方参数无法通过 `_recipe.validate_params`。

### 2.2 7 步流水线状态 `get_project_pipeline_status`
返回结构：
```json
{
  "projectId": "PROJECT-01",
  "status": "created",
  "engine": "hyperframes",
  "timingDriver": "speech",
  "audioPolicy": "required",
  "steps": [
    {"key": "script", "label": "脚本", "state": "done|pending|optional", "detail": "..."},
    {"key": "audio", "label": "配音", "state": "done|pending|optional", "detail": "..."},
    {"key": "align", "label": "对齐", "state": "done|pending|optional", "detail": "..."},
    {"key": "storyboard", "label": "分镜", "state": "done|pending", "detail": "..."},
    {"key": "assemble", "label": "装配", "state": "done|pending", "detail": "..."},
    {"key": "check", "label": "检查", "state": "done|pending|failed", "detail": "..."},
    {"key": "render", "label": "渲染", "state": "done|pending", "detail": "..."}
  ],
  "nextAction": "...",
  "nextLabel": "...",
  "readyForFirstCut": true
}
```
- 音轨解析顺序：`inputs/voice.*`（排除 `voice-tts*`）> `project.audio.voice` / `project.audio.mix` > `inputs/voice-tts.*`。
- 当 `timingDriver != "speech"` 或 `audioPolicy == "none"` 时，`audio` 与 `align` 标记为 `optional`。

## 3. 分镜自动草拟规则（`draft_storyboard_from_script`）

1. **段落切分**：
   - 有 `inputs/script.txt` 时，先按空行/换行分段；若不足 2 段，按句末标点（`。！？!?；;`）拆句并按序合并为 `2..max_scenes` 幕（超出 `max_scenes` 时均匀合并邻近句段）。
   - 非口播模式（`timingDriver != "speech"`）且无脚本时，按 `project.title` 生成 3 幕标准结构（`开篇定调` / `核心展开` / `收束落版`）。
2. **帧区间分配**：
   - 若存在有效 `plan/audio-timestamps.json`：读取 `fps`、`durationSec`/`audioDurationSec`、`tokens`/`words`、`segments`/`sentences`，取覆盖全音频的整数总帧数 `totalFrames`（确保 `>= max(token.endFrameExclusive)`），按各幕字符数权重切分 `[0, end_1), [end_1, end_2), ..., [end_{N-1}, totalFrames)` 连续左闭右开整数帧区间。
   - 若无有效时间戳：每幕按 `max(75, round(chars / 4.5 * fps))` 估算帧数顺次累加。
   - `speech` 模式且时间戳含 `tokens` 时，在每幕区间内选择首个落入该区间的 token 为 Shot 挂载合法 `anchor` 锚点 cue；确保 `emit_timing.py` 校验及 `--rebase` 零漂移。
3. **配方筛选与参数安全回填**：
   - 仅当 `engine == "hyperframes"` 时绑定配方。
   - 遍历 `scenes/*/manifest.json`，先筛选支持当前画幅（`aspectRatios` 包含 `W:H`）的配方：
     - 若项目配置了有效 `styleRef`，调用 `promote.check_recipe_compatibility(root, rid, style_ref)` 过滤含 `STYLE_INCOMPATIBLE_VARS` 的配方（`compatible` 优先于 `adaptable`）；
     - 若无 `styleRef` 但项目存在 `style/tokens.json`（或 `tokensPath`），按同样 CSS 变量提取逻辑过滤缺失必需变量的配方；
     - 若无 `styleRef` 且无本地 `style/tokens.json`，保留全部支持当前画幅的配方。
   - 若传入 `prefer_recipes`，优先排在候选队列前端。
   - 严格将 `recipeRef` 与 `params` 写在 Scene 级；以 `examples/short.json`（或 `manifest.examples.short`）为底座，按 `paramsSchema.properties` 的 `type`、`minLength`、`maxLength`、`enum`、`minItems`/`maxItems` 约束安全写入该幕提炼标题/副注/要点，任一字段不满足长度下限或发生异常时自动回退至 `short.json` 默认值，并调用 `_recipe.validate_params` 验证 0 错误后落盘。

## 4. 一键首版流程与门禁（`run_first_cut`）

- 严格按顺序执行：`[tts_preview] -> [align_audio] -> [draft_storyboard] -> plan -> [assemble] -> preview -> check -> render`。
- 遇以下情况立即阻断（`Result.status = "blocked"` 或 `"fail"`）并中止后续步骤：
  - `PROJECT_MISSING`：项目目录或 `project.json` 不存在；
  - `SCRIPT_MISSING`：`speech` 模式缺失 `inputs/script.txt`；
  - `AUDIO_MISSING`：`speech` 模式缺失音轨且 `auto_tts=False`；
  - `STORYBOARD_EXISTS`：`auto_draft=True` 且分镜已存在但 `overwrite_storyboard=False`；
  - 任一步 `studio.*` / `align_audio` / `tts_preview` 产出 `severity == "blocking"` 问题。
- `stop_after` 支持在 `plan`、`assemble`、`preview`、`check`、`render` 任意阶段安全停机。
