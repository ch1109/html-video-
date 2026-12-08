# ADR-008 · 工作台全链路加固与 S6-W3 审片交付决策闭环

- **日期**：2026-12-07
- **状态**：已实施并通过全量回归与真实浏览器 E2E 验收
- **前置**：`ADR-007`（S6-W1 Agent 修订闭环）

## 1. 背景

开发进度审计暴露出若干影响安全隔离、工程契约、并发一致性及体验连续性的 P0/P1 隐患，同时工作台尚缺少 W1 审片签收（`approved`）之后「导出五类交付归档 → 批注六类归因分诊 → 候选风格 L5 晋升」的最后一公里决策闭环。

## 2. 核心架构决策

### 2.1 P0/P1 全链路加固（已完成并合入基线）
1. **本地 CSRF、路径与命令边界加固**：
   - `tools/workbench.py` 强制校验本地 Origin / Referer / Host 与 `Content-Type: application/json`，杜绝跨站 POST 触发渲染或修订；
   - `tools/workbench_api.py:safe_resolve` 拦截隐藏点路径（`.env*`、`.workbench/`、`.claude/`），`workbench_frames.py` 移除 `--root` 逃逸参数；
   - `workbench_jobs.py` 增加动作级超时与进程组优雅退出 / SIGKILL 兜底，同项目写操作（`plan/assemble/render/revise/revision`）互斥返回 409。
2. **分镜 Scene/Shot 契约与并发原子性统一**：
   - 统一 `workbench/js/storyboard.js`、`workbench_api.validate_storyboard_payload` 与 `tools/assemble.py` 的 Scene 级 `recipeRef` / `params` 契约；
   - `workbench_feedback.py` / `workbench_agent.py` 引入每项目可重入文件/线程锁与失败状态回滚；
   - 修复 `resolve_project_audio`（优先真实上传配音 `voice.*`）、`project_state.py` 严格前向校核及 `export_html_video.mjs` / `compare_variants.py` 等跨模块对接缺陷。
3. **非破坏性审片体验升级**：
   - `workbench/js/review.js` 将顶栏、播放器、对比条、控制器与右侧面板解耦，任何微操作绝不销毁 `<video>` 实例；
   - 补齐并排 A/B 独立音轨切换、无基线占位态、历史版本切换与差异文件/过程帧放大预览、`POST /api/projects/<id>/approve` 人工签收按钮。

### 2.2 S6-W3 审片与交付决策工作台
1. **AT-10 独立交付引擎 (`tools/deliver.py` + `studio.py deliver`)**：
   - 完全不依赖工作台服务即可在 CLI 生成 PRD §12.3 五类交付物（`01-video/`, `02-editable/`, `03-storyboard-assets/`, `04-quality-reports/`, `DELIVERY.md` + `delivery-manifest.json`）及 `<pid>-<ver>-delivery.zip`。
   - 强制门禁：默认仅 `approved` 项目可导出正式交付包，未批准仅允许显式 `--allow-draft` 并标记 `draft=true`；递归扫描分镜及嵌套 `params` 素材引用，凡属 `unverified`、`reference-only`、`forbidden` 或 `references/` 即以 `LICENSE_VIOLATION` 阻断落盘；历史版本号禁止覆写。
2. **工作台交付、六类归因与 L5 晋升入口**：
   - 新增 `POST /api/projects/<id>/deliver`、`get_project_detail.deliverables[]` 与审片右侧第 4 个 Tab「交付与分诊」（支持在线生成/下载 ZIP，并调用 `promote.triage_feedback` 展示 PRD §14.1 六类归因分布）；
   - 新增 `POST /api/styles/promote`（强制 `confirmLock=true` 与审批人校验）及资产中心「晋升为 L5 正式版」审批弹窗（严格保护既有 L5 风格 sha256 与历史项目引用，AT-12）。

## 3. 验证依据
- 自动化单测全集（含 `tests/test_deliver.py`、`tests/test_workbench.py`、CLI 独立性、并发超时与授权拦截用例）全部通过；
- `scripts/min_regression.py`、`scripts/validate_recipes.py`、`tools/sync_registry.py` 全绿；
- `node tests/e2e_workbench.mjs` 在完全隔离的临时工作区中通过无头 Chrome 跑通「新建 → 分镜配参 → 审片打点 → Agent 修订 → 并排音轨切换 → 签收批准 → 导出正式交付 ZIP → L5 候选晋升」全闭环且零控制台错误。

## 4. 追补：W3b 审片与交付决策补完（2026-12-08）

规格：`specs/S6-workbench/w3b-*.md`。用户 2026-12-08 说「按你的建议继续」，Q1、Q2 按建议决定：暂不做平台预设（R6/T7 跳过）；真实走查由 Claude 模拟，见 `specs/S6-workbench/evidence/w3b-walkthrough.md`，**非用户本人确认**。

| 决定 | 内容 |
|---|---|
| 质检结论 | `tools/qc_explain.py`：只读汇总 `checks/*.json`，给出 pass / review / blocked 一句结论、中文解释与跳帧位置；未测和不适用单独计数，不冒充通过；不认识的检查名原样显示。过期判断提为 `project_state.stale_checks`，与状态机门禁共用 |
| 批准绑定版本 | `approve_project` 必须带 `version`；非最新（`APPROVE_NOT_LATEST`）、成片 sha 不符（`APPROVE_VIDEO_MISMATCH`）、报告过期（`APPROVE_STALE_CHECK`）、质检阻断（`APPROVE_BLOCKED`）、需复核项未确认（`APPROVE_NOT_ACKNOWLEDGED`）一律 409；批准记录补 `sha256`、`outputCheck`、`acknowledged`、`via` |
| SRT | `tools/export_srt.py`：直接读渲染所用的 timing 文件（`timing.js` / `timing.ts`）中的字幕，比重新计算更能保证与烧录字幕一致；导出记录的工程指纹与当前不一致时不生成。与设计稿「复用 build_timing」的差别：读的是 build_timing 写出的结果，来源相同 |
| 封面 | `workbench_frames.grab_cover` 用 `select=eq(n,F)` 精确抽帧（实测与逐帧解码第 F 帧逐像素一致）；记录成片 sha256，交付时版本和 sha 都一致才放入 `01-video/cover.png` |
| 交付 | 不再整目录复制 `exports/*.srt`（可能属于别的版本）；`DELIVERY.md` 新增「质检结论」「交付提醒」两节 |
| 渲染时间 | 新导出记录写 `renderedAt`；旧记录没有，界面显示「文件修改于」，不冒充渲染时间 |

验证：全量 pytest、`min_regression.py` 10/10、`e2e_workbench.mjs`（新增质检跳帧 → 按 C 设封面 → 未勾选不可提交 → 勾选后批准 → 交付含 `cover.png`）。e2e 夹具是非口播项目，SRT 进交付包由单测和走查覆盖。
