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
| [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | 43.7k | MIT | 2026-12-07 | **adopt** | — | 数理/图解动画镜头（公式、坐标系、几何变换），渲染后作为素材 | 无（现有配方不擅长数学图解） | 纯本地；依赖 LaTeX/cairo，体积较大 | S8-J4b 已接入：Manim CE 0.22.1（35 个依赖按哈希锁定，pycairo 用 Homebrew cairo 编译）+ TinyTeX v2026.12.04（sha256 锁定，含 ctex/xeCJK）；断网沙箱 + --silent（关闭每次渲染后的 PyPI 版本检查）；中文 Text（OFL 字体）+ LaTeX + ctex 中文公式实测 4.3 s 出透明 ProRes 4444 | — |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | 32.8k | MIT | 2025-09-01 | **adopt** | — | 导入 Lottie 动态素材（设计师 AE 导出） | Remotion 可用 @remotion/lottie 逐帧驱动 | 纯本地；素材需授权 | S8-J3 已接入：html-director 内联 animationData + goToAndStop 实测确定；@remotion/lottie 已安装未做渲染实测 | — |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 120.6k | MIT | 2026-12-07 | **adopt** | — | 3D 镜头 | Remotion 有 @remotion/three | 纯本地 | S8-J3 已接入：html 引擎按 vendorLibs 复制 + import map；remotion 经 @remotion/three。两引擎真实渲染同帧两次逐字节一致（tests/test_motion_libs.py） | — |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 34.2k | MIT | 2026-12-06 | **adopt** | — | React 写 3D 场景 | 同上 | 纯本地 | S8-J3 已接入（@remotion/three 依赖）：ThreeCanvas 真实 still 两次一致 | — |
| [greensock/GSAP](https://github.com/greensock/GSAP) | 32.0k | GSAP Standard License | 2026-11-04 | **adopt** | — | 时间线动画库（hyperframes 合成使用） | — | 纯本地 | 已在用：assemble 复制 gsap 3.15.0 到 assets/vendor；GSAP Standard License（免费，非 OSI） | — |
| [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks) | 1.4k | MIT | 2026-11-18 | **adopt** | — | three.js 粒子与 VFX 系统 | 需配合 three.js；随机数须改为固定种子 | 纯本地 | S8-J3 已接入（连同 quarks.core）：粒子按种子随机重放到目标时间，html-director 真实渲染两次一致 | — |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | 3.0k | Zlib | 2026-11-22 | **adopt** | — | three.js 后期（bloom、景深、色调） | — | 纯本地 | S8-J3 已接入：html-director bloom 实测；remotion 用 useMemo + useFrame(…,1) 手动合成（示例 tests/fixtures/remotion_three_scene.tsx） | — |
| [cocopon/tweakpane](https://github.com/cocopon/tweakpane) | 4.8k | MIT | 2026-03-15 | **adopt** | — | 参数滑杆面板（预览页调参，不进入渲染） | — | 纯本地 | S8-J3 已接入复制（仅预览调参，不进入渲染路径） | — |
| [storytold/effectcraft](https://github.com/storytold/effectcraft) | 9.6k | MIT OR Apache-2.0 | 2026-12-07 | **adopt** | — | Rust 写的动效与合成工具 | 与现有引擎功能重叠，视 CLI 能力接入 | 低：依赖树中只有 craft-update（GUI 更新检查）用到 HTTP 客户端，CLI 渲染路径不调用；脚本联网默认被偏好关闭；运行时再加断网沙箱 | S8-J4d 已接入：commit 661bb73e（0.26.0）在隔离的 Rust 1.95.0 工具链下，先 cargo fetch --locked，再在断网沙箱内离线编译 effectcraft-cli（574 个 crate，4 分 50 秒）；headless JSX 建合成 → ProRes 4444 透明，中文 OFL 字体经 EFFECTCRAFT_FONT_DIRS 生效，两次渲染逐帧 md5 一致，30 帧 640×360 约 0.25 s；桌面 GUI 未编译 | — |
| [blender/blender](https://github.com/blender/blender) | 23.2k | GPL-2.0-or-later | 2026-12-07 | **adopt** | — | 3D 建模、动画、渲染（命令行渲染素材） | — | 离线渲染；外部资产库不用 | S8-J4a 已接入：Blender 5.3.0（官方 dmg，sha256 锁定）装到 ~/.avs-tools；断网沙箱 + --offline-mode 渲染，EEVEE 可用 GPU；透明序列→ProRes 4444 登记素材（实测 12 帧 2.8 s） | — |
| [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) | 37.7k | GPL-3.0 | 2026-12-04 | **adopt** | — | 让 Claude 通过 MCP 操作 Blender | 交互式辅助，不进入工作台 Agent 白名单 | 默认连接 PolyHaven、Sketchfab、Hyper3D 并带遥测：须全部关闭 | S8-J4a 已安装（commit 69efd711）：外部资产与生成开关默认关、启动器关遥测；断网沙箱内 MCP 握手列出 12 个工具；2026-12-08 按用户决定以 user 级注册到 Claude Code（claude mcp add blender -s user）；装的版本缺上游 config.py，遥测与轨迹上传（含截图）无法初始化，启动器另设关闭遥测环境变量；仅供用户交互使用，不进工作台 Agent | — |
| [theatre-js/theatre](https://github.com/theatre-js/theatre) | 13.3k | Apache-2.0 | 2024-08-14 | **trial** | — | 可视化关键帧编辑 | Remotion Studio 已覆盖 | — | S8：@theatre/core 0.7.2 已安装锁版本；2026-12-08 渲染实测通过（tests/test_motion_libs.py::test_remotion_theatre_keyframes_follow_frame）：手写导出格式关键帧，Remotion 内每帧写 sequence.position=frame/fps 后同步读 obj.value，同一帧两次 still 逐字节一致，第 0/15/30/45 帧方块位置与线性插值相差 <3 像素；core 包内无 fetch/XHR/sendBeacon。上游 2024-08 起停更；@theatre/studio 为 AGPL 不入依赖，没有 studio 只能手写或另行导出关键帧 JSON，所以收益有限，评级仍为 trial，是否 adopt 待用户决定 | — |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | 20.8k | MIT | 2026-07-02 | **watch** | — | TS 程序化动画 | 与 Remotion 重叠 | 纯本地 | 与 Remotion 功能重叠；S8 非目标：不做第四引擎（用户清单中出现，已记录） | — |
| [midrender/revideo](https://github.com/midrender/revideo) | 4.3k | MIT | 2026-07-15 | **watch** | — | Motion Canvas 分支，偏服务端渲染 | 与 Remotion 重叠 | 纯本地 | 同上 | — |
| [LottieFiles/dotlottie-web](https://github.com/LottieFiles/dotlottie-web) | 1.0k | MIT | 2026-12-07 | **reject** | — | Lottie/dotLottie 播放（WASM 渲染） | 同上 | 纯本地 | S8 实测：默认从 jsdelivr/unpkg 下载 wasm 渲染器（违反离线），且由 requestAnimationFrame 驱动；lottie-web 已覆盖（.lottie 解包即 JSON） | — |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 75.6k | MIT | 2026-12-01 | **reject** | — | 网页动画库 | 与 GSAP 重叠 | — | 基于实时时钟，不适合逐帧确定性渲染 | — |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 36.2k | MIT | 2026-12-07 | **reject** | — | React 动画库 | 与 GSAP / Remotion interpolate 重叠 | — | 同上 | — |
| [pmndrs/react-postprocessing](https://github.com/pmndrs/react-postprocessing) | 1.9k | MIT | 2026-10-21 | **reject** | — | react-three-fiber 后期效果（Remotion + @remotion/three） | — | 纯本地 | S8 实测：Remotion 渲染时 <EffectComposer> 异步组装通道，错过每帧唯一一次 advance，输出空画面；改用原生 postprocessing 手动合成（已验证） | — |

## 剪辑、音频与素材处理

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.6k | BSD-2-Clause | 2026-11-21 | **adopt** | — | 语音对齐 | — | 经 _privacy 离线 | S0 起在用 | — |
| [modelscope/FunASR](https://github.com/modelscope/FunASR) | 21.2k | MIT | 2026-12-07 | **adopt** | — | 中文 ASR 与对齐 | — | 经 _privacy 离线 | S0 起在用（默认对齐引擎） | — |
| [danielgatis/rembg](https://github.com/danielgatis/rembg) | 26.0k | MIT | 2026-12-04 | **adopt** | — | 图片抠图（素材去背景） | — | 首次运行会从 GitHub 下载模型：改为预下载并校验 sha256 | S8-J4c 已接入：rembg 2.0.89（CPU，34 个依赖哈希锁定）+ isnet-general-use / u2net_human_seg 本地模型（sha256 锁定，md5 与上游一致）；只用这两个本地模型，云端 session 不可用；断网沙箱实测：1080×1920 图 21 s（含模型加载），640 宽视频约 1 帧/秒，透明 ProRes 4444；授权继承源素材 | — |
| [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) | 38.0k | BSD-3-Clause | 2024-08-06 | **adopt** | — | 图片和视频超分修复 | — | 用 ncnn-vulkan 预编译版，离线 | S8-J4c 已接入：ncnn-vulkan 官方 macOS 包 20220424（universal，sha256 锁定，二进制无联网代码），Apple GPU（MoltenVK）；断网沙箱实测 220→880 px 2.6 s、1080×1920→4× 约 17 s；能去掉 JPEG 块状噪点，但 photo 模型会让浅色底略微偏暖；透明 PNG 保留 alpha；授权继承源素材 | — |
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
| [lokesh/color-thief](https://github.com/lokesh/color-thief) | 13.7k | MIT | 2026-08-03 | **adopt** | — | 从参考帧提取主色 | 无 | 纯本地 | E4 用户 2026-12-08 决定接入；S8 已接入：colorthief 3.5.0 锁版本，断网沙箱运行（实测 Node 外连 EPERM）；REF-001 51 帧 0.4 s，命中 STYLE-001 色板 6/8（OKLab 色差 <0.05），与评估一致；结果仅作风格候选证据，需人工剔除照片/肤色色 | [color-palette.md](evals/color-palette.md) |
| [danburzo/culori](https://github.com/danburzo/culori) | 1.3k | MIT | 2026-12-05 | **adopt** | — | 颜色空间换算（OKLCH）、色差 | 无 | 纯本地 | E4 用户 2026-12-08 决定接入；S8 已接入：culori 4.0.2 锁版本，负责 OKLab 聚类/比对与 OKLCH 换算 | [color-palette.md](evals/color-palette.md) |
| [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | 93.9k | Apache-2.0 | 2026-12-03 | **trial** | — | 识别参考片屏幕中文字的位置、字号与出现节奏 | 无（现有 measure ink 对彩色背景失效） | 纯本地；首次需下载模型 | 风格学习的版面证据来源 | — |
| [material-foundation/material-color-utilities](https://github.com/material-foundation/material-color-utilities) | 2.3k | Apache-2.0 | 2026-12-01 | **watch** | — | 量化取色 + 色调体系 | 与 color-thief 二选一 | 纯本地 | 与 color-thief 二选一；已接入 color-thief + culori，暂不需要 | — |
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
| [artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills) | 2.2k | MIT | 2026-12-06 | **adopt** | — | 11 种短视频动画片型（low-poly、Kurzgesagt、地图路线、爆炸图等），HTML 模板 + build.py | 与 html-director 出片方式相近（模板网页逐帧导出） | stick-figure 用 ElevenLabs 云端配音（禁用）；字体走本地 OFL | S8-J1/J2 已接入：锁 commit 53f914f7c694 原样收录 65 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [mromidev/claude-animated-shorts](https://github.com/mromidev/claude-animated-shorts) | 6.5k | MIT | 2026-11-01 | **adopt** | — | 2D 角色 + 3D 世界的故事短片（three.js + Remotion 桥接），附本地合成音乐和音效 | 与 remotion 引擎重叠，可借鉴其 bridge 与风格报告 | 纯本地；提到 npx remotion（禁用，改走 studio.py） | S8-J1/J2 已接入：锁 commit e3b817b6afc6 原样收录 40 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15) | 4.6k | MIT | 2026-12-05 | **adopt** | — | 15 种 MG 风格，每种一支 10 秒片：提示词、风格说明、完整源码（renderAt(t) 网页）与合成音频 | renderAt 网页 ↔ html-director 的 seekTo | demo 中少量 CC0 照片；源码离线 | S8-J1/J2 已接入：锁 commit 3d7fcf76ecfb 原样收录 149 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [rossark0/rossark-motion-skill](https://github.com/rossark0/rossark-motion-skill) | 1.0k | MIT | 2026-10-22 | **adopt** | — | SVG / 插画 / logo 的 60fps 有机动效原则（呼吸、眨眼、布料、火焰等） | 动效原则，可补充 director-craft | 纯本地 | S8-J1/J2 已接入：锁 commit 9b20964e32f0 原样收录 11 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [finktheartist/sakuga-vfx](https://github.com/finktheartist/sakuga-vfx) | 1.5k | MIT | 2026-11-28 | **adopt** | — | 动漫式冲击特效（弹簧挤压、烟、爆裂、拟声字） | 原为 UI 组件，取其特效手法用于画面 | 纯本地 | S8-J1/J2 已接入：锁 commit 58e1fae697fd 原样收录 15 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [alexgreensh/anidoodle](https://github.com/alexgreensh/anidoodle) | 2.9k | Apache-2.0 | 2026-11-05 | **adopt** | — | 32 种代码绘画与动画风格（插画、循环、3D 动效、讲解片） | 与 html-director / remotion 重叠，取风格与方法 | 部分示例用 npx playwright、云端配音（禁用） | S8-J1/J2 已接入：锁 commit 4ae27d2c281f 原样收录 674 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 123.3k | Apache-2.0 | 2026-12-07 | **adopt** | — | 前端设计词汇与审美打磨（polish、bolder、critique、animate） | 适用于 HTML 视频版式与工作台前端 | 仓库含 CLI 与在线服务；只收录 skill 文本 | S8-J1/J2 已接入：锁 commit d94baf8aebc4 原样收录 61 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | 25.6k | Apache-2.0 | 2026-12-05 | **adopt** | — | 124 张镜头配方卡 + Remotion 产品宣传片模板与音效对齐 | 与 remotion 引擎直接相关；思路可迁移到 HyperFrames | 真实网页抓取需要联网（限本地页面）；npx remotion（禁用） | S8-J1/J2 已接入：锁 commit 4f563b92a0fa 原样收录 301 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [NiazMorshed2007/reanimate](https://github.com/NiazMorshed2007/reanimate) | 3.5k | MIT | 2026-10-31 | **adopt** | — | 参考动画逐帧拆解 → 复刻 → 逐帧对照验证 | 补强参考片学习（S1）的动效复刻环节 | URL 抓取需联网（仅限本地文件） | S8-J1/J2 已接入：锁 commit 3f7a55a2986a 原样收录 20 个文件（sha256 清单校验），中文路由 avs-reanimate，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill) | 4.2k | MIT | 2026-11-23 | **adopt** | — | 动效设计原则：时长、缓动、编排、迪士尼原则 | 补充 director-craft | 纯文本 | S8-J1/J2 已接入：锁 commit d77a9fc8cb37 原样收录 20 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [alchaincyf/huashu-art-motion](https://github.com/alchaincyf/huashu-art-motion) | 8.4k | MIT | 2026-12-05 | **adopt** | — | 35 种艺术动画风格、9 种解说动画语法、拆解复刻流程（中文） | 与 html-director 相近；拆解部分接 avs-reanimate | 语音复刻 / 豆包 TTS 为可选云端（禁用） | S8-J1/J2 已接入：锁 commit c1ec25f0f632 原样收录 365 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Leonxlnx/cinetic](https://github.com/Leonxlnx/cinetic) | 1.7k | MIT | 2026-11-29 | **adopt** | — | 代码驱动的发布会级动效片（Remotion） | 与 remotion 引擎直接相关 | 素材脚本会从 mixkit / coverr 等下载（禁用） | S8-J1/J2 已接入：锁 commit 95252313ff82 原样收录 370 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Tejashmakwana/motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing) | 2.0k | Apache-2.0 | 2026-10-06 | **adopt** | — | 把 AI 味动效改成设计师水准：创意、版式、转场、去 slop 检查与门槛 | 补强审片前的自检 | ElevenLabs 配音（禁用） | S8-J1/J2 已接入：锁 commit 8c8ec0f2a6f6 原样收录 54 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills) | 5.1k | MIT | 2026-12-04 | **adopt** | — | 28 个 Blender 5.3 专业流程 skill（材质、灯光、渲染、动画等） | 配合 Blender 渲染素材 | 纯本地 | S8-J1/J4a 已接入：avs-3d 路由按主题读取，配合 tools/blender_render.py | — |
| [threerocks/sweety-handdraw-video](https://github.com/threerocks/sweety-handdraw-video) | 1.4k | MIT | 2026-11-11 | **adopt** | — | 文章 → 手绘讲解视频（逐笔描线、逐字书写） | 与 html-director 相近；汉字笔顺数据可复用 | 依赖火山引擎 / Gemini 配音生图（禁用）；jsdelivr（改为本地） | S8-J1/J2 已接入：锁 commit 0d0187c93db8 原样收录 172 个文件（sha256 清单校验），中文路由 avs-style-library，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [heydamir/unslop](https://github.com/heydamir/unslop) | 27.2k | CC-BY-4.0 | 2026-12-04 | **adopt** | — | 去除界面的 AI 味：间距、配色、字体、动效 | 适用于 HTML 视频版式与工作台前端 | 引用 Google Fonts、tailwind CDN（禁用） | S8-J1/J2 已接入：锁 commit 8091f22aaf30 原样收录 15 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；CC BY 4.0，引用时需署名；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 68.1k | MIT | 2026-11-11 | **adopt** | — | 反 AI 模板审美的设计 skill + sloplint | 同上 | Google Fonts、fontshare、wikimedia 远程资源（禁用） | S8-J1/J2 已接入：锁 commit 04977e15f3df 原样收录 139 个文件（sha256 清单校验），中文路由 avs-motion-craft，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [jinchenma94/jinchenma-ai-video-editing](https://github.com/jinchenma94/jinchenma-ai-video-editing) | 0.1k | MIT | 2026-12-06 | **adopt** | — | 中文口播原片按逐字稿粗剪、字幕、暗黑科技风包装 | 非平台主线；与 FunASR 转写衔接 | 飞书审稿为可选（禁用） | S8-J1/J2 已接入：锁 commit aa0c34fab32c 原样收录 29 个文件（sha256 清单校验），中文路由 avs-talking-head，工作台 Agent 经 Skill 实测可加载；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [Pluviobyte/rnskill](https://github.com/Pluviobyte/rnskill) | 1.8k | CC-BY-NC-4.0 | 2026-09-21 | **adopt** | — | AI 视频制作与剪辑 skill 合集（只收录视频类子集） | 口播剪辑、字幕、拼贴动效 | 多数 skill 依赖平台账号或云端；只收录离线可用部分 | S8-J1/J2 已接入：锁 commit 83d1783b892b 原样收录 169 个文件（sha256 清单校验），中文路由 avs-talking-head，工作台 Agent 经 Skill 实测可加载；CC BY-NC 4.0，仅限非商用（路由与 RULES.md 已标明）；审计为自动扫描 + 通读入口 SKILL.md，参考文件未逐行通读 | — |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 96.9k | Apache-2.0 | 2026-12-07 | **trial** | — | style-sampling、reverse-any-video 等风格/逆向方法论 | 与 ref_analyze 重叠 | 内置 `hyperframes events` 使用量上报并调用 HeyGen 云端 | 只摘取方法论，不原样安装 | — |
| [howseen-ai/claude-motion-design](https://github.com/howseen-ai/claude-motion-design) | 0.9k | MIT | 2026-10-04 | **trial** | — | 动效设计原则 skill | 与 director-craft 部分重叠 | 需通读确认无外传 | 挑出可迁移原则补进 director-craft | — |
| [digitalsamba/agent-video-toolkit](https://github.com/digitalsamba/agent-video-toolkit) | 3.0k | MIT | 2026-12-03 | **reject** | — | Agent 视频工具包 | — | 依赖云端模型，需外传 | 违背默认离线 | — |

## 索引

| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |
|---|---|---|---|---|---|---|---|---|---|---|
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | 3.5k | 未识别 | 2026-12-06 | **watch** | — | 视频类 Claude skills 索引 | — | — | 作为后续扫描来源 | — |
| [WordPress/openverse](https://github.com/WordPress/openverse) | 1.0k | MIT | 2026-12-07 | **reject** | — | CC 授权的图片和音频检索 API | — | 检索词需发送到 api.openverse.org | E3：全部保持离线，不接入 | — |
