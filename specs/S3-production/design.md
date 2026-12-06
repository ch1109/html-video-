# S3 核心自动生产闭环 — 技术设计（design.md）

> 状态：**draft（待用户确认，2026-12-06）**｜对应 `requirements.md` R1–R8

---

## 1. 架构总览与双引擎闭环数据流

```text
用户输入（脚本 / 音视频 / 主节拍 timingDriver / 画幅 / 权限 & 硬预算）
  │
  ▼
tools/studio.py（统一项目编排入口 + 状态机 project_state.py）
  ├─ init / status / resume  ◀─── 读取 project.json + runs/budget-ledger.json + runs/*.json
  │
  ├─▶ timing_ready
  │     ├─ timingDriver == "speech" ──▶ align_audio.py（FunASR / WhisperX / transcribe）
  │     └─ music / action / visual / event / silent ──▶ 跳过 ASR，建立主节拍标记与帧坐标
  │
  ├─▶ planned ──▶ emit_timing.py（兼容非口播整数帧区间 + 可读 holdsFor + 依赖哈希写入）
  │
  ├─▶ assets_ready
  │     ├─ 私有入库：tools/media_ingest.py（ffprobe + VFR→CFR + 关键帧 + sync_registry）
  │     └─ 统一获取：tools/asset_acquire.py（local / pexels / procedural / image-generation）
  │                    └─ 前置 _budget.reserve() & permissions 守卫（无权/超额→blocked）
  │
  ├─▶ implemented ──▶ tools/assemble.py（R1/R2 参数化配方装配 + sourceMapping/assetEdits 校验）
  │                     ├─ engine == "hyperframes"    ──▶ composition/index.html + tokens.css
  │                     └─ engine == "html-director"  ──▶ output_video.html + STYLE_PACK / tokens.css
  │
  ├─▶ previewed → checked → rendered → awaiting_review
  │     ├─ preview：快照抽取（hyperframes snapshot 或 export_html_video.mjs --snapshots）
  │     ├─ check：compile_tokens.lint + hf_check（hyperframes）+ 工程契约校验 + 指纹绑定
  │     ├─ render：render.py 统一路由（hyperframes render ｜ export_html_video.mjs + audio_mix）
  │     ├─ post-check：check_output.py（支持 16:9/9:16/1:1 及 audio:none）+ make_contact_sheet.py
  │     └─ review：review_packet.py → 独立 Reviewer（标明未覆盖范围）
  │
  └─▶ revise --scope <sceneId|shotId|assetId>
        └─ _cache.invalidate() 计算最小失效集合 → 保留未变音频/资产/其他 Scene → 局部重检重渲
```

---

## 2. 目录与模块增量（全部小而专注，避免逻辑重复）

```text
tools/
  _cache.py             # 新增：步骤输入指纹计算、依赖传播图与 Scene 局部失效算法
  _budget.py            # 新增：runs/budget-ledger.json 原子预留/结算与分类重试上限守卫
  _recipe.py            # 新增：从 scripts/validate_recipes.py 抽离参数校验与 manifest 解析共享纯函数
  studio.py             # 扩展：doctor / init / plan / assemble / preview / check / render / resume / revise / status
  media_ingest.py       # 新增：私有视频/图片探针、VFR→CFR 映射、关键帧抽取、切分与 .meta.json 入库
  asset_acquire.py      # 新增：search / acquire / inspect 统一适配器（local / pexels / procedural / image-generation）
  assemble.py           # 新增：参数化配方装配、sourceMapping/assetEdits 校验与直出支持
  emit_timing.py        # 扩展：支持 timingDriver 非口播分支，允许无 subtitles 的纯整数帧主时间线
  render.py             # 扩展：统一双引擎分发（hyperframes ｜ html-director），记录同一规格渲染元数据
  check_output.py       # 扩展：支持 html-director / 非口播（audio=none / captionBand 可选）及多画幅比例期待值
  project_state.py      # 扩展：implemented / checked 门禁兼容 engine == "html-director"
media/
  footage/              # T2 按需产生：私有素材 .meta.json 侧车入库，大视频媒体继续由 .gitignore 忽略
styles/
  STYLE-002/
    candidates/0.1.0/   # T5 创建：暗房光学审片台候选风格（design.md, tokens.json, tokens.evidence.json, tokens.css）
scripts/
  validate_recipes.py   # 轻量重构：改为导入 tools/_recipe.py，不留重复 schema 逻辑
  s3_resilience.py      # T4 新增：S3 故障恢复、局部修订缓存命中与预算超限回归脚本
projects/
  PROJECT-S3-FULL-OISP/ # T6 创建：完整脚本自主出片（含混合包装、局部修订前/后与恢复记录）
  PROJECT-S3-VISUAL-16X9/ # T7 创建：16:9 横屏非口播项目（AT-27）
tests/
  test_cache_and_budget.py
  test_media_ingest.py
  test_asset_acquire.py
  test_assemble.py
  test_studio_pipeline.py
  test_non_speech_and_engines.py
```

---

## 3. 核心契约与工程机制设计

### 3.1 `project.json` S3 向后兼容扩展字段

保留 S0/S1/S2 既有项目零改动可读取，新增可选字段（缺省时按既有默认行为工作）：

```json
{
  "engine": "hyperframes",
  "directMode": false,
  "timingDriver": "speech",
  "delivery": {
    "width": 1080,
    "height": 1920,
    "fps": 30,
    "audio": "required",
    "subtitles": "burned-in"
  },
  "checksExpect": {
    "captionBand": [0.79, 0.89],
    "bgLuma": 13,
    "staticNote": "若为有意保稳停顿可注明原因，不作为自动免检豁免"
  }
}
```

- 当 `engine == "html-director"` 时：
  - `project_state.py` 在 `implemented` 门禁检查 `output_video.html` 与样式配置（`STYLE_PACK.md` 或 `tokens.css`）是否存在；
  - `render.py` 调用 `node tools/export_html_video.mjs --html <project>/output_video.html --out <project>/exports/vNNN.mp4 --fps <fps> --duration <sec> [--audio <mix.wav>]`，记录与 HyperFrames 相同的 `exports[]`、`sha256`、`compositionFingerprint`（涵盖 `output_video.html` 与本地 `assets/`）、`wallSec` 与 `log`；
  - `check_output.py` 若项目无 `tokensPath`，优先从 `project.json` 的 `checksExpect.{captionBand, bgLuma}` 读取检查边界，不把未配置暗色调的底色错当 `bgLuma` 缺失。

### 3.2 缓存与局部依赖传播（`tools/_cache.py`）

- **步骤缓存记录**：写入 `<project>/runs/cache-index.json`，每个步骤或 Scene 节点保存：
  `stepKey -> { inputHash, engineVersion, toolSha, outputs: [{path, sha256}], valid }`。
- **确定性失效矩阵**：

| 修订类型（`studio.py revise --scope ...`） | 必然失效的下游节点 | 必须命中/保留的上游产物 |
|---|---|---|
| 仅改单 Scene 文案花字（时长未变） | 该 Scene 装配产物、工程合并、`preview/check/render/outputCheck` | 源音轨、ASR 对齐、全部分镜中其他 Scene、`assets/` 媒体文件 |
| 仅替换单 Shot 素材文件（时长匹配） | 目标素材 `inspect` 校验、消费该素材的 Scene 装配与下游预览/检查/渲染 | 未改动 Shot 素材、外部生成计费产物、口播对齐、音频混音 |
| 修改口播文本或某 Scene 时长 | 受影响区间重对齐/后续 Shot 整数帧重算、字幕时间轴、受影响音效/混音、`assemble→render` | 未更改的素材库文件、历史已渲染版本号（`exports/vNNN.mp4` 只读不覆盖） |
| 升级候选风格 `tokens.json` | 引用该候选的工程的 `tokens.css` 与全部样式/对比度检查、`render` | 历史已完成且锁定老版本的项目完全只读不失效 |

### 3.3 预算原子账本与分类有界重试（`tools/_budget.py`）

- 账本文件：`<project>/runs/budget-ledger.json`：
  ```json
  {
    "currency": "CNY",
    "maxExternalSpend": 0.0,
    "spent": 0.0,
    "reserved": 0.0,
    "maxRetryPerTransientFailure": 1,
    "calls": [
      {"callId": "CAL-001", "provider": "pexels", "action": "search", "estimatedCost": 0.0, "actualCost": 0.0, "status": "settled", "at": "..."}
    ],
    "retryCounts": {"pexels:transient": 0}
  }
  ```
- **核心守卫规则**：
  1. `reserve(provider, action, estimated_cost, project_cfg)`：在调用外部网络/生图之前校验 `permissions`（必须对应字段为 `true`）且 `spent + reserved + estimated_cost <= maxExternalSpend`；否则抛出 `BudgetExceededError` 或 `PermissionDeniedError`，由 `studio.py` 自动置项目为 `blocked` 并输出人工授权指引；
  2. 即使调用抛错或超时，在 `finally` 中调用 `settle(call_id, actual_cost, status)` 核销或实记费用；若外部接口不返回实际费用字段，记 `actualCost: null, costNote: "unknown"`（遵循 `performance-budget.md` 不宣称零成本）；
  3. **错误分类与重试边界**（遵循 `qa-repair.md`）：
     - `transient`（网络超时/限流 429）：受 `maxRetryPerTransientFailure` 限制，耗尽即停止；
     - `deterministic`（路径缺失/schema 报错/安全区越界/lint 违规）：同根因连续 **2 轮** 自动修复未解即升级人工（`needs_review`）；
     - `aesthetic`（导演构图、动效调优、节奏打磨）：不计入错误重试计数器，由创作增益与明确停止条件决定。

### 3.4 私有素材入库与统一供应链（`media_ingest.py` & `asset_acquire.py`）

1. **`tools/media_ingest.py`**：
   - 输入：`--source <file>` `--id AST-xxx` `--license commercial-ok|restricted|reference-only` `[--tags ...] [--segment START END] [--cfr-dir media/footage/cfr]`
   - 执行链：
     - `ffprobe` 检测源编码、`width/height`、`avg_frame_rate` vs `r_frame_rate`、`duration`、`hasAudio`；
     - 若检测到 VFR（`avg_frame_rate != r_frame_rate` 且差值 > 1%），按显式 `--convert-cfr` 生成固定帧率副本并写出 `ptsMapRef`（保留源文件只读不改）；
     - 提取代表帧关键帧缩略图至 `media/footage/thumbs/<ID>.png`；
     - 写入 `media/footage/<ID>.meta.json`（符合 `tools/sync_registry.py` L70 扫描格式：`id / type="video|image" / path / sha256 / license / source / width / height / fps / frames / durationSec / tags / keyframeThumb`），再调用 `sync_registry.sync(ROOT)`；
   - 同步提供 `search_local_catalog(catalog_path, *, keywords, media_type, min_width, min_height, commercial_only)` 供分镜和 `asset_acquire` 检索。
2. **`tools/asset_acquire.py`**：
   - 统一 Python API 与 CLI（`search` / `acquire` / `inspect`）：
     - `local`：查 `media/catalog.json`；
     - `pexels`：仅当 `permissions.publicAssetSearch == true` 且环境变量 `PEXELS_API_KEY` 非空时请求 Pexels 官方 REST API（`Authorization` Header 读取环境变量，绝不写进任何文件或日志）；未配置密钥报 `PROVIDER_KEY_MISSING`，断网报 `NETWORK_UNAVAILABLE`，HTTP 429/限额报 `RATE_LIMITED`，缺失许可或许可未知报 `LICENSE_UNVERIFIED`；
     - `procedural`：安全调用本地程序化生成脚本（`sfx_lib` 等）；
     - `image-generation`：检查 `permissions.paidGeneration` 与已配置本地生成通道；未授权或不可用时生成完整缺失说明清单（目标文件、prompt 草案、建议用途）并把项目推进 `blocked`（AT-14），严禁假装成功。
   - **安全探针**：下载先落临时目录，跑 `inspect(tmp_file)` 校验真实流、时长、哈希后才移入 `<project>/assets/` 并写明 `sha256`、`license`、`licenseUrl`、`retrievedAt`。

### 3.5 参数化配方装配与混合包装校验（`tools/assemble.py` & `tools/_recipe.py`）

1. **`tools/_recipe.py`**：把 `scripts/validate_recipes.py` 中的 `validate_manifest`、`validate_params` 与边界检查抽为共享模块（消除潜在重复），供 `assemble.py` 在装配前 100% 拦截非法/超长/缺失参数。
2. **`tools/assemble.py`**：
   - 对 `R1` Scene，读取 `scenes/<recipeRef>/manifest.json` 校验 `params` 与目标风格兼容后，将参数注入并装配进项目 `composition/` 或导演模块，且不改动共享 `scenes/<recipeRef>/` 源文件（AT-17）；
   - 对使用 `sourceMapping[]` / `assetEdits[]`（AT-19 混合包装）的分镜：
     - 校验每个 `assetId` 已在 `assets/assets.json` 登记且授权满足交付要求；
     - 若声明源帧区间 `[sourceStartFrame, sourceEndFrameExclusive)`，核对不超过素材实际总帧数（`assets.json` 或 `ffprobe` 探针），杜绝「虚构片段长度」或越界裁切；
     - 核对声明的主口播音轨区间连续无非法静音断裂，所有 `broll` 素材除明确标 `audio: "mix"` 外默认为 `"mute"`，主体保护区 `safeZones` 与字幕/花字矩形无直接重合（`SAFEZONE_CONFLICT` 告警/阻断）。

---

## 4. 暗房审美风格资产化与两条 S3 实物验证工程

### 4.1 `STYLE-002@0.1.0` 暗房光学审片台候选风格（R4.1）
- 吸收 `PROJECT-M3-DIRECTOR/STYLE_PACK.md` 与 `system/standards/director-craft.md`：
  - 色系 Token：`obsidianBg (#0A0D12)`、`lightboxGlow (#141922)`、`cottonIvory (#EFE9DC)`、`ivorySoft (#B8B0A2)`、`crimsonSignal (#DF3628)`、`brassGold (#C8A86B)`、`frostedGlass`；
  - 字体与排版规约：正片关键词/衬线数字阶梯、电影感底部暗角渐隐无粗描边字幕规范（区别于 S1 `72px+6px` 黑边硬描边）；
  - 物理动效性格 Token：重物砸落（`power4.in`+微震）、空气阻尼入位（`power3.out`）、光学穿刺（`expo.out`）及贯穿记忆点约束（明确禁止 `AP-013` / `AP-014`）。
- 运行 `compile_tokens.py build | lint | evidence` 达标 100% 证据覆盖并写入 `system/registry/index.json`（状态保持 `candidate`，直到 T8 用户验收后再决定是否升 L5）。

### 4.2 两条实物验证工程

| 工程 ID | 验证焦点 | 画幅 & 主节拍 & 引擎 | 核心覆盖验收用例 |
|---|---|---|---|
| `PROJECT-S3-FULL-OISP` | 1203 全稿长片自主出片 + 私有/公共素材混装 + 局部修订与断点恢复 | `1080×1920 @ 30fps`，`speech` 主驱动，按需融合混合模式（`talk-text` / `broll` / `evidence` / `motion`）与 `STYLE-002@0.1.0` | AT-06、AT-07、AT-08、AT-09、AT-10、AT-16、AT-19、AT-21 |
| `PROJECT-S3-VISUAL-16X9` | 非口播、跨画幅独立创作 | `1920×1080 @ 30fps`（16:9 横屏），`music` 或 `silent` 主驱动（约 15–25 s），`audio=optional/none`，不强加口播对齐与字幕带 | AT-27、AT-28、AT-29 |

---

## 5. 测试策略与风险回退

| 测试层级 | 覆盖内容 | 执行命令 |
|---|---|---|
| 单元测试（6 组新增） | `_cache` 失效传播、`_budget` 原子预留/透支停机、`media_ingest` VFR 探针与目录检索、`asset_acquire` 断网/无密钥/越权阻断、`assemble` 参数与 `sourceMapping` 校验、`studio` 端到端链路与非口播分支 | `.venv/bin/pytest -q`（须包含 S0–S2 既有 `205 passed` 零回归） |
| 集成回归（真实注入） | `scripts/s3_resilience.py`：AT-07 缺素材恢复、AT-08/21 单 Scene 修订缓存命中、AT-14/18 阻塞、AT-20 硬预算耗尽、AT-22 分类修复 | `.venv/bin/python scripts/s3_resilience.py` |
| 实物双验收 | 实片 1 + 局部修订版、实片 2 横屏非口播，走完 `check_output` + 联系表 + 干净上下文 Reviewer 复核包 | `.venv/bin/python tools/studio.py check ...` |

| 主要风险 | 应对策略 |
|---|---|
| `export_html_video.mjs` 与既有 `tools/` 接口演进发生冲突 | 在 `T0` 明确并发分支协调（Q5）；`render.py` 通过子进程契约（CLI 参数 `--html --out --fps --duration --audio`）调用脚本，保持低耦合 |
| 用户暂未配置真实 `PEXELS_API_KEY` 导致 AT-18 无法在线测试 | 工具内实现真实 HTTP 调用逻辑；单元测试与集成回归用本地 `http.server` 伪服务端 + 真实离线无密钥环境测通，在线实跑待配置环境变量密钥后触发（如实写入 `ADR-004`） |
| 局部修订把时间轴算错导致音画漂移或缓存误命中 | 缓存键强制包含上游对齐指纹与 `storyboard.json` 相邻帧范围；凡改时长一律失效受影响时间区间及其后继承帧 |
| 为走通全自动闭环牺牲画面质感、退回模板装配 | 保持 `creativeMode: "evolve"` 与 `director-craft.md` 第一优先级；`assemble` 允许 `R3` 原创 HTML 场景并列直通，禁止用复用率指标否决更优原创画面 |
