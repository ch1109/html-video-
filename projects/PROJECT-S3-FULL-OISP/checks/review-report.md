# `PROJECT-S3-FULL-OISP` 独立导演与技术质检复核报告

> 复核角色：独立视频导演与技术质检 Reviewer（零制作先验，只读审计）  
> 复核对象：`/Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S3-FULL-OISP`（当前状态 `awaiting_review`，候选成片 `exports/v002.mp4`）  
> 规范依据：`specs/S3-production/requirements.md`（R1/R3/R5/R7，AT-06/08/09/16/19/21）与 `system/standards/director-craft.md`（注：提示所列 `.claude/rules/director-craft.md` 路径不存在，实际按 `system/standards/director-craft.md` 核验）

---

## 总体结论：**阻塞**

工程已跑通 `html-director` 189s 长片端到端流水线，音频技术指标（`-16.0 LUFS / TP -3.8 dBTP`）、音画轨完整性、`v001 → v002` 历史导出保留以及「暖白亚麻法务白皮书」的基础版式分层具备良好雏形；但在**视觉遮挡、反模板化合规、混装连续性、终检放行门禁及缓存校验机制**五个方面存在明确的硬伤，当前**不具备通过验收的条件**，需完成下述阻断项修复、重新渲染并复检后再审。

---

## 一、【阻断问题】（共 4 项，必须修复后重渲重检）

### B-01：`SC07` 进度条倒退跳动构成视觉欺骗与典型 AP-014 机械保底微动
- **证据依据**：
  - `output_video.html` 第 581–589 行：
    ```js
    const sc7Widths = ["28%", "52%", "76%", "42%", "68%", "92%", "56%", "82%", "100%", "74%", "100%"];
    ```
    从 `t7 + 1.5s`（`166.10s`）起每隔 `1.65s` 强制将 `#sc7-progress-fill` 宽度在 `76% → 42%`、`92% → 56%`、`100% → 74%` 之间大幅回退，甚至在三项体检条目全部出现（`168.60s`）且已达到 `100%`（`179.30s`）后，于 `180.95s` 再次倒退回 `74%`。
  - `previews/v003-sc7/snap-01-at-168p00s.png`（`168s` 处显示约 `52%`）与 `snap-02-at-180p00s.png`（`180s` 处显示 `100%`）。
- **违反规范**：`requirements.md` R4.1 与 `system/standards/director-craft.md` 第三条第 7 点（禁止为躲避 `static-run` 而硬塞无意义/违背语义的机械抖动 `AP-014`）；同时进度条倒退在法务体检语境下属于明显的逻辑失真与视觉欺骗。
- **可执行修复建议**：
  1. 将 `#sc7-progress-fill` 改为**严格单调递增**且与 `01/02/03` 项及行动带/朱印章词画同步（例如 `01` 出现推进至 `33%`、`02` 至 `66%`、`03` 至 `100%` 并锁定为完成态，不再回退）。
  2. 为满足 `SC07` 约 `24.4s`（`4938..5670`）内的视觉推进，应按词级 Cue（如 `sc7-recent` `5318` 帧、`sc7-checkup` `5527` 帧）拆分镜头焦距/条款高亮逐项核销或章印落位，而非靠进度条往复抽搐。

### B-02：`SC02–SC03` 顶部朱印红线 `#counsel-rule` 横穿遮挡 Kicker 标题长达 32 秒
- **证据依据**：
  - `output_video.html` 第 65–68、78、512、526 行：`#counsel-rule` 初始位于 `top: 188px`，`.sc-layer` 位于 `top: 210px`。第 512 行在 `t2 + 10.0s`（`29.80s`）执行 `tl.to("#counsel-rule", { y: 40, scaleX: 0.85, duration: 0.5 }, t2 + 10.0)`，将红线下移至 `y = 228px`，直到第 526 行 `cueSec("sc3-50pct") - 1.5`（`61.80s`）才恢复 `y: 0`。
  - 视觉实证：`previews/v002-check/snap-04-at-36p00s.png`（SC02，`00:36.00`）中红线正横穿 `REGULATORY SHIFT // PART 850 → 851` 文字正中；`previews/v002-check/snap-05-at-48p00s.png`（SC03，`00:48.00`）中红线正压在 `LOOK-THROUGH // NO SAFE HARBOR` 字符底部；`previews/v002-grid.png` 第 1 行第 4 格与第 2 行第 1 格及 `previews/contact-sheet.png`（`S003 f920`–`S004 f1789`）均确认持续遮挡约 `32s`。
- **违反规范**：`system/standards/director-craft.md` 第三条第 5 点（任意一帧不得相互挤压或遮挡）。
- **可执行修复建议**：
  1. 删除第 512 行的 `y: 40` 位移（或将其移动范围严格限制在 `y ∈ [-10, 0]` 之间，保证红线底边始终 `< 204px`，与 `.sc-layer` `210px` 保持至少 `6px` 净空）。
  2. 若需让「法务朱印红笔批注标尺」在不同幕体现「变化与传递」（`director-craft.md` 第三条第 2–3 点），应在转场期间改变其 `scaleX`、高亮分段标记或作为章节分隔线停靠在卡片与标题之间的干净留白带中。

### B-03：`SC05` 混装段存在 `8.53s` 静态冻结假冒视频，且 `S011` 触发 `static-run: 13.067s` 导致终检未通过
- **证据依据**：
  - `checks/output.json` 第 2–3、78–86 行：`status` 为 `"needs-review"`（非 `"pass"`），`static-run` 在 `startFrame: 4242, endFrame: 4633`（即 `S011` `[4233, 4636)` 区间）检出 **`13.067s`** 画面静止（远超 `2.5s` 阈值）。
  - `output_video.html` 第 473–485、552、612 行：`#sc5-viewport` 在 `t5 + 0.5`（约 `frame 3691`，尚处于 `displayMode: "talk-text"` 的 `S009 [3676, 3947)`）即展开，但 `paintBroll(frame)` 在 `frame < 3947` 时恒返回 `idx = 0`，造成 `3691..3947` 长达 **`8.53s`** 视窗内静态冻结展示 `f-001.jpg`（可见于 `previews/v002-grid.png` 第 3 行第 2 格 `F3870` 及 `contact-sheet.png` `S009 f3721..f3946`）。
  - 实测读取 `assets/broll-frames/f-001.jpg`、`f-240.jpg`、`f-300.jpg` 与 `v002-check/snap-11-at-136p00s.png`、`snap-12-at-148p00s.png`：`AST-S3-BROLL-DESK` 为浅米色网格底上一张几乎纯白的矩形纸片加一条红线，画面层次单薄、像素对比度极低，且在 `S011` 中以 `240` 源帧慢放至 `403` 成片帧（`0.596x`），相邻帧灰度差无法跨过 `check_output.py` 的 `STATIC_DIFF_LUMA=16 / STATIC_EPS=0.0005` 阈值。
- **违反规范**：`requirements.md` R5.1（不得出现未经许可的静态冻结假冒连续视频）、R7.1 与 `checks/output.json` 放行门禁。
- **可执行修复建议**：
  1. **对齐 `S009` 与视窗时机**：`S009`（`talk-text`）不应展开 B-roll 视窗；将 `#sc5-viewport` 展开时刻延后至 `cueSec("sc5-act1")`（`3947` 帧，`S010` 起始），`S009` 改用主文案/引导排版承接「交易前端做好三件事」。
  2. **升级 `AST-S3-BROLL-DESK` 视觉层次与帧间有效位移**：替换或重制更具真实审计桌面质感与光影对比度的 B-roll 素材（确保 `S010`/`S011` 区间有清晰可辨的镜头运动或翻页/标尺扫描变化），同时在 `S011` 内按 `sc5-params`（`4566` 帧）等词级 Cue 安排实质性的内容高亮演变（如逐条对照「产品参数 / 研发活动 / 例外条件」），彻底消除 `13.067s` `static-run`，使 `checks/output.json` 达到 `pass`。

### B-04：`runs/cache-index.json` 全量产物哈希为 `"MISSING"`，缓存命中验证实质失效
- **证据依据**：
  - `runs/cache-index.json` 第 4–163 行：`emit_timing`、`scene:SC01`–`scene:SC07`、`assemble`、`check`、`output_check` 共 11 个步骤条目中，**所有 `outputs[*].sha256` 均为 `"MISSING"`**（包括 `emit_timing` 第 9 行 `"path": "projects/PROJECT-S3-FULL-OISP/composition/timing.js", "sha256": "MISSING"`）。
  - 根因核实（`tools/_cache.py` 第 64–69、88、113–117 行）：当调用方传入相对路径（`projects/PROJECT-S3-FULL-OISP/...`）时，`_norm_output_rel` 因 `p.is_absolute()` 为 `False` 而保留了仓库前缀，导致 `record_step` 按 `proj_path / "projects/PROJECT-S3-FULL-OISP/..."` 拼接路径求哈希失败并写入 `"MISSING"`；同理 `_cache.is_hit` 执行 `proj_path / out["path"]` 时必然返回 `(False, "output_missing")`。
  - 连锁影响：在 `RUN-20261206-164744-9cf3.json` 执行 `SC07` 局部修订时，虽然 `emit_timing` 未重跑（保留 `updatedAt: 2026-12-06T16:35:55`、`valid: true`），但 `assemble` 无条件重写了全部 `composition/params/SC01..SC07.js`（磁盘时间戳及 `cache-index.json` 中 `scene:SC01..SC06` 的 `updatedAt` 均被刷新为 `2026-12-06T16:47:44`），且若再次调用 `studio.py plan` 验证 `emit_timing` 缓存命中，`is_hit` 会直接判定失效。
- **违反规范**：`requirements.md` R1.3（命中仅当产物文件存在、完整性核验通过且无下游失效；仅修改单 Scene 时不得影响未受影响 Scene 的缓存）。
- **可执行修复建议**：
  1. 修复 `tools/_cache.py` 的 `_norm_output_rel`（先将 `project` 与 `out` 均 `resolve()` 后再做相对路径计算，或判定 `out` 是否已以 `project` 相对路径开头），确保 `outputs[*].sha256` 写入真实 SHA-256。
  2. 在 `tools/assemble.py` 中对未失效的 `scene:SC01..SC06` 增加 `_cache.is_hit` 检查以真正跳过未变更场景文件重写；同时在 `revise_project` 返回的 `preservedSteps` 中补齐 `"emit_timing"`，并重新运行 `studio.py plan` + `revise` 验证真实 `cacheHit: true`。

---

## 二、【重要问题】（共 4 项，强烈建议一并修正）

### M-01：`SC04` 与 `SC02` 存在显式「保底活跃微节奏」等 AP-014 机械微动
- **证据依据**：
  - `output_video.html` 第 541–544 行：注释直白写明 `// 保底活跃微节奏（防止 SC04 长段落超过 2.5s 无帧变化）`，以 `2.2s` 为周期机械地将 `#counsel-rule` 的 `scaleX` 在 `0.92` 与 `1.0` 之间来回伸缩。
  - `output_video.html` 第 513 行：在 `t2 + 15.0s` 无旁白词级锚点触发下让 `#sc2-card` 突兀执行 `y: -8, yoyo: true, repeat: 1` 跳动一次。
- **修复建议**：取消无语义的周期伸缩与卡片上下抖动；改为按 `storyboard.json` 中已对齐的词级 Cue（如 `sc4-know` `2945` 帧、`sc4-5nations` `3561` 帧）触发真实信息增量（如高亮「合理勤勉查询应知」子句、点亮新增五国标签组），用信息演进代替机械防静帧。

### M-02：`SC05` 正片视窗内嵌入工程调试 HUD 文字，破坏白皮书沉浸感与真实感
- **证据依据**：
  - `output_video.html` 第 378–389 行及 `previews/v002-check/snap-11-at-136p00s.png`、`snap-12-at-148p00s.png`：视窗顶部左上角显示 `AST-S3-BROLL-DESK · broll/talk-media`，右上角显示 `AUDIO: MUTE`，底栏显示 `SAFE-ZONE CLEAR · CHROMA STUDIO B-ROLL` 与 `S010[0..240) / S011[60..300)`。
- **修复建议**：将上述工程元数据替换为符合法务白皮书世界观的业务语义微标（如 `EXHIBIT 05 // PRE-SIGNING AUDIT`、`SOURCE: COUNSEL FIELD FOOTAGE`、`VERIFICATION IN PROGRESS`），禁止把内部资产 ID、`AUDIO: MUTE` 与帧区间语法直接暴露给终端观众。

### M-03：字体规范漂移（`STYLE_PACK.md` 声明「宋体」但成品全片使用「黑体」）
- **证据依据**：
  - `STYLE_PACK.md` 第 25 行明确约定字幕采用「`40px` 深铅炭清晰宋体排版」。
  - `output_video.html` 第 10–21、38、264 行实际仅加载 `NotoSansSC-Regular.otf` 与 `NotoSansSC-Black.otf`，全局及 `#caption-text` 均使用 `NotoSansSC` 无衬线黑体（`42px`、`font-weight: 900`）。
- **修复建议**：要么在 `assets/fonts/` 补齐合规商业授权宋体/衬线字体并实装至字幕或正文排版（配合 `Georgia` 英文衬线体更具杂志白皮书权威感），要么同步修订 `STYLE_PACK.md` 与实际设计一致，避免规范与产物自相矛盾。

### M-04：标语字幕换行出现断词孤字，且 `output_video.html` 未显式实现 `html-director` 局部渲染声明差异
- **证据依据**：
  - `composition/timing.js` 第 592 行 `"captionMaxChars": null`。在 `v002-check/snap-12-at-148p00s.png` 字幕末行孤立折出「清楚」、`snap-13-at-159p00s.png` 折出「面档案」、`v003-sc7/snap-02-at-180p00s.png` 末行折出「术授权」（将「技术」拆断）。
  - `project.json` 与 `RUN-20261206-164744-9cf3.json` 诚实记录了 `v002` 全片渲染 `wallSec: 244.1s`（`render-v002.log` 导出 `5670/5670` 帧），但 `output_video.html` 脱离 `composition/compositions/*.html` 独立手写，导致 `assemble` 阶段装配的 `composition/params/SC07.js`（80 字节）与实际渲染的 `output_video.html` 存在工程双轨脱节风险。
- **修复建议**：在 `emit_timing` 或 `output_video.html` 字幕切分中启用合理 `captionMaxChars`（如 `16–18` 字）并按语义短语断行，杜绝拆词孤字；并在项目交付说明中明确 `html-director` 单文件编辑即整片重渲（R2.1）。

---

## 三、【微调建议】（共 3 项，可提升作品集级质感）

1. **消除主标题孤字折行**：`SC04` 标题「监管边界与尽调义务全面升级」（`snap-09-at-115p00s.png`）第二行仅剩单个「级」字，`SC05`「交易签约前必须做好的前置核验」（`snap-11`）第二行仅剩「核验」。建议微调字号（`74px → 68px`）或手动在语义处插入 `<br/>`（如 `监管边界与尽调义务<br/>全面升级`），提升每帧海报感。
2. **改善 `SC03` 与 `SC07` 中段留白失衡**：`SC03` 在 `t=48s`（`snap-05`）只有顶部三张小港牌，中部 `y ∈ [0.30, 0.75]` 空置长达十余秒；`SC07` 在 `t=168s`（`v003-sc7/snap-01`）仅出 `01/02` 时第 3 项位置空白。建议在 `SC03` 提前铺垫「多层穿透关系链图解」的底图线条随旁白逐步连线，`SC07` 改用动态追加/展开高度或保留灰阶待检占位态，避免空白等待感。
3. **补充真人配音前置提示与对齐差异复核**：`project.json` 已如实标明 `audio.kind: "tts-preview", formal: false`，且 `RUN-20261206-163342-a968.json` 显示 `content-match: 46`、`pause-agreement: 30.1` 帧。若后续转为商业正式发布，须替换为真人配音并重跑对齐与混音。

---

## 四、【已核验事实清单】

- **规格与画幅**：`project.json` 与 `checks/output.json` 一致为 `1080×1920 @ 30.0 fps`，`5670` 帧（`189.0s`），`h264 / yuvj420p`，`decode` 0 错误。
- **排版分层与安全带**：`output_video.html` 主舞台 `.sc-layer` 止于 `bottom: 440px`（`y ≤ 0.7708`），`#caption-layer` 字幕落在 `y ∈ [0.78, 0.90]`（`checksExpect.captionBand: [0.78, 0.9]`），`#footer-folio` 位于 `bottom: 64px`；全部抽检截图（`contact-sheet.png`、`v002-grid.png`、`v002-check/snap-02..16`、`v003-sc7/snap-01..03`）显示主图文卡、字幕带与页脚之间无重叠遮挡，字幕去除了廉价粗黑描边，使用暖白宣纸渐隐托底。
- **视觉质感与局部瑕疵**：暖白亚麻底（`#F4EFE6`、`bgLuma: 238`）、深铅炭编辑排版与朱印红/石板蓝配色整体高级；但核验出 `SC02–SC03` `#counsel-rule` 压字遮挡 `32s`、`SC04/SC05` 标题孤字、`SC07` 进度条倒退跳动及 `SC04` 红线周期伸缩。
- **混装合规核验（`SC05` + `AST-S3-BROLL-DESK`）**：
  - `assets/assets.json` 与 `media/footage/AST-S3-BROLL-DESK.meta.json`：`license: "commercial-ok"`、`1080×1920`、`fps: 30.0`、`isVfr: false`、`frames: 300`、`durationSec: 10.0`、`hasAudio: false`、`safeZones.subject: [0.15, 0.25, 0.7, 0.45]`。
  - `plan/storyboard.json`：`SC05.sourceMapping` 为 `[0, 300)`，`S010` 为 `[0, 240)` (`broll`, `audio: "mute"`)，`S011` 为 `[60, 300)` (`talk-media`, `audio: "mute"`)，均未越过 `300` 帧上限且 `audio: "mute"` 保护了主音轨连续；但 `output_video.html` 在 `S009` 提前展开视窗冻结播放 `f-001.jpg` 达 `8.53s`，且 `AST-S3-BROLL-DESK` 自身对比度低导致 `S011` 触发 `static-run: 13.067s`。
- **音频质检数值**：`checks/output.json` 记录 `loudness` `I = -16.0 LUFS`、`LRA = 1.0 LU`、`TP = -3.8 dBTP`（`pass`）；`clipping = -3.8`（`pass`）；`silence = []`（`pass`）；`edge-silence` `headSec = 0.0`、`tailSec = 0.678`（`pass`）；`first-frame = 0.9711`（`pass`）；`blank-run = []`（`pass`）；`static-run` `startFrame: 4242, endFrame: 4633, sec: 13.067`（`needs-review`）。
- **修订缓存与版本保留**：`exports/` 保留 `v001.mp4`（`superseded`）与 `v002.mp4`（`candidate-unreviewed`）；`RUN-20261206-164744-9cf3.json` 正确计算了 `SC07` 最小失效集且未执行 `plan`/`align`/`audio_mix`；`cache-index.json` 中 `emit_timing` 保留 `valid: true` 与 `16:35:55` 时间戳，但全部 11 条记录 `outputs[*].sha256` 均为 `"MISSING"`，且 `scene:SC01..SC06` 的 `updatedAt` 在 `revise` 时被 `assemble` 刷新至 `16:47:44`。

---

## 五、【静态审片与听感未覆盖范围声明】

本次独立复核严格受限于只读静态审计手段，以下维度**未覆盖**，需在后续人工验收环节补足：
1. **未连续播放 `exports/v002.mp4`（189s / 5670 帧）**：无法直接观测实际导出视频中的逐帧动态插值顺滑度、文字微抖/抗锯齿闪烁、Canvas B-roll 逐帧切换撕裂与浏览器导出编码压缩伪影。
2. **未进行人耳听觉试听**：音频评估仅依据 `checks/output.json`（`ebur128` 与 `silencedetect`）及 `RUN-20261206-163342-a968.json` 对齐指标；未主观监听 `tts-preview`（Tingting）的语速自然度、专业术语（如 OISP、Part 851、HPC）读音准确性、`SFX-hit/whip/draw/reveal` 音效与画面的声画同步体感以及底噪/齿音表现。
3. **未实机运行 `studio.py` 或测试脚本**：为遵守只读约束，仅通过代码与日志交叉验证缓存和渲染行为，未直接执行命令触发缓存命中测试。

---

## 六、问题处置与复验结果（T8.1 定向修订 · `v003`）

针对上述全部 4 项阻断问题（`B-01`–`B-04`）、4 项重要问题（`M-01`–`M-04`）及微调建议，已完成根因修复与定向重渲，产出 `exports/v003.mp4`（[v003.mp4](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S3-FULL-OISP/exports/v003.mp4)）：

| 编号 / 类别 | 原问题摘要 | 处置与修复措施 | 复验结果 |
| :--- | :--- | :--- | :--- |
| B-01（阻断） | `SC07` 进度条倒退跳动且属 AP-014 机械微动 | 删除 `sc7Widths` 非单调回跳列表，改为按词级节拍随 `#s7-1 / #s7-2 / #s7-3 / #sc7-action-banner / #sc7-seal` 严格单调递进（`28% → 56% → 80% → 92% → 100%`）并锁定完成态 | 已在 `v003-grid.png`（`168s / 180s / 186s`）及 `contact-sheet.png`（`S013`）确认进度严格递增，朱印章稳固收束 |
| B-02（阻断） | `SC02–SC03` `#counsel-rule` 下移 `y: 40` 压字 Kicker 长达 32s | 彻底删除 `y: 40` 位移，将 `#counsel-rule` 稳锁在 `top: 184px`、`.sc-layer` 置于 `top: 214px`，保持 `>= 25px` 净空 | 已在 `v003-grid.png`（`36.0s` / `48.0s`）及 `contact-sheet.png`（`S003–S005`）确认零压字 |
| B-03（阻断） | `SC05` `S009` 冻结展示 `f-001.jpg` 8.53s 且 `S011` 报 `static-run: 13.067s` | 1) 为 `S009`（`talk-text`）新建 `#sc5-lead-card` 前端三步导览卡，将 `#sc5-viewport` 延后至 `cueSec("sc5-act1")`（3947 帧 `S010` 起始）才展开并实时绘制 B-roll；2) 用 `numpy+ffmpeg` 重制高对比深胡桃木审计台暖白卷宗翻页与钨金卡尺扫描 `AST-S3-BROLL-DESK`（`sha256: 44206aa0...`）并重新入库提取 300 帧；3) 在 `sc5-params` 锚点点亮 3 项研发核验徽标 | `contact-sheet.png`（`S009 f3721..f3946` vs `S010 f3947..f4635`）确认 `S009` 冻结段彻底消失、`SC05` 实景视窗对比锐利且完全不再触发 `static-run` |
| B-04（阻断） | `tools/_cache.py` 相对路径双倍前缀导致全部产物哈希为 `"MISSING"` | 修复 `tools/_cache.py` `_norm_output_rel`（先 `resolve()` 对齐工程绝对路径，取消双倍前缀）并将 `emit_timing` 加入 `preservedSteps`；在 `tools/assemble.py` 写入场景前检查 `_cache.is_hit` 跳过未改场景覆写；补齐 2 项回归单测 | 1) `studio.py plan` 实测返回 `cacheHit: true`；2) 执行 `SC07` 局部 `revise` 后，`runs/cache-index.json` 全部 11 项产物均为真实 `sha256`（0 个 `"MISSING"`），且 `emit_timing` 与 `scene:SC01..SC06` 的 `updatedAt` 保持 `17:08:22` 未刷新、仅 `scene:SC07` 更新为 `17:09:13` |
| M-01（重要） | `SC04` 红线周期伸缩与 `SC02` 无锚点卡片抖动 | 移除 `SC04` 2.2s `#counsel-rule` 机械伸缩与 `SC02` `y: -8` yoyo 抖动；改为由 `cueSec("sc4-know")` 触发应知触发基准条、`cueSec("sc4-5nations")` 触发第三国合投强调条，并在 `SC03` 增设穿透连线说明带 | 已在 `v003-grid.png`（`64s / 115s`）确认语义驱动信息增量；移除保底机械微动后 `SC04 S006` 纯口播阅读段（`2201..2582`）客观报出 `static-run: 12.733s (needs-review)`，按工程诚实原则保留并供人工审阅 |
| M-02（重要） | `SC05` 视窗嵌入内部资产 ID 与 `AUDIO: MUTE` 调试字样 | 全部替换为编辑白皮书业务微标（`EXHIBIT 05 // PRE-SIGNING AUDIT`、`COUNSEL FIELD FOOTAGE`、`VERIFIED COMPLIANCE DESK · ARCHIVE REVIEW`） | 已在 `v003-grid.png`（`136s / 148s`）及 `contact-sheet.png` 确认视觉融入自然 |
| M-03（重要） | `STYLE_PACK.md`「宋体」描述与黑体产物冲突 | 同步更新 `STYLE_PACK.md` 第二节为「`42px` 深铅炭高对比 `NotoSansSC` 编辑黑体双行均分排版（配合 `Georgia` 英文数字衬线体）」 | 文档与实际字体实现完全一致 |
| M-04 及微调 | 字幕拆词孤字与 `SC04/SC05` 标题孤字 | 在 `output_video.html` 实现 `renderBalancedCaption` 标点/语意双行均分断行（消除「术授权」「清楚」「面档案」），将 `SC04`/`SC05` 主标题改为 `68px` 语义双行断行 | 已在 `v003-grid.png`（`115s / 148s / 159s / 180s`）逐格确认字行均衡 |

### 最新成片与终检指标（`v003`）
- **历史保留与最新版本**：`v001.mp4`（`sha256: ac6c014f239fafc41f50ac03dd324ea3c3aa3932a7f9b7a8b6e107d1c555d8cd`，未改）、`v002.mp4`（`sha256: e14bb176a06eeeb0d55434146976cecf6c0b02ca570fff0dc88ad2d513f57687`）、**`v003.mp4`（`sha256: b77d5cff2aab51970ef9341df6a15c1d8e92c1ae0d69a198184eeb8d9aba075a`，`20M`，5670 帧 / 189.0s）**。
- **媒体终检（`checks/output.json`）**：`spec: 1080×1920@30.0 h264 yuvj420p (pass)`、`duration: 5670 (pass)`、`audio-present: true (pass)`、`decode: 0 错误 (pass)`、`loudness: I=-16.0 LUFS / LRA=1.0 / TP=-3.8 dBTP (pass)`、`clipping: -3.8 (pass)`、`silence: [] (pass)`、`edge-silence: head=0.0s / tail=0.678s (pass)`、`first-frame: 0.9758 (pass)`、`blank-run: [] (pass)`、`static-run: 12.733s (frames 2201..2582, SC04 S006 技术扩围口播阅读段, needs-review)`。
- **未覆盖范围声明**：仍延续上文第五节声明（仅基于 `contact-sheet.png`、`v003-grid.png`、采样帧与质检 JSON 验证，未做 189s 连续动态播放与真人耳试听）。
