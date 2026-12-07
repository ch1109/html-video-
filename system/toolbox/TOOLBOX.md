# 开源工具箱目录（S7-I）

数据来源：`gh api`（2026-12-07）。评级为 **Claude 初评或实测结论**；trial → adopt 需按 `evals/` 评估单的实测结论报用户决定后才接入（「建议」列为评估后的建议，不等于已接入）。
本文件由 `scripts/toolbox_md.py` 从 `catalog.json` 生成，请勿手改。

评估流程：隔离环境安装（scratchpad 独立 venv / node 目录）→ 断网沙箱运行与遥测核查 → 在固定样本上与现有方案对照（质量、耗时、体积）→ 结论。

## 引擎

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 78.2k | Remotion License（自定义；≤3 人免费） | 2026-12-07 | **adopt** | — | React/TSX 程序化视频引擎 | 与 HyperFrames 并存（定制动效、Studio 逐帧调试） | Studio 页面查询 bugs.remotion.dev（只带版本号）；服务端已断网 | S7 已接入，见 ADR-010 | — |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 96.9k | Apache-2.0 | 2026-12-07 | **adopt** | — | HTML + GSAP 合成渲染引擎 | — | 有遥测与云端子命令，已经 _hf.py 关闭/拦截 | S0 起在用 | — |

## 动效

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | 43.7k | MIT | 2026-12-07 | **trial** | — | 数理/图解动画镜头（公式、坐标系、几何变换），渲染后作为素材 | 无（现有配方不擅长数学图解） | 纯本地；依赖 LaTeX/cairo，体积较大 | 可补齐数理解说类镜头 | — |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | 32.8k | MIT | 2025-09-01 | **trial** | — | 导入 Lottie 动态素材（设计师 AE 导出） | Remotion 可用 @remotion/lottie 逐帧驱动 | 纯本地；素材需授权 | 主仓 2025-09 起少更新，优先评估 dotlottie-web | — |
| [LottieFiles/dotlottie-web](https://github.com/LottieFiles/dotlottie-web) | 1.0k | MIT | 2026-12-07 | **trial** | — | Lottie/dotLottie 播放（WASM 渲染） | 同上 | 纯本地 | 活跃维护；需验证逐帧确定性 | — |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 120.6k | MIT | 2026-12-07 | **watch** | — | 3D 镜头 | Remotion 有 @remotion/three | 纯本地 | 暂无 3D 需求；需要时经 @remotion/three 接入 | — |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 34.2k | MIT | 2026-12-06 | **watch** | — | React 写 3D 场景 | 同上 | 纯本地 | 同上 | — |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | 20.8k | MIT | 2026-07-02 | **watch** | — | TS 程序化动画 | 与 Remotion 重叠 | 纯本地 | 主仓更新放缓（最近 2026-07） | — |
| [midrender/revideo](https://github.com/midrender/revideo) | 4.3k | MIT | 2026-07-15 | **watch** | — | Motion Canvas 分支，偏服务端渲染 | 与 Remotion 重叠 | 纯本地 | 同上 | — |
| [theatre-js/theatre](https://github.com/theatre-js/theatre) | 13.3k | Apache-2.0 | 2024-08-14 | **reject** | — | 可视化关键帧编辑 | Remotion Studio 已覆盖 | — | 2024-08 起停更 | — |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 75.6k | MIT | 2026-12-01 | **reject** | — | 网页动画库 | 与 GSAP 重叠 | — | 基于实时时钟，不适合逐帧确定性渲染 | — |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 36.2k | MIT | 2026-12-07 | **reject** | — | React 动画库 | 与 GSAP / Remotion interpolate 重叠 | — | 同上 | — |

## 剪辑与音频

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.6k | BSD-2-Clause | 2026-11-21 | **adopt** | — | 语音对齐 | — | 经 _privacy 离线 | S0 起在用 | — |
| [modelscope/FunASR](https://github.com/modelscope/FunASR) | 21.2k | MIT | 2026-12-07 | **adopt** | — | 中文 ASR 与对齐 | — | 经 _privacy 离线 | S0 起在用（默认对齐引擎） | — |
| [WyattBlue/auto-editor](https://github.com/WyattBlue/auto-editor) | 6.3k | Unlicense | 2026-12-07 | **trial** | — | 按静音/运动自动粗剪实拍或口播素材 | 无（现有流程不处理实拍粗剪） | 纯本地 | 用户提供实拍素材时有价值 | — |
| [adefossez/demucs](https://github.com/adefossez/demucs) | 3.7k | MIT | 2026-10-26 | **trial** | — | 参考片人声/BGM 分离 | 无 | 纯本地；依赖 torch，体积大 | 学习参考片音乐/口播节奏时有价值 | — |
| [nomadkaraoke/python-audio-separator](https://github.com/nomadkaraoke/python-audio-separator) | 1.5k | MIT | 2026-12-01 | **trial** | — | 多模型音源分离封装 | 与 demucs 二选一 | 首次运行会下载模型（需确认来源与离线缓存） | 同上 | — |
| [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | 5.8k | BSD-3-Clause | 2026-12-05 | **watch** | — | 参考片镜头切分 | 与 hyperframes measure cuts 重叠，做对照 | 纯本地 | 实测：在动态图形参考片上召回和精度都不如 HF measure cuts（抽帧判读见评估单）；只在实拍素材场景下值得重测 | [pyscenedetect.md](evals/pyscenedetect.md) |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | 27.3k | MIT | 2026-11-25 | **watch** | — | ASR | 与 FunASR / WhisperX 重叠 | — | 中文以 FunASR 为主，暂不需要 | — |
| [mifi/lossless-cut](https://github.com/mifi/lossless-cut) | 46.8k | GPL-2.0 | 2026-12-07 | **watch** | — | 桌面无损剪切工具 | — | 桌面 GUI | GPL；只作为外部工具列入目录，不集成 | — |
| [mltframework/shotcut](https://github.com/mltframework/shotcut) | 15.9k | GPL-3.0 | 2026-12-06 | **watch** | — | 桌面剪辑软件 | — | 桌面 GUI | GPL；同上 | — |
| [librosa/librosa](https://github.com/librosa/librosa) | 9.7k | ISC | 2026-12-06 | **reject** | — | 音乐节拍、段落检测（music 驱动项目） | 与 hyperframes beats 重叠，做对照 | 纯本地 | 实测：节拍 117.5 BPM、平均误差 25 ms、耗时 39.5 s，均不如 HF beats（120.1 BPM / 5 ms / 0.6 s）；段落检测漏 2/3 | [librosa.md](evals/librosa.md) |

## 风格学习

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | 93.9k | Apache-2.0 | 2026-12-03 | **trial** | — | 识别参考片屏幕中文字的位置、字号与出现节奏 | 无（现有 measure ink 对彩色背景失效） | 纯本地；首次需下载模型 | 风格学习的版面证据来源 | — |
| [lokesh/color-thief](https://github.com/lokesh/color-thief) | 13.7k | MIT | 2026-08-03 | **trial** | adopt | 从参考帧提取主色 | 无 | 纯本地 | 实测：52 帧 1.25 s，自动命中 STYLE-001 色板 6/8（OKLab 色差 <0.05）；建议 adopt，待用户决定 | [color-palette.md](evals/color-palette.md) |
| [danburzo/culori](https://github.com/danburzo/culori) | 1.3k | MIT | 2026-12-05 | **trial** | adopt | 颜色空间换算（OKLCH）、色差 | 无 | 纯本地 | 与 color-thief 一起评估：OKLab 色差与 OKLCH 换算；建议 adopt，待用户决定 | [color-palette.md](evals/color-palette.md) |
| [material-foundation/material-color-utilities](https://github.com/material-foundation/material-color-utilities) | 2.3k | Apache-2.0 | 2026-12-01 | **trial** | — | 量化取色 + 色调体系 | 与 color-thief 二选一 | 纯本地 | 同上 | — |
| [mlfoundations/open_clip](https://github.com/mlfoundations/open_clip) | 14.3k | MIT（GitHub 未识别） | 2026-12-01 | **watch** | — | 画面语义检索 | 现有语义检索为同义词表（clipEnabled=false） | 模型权重体积大 | 需求明确后再评估 | — |

## 字体

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [lxgw/LxgwWenKai](https://github.com/lxgw/LxgwWenKai) | 27.4k | OFL-1.1 | 2026-11-26 | **trial** | — | OFL 中文楷体字体 | 字体来源 | — | 作为风格可选字体登记，需按 tokens 流程核对 sha256 | — |
| [adobe-fonts/source-han-sans](https://github.com/adobe-fonts/source-han-sans) | 17.6k | OFL-1.1（GitHub 未识别） | 2025-06-25 | **watch** | — | 思源黑体（OFL） | 与已用 Noto Sans SC 同源 | — | 已有 Noto Sans SC | — |

## Agent skill

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | 8.9k | 未声明（同 monorepo Remotion License） | 2026-12-07 | **adopt** | — | Remotion 官方 Agent skills | — | 部分 skill 指示 npx / 联网 | 已按 v4.0.549 筛选收录为 remotion-avs（ADR-010 §3.4） | — |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 96.9k | Apache-2.0 | 2026-12-07 | **trial** | — | style-sampling、reverse-any-video 等风格/逆向方法论 | 与 ref_analyze 重叠 | 内置 `hyperframes events` 使用量上报并调用 HeyGen 云端 | 只摘取方法论，不原样安装 | — |
| [howseen-ai/claude-motion-design](https://github.com/howseen-ai/claude-motion-design) | 0.9k | MIT | 2026-10-04 | **trial** | — | 动效设计原则 skill | 与 director-craft 部分重叠 | 需通读确认无外传 | 挑出可迁移原则补进 director-craft | — |
| [digitalsamba/agent-video-toolkit](https://github.com/digitalsamba/agent-video-toolkit) | 3.0k | MIT | 2026-12-03 | **reject** | — | Agent 视频工具包 | — | 依赖云端模型，需外传 | 违背默认离线 | — |

## 索引

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | 3.5k | 未识别 | 2026-12-06 | **watch** | — | 视频类 Claude skills 索引 | — | — | 作为后续扫描来源 | — |
