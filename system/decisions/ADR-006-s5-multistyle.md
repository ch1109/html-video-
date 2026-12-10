# ADR-006 S5 多风格差异化扩展、不可变版本治理与跨参考借用验收决议

- 状态：**S5（扩展多风格与版本治理收口）已于 2026-12-06 经用户实播验收关闭（T0–T6.2 全部完成；`STYLE-003@1.0.0` 正式发布 L5 不可变版、`GEX-009` 入库、`BP-039`–`BP-041` 沉淀）**
- 日期：2026-12-06
- 关联：`specs/S5-multistyle/{requirements,design,tasks,pending-review-audit}.md`、`tools/{assemble,studio,promote,asset_acquire,media_ingest,workbench,workbench_api}.py`、`scripts/{min_regression,validate_recipes}.py`、`styles/STYLE-003/versions/1.0.0/`、`styles/STYLE-002/candidates/1.1.0/`、`scenes/SCN-optics-{telemetry,waveform,matrix}/`、`projects/PROJECT-S5-{OPTICS-FULL,MIX-CHECK,V100-BASE,V110-CAND,OPTICS-DEMO}/`、`golden-examples/index.json`（`GEX-009`）、`quality/LESSONS.md`、`ADR-005`
- 并发并存说明：本决议与 [`ADR-005-s4-efficiency.md`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/system/decisions/ADR-005-s4-efficiency.md) 及 [`ADR-005-s4-s5-reuse-and-multistyle.md`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/system/decisions/ADR-005-s4-s5-reuse-and-multistyle.md) 并存互补，互不覆盖。

---

## 1. 核心决议

1. **正式发布第 2 个不可变 L5 风格 `STYLE-003@1.0.0`（精密光学实验室）**：
   - 完全区别于 L5 `STYLE-002@1.0.0`（9:16 竖屏口播 · 暗房暖棉纸）：`STYLE-003@1.0.0` 原生面向 **16:9 横屏（1920×1080）+ 120 BPM 纯音乐节拍驱动（`music`）非口播模式**（碳黑 `#0B0F17` / 板岩 `#131A26` / 钛白 `#E2E8F0` / 冰蓝 `#38BDF8` / 钨金 `#D4AF37`、零重叠硬切）；
   - 配套 **3 个结构分化且 `approved` 的 16:9 原生光学配方**：[`SCN-optics-telemetry`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/scenes/SCN-optics-telemetry/manifest.json)、[`SCN-optics-waveform`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/scenes/SCN-optics-waveform/manifest.json) 与 [`SCN-optics-matrix`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/scenes/SCN-optics-matrix/manifest.json)（`compatibleStyles` 兼容 `STYLE-003@1.0.0` 与 `STYLE-003@0.1.0`）；
   - 通过全自动门禁产出 20 秒四幕标杆成片 **`PROJECT-S5-OPTICS-FULL (v004)`**（`check_output` 11/11 `pass`、`hf_check` 0 错 0 告警 `107/107` 稳态对比度全过、独立评审两轮演进 `4.08 → 4.31 / 5.0`），正式推进 `approved` 并入库审美范例 **`GEX-009`**。
2. **真仓 `AT-12` 不可变版本升级双实证与诚实不超越裁决**：
   - 创建 `styles/STYLE-002/candidates/1.1.0/`（`evidence 100/100`，增加 `paperEdge` 与 `cardBlock` 指向及微调字阶/节奏），在同脚本同音频下对照 `PROJECT-S5-V100-BASE`（`1.0.0`）与 `PROJECT-S5-V110-CAND`（`1.1.0`）；
   - 实证 **`styles/STYLE-002/versions/1.0.0/tokens.json` SHA-256（`d531d0dbe94196b5d9b5af3e4712e86c1df7ea52e4168c624033341827d47b1a`）及全部 S3/S4 历史工程锁定 100% 纹丝未动**；
   - 两轮匿名盲审（`seed=77`）均判定 `1.0.0` 与 `1.1.0` 视觉**等效**（`4.55 / 5.0`，`same_look = True`，甚至微弱倾向基准 `1.0.0`）；依 PRD §19.1“未获认可不得称超越”，决定 **保持 `STYLE-002@1.1.0` 为 `candidate` 不贸然替代 `1.0.0`**，并将两对照工程归档为 `approved` 对照样本。
3. **`AT-11` 工程级强拦截与 `AT-30` 多参考合法借用闭环**：
   - 将 `promote.check_recipe_compatibility()` 硬接入 `tools/assemble.py`（缺必需变量触发 `RECIPE_STYLE_INCOMPATIBLE` 阻断落盘，未登记兼容性但变量齐全则发射 `RECIPE_STYLE_UNDECLARED` 非阻断告警），并将 `"styleRef"` 纳入场景缓存指纹；
   - 在 `tools/studio.py` 补齐 `compat` / `mix` / `triage` / `promote-style`，在工作台暴露 `GET /api/promote/triage` 与 `video-generation` 状态；
   - **`PROJECT-S5-MIX-CHECK (v004)`**（`plan/mix-audit.json` 留存拦截与放行双证）实证 100% 锁定暗房色板与字体并合法借用 `STYLE-003` 零重叠硬切与锁相动效（`check_output` 11/11 `pass`、独立评审 `9.10 → 9.48 / 10 (4.74 / 5.0)`），推进至 `approved`。
4. **并发待审 4 工程统一处置（见 `pending-review-audit.md`）**：
   - `PROJECT-S5-OPTICS-DEMO (v002)`（`check_output` 11/11 `pass`、独立盘点 `23/25 = 4.6`）：随 S5 验收一并批准为 `approved`（16:9 演示基线）；
   - `PROJECT-S4-REUSE-{1,2,3}`：按独立盘点建议**继续保持 `awaiting_review`**，留待后续专门小修片头黑屏/转场空帧后再晋升。

---

## 2. P1 离线边界、回归基线与工程教训

1. **P1 扩展离线边界声明**：
   - [asset_acquire.py](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/tools/asset_acquire.py) 已完成 `video-generation` 权限/预算守卫与回调契约（未产生任何真实外部付费调用，外费 `¥0 / $0`）；
   - [media_ingest.py](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/tools/media_ingest.py) 实现轻量化离线同义词词典检索，显式标明 `searchMode: "offline-synonym-index"` 与 `clipEnabled: false`（未加载神经网络权重）；
   - 实验片中 9:16 口播采用 `tts-preview`（`formal: false`），`effort-ledger.json` 中 `modelTokens` 与外部基线保持 `unknown`。
2. **S5 工程经验沉淀（`BP-039`–`BP-041`）**：
   - `BP-039`：通过 SVG 视窗 `[24, 1626]` 内 `gsap.to(..., onUpdate)` 重绘与 `clipPath` 揭示，彻底根除 `container_overflow` 与半透淡入阶段引发的 `contrast_aa_failure`；
   - `BP-040`：`promote_style_version` 在 `from_candidate == to_version` 转正并校验历史版本无损后自动清理源候选目录，防止 `sync_registry.py` 报 `DUPLICATE_ID`，同时沙箱回归隔离占用版本号；
   - `BP-041`：S5 多轮独立盲审对 `STYLE-002@1.1.0` 仅作微调且未形成明显超越的客观判定，按真实等价留档为 `candidate` 并保持 `1.0.0` 主基线，坚守“未经验证超越不得改写历史基准”。

## 2026-12-10 后续决定（S13，用户授权 Claude 按推荐，见 `specs/S13-polish/decisions.md`）

- STYLE-003@1.0.0（由另一会话在 50f172b 发布）**保留**：GEX-009 有用户 2026-12-06 实播验收记录。
