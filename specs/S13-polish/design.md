# S13 打磨阶段 P1：清账与减负 — 设计（design.md）

> 状态：**草案，随 requirements.md 一起待确认** ｜ 需求：`requirements.md` ｜ 任务：`tasks.md`

## 1. 决策清单（R1）

- 用户确认后，把 requirements 附录 A 另存为 `specs/S13-polish/decisions.md`，每项加两列：「结论」和「决定者」。决定者只有三种写法：
  - `用户`；
  - `用户授权 Claude 按推荐`；
  - `用户跳过`（只用于 A 类）。
- 结论落地：

  | 结论 | 落到哪里 |
  |---|---|
  | B1、B5、B6、B10 | 只写进 PROJECT.md「待办」段，不改代码 |
  | B2（颜色标记） | 单独提交。改 `tools/export_html_video.mjs` 普通 MP4 的编码参数，复用透明母版已有的写法（`tools/alpha.py::ENCODE_709`，导出器 L229–233 的 alpha 分支）：`scale=out_color_matrix=bt709` + `setparams` 写 bt709 / iec61966-2-1 / bt709。补测试：ffprobe 读到颜色标记；同一帧与 Chrome 截图相比 ΔE 下降。ADR-015 §7 写更正。**只影响新渲染** |
  | B3、B4、B7、B8、B12 | 在对应 ADR 或 spec 状态头加一行「2026-12-xx 决定：…（决定者）」 |
  | B9、B11、B13 | 并入 R2 归档 |
  | A 类 | 用户看完后，按反馈各自处理：批注走现有修订流程；打分写进任务单 `notes` 和 `specs/S11-agent-workbench/evidence/t3-first-task.md` 的「用户本人打分」。跳过就照实记「用户跳过」 |

## 2. 项目归档（R2）

### 2.1 有 `project.json` 的项目（26 个）
- 逐个调用操作 `project.update_meta`：`{"projectId", "archived": true, "notes": "<原 notes>；S13 归档：<阶段> 样片，2026-12-xx"}`。
- 用一次性脚本经 `tools/ops.py` 调用，不手改 JSON。脚本放在 scratchpad，不入库；入库的是结果和 ops 日志。
- 标杆项目只追加 `tags: [..., "标杆"]`，保留原有标签。
- 已批准项目可以改 `archived/tags/notes`：`update_project_meta` 只对 `engine` 加锁，不碰 `status/approval/exports`。工程指纹只读 `delivery.alpha`（`tools/_fingerprint.py::alpha_salt`），所以检查和批准都不会失效。

### 2.2 没有 `project.json` 的导演手工项目（CRS、M1、M2、M3）
- 新增旁挂文件 `projects/<id>/workbench-meta.json`，只允许 `title/archived/archivedAt/tags/notes` 五个键。
- `tools/workbench_api.py::_infer_director_meta`：推断完后，用旁挂文件里这五个键覆盖结果。其余推断逻辑不变。
- `tools/workbench_ledger.py::update_project_meta`：
  - `project.json` 缺失，且目录里有 `output_video.html`（与 `_infer_director_meta` 的适用条件一致）时，改为读写旁挂文件。
  - 补丁里含 `engine/alpha/previewBackground` 时，仍返回 `UNSUPPORTED_PROJECT`：这些项目没有引擎配置可改。
  - 沿用 `project_lock` 和原子写。
- 安全性：
  - 旁挂文件在项目根目录。`_director_fingerprint` 只看 `output_video.html`、`STYLE_PACK.md`、`tokens.css`、`assets/`、`composition/`，所以指纹不变。
  - `list_projects` 先判断 `project.json` 是否存在，有 `project.json` 的项目不受影响。
  - `studio.overview` 账本（`workbench_ledger.py` 约 L466）本来就跳过没有 `project.json` 的项目，统计口径不变。
- 不改动：`brief.py` 仍从所有项目（包括已归档的）汇总用户批注里的审美偏好。用户说过的话不能因为归档而丢失。

### 2.3 前端
- 不改。默认筛选 `active` 已排除归档项目，「已归档」页签和数量统计已存在（`workbench/js/projects.js` L57、L408–442）。
- 只核对一件事：手工导演项目归档后，在「已归档」页签里能看到，并且能取消归档。

## 3. 当前状态一页纸（R3）

- `tasks/todo.md` 改写为 S13 看板，四段：当前阶段 / 下一步 / 待用户 / 已知局限。原内容用 `git mv` 移到 `tasks/archive/todo-S4-S6.md`，再新建 `todo.md`。
- PRD：在文档属性表之后插入「当前状态（2026-12-10）」节，≤ 30 行，内容来自 README 的已实测能力表和 ADR-015 的局限。正文一字不改。
- README：标题下加「从这里开始」三行：
  - 启动工作台：`.venv/bin/python tools/workbench.py`；
  - 下任务：在 Claude Code 或 Codex 里直接说，或在工作台填任务单；
  - 审片：工作台 → 任务 → 审片页。
- 根目录外的 `视频创作系统/tasks/todo.md`、`lessons.md` 不在仓库内，不动。

## 4. 风险

| 风险 | 对策 |
|---|---|
| 测试断言项目列表数量或 `archived` 值 | 实施前 `grep archived tests/`，并跑全量 pytest |
| 归档误伤还在用的项目 | 名单只含附录 B。A 类相关的 3 个项目等用户回复后再处理；归档随时可撤销 |
| 旁挂文件被当作素材或交付物收集 | 实施时 grep 项目根目录 `*.json` 的通配读取（`deliver.py`、`_collect_exports`、`sync_registry.py`）并补测试 |
