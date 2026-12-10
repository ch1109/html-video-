# S13 打磨阶段 P2：声音达标 — 设计（p2-design.md）

> 状态：**草案，随 p2-requirements.md 一起待确认** ｜ 需求：`p2-requirements.md` ｜ 任务：`p2-tasks.md`

## 1. 安装与运行（沿用 S8 范式）

- `scripts/install/qwen3tts.sh`、`scripts/install/cosyvoice3.sh`：
  - 用 `uv venv --python 3.11` 建环境，依赖带哈希锁定在 `*.lock.txt`；
  - 模型按固定 revision 下载，写死 sha256；
  - 装到 `~/.avs-tools/<tool>/`。
- `tools/_local_tools.py::TOOLS` 登记这两个工具。运行一律经 `sandbox-exec` 断网，`HF_HUB_OFFLINE=1`、`MODELSCOPE_OFFLINE=1`，并用 `_privacy.privacy_env(offline=True)`。
- 本机推理脚本 `tools/runtime/tts_worker_<engine>.py` 在工具自己的 venv 里运行：
  - 输入 JSON：句子列表、音色、语速、输出目录；
  - 输出：每句一个 wav，外加时长清单。
  - 仓库的 `.venv` 不安装 torch 一类重依赖。
- 设备顺序：先试 MPS，不行再用 CPU。T0 实测每种组合，结论写进 ADR。

## 2. 合成流水线 `tools/tts_local.py`

```text
script.txt ─► 分句（复用 emit_timing / first_cut 的句子切分）─► 读音词表替换
  ─► worker 按句合成（断网沙箱）─► 每句测语速 ─► atempo 微调到目标字/秒（0.85–1.15）
  ─► 拼接：句间 250 ms / 段间 500 ms 静音 ─► 48 kHz 立体声 ─► 两遍 loudnorm（复用 tts_preview.parse_loudnorm / second_pass_filter）
  ─► inputs/voice-tts.wav + inputs/voice-tts.json
  ─► align_audio（FunASR）─► plan/audio-timestamps.json ─► 回听字错率质检
```

- 句级时间可以直接由拼接位置算出，作为对齐的交叉校验：两者偏差大于 120 ms 时标 `needs-review`。
- 操作接口：
  - 新增 `project.tts_local`（级别 `project`，长任务返回 jobId），参数为 `voice`、`ratePerSec`、`engine`；
  - 原有的 `project.tts_preview` 保留。
- 上下文包 `tools/brief.py`：配音一节改成「优先 `project.tts_local`；未安装时退回 `tts_preview`」。

## 3. 来源标记与交付

- `resolve_project_audio`：`voice-tts.json` 里 `engine != "say"` 时，来源记为 `tts-local`，否则仍为 `tts-preview`。
- 审片页徽标：`AI 配音（Qwen3-TTS · 音色名）` / `占位配音` / `真人配音`。
- `deliver.py` 的 DELIVERY.md 按来源写配音说明。`tts-local` 写明模型、版本、授权（Apache-2.0）和「AI 合成」字样。

## 4. 用户配音（R2）

- 触发点：
  - 工作台上传配音（现有路由）；
  - `task.claim` 时发现 `inbox/<任务号>/voice.*`。
- `tools/voice_prepare.py`：
  1. ffprobe 检查；
  2. 转 48 kHz；
  3. 两遍 loudnorm，产出 `inputs/voice-norm.wav`，并写 `inputs/voice-norm.json`（`sourceSha256`、测得的 I / TP / LRA）；
  4. 对齐。
- `resolve_project_audio`：优先级在 `voice.*` 之前插入 `voice-norm.wav`，但仅当 `sourceSha256` 与当前 `voice.*` 一致时才用。用户换了录音，旧的派生文件自动失效。
- 字错率 > 5% 时返回 `SCRIPT_MISMATCH`，并列出差异句子，不产出时间轴。

## 5. 盲听页（R3）

- `tools/listen_test.py --project P --versions say,qwen,cosy[,human]`：
  - 产出 `projects/<P>/review/listen-test/index.html`：随机标签 A–D，打分 1–5，可附一句备注；
  - 答案存在 `key.json`，用户提交后才揭晓。
- 结果写进 `review/listen-test/result.json`，标注 `ratedBy: "user"`。页面由工作台的 `/files/` 提供（只监听本机）。
- 客观指标在同一页的「揭晓后」区域显示：字错率、字/秒、LUFS、合成耗时。

## 6. 测试

- 单测（不依赖模型）：
  - 分句和读音替换；
  - atempo 系数夹在范围内；
  - 拼接时长计算；
  - 来源标记分流；
  - `voice-norm` 的指纹失效；
  - 盲听页的标签打乱和答案隔离。
- 集成测试（`skipif` 未安装）：每个引擎合成两句，检查断网沙箱下能跑通、产物登记、对齐成功。
- 回归：全量 pytest、`min_regression`、e2e（新增「上传配音 → 自动归一 → 对齐」一步）。

## 7. 风险

| 风险 | 对策 |
|---|---|
| MPS 不支持某些算子，或速度很慢 | T0 先测；CPU 兜底；30 秒口播 > 60 秒合成时记入 ADR，并考虑 MLX 移植（需另行评估授权与维护状况） |
| 模型下载时偷偷联网，或运行时回连 | 安装阶段允许联网；运行一律断网沙箱，并在测试里断言网络被拒 |
| 授权与检索结果不符 | T0 先读官方 LICENSE 和模型卡；不符就停下汇报 |
| 读音错误（多音字、数字） | 读音词表 + 回听字错率质检，定位到句子 |
