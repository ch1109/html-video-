# S15 工作台易用性改版 — 设计（design.md）

> 状态：**草案，待用户确认**（requirements.md §7 的 Q1–Q5） ｜ 需求：`requirements.md` ｜ 任务：`tasks.md`
> ADR 编号：收尾写 **ADR-018**（ADR-017 已被 S14 占用）。
> 原型：`prototype/index.html`。工作台开着时，可在 `http://127.0.0.1:4173/files/specs/S15-usability/prototype/index.html` 打开。本设计以原型为准，原型没画的部分以本文为准。

## 1. 实测证据（2026-12-10，Claude 用 Headless Chrome 逐页统计，工作台高级区不存在，统计的是全部默认可见内容）

| 页面 | 可见按钮 | 命中的代号与术语（次数） |
|---|---|---|
| 任务 | 7 | STYLE-00x ×7、Agent ×3 |
| 项目总览 | 34 | S12 ×4、v00x ×9、html-director ×4、STYLE-002 ×3、S7/S8/S4/S14 |
| 审片与对照 | 40 | S0–S8 ×30+、AT-05/11/30、F0000、color、local-project、check、MP4、MOV、HTML |
| 分镜与配方 | 18 | plan、assemble、check、revise、render、SC01/SC02、json、md、AVS:CUES |
| 资产与基因库 | 24 | L5 ×5、STYLE-00x ×8、AT-30、S5、json |

另外两处：
- 横屏项目 `PROJECT-S12-ALPHA-SAMPLE`（1920×1080）在分镜页显示成竖长画框。
- 后台任务列表里混着 pytest 沙箱的任务（`ZZ-PYTEST-OPS-*`）。这个问题只在「运行环境」里可见，本阶段只做过滤，不追根。

## 2. 信息架构

```
待我处理（#inbox，默认首页）       需要你动手的事 + Agent 正在做 + 最近完成
任务进度（#tasks）                 对话里交代的任务，实时进度
全部视频（#videos）                 我的视频 + 折叠的「样片与测试」
  └ 看片（#watch/<pid>[?v=vNNN]）   一栏决策面板
  └ 确认修改（#watch/<pid>?mode=confirm）
—— 高级功能开关（localStorage: avs.advanced = "1"）——
分镜精修（#shot/<pid>）             原「分镜与配方」
风格与素材库（#library）            原「资产与基因库」（去掉工具箱标签）
工具箱（#toolbox）                  原资产页里的工具箱标签
运行环境（#system）                 环境自检、系统自测、后台任务日志、运行分析、新建空白项目
```

旧地址兼容（`app.js parseHash`）：

| 旧地址 | 新地址 |
|---|---|
| `#projects` | `#inbox` |
| `#review/<id>` | `#watch/<id>` |
| `#storyboard/<id>` | `#shot/<id>`（高级功能关闭时自动打开开关，并提示一次） |
| `#assets` | `#library` |
| `#tasks` | `#tasks` |

去掉全局的「当前项目」：看片、确认修改、分镜精修都从地址里取视频编号；只有分镜精修保留项目选择框，因为它是高级功能。

## 3. 用语表 `workbench/js/words.js`（新增，唯一来源）

导出这些函数和常量：

| 名称 | 作用 |
|---|---|
| `ver("v002")` | 返回「第 2 版」 |
| `verLatest(v, latest)` | 返回「第 2 版（最新）」 |
| `projectState(st)` | 项目状态的大白话（下表） |
| `taskState(task)` | 任务状态的大白话 |
| `STAGES` | 七步进度的名字 |
| `styleName(ref, styles)` | 取风格的 `displayName`，例如「暗房审片台」；取不到时写「自定风格」，不显示编号 |
| `aspectName(w, h)` | 返回「竖屏 9:16」「横屏 16:9」「方形 1:1」 |
| `fbState(fb)` | 意见状态的大白话 |
| `jobName(action)` | 后台任务名称的中文 |
| `qcSentence(item)` | 自动检查项的问题句 |
| `CODE_RE` | 术语扫描用的正则，测试与开发期自检共用 |

### 3.1 状态映射

| 内部值 | 用户看到 |
|---|---|
| 项目 `created`…`previewed` | Agent 在做 |
| 项目 `checked` / `rendered` | Agent 在做 · 最后检查 |
| 项目 `awaiting_review`（有新版本） | 第 N 版做好了，等你看 |
| 项目 `revising` | Agent 按意见修改中 |
| 项目 `approved` | 已完成 |
| 项目 `blocked` / `failed` | 卡住了：〈原因〉 |
| 任务 `queued` | 等 Agent 开工 |
| 任务 `in_progress` | Agent 在做 |
| 任务 `delivered` | 做好了，等你看 |
| 任务 `accepted` | 已验收 |
| 任务 `rejected` | 已退回，等 Agent 重做 |
| 任务 `cancelled` | 已取消 |
| 意见 `open`（草稿） | 还没交给 Agent |
| 意见 `open`（已提交，见 §6.3） | 已交给 Agent |
| 意见 `in_progress` | Agent 修改中 |
| 意见 `fixed` | 改好了，等你确认 |
| 意见 `verified` | 已确认 |
| 意见 `reopened` | 退回重改 |
| 意见 `ignored` | 不改了 |

### 3.2 后台任务名称（`jobName`）

| 内部名 | 中文 |
|---|---|
| `render` | 生成视频 |
| `check` | 自动检查 |
| `plan` | 重新排时间 |
| `assemble` | 按模板生成画面 |
| `revise` | 开始修改 |
| `doctor` | 检查运行环境 |
| `min_regression` | 系统自测 |
| `sync_registry` | 整理素材目录 |
| `export_static_review` | 导出离线看片页 |

### 3.3 高级功能里的改名（节选；完整表在原型「高级功能」各页）

| 现在 | 改成 |
|---|---|
| 资产与基因库 | 风格与素材库 |
| 场景配方 | 镜头模板 |
| L5 已批准 · 只读锁定 | 正式版（不能再改） |
| 1.1.0 候选 | 试用版 |
| 晋升为 L5 正式版 | 设为正式版 |
| 新建风格候选 (S5) | 新建风格 |
| 多参考混合校验 (AT-30) | 检查两个风格能不能混用 |
| 环境自检 (doctor) | 检查运行环境 |
| 最小回归集 (AT-11/12/30) | 系统自测 |
| 刷新索引 / 同步目录索引 | 不显示按钮，进页面时自动整理 |
| 交付与分诊 | 「交付」移到验收后；「分诊」改叫「意见归类统计」，放进运行环境 |

代号（STYLE-002@1.0.0、SC01、项目编号）只放进 `title` 悬停提示和高级页面。

### 3.4 自动检查的问题句

数据仍由 `tools/qc_explain.py` 产出，前端用 `qcSentence` 按 `name` 改写，未知项回退到 `title + text`。

| 检查项 | 问题句 | 说明 |
|---|---|---|
| `edge-silence` | 结尾有 {tail} 秒没有声音 / 开头有 {head} 秒没有声音 | 一般建议开头不超过 1 秒、结尾不超过 1.5 秒；故意留的落版画面可以不管 |
| `first-frame` | 第一帧几乎全黑 | 平台用第一帧当预览时会是黑的，再拼上 `hint`（已设封面时写明是哪一帧） |
| `static-run` | 有 {sec} 秒画面不动 | — |
| `blank-run` | 有一段画面几乎是空的 | — |
| `silence` | 中间有 {sec} 秒没有声音 | — |
| `contrast*` | 有文字和背景太接近，可能看不清 | — |

## 4. 任务进度（M2）

### 4.1 后端：`tools/task_progress.py`（新增，纯函数，只读）

```
progress(root, task) -> {
  stage: 0..6, stageKey, label,            # 七步中的第几步与大白话
  waitingFor: "agent" | "user" | None,
  job: {action, label, startedAt, elapsedSec, frames: {done, total} | None} | None,
  blocked: {reason} | None,
  timeline: [{at, by, kind: "status" | "note", text}]   # 新的在前
}
```

**进度推断**（按顺序匹配，命中即停）：

1. 任务 `accepted` → 6；`cancelled` → 显示「已取消」，不画进度。
2. 任务 `delivered`，或项目 `awaiting_review` → 5，等你看。
3. 该项目有运行中的 `render` 后台任务，或项目 `rendered` → 4，生成视频。
4. 有运行中的 `check` 后台任务，或项目 `checked` → 3，自动检查。
5. 项目 `planned` / `assets_ready` / `implemented` / `previewed` / `revising` → 2，做画面（`revising` 时标签写「按意见修改」）。
6. 项目 `created` / `preflight` / `timing_ready` → 1，写分镜。
7. 任务 `queued` / `rejected`，或任务还没有关联项目 → 0。`queued` 的标签写「等 Agent 开工」，并给出可复制的「做任务 TASK-…」。
8. 项目 `blocked` / `failed` 不改变步数，另外填 `blocked.reason`：取项目最近一次失败记录，取不到写「Agent 报告卡住，请在对话里问它」。

**帧进度**：读运行中任务日志尾部最后一条 `[export] (\d+)/(\d+) frames`。这一格式已在 html-director 实测（`checks/render-v002.log`），其他引擎匹配不到时 `frames=None`。

**数据来源**：
- 项目状态：`project_state` 读 `project.json`，没有时读旁挂的 `workbench-meta.json`；
- 后台任务：`workbench_jobs` 的跨进程任务库，按 `projectId` 过滤，并排除 `ZZ-PYTEST-` 前缀。

`/api/tasks` 的返回给每张任务单加上 `progress` 字段。操作 `task.list` 与 `task.get` 同步带上，Agent 也能看到同样的进度。

### 4.2 后端：`task.note`

- `tools/tasks.py` 新增 `note(root, task_id, text, by="agent")`：
  - 在 `_lock` 内往 `history` 追加 `{at, by, kind: "note", note}`，不改 `status`；
  - 文字去掉首尾空白，长度 1–300 字；
  - 任务状态为 `accepted` / `cancelled` 时拒绝（`409 TASK_CLOSED`）。
- REST：`POST /api/tasks/<id>/notes`；操作：`task.note`，权限 `project`。登记在 `ops_registry`，满足 `test_ops_parity` 的路由对等要求。
- 旧记录兼容：没有 `kind` 的历史项一律按 `status` 处理，时间线文案由 `from/to/note` 拼出。例如：
  - 「开工，建好视频工程」
  - 「交付第 2 版：〈note〉」
- 往 AGENTS.md「操作接口」一节加一条：
  > 做任务时在这几个节点用 `task.note` 写一句给用户看的进展（大白话、不带代号）：分镜写好（几幕、多长、记忆点）、画面做好、开始生成视频、遇到卡点。

### 4.3 前端：`workbench/js/tasks.js` 重写

- 删除 `newTaskForm`、`uploadAll` 和下单逻辑。保留 `askReason`，挪给看片页的「退回重做」用。
- 卡片布局照原型：
  - 封面；
  - 状态标签；
  - 片名；
  - 「你在 X 交代」；
  - 七步进度条；
  - 正在跑的任务条：帧进度或已用时间；
  - 左栏「Agent 的进展」，右栏「你在对话里交代的」：brief 原文加要点标签。
- 主按钮：`waitingFor === "user"` 时显示「去看片」或「看改动」，否则写「不用你操作」。
- 刷新：页面可见（`document.visibilityState === "visible"`）且当前路由是 `#tasks` 或 `#inbox` 时，每 5 秒调一次 `/api/tasks`，只重画有变化的卡片，以 `id + history 条数 + progress 的 JSON` 判断。离开页面就清掉定时器。新增的时间线条目淡入，并尊重 `prefers-reduced-motion`。
- 筛选：全部 / Agent 在做 / 等你看 / 已验收。

## 5. 待我处理与全部视频（M5）

- 新增 `workbench/js/inbox.js`。数据来自 `/api/tasks`、`/api/inbox`、`/api/projects`，已有接口，不加新的。三类事项按时间排序：
  1. 任务 `delivered`，或「我的视频」里 `awaiting_review` 且有未看的新版本 → 「第 N 版做好了，等你看」 → 去看片；
  2. `/api/inbox` 中意见状态为 `fixed` → 「改好了 N 处，等你确认」 → 看改动；
  3. 项目 `blocked` / `failed` → 「卡住了」，按钮为「在对话里问 Agent」，点击复制一句话。
  
  下方是「Agent 正在做」（任务 `in_progress`，点击进入 `#tasks`）和「最近完成」（最近 5 条 `approved` / `accepted`，按钮为「下载」）。
- `projects.js` 改为「全部视频」：
  - 去掉引擎下拉、排序下拉、「运行分析」标签；
  - 筛选只按状态分；
  - 卡片一个主按钮，「更多」里放复制、归档、标签。
  
  「我的视频」与「样片与测试」的划分沿用 `isBench` 的标签规则：标杆、测试、样例、已归档。「样片与测试」默认折叠。
- Q1 通过后，给 4 个测试项目打上「测试」标签，走 `PATCH /api/projects/<id>/meta`（只改 `workbench-meta` 或 `project.json` 的 tags，有审计）。

## 6. 看片页（M3、M4）— 改造 `workbench/js/review.js`

### 6.1 结构

```
← 返回      片名 / 画幅 · 时长 · 风格名            [第 1 版][第 2 版（最新）]
┌──────────── 播放区 ────────────┐  ┌──── 决策栏（sticky，max-height 视口） ────┐
│ <video>（点画面记意见，沿用      │  │ 这一版改了什么（交付说明 / 导出 changes）  │
│  S14 的点位与截图）             │  │ 占位配音提醒（placeholderVoice）          │
│                                │  │ 我的意见（列表 + 内联输入框）              │
└────────────────────────────────┘  │ 自动检查（只列需要你判断的项）             │
 暂停后点画面记意见  [和上一版并排看] │ ─────────────── 决策按钮（栏底常驻）      │
 ▸ 更多看片工具                      └──────────────────────────────────────────┘
```

- 保留并复用的代码：`rv-video-main` 与点位层 `fb-point-layer`、截图、`selectedFb` 与意见提交、并排对照模式（`rv-video-a/b`、默认在意见时刻前后 2 秒循环）、HTML 实时舞台、全片关键帧、批准表单的提交逻辑。
- 删除默认视图里的这些元素：顶栏三按钮、`rv-proj-switch`、`rv-side-tabs` 四个标签页、`rv-mode-seg` 分段按钮、下载与批准一行按钮。
  - 「HTML 实时」和「全片关键帧」放进「更多看片工具」；
  - 「交付」移到验收后的下载面板；
  - 「分诊」移到运行环境；
  - 「脚本与规范」放进「更多」里的「这一版的稿子」，打开高级功能后才显示规范部分。
- 时间码显示为「0:12.0」，帧号 `F0000` 只在开启高级功能后显示。

### 6.2 自动检查的「没问题」

- 新增文件 `projects/<id>/review/qc-acks.json`：

  ```
  {version, videoSha256, items: {<key>: {decision: "ok", by: "user", at}}}
  ```

  版本或 `videoSha256` 变了，记录就作废。
- REST：`POST /api/projects/<id>/qc-ack`，请求体 `{version, key}`。操作：`qc.ack`，权限 `human`，Agent 看不到（满足 `test_human_ops_not_visible_to_agents`）。
- `qc_explain.explain` 读取这份记录，给每项加上 `acked: true`。批准表单里 `reviewItems` 已确认的项不再要求勾选。

### 6.3 交给 Agent

- 意见新增字段 `submittedAt`。这个字段向后兼容，旧意见没有它，就当作已提交，因为它们过去本来就靠「复制修订指令」交出去。
- 状态区分：
  - 草稿：`status=open` 且没有 `submittedAt`；
  - 已提交：有 `submittedAt`。
- 点「把 N 条意见交给 Agent 改」：
  1. 把这些意见写上 `submittedAt`。走现有的 `PATCH feedback`，在 `workbench_feedback.py` 的可改字段里加上 `submittedAt`（只允许由空变为时间，不能清空）。
  2. 弹出短句，内容按 Q3 定。推荐写法：`改一下《片名》的意见（项目编号）`。项目编号在这里给 Agent 看，属于复制内容，不在页面正文里，不算违反 A1。
  3. 「更多」里保留「复制完整修订指令」，即现在的 `feedback.handoff`。
- AGENTS.md 增加一条：用户说「改一下《…》的意见」时，用 `feedback.handoff`（项目编号）取得待处理意见，然后按现有流程处理：标 `in_progress`，修完标 `fixed`。

### 6.4 决策按钮的状态机

| 条件（按顺序） | 按钮 |
|---|---|
| 项目 `approved` | 「下载文件」，打开下载面板 |
| 有 `submittedAt` 且状态为 `open` / `in_progress` / `reopened` 的意见 | 灰色按钮「Agent 修改中…」，下方写「改好后会回到待我处理」 |
| 有草稿意见 | 红色按钮「把 N 条意见交给 Agent 改」 |
| 有 `fixed` 意见 | 「看改动（N 处）」，进入确认模式 |
| 其他 | 黑色主按钮「满意，验收第 N 版」 |

看的不是最新版时，按钮换成「切到最新版再验收」。

### 6.5 确认模式（`?mode=confirm`）

- 布局照原型：左右并排，标签写「改之前 · 第 N-1 版」「改之后 · 第 N 版」，默认停在第一条 `fixed` 意见的时刻；有两个按钮「两边一起播放（从改动前 1.5 秒）」「回到改动处」。
- 每条意见一张卡，写明：
  - 「你说的」：作者是 `user` 时；
  - 「问题（Agent 自查发现）」：作者是 `agent` 时；
  - 「Agent 怎么改的」：取 `history` 里最后一条 `fixed` 的 `note`。
  
  卡片上两个按钮：「改好了」走现有 `feedback.review` 改为 `verified`；「还不行，再说一句」改为 `reopened`，必须写理由。
- 多条意见时一条一条看，顶部显示「第 1 / 3 处」。

### 6.6 验收与下载

- 批准表单精简：
  - 默认只有一个勾选框；
  - `approvedBy` 隐藏，固定为 `user`；
  - 备注折叠；
  - 黄色提示列出：没处理的自动检查项、占位配音、未登记授权的素材（已有 `deliverables` 的提示）。
- 批准成功后自动打开下载面板。面板复用 `detail.deliverables`，按用途分组：
  - 主列表：视频、字幕、封面；
  - 「其他格式」：透明底版本、网页版、全部打包（ZIP，走 `deliverProject`）；
  - 不支持的格式置灰，原因取 `deliverables` 现有的 `why`。

## 7. 外壳（M1）— `index.html`、`app.js`、`jobs.js`、`styles.css`

- 侧栏：三个导航项加一个高级区；「待我处理」带红色数字角标，即需要你动手的事项数；「任务进度」带绿色同步点。
- 顶栏：只放页面标题，部分页面加一个次要动作，不再显示文件路径。
- 后台任务抽屉：
  - 默认隐藏；
  - 有运行中的任务时，右下角显示小胶囊「正在生成视频 · 38%」，点击跳到运行环境；
  - `jobs.js` 现有的 1 秒轮询保留，日志区移到 `#system`。
- 视觉沿用现有 CSS 变量和 Noto Sans SC，不引入新字体。新增的样式只有：状态标签、七步进度条、决策栏、确认模式并排区。

## 8. 分镜精修画框比例（R6.2）

**根因**：`.stage-frame` 同时设了固定的 `height: min(62vh, 760px)` 和 `max-width: 100%`（`styles.css:1840`），宽高比由 `stage.js:26` 的内联 `aspect-ratio` 给出。横屏 16:9 在 62vh 的高度下算出的宽度超过容器，被 `max-width` 截断后，高和宽都已定死，`aspect-ratio` 失效，画框就成了竖长形。

**修法**：
- 画框改为 `width: min(100%, calc(62vh * W / H)); height: auto; aspect-ratio: W / H`，由宽度推出高度；
- 审片页 `.rv-html-stage-host .stage-frame`（`styles.css:1942`）同理处理。

**验证**：e2e 断言横屏和竖屏项目的画框宽高比误差都小于 2%。

## 9. 测试

| 用例 | 内容 |
|---|---|
| 单测 `tests/test_task_progress.py` | 七步推断的每个分支；帧进度解析；排除 `ZZ-PYTEST-`；没有项目的 `queued` 任务；`blocked` 原因；旧历史没有 `kind` 时的兼容 |
| 单测 `tests/test_tasks.py`（补） | `task.note` 的追加、长度限制、关闭后拒绝 |
| 单测 `tests/test_qc_explain.py`（补） | ack 绑定版本和 sha，版本一变就作废 |
| `test_ops_parity` | 新增路由都登记了对应操作 |
| e2e 改造 | J1 新建项目改到「运行环境 → 新建空白项目」；J3 下单改为 CLI 建单，并验证任务进度 5 秒内出现，审片的选择器换新；J4 交付改到验收后的下载面板；J5、J7 开高级功能后操作 |
| e2e 新增 J11 | 术语扫描：关闭高级功能，依次打开五个默认页面，收集 `main` 的 `innerText`，排除 `[data-user-text]`，用 `CODE_RE` 匹配，命中数应为 0；看片页可见按钮 ≤ 10 个 |
| e2e 新增 J12 | 任务进度：`task.create` 加 `claim`，再 `task.note` 和一次假 render（写带 `[export] n/m frames` 的日志），页面应依次出现对应进度；最后 `task.deliver` 后，「待我处理」出现「去看片」 |
| e2e 新增 J13 | 画框比例：横屏和竖屏项目各一个 |

`CODE_RE` 的初稿：

```
/\b(S\d{1,2}(-T\d+)?|AT-\d+|L[1-5]\b|STYLE-\d{3}|SC\d{2}|F\d{4}|v\d{3}|html-director|remotion|hyperframes|plan|assemble|revise|render|doctor|check|json|md)\b|projects\/|\.json|@\d+\.\d+\.\d+/i
```

`Agent`、`MP4`、`HTML` 允许出现，它们是用户能理解的词。页面上用户写的内容（片名、意见、brief 原文）标 `data-user-text`，扫描时排除。

## 10. 风险

| 风险 | 对策 |
|---|---|
| `review.js` 是 1868 行的单个函数，改造容易牵连别处 | 先拆出 `watch/decide.js`、`watch/qc.js`、`watch/confirm.js`、`watch/deliver.js` 四个模块，每拆一步就跑一次 e2e J3、J4，再动布局 |
| 并发会话 | 同日另一会话可能在做 S13-P2（配音）。提交只 `git add` 本阶段文件；动 `workbench_api.py` 前先看 `git log` |
| 去掉「当前项目」后，依赖 `ctx.state.activeProjectId` 的老代码可能取不到值 | 保留这个字段，由路由参数赋值，只是不再显示 |
