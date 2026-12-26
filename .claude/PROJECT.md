# PROJECT.md — AI Video Studio V2.2 工程备忘

## 技术栈（S0 已实测，见 ADR-001）
- 渲染：HyperFrames **0.10.15 锁定**，HTML/CSS + 暂停态 GSAP 3.15.0（本地 vendor）；交付渲染只走 `tools/render.py`
- 媒体：FFmpeg / ffprobe 7.1.1
- 对齐：FunASR `fa-zh` 强制对齐（默认）+ `hyperframes transcribe` 内容核对；WhisperX 在 `.venv-whisperx` 中作为备选
- 胶水脚本：Python 3.11（uv 管理 `.venv/`），pytest；中文分词 jieba，繁简转换 zhconv
- 风格实现件（S1）：`styles/STYLE-001/candidates/0.1.0/kit/`（kit.css / kit.js / art.js），由 `scripts/s1_prepare.py` 复制进项目
- 字体：Noto Sans SC Regular/Black（OFL）
- 隐私：`tools/_privacy.py` 统一关闭遥测，模型已缓存时默认离线

## 本机环境（2026-12-05）
- macOS，Apple M4 Max，36 GB；Node 24.9.0；系统 Python 3.9.6（不用，另建 3.11）；Chrome 已装

## 开发方式
- 按阶段 spec coding：`specs/Sx-*/{requirements,design,tasks}.md`，用户确认后再实现
- 原子提交：feat/fix/docs/refactor

## 踩坑记录
- 详见 `system/decisions/ADR-001-s0-validation.md` §5–§8 与 `quality/LESSONS.md` 中的 LC-S0-*
- 常用验证：`.venv/bin/pytest`；`scripts/s0_injection.py --project projects/PROJECT-S0-SMOKE --workdir <临时目录>`
- macOS 无 `timeout` 命令；zsh 不会对 `${x:+--a "$b"}` 分词
- HF 下载走 `hf download` 重试循环；ModelScope 在本机网络下停滞
- `hyperframes check --caption-zone` 每次只认一个区域；对比度每次最多采 5 个时刻，`--at` 会被 `--at-transitions` 稀释
- S1：`measure ink` 在彩色/照片背景上失效；`curve` 在转场重叠时被污染；`diff` 只支持固定偏移（ADR-002 §4）
- S1：`data-duration` 须截断到 3 位小数，否则多渲 1 帧；裁切揭示的容器必须有尺寸（LC-S1-02、06）
- Python 3.11 的 f-string 不能在表达式里复用同种引号（3.12 才放开）
- S6-W1：复制项目后必须改写 `project.json` 的 `projectId`（工作台按目录名寻址）；对齐文件 `plan/audio-timestamps.json` 里的音频路径也要改；`.hyperframes/` 不复制
- S6-W1：Agent 说的「check 通过」是渲染前检查；成片终检看 `checks/output.json`（`metrics.sha256` 对应成片）
- 工作台前端：路由渲染有序号（`ctx.renderSeq`），新视图若在 await 后写 DOM，需检查序号是否过期
- S6-W1：Agent 一次被拒可能误判「Bash 全禁」而放弃——提示词必须写明工具用法；render 后项目进入 awaiting_review，再渲染要先 `studio.py revise` 回 revising
- S7：Remotion Studio 与 webpack lazyCompilation 写死监听 `::`/`0.0.0.0`（含 `listen(null)`），靠 `tools/node_loopback_only.cjs` 预加载改 127.0.0.1；Node 断网用 `NODE_USE_ENV_PROXY=1` + 死端口代理（Node ≥24）
- S7：Remotion 工程必须在仓库内（依赖从仓库根 node_modules 向上解析）；测试用 `projects/ZZ-PYTEST-RMT-*` 临时目录并清理
- S7：Remotion 的 licenseKey 传 `free-license` 仍会上报，留空才不上报；Studio 页面在用户浏览器里查询 bugs.remotion.dev（无开关）
- S7：项目级 skill 放 `.claude/skills/<name>/SKILL.md`，`--setting-sources project` 下 Agent 可加载；嵌套目录里的 SKILL.md 不会被注册
- S8：`git ls-files` 会给非 ASCII 路径加引号，收录中文文件名必须用 `-z`；vendor 仓库里嵌套的 `.claude/skills` 要重映射，避免被自动注册
- S8：`@react-three/postprocessing` 在 Remotion 下出空白帧（异步组装通道错过每帧唯一一次 advance），改用原生 postprocessing 同步建通道；两次哈希一致不代表画面正确，必须看图
- S8：无 GPU 的 headless Chrome 需要 `--enable-unsafe-swiftshader` 才有 WebGL；three.quarks 0.18 运行时还依赖 `quarks.core`
- S8：Manim 渲染后默认访问 PyPI 查版本，必须 `--silent`；动画终点帧（alpha=1）不渲染，结尾要 `self.wait()`；Pango 字重名用 `HEAVY`（没有 `BLACK`）
- S8：pycairo 在 macOS 无 wheel，需 `brew install cairo pkgconf`；TinyTeX 解压目录名是 `TinyTeX`，不是 `.TinyTeX`；`tlmgr info --data` 用 `localrev`
- S8：bash 里 `$VAR` 紧跟全角字符会被当作变量名的一部分，要写成 `${VAR}`
- S8：ffmpeg `metadata=print` 默认输出到日志等级 info，`-v error` 时看不到，需 `:file=-` 写到 stdout
- S8：Homebrew 的 rustup 是 keg-only，`rustup run` 不把工具链加进 PATH，cargo 会找不到 rustc；直接用工具链 bin 目录
- S8：本机工具以项目目录为 cwd 运行子进程，`--project` 传相对路径会被二次拼接，产物写进项目内嵌套目录；封装里一律 `Path(project).resolve()`
- S8：Blender 中文立体字的倒角稍大（>0.01）笔画就自交发糊；Real-ESRGAN 会改坏小号中文字形、给小圆点加青边，文字画面用矢量重渲，不靠超分
- S8：ffmpeg `-loop 1` 的图片输入默认 25fps，叠到 30fps 素材上会丢帧；要么加 `-framerate 30`，要么以素材为主输入并用 `-fps_mode passthrough`，并用 `-count_frames` 核对帧数
- S8：`npm install <包>` 改 lock 时会把 sharp 等的可选平台包（含本机 darwin-arm64）一并剪掉（npm 11 已知问题）；加依赖改为手改 package.json 后 `npm install --ignore-scripts`，并核对 lock 差异里没有 `-    "node_modules/` 删除行

- S10：`JobStore` 以 `.workbench/owners/<token>.lock` 的 flock 作存活凭证；测试里模拟「进程崩溃」须 `store.close()`，同进程另开实例不再等于崩溃
- S10：macOS 的 flock 按打开描述生效，同进程两次 open 同一文件也互斥；`project_lock` 用线程本地深度计数避免 RLock 重入时自锁
- S10：mcp 2.3.0 的底层 Server **不校验入参**，由注册表 jsonschema 校验；`Client(server)` 可内存直连测试，`Client(StdioServerParameters)` 测真实子进程
- S10：`project.create` 默认生成起始分镜，之后 `first_cut --auto-draft` 须带 `overwriteStoryboard`，否则如实报 `STORYBOARD_EXISTS`
- S12：ProRes 4444 解码为 12 位，统计 alpha 必须先 `format=rgba` 再 `alphaextract`
- S12：prores_ks 会忽略输出端的 `-color_primaries` 等参数，颜色标记要用 `setparams` 写在帧上；ffmpeg 解码时也不会自动采用标记里的矩阵，要显式指定 `scale=in_color_matrix=…`（`alpha.decode_rgba`）
- S12：没有颜色标记的母版在 Apple 解码（FCP 同栈）下会偏色；Chrome 截图是 sRGB，标 bt709/iec61966-2-1/bt709 才能精确还原
- S12：字体内联时，原 `@font-face` 的 `format("opentype")` 要一起替换，否则会出现两个 format，整条 src 失效
- S12：导演作品自带播放器，作品包要用 `history.replaceState` 补上 `?export=1`；运行时按模板字符串拼路径加载的序列帧，要按路径前缀收集后用 src 垫片映射
- S12：项目处在 awaiting_review 时重新渲染，可以用 `tools/project_state.py --to revising --note <原因>` 回退（`project.revise` 不带 sceneId 会抛 ValueError）
- S12：zsh 中 `$bg:s` 会被当作修饰符，要写成 `${bg}`；zsh 也不会对 `$P` 分词，多参数要放进 bash 脚本
- 踩坑（S14）：
  - 导演可调块必须写成纯对象字面量 `const CUES = {…};`，舞台靠改写这一块注入覆盖值；包在 `Object.assign` 里解析不出来；
  - `workbench_frames.grab` 的 project 参数是 `projects/<id>`；root 要先 `resolve()`，否则 macOS 上 `/private/var` 和 `/var` 做 relative_to 会失败；
  - 沙箱 iframe（只开 allow-scripts）跨源调用 `seekTo` 会被静默吞掉，要走 postMessage 桥；
  - `.stage-viewport iframe` 的旧样式会覆盖舞台尺寸，舞台框要给固定高度；
  - 精修台从审片页跳入时，`seek` 要在注册 `onTime` 之后调用，否则时间码不更新；
  - 已批准的配方包不可变，中文名和意图放在旁路登记 `system/registry/recipe-cards.json`；
  - Result 只有失败时才设 status，issues 是 dict，判断成功要用 `status not in ("blocked", "fail") and artifacts`；
  - 首页卡片的克隆、改名、归档在「更多」里，e2e 要先展开菜单再点；折叠的 `<details>` 里的文字不在 innerText 里，要用 textContent；
  - HTML 的 `pattern` 属性按 v 标志解析，字符类里的 `-` 必须转义，而且会拦下同一表单里所有提交按钮。
- 踩坑（S15）：
  - 同时给 `.stage-frame` 固定高度和 `max-width` 会让 `aspect-ratio` 失效，横屏被塞进竖屏框；改为宽度 `min(100%, 高度 × W / H)`、高度 auto；
  - 右下角提示条会盖住看片页的决定按钮，自动化点击落在提示条上；提示条放顶部居中并 `pointer-events: none`；
  - e2e 夹具「一个版本、没有需复核项」测不出按钮超标，真实项目要另算一次；
  - puppeteer 跳到只差 hash 的地址不会重新加载页面，改了前端模块要 `location.reload()`；
  - 沙箱用软链接引用 `media/`、`styles/` 时，服务器会拒绝（403 / 路径不在根目录下），走查沙箱要复制 `styles/`；
  - `qc_explain` 的 stale / missing 文案是工程说明（含路径），前端按 code 转大白话。
- 踩坑（S16）：
  - 导演直写渲染慢在 Chrome 截图的 PNG 压缩（382 ms/帧），不在动画；`screenshot({ optimizeForSpeed: true })` 降到 122 ms，像素不变；
  - **并行渲染不能「跳着截」**：Chrome 对缩放 / 旋转中的图层会沿用旧纹理，同一时刻的画面与播放历史有关（跳着截 434/780 帧不同，最低 36 dB）。每个进程从第 0 帧逐帧 seekTo、只截自己的帧，才与串行一致；
  - 这种历史依赖也受**真实时间**影响：改造前的串行导出器在机器忙的时候，自己跑两次都不一样。比对结果一律用无损输出（`--lossless`，FFV1）逐像素比，不要比有损 MP4 的 framemd5——编码器会预读约 40 帧分配码率，一帧不同会带着前后一串都不同；
  - S13-B2 之后普通 MP4 是 BT.709 编码，12-08 以前的成片无论如何都对不上新渲染；
  - 修订与续跑里的渲染不单独写 `runs/` 的 render 记录，算渲染耗时要读 `project.json` 的 `exports[].render.wallSec`；
  - 不要在有并发会话时用 `git stash`（会把对方未提交的改动一起收走）；只暂存自己改动时，用「HEAD 底 + 自己的改动」写进 index。
## 待办 / 待用户决定

### S34–S35 灵感库 v4.0（2026-12-26，见 `specs/S34-inspiration-v4/`、`specs/S35-open-resources/`）
- 分工：这里只做框架、任务单、检查和入库；素材由 Antigravity 和 Gemini App 做。流程：`tools/look_intake.py next/brief/scan/sheet/accept --saw/reject/rollback`。
- 数据和代码分开：作品 `library/works`，详情页内容 `library/pages`，想要的效果 `library/wants.json`，缺什么由 `tools/look_slots.py` 算。
- 页面：放映室配色只在 `workbench/look-room.css`；效果墙 `look-wall.js`，开场和前两个入口 `look-open.js`，「我喜欢这几秒」`look-like.js`，作品页 `look-works.js`。
- 开放字体在 `media/fonts/open`，不入库；缺了先跑 `tools/open_fonts.py fetch`，否则 S240 这类样片打不开。
- 坑：灵感库的滚动在 `.main-canvas` 里，不在 window；测试滚动要用滚轮。
- 坑：改了 `workbench.py` 的路由，要同步改 `ops_registry.py` 里的同一条正则。
- 坑：测试服务别和其他命令放在同一条后台任务里，停任务会把服务一起停掉。

### S33 通用导演指令（2026-12-25，见 `specs/S33-master-director/`）
- 正文只有 `system/standards/master-director.md` 一份；阅读提示在 `tools/brief.py` 的 `DIRECTOR_HINTS`，改章节号要两处一起改。
- 待用户：在下一条真实作品上判断效果，据此增删规则。

### S32 创作灵感库（2026-12-24，见 ADR-022 与 `specs/S32-inspiration-library/`）

- 发现页 `look-browse.js`，示例媒体 `look-media.js`；分类只改 `library/taxonomy.json`。
- 生产清单改 `library/production/build_plan.py` 再运行，不要直接改 `plan.json`。
- 坑：正文时间链接和分段按钮都用 `.lk-t`，批量改写时要限定 `[data-raw]`。
- 坑：`.gitignore` 忽略 mp4 和 m4a，`library/media/` 单独放行。
- 坑：损坏的 png 会被 ffprobe 认出格式但宽高为 0，要一并当坏文件。
- 待办：试产验收；17 条待整理；字体与包装由本方补。

### S31 风格库详情页（2026-12-24，见 ADR-021 与 `specs/S31-look-detail/`）
- 规格、facts、提示词一处来源；加内容走 `tools/look_analysis.py`，不要手改 `library/revisions/`。
- 改五个打样（S207 S201 S196 S211 S213）的规格或提示词生成器后，复刻结论会自动过期。
- 待用户：看片验收；其余 224 条风格英文、示意竖版是否继续做。
- 踩坑：
  - 动画按帧取样检查会漏掉两帧之间的报错，要用与帧率错开的步长（1/97 秒）扫；
  - 取色器只认六位色值；
  - 占位颜色必须在源码里原样出现，rgba 不能写成 `{c:}`；
  - `library/samples/_runtime/runtime.js` 一改，全部旧样片的“已验证”都会失效。

### S30 风格与动效库（2026-12-24，见 ADR-020 与 `specs/S30-look-library/`）
- 库在 `library/`，作品选择在 `projects/<ID>/review/look/`。改样片源码后跑 `tools/look_samples.py verify <ID>`（竖屏加 `--size 1080x1920`）和 `loops <ID>`，否则“已验证”自动失效、循环预览过期。
- 待用户：真人测试与审美验收四项（`tasks.md` 末尾）；28 条旧集锦对应关系确认。
- 踩坑：
  - 导演页面的 `window.__ready` 必须是布尔 `true`，给 Promise 会让检查等满 60 秒；
  - 已出过片的导演工程改稿，先 `project_state.py --to revising` 再预览、检查、渲染；
  - 用 puppeteer 查内存泄漏时，`waitForSelector` 返回的句柄会自己留住整页节点，要用 `waitForFunction`；
  - e2e 里取任务卡要带任务号；任务页第一张不一定是刚建的那条；
  - 样片的数字参数要写 `role`，换上没有数字的测试内容时才会归零。

### S29 以作品为中心的工作台改版（2026-12-23，阶段 0–4 完成）
- 入口 `specs/S29-work-centric/README.md`，进度只记在同目录 `TASKS.md`。
- 作品状态只在 `tools/work_state.py` 算一次，接口里是 `workState`；页面用 `ui.js` 的 `workChip` / `workButton` / `bindWork`，不要再在前端推导。改了 Python 要重启工作台，否则新页面拿不到字段。
- 声音检查分档在 `tools/output_events.py`：相邻 50 毫秒差 12 dB 只作候选，前后正常音量真的变了才请人听。调参前先看同目录 `evidence/audio-calibration.md`，改后必须重跑注入测试。

### V3 剪辑台（2026-12-23，单一来源：`specs/V3/loop.md`，协议：`specs/edit.md`）
- 人工剪辑写在 `edit/timeline.json`，引擎出片不读它。引擎版会记 `omitsEdit`，看片页标「不含人工剪辑」，批准前须确认。
- 独立动画按片段固定画面版本（`canvasSrc`，快照在 `edit/canvas/`）。改 `output_video.html` 前先 `edit.open`，改完逐镜 `upgradeCanvas`。工程尚未固定时先改源文件，旧画面找不回来。
- 踩坑：
  - 按键连发时每次 `seek` 都同步渲染，嵌套超过 50 次触发 React #185 并丢一帧。连续步进一律走 `step()` 合并。核对命令 `node tests/editor_seek_stress.mjs`；
  - Remotion 默认从 3000 端口探测，`node_loopback_only.cjs` 会让探测误判空闲。`_remotion.build_cmd` 已自动传随机空闲端口，不要自己拼 `remotion render`；
  - `tools/edit*.py` 只依赖 `tools/_workspace.py`，不要再引入 `workbench_api`；
  - 改了操作注册表要跑 `tools/ops.py export`。
- **待用户本人**：真实作品签收、配音盲听、授权底片与录音、Safari / FCP / Premiere 实测环境。

### S15 工作台易用性改版（2026-12-10，ADR-018）
- 已实施并通过全量 pytest、min_regression、validate_recipes、e2e；Claude 模拟走查见 `specs/S15-usability/evidence/walkthrough.md`。
- **待用户本人走查（A7）**：不开高级功能，从「待我处理」走一遍看片 → 提意见 → 确认修改 → 验收下载，按反馈迭代。

### S13-P2 声音（2026-12-10，ADR-016）
- 已实施 T0–T4：Qwen3-TTS（MPS，48 秒）和 CosyVoice3（CPU，69 秒）都在断网沙箱里跑通；用户配音自动派生归一版；来源分三种；e2e 覆盖导入配音。
- **待用户本人**：盲听打分 `projects/P-TASK-20261208-01/review/listen-test/index.html`，用户发来「A=… B=… C=…」后运行 `tools/listen_test.py reveal`，再按分数定默认引擎（T5）。
- 踩坑：HF Xet 下载中断后静默失败、不续传，改用 curl 续传加 sha256；CosyVoice 推理也要 lightning/gdown/matplotlib/wget；Qwen3 音色名是小写；e2e 只改 hash 跳转时，别用 networkidle0 等待（舞台 iframe 会一直占着网络）。

### S14 工作台改版（2026-12-10，ADR-017）
- 已实施 M1–M4 和 e2e J9。走查全部由 Claude 模拟，**工作台好不好用、演示片 v002 好不好看，待用户本人走查**。
- 遗留：演示片分镜边界（21.5 秒）与画面实际切换点（约 22.6 秒）不一致；风格卡的三处时刻是估计值；素材库没有可商用图片，图片的去背景和放大没有做浏览器实测。

### S13 打磨阶段（2026-12-10，历史记录：`specs/S13-polish/decisions.md`）
- 路线：P1 清账减负（已完成）→ P2 声音（T0–T4 已完成，等盲听）（本地中文 TTS / 真人配音）→ P3 提速 → P4 真实任务 → P5 审片台减法。使用者主要是用户本人加 Agent，不做安装包和多人审片。
- **待用户本人**：A1 TASK-20261208-01 v002 打分（必做）；A2–A4 可选；C1 配音样本、C2 背景音乐来源、C3 真实脚本。
- 已按推荐定下（用户授权）：
  - Remotion 不设默认；
  - 导演普通 MP4 改为 BT.709 标记；
  - balance@0.1.1 不晋升；
  - TSX 配方搁置；
  - 平台预设等 P4；
  - 不写 `~/.codex`；
  - STYLE-003 保留，STYLE-001@1.0.0 继续暂缓；
  - human 抠像搁置；
  - 作品包 seek 精度记为局限；
  - 22 个阶段样片已归档。
- 原先留给 P5 的两项已在 S14 解决：M3 标杆只出现在「标杆与测试」；「当前项目」默认从「我的作品」里选。

### 历史记录（S0–S12，仅供查阅；若与上面冲突，以上面为准）
- S0 已接受（v007，技术冒烟）
- S1 已验收关闭（2026-12-06）：三段复刻 A v005 / B v007 / C v009 均已通过状态机推进至 `approved`（`approved-study`）；用户确认 Q1–Q4，`STYLE-001@0.1.0` 通过 L2/L3 候选初审（L5 1.0.0 待 S2 迁移验收后发布）；`LESSONS.md` 晋升 `BP-001`–`BP-030`，`LC-S1-10` 排入 S2-T1
- S2 已验收收口（2026-12-06，见 `system/decisions/ADR-003-s2-migration.md`）：T1–T7 全部完成；工具补强、`PROJECT-S2-{MIG-1..3,EVOLVE}` 门禁、盲序对照及 `scenes/SCN-*`（10/10 边界）均已验证。用户审看旧版 `STYLE-001@0.1.0` 样片后指出质感偏廉价与动效呆板（沉淀 `AP-013`/`AP-014` 与 `system/standards/director-craft.md`），**暂缓 `STYLE-001@1.0.0` L5 发布**，四 S2 工程记入 `revising` 基线、6 条 `golden-examples` 保持 `validated`/`approval: null`；已晋升 `LC-S1-10` → `BP-031`，并补齐新审美标杆 `PROJECT-M3-DIRECTOR (v002)` 的 `check_output` 终检与同脚本并排对照。下一步由用户单独确认：先对齐暗房审片台风格工艺资产化方案，再决定启动 S3（核心自动生产闭环）。
- 风格资产：`STYLE-002@1.0.0`（L5 正式锁定风格）；跨画幅高质感配方共 9 个（`scenes/SCN-*`）；范例库 `golden-examples/index.json`（`GEX-007`/`GEX-008` 已 `approved`）
- 统一生产闭环（S3）：`tools/studio.py`（`init..status`、`resume`、`revise`、`--direct`）、`_cache.py`、`_budget.py`、`media_ingest.py`、`asset_acquire.py`、`assemble.py`；支持 `hyperframes`、`html-director`、`remotion`（S7）三个渲染引擎、`timingDriver: "speech" | "music"` 及多画幅
- 踩坑补充（S3）：`_norm_output_rel` 传入相对工程路径时须 `resolve()` 对齐工程目录否则全记 `"MISSING"`（`BP-032`）；禁止非单调回跳进度条与转场交叉重影（`BP-033`）；B-roll 视窗禁止在非 `broll` 帧冻结占位与暴露内部 ID（`BP-034`）；公共标尺与舞台须保留 ≥25px 净空且 SVG 平移波形须生成冗余宽并裁剪（`BP-035`）；外部生图模型遇到 503 时可按预案降级 `procedural` 并在 `assets.json` 诚实标注。
- S3 已验收关闭（2026-12-06，见 `system/decisions/ADR-004-s3-production.md`）：T1–T8 全部完成；`PROJECT-S3-FULL-OISP (v003)` 与 `PROJECT-S3-VISUAL-16X9 (v002)` 经独立上下文复核与用户验收批准推进 `approved`，`GEX-007`/`GEX-008` 与 `BP-032`–`BP-035` 沉淀入库。
- S4 已验收关闭（2026-12-06，见 `system/decisions/ADR-005-s4-efficiency.md`）：T0–T6.2 全部完成；`PROJECT-S4-{A,B,C,C-EVOLVE}` 与 4 个暗房配方 `SCN-lightbox-{steps,broll,dossier,balance}` 均推进 `approved`（`userApproved: true`）；三轮独立复核（`4.17–4.59`）与三轮双盲对照（`seed=42/88 -> 99` 反超）沉淀 `BP-036`–`BP-038`；`tools/assemble.py` 30fps `math.floor` 零缝隙边界与 `tools/benchmark_s4.py` 效率账本已固化。
- S5 已验收关闭（2026-12-06，见 `system/decisions/ADR-006-s5-multistyle.md`）：T0–T6.2 全部完成；正式发布不可变 L5 **`STYLE-003@1.0.0`**（精密光学实验室 16:9 120 BPM 非口播），晋升 3 个光学配方 `SCN-optics-{telemetry,waveform,matrix}` 与 5 个工程 `PROJECT-S5-{OPTICS-FULL,MIX-CHECK,V100-BASE,V110-CAND,OPTICS-DEMO}` 至 `approved`，并入库 `GEX-009` 与 `BP-039`–`BP-041`；`AT-11` 硬拦截接入 `assemble.py`，`AT-12` 验证 `STYLE-002@1.0.0` SHA-256 零变动与 `1.1.0` 盲审等效留档 `candidate`；`S4-REUSE-{1,2,3}` 留待后续小修后晋升；全仓 **9/9 最小回归 + 14 配方 / 28 边界全过**（S0–S5 全阶段正式收口）。
- S6-W1 工作台 Agent 修订闭环已实现（**2026-12-08 被 ADR-013 取代：工作台不再拉起 Agent，改为复制修订指令**）（2026-12-06，见 `system/decisions/ADR-007-s6-workbench-agent-revision.md`）：W1-A1–A5 有证据；2026-12-07 用户授权由 Claude 模拟真实用户评估 W1-A6（结论有条件成立，ADR-007 §6），沙箱已删除；**是否进入 W3 待用户决定**
- S1 配音：TTS 占位（用户 2026-12-05 决定）；S3 长片亦使用 `tts-preview` 占位配音（正式商业发布需替换真人配音）
- 4 处文档矛盾已按建议修正（2026-12-05 用户授权）
- S7（2026-12-07，见 `system/decisions/ADR-010-s7-remotion-engine.md`）：引擎注册表与 Remotion 第三引擎已实施（批次 A–H）；对照片 `PROJECT-S7-RMT-CMP` 待用户审看；批次 I 的工具目录与前三项评估已完成（I1–I2）；W3b 已于 2026-12-08 完成
- S6-W3b（2026-12-08，见 ADR-008 §4）：质检结论面板、批准绑定版本、SRT、封面已实施（T2–T6、T8、T9）；用户「按你的建议继续」→ Q1 暂不做平台预设（T7 跳过），Q2 由 Claude 模拟走查（`specs/S6-workbench/evidence/w3b-walkthrough.md`，非用户本人确认）
- S8（2026-12-08，见 `system/decisions/ADR-011-s8-motion-toolkit.md`）：第三方 skill、动效库、Blender / Manim / rembg / Real-ESRGAN、工作台工具箱页已实施；样例项目 PROJECT-S8-TOOL-SAMPLES 与审看页 `review/index.html` 待用户审看；参考片取色（E4）已按用户决定接入、blender-mcp 已注册（ADR-011 §8）；Theatre.js 已于 2026-12-08 补做渲染实测并通过（仍为 trial）；Remotion 是否作为默认引擎仍待用户决定
- W3b：模板里用 `s.index('    if (x) {')` 找锚点会命中更深缩进的同名行（4 个空格是 6 个空格的子串），整段替换前要以换行开头锚定并断言只出现一次
- W3b：e2e 里点击侧栏按钮前侧栏可能因状态更新重绘，`page.click` 拿到的节点会脱离文档；改用 `waitForFunction` 在页面内查找并点击
- S10（2026-12-08，见 ADR-012）：Agent 标准接口层已实施（T0–T6）；A7 卡点 2–4（自动草拟分镜参数与脚本无关、已批准配方数值字对比度 2.74:1、assemble/plan 顺序回退）留给 S9 用真实需求排序；Codex 配置只给片段（ADR-012 §6），未改用户配置
- ADR-013（2026-12-08，用户决定）：系统主要给 Agent 用（Agent 在仓库里用工具、上下文、素材快速完成用户下发的视频任务），浏览器界面供用户审片验收，平台不拉起 Agent；删除 `tools/workbench_agent.py` 与两个拉起 Agent 的路由，新增 `feedback.handoff` 与 `tools/workbench_revisions.py`（fixed 按版本归并为 FIX-vNNN 轮次）；MCP 保留
- 踩坑（ADR-013）：无头 Chrome 即使授予剪贴板权限，`navigator.clipboard.writeText` 仍会失败；审片页退回弹窗显示全文，e2e 两条路径都接受
- S11（2026-12-08，见 ADR-014）：已实施任务单、开工上下文包、A7 卡点修复、配方候选版本机制。第一条真实任务 TASK-20261208-01 的 v002 **待用户验收打分**。`SCN-lightbox-balance@0.1.1` 暂不晋升，要先做配方版本归档。T5 素材库等用户提供素材。
- 踩坑（S11）：
  - 自动草拟分镜不能用配方示例当默认值，要写「〔待填〕」让装配拦下；
  - 导演工程的预览快照原先没有任何接口能生成，现在由 `project.preview` 按幕截图；
  - `audio_mix` 输出在 `composition/assets/mix.wav`；
  - `claude -p --resume <id>` 沿用原会话 ID，续跑会把整段上下文重新计费；
  - e2e 在单页路由跳转后用坐标点击会落空，改用 DOM 的 `el.click()`；
  - `tests/test_brief.py` 会校验上下文包里反引号包住的路径是否存在，模板路径不要加反引号。
- 踩坑（2026-12-09 实机走查与修复）：
  - 打进作品包的 HyperFrames 运行时会接管文档里所有 `<audio>`/`<video>`，它们的 `loadedmetadata`/`durationchange` 会触发约 100 ms 后的时间轴重新绑定，把已定位的各幕拉回 0；作品包外壳的音轨因此不放进文档（JSON 存数据，播放器自建 `Audio`）；
  - HyperFrames 交互式 `__player.seek(t)` 与渲染用 `renderSeek(t, {exact: true})` 结果不完全相同（实测同帧 SSIM 0.9932 对 0.99997），作品包目前用前者；
  - `emit_timing` 写出的是 `window.TIMING = Object.freeze(...)`，读 timing.js 一律用 `emit_timing.read_timing`，不要自写正则；
  - 克隆带走哪些文件由 `EngineSpec.clone_sources` 决定；导演 HTML 依赖 `composition/`（tokens、字体、GSAP、混音）；
  - 导演工程指纹已纳入 `composition/`，旧记录由 `EngineSpec.matches_fingerprint` 按旧算法认可，比较指纹一律用它而不是 `==`。
- 踩坑（S13）：
  - 没有 `project.json` 的导演手工项目，元数据写旁挂文件 `workbench-meta.json`（`workbench_ledger.read_sidecar_meta`），不要补写 `project.json`；
  - `ops.py call` 的返回在 `metrics.result` 里；
  - ffmpeg 7.1 解码带 bt709 标记的 libx264 yuv420p 时，默认就按标记处理，不需要显式 `in_color_matrix`（ProRes yuva 仍需要）。
