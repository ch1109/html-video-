# S11 Agent 工作台 — 设计（design.md）

> 状态：**已确认（2026-12-08，Q1–Q5 按建议；Q4 素材信息与 Q5 真实任务待用户提供）**（见 `requirements.md` §4）

## 1. 任务单

**文件**：`tasks/TASK-YYYYMMDD-NN.json`。用户确认 Q1 前，这个位置只是建议。

```json
{
  "id": "TASK-20261209-01", "title": "…", "createdBy": "user|agent", "source": "workbench|chat",
  "brief": "脚本或需求原文", "purpose": "抖音口播 / 发布会开场 / …",
  "delivery": {"aspect": "9:16", "targetSec": 30},
  "style": {"styleRef": "STYLE-002@1.0.0"} | {"reference": "inbox/TASK-…/ref.mp4"} | null,
  "materials": ["inbox/TASK-…/a.png", "AST-…"], "voice": "user-audio|placeholder|none",
  "dueAt": null, "notes": "",
  "status": "queued|in_progress|delivered|accepted|rejected|cancelled",
  "projectId": null, "deliveredVersion": null,
  "history": [{"at": "…", "by": "user|agent", "to": "…", "note": "…"}],
  "metrics": {"claimedAt": null, "deliveredAt": null, "rounds": 0}
}
```

**状态机**：沿用批注状态机的写法（`workbench_feedback.transition`）。

| 谁 | 能做的转换 |
|---|---|
| Agent | queued → in_progress → delivered；退回修改后再次 in_progress |
| 用户 | delivered → accepted / rejected（rejected 须附说明）；任意状态 → cancelled |

**操作**（注册进 `ops_registry`，对等性测试自动覆盖）：

| 操作 | 级别 | 说明 |
|---|---|---|
| `task.list`、`task.get`、`task.next` | read | `task.next` 返回最早的 queued 任务 |
| `task.create` | project | 对话里下达的任务由 Agent 记单；只写 `tasks/` |
| `task.claim` | project | 建立或关联项目：复用 `project.create`，项目编号从任务号派生；写入 `projectId` |
| `task.deliver` | project | 必须带已导出的版本和说明，项目要处于 `awaiting_review` |
| `task.accept`、`task.reject`、`task.cancel` | human | 用户的决策权 |

**浏览器界面**：
- 总览页加「任务」视图：新建表单（复用新建项目表单的样式）、素材上传到 `inbox/<任务号>/`（复用现有上传接口）、状态列表；
- 已交付的任务一键进入对应项目的审片页；
- 审片页批准成片时，同时验收关联任务。

## 2. 上下文包 `studio.brief`

**实现**：`tools/brief.py`，纯读取，从现有文件即时拼装：

- `system/registry/*`；
- `styles/*/versions/*/`：`STYLE_PACK.md` 摘要和 genome 的核心身份；
- `scenes/*/manifest.json`：参数 schema，压缩成一行；
- `media/catalog.json` + `media.search`；
- `golden-examples/`；
- 各项目 `review/feedback.json` 中归因为 `global-aesthetic` 和 `style-spec` 的批注；
- ADR 里的用户否决记录；
- 引擎注册表；
- `.claude/PROJECT.md` 的踩坑节。

**输出**：Markdown，分节，每节都附原文路径；超出上限时按节截断，并注明「已截断，详见 …」。带 `taskId` 时，先列与任务相关的风格、配方和素材。

**入口**：操作 `studio.brief`（read 级）、`ops.py call studio.brief`。`AGENTS.md` 启动一节改为「先调 `studio.brief`，再按需展开读」。

## 3. 卡点修复

### K2：草拟分镜（`tools/first_cut.py`）
- `_load_short_base_params` 只用来提供**结构**，不再提供文案。
  - 字符串字段从脚本切片生成；
  - 数值字段从脚本里抽取数字，抽不到就标为占位并给警告 `PARAM_PLACEHOLDER`。
- 拆幕：按句号、问号、叹号切分；同一句里出现「却 / 但 / 而 / 对比」等转折词时，在转折处拆开。
- 测试：用 A7 的脚本断言草稿里不出现配方示例的原文，并且至少拆成 2 幕。

### K3：配方候选版本
- 复制 `scenes/SCN-lightbox-balance` 当前版本为新的候选版本，只调数值字颜色，或加一层底衬，让对比度达到 3:1 以上。
- 跑 `validate_recipes.py` 和对比度检查。已批准版本的 sha256 不变（AT-12）。
- 晋升走 `style.promote` 或配方晋升流程，属于 human 级，由用户决定。

### K4：步骤顺序
- `project_state` 的 `STATE_BACKWARD` 报错附 `nextAction`，给出该调用的操作 id。
- `project.plan` 在项目已经 assembled 或更后的状态时，只补齐时间文件，不改状态，并提示「需要重新 assemble」。

## 4. 素材库

- 导入复用 `media_ingest.py`：登记来源、授权、标签、时长或尺寸，并生成缩略图。
- 检索复用 `media.search`：同义词检索，`clipEnabled: false`。
- CLIP 等素材超过 200 条、并且用户授权下载模型后再接入。
- 具体导入方案要等用户回答 Q4（素材位置、数量、授权范围）后再定，本设计不预设。

## 5. 风险
- 上下文包写成第二套文档、和原文脱节：所以只即时生成，不手写；加一条测试，保证每节引用的路径都存在。
- 任务单流程比直接干活还慢：对话下达的任务只记一次单，`task.create` 和 `task.claim` 合成一步完成（`task.create` 带 `claim: true`）。
- K2 文案生成质量有限：草稿只是起点，导演改写仍由 Agent 负责。测试只保证「不带出无关文案」，不评判好不好看。
