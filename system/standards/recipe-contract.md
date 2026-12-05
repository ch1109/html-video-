# 可执行创作配方契约（V2.2）

> P0；与 PRD §8、§10、§11 对齐。下列 ID、命令和数据都是拟实现示例，不是已批准配方或实际可用 CLI。

## 1. 资产粒度

五层调用粒度：原子动效 → 功能组件 → 构图 → 连续 Scene → 叙事组合。复用原有 `scenes/`、`visual-language/`，不再设重复库。M1–M4 是既有动效分层；`capabilityKind` 是调用粒度，互不替代。叙事组合仅表达顺序与可选关系，不锁定整条时间线。

## 2. 最小配方包

- `manifest.json`：唯一 ID/版本/状态、适用语义、兼容风格/画幅、参数 Schema、可调布局、时长边界、入口、依赖和输出契约。
- `scene.html`（或兼容的组件入口）：真实可运行，读取 `tokens.css`，以项目帧基准驱动暂停态确定性时间轴。
- `README.md`、`examples/`、`previews/`：正反例、边界测试、动态预览及关联参考。经真实验证才可设 validated，用户批准后可晋升 approved。

### Manifest 示例

```json
{
  "id": "SCN-evidence-to-number",
  "version": "0.1.0",
  "status": "draft",
  "motionLevel": "M4",
  "capabilityKind": "scene",
  "semanticTags": ["evidence", "number", "classification"],
  "compatibleStyles": ["STYLE-001@1.0.0"],
  "aspectRatios": ["9:16"],
  "durationFrames": {"min": 90, "max": 240, "fps": 30},
  "entry": "scene.html",
  "paramsSchema": {
    "type": "object",
    "additionalProperties": false,
    "required": ["documentAssetId", "highlightText", "number"],
    "properties": {
      "documentAssetId": {"type": "string"},
      "highlightText": {"type": "string", "minLength": 1, "maxLength": 24},
      "number": {"type": "integer", "minimum": 1, "maximum": 99},
      "layout": {"type": "string", "enum": ["center", "upper"], "default": "center"}
    }
  },
  "dependencies": [],
  "output": {"sharedElements": ["policy-doc", "highlight-bar", "number"], "timeOrigin": "scene-local", "audioPolicy": "no-implicit-audio"},
  "previewRef": null
}
```

边界数字、版本和样式均为示例，不得直接锁定实际风格。长文字超出已验证范围时先改画面关键词或拆镜，不改口播原义。

## 3. 分镜调用增量示例

以下为原 `storyboard.json` 的一个 Scene（省略完整项目及其他镜头）。引用正式配方时必须已存在真实索引记录并通过状态门禁；此处 ID 为假设示例。

```json
{
  "sceneId": "SC-01",
  "concept": "文件高亮后数字延续为标题",
  "route": "R1",
  "intensity": "high",
  "recipeRef": "SCN-evidence-to-number@1.0.0",
  "params": {"documentAssetId": "AST-policy-01", "highlightText": "五类科技企业", "number": 5, "layout": "upper"},
  "sharedElements": ["policy-doc", "highlight-bar", "number"],
  "transitionIn": "hard-cut",
  "sourceMapping": [{"assetId": "AST-talk-01", "sourceStartFrame": 120, "sourceEndFrameExclusive": 255, "sourceFps": 30, "startFrame": 120, "endFrameExclusive": 255}],
  "shots": [{"shotId": "S001", "scriptText": "重点关注五类科技企业。", "subtitle": "重点关注五类科技企业。", "displayText": "5 类科技企业", "purpose": "突出数字", "visualMethod": "VM-evidence-to-number", "startFrame": 120, "endFrameExclusive": 255, "displayMode": "evidence", "assets": ["AST-policy-01"], "assetEdits": [], "sfxCues": [], "status": "planned"}]
}
```

R2 可以引用多个组件（`componentRefs` 数组）并使用项目装配布局；`recipeRef` 或 `componentRefs` 至少一个必需。R3/R4 若无需配方可以省略，但需要可执行工程、素材引用与对应校验。R4 可复用配方。

## 4. 装配流程与 CLI 逻辑接口

建议 `tools/studio.py assemble --project <id>`；实际语法及引擎映射由 S0/S3 验证并记录 README，不假定现有引擎命令。输入项目清单、分镜、锁定风格、索引。依次校验 ID@version、状态、输入 Schema、兼容性、资源许可、路径、时长及连续关系；将已验证入口复制或引用至项目工程，注入参数与 Token；不可修改共享源文件。项目局部时间 `t = (projectFrame - sceneStartFrame)/fps`，子组件不创建独立真实时钟。

输出统一工具契约（状态、runId、artifacts、issues、metrics、nextAction），附实际依赖与哈希。错误码示例：RECIPE_NOT_FOUND、RECIPE_INCOMPATIBLE、PARAM_INVALID、ASSET_MISSING、LAYOUT_OVERFLOW。缺依赖先恢复；参数问题先合法调整；不兼容则换配方或进入 R3。任何未知外部代码禁止执行。

## 5. 测试与晋升

至少短/长文案、中文/英文、最短/最长支持时长、素材缺失、不同合法布局、共享元素连续性、字体安全区、帧确定性；同输入重复渲染验证可复现性（容差由 S0 记录）。真实样片及日志通过后方可验证；普通项目不自动写共享库。AT-04、05、17、21 为最低门禁。


## V2.2 创作开放性

配方契约服务复用，不约束创作。R1/R2 可调用已有配方；R3/R4 可直接原创或使用替代引擎，非 HTML 以 `implementationRefs` 保存实际输入输出、版本、时间区间与可编辑边界。不得为了复用率拒绝更优设计；跨工具和跨媒介使用项目整数帧、真实源映射及实际动态检查。
