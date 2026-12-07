# S6-W4 日常管理与跨项目可观测性账本 — 设计文档（w4-design.md）

> 对应需求：`specs/S6-workbench/w4-requirements.md` ｜ 架构对齐：`tools/workbench_api.py`、`tools/workbench_agent.py`、`tools/workbench_jobs.py`、`tools/workbench_feedback.py`

## 1. 模块边界与异常契约

`tools/workbench_ledger.py` 为独立纯标准库（可复用 `tools/workbench_feedback.py` 进行批注读取与项目锁互斥）后端模块，**不直接导入 `tools/workbench_api.py`**，由上层 `workbench_api.py` 后续按需路由接入：

```
上层调用方（workbench_api / CLI / pytest）
  └── tools/workbench_ledger.py
        ├── LedgerError(code, message, status=400, details=None)
        ├── clone_project(root, source_id, payload)
        ├── update_project_meta(root, project_id, patch)
        └── collect_studio_ledger(root, job_manager=None)
```

- 项目 ID 校验规则：`^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$`（仅允许字母、数字、`-`、`_`，且禁止 `..`、`/`、`.` 开头），不合法一律抛出 `LedgerError("INVALID_ID", ..., 400)`。
- 路径安全解析：基于 `(root / "projects").resolve()` 解析目标项目路径并校验 `is_relative_to`，阻断路径穿越与符号链接逃逸。

---

## 2. 项目克隆接口：`clone_project(root, source_id, payload)`

- **入参**：
  - `source_id: str`
  - `payload: dict[str, Any]`：`{"newProjectId": str, "title"?: str, "includeAssets"?: bool (默认 True)}`
- **校验与错误码**：
  - `source_id` / `newProjectId` 非法 → `LedgerError("INVALID_ID", ..., 400)`
  - 源项目目录不存在 → `LedgerError("PROJECT_NOT_FOUND", ..., 404)`
  - 源项目缺少合法 `project.json` → `LedgerError("UNSUPPORTED_PROJECT", ..., 400)`
  - 目标项目目录已存在 → `LedgerError("PROJECT_EXISTS", ..., 409)`
- **目录白名单与过滤规则**：
  - 仅允许拷贝：`inputs/`、`plan/`、`style/`（若存在）、`assets/`（仅当 `includeAssets=True`）。
  - 递归拷贝时严格跳过任意 `.` 开头隐藏文件/目录以及任何符号链接（含悬空符号链接）。
  - 绝不拷贝：`exports/`、`review/`、`deliverables/`、`runs/`、`checks/`、`previews/`、`composition/`。
  - 确保创建空目录：`checks/`、`exports/`、`previews/`、`runs/`（以及未拷贝时的 `inputs/`、`plan/`、`assets/`）。
  - 若 `includeAssets=False` 或拷贝后不存在 `assets/assets.json`，写入 `{"assets": []}`。
- **`project.json` 清洗规则**：
  - 基于源 `project.json` 浅拷贝后覆写：`projectId = newProjectId`、`title = payload.get("title").strip() or f"{src_title}（副本）"`、`status = "planned"`（若目标 `plan/storyboard.json` 存在）否则 `"created"`、`exports = []`、`clonedFrom = source_id`、`createdAt` 与 `updatedAt` 更新为当前 ISO-8601 秒级时间戳。
  - 移除历史生命周期残留字段：`approval`、`archived`、`archivedAt`、`statusHistory`。
- **返回**：`{"ok": True, "projectId": new_pid, "clonedFrom": source_id, "project": new_cfg}`。

---

## 3. 元数据更新接口：`update_project_meta(root, project_id, patch)`

- **校验与拦截**：
  - `project_id` 非法 → `400 INVALID_ID`；目录不存在 → `404 PROJECT_NOT_FOUND`；无有效 `project.json` → `400 UNSUPPORTED_PROJECT`。
  - 禁止字段拦截：凡 `patch` 含白名单 `{title, archived, tags, notes}` 之外的任意字段（如 `status`、`exports`、`projectId`、`approval`、`engine`、`delivery`、`permissions` 等），立即抛出 `LedgerError("FIELD_FORBIDDEN", ..., 400)`，不修改任何文件。
- **白名单字段约束**：
  - `title`：字符串，去除首尾空白后长度须在 `1..120` 之间。
  - `archived`：严格 `isinstance(val, bool)`；为 `True` 时设置 `archived = True` 与 `archivedAt = now_iso`；为 `False` 时设置 `archived = False` 并移除 `archivedAt`。
  - `tags`：字符串数组；每项去除空白后须在 `1..32` 字符之间；按首次出现顺序去重后最多保留 `12` 项（超出 12 项抛 `400 INVALID_PARAM`）。
  - `notes`：字符串，长度 `<= 500` 字符。
- **原子落盘**：在项目锁内更新 `updatedAt` 为当前 ISO 时间戳，经 `.tmp` + `os.replace` 原子写回 `project.json`，返回 `{"ok": True, "projectId": pid, "project": cfg}`。

---

## 4. 跨项目账本聚合：`collect_studio_ledger(root, job_manager=None)`

扫描 `root / "projects"` 下所有非隐藏、非符号链接且含有效 `project.json` 的目录，返回结构如下：

```json
{
  "summary": {
    "totalProjects": 0,
    "activeProjects": 0,
    "archivedProjects": 0,
    "approvedProjects": 0,
    "byStatus": {},
    "totalExports": 0,
    "totalDeliverables": 0,
    "totalRevisions": 0,
    "totalCostUsd": 0.0,
    "unknownCostRevisions": 0,
    "totalWallSec": 0.0,
    "openFeedbackCount": 0,
    "fixedFeedbackCount": 0,
    "jobsTotal": 0,
    "jobsSucceeded": 0,
    "jobsFailed": 0,
    "jobsRunning": 0,
    "jobSuccessRate": null
  },
  "projects": [
    {
      "projectId": "...",
      "title": "...",
      "status": "...",
      "engine": "...",
      "archived": false,
      "archivedAt": null,
      "tags": [],
      "notes": "",
      "clonedFrom": null,
      "createdAt": "...",
      "updatedAt": "...",
      "exportCount": 0,
      "deliverableCount": 0,
      "revisionCount": 0,
      "costUsd": 0.0,
      "unknownCostRevisions": 0,
      "wallSec": 0.0,
      "openFeedbackCount": 0,
      "fixedFeedbackCount": 0,
      "verifiedFeedbackCount": 0,
      "hasEffortLedger": false,
      "cohort": null,
      "reviewerScoreWeighted": null,
      "reviewerScoreMinDim": null,
      "userApproved": null
    }
  ],
  "recentRevisions": [
    {
      "projectId": "...",
      "projectTitle": "...",
      "revisionId": "REV-001",
      "status": "done",
      "model": "...",
      "startedAt": "...",
      "finishedAt": "...",
      "fromVersion": "v001",
      "toVersion": "v002",
      "costUsd": 0.42,
      "wallSec": 12.5,
      "feedbackCount": 2
    }
  ]
}
```

### 聚合口径细节

1. **修订记录去重与成本统计**：优先读取 `review/revisions/REV-*.json`（忽略 `*.agent.json`），再补充仅存在于 `runs/effort-ledger.json` 的 `agentRevisions` 条目（按 `revisionId` 去重）。`costUsd` 为非负数值（排除 `bool`）时累加，否则 `unknownCostRevisions += 1` 且 `recentRevisions` 中该条 `costUsd` 保留 `"unknown"`。
2. **近期修订列表**：`recentRevisions` 按 `startedAt` 字符串倒序排列（同时间戳按 `projectId`、`revisionId` 倒序），最多返回 20 条。
3. **交付物与批注**：
   - `deliverableCount`：统计 `deliverables/*/` 下存在非空合法 JSON 对象 `delivery-manifest.json` 的子目录数。
   - `openFeedbackCount`：统计 `review/feedback.json` 中 `status` 为 `open` 或 `reopened` 的条目数；`fixedFeedbackCount` 统计 `fixed`；`verifiedFeedbackCount` 统计 `verified`（兼容历史 `resolved`）。
4. **任务成功率**：若传入 `job_manager` 且具备 `list_jobs()` 方法，读取任务列表：
   - `jobsTotal`：总任务数；
   - `jobsSucceeded`：`status` 为 `"done"` 或 `"done-with-warnings"`；
   - `jobsFailed`：`status` 为 `"failed"`、`"needs-attention"`、`"cancelled"` 或 `"interrupted"`；
   - `jobsRunning`：`status` 为 `"running"`；
   - `jobSuccessRate`：`jobsTotal == 0` 时为 `None`，否则 `round(jobsSucceeded / jobsTotal * 100, 1)`。
