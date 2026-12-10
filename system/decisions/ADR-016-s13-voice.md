# ADR-016 · S13-P2 声音达标：本机离线中文 AI 配音，用户配音一步到位

- **日期**：2026-12-10
- **状态**：已实施，见 T0–T4；**默认引擎等用户本人盲听打分后再定**，见 §5
- **前置**：规格 `specs/S13-polish/p2-*.md`。用户原话「P2 全按推荐」，即授权 Claude 按推荐执行 Q1–Q5，记录见 `specs/S13-polish/decisions.md`
- **证据**：`specs/S13-polish/evidence/p2-t0-tts.md`
- **与既有决定的关系**：`tools/tts_preview.py`（macOS `say`）不删除，降级为「占位配音」，没装本机 TTS 时作兜底。对齐仍走 FunASR。

## 1. 决定

| 问题 | 决定 |
|---|---|
| 配音从哪来 | 优先级：用户上传的真人配音 → 本机 AI 配音 `project.tts_local` → 占位配音 `project.tts_preview`。首版流水线按这个顺序自动选择 |
| 用哪个模型 | **Qwen3-TTS-12Hz-1.7B-CustomVoice** 和 **Fun-CosyVoice3-0.5B-2512** 都装，代码与权重均为 Apache-2.0（读官方 LICENSE 与模型卡核实）。IndexTTS2 授权不清，不纳入 |
| 隐私 | 模型只在安装时联网下载到 `~/.avs-tools/`，版本固定，依赖带哈希锁定，大文件核对官方 sha256。合成一律经 `_local_tools.run`：断网沙箱，`privacy_env(offline=True)`。不使用云端 TTS，不上传音频 |
| 声音克隆 | **不克隆任何真人**。Qwen3 用预置音色。CosyVoice3 是零样本模型，参考声由 Qwen3 预置音色 `serena` 在安装时合成（`~/.avs-tools/cosyvoice3/prompts/`），`voice` 参数只接受这个目录里的名字 |
| 用户上传配音 | 自动派生响度归一版 `inputs/voice-norm.wav`（−16 LUFS / TP −1.5），按原件 sha256 绑定，换了录音就失效；**原件不动**。有脚本时用 ASR 核对：字错率 > 5% 报 `SCRIPT_MISMATCH` 并停下；无声录音不加增益，标为待复核 |
| 来源标记 | `voice-tts.json` 记录引擎、模型 revision、授权、音色、语速和逐句字错率。工作台徽标分三种：真人配音 / AI 配音 / 占位音。交付说明写明来源；占位配音列入「限制」，AI 配音提醒按平台要求标注 AI 生成 |

## 2. 合成流水线（`tools/tts_local.py`）

1. 按句切分（段落之间留更长停顿），套用读音词表 `inputs/pronounce.json`：最长匹配优先，用于多音字、英文缩写。
2. worker 按句合成，seed 固定为 1234。
3. 测原始语速，整体做 `atempo` 调速到目标值（默认 4.5 字/秒）。调速系数限制在 0.85–1.15，变化不到 2% 就不调。
4. 句间停顿 250 ms，段间停顿 500 ms。拼接后做两遍 loudnorm。
5. 逐句用 FunASR 回听：整体字错率 ≤ 2% 算通过，否则「待复核」，并列出有问题的句号。

## 3. 实测（M4 Max，TASK-20261208-01 脚本，详见证据）

| 版本 | 设备 | 耗时 | 字错率 | 成片语速 |
|---|---|---|---|---|
| 占位 `say` | CPU | 约 2 s | 0.79% | 约 5.3 字/秒（偏快） |
| Qwen3-TTS · serena | MPS | 48 s | 1.59% | 4.5 |
| CosyVoice3 · serena 参考声 | CPU（上游只支持 CUDA） | 69 s | 0% | 4.3（调速系数到顶） |

## 4. 踩坑

- HF Xet 下载中断后不续传，而且静默以 0 退出。安装脚本改用 `curl -C -` 续传并核对 sha256，只有写入 `.avs-installed` 标记才算已安装。
- CosyVoice 的 hyperpyyaml 会顺带导入训练模块，`lightning`、`gdown`、`matplotlib`、`wget` 不能省。`openai-whisper` 和 `wget` 需要 `--no-build-isolation`。
- Qwen3 的音色名是小写。导入时的「SoX could not be found」只是警告。

## 5. 待用户决定

- **盲听打分**：`projects/P-TASK-20261208-01/review/listen-test/index.html`，A/B/C 是现状占位、Qwen3、CosyVoice3。用户把页面给出的一行评分交给 Agent，由 `tools/listen_test.py reveal` 揭晓并写 `result.json`（`ratedBy: user`）。
- 默认引擎目前代码里是 `qwen3-tts`（快，不需要参考声）。打分后照分数定：用户给的最高分仍然不够发布，就照实写明 AI 配音只供预览，等 C1 真人配音样本。
