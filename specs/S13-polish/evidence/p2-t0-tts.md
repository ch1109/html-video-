# S13-P2-T0 本机中文 TTS 选型实测

> 日期：2026-12-10 ｜ 机器：Apple M4 Max / 36 GB ｜ 脚本：`projects/P-TASK-20261208-01/inputs/script.txt`（6 句，约 126 个读出的字）
> 全部合成都经 `tools/_local_tools.run`：断网沙箱加 `privacy_env(offline=True)`。回听用 FunASR paraformer-zh（本机离线）。
> 本页只有机器测得的数字。**哪一版好听由用户本人盲听决定（T4），这里不下审美结论。**

## 授权核对（读官方原文，不凭检索摘要）

| 候选 | 代码 | 模型权重 | 依据 |
|---|---|---|---|
| Qwen3-TTS-12Hz-1.7B-CustomVoice | Apache-2.0 | Apache-2.0 | GitHub `QwenLM/Qwen3-TTS` 的 LICENSE；HF 模型卡 `license: apache-2.0` |
| Fun-CosyVoice3-0.5B-2512 | Apache-2.0 | Apache-2.0 | GitHub `FunAudioLLM/CosyVoice` 的 LICENSE；HF 模型卡 `license: apache-2.0` |

## 安装（版本全部固定）

| 候选 | 环境 | 源码 / 包 | 模型 revision | 大文件 sha256（与 HF 官方 LFS 元数据逐一核对） |
|---|---|---|---|---|
| Qwen3-TTS | Python 3.11，torch 2.15.0，transformers 4.57.3 | `qwen-tts` 0.1.1，锁文件 `qwen3tts.lock.txt` | `0c0e305` | `model.safetensors` 38b1d597…，`speech_tokenizer/model.safetensors` 836b7b35… |
| CosyVoice3 | Python 3.10，torch 2.3.1 | 源码 commit `074ca6d` 加 Matcha-TTS 子模块，锁文件 `cosyvoice3.lock.txt` | `29e01c4` | `llm.pt` 69f43bd5…，`flow.pt` a6fab32a…，`hift.pt` b279d764…，`speech_tokenizer_v3.onnx` 23236a74…，`campplus.onnx` a6ac6a63…，`CosyVoice-BlankEN/model.safetensors` 130282af… |

安装中的坑，已写进脚本：

- HF 新版下载走 Xet，中断后**不续传**，而且会静默失败（下载进程以 0 退出，文件只下到一半）。大文件改为 `curl -C -` 按字节续传，完成后核对 sha256；缺 `.avs-installed` 标记一律视为未安装。
- CosyVoice 只装推理依赖时，模型配置（hyperpyyaml）会顺带导入训练模块，所以 `lightning`、`gdown`、`matplotlib`、`wget` 不能省，版本按上游 requirements。`openai-whisper` 与 `wget` 只有源码包，需要 `--no-build-isolation`。
- Qwen3 的音色名是小写（`serena`、`uncle_fu`…）。worker 已改为不区分大小写。
- 导入时提示「SoX could not be found」，只是警告，不影响合成。
- CosyVoice 上游只认 CUDA，在 Mac 上用 CPU。Qwen3 能用 MPS。

## 实测（同一脚本，完整流水线 `tools/tts_local.py`，目标语速 4.5 字/秒）

| 版本 | 设备 | 整条耗时¹ | 成片时长 | 原始语速 | 调速系数 | 成片语速 | 回听字错率 | 响度 |
|---|---|---|---|---|---|---|---|---|
| 现状占位：macOS `say` Tingting，项目 v002 实际所用 | CPU | 约 2 秒 | 23.6 s | — | — | 约 5.3 字/秒（含停顿，偏快，见 K7） | 0.79%²（「张单」读成「账单」） | −16 LUFS |
| Qwen3-TTS · serena | **MPS** | 48.0 s | 30.4 s | 4.04 | 1.114 | 4.5 | 1.59%：第 4 句被识别成「第三**不堪**留痕」，待耳听复核是读音问题还是识别问题 | −15.92 LUFS / TP −1.5 |
| CosyVoice3 · serena 合成参考声 | CPU | 69.4 s | 31.9 s | 3.74 | 1.15（触顶） | 4.3（没到目标） | **0%** | −15.99 LUFS |

¹ 包含模型加载、逐句合成、调速拼接、响度归一与逐句回听。CosyVoice 冷启动的冒烟测试（不含回听）：加载 7.1 s，合成 54.6 s。
² `say` 的字错率取自 rate 200 的基线测量。项目 v002 用的是 rate 285，同一段文字。

## 机器侧结论（不涉及审美）

- 两个模型都能在断网沙箱里离线跑通，时间都在 1 分钟上下，可以接受；都没有克隆任何真人声音。
- Qwen3 能用 GPU（MPS），所以更快。它不需要参考声，可选 9 个预置音色（中文常用 serena、vivian、uncle_fu，另有带北京口音的 dylan、带四川口音的 eric），语气只能用 `instruct` 文本描述来控制。
- CosyVoice3 的字最准（字错率为 0），自带语速参数，但必须有参考声，在 Mac 上只能用 CPU；原始语速偏慢，后期加速被封顶在 1.15 倍。下一步可以先用它自带的语速参数把原始语速提上去，代价是要多一个参数。
- **先保留两个，不删任何一个**。默认引擎暂定 `qwen3-tts`（理由：快，有预置音色）。正式定哪个，看用户在 T4 盲听里的打分；用户分数不够，就照实保留现状。

## 盲听（T4）

页面：`projects/P-TASK-20261208-01/review/listen-test/index.html`，A/B/C 三版顺序随机。答案只写在 `key.json` 里，页面不会读取它。用户本人打分后，结果写入 `result.json` 并补在本节。
