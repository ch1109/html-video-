# ADR-001 S0 底座与环境验证

- 状态：**已接受**（2026-12-05 用户确认 v007 技术冒烟通过；技术通过 ≠ 审美验收）
- 日期：2026-12-05
- 关联：`specs/S0-foundation/`、`projects/PROJECT-S0-SMOKE/`、PRD §18 S0 门禁、§22

## 1. 结论

1. **锁定 HyperFrames 0.10.15 为 HTML 路线主渲染底座**（`package.json` 精确版本）。理由：lint/check/render 全部实测可用；check 的布局、平台安全区、对比度、运动断言、缺失素材检测在违规注入中各自命中；渲染约 7 秒/12.5 秒片，且**同一工程两次渲染逐字节一致**（v003 与 v004 的 sha256 相同），可以作为回归基线。升级须另立 ADR，并重跑 `scripts/s0_injection.py` 和冒烟渲染比对。
2. **默认对齐器：FunASR `fa-zh` 强制对齐，配 `hyperframes transcribe` 做内容核对**。三引擎实测精度见 §4。
3. **交付渲染一律走 `tools/render.py`**：只有处于 `checked` 状态且检查报告指纹与当前工程一致时才允许渲染。直接调用 `hyperframes render` 会绕过门禁，只能用于预览。
4. S0 技术门禁全部通过，**可以进入 S1**；前提条件见 §10。

## 2. 环境

| 项 | 版本 / 说明 |
|---|---|
| 机器 | Apple M4 Max（14 核），macOS 27.0.1 |
| Node | 24.9.0 |
| HyperFrames | 0.10.15（项目内 `node_modules`，遥测已关） |
| GSAP | 3.15.0，本地 vendor（默认走 CDN，已改） |
| FFmpeg | 7.1.1（doctor 提示其响度实现以 8.0.1 为参照，跨版本比较 LUFS 时需注意） |
| Python | 3.11.13（uv，`.venv`）；WhisperX 隔离在 `.venv-whisperx` |
| FunASR | 1.4.29，torch 2.15.0 |
| WhisperX | 3.8.6，pyannote.audio 4.2.0，torch 2.8.0 |
| whisper.cpp | 1.9.6（brew，供 `hyperframes transcribe`） |
| 字体 | Noto Sans SC Regular / Black，OFL-1.1，sha256 登记于 `media/fonts/fonts.json` |

## 3. 冒烟样片

- 项目：`projects/PROJECT-S0-SMOKE/`；1 个 Scene，2 个 Shot：条款高亮 → 数字「五」脱离条款，放大位移为标题「5」（共享 DOM `#sc01-num5`）。
- 交付候选：`exports/v007.mp4`（sha256 `7fb5057ec4a953a1…`）。1080×1920，30fps，333 帧（11.1 s），h264/yuv420p，AAC 立体声；-16.1 LUFS，TP -4.5 dBTP；首尾静音 0.511 s / 1.154 s；最长画面静止 1.9 s。
- 联系表：`previews/contact-sheet.png`（含转场加密采样）。
- 版本链：
  - v001：响度 -13.0 LUFS（单声道口播被上混为立体声，响度 +3 LU）
  - v002：修正口播
  - v003：换 FunASR 时间轴
  - v004：经门禁化入口重出（与 v003 字节一致）
  - v005：按第 1 轮复核修订：首帧可读、卡片收进安全区、尾留缩短、字幕按词边界拆分
  - v006：按第 2 轮复核修订：五→5 先让位再变形
  - v007：按第 3 轮复核修订：换字不交叉淡变；标题整行淡入，f199 完整，早于口播结束

| 步骤 | 命令 | 耗时（实测） |
|---|---|---|
| Token 编译 / lint | `tools/compile_tokens.py build|lint` | < 1 s |
| 对齐（FunASR + 内容核对） | `tools/align_audio.py --engine funasr` | 5–6 s |
| 时间轴 | `tools/emit_timing.py --project P [--rebase]` | < 1 s |
| check（含快照、平台安全区、字幕带、运动断言、稳态对比度） | `tools/hf_check.py --project P` | 约 48 s（主检查约 18 s + 稳态对比度 2 次） |
| 渲染 | `tools/render.py --project P` | 报告 7.3 s / 墙钟 8.5 s；**首次冷启动墙钟 131 s** |
| 联系表 / 终检 | `make_contact_sheet.py` / `check_output.py` | 数秒 |
| 违规注入全套（8 例） | `scripts/s0_injection.py` | 6 分 34 秒（加入稳态对比度前为 2 分 50 秒） |
| 复核包 | `tools/review_packet.py --project P [--previous R]` | < 1 s |
| 单元测试 | `.venv/bin/pytest` | 121 项，约 4 s |

日志：`projects/PROJECT-S0-SMOKE/runs/`（每次工具运行的契约 JSON）、`checks/render-v00x.log`、`checks/align/*.stderr.log`。

## 4. 对齐器选型（R3.3）

参照基准：音频中标点处的真实停顿（`silencedetect -40dB / 60ms`）。字尾应落在静音起点，下一字的字首应落在静音终点。这个检查与引擎无关，已固化为 `align_audio` 的 `pause-agreement` 检查项。

| 引擎 | 模型 | 停顿边界平均误差 | 最大误差 | 用时 | 结论 |
|---|---|---|---|---|---|
| FunASR | `funasr/fa-zh`（强制对齐，38M） | **46 ms** | **2.4 帧** | 5–6 s | 默认 |
| WhisperX | small + wav2vec2-xlsr-53-zh | 177 ms | 6.4 帧 | 6.1 s | 备选 |
| hf transcribe | whisper.cpp small | 277 ms | 18.3 帧 | 1.4 s | 只做内容核对 |

- 用旧时间戳（hf transcribe）编排的分镜，换成 FunASR 后 7 个 cue 全部被 `CUE_ANCHOR_DRIFT` 检出，「税」最多偏 19 帧。`emit_timing --rebase` 按锚点重新推导 cue 和镜头边界，并校验锚点文字，防止脚本改动后发生静默错位。
- **强制对齐的盲区**：它以脚本为输入，录音念错了也照样「覆盖率 1.0」。所以 FunASR 后面固定跟一道 ASR 内容核对：实测把「第三条」念成「第四条」的音频，被核对出 `三→四`，结果为 needs-review。数字念错属于事实错误，不能按比例放行（37 字错 1 字，覆盖率 0.97，旧规则会判 pass，已修正）。
- 三个引擎都在 macOS `sandbox-exec` 禁止外网的条件下实跑通过，证明离线可用。

## 5. 检查能力实测

| 能力 | 结果 | 备注 |
|---|---|---|
| `hyperframes lint` | 可用 | 对 `fontSize` 做动画会报 `gsap_non_transform_motion`，改用 scale |
| check · 布局 / 溢出 | 命中 | 注入用例 `text_box_overflow` 定位到 `#sc01-tag-fund @ 8.083s` |
| check · 平台安全区 `--safe-zone` | 只发 warning | 由 `hf_check.py` 升级为阻断 `PLATFORM_SAFE_ZONE`；tokens 安全区取 TikTok/Reels/Shorts 交集（左 120、右 192；y≥840 时右界收窄到 780） |
| check · `--caption-zone` | **每次只认一个**，多个时最后一个生效 | 字幕带占用这唯一的名额；品牌边距需要时每条单独跑（`--brand-zones`） |
| check · 运动断言 `*.motion.json` | 可用；没有该文件时 motion 显示为未启用 | 由 storyboard 的 cue `verify` 自动推导 `appearsBy`（秒数 = cue 帧 / fps + 余量） |
| check · 对比度 | 可用，但**每次最多采 5 个时刻**，且从含过渡采样的网格中均匀抽取 | v006 的 6 条 warning 全部出自卡片退场末尾（元素近乎透明），属过渡态误报类型。现由 `hf_check` 按帧号另采稳态帧，即每个 cue 的前一帧和末帧，5 个一组单独跑 check，不带 `--at-transitions`，结果记为 `contrast-steady`。最初取 cue+15 帧，第 4 轮复核发现会落在高亮扫过、标题未出现的中途，已改。v007 稳态 8 个时刻 36 个元素全部通过 |
| check · 缺失素材 | 命中 | `missing_local_asset`、`audio_src_not_found` 加 404 |
| check · 色板 / 未批准字体 | **不覆盖色板** | 色板外颜色只有 `compile_tokens lint` 能拦；未批准字体两者都能拦 |
| check 未覆盖：字幕孤字折行 | 人工看快照才发现 | 改为按字幕带宽度和 jieba 词边界拆分（「将获得专项资金 / 和税收优惠」） |
| `transcribe` | 可用 | 输出**繁体**，transcript.json 写在音频同目录（已改为复制到临时目录运行）；stdout 只含整句 |
| 渲染确定性 | 逐字节一致 | 可做回归比对 |
| ffmpeg `freezedetect` | **被背景颗粒骗过**，全片检不出静止 | `check_output` 改用缩到 270×480、帧差 > 16 灰阶的变化像素统计，求最长静止段（`static-run`，> 2.5 s 记 needs-review） |
| 首尾静音 / 首帧 | `silencedetect d=1.0` 测不到短静音 | 首尾静音改为 50 ms 精度；首帧亮像素占比 < 0.5% 记 needs-review（平台封面） |

## 6. 违规注入（R6 / AT-04 子集）

报告：`projects/PROJECT-S0-SMOKE/checks/injection-report.json`。每个用例使用独立副本，在 v007 工程（指纹 `sha256:c58b2d6f…`，与成片渲染来源指纹一致）上重跑，8 个用例全部符合预期：

| 用例 | 拦截者 | 定位 | 渲染 |
|---|---|---|---|
| 对照组（不注入） | — | — | 正常渲染 |
| 未批准字体 | tokens lint `TOKEN_FONT_UNAPPROVED`，check `font_family_without_font_face` | `sc01.html:7` | 阻断 |
| 色板外颜色 | tokens lint `TOKEN_COLOR_OUTSIDE_PALETTE` | `sc01.html:122` | 阻断 |
| 文字溢出 | check `text_box_overflow` | `#sc01-tag-fund @ 8.083s` | 阻断 |
| 安全区越界 | check → `PLATFORM_SAFE_ZONE` | `#sc01-tag-fund @ 8.083s` | 阻断 |
| 删除视频素材 | check `missing_local_asset` / 404 | `<video>` 引用路径 | 阻断 |
| 删除音频素材 | check `audio_src_not_found` / 404 | `<audio>` 引用路径 | 阻断 |
| 检查通过后再改工程 | `render.py` `STALE_CHECK` | 工程指纹不一致 | 阻断 |

## 7. 隐私与安全（实测发现）

- HyperFrames：已执行 `telemetry disable`，并经 `tools/_hf.py` 注入 `HYPERFRAMES_NO_TELEMETRY=1`；外传类子命令被拦截（有单测）。
- **pyannote（WhisperX 依赖）默认开启 OpenTelemetry**：S0 首次运行 WhisperX 时已向 `otel.pyannote.ai` 建立连接。按其源码，上报字段为模型/管线来源、版本、随机会话 ID、处理时长和说话人数统计，**不含音频或文本内容**。发现后立即终止进程，新增 `tools/_privacy.py` 统一设置 `PYANNOTE_METRICS_ENABLED=0`、`HF_HUB_DISABLE_TELEMETRY=1` 等变量；模型已缓存时默认离线（`HF_HUB_OFFLINE=1`），需要下载时必须显式传 `--allow-download`。
- transformers 在已有 `pytorch_model.bin` 时仍会再拉一份 1.2 GB 的 `model.safetensors`：离线模式可以阻止。
- 外部下载一律视为不可信：nltk `punkt_tab` 因本机代理的虚拟 IP（198.18.x）被 nltk 自带的 SSRF 防护拒绝，改为 curl 手动下载，检查包内只有 `.tab/.txt` 纯文本后再安装。
- **S1 前审计 HyperFrames 子命令（0.10.15）**：
  - `reverse start` 会向 HeyGen 云端登记会话，并引导 `auth login`；
  - `audio` 的 describe 会把音轨分离出的各声部上传给 HeyGen 的大模型接口。

  原先的黑名单漏掉了 `reverse`，因此 `_hf.py` 改为本地子命令白名单，未知或新增的子命令默认拒绝。`measure`、`audio`、`diff`、`transcribe`、`beats` 一律在 `sandbox-exec` 断网沙箱中运行，只放行本机回环；实测 curl 被阻断，`transcribe` 和 `measure` 正常。依赖 Chrome 的命令（check、render、snapshot）放进嵌套沙箱会崩溃（SIGTRAP），它们只处理自有工程，靠白名单和关闭遥测约束。
- ModelScope 在本机网络下载停滞（约 46 kB/s 后中断），FunASR 改走 HuggingFace；但 HF 上的 `funasr/paraformer-zh` 是不带时间戳预测器的普通 Paraformer，因此改用 `fa-zh`。

## 8. 其他踩坑（已修复）

- 单声道口播被 HyperFrames 上混为立体声后响度 +3 LU：口播应按交付声道布局（立体声）做两遍 loudnorm。
- funasr 和 whisperx 向 stdout 打印内容，污染了统一契约 JSON：已改为重定向到 stderr。
- 状态机曾允许主线静默倒退（awaiting_review → checked）：现在必须经 `revising` 并写明原因（`STATE_BACKWARD` / `NOTE_REQUIRED`）。
- zsh 不会对 `${x:+--note "$y"}` 分词，导致参数粘连：脚本里不要依赖这种写法。
- ffmpeg `metadata=print:file=pipe:1` 不输出任何内容，须写临时文件再读回。
- 检查报告曾只记问题、不记执行了哪些检查：tokens lint 在没有扫描到文件时也判 pass。现在每条规则单独一项检查，没有扫描到文件时记 not-tested。

## 9. 独立复核（T5，R8）

复核员是干净上下文的子代理，只读 `tools/review_packet.py` 生成的复核包和成片，不读工程、计划和代码。报告开头都标明「技术冒烟，非审美验收」。每一轮的结论我都逐帧核实过，再决定怎么改。

| 轮次 | 版本 | 复核员发现（核实属实） | 处理 |
|---|---|---|---|
| 1 | v004 | 首帧黑屏；片尾 2.5 s 无声静止；字幕孤字折行；tokens lint 无检查项也判通过；复核包缺覆盖说明 | v005：首帧即显示主体；尾留上限与 `edge-silence`、`first-frame`；lint 逐规则检查项 |
| 2 | v005 | 五→5 位移时与正文叠字（「第三5」）；开头静音被报成 0（检测精度 1 s）；误以为安全区和字幕未检查 | v006：先让位再变形；首尾静音 50 ms 精度；复核包工具化，附覆盖范围、注入反例、成片哈希 |
| 3 | v006 | 「5五」原位交叉淡变重影 6 帧；标题擦除停在半字，f216 才完整，晚于口播；对比度采样落在过渡帧、超出末帧；没有画面静止检查 | v007：换字先淡出再淡入；标题整行淡入（f199 完整）；`contrast-steady`；`static-run`；复核包附尾留声明与运动断言 |
| 4 | v007 | 过渡重影 0 帧、标题早于口播约 5 帧完整，均判已解决；「稳态」采样有 2 个点在动画中途；尾留「约 2 秒」未说明起算点 | 稳态改为每个 cue 的前一帧；尾留说明写明规则出处（craft `line_unread`：片尾最后一行在屏 ≥ 2 s，从可见起算）：从可见算在屏 2.03 s，从完全静止算 1.67 s |

结论：第 4 轮判定「可以作为技术冒烟通过」，评分为信息准确性 4、可读性 4、版式与安全区 4、动效叙事 4、风格一致性 4、完成度 4（仅用于诊断）。机制本身有效：每一轮都发现了程序检查漏掉的问题，其中 4 项随后变成了程序检查（`edge-silence`、`first-frame`、`contrast-steady`、`static-run`）。

复核员能力边界：只能看离散帧和音频包络。连续运动、缓动曲线、听感、逐字音画同步都验证不了；注入回归也只能依据复核包里的自述。

## 10. 局限与进入 S1 的前提

局限：
- 口播是 macOS TTS 占位（Tingting），背景是程序生成的纹理，风格 tokens 是项目内临时值。**本片不代表任何审美水准。**
- 独立 Reviewer 只能看静态帧，无法感知连续运动和声音；运动只由 motion 断言和加密联系表间接验证。
- FunASR `fa-zh` 只针对普通话训练；中英混读、方言、背景音乐下的精度未测。
- 平台安全区以 HyperFrames 内置预设为准，未在真机 App 上核对。品牌安全区检查（`--brand-zones`）在 S0 中为 not-applicable，越界负例只有一个 80 px 的明显越界，边界级越界（1–8 px、字幕带、y≥840 时右界收窄）未覆盖。
- 第 4 轮复核留下的审美问题，交给 S1 处理：
  - 开头 f46–f100 停留 1.83 s，期间卡片正文与字幕重复同一句话；
  - 卡片内换字时有约 4 帧「5」呈深褐色，与前一字之间留有空隙；
  - 尾部 1.1 s 停留只有说明，没有收尾动作。

进入 S1 的前提（2026-12-05 均已满足）：
1. ✅ 用户确认 v007 技术冒烟通过（不涉及审美）。
2. ✅ 标杆参考片已放入 `inbox/`（544×960、23 fps、379 s）。用途和授权边界写进 S1 spec 待确认。
3. ✅ 4 处文档矛盾按建议修正：
   - DOCUMENTATION §8.5：粗剪口播改为可选模式；
   - golden-examples：去掉固定 3–5 个候选；
   - revise-video：「两轮升级人工」限定为确定性故障；
   - PRD §3.2：`reverse-any-video` 注明是 skill（另发现同名流程的 CLI `reverse start` 会外传，已拒绝）。
4. ✅ S1 继续使用 TTS 占位配音。
