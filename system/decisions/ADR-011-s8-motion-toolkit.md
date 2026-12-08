# ADR-011 · S8 动效工具包：第三方 skill、动效库与本机重依赖工具

- **日期**：2026-12-08
- **状态**：已实施（S8 J0–J6）；全量单测、最小回归、工作台 E2E 通过
- **前置**：ADR-010（引擎注册表、Remotion、工具箱目录）；规格 `specs/S8-motion-toolkit/`

## 1. 背景与用户决定

用户粘贴了 6 份社媒清单（约 40 个 GitHub 项目、skill 与网站），原话：「主要安装这些内容集成进平台，这个平台主要就是用来生成动效片、mg、html视频」。2026-12-07 用户在问答中选定：

| 编号 | 决定 |
|---|---|
| E1 | skill：审计后入库 + 中文路由 |
| E2 | 重依赖全部安装：Blender + blender-mcp/skills、Manim + TinyTeX、EffectCraft、rembg + Real-ESRGAN |
| E3 | 需要联网的能力全部保持离线（Openverse、ElevenLabs、CDN、云端生成不接入） |
| E4 | 参考片取色（color-thief + culori）暂不接入，仍为 trial |

用户已同意接入的条目，按约定在「实际接入并实测」后才在目录中改为 adopt。

## 2. 第三方 skill（J1/J2）

- **收录**：`scripts/vendor_skills.py` 按 `third_party/skills/sources.json` 锁定 19 个仓库的 commit，原样复制 skill 实际用到的文本与代码，共 2790 个文件，约 25 MB。
  - 每个文件的 sha256 记入 `MANIFEST.json`，`tests/test_vendor_skills.py` 校验内容未被改动；
  - 不收媒体文件、第三方库副本、测试和营销页；单文件上限 512 KB；
  - 隐藏路径一律拒绝。impeccable 自带的 `.claude/skills/` 重映射到 `skills/`，避免被 Claude Code 自动注册。
- **审计**：结果记入 `third_party/skills/AUDIT.md`，方式如实注明为自动扫描全部收录文件 + Claude 通读入口 SKILL.md。参考文件**未逐行通读**。扫描类别：外部域名、安装命令、下载命令、云端服务、密钥变量、遥测。
- **路由**：在 `.claude/skills/` 下新增 5 个中文路由：`avs-motion-craft`、`avs-style-library`、`avs-reanimate`、`avs-3d`、`avs-talking-head`。
  - 每个路由先要求阅读共享硬规则 `third_party/skills/RULES.md`，再按任务指向 vendor 文件；
  - 工作台 Agent 的 `PROJECT_SKILLS` 加入这 5 个路由，经 claude CLI 实测可以加载。
- **许可约束**：
  - rnskill 为 CC BY-NC 4.0，仅限非商用，只收视频类子集；
  - unslop 为 CC BY 4.0，引用时需署名；
  - Apache 许可的 NOTICE 文件随收录内容保留。

## 3. 动效库（J3）

- 在根 `package.json` 精确锁定以下包：
  - three 0.187.0、three.quarks / quarks.core 0.18.0、postprocessing 6.39.6；
  - @react-three/fiber 9.8.2、@remotion/three 与 @remotion/lottie 4.0.549；
  - lottie-web 5.13.0、tweakpane 4.0.5；
  - @theatre/core 0.7.2：已安装，但没有做渲染测试，目录保持 trial。
- `tools/vendor_libs.py` 与 `studio.py libs` 按项目声明，把库复制到 HTML 工程，并生成 import map，不走 CDN。
  - hyperframes 的 assemble 会自动调用；
  - html-director 的 check 校验库已复制且版本一致（`VENDOR_LIBS_STALE`）。
- **确定性**：
  - 新增 `tools/runtime/seeded.js`（mulberry32 种子随机、`withSeededMath`）；Remotion 工程生成同源的 `generated/seeded.ts`；
  - lint 新增两条禁止规则：`new THREE.Clock()`、`setAnimationLoop`；
  - 实测两个引擎的 three.js 片段：两次渲染逐字节一致，且画面非空白。
- **实测后放弃（reject）**：
  - `@lottiefiles/dotlottie-web`：默认从 CDN 下载 wasm；
  - `@react-three/postprocessing`：在 Remotion 下会输出空白帧。改用原生 postprocessing，在 `useMemo` 中同步建通道，用 `useFrame(…, 1)` 接管渲染。

## 4. 本机重依赖工具（J4）

### 4.1 统一形态
- **安装**：`scripts/install/<tool>.sh` 可重复执行，锁定版本，下载物校验写死的 sha256 或依赖哈希。装到 `~/.avs-tools/`，可用 `AVS_TOOLS_HOME` 修改，不进仓库。
- **运行**：`tools/_local_tools.py` 统一处理：
  - 经 `sandbox-exec` 断网（只放行本机）；
  - 环境变量来自 `privacy_env(offline=True)`，并去掉代理变量；
  - 输入和脚本必须在项目目录内，符号链接逃逸也会拒绝。
- **产物**：写到 `projects/<PID>/assets/generated/<tool>/<名>/`，按 sha256 去重登记到 `assets.json`。
- **状态检查**：`studio.py doctor` 的 `metrics.localTools` 显示各工具是否就绪。缺失只给 warning，不阻断。
- **权限**：工作台 Agent **不能**调用这些工具，它仍然只经 `studio.py` 操作。需要素材时，Agent 写好脚本，在 notes 里给出运行命令，由用户执行；用户也可以在工作台工具箱页发起。

### 4.2 各工具实测（均在断网沙箱内）
| 工具 | 版本锁定 | 封装 | 实测 |
|---|---|---|---|
| Blender | 5.3.0 官方 dmg（sha256） | `tools/blender_render.py`：`-b --factory-startup --offline-mode`；透明 PNG 序列 → ProRes 4444 / VP9 | 沙箱内外连被拒；EEVEE 正常；12 帧 540² 用时 2.8 s |
| blender-mcp | commit 69efd711（GPL-3.0） | `scripts/install/blender-mcp.sh`：独立 venv、独立 `BLENDER_USER_SCRIPTS`，启动器关遥测 | 外部资产与生成开关默认关闭（读源码确认）；断网握手列出 12 个工具；不写 `.mcp.json`，是否注册由用户决定 |
| Manim CE + TinyTeX | 0.22.1（35 个依赖带哈希）；TinyTeX v2026.12.04（sha256）+ ctex/xeCJK | `tools/manim_clip.py`：固定 `--silent`，关闭每次渲染后的 PyPI 版本检查 | 中文 Text（OFL 字体）+ LaTeX + ctex 中文公式，4.3 s 出透明 ProRes 4444 |
| rembg | 2.0.89（34 个依赖带哈希）+ isnet-general-use / u2net_human_seg（sha256） | `tools/matte.py`：只加载本地模型，不用云端 session | 1080×1920 单图 21 s（含模型加载）；640 宽视频约 1 帧/秒 |
| Real-ESRGAN | ncnn-vulkan 20220424 macOS universal（sha256） | `tools/upscale.py`：photo / anime 固定 4×，animevideo 可选 2–4× | 220→880 px 用时 2.6 s；能去 JPEG 块状噪点，但 photo 模型会让浅色底略偏暖；透明 PNG 保留 alpha |

- **派生素材授权**：抠图和超分的结果继承源素材在 `assets.json` 中的授权；源素材未登记时标为 `unverified`，商用成片会拦截。
- **Manim 注意**：不渲染动画终点帧（alpha=1），场景结尾必须 `self.wait()`。
- **pycairo**：macOS 上没有 wheel，依赖 Homebrew 的 `cairo` 与 `pkgconf` 编译。

## 5. 工作台工具箱页（J5）

- `GET /api/toolbox`：返回目录全部条目、本机工具就绪状态，以及可运行工具的参数白名单。
- 新任务动作 `toolbox_run`：支持 matte、upscale、blender、manim、effectcraft 五种工具。
  - 复用 JobManager，计入项目写互斥，超时 1 小时；
  - 工具名、产物名、输入路径、选项、场景类名逐项走白名单校验。
- 前端位置：「资产与基因库 → 工具箱」。实测在独立端口 4391（未动 4173）上，经页面对临时项目发起抠图，任务完成，产物按 `unverified` 登记；临时项目已删除。

## 6. EffectCraft（J4d）

- **来源**：storytold/effectcraft，commit 661bb73e，版本 0.26.0，许可 MIT OR Apache-2.0。它是纯 Rust 写的 AE 式合成器，自带 headless CLI：`render`、`render-frame`、`script`（ExtendScript 对象模型）、模板渲染、`mcp`。
- **安装**：`scripts/install/effectcraft.sh`。
  - Homebrew 的 rustup 是 keg-only；Rust 1.95.0 隔离装到 `~/.avs-tools/rust`，不改动本机已有 Rust 环境；
  - 唯一联网的一步是 `cargo fetch --locked`（git 和 crates 依赖约 2.4 GB 缓存）；
  - 随后在断网沙箱里执行 `cargo build --release --locked --offline -p effectcraft-cli`，574 个 crate 用时 4 分 50 秒；
  - 桌面 GUI 不编译。
- **审查**（读 Cargo.lock 与源码）：
  - 整个依赖树里只有 `craft-update`（经 ureq）会联网，只在桌面 GUI 的 `updates_ui` 里调用；
  - `craft-ai-agents` 只依赖 dirs 和 serde，没有网络库；
  - 脚本的 `Socket` 默认被偏好「Allow Scripts to Write Files and Access Network」关闭。实测沙箱内外都被拒，运行时仍套断网沙箱作为第二层。
- **封装**：`tools/effectcraft_render.py`。
  - 输入是项目内 JSX；封装注入 `AVS_OUT`，由脚本保存 `.ecproj`；
  - 再渲染成 ProRes 4444 或 VP9 带透明；h264 只在 `--opaque` 时可用；
  - 字体用 `EFFECTCRAFT_FONT_DIRS` 指向仓库 `media/fonts`（OFL）；
  - 产物登记为 `effectcraft-<名>`，`.ecproj` 保留可再编辑；工作台工具箱页可以发起。
- **实测**：
  - 中文标题（NotoSansSC-Black）+ 关键帧；30 帧 640×360 约 0.25 s；
  - 两次渲染逐帧 md5 一致；
  - 演示合成 60 帧 1080p ProRes 4444 用时 0.57 s，走软件渲染，没有挂 GPU 合成器。
- **约束**：Agent 不能调用，`mcp` 子命令不进白名单；路由 `avs-motion-craft` 写明禁用 Socket、`system.callSystem` 和文件写入 API。

## 7. 不做与遗留

- 不新增第四个渲染引擎，Motion Canvas 和 Theatre.js 不作为引擎接入；不接入任何云端能力（E3）。
- 参考片取色（E4）保持 trial，待用户决定。
- 本轮 skill 审计未逐行通读参考文件。对某个 skill 的依赖加深前，应补读其引用的具体文件。
- 本轮各工具的实测结论由 Claude 给出，用户尚未审看实际产物。
