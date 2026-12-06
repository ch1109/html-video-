# S4 本地创作工作台基建（极简浅色编辑室全功能版）— 设计规范

> 状态：**实施中（2026-12-06）**｜对应产品基线：PRD §16 / §18 S4 / §19（AT-08、AT-10、AT-16、AT-17）

## 1. 定位与边界

- **零构建纯本地底座**：后端纯 Python 3.11 标准库（`tools/workbench_api.py` + `tools/workbench.py`），前端纯原生 HTML / CSS / ES Modules（`workbench/`），不引入 Node 构建工具、不连外网、不依赖 CDN。
- **直接读写仓内真实契约**：工作台不建独立数据库，直接读写 `projects/*/`、`styles/*/`、`scenes/*/`、`media/catalog.json`、`references/*/` 与 `golden-examples/index.json`。与 CLI（`tools/studio.py` / `tools/media_ingest.py` / `tools/sync_registry.py`）和 Agent 会话共享完全同一份事实源。
- **安全与隔离红线**：
  1. HTTP 默认仅监听 `127.0.0.1`（本地回环）。
  2. 所有 `/files/<relpath>` 读写严格经 `safe_resolve(root, rel)` 验证 `.resolve().is_relative_to(root.resolve())`，并屏蔽 `.git`、`.venv`、`.venv-whisperx`、`node_modules`、`__pycache__`。
  3. 禁止任何任意 shell 执行端点；任务执行白名单限定为：`doctor`、`sync_registry`、`plan`、`assemble`、`preview`、`check`、`render`、`revise`、`open_hf_studio`、`export_static_review`。
  4. 唤起 `hyperframes preview` 必须经 `tools/_hf.py` 关闭遥测（`HYPERFRAMES_NO_TELEMETRY=1`）。
  5. 已批准 L5 风格（`status == "approved"` 或 `rules.locked == true`）只读展示，禁止绕过版本审批直接修改。

---

## 2. 视觉设计系统（Studio Paper & Obsidian Stage）

- **美学风格**：Apple / Notion / Figma Light 极简浅色编辑室 × 暗箱电影视口。
- **核心色板**：
  - 主画布：`#F7F6F3`（暖白编辑纸面）
  - 卡片 / 面板表面：`#FFFFFF`（纯白，搭配 `1px solid rgba(24,24,27,0.08)` 精密发丝线，几乎无重阴影）
  - 侧栏 / 次级表面：`#F1EFEA`（极淡暖雾灰）
  - 播放器暗箱视口：`#111113`（仅视频播放器、并排对照、联系表看图采用深炭黑，保证画面亮度与色偏判读准确）
  - 主文本：`#18181B`；次要文本：`#52525B`；辅助说明/等宽标尺：`#71717A`
  - 主强调动作：`#18181B`（石墨黑实体按钮）；唯一高亮警告/时间码游标：`#C93B2B`（克制朱砂红）；状态指示仅用 6px 实心圆点（绿 `#15803D`、琥珀 `#B45309`、红 `#C93B2B`）
- **字体排版**：本地 `@font-face` 加载 `/files/media/fonts/NotoSansSC-Regular.otf`（400）与 `NotoSansSC-Black.otf`（900），回退 `-apple-system, BlinkMacSystemFont, "PingFang SC"`；时间码、帧数、SHA、版本号一律使用等宽字体 + `font-variant-numeric: tabular-nums`。

---

## 3. REST API 契约（`tools/workbench.py` / `tools/workbench_api.py`）

| 方法与路径 | 用途 | 备注 |
|---|---|---|
| `GET /api/overview` | 汇总项目数、L5/候选风格数、配方数、素材数、最近任务 | 只读聚合 |
| `GET /api/projects` | 列出所有项目（兼容 `project.json` 与 `html-director` 导演项目） | 按更新时间/名称排序 |
| `POST /api/projects` | 新建项目（`studio.init` + 可选 `inputs/script.txt` + 初始分镜骨架） | 校验 ID 与同名防覆盖 |
| `GET /api/projects/<id>` | 获取单项目完整详情（导出、HTML 播放器、联系表、脚本、分镜、质检、预算、批注） | 自动发现 `exports/*.mp4` 与 `previews/*.png` |
| `PUT /api/projects/<id>/script` | 保存 `inputs/script.txt` 或既有 `script.txt` | 返回字数与估算时长 |
| `PUT /api/projects/<id>/storyboard` | 校验并写入 `plan/storyboard.json` | 校验帧区间、唯一 ID 与 `tools._recipe.validate_params` |
| `GET /api/projects/<id>/feedback` | 读取 `review/feedback.json` 与生成的 Agent 修订指令 | 自动生成时间码/Scene 摘要 |
| `POST /api/projects/<id>/feedback` | 新增时间码批注到 `review/feedback.json` | 分配递增 `FB-XXX` ID |
| `PATCH /api/projects/<id>/feedback/<fb_id>` | 更新批注状态（`open` / `resolved` / `ignored`）或文本 | 实时持久化 |
| `DELETE /api/projects/<id>/feedback/<fb_id>` | 删除批注 | 实时持久化 |
| `GET /api/styles` | 读取全部 `styles/*/{versions,candidates}/*`（含色板、字体、规则、只读锁） | 不暴露修改接口 |
| `GET /api/recipes` | 读取全部 `scenes/SCN-*`（`manifest.json`、`paramsSchema`、边界样例、预览） | 供画廊与分镜动态表单使用 |
| `GET /api/media` | 检索 `media/catalog.json`（关键词、媒体类型、许可过滤） | 附缩略图与媒体流 URL |
| `POST /api/media/upload` | `multipart/form-data` 上传文件并调用 `tools.media_ingest.ingest` 入库 | 自动探针、VFR 转 CFR（可选）、生成侧车与同步索引 |
| `GET /api/references` | 读取 `references/*/` 拆解摘要与 `golden-examples/index.json` | 只读参考 |
| `GET /api/jobs` / `POST /api/jobs` / `GET /api/jobs/<id>` | 提交白名单任务、读取任务列表与实时 stdout/stderr 日志 | 线程异步执行 + `export_static_review` 同步导出 |
| `GET /files/<relpath>` | 受控仓内静态文件与 `Range`（HTTP `206`）音视频流 | 64KB 分块，支持进度条任意拖拽 |

---

## 4. 四大前端工作区

1. **项目总览（`projects.js`）**：KPI 概览、引擎/状态过滤、16:9 暗箱缩略图项目卡片、「+ 新建项目」向导（含风格、画幅、引擎、主节拍、直接粘贴脚本、初始分镜骨架）。
2. **审片与对照台（`review.js`）**：单屏播放器（MP4 / 嵌入式 `output_video.html`）、`-1f`/`+1f` 逐帧步进与倍速、A/B 双视频同步并排对照、联系表暗箱看图、时间码批注一键带帧号写入 `review/feedback.json`、一键复制 Agent 修订指令、质检门禁明细看板。
3. **可视化分镜与脚本编辑器（`storyboard.js`）**：脚本实时编辑与估算时长、Scene/Shot 时间轴大纲增删调序、基于 `paramsSchema` 动态渲染的配方参数表单（含私有素材选取弹窗）、`short/long` 边界样例一键预填、JSON 源码双向同步、校验并保存、保存后一键触发装配/检查/渲染。
4. **资产与基因库中心（`assets.js`）**：L5/候选风格杂志卡片（色块复制/字阶预览/只读保护标）、配方参数文档画廊、私有素材库拖拽上传入库与筛选试听试看、参考视频与审美范例。

---

## 5. 测试与验收计划

- **自动化测试（`tests/test_workbench.py`）**：使用 `tmp_path` 隔离根目录，覆盖路径安全拦截、双引擎项目兼容读取、新建项目写脚本、分镜与配方 Schema 阻断、批注 CRUD 与修订指令生成、HTTP Multipart 真实入库（`media_ingest`）、HTTP `Range: 206` 分块视频流、任务白名单与静态审核页生成。
- **真实浏览器看图验收**：启动本机工作台服务，用 headless Chrome 遍历 4 大工作区并截图，逐张使用 `read_file` 审片并完成至少 1 轮 UI/排版打磨与复验。
