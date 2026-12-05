# S0 底座与环境验证 — 技术设计（design.md）

> 状态：**draft，待用户确认**｜对应 requirements.md R1–R9

## 1. 工具链选型与分工（零自研渲染）

| 能力 | 采用 | 自研补充 | 理由 |
|---|---|---|---|
| 渲染 / 预览 / Studio | `hyperframes@0.10.15`（npm，仓库内锁定） | 无 | 已原生具备确定性逐帧渲染、Studio、时间线编辑 |
| 布局 / 运行时 / 对比度 / 音频源审计 | `hyperframes check --json` | 无 | 覆盖溢出、遮挡、WCAG、`sweep_static`、音频可读性 |
| 过程帧 | `hyperframes snapshot` / `keyframes`（开发时看） | `make_contact_sheet.py`（成片侧，与引擎无关） | 联系表必须基于**最终 MP4**，并按 storyboard Shot 标注 |
| Token 红线 | — | `compile_tokens.py`（编译 + lint） | HyperFrames 不认识我们的 `tokens.json` |
| 安全区 | `check --caption-zone`（实测是否支持多个区域） | 不足的部分由 `compile_tokens.py` 生成 `--caption-zone` 参数组 | 先复用，S0 实测后在 ADR 记录覆盖范围 |
| 媒体终检 | ffprobe + ffmpeg（`-f null`、`ebur128=peak=true`、`silencedetect`） | `check_output.py` | PRD 要求完整解码、响度、削波、静音 |
| 中文对齐 | 候选：FunASR（Paraformer + 字级时间戳）、WhisperX（wav2vec2 中文对齐） | `align_audio.py` 封装 | 已查实：`hyperframes transcribe` 对中文只给整句级时间（官方 captions.md），仅作对照 |
| 占位口播 | macOS `say -v Tingting`（本地、离线） | — | 不外传，标 `tts-preview`；`hyperframes tts`（Kokoro）中文能力作为备选对照 |
| 索引 | — | `sync_registry.py` | PRD §4.2 |
| 统一入口 | — | `studio.py doctor` | S3 再扩展其余子命令 |

隐私：所有 `npx hyperframes` 调用都经由 `tools/_hf.py` 封装，统一注入 `HYPERFRAMES_NO_TELEMETRY=1`，并以白名单拦截 `auth/share/publish/cloud/lambda/cloudrun/events/feedback` 子命令。AGENTS.md 增加一条隐私红线。

## 2. 目录增量（只建 S0 真正用到的）

```text
AI_Video_Studio_V2.2/
├── CLAUDE.md                     # @AGENTS.md
├── package.json                  # 锁定 hyperframes 版本
├── pyproject.toml                # Python 3.11 依赖与 pytest 配置
├── specs/S0-foundation/          # 本 spec
├── tools/
│   ├── _contract.py              # 统一返回契约 + runs/ 日志
│   ├── _hf.py                    # HyperFrames 调用封装（遥测关闭 + 子命令白名单）
│   ├── compile_tokens.py         # build / lint 两个子命令
│   ├── align_audio.py
│   ├── make_contact_sheet.py
│   ├── check_output.py
│   ├── sync_registry.py
│   └── studio.py                 # S0：doctor
├── tests/                        # pytest，含违规注入夹具
├── media/fonts/                  # 字体二进制不入库；入库 LICENSE + fonts.json(sha256)
├── system/decisions/ADR-001-s0-validation.md
├── system/registry/index.json    # 脚本生成
├── quality/LESSONS.md
└── projects/PROJECT-S0-SMOKE/
    ├── project.json
    ├── inputs/script.txt
    ├── style/tokens.json         # 项目临时 Token，不进入 styles/，避免伪造风格资产
    ├── plan/{audio-timestamps.json, storyboard.json}
    ├── composition/              # HyperFrames 工程（index.html, compositions/, assets/）
    ├── previews/contact-sheet.png
    ├── checks/                   # check / lint / output 报告 + review-report.md
    ├── runs/                     # 自动日志
    └── exports/v001.mp4          # 不入库
```

## 3. 统一返回契约（`tools/_contract.py`）

```json
{
  "tool": "check_output",
  "status": "pass | fail | blocked | needs-review",
  "runId": "RUN-20261205-153012-ab12",
  "artifacts": ["projects/PROJECT-S0-SMOKE/checks/output.json"],
  "issues": [{"code": "DURATION_MISMATCH", "severity": "blocking", "location": "exports/v001.mp4", "message": "…", "retryable": false}],
  "checks": [{"name": "decode", "state": "pass | fail | not-tested | not-applicable | needs-review", "value": null}],
  "metrics": {"durationMs": 812},
  "nextAction": "…"
}
```

- 结果写到 stdout，同时追加到 `<project>/runs/<runId>.json`；退出码：pass 为 0，fail 为 1，blocked 为 2。
- `runId` 由时间戳和随机后缀组成；`metrics.durationMs` 取真实计时，禁止手填。

## 4. `tokens.json` Schema（S0 最小版，S1 按真实参考扩展）

```json
{
  "$schema": "tokens.schema.json",
  "id": "TOKENS-S0-SMOKE", "version": "0.0.1", "status": "experimental",
  "canvas": {"width": 1080, "height": 1920, "fps": 30},
  "safeArea": {"top": 220, "bottom": 420, "left": 72, "right": 72, "captionBand": {"top": 1380, "bottom": 1560}},
  "typography": {
    "families": {"sans": {"name": "Noto Sans SC", "files": [{"weight": 400, "path": "fonts/NotoSansSC-Regular.otf"}, {"weight": 900, "path": "fonts/NotoSansSC-Black.otf"}], "license": "OFL-1.1", "fallback": []}},
    "scale": {"caption": 52, "body": 64, "title": 112, "display": 360},
    "minSize": 44, "lineHeight": {"tight": 1.1, "normal": 1.45}
  },
  "color": {
    "palette": {"ink": "#0E1116", "paper": "#F4EFE6", "accent": "#E4472B", "muted": "#8A8F98"},
    "scope": {"palette": "typography+graphics+background", "photos": "natural"}
  },
  "spacing": [8, 16, 24, 40, 64, 104],
  "motion": {"durations": {"fast": 0.25, "base": 0.5, "slow": 0.9}, "eases": {"enter": "power3.out", "move": "power2.inOut", "exit": "power2.in"}},
  "rules": {"forbidFontFamilies": "*-not-in-families", "forbidColorsOutsidePalette": true, "allowColorFunctions": ["transparent", "currentColor", "inherit"]}
}
```

### 编译产物 `tokens.css`（确定性：键排序，无时间戳）
- `@font-face`：每个字重一条，`src: url('../assets/fonts/…')`，由 build 把字体复制或链接进 composition 的 `assets/fonts/`
- `:root` 变量：`--canvas-w/h`、`--safe-top/bottom/left/right`、`--font-sans`、`--fs-caption/body/title/display`、`--fs-min`、`--color-*`、`--space-1..n`、`--dur-*`；缓动曲线以 `data-*` 或 JS 常量形式另行输出 `tokens.js`（GSAP 需要用 JS 读取）
- 工具类：`.safe-box`（绝对定位到安全区内）、`.caption-band`

### `lint` 规则（静态扫描 `composition/**/*.html|css`，跳过 `tokens.css` 本身）
| 规则码 | 检查 | 说明 |
|---|---|---|
| `TOKEN_FONT_UNAPPROVED` | 出现 `font-family` 但其值不是 `var(--font-*)`，也不在 families 中 | 定位到行号 |
| `TOKEN_COLOR_OUTSIDE_PALETTE` | 出现 `#hex`、`rgb()`、`hsl()` 字面量，且不在 palette（允许 alpha 变体） | SVG 的 `fill`/`stroke` 同样适用 |
| `TOKEN_FONT_SIZE_OUT_OF_RANGE` | 字面 `font-size: Npx` 中 N < minSize，或 N 不在 scale 与「scale×允许倍数」内 | 推荐写 `var(--fs-*)` |
| `TOKEN_CSS_MISSING` | 入口 HTML 没有引入 `tokens.css` | 阻断 |

安全区运行时检查：`compile_tokens.py zones` 根据 safeArea 生成上、下、左、右四个越界带，以及字幕带的 `--caption-zone` 参数。S0 实测 `hyperframes check` 能否同时接受多个 zone；如果只能接受一个，就按 zone 逐次调用 check（成本可接受，约 12 秒的片子），把结果合并进契约。

## 5. 对齐（`align_audio.py`）

- 输入：音频、`script.txt`、fps、`--engine funasr|whisperx|hf-transcribe`
- 流程：转写得到带时间的字或词 → 用 difflib 把字级时间投射到**原脚本字符序列**（R3.4）→ 标点继承前一个字的结束时间 → 生成帧区间（start 取 floor，end 取 ceil，保证 end > start）→ 输出 `{engine, model, fps, rounding, tokens[], diffs[], coverage}`
- 引擎实现：各引擎的调用分别放在独立函数里，缺依赖时返回 `blocked`，不伪造结果
- 单测：用伪造的引擎输出测试投射算法和帧换算（纯函数）；真实引擎在 S0 实测时手动跑

## 6. 冒烟样片导演设计（技术冒烟，非审美目标）

- 脚本（虚构，约 12 秒）：「新政策第三条明确提出，重点支持五类科技企业。这五类企业，将获得专项资金和税收优惠。」
- **SC-01「条款→数字→标题」**（`route: R3`，`sharedElements: ["sc01-doc", "sc01-highlight", "sc01-num5"]`）
  - **S001**（脚本第 1 句）：程序生成的素材做背景，「示例文件」纸面卡片推入，条款行逐字出现；读到「五类」时，高亮条从左向右扫过；`num-5` 先作为条款里的一个字出现
  - **S002**（脚本第 2 句）：`sc01-num5` 从条款行中「脱离」，放大并位移到标题位，成为「5 类科技企业」的大数字；文件卡片退后、虚化；底部字幕按字级时间分组出现
- 时间：Shot 边界取第 1 句最后一个字的 `endFrameExclusive`；高亮起点取「五」字的 `startFrame`；提取起点取 S002 的起始帧
- 本地素材：`ffmpeg -f lavfi` 生成 6 秒低对比度暖色噪点或渐变纹理视频 `AST-s0-texture-01.mp4`，静音，登记进项目素材清单
- 实现约束：`fromTo`、paused timeline、host/root/timeline 同 id、ID 加前缀，`tokens.css` 和 `tokens.js` 由入口引入

## 7. 联系表（`make_contact_sheet.py`）

- 输入：MP4 + storyboard；每个 Shot 按 `intensity`/`complexity` 决定采样数（普通 3 帧，复杂 6–9 帧，在区间内均匀分布，含首帧、末帧前一帧）
- `ffmpeg -ss <t> -frames:v 1` 逐帧取图后，用 `drawtext`（字体用 Noto Sans SC）叠加 `S001 f123 00:04.10`，再用 `tile` 拼图；输出 PNG 和 sidecar JSON（各帧时间与所属 Shot）
- 不依赖 HyperFrames，适用于任何引擎的成片

## 8. 媒体终检（`check_output.py`）

| 检查 | 命令 | 判定 |
|---|---|---|
| spec | `ffprobe -show_streams -show_format -of json` | 宽高、fps（r_frame_rate）、编码，与 `project.json.delivery` 一致 |
| duration | 同上 | 与 `storyboard` 总帧数相差 ≤ 1 帧 |
| audio-present | streams | 口播项目必须有；silent 项目为 not-applicable |
| decode | `ffmpeg -v error -i x -f null -` | stderr 为空 |
| loudness | `ebur128=peak=true` | 记录 I/LRA/TP；目标 −16±2 LUFS，TP ≤ −1 dBTP（S0 暂定，风格可覆盖）；超出时为 needs-review 而非 fail，因为 S0 没有批准的音频规范 |
| clipping | astats 的 `Peak level` / TP ≥ 0 dBFS | 为 fail |
| silence | `silencedetect=n=-45dB:d=1.0` | 中段出现非预期静音时为 needs-review |

## 9. 测试策略（TDD）

- 纯函数优先：Token schema 校验、CSS 生成、lint 正则、帧换算、对齐投射、采样点计算、ffprobe JSON 解析，全部有单测
- 集成测试：用 ffmpeg `lavfi` 现场生成 2 秒测试视频和音频（含削波版本、静音版本），验证 `check_output` 的 pass/fail 分支
- 违规注入夹具：`tests/fixtures/bad_composition/` 包含四类违规，断言规则码和行号
- `pytest` 不联网、不调用 HyperFrames；HyperFrames 相关验证在冒烟项目里实跑，并记录进 ADR

## 10. 风险与回退

| 风险 | 应对 |
|---|---|
| FunASR、WhisperX 在 macOS arm64 上安装失败 | 先保证 FunASR 可用；两者都失败时，以 `hf-transcribe` 句级时间 + 按字数均分作为**降级**，标 `needs-review`，并写入 ADR |
| HyperFrames 中文字体测量或换行异常 | 在 ADR 记录；必要时加 `fitTextFontSize`，同时确保不跌破 `minSize` |
| `--caption-zone` 只接受一个区域 | 按 zone 多次调用，合并结果 |
| 渲染耗时过长 | 迭代时用 `--quality draft`，最终用 `delivery` |
