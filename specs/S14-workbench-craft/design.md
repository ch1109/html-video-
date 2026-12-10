# S14 工作台改版：同一句话、同一个镜头、同一个版本 — 设计（design.md）

> 状态：**已确认（2026-12-10 用户批准计划即视为规格确认）** ｜ 需求：`requirements.md` ｜ 任务：`tasks.md`
> ADR 编号：S13-P2 占用 ADR-016，本阶段收尾写 **ADR-017**。

## 背景

用户贴来一份工作台评审（5 个一级页面），核心判断：任务、分镜、审片三页各自能用，但不能围绕**同一句话、同一个镜头、同一个版本**连续工作。验收片是「跨境付汇证据链」26 秒小样（`P-TASK-20261208-01`，html-director，v002）：点到「3 天 vs 30 天」，只把右侧数字的出场延后，听着旁白回放，再把两个版本并排审看。

用户已决定：
- 四项优先级全做，顺序 M1→M4。
- 精修采用**混合方式**：时间点、文字这类确定性改动在工作台里直接改，保存就写回工程；构图、换动效仍走「批注 → Agent」。这是对 ADR-013 的补充，不推翻它。
- 先做本改版，S13-P2 配音规格继续挂着等确认。
- **批准本计划即视为规格确认**：落档为 `specs/S14-workbench-craft/`，之后直接实现。

## 已查实的问题（只读排查）

1. **CRS 分镜页错乱的根因**
   - 项目没有 `plan/storyboard.json`，分镜页显示的是前端默认模板（`workbench/js/storyboard.js:32-47`，120 帧，即 4 秒）。
   - 「silent」来自 `tools/first_cut.py:124-144` `_load_project_cfg`：只要有 `output_video.html` 就硬写 silent。它和 `tools/workbench_api.py:209-257` `_infer_director_meta`（推断为 speech）结论相反。
   - 风险：在分镜页点保存会把 4 秒模板写进去，下次 html-director 渲染会被截成 4 秒（`tools/engines/html_director.py:154-160`）。点草稿快渲会往已归档项目里写文件。
2. **分镜和导出版本之间没有对应关系**：storyboard 不进任何指纹（`tools/_fingerprint.py:44-80`）。
3. **审片批注的问题**
   - 并排对照模式下，批注记录的 `exportVersion` 不是正在看的版本（`review.js:1333-1349`）。
   - 批注不带截图，也不带点击坐标。
4. **HTML 实时预览实际不能 seek**：iframe 设了 `sandbox="allow-scripts"`，跨源调用 `seekTo` 被静默吞掉（`review.js:334-340`）。页面也没有音频。
5. **小样的时间点写死在代码里**
   - 左右数字的时间写死在 `output_video.html` 的 GSAP 时间轴（第 451、457 行）和 `daysAt()` 函数里（第 496-497 行，两处 `20.2`）。没有参数可调。
   - 旁白逐字时间在 `plan/audio-timestamps.json`：「三」18.89 秒，「一个月」21.01–21.51 秒。
   - 整片渲染约 5.4 分钟。
6. **成本显示混淆**：`fmtUsd(total ?? 0)` 会把「全部未知」显示成 `$0.00`（`workbench/js/projects.js:22-27`）。

## 总体方案

新增一个「项目时间线」只读接口，作为四个页面共同的数据源：版本、镜头、旁白句、cue、批注。在此基础上：
- 为 html-director 工程定一个可调块约定（`AVS:CUES` / `AVS:TEXT`），工作台只改这两块。
- 用 postMessage 桥接一个带音频的实时舞台。
- 分镜页重做成「脚本｜舞台｜检视器｜时间线」四个区域。

---

## M1 打通版本、分镜、旁白、批注（第一优先）

**后端**
- `tools/project_timeline.py`（新增），提供 `GET /api/projects/<pid>/timeline?version=vNNN`。返回：
  - `fps`、`duration`
  - `shots[]`：来源标注为 storyboard、timing-acts 或 none
  - `sentences[]`：取 `audio-timestamps.json` 的 sentences，或 `emit_timing.read_timing` 的 captions，并按帧归属到镜头
  - `cues[]`
  - `feedback[]`
  - `binding`：`{version, state: "in-sync" | "edited-since" | "no-record"}`，用导出记录的指纹与当前指纹比较
- 复用的函数：`workbench_api.get_project_detail`、`_locate_shot`、`emit_timing.read_timing`、`_fingerprint.director_fingerprint`（带兼容的 `matches_fingerprint`）。
- 统一元数据推断：`first_cut._load_project_cfg` 改为调用 `_infer_director_meta`，不再自己推断。`_find_script_file` 补上对根目录 `script.txt` 的回退。pipeline 的「首版渲染」一步改用 `_collect_exports` 判断。
- director 指纹纳入 `plan/storyboard.json`，旧记录沿用 `matches_fingerprint` 兼容。
- 写保护：已归档项目，以及没有 `project.json` 的手工导演项目，保存分镜、草稿快渲、保存 cue 一律返回 `409 PROJECT_READONLY`，并说明原因。

**分镜页**
- 去掉默认模板。缺分镜时显示缺失状态和来源说明，提供按钮「用 timing.json 的 N 幕生成分镜草稿」，只有点击才写入。
- 页头显示「正在编辑：v002 对应工程」或「已改动，尚未渲染（相对 v002）」。

**跨页互跳**
- 审片页任一时间点提供「在分镜中打开此处」。复用 `ctx.state.reviewIntent` 的模式，新增 `storyboardIntent {pid, version, sec}`，打开后定位到对应镜头和旁白句。
- 分镜页的每个镜头提供「在审片中看此镜」。

**批注改成「暂停、点位置、说一句」**
- 在画面上点击，记录归一化坐标 `point {x, y}`。
- 自动截图：复用 `workbench_frames.grab`，存到 `review/shots/FB-NNN.png`。
- 自动带上版本：修正为当前看的版本；对照模式下取右侧。
- 自动带上镜头和旁白句。
- 维度、级别、归因默认折叠，用一个开关表达作用范围：「仅此镜头」对应 local-project，「以后同风格都这样」对应 style-spec。

**审片对照**
- 从「待我确认」进入时，默认打开原意见、旧版和新版对应时刻，循环前后各 2 秒。在 `LOOP_HALF` 的基础上改成可配置。
- 补上「版本差异」：新增 `tools/version_diff.py`，用 ffmpeg 逐帧 ssim 比较两版，按镜头汇总「改动只在 SC05（帧 a–b）」。这样能核对其他镜头是否保持原样。

**质检与交付**
- 没有 `project.json` 时显示「可审看成片｜质检记录缺失」，并说明原因。不再只显示一句报错。
- 交付区按用途列出：发审片 MP4、交可编辑工程、透明叠加素材、HTML 作品包。不支持的项置灰，并写明原因。
- 补上 HTML 作品包的生成按钮，走已有的 `html_package` job。

**「联系表」改名「全片关键帧」**
- 复用 `previews/contact-sheet.json` 的 samples，按列裁切大图（用 CSS background-position，不需要重新渲染）。
- 每格标出旁白短句和时间，点击回到播放位置。

## M2 单镜头精修（第二优先，用 26 秒小样验收）

**可调块约定**（写入 `system/standards/director-craft.md` 和 remotion-avs 同类的 Agent skill 说明）：
```js
/* AVS:CUES */ const CUES = Object.assign({ daysR_in: {t: 20.15, label: "右侧数字出现", scene: "SC05"}, ... }, window.__AVS_CUE_OVERRIDES || {}); /* /AVS:CUES */
/* AVS:TEXT */ const TEXT = {...}; /* /AVS:TEXT */
```
- 渲染时没有 overrides，输出不变。
- `tools/director_cues.py`（新增）：解析、校验、原子写回。只允许改这两块里的数值和字符串；时间必须落在所属镜头范围内；块外的字节保持不变（写回后用 diff 自检）。

**小样迁移**
- 由我（Agent）把 SC05 的 daysL、daysR、计数起点（`daysAt` 里的 20.2）、闸门、noteR 改成引用 CUES。
- 验证：迁移前后对 18–22 秒每 0.1 秒用 `export_html_video.mjs --snapshots` 截图，SSIM 必须为 1.0。
- 在克隆项目上演示，见下文「数据安全」。

**带音频的实时舞台**
- 路由 `GET /preview/<pid>/stage.html`：读取 `output_video.html`，在开头注入桥接脚本。脚本从 URL hash 解析 cue overrides，接收 postMessage 的 `seek` 指令。iframe 只开 `allow-scripts`，不放宽沙箱。
- 父页面播放 `audio.mix`，从 `avs_player.js` 抽出时钟逻辑（新增 `tools/runtime/avs_clock.js`，作品包也改用它），每帧 postMessage 调用 `seekTo`。
- hyperframes 走 `__player.seek`，和 avs_player 的判断相同。
- 用同一个桥修好审片页 HTML 模式的 seek。
- 改 cue 后重新加载 iframe（不到 1 秒），自动回到选区重播。

**分镜页重做为四区**（替换 `workbench/js/storyboard.js` 的主体，拆成 `storyboard/` 下的子模块）：
- 左侧：旁白句、所属镜头、缩略图、秒数。点击一句跳到对应镜头。拆句、合并只改 storyboard。
- 中间：舞台，按真实画幅显示，可开关安全区；「播放本镜及前后衔接」，即前后各 1.5 秒循环；保留草稿快渲（3 帧）。
- 右侧：检视器。html-director 工程显示本镜的 CUES（时间、±1 帧、±0.1 秒）和 TEXT。配方工程显示已有的 paramsSchema 表单和 storyboard cues。此外有「用一句话描述修改 → 生成批注给 Agent」。
- 底部：轻量时间线。包括旁白波形（`plan/waveform.json`，由 Python wave 从 mix 计算峰值并缓存）、逐字 token、镜头边界、字幕、cue 落点，cue 可拖动，支持选区循环。
- 高级设置折叠：Scene ID、帧区间、JSON、配方版本、对齐引擎。

**保存与出版**
- 保存：调 `PUT /api/projects/<pid>/cues`，由 `director_cues` 写回，项目状态经 `project_state` 进入 revising，自动生成一条已解决的本地修订记录（便于对照入口）。
- 出版：点「出新版本」，走已有的 render job（约 5.5 分钟），完成后直接进入 v_old/v_new 对照，带上 `version_diff` 的结果。

## M3 风格、配方、参考可播放可试用（第三优先）

- **配方**
  - manifest 新增可选字段 `title`、`intent`（中文创作意图，如「两组数字对比」）。
  - 每个配方按 `previewRef` 预渲染一个短循环 `scenes/<id>/preview.mp4`（批处理一次后缓存）。
  - 卡片播放循环。「套到当前镜头」：配方工程走已有的草稿装配，出两个配方的 3 帧并排，选中后只写该镜的 recipeRef；html-director 工程则生成一条给 Agent 的批注。
- **风格**
  - 同一个 ID 合并成一张卡，各版本放进详情。
  - 主视觉取用该风格的标杆或已批准成片片段（按 styleRef 查找）。
  - 详情分「标题怎么进 / 证据怎么呈现 / 两镜怎么接」三段，分别定位到片段的对应时刻。
- **参考**
  - 把 `references/REF-001/analysis/{events,shots}.json` 的条目绑定到原片时间段，做成「原片循环 + 规则 + 用我的脚本试用」。
  - 可勾选「只借用出字节奏」，生成风格候选片段或给 Agent 的批注。原片仍只在本地播放。
- **素材**
  - 首屏只放可用素材：图片显示缩略图，视频可预览，音频可试听。
  - 主操作改为「加入本镜 / 替换当前素材」，取代原来的「复制路径」。
  - 来源连接状态折叠进「素材来源」。
- **工具箱**
  - 素材卡直接提供「去背景 / 放大 / 透明叠加层」，自动带入文件和项目，复用 toolbox_run。
  - 完成后显示处理前后对比，可选「存为新素材」或「替换到本镜」。

## M4 任务页与首页精简（第四优先）

- **任务页**
  - 主按钮改为三选一：「先看分镜 / 先做 20–30 秒小样 / 做完整初稿」。新增字段 `firstDeliverable`、`sampleRange`，由 `tools/tasks.py` 校验，并写进 `brief.py` 的上下文包。
  - 任务卡显示封面、时长、当前版本，主按钮为「审看 26 秒小样」。「占位配音」标签放在主按钮旁；脚本和交付说明默认折叠。
  - 执行者状态：未领取时显示「等待 Agent 接手」，并给一条与本任务绑定、可复制的指令（「做任务 TASK-…」）；已领取后显示 pipeline 的当前步骤。
  - 风格下拉显示中文名，编号作为辅助信息。
- **首页**
  - 「待我处理」显示项目中文名和修改摘要，一步进入对照。
  - 项目卡：封面、片名、时长、画幅、阶段、一个按状态决定的主按钮；克隆、归档、改名收进「更多」。
  - 分成「我的作品」和「标杆与测试」两个分页，按标签、归档和来源区分。标杆卡的入口改为「参考它的风格 / 用它开始新片」。
  - 「效率与成本」移到「运行分析」，并注明统计范围（画廊 30 个对成本 26 个的原因）。修复 `fmtUsd`：全部未知时显示「未采集」，不显示 `$0.00`。

---

## 数据安全

- 验收演示在克隆项目上做，用已有的 clone 功能克隆为 `P-TASK-20261208-01-S14DEMO`。原项目的 v002 保持待你本人打分（A1），不会被新版本标成 superseded。
- 原项目只做 CUES 迁移，并在 SSIM 为 1.0 的前提下提交，不出新版本。
- 遵守 ADR-013：工作台只直接写 storyboard、CUES/TEXT 块和元数据，其他改动都生成批注交给 Agent。

## 关键文件

- 后端
  - `tools/workbench_api.py`
  - `tools/workbench.py`（路由）
  - `tools/first_cut.py`
  - `tools/_fingerprint.py`
  - 新增 `tools/project_timeline.py`、`tools/director_cues.py`、`tools/version_diff.py`
  - `tools/tasks.py`、`tools/brief.py`
  - `tools/ops_registry.py`：登记 `project.timeline`、`project.cues_get/set`、`project.version_diff`，保持人和 Agent 操作对等
- 前端
  - `workbench/js/storyboard.js`（拆成子模块）
  - `workbench/js/review.js`：抽出 seek、loop、compare 的公共函数
  - `workbench/js/projects.js`、`tasks.js`、`assets.js`、`toolbox.js`、`api.js`
- 运行时：新增 `tools/runtime/avs_clock.js`，修改 `avs_player.js`
- 标准与文档
  - `system/standards/director-craft.md`
  - `specs/S14-workbench-craft/{requirements,design,tasks}.md`
  - 收尾时写 ADR-017，更新 README 和 PROJECT.md

## 实施节奏

1. 落档 S14 规格（按本计划）并提交。
2. M1 到 M4 依次推进，每完成一个功能单元做一次原子提交（`feat:` / `fix:`）。
3. 每次改完 UI，调用 `baseline-ui`；涉及批注表单和弹窗时，调用 `fixing-accessibility`。
4. 开工前先看 `git log`，因为可能有并发会话在提交。

## 验证

- **单元测试**（pytest）
  - `director_cues`：越界、块外字节不变、非法类型。
  - `project_timeline`：storyboard、timing-acts、none 三种来源；binding 的三种状态。
  - 只读保护：返回 409。
  - `version_diff`：两份相同的版本应报告 0 处差异。
  - 元数据推断统一后，CRS 显示为 speech。
- **回归**：全量 pytest、`min_regression`、recipes、e2e（Headless Chrome 的 J1–J8 旅程，新增 J9「点句 → 改 cue → 预览 → 出版 → 对照」）。
- **实机**：在本机工作台（127.0.0.1:4173）用 puppeteer MCP 截图走查。
  - M1：CRS 分镜页显示缺失状态；从审片 00:18 跳到分镜 SC05 和对应旁白句；在对照模式下提交批注，版本和截图正确。
  - M2（**验收片**）：在克隆项目里点「材料齐的那份三天付出」，把 `daysR_in` 和计数起点各延后 0.3 秒，带旁白循环预览；保存后出 v003；对照页显示 v002 和 v003，`version_diff` 报告差异只在 SC05。
  - M3：在一个配方项目的镜头上，并排试两个配方，选中后只改这一镜；在素材卡上去背景，查看前后对比，再放回本镜。
  - M4：新建任务并选「先做小样」，卡片状态为「等待 Agent 接手」，`brief` 里能看到 `firstDeliverable`；首页首屏是「我的作品」，成本页显示「未采集」。
- 所有模拟走查都注明「由 Claude 执行，非用户本人」；A1 打分仍等你本人。
