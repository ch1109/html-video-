# S8 动效工具包 — 设计（design.md）

## 1. skill 收录：`third_party/skills/`

```
third_party/skills/
  sources.json            每个仓库一项：repo、commit、license、include（glob）、exclude、notes（审计结论、禁用步骤）
  MANIFEST.json           生成物：每个收录文件的 path → sha256、bytes；按仓库分组
  <repo>/...              原样文件（保持仓库内相对路径）
  <repo>/LICENSE*         许可原文（必收）
scripts/vendor_skills.py  sync：从 scratchpad 的 git checkout 按 sources.json 复制并生成 MANIFEST；
                          verify：重算 sha256 与 MANIFEST 对比（测试调用）
```

- **收录规则**（`vendor_skills.py` 统一执行）：
  - 收：扩展名白名单（md txt json jsonl yaml yml js mjs cjs ts tsx jsx py sh css html svg swift toml），并必收 LICENSE / NOTICE；
  - 不收：单个超过 512 KB 的文件、include 之外的路径、`node_modules`、lock 文件、`vendor/three*` 等第三方库副本；
  - 平台另行锁定的库一律不跟随 vendor 副本。
- **不注册为 skill**：`third_party/` 不在 `.claude/skills/` 下，所以 vendor 的 SKILL.md 不会被 Claude Code 自动注册，只能经路由 skill 用 Read 打开。这样可以防止绕过本仓库规则直接调用。

## 2. 路由 skill（`.claude/skills/`）

| 路由 | 覆盖仓库 | 主要用途 |
|---|---|---|
| `avs-motion-craft` | LottieFiles/motion-design-skill、motionmaxxing、rossark-motion-skill、sakuga-vfx、impeccable、hallmark、unslop | 动效原则、缓动与编排、去 AI 味自检、排版与版式审美 |
| `avs-style-library` | mg-styles-15、claude-animation-skills、huashu-art-motion、anidoodle、claude-animated-shorts、sweety-handdraw-video、video-shotcraft、cinetic | 选风格或片型 → 读对应提示词和源码 → 改写到本平台引擎 |
| `avs-reanimate` | reanimate（+ huashu 的拆解章节） | 参考动画逐帧拆解 → motion spec → 复刻 → 逐帧对照 |
| `avs-3d` | blender-skills、blender-mcp 用法、three.js/three.quarks/postprocessing 规则、Manim | 3D 和数理镜头作为素材或引擎内场景 |
| `avs-talking-head` | jinchenma-ai-video-editing、rnskill 中的视频类子集（CC BY-NC） | 中文口播粗剪、字幕和包装（非平台主线，保留能力） |

所有路由共用同一段硬约束（与 `remotion-avs` 一致，并补充以下几条）：
- **配音**：vendor 中的 ElevenLabs、VoiceStudio、火山引擎等云端配音一律不适用；口播用用户录音，或用 `tools/tts_preview.py` 生成占位。
- **素材**：vendor 中从 mixkit、coverr、wikimedia、fontshare、jsdelivr 等远程拉取素材和字体的步骤不适用；只用项目 `assets/` 和本地 OFL 字体。
- **出片**：vendor 自带的渲染器（`renderAt` + 无头 Chrome、`npx remotion render`、make.sh 等）不适用。改写方式如下：
  - `renderAt(t)` 页面改写为 html-director 的 `output_video.html`（`seekTo(t)` + `__ready`）；
  - GSAP 时间线放进 hyperframes 的 composition；
  - Remotion 代码放进 `remotion/src/scenes`，并且只能用已安装的包。
- **合成音乐和音效**：mg-styles 的 `audio.py`、animated-shorts 的 `templates/audio` 等纯本地 Python 合成音频，算作素材生成，允许使用。
  - 运行方式：在 `projects/<PID>/` 下执行，经 `.venv/bin/python`，产物放进 `assets/audio/`。
  - 工作台 Agent 没有该权限：Agent 的 Bash 白名单不变，需要时写进 notes，由用户执行。

`workbench_agent.PROJECT_SKILLS` 中加入上述 5 个路由，与 `remotion-avs` 一起放行 `Skill(...)`。

## 3. 动效库

- **锁版本**：根 `package.json` 精确锁定（2026-12-07 npm 实查）：
  - three 0.187.0、three.quarks 0.18.0、postprocessing 6.39.6；
  - @react-three/fiber 9.8.2、@react-three/postprocessing 3.2.2；
  - @remotion/three 与 @remotion/lottie 均为 4.0.549；
  - lottie-web 5.13.0、@lottiefiles/dotlottie-web 0.83.2、tweakpane 4.0.5、@theatre/core 0.7.2。
  
  @theatre/studio（AGPL-3.0）不加入依赖；如需使用，由用户在本地临时安装。
- **HTML 引擎**：在 `tools/vendor_libs.py` 中登记库名、dist 文件、版本和许可。
  - 项目在 `project.json` 的 `vendorLibs: ["three", ...]` 中声明需要的库，assemble 只复制被声明的库到 `assets/vendor/<name>-<ver>.js`。
  - 不声明则保持现状（只有 GSAP），已有项目零变化。
- **Remotion**：可直接 import 的包写进 `remotion-avs` 规则 2；新增 `@remotion/three`（ThreeCanvas）和 `@remotion/lottie`。
- **确定性**：
  - lint 已经禁止 Math.random、Date、requestAnimationFrame。
  - three.js 的 `Clock`、`setAnimationLoop` 和 quarks 的 `update(delta)` 必须由 seek 时间或帧号驱动；lint 新增禁止 `new THREE.Clock`、`setAnimationLoop`。
  - 平台提供 `tools/runtime/seeded.js`（mulberry32）：
    - HTML 引擎由 assemble 复制进 `assets/vendor/`；
    - Remotion 版本由 `generated/seeded.ts` 提供。
- **验收**：html-director 和 remotion 各做一条 three.js 冒烟片（含粒子），真实渲染，并逐帧核对两次渲染结果的 hash 一致。

### 3.1 实测修正（J3，2026-12-07）
- 移除 `@lottiefiles/dotlottie-web`：默认从 jsdelivr/unpkg 下载 wasm（违反离线），且由 rAF 驱动；lottie-web 已覆盖。
- 移除 `@react-three/postprocessing`：Remotion 渲染时 `<EffectComposer>` 异步组装通道，错过每帧唯一一次 advance，输出空画面
  （实测）；改为原生 `postprocessing` 在 `useMemo` 中同步建通道、`useFrame(…, 1)` 接管渲染。
- 新增 `quarks.core`（three.quarks 0.18 的运行时依赖，import map 需映射）。
- 导出器加 `--enable-unsafe-swiftshader`：无 GPU 时 Chrome 已弃用隐式软件 WebGL 回退。
- `studio.py libs` 为复制入口（hyperframes assemble 自动调用；html-director check 校验已复制且版本一致）。

## 4. 重依赖工具

统一形态：
- `scripts/install/<tool>.sh`：可重复执行，锁定版本并校验 sha256，安装到 `~/.avs-tools/<tool>/`，不放进仓库；
- `tools/<wrapper>.py`：经 `_privacy.privacy_env`，能走沙箱的走 `sandbox-exec` 断网运行；
- `studio.py doctor` 检查各工具是否就绪（缺失时给出 warning，不阻断）；
- 产物写到 `projects/<PID>/assets/generated/<tool>/`，并在 `assets.json` 中登记来源和参数。

| 工具 | 安装 | 封装 | 断网 |
|---|---|---|---|
| Blender（锁定 5.x 正式版，官方 dmg 校验 sha256） | dmg 解包到 `~/.avs-tools/blender/` | `tools/blender_render.py`：`blender -b --factory-startup --python <script>`，只允许运行项目内的脚本 | 沙箱实测（Metal 在沙箱里是否可用以实测为准；不可用则用 lsof 监测外连） |
| blender-mcp | 锁定 commit 的 addon + MCP server（uv venv） | 作为用户可选的 MCP，不进入工作台 Agent 白名单 | 关闭 PolyHaven、Sketchfab、Hyper3D、遥测；实测验证 |
| Manim CE + TinyTeX | uv venv 安装 manim（锁定版本）；TinyTeX 锁定版本并补装 ctex | `tools/manim_clip.py`：渲染项目内的场景脚本，输出透明 MOV | 沙箱 |
| rembg | uv venv 安装 rembg[cpu]；isnet-general-use 与 u2net_human_seg 模型下载后校验 sha256，放入 `~/.avs-tools/rembg/models` | `tools/matte.py` | 沙箱（`U2NET_HOME` 指向本地，缺模型时报错而不是去下载） |
| Real-ESRGAN | realesrgan-ncnn-vulkan 预编译版（macOS），校验 sha256 | `tools/upscale.py`（图片和视频；视频逐帧处理后再合成） | 沙箱 |
| EffectCraft | Homebrew rustup + 隔离的 Rust 1.95.0；锁定 commit，`cargo fetch --locked` 后在沙箱内 `cargo build --offline -p effectcraft-cli` | 实测有 headless CLI：`tools/effectcraft_render.py`（项目内 JSX → 透明 ProRes），桌面 GUI 不编译 | 沙箱 |

## 5. 工作台「工具箱」页
在「资产与基因库」下新增标签页：
- 表格读取 `GET /api/toolbox`（catalog 加上各工具就绪状态，状态来自 doctor 检查）；
- adopt 的素材工具提供「对选中素材运行」，作为后台任务执行（新增 `toolbox_run` 动作，复用 JobManager，参数白名单校验）。

## 6. 测试
- `test_vendor_skills.py`：MANIFEST 中的 sha256 与实际文件一致；每个 sources 项都有 LICENSE；`.claude/skills/` 下没有 vendor 的 SKILL.md；
- 路由 skill：frontmatter 合法；引用的 vendor 路径都存在；PROJECT_SKILLS 与目录一致；
- vendor_libs：已声明的库会被复制、未声明的不复制；版本与 package.json 一致；
- 各封装：参数白名单、路径限定在项目内、缺工具时报错文本、断网环境变量；真实运行用 `pytest.mark.skipif(工具未安装)`。
