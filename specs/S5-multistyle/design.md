# S5 多风格差异化与版本治理收口 — 架构与技术设计（design.md）

> 对应需求：`specs/S5-multistyle/requirements.md`（R1–R6）

---

## 1. `AT-11` 装配门禁与治理接口设计（T1）

1. **`tools/assemble.py` 跨风格兼容拦截**：
   - 在 `assemble_project()` 加载配方 `manifest` 后，若 `proj.get("styleRef")` 非空且 `promote.resolve_style_dir(root_p, style_ref)` 存在：
     - 调用 `promote.check_recipe_compatibility(root_p, rid, style_ref)`；
     - `verdict == "rejected"` → 添加阻塞错误 `RECIPE_STYLE_INCOMPATIBLE` 并跳过落盘（保持全检失败不写半成品的原子边界）；
     - `verdict == "adaptable"` → 添加非阻断警告 `RECIPE_STYLE_UNDECLARED`（允许 `1.1.0` 等候选风格继承合规配方）；
   - 将 `"styleRef": style_ref` 纳入场景级指纹 `sc_hash` 的 `extras`，确保更换风格版本时触发受控重装配。
2. **`tools/studio.py` 与 `workbench` 增量入口**：
   - `studio.py` 新增 `compat`、`mix`、`triage`、`promote-style` 四个子命令，直接复用 `tools/promote.py` 已有逻辑，不重复造轮子。
   - `workbench_api.py` 新增 `triage_feedback_api()`，在 `workbench.py` 暴露 `GET /api/promote/triage`；`get_acquire_providers()` 增加 `"video-generation"`（诚实标记 `state: "blocked"`）。

---

## 2. P1 离线扩展设计（T1）

1. **`tools/asset_acquire.py` (`video-generation`)**：
   - 在 `search()` 与 `acquire()` 中分别支持 `provider == "video-generation"`，复用 `_check_perms(..., ("paidGeneration",))` 与 `_budget.reserve/settle`；
   - 无权限或无回调均返回 `status="blocked"` 与规范化 `missingRequest`（含 `prompt`、`durationSec`、`aspectRatio`、`purpose`）；
   - 当测试或未来授权插件传入 `generator_fn` 时，校验产物完整解码 `insp["decodeOk"]` 后登记 `assets/assets.json` 并按 sha256 去重。
2. **`tools/media_ingest.py`（离线语义同义词检索）**：
   - 维护 `SEMANTIC_SYNONYMS` 中英领域映射表，扩展检索词时对原词命中加权 2、同义词命中加权 1；
   - CLI `search` 输出显式附带 `"searchMode": "offline-synonym-index"` 与 `"clipEnabled": false`，严禁虚构神经网络语义检索能力。

---

## 3. `STYLE-003` 原生 16:9 光学配方与四幕标杆工程设计（T2–T3）

1. **新配方一：`scenes/SCN-optics-waveform/`**
   - 用途：16:9 双频共路示波对照；
   - 防线：遵循 `BP-035`，SVG `<clipPath>` 内置 `[-240, 1968]` 冗余宽双频正弦曲线（`cyanPulse` 主波 + `tungsten` 参考波）水平平移锁相，消除断尾与溢出；
   - 参数：`channelCode`, `headline`, `waveALabel`, `waveAValue`, `waveBLabel`, `waveBValue`, `deltaMetric`, `phaseTag`, `holdSec`, `subnote`, `shiftPx`, `exitMode`。
2. **新配方二：`scenes/SCN-optics-matrix/`**
   - 用途：16:9 四通道精密仪器自校准矩阵；
   - 防线：2×2 机身槽位配 `tungsten` 标尺顶条与严格单调进度条（`BP-033`），阶梯式按拍锁定；
   - 参数：`channelCode`, `headline`, `summaryMetric`, `summaryUnit`, `phaseTag`, `cells[]` (2–4 项), `holdSec`, `subnote`, `exitMode`。
3. **四幕非口播标杆片：`projects/PROJECT-S5-OPTICS-FULL/`**
   - 规格：`1920×1080 @ 30fps`，600 帧（20.0s），120 BPM 48kHz 立体声程序化脉冲音轨（40 拍 + 4 幕换场重音，`loudnorm` 至 `-16.0 LUFS`）；
   - 四幕编排：`SC01`（`SCN-optics-telemetry` 0–5s）→ `SC02`（`SCN-optics-waveform` 5–10s）→ `SC03`（`SCN-optics-matrix` 10–15s）→ `SC04`（主动 R3 原创 `SC04.html` 15–20s：双轴光学准星合束锁定收尾）。

---

## 4. `AT-12` 与 `AT-30` 双实证工程设计（T4）

1. **`STYLE-002@1.1.0` 候选与 `AT-12` 对照**：
   - `styles/STYLE-002/candidates/1.1.0/` 继承 `1.0.0` 并固化暖棉纸叠层（新增 `paperEdge: "#D6CBB4"`，`cardBlock` 指向 `paper`/`paperInk`）、字号微增（`label: 76`, `caption: 44`）与紧凑入场（`reveal: 0.56`）；
   - `PROJECT-S5-V100-BASE`（`STYLE-002@1.0.0`）vs `PROJECT-S5-V110-CAND`（`STYLE-002@1.1.0`）使用同脚本同音频导出后跑 `compare_variants.py --blind` + `review_packet.py --mode compare`。
2. **`PROJECT-S5-MIX-CHECK`（`AT-11` + `AT-30`）**：
   - 锁定 `STYLE-002@1.0.0`，通过 `mix` 验证拒绝 `color`、允许 `motion`；
   - `SC01` 复用 `SCN-lightbox-dossier`、`SC02` 原创暗房视觉叠加 `STYLE-003` 的 `overlap=0.0` 与 `power4.out` 锁相物理曲线，保持 100% 暗房色彩与字体合规。

---

## 5. 最小回归集（9 项）与评审矩阵（T5）

- `scripts/min_regression.py` 扩展至 9 项：`styles_evidence`, `recipes_manifest`, `at11_cross_style_compat`, `at30_multi_ref_mix`, `at12_version_lock_sandbox`, `s4_benchmark_read`, `at11_assemble_hard_block`, `at27_non_speech_16x9_optics`, `p1_offline_video_gen_and_semantic_search`。
- 三组独立 `research` Reviewer 分工隔离审计（新建三片实审 + 盲审 + 既有四片待审只读盘点）。
