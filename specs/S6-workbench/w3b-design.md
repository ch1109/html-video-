# S6-W3b 审片与交付决策 · 补完 — 设计（w3b-design.md）

> 状态：**已确认**（2026-12-08） ｜ 需求：`w3b-requirements.md`

## 1. 模块划分

| 模块 | 改动 | 说明 |
|---|---|---|
| `tools/qc_explain.py`（新增） | 纯函数 `explain(proj_dir) -> dict` 加 CLI | 质检结论、中文解释、跳帧位置、过期判断。只读文件，工作台和交付说明共用（AT-10） |
| `tools/export_srt.py`（新增） | `build_srt(proj_dir, export) -> Result` 加 CLI | 复用 `emit_timing.build_timing` 的字幕分组；检查指纹一致后才写文件 |
| `tools/deliver.py` | 修 R3；调用 SRT 生成；放入封面；交付说明补充质检结论 | |
| `tools/workbench_frames.py` | 新增 `grab_cover(root, project, version, frame)` | 复用已有的版本定位与路径限定逻辑，输出原尺寸 PNG 到 `review/covers/` |
| `tools/workbench_api.py` 与 `workbench.py` | `get_project_detail.qc`；`approve_project` 加版本与 sha 校验；`POST /api/projects/<id>/cover` | |
| `workbench/js/review.js`、`styles.css` | 质检页重写为「结论 + 待处理项 + 折叠的通过项」；批准弹窗；「设为封面」按钮与快捷键 C；交付页显示封面 | |

## 2. `qc_explain` 输出

```json
{
  "verdict": "pass | review | blocked",
  "headline": "需要你看 2 处",
  "version": "v002",
  "stale": [{"report": "output.json", "reason": "报告对应 sha256 86e6…，当前最新 v003 为 1a2b…"}],
  "items": [
    {"report": "output.json", "name": "blank-run", "state": "needs-review",
     "title": "画面空帧", "text": "片头 00:00.00–00:00.63、切幕 00:03.53–00:04.77 画面几乎为空",
     "jumps": [{"frame": 0, "endFrame": 18}, {"frame": 106, "endFrame": 142}],
     "hint": null, "raw": "..."}
  ],
  "passedCount": 21
}
```

- **结论**：
  - 有 `fail`、过期或缺少终检报告 → `blocked`；
  - 否则有 `needs-review` → `review`；
  - 否则 `pass`。
  - `not-applicable` 和 `not-tested` 不计入结论，在通过项里单独标注「未测」，不能冒充通过。
- **过期判断**：沿用 `project_state._gate` 的指纹比较逻辑，提为共用函数后两处一起调用，避免各写一套。终检用 `metrics.sha256` 对比最新导出记录。
- **词典**：覆盖现有检查名（`check_output` 11 个、`hf_check` 9 个、tokens lint 7 个、Remotion 检查 2 个，另含 Tokens 证据校验 2 个；实施时实查为 31 个），每项包含中文名、一句话含义，以及数值的格式化函数。不认识的名字原样输出。
- **跳帧**：
  - `blank-run`、`static-run` 用帧区间；
  - `first-frame` 用第 0 帧；
  - `silence` 和 `edge-silence` 用秒换算成帧。
  - 前端通过已有的 `seekBoth` 定位；对照模式下先切回单片。

## 3. 批准校验（`approve_project`）

请求体新增 `version` 与 `acknowledged: [检查名…]`。服务端依次检查：

1. 项目状态为 `awaiting_review`（已有）；
2. `version` 等于最新导出版本，否则返回 `APPROVE_NOT_LATEST`；
3. 成片文件的 sha256 等于导出记录，否则返回 `APPROVE_VIDEO_MISMATCH`；
4. `qc_explain` 没有过期项，否则返回 `APPROVE_STALE_CHECK`；
5. 每个 `needs-review` 项都在 `acknowledged` 中，否则返回 `APPROVE_NOT_ACKNOWLEDGED`；
6. 写入 `approval = {approvedBy, approvedAt, version, sha256, outputCheck, acknowledged, via:"workbench", note?}`，并把该版本的 `reviewStatus` 改为 `approved`；
7. 调用 `project_state.advance` 推进到 `approved`。失败时回滚，已有逻辑保持不变。

前端在批准弹窗中列出需复核项（中文），附「以上各项我已看过」勾选框；未勾选时提交按钮不可用。

## 4. 交付取片（R3）

```
target = approval.version（正式）或 exports[-1].version（草案或旧记录）
exp    = exports 中 version == target 的那条
file   = proj_dir / exp["path"]；必须在项目目录内并且存在
sha    = file_sha256(file) == exp["sha256"]，否则 blocked DELIVERY_VIDEO_MISMATCH
```

旧批准记录没有 `version` 时，加一条 `approval_version` 检查（`needs-review`），并写入交付说明。

## 5. SRT（R4）

- 字幕来源：`build_timing(storyboard, timestamps, max_chars=storyboard.captionMaxChars)["captions"]`。参数取法与 `emit_timing` 主流程相同，实现时以 `emit_timing.main` 的实际调用为准，保证与 `timing.js` 一致。
- 一致性：`exp["compositionFingerprint"] == composition_fingerprint(proj/"composition")`。不一致时返回 `skipped`，原因写入交付说明。
- 时间：`startFrame / fps` 到 `endFrameExclusive / fps`，毫秒四舍五入；序号从 1 开始；UTF-8 无 BOM。
- 单测：用 `timing.js` 解析出的字幕与 SRT 逐条比较，验证文本和帧边界都一致。

## 6. 封面（R5）

- `grab_cover`：按 `resolve_export` 找到指定版本，用 `select=eq(n\,F)` 精确抽取第 F 帧，保持原尺寸，写入 `review/covers/<ver>-f<F>.png`。同时写 `review/cover.json`，最近一次设置的为当前封面，历史图片保留。
- 前端：按钮和 `C` 键取当前播放器所在帧和当前所选版本；对照模式下取右侧（新版）。
- 交付：封面版本与交付版本一致时复制为 `01-video/cover.png`，否则在交付说明中写「封面来自 vX，与交付版本 vY 不同，未放入」。

## 7. 测试

- `tests/test_qc_explain.py`：三种结论；过期识别；词典覆盖全部现有检查名（直接扫描 fixtures 和现有项目的报告名，防止以后漏词）；跳帧换算正确；未知检查名照样输出。
- `tests/test_workbench.py`：批准的 5 种 409 和成功路径的字段。
- `tests/test_deliver.py`：交付取批准的那一版；sha 不符时阻断；不再按文件名兜底；SRT 和封面的放入与跳过。
- `tests/test_export_srt.py`：与 timing 一致；指纹不一致时拒绝；不适用的情况。
- `tests/e2e_workbench.mjs`：补充「质检跳帧 → 设封面 → 勾选知情后批准 → 交付包含 cover.png 与 SRT」。
