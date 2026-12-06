# `PROJECT-S3-VISUAL-16X9` 独立导演与技术质检复核报告

> **复核模式**：干净上下文只读独立复核（未修改任何工程文件）  
> **复核对象**：`AI_Video_Studio_V2.2/projects/PROJECT-S3-VISUAL-16X9`  
> **参考规范**：`specs/S3-production/requirements.md`（R2、AT-27/28/29）、`system/standards/director-craft.md`（注：提问所列 `.claude/rules/director-craft.md` 路径在当前仓库不存在，实际生效规范位于 `system/standards/director-craft.md`）

---

## 一、总体结论

**结论：需修订后通过**

`PROJECT-S3-VISUAL-16X9` 已完整验证 `html-director` 引擎下的 `1920×1080`（16:9 横屏）+ `timingDriver: "music"`（120 BPM、20.0 s / 600 帧）非口播独立路线：无伪口播字幕、无旧竖屏规则误报，物理质感底纹有效摆脱了 `AP-013` 廉价看板感，音频响度（`-16.0 LUFS` / `-1.1 dBTP`）与 `blank-run []` 指标干净，且 `assets/assets.json` 对程序化底纹与音频来源做了诚实声明。

但工程仍存在**4 项重要问题**（转场叠化导致的重拍错位与 Act 3→4 叠字重影、Act 3 示波器波形平移断尾、Act 5 违背自身 `STYLE_PACK.md` 记忆点收敛设计且 `static-run: 3.5s` 未在分镜说明导致终检仍为 `needs-review`、分镜 `cues` 与实际动画锚点不一致），建议完成定向修订并重检导出 `v002` 后再予以放行验收。

---

## 二、分级复核发现

### 【阻断问题】（共 0 项）

无。

---

### 【重要问题】（共 4 项）

#### 1. 转场交叉叠化滞后导致重拍错位，且 Act 3→Act 4 出现明显叠字重影
- **依据**：
  - `output_video.html` 第 71 行注释声明“各幕容器：非当前幕彻底隐藏，消除叠字串层”，但第 377–418 行实际编排了旧幕提前淡出并延续至切点后、新幕在切点后才开始淡入的交叉叠化：
    - Act 1→2（4.0 s / 第 120 帧）：`#act-1` 在 `3.85s–4.20s` 淡出（`4.25s` 才 hidden），`#act-2` 在 `4.00s–4.35s` 淡入。
    - Act 2→3（8.0 s / 第 240 帧）：`#act-2` 在 `7.80s–8.15s` 淡出，`#act-3` 在 `8.00s–8.38s` 淡入。
    - Act 3→4（12.0 s / 第 360 帧）：`#act-3` 在 `11.75s–12.07s` 淡出（`12.15s` hidden），`#act-4` 在 `11.90s` 设为 `visible` 并于 `11.95s–12.25s` 淡入。
    - Act 4→5（16.0 s / 第 480 帧）：`#act-4` 在 `15.80s–16.22s` 淡出，`#act-5` 在 `16.05s–16.50s` 淡入。
  - `previews/contact-sheet.png` 实证：
    - 第 2 行第 2 格（`S002 f120 00:04:00`）：画面主体仍为 Act 1（`CHRONO OPTICS` 与棱镜），Act 2 尚未出现。
    - 第 2 行第 5 格（`S003 f240 00:08:00`）：画面仍为半透明退出的 Act 2（`120 BPM · 线性游标校准` + `3500 ms`），Act 3 未见踪影。
    - 第 3 行第 5–6 格（`S003 f359 00:11:29`、`S004 f360 00:12:00`）：两帧均可见 Act 3 文案/波形与 Act 4 的 `LOCKED IN PHASE`、`0.00 ms` 及同心圆环**直接重叠重影**。
    - 第 5 行第 1 格（`S005 f480 00:16:00`）：画面仍为半透明退出的 Act 4，Act 5 尚未显形。
- **修复建议**：
  - 将各幕切换改为**拍前收束 + 强拍硬切/极短零重叠切入**：例如旧幕文字与非保留图形在 `T - 0.16s` 至 `T - 0.02s` 内收束并立即 `set(..., { visibility: "hidden", opacity: 0 })`，新幕于正拍 `T`（`4.00s / 8.00s / 12.00s / 16.00s`）立刻 `visibility: "visible", opacity: 1` 落位并伴随物理微震或几何扩展入场，彻底消除双幕文案叠影并确保 `f120/f240/f360/f480` 首帧即见新幕主角。

#### 2. Act 3 双频示波器波形水平平移导致左右边界悬空截断
- **依据**：
  - `output_video.html` 第 248–253 行、`#dual-scope-svg` `viewBox="0 0 1728 480"`；第 350–359 行 `wavePath()` 仅生成 `x ∈ [0, 1728]` 的有限路径；第 393–394 行直接对 `#wave-a` 执行 `x: -160`、对 `#wave-b` 执行 `x: 140` 水平平移。
  - `previews/v002-grid.png` 第 2 行第 1–2 格（`FRAME: 258 / 600`、`FRAME: 318 / 600`）与 `previews/contact-sheet.png` 第 3 行第 2–4 格（`S003 f299`、`f319`、`f339`）：清晰可见上方蓝色波形（`#wave-a`）右端悬空截断、下方金色波形（`#wave-b`）左端悬空截断，而水平灰色参考线却贯通 `1728px` 全宽，破坏精密光学示波仪的物理真实感。
- **修复建议**：
  - 方案 A（推荐）：在 `wavePath()` 生成 `x ∈ [-240, 1968]` 的冗余宽度（`#dual-scope-svg` 默认 `overflow: hidden` 或加 `<clipPath>` 裁剪至 `0..1728`），使平移 `±160px` 时波形始终从左边界无缝贯通至右边界；
  - 方案 B：按当前时间 `sec` 相位重新计算 `wavePath()` 路径点或通过确定性相位偏移驱动，保持 `x` 端点严格锁定在 `0` 与 `1728`。

#### 3. Act 5 落版违背 `STYLE_PACK.md` 记忆点设计，`static-run: 3.5s` 未闭环且呈现工程测试文字
- **依据**：
  - `STYLE_PACK.md` 第 17 行明确承诺全片贯穿记忆点为「钨金游标校准线 + 冰蓝光学相位脉冲」且“第 5 幕收敛为微距定格校准十字线”；但 `output_video.html` 第 279–286、416–420 行在 `15.8s` 将 `#vernier-beam` 直接隐藏（`opacity: 0`），Act 5（`16.0s–20.0s`）未绘制任何校准十字线或微距机械构件，仅保留居中的 `PRECISION IN MOTION` 文字与单条渐变横线，结尾退化为纯排版 Endcard，且第 420 行用 `.to("#act5-wrap", { y: 0, duration: 2.0 }, 18.0)` 空补间填充尾段。
  - `output_video.html` 第 284 行屏幕直接输出内部验收术语 `AI VIDEO STUDIO · NON-SPEECH MUSIC DRIVER VALIDATED`，不符合 `director-craft.md` 第一节“可放在作品集里的动态短片”审美要求。
  - `checks/output.json` 第 3 行 `"status": "needs-review"`、第 78–86 行 `static-run: needs-review`（`startFrame: 495, endFrame: 599, sec: 3.5`，提示 `> 2.5s 需确认是否有意落版`）、第 99 行 `"nextAction": "按失败项修复后重检"`。
  - `plan/storyboard.json` 第 102–118 行（`SC05 / S005`）仅有 `"verify": [{"kind": "holdsFor", "selector": "#act5-title", "minSec": 1.8, "untilFrame": 600}]`，**并未**声明或解释长达 `3.5s`（495–599 帧）的整幕静止落版。
- **修复建议**：
  1. **落实视觉记忆点**：在 Act 5 保留 `#vernier-beam` 并搭配垂直 `#vernier-needle`（或 SVG 精密微距十字校准准星与同心微刻度），随 `16.0s–18.5s` 节拍完成微距归心锁定与余韵脉冲衰减，使最后 1.5s–2.0s 形成真正有物象支撑的“微距定格校准十字线”收束（自然将静止段控制在 `≤ 2.0s–2.5s` 以内，同时避免 `AP-014` 无意义漂浮）；
  2. **清理工程测试文案**：将 `#act5-sub`（第 284 行）替换为符合光学精密仪器世界观的真实文案（例如 `OPTICAL CHRONOMETRY LAB // PHASE CALIBRATED · 120 BPM`）；
  3. **闭环分镜与质检状态**：若最终成片仍需保留超过 `2.5s` 的有意定格落版，须在 `plan/storyboard.json` 的 `S005` 中显式补充落版静止声明字段/说明并覆盖对应帧区间，同时重新运行 `check_output` 使 `checks/output.json` 状态闭环。

#### 4. `storyboard.json` 节拍/Cue 锚点与 `output_video.html` 实际时间轴不完全对齐
- **依据**：
  - `plan/storyboard.json` 第 32–36 行：`SC01/S001` 标注 `"wake-title"` 在 `frame: 15`（`0.50s`）、`"prism-lock"` 在 `frame: 60`（`2.00s`）。但对照 `output_video.html` 第 76、191–197、364–374 行与 `contact-sheet.png` 第 1 行第 1 格（`S001 f0`）：`#hero-title` 在 `frame 0`（`0.00s`）已满不透明度呈现（并非 `frame 15` 唤醒）；`0.50s`（`frame 15`）触发的是入射光线 `#prism-ray-in`，出射折射光在 `1.00s–1.50s`（`frame 30–45`）完成，而 `frame 60`（`2.00s`）启动的是 `#gear-wheel` 四拍步进转动，与 `prism-lock` 命名及时间不吻合。
  - `plan/storyboard.json` 第 5–19 行：`beats` 数组仅第 1 小节展开了全部 4 拍（`0, 15, 30, 45`），第 2–10 小节只列出了每小节第 1 拍（每 60 帧一跳），而 Act 1（`2.0/2.5/3.0/3.5s`）、Act 2（每 `0.5s` 跳数）、Act 4（`12.0–15.5s` 每 `0.5s` 脉冲）均强依赖每拍 15 帧粒度。
- **修复建议**：
  - 在 `plan/storyboard.json` 中补全 600 帧全部 40 拍（每 15 帧）的 `beats` 节拍清单（或用清晰的节拍生成元数据声明），并将 `S001` 的 `cues` 按实际视觉动作修正为 `frame: 0`（海报定场/标题确立）、`frame: 15`（入射光束激发）、`frame: 30`（棱镜双路折射）、`frame: 60`（擒纵轮四拍步进），确保脚本拍点与代码时间轴逐帧严格自洽。

---

### 【微调建议】（共 4 项）

1. **增强 Act 1–Act 4 几何物象的跨幕连续性（`output_video.html` 第 219、264、381–415 行）**：  
   目前 `#vernier-beam` 承担了 Act 1→4 的线索接力，但 Act 1 的等边棱镜在 Act 2/3 完全隐去、Act 4 又重新出现一个尺寸和渐变不同的三角形（第 264 行 `<polygon points="0,-130 112,70 -112,70">`）。建议让 Act 4 的中心三角与 Act 1 棱镜保持一致的几何比例与光学镀膜质感，或由 `#vernier-beam` 连续演变为 Act 4 锁相准星，增强短片连续感。
2. **统一数显读数字体性格与次级文字对比度（`output_video.html` 第 89、121、234、273 行）**：  
   第 121 行 `.mono-big`（`500 ms`、`0.00 ms`）使用 `"Georgia", serif` 衬线体，与顶栏/底栏冷峻等宽工程风格略有割裂，建议改用冷峻无衬线等宽数字或加载高字重等宽字体；第 89 行 `.act-sub`（`26px`、`#8E9AAB`）在缩略预览图（如 `S001`、`S004`）中偏暗偏轻，建议微提亮度至 `#A5B2C4` 或略增对比度。
3. **让 Act 4 右侧相位误差读数具备收束过程（`output_video.html` 第 273 行）**：  
   当前 `0.00 ms` 在 Act 4 全程静态不变。若在 `12.0s–13.5s` 伴随前 3 拍共振脉冲由 `1.80 ms → 0.45 ms → 0.00 ms` 分拍归零锁定，能更好地践行 `director-craft.md`“用变化代替出现”的原则。
4. **本地字体与第三方脚本的资产清单一致性（`assets/assets.json`、`output_video.html` 第 7–20 行）**：  
   `output_video.html` 离线引用了 `assets/vendor/gsap.min.js`、`assets/fonts/NotoSansSC-Regular.otf` 与 `NotoSansSC-Black.otf`，均正确置于本地 `assets/` 目录且无外链 CDN；建议可在 `assets/assets.json` 中补充登记字体/动效库的商用授权元数据（如 OFL / GSAP 许可说明），使供应链追溯更加完备。

---

## 三、【已核验事实清单】

以下事实均由本次独立复核逐一读取原始文件与图像后直接确认：

1. **工程元数据（`project.json`）**：
   - `projectId`: `"PROJECT-S3-VISUAL-16X9"`，`engine`: `"html-director"`，`timingDriver`: `"music"`，`directMode`: `false`，`status`: `"awaiting_review"`。
   - `delivery`: `1920×1080`、`30 fps`、`600 frames`（`20.0s`）、`format: "mp4"`、`audio: "required"`。
   - `audio`: `mix: "assets/audio/music-120bpm.wav"`、`kind: "procedural-music"`、`bpm: 120`。
   - `exports[0]`: `exports/v001.mp4`，`sha256`: `c2ec503acccdb3511c7bdd57a1ce4273b40b3a58b1b05aea5dc135069bb36685`，`wallSec: 216.29`，`reviewStatus: "candidate-unreviewed"`。
   - `permissions` 全 `false`（`network / publicAssetSearch / externalUpload / paidGeneration`），`budget.maxExternalSpend: 0.0`。
2. **渲染日志（`checks/render-v001.log`）**：
   - 使用 `export_html_video.mjs` 完成 `600` 帧（`30 fps`、`20s`）导出至 `exports/v001.mp4`，总耗时 `215942 ms`（`215.8s`），进度输出每 150 帧完整递增至 `600/600`。
3. **技术终检指标（`checks/output.json`）**：
   - `status`: `"needs-review"`，`metrics.frames`: `600`，`metrics.sha256` 与 `project.json` 一致。
   - `spec`: `1920×1080@30.0`，`h264`，`yuv420p`（`pass`）；`duration`: `600` 帧（`pass`）；`audio-present`: `true`（`pass`）；`decode`: 完整解码 0 错误（`pass`）。
   - `loudness`: `I = -16.0 LUFS`，`LRA = 0.9`，`TP = -1.1 dBTP`（`pass`，符合 `-16.0±2.0 LUFS` 与 `TP ≤ -1.0 dBTP`）；`clipping`: `-1.1`（`pass`）。
   - `silence`: `[]`（`pass`）；`edge-silence`: `headSec = 0.0`，`tailSec = 0.082`（`pass`）。
   - `first-frame`: `0.0304`（`pass`）；`blank-run`: `[]`（`pass`）。
   - `static-run`: `needs-review`（`startFrame: 495`, `endFrame: 599`, `sec: 3.5`）。
   - 未出现任何旧竖屏（`1080×1920`）或口播字幕/词级对齐误报。
4. **分镜与风格声明（`STYLE_PACK.md`、`plan/storyboard.json`）**：
   - `STYLE_PACK.md` 完整回答了 `director-craft.md`“动工前 6 问”，色板（`#101318 / #191F28 / #E6ECF4 / #8E9AAB / #D4AF6A / #4DA6FF`）与 5 幕结构定义清晰。
   - `storyboard.json` 覆盖 `SC01–SC05` 共 5 个连续 Shot（`0–120`、`120–240`、`240–360`、`360–480`、`480–600`），`timingDriver: "music"`、`bpm: 120`，无伪口播字段。
5. **素材声明与视觉底纹（`assets/assets.json`、`assets/art/bg-titanium-bench.png`）**：
   - `AST-T7-BG`（`bg-titanium-bench.png`）明确标注 `"provider": "procedural"`、`"license": "commercial-ok"`，并在 `note` 中诚实说明因外部生图模型 `gemini-3.1-flash-image` 返回 `HTTP 503 UNAVAILABLE` 改用 `numpy+ffmpeg` 程序化生成；实际查看 `bg-titanium-bench.png` 确为深冷钛黑横向拉丝纹理底台，带有自然暗角，无文字、水印或白底。
   - `AST-T7-MUSIC`（`music-120bpm.wav`）明确标注 `"provider": "procedural"`、`"license": "commercial-ok"`。
6. **HTML 实现与静态帧现象（`output_video.html`、`previews/contact-sheet.png`、`previews/v002-grid.png`）**：
   - `output_video.html` 采用单一 `gsap.timeline({ paused: true })` 与 `window.seekTo(sec)` 确定性控制，`document.fonts.ready` + `bgImg.decode()` 后置 `window.__ready = true`，支持 `?export=1` 隐藏 `#player-ui`，全本地资源无外链。
   - 视觉构图层面：16:9 横屏留白充足（左右 `96px–112px`、上下 `52px`），Act 1 左文右图平衡、字号对比明显（`98px` vs `26px` vs `18px`），Act 2 游标与读数（`v002-grid.png` `f138` `500 ms` / `f198` `2500 ms`）位置联动正确，Act 3 标签 `#rail-tag-a/b` 置于波形上方未压线，无边缘文字裁切或纯色廉价卡片（`AP-013`）。
   - 视觉缺陷实证：`contact-sheet.png` `f120 / f240 / f359 / f360 / f480` 切点滞后与 `f359–f360` 叠字重影；`v002-grid.png` `f258 / f318` 示波器波形端头截断；`contact-sheet.png` `f539 / f599` 与 `v002-grid.png` `f555` Act 5 缺少十字校准线物象且展示研发验证字样。

---

## 四、【静态审片与听感未覆盖范围声明】

1. **动态插值未覆盖**：本次复核仅基于 `previews/contact-sheet.png`（27 帧抽样）、`previews/v002-grid.png`（10 帧抽样）、`assets/art/bg-titanium-bench.png` 与源码/质检 JSON 进行审阅，**未实际连续播放 `exports/v001.mp4` 检验逐帧动态插值**（例如 Act 4 `12.0s` 舞台微震 `x: 4` 的实际观感顺滑度、齿轮步进阻尼手感、波形匀速滑移与呼吸节奏的实时流畅度均未通过动态播放验证）。
2. **人耳听感未覆盖**：本次复核仅核对了 `checks/output.json` 的客观声学指标（`-16.0 LUFS`、`LRA 0.9`、`-1.1 dBTP`、无削波与中段静音）及 `assets/assets.json` 描述，**未对 `exports/v001.mp4` 或 `assets/audio/music-120bpm.wav` 进行人耳实际试听**，无法判断 120 BPM 音色质感、编曲层次、声画拍点主观耦合度及听觉舒适度。

---

## 五、问题处置与复验结果（T8.1 定向修订 · `v002`）

针对上述 4 项重要问题与微调建议，已完成逐项修复并通过 `studio.py` 重新规划、装配与导出 `exports/v002.mp4`（[v002.mp4](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S3-VISUAL-16X9/exports/v002.mp4)）：

| 编号 / 类别 | 原问题摘要 | 处置与修复措施 | 复验结果 |
| :--- | :--- | :--- | :--- |
| 重要 #1 | 转场叠化滞后导致重拍错位及 Act 3→4 叠字重影 | 在 `output_video.html` 将 4.0s / 8.0s / 12.0s / 16.0s 切换全部改为 `T - 0.14s` 提前收束、并于 `T - 0.01s` 置 `visibility: "hidden", opacity: 0`，于正拍 `T` 零重叠切换显形 | 已在 `v003-grid.png` 与 `contact-sheet.png`（`f120 / f240 / f359 / f360 / f480`）逐帧确认零叠影、首帧即见新幕 |
| 重要 #2 | Act 3 双频示波器波形水平平移截断 | 将 `wavePath()` 采样扩展至 `x ∈ [-240, 1968]` 并以 SVG `<clipPath id="scope-clip">` 严格裁剪在 `[0, 1728]` 视窗内 | 已在 `v003-grid.png`（`f240 / f285`）与 `contact-sheet.png`（`f259..f339`）确认波形全程贯通无断尾 |
| 重要 #3 | Act 5 偏离记忆点、含工程测试词与 3.5s 静止未闭环 | 清除验证文案，改为 `OPTICAL CHRONOMETRY LAB // PHASE CALIBRATED · 120 BPM`；在 Act 5 保留 `#vernier-beam` 居中，并新增 `#act5-crosshair-svg` 微距校准十字准星与同心微刻度，随五拍收敛定格 `1.6s` | `checks/output.json` 终检 `static-run` 由 `3.5s (needs-review)` 降为 **`1.9s (pass)`**，并在 `storyboard.json` 明确标注 `endingHoldNote` |
| 重要 #4 | `storyboard.json` 仅展开首小节拍点且 `S001 cues` 错位 | 补齐 600 帧全部 40 拍 `beats`，并将 `S001.cues` 同步为 `0 (poster-lock)`、`15 (ray-in)`、`30 (prism-refract)`、`60 (gear-step)` | `studio.py plan --force` 后复跑 `studio.py plan` 命中 `emit_timing`（`cacheHit: true`）且与 HTML 时间轴一致 |
| 微调 #1–#3 | `.mono-big` 衬线割裂、次级文偏暗、误差未归零等 | 改用高字重等宽数字、`.act-sub` 提亮至 `#A5B2C4`、Act 4 右侧误差值按前 3 拍 `1.80 → 0.45 → 0.00 ms` 收束归零，Act 4 棱镜对齐镀膜渐变 | 已在 `v003-grid.png` 与 `contact-sheet.png`（`f360 / f379 / f399`）确认生效 |

### 最新成片与终检指标（`v002`）
- **最新导出**：`exports/v002.mp4`（`sha256: 16df720f60ac7876c9df809f684034a61326121b3651e67888c480e517eaaecd`，导出耗时 `219.54s`；历史版 `v001.mp4` 完好保留）
- **媒体终检（`checks/output.json` 状态：`pass`）**：**11/11 项全部 `pass`**（`spec: 1920x1080@30.0 h264 yuv420p`、`duration: 600` 帧、`audio-present: true`、`decode: 0 错误`、`loudness: I=-16.0 LUFS / LRA=0.9 / TP=-1.1 dBTP`、`clipping: -1.1`、`silence: []`、`edge-silence: head=0.0s / tail=0.082s`、`first-frame: 0.0308`、`static-run: 1.9s (f543..599)`、`blank-run: []`）
- **缓存与资产清单复核**：`runs/cache-index.json` 全部产物 `sha256` 均为真实摘要、无 `"MISSING"`。静态审片与听感未覆盖声明与上文第四节一致，待人工验收确认。
