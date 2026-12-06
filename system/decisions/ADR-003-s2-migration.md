# ADR-003 S2 风格迁移、盲序对照与审美重铸转向

- 状态：**已收口（工具链与迁移流程验证通过；`STYLE-001@1.0.0` L5 发布按用户审美验收结果暂缓，审美标杆转向 `PROJECT-M3-DIRECTOR (v002)`，2026-12-06）**
- 日期：2026-12-06
- 关联：`specs/S2-migration/`、`projects/PROJECT-S2-MIG-{1,2,3}/`、`projects/PROJECT-S2-EVOLVE/`、`projects/PROJECT-M3-DIRECTOR/`、`scenes/`、`golden-examples/index.json`、`system/standards/director-craft.md`、`ADR-002`

---

## 1. 结论

1. **工具链与迁移生产流程已打通并通过自动化回归**：S2-T1 补齐的 `emit_timing.py` 可读时长门禁（`LC-S1-10` 晋升为 `BP-031`）与复读告警、`tools/compare_variants.py` + `review_packet.py --mode compare` 双盲对照包、程序化合规音效库 `tools/sfx_lib.py` + 帧级混音 `tools/audio_mix.py`、以及配方契约校验 `scripts/validate_recipes.py` 与 `tools/export_html_video.mjs` 均经真实工程运行与 `pytest` 回归验证。
2. **三条不同结构新脚本完成独立导演与迁移验证**：面向跨境出海合规主题（M1 数据比例对比、M2 法规连续演进 AT-05、M3 观点对比与图谱定位），基于同一候选 `STYLE-001@0.1.0` 独立导演 3 条 `faithful` 样片与 1 条同脚本 `evolve` 演进候选，全部通过 `tokens lint`、`hf_check`、`render.py` 与 `check_output` 门禁。
3. **关键审美发现（AP-013 / AP-014）— 门禁全绿不等于作品好看，暂缓 L5 发布**：用户实际审看基于 `STYLE-001@0.1.0` 的样片后给出明确退回意见：**「素材、UI 质感太廉价了，动效也很一般不灵动」**。复盘确认旧版虽满足所有客观技术指标，但落入扁平网页看板（`AP-013`）与机械推切/微动（`AP-014`）陷阱。依据用户裁定与 `director-craft.md`，**暂缓创建不可变 `styles/STYLE-001/versions/1.0.0/`，不批准旧版 `golden-examples`**。
4. **标杆重铸突破与新方向确立**：在同一 M3 脚本与 43.0 s 口播下重铸的 `PROJECT-M3-DIRECTOR (v002)`（暗房光学审片台 + 统一材质世界 + 朱红穿透束记忆点 + 物理阻尼 GSAP）获得用户方向认可，已补跑 `check_output` 终检与同脚本并排对照（§5），作为后续正式风格资产提炼的审美基准。

---

## 2. S2 四条 `STYLE-001@0.1.0` 样片交付与实测耗时

> 注：经 T7 状态机记录，以下 4 个工程均已通过 `tools/project_state.py` 记入 `revising`（标明「S2-T7 审美验收退回……保留作 S2 工具链与迁移验证基线」），`candidates/0.1.0/` 保持 `status: "candidate"`、`rules.locked: false`。

| 工程 | 主题与结构类型 | 终版交付（`1080×1920 @ 30fps`） | `check_output` 核心实测 | 单次渲染（`wall` / 引擎报时） | 累计迭代（版次 / 总 `wall`） |
|---|---|---|---|---|---|
| `PROJECT-S2-MIG-1` | M1 跨境税务三地对比（数据/比例） | `exports/v009.mp4`（1275 帧 / `42.50s`，`3.59 MB`） | `pass`；`-16.0 LUFS / TP -4.0 dBTP`；`static-run 2.3s`（`f484–f552`）；`blank-run []` | `16.96s` / `15.8s` | 9 版 / `133.01s` |
| `PROJECT-S2-MIG-2` | M2 Part 851 技术扩围（AT-05 连续 Scene） | `exports/v007.mp4`（1085 帧 / `36.17s`，`4.02 MB`） | `pass`；`-16.0 LUFS / TP -3.8 dBTP`；`static-run 2.267s`（`f679–f746`）；`blank-run []` | `15.05s` / `14.0s` | 7 版 / `99.75s` |
| `PROJECT-S2-MIG-3` | M3 离岸穿透误区（`faithful`） | `exports/v012.mp4`（1290 帧 / `43.00s`，`5.25 MB`） | `pass`；`-16.0 LUFS / TP -3.9 dBTP`；`static-run 2.3s`（`f401–f469`）；`blank-run []` | `17.29s` / `16.2s` | 12 版 / `186.92s` |
| `PROJECT-S2-EVOLVE` | M3 同脚本架构演进（`evolve`） | `exports/v005.mp4`（1290 帧 / `43.00s`，`5.34 MB`） | `pass`；`-16.0 LUFS / TP -3.9 dBTP`；`static-run 1.867s`（`f792–f847`）；`blank-run []` | `16.84s` / `15.7s` | 5 版 / `84.22s` |

---

## 3. 独立 Reviewer 复核与双版本盲审（`MIG-3 v012` vs `EVOLVE v005`）

1. **干净上下文四路复核（T5）**：由 4 个隔离上下文子代理分别审阅 `PROJECT-S2-MIG-{1,2,3}` 复核包（`checks/review-report.md`）与双盲对照包（`projects/PROJECT-S2-EVOLVE/compare/blind-review-report.md`，`blind-key.json` 隔离）。针对初轮指出的跨场景切换底色灰缝、`<img>` 重复入场、M1 标签右缘裁切与 HK 柱序倒置、M2 「3/5/6」口播数字歧义、M3 节点缺名与窄框孤字折行、EVOLVE S003 三栏间距与叉号越界等阻塞/重要问题均已逐条修复并二次重检。
2. **最终对照结论（`projects/PROJECT-S2-EVOLVE/compare/compare.md`，`seed=2026`：`X = MIG-3 v012`、`Y = EVOLVE v005`）**：
   - **客观一致度**：双方同为 `43.00s`、`-16.0 LUFS / -3.9 dBTP`、`blank-run = 0`、`measure look` 实测 `same_look = True`（亮度比 `1`、对比度比 `1.02`、饱和度比 `1.05`、冷暖差 `-0.6`）；变化窗口 `31`（`0.72/s`）vs `27`（`0.63/s`），关键标签最小在屏同为 `1.38s`（EVOLVE 中位 `3.53s` vs MIG-3 `3.25s`）。
   - **盲审逐维评判**：内容表达 Y（EVOLVE）相对 X 为 `better`；风格辨识度与画面审美质感双方各有所长而判为 `mixed`；动效与音画节奏基于离散帧无法真听实看，保持 `unverified`。

---

## 4. 首批配方包与审美范例索引现状

- **`scenes/` 首批 5 个单级配方包**：`SCN-keyword-label@0.1.0`、`SCN-person-card@0.1.0`、`SCN-evidence-to-number@0.1.0`、`SCN-graph-anchor@0.1.0`、`SCN-metaphor-meter@0.1.0`，经 `.venv/bin/python scripts/validate_recipes.py --check-hf` 验证 `short.json` / `long.json` 共 **10/10 边界用例全部 `ok: true`**（0 lint 错误、`hfExit: 0`、`hfBlocking: []`），并由 `tools/sync_registry.py` 收录至 `system/registry/index.json`（`styles: 1, recipes: 5, assets: 6`）。
- **`golden-examples/index.json`**：收录 `GEX-001`..`GEX-006` 共 6 条跨场景对照案例；因 S2-T7 审美退回并暂缓 L5 发布，全部保持 `status: "validated"`、`approval: null`，**当前仅作为结构与工程契约基线，不予 `approved` 批准**，待后续按 `director-craft.md` 重铸材质与物理动效后再行升级。

---

## 5. 审美退回重铸与 `PROJECT-M3-DIRECTOR (v002)` 标杆实测

针对旧版质感偏廉价与动效呆板问题，项目组沉淀了导演工艺标准 `system/standards/director-craft.md`、`AP-013`/`AP-014` 及独立单轴导出脚本 `tools/export_html_video.mjs`，并在同 M3 脚本与 43.0 s 口播下交付暗房光学审片台短片 `projects/PROJECT-M3-DIRECTOR/exports/m3-director-v002.mp4`（`12.76 MB`，`2.49 Mbps`）。T7 补测结果如下：

1. **`check_output` 终检实测（`projects/PROJECT-M3-DIRECTOR/checks/output.json`）**：
   - Overall status：**`needs-review`**（无任何 `fail`）：
   - 10 项 `pass`：`spec`（`1080×1920 @ 30.0`，`h264/yuv420p`）、`duration`（`1290` 帧）、`audio-present`（`true`）、`decode`（0 错误）、`loudness`（`I: -16.0 LUFS`, `LRA: 0.9 LU`, `TP: -4.1 dBTP`）、`clipping`（`-4.1 dBTP`）、`silence`（`[[41.793479, 43.008]]`）、`edge-silence`（`head 0.0s / tail 1.215s`）、`first-frame`（`0.0702`，深曜石暗房台面 + 棉纸档案高光，高于 `0.005` 阈值）、`blank-run`（`[]`）。
   - 1 项 `needs-review`：`static-run = 3.567s`（`startFrame: 505, endFrame: 611`，位于第一幕 `50%` 穿透稳态说明区；导演刻意保稳便于阅读，遵循 `AP-014` 不硬塞无语义缩放微动）。
2. **`EVOLVE (v005)` vs `M3-DIRECTOR (v002)` 同脚本并排对照（`projects/PROJECT-M3-DIRECTOR/compare/compare.md`）**：
   - 事件配对：`21` 组窗口配对（±0.5 s）；变化窗口密度 `27`（`0.628/s`）vs `30`（`0.698/s`），静止中位数 `1.25s` vs `1.10s`，均无 `> 2s` 连续空转运动。
   - `measure look --compare`：`same_look = False`（`luma_ratio = 5.6`，`contrast_ratio = 1.16`，`saturation_ratio = 0.28`，`warmth_diff = -14.2`），体现从高亮浅灰看板（均值亮度 `182`）向低照度暗房审片台（均值亮度 `32.5`，高饱和朱红/黄铜局部强调）的材质与布光跃迁。
   - 本地可播放对照件：`projects/PROJECT-M3-DIRECTOR/compare/local/evolve-vs-director.mp4`、`projects/PROJECT-M3-DIRECTOR/compare/local/evolve-vs-director-pairs.png`。

---

## 6. 已知局限与后续衔接

1. **未覆盖范围**：自动化工具与离散关键帧对比仍无法替代真人在播放端连续观影的动效手感及真实声学听感；S2 全片口播仍为 `tts-preview` 占位配音，真实人声情绪重音与 BGM 混音尚未实测。
2. **新标杆工程契约待接入**：`PROJECT-M3-DIRECTOR` 当前以单文件 `output_video.html` + `export_html_video.mjs` 交付，尚未提炼为 `styles/STYLE-002`（或升级版 `STYLE-001`）的 `tokens.json`、`scenes/` 配方及 `project.json` 状态机闭环。
3. **S3 启动前提（用户已确认）**：本决策归档完成后，**不直接启动 S3（核心自动生产闭环）**；先对齐风格工艺资产化路线（将 `director-craft.md` 与暗房审片台标杆提炼为可复用正式风格与高质量配方），再由用户单独确认进入 S3。

---

## 7. 后续增补：M1 / M2 暗房重铸验收与 `STYLE-002@1.0.0` L5 正式发布（2026-12-06）

1. **三结构暗房标杆短片齐备**：在 `PROJECT-M3-DIRECTOR (v002)`（观点对比与穿透排雷）之后，按同一 `director-craft.md` 暗房审片台工艺重铸并导出：
   - `PROJECT-M1-DIRECTOR (v002)`（跨境税率/实体比例对比）：`42.50s`（`1275` 帧，`8,236,632` bytes），`ffmpeg DECODE_OK`，`ebur128 True Peak -3.8 dBFS`；
   - `PROJECT-M2-DIRECTOR (v002)`（OISP 851 条重构与 `AT-05` 连续演进）：`36.20s`（`1086` 帧，`9,488,051` bytes），`ffmpeg DECODE_OK`，`ebur128 True Peak -3.6 dBFS`。
2. **用户实播验收批准与 L5 正式发布**：用户实际审看 M1 / M2 / M3 三条标杆短片后给出确认（「没问题，继续」），项目组按 `promote-resource.md` 规范补全 `tokens.evidence.json`（覆盖率 100%）并正式发布不可变 L5 风格 [STYLE-002@1.0.0](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/styles/STYLE-002/versions/1.0.0/tokens.json)（`status: "approved"`、`rules.locked: true`）。
3. **历史基线边界保持不变**：基于旧版看板路线的 `STYLE-001@0.1.0` 及其 `candidates/0.1.0` 仍保持 `candidate` 历史校验基线、不晋升 L5，后续 S3 生产流统一以 `STYLE-002@1.0.0` 作为正式暗房视觉标杆。
