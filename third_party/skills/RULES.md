# 第三方 skill 使用硬约束（AI Video Studio，所有 avs-* 路由共用）

`third_party/skills/<仓库>/` 下是原样收录的第三方 skill，来源、commit 和许可见 `sources.json`，自动审计见 `AUDIT.md`。
它们是**方法与参考**，不是可以直接执行的流程。凡与下列规则冲突，**一律以本文件为准**。

## 1. 命令
- 不运行 vendor 里的任何安装、脚手架、渲染或交付命令，包括：
  - 安装类：`npx`、`npm i/install`、`bunx`、`pnpm dlx`、`uv run --with …`、`uvx`、`pip install`、`brew install`、`playwright install`、`curl`、`wget`；
  - vendor 自带的渲染与交付脚本：`scaffold.mjs`、`render.mjs`、`render.py`、`make.sh`、`build.py`、`new-film.mjs`、`deliver.py`、`ship.mjs` 等。
- 出片一律走本平台：`.venv/bin/python tools/studio.py {plan|assemble|preview|check|render} --project projects/<PID>`。
- 工作台 Agent 本来就只能执行 `studio.py` 子命令。用户在 Claude Code 里直接使用这些 skill 时同样遵守；确需例外，须由用户当场明确同意。
- 纯本地、只读、不联网的分析脚本可以对**本平台的渲染结果**运行，但同样需要用户同意，并且不在工作台 Agent 里运行。例如：
  - motionmaxxing 的 `scripts/look.py`、`scripts/lint.mjs`；
  - hallmark 的 `sloplint`。

## 2. 不联网
- vendor 中以下内容一律不适用：
  - 远程素材、字体、CDN，例如 mixkit、coverr、pexels、pixabay、wikimedia、fontshare、Google Fonts、jsdelivr、Freesound；
  - 云端模型，例如 OpenAI、Gemini、Replicate、Kling、豆包/火山引擎；
  - 在线抓取网页或品牌 logo。
- 参考资料只用本地文件：`references/REF-xxx/`、用户放进项目的素材。
- 第三方库只用平台锁定的版本（`package.json`），不用 vendor 自带的副本或 CDN 链接。

## 3. 配音与声音
- 口播用用户录音，或用 `tools/tts_preview.py`（macOS say）生成的占位。ElevenLabs、VoiceStudio、语音复刻一律不用。
- 本地合成音乐和音效的 Python 代码（mg-styles-15 的 `audio.py`、claude-animated-shorts 的 `templates/audio/`）算作素材生成：
  - 可以复制到项目内，由用户执行；
  - 产物放进 `assets/audio/`，并在 notes 中记录来源。

## 4. 引擎映射：vendor 的出片方式 → 本平台
| vendor 的写法 | 本平台落点 |
|---|---|
| `window.__timelines["main"] = gsap.timeline(...)`（claude-animation-skills 的 `template.html`） | **hyperframes** composition（同一约定）；或者把时间线搬进 html-director |
| 页面暴露 `renderAt(t)` 或 `render(frame)` 绘制任意时刻（mg-styles-15 `demos/*/index.html`、huashu `scripts/engine`） | **html-director**：`output_video.html` 暴露 `window.seekTo(sec)` 与 `window.__ready = true`，`seekTo` 内调用原绘制函数 |
| Remotion / React 工程（video-shotcraft、cinetic、claude-animated-shorts 的 `templates/bridge`） | **remotion** 引擎：代码进 `remotion/src/`，遵守 `remotion-avs` skill，只用已安装的包 |
| 与 DOM 无关的 Canvas 或 three.js 核心代码（anidoodle `engine/src/canvas-core`、`three-core`；huashu `scripts/engine/lib`） | 把用到的源码复制进项目，保留原许可头，并在文件顶部注明 `来源：<repo>@<commit 前 12 位> <路径>`。放置位置：remotion 放 `remotion/src/vendor/<repo>/`，html-director 放 `assets/vendor/<repo>/` |
| Blender、Manim 场景 | 渲成素材后接入（见 `avs-3d`） |

## 5. 确定性
- 画面只能是时间的函数：时间来自 `seekTo` 的参数、`useCurrentFrame()` 或 GSAP 时间线的位置。
- 禁止用 `Date`、`performance.now`、`requestAnimationFrame`、`setTimeout`、`setInterval`、`THREE.Clock` 或 `setAnimationLoop` 驱动动画。
- 「随机」一律用固定种子的伪随机，例如 mulberry32；vendor 中的 `Math.random()` 抄过来时必须替换掉。

## 6. 风格与审美
- 颜色、字体、字号以项目 tokens 为准（tokens lint 会检查）。vendor 的色板和字体只作参考。
- 想让某个 vendor 风格成为平台风格，须走 S1 风格学习流程，并经用户批准。**不得修改已批准的风格和项目。**
- vendor 中模仿特定作者、品牌或作品的片型，例如 Kurzgesagt、Zack D. Films、Dan Koe、Minecraft、low poly shorts：
  - 只学手法：节奏、构图、运动语法；
  - 不复刻其角色、标志、名字或标志性画面。
- 审美标准仍是 `system/standards/director-craft.md`。技术门禁通过不等于好看：渲染后用 `tools/workbench_frames.py` 抽帧，逐张看图。

## 7. 许可与记录
- 复制 vendor 代码进项目时保留许可头。各仓库的许可要求：
  - `rnskill` 为 CC BY-NC 4.0，**仅限非商用**；用于商业项目前须告知用户；
  - `unslop` 为 CC BY 4.0，需要署名；
  - `motionmaxxing` 与 `impeccable` 为 Apache-2.0，需随附 NOTICE。
- 用了哪个仓库的哪份方法或代码，写进项目 notes 或 Agent 报告，格式为 `仓库/路径`。
