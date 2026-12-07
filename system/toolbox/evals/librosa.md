# 评估单 · librosa（节拍与段落检测）

- **日期 / 评估人**：2026-12-07 / Claude
- **版本**：librosa 0.11.0，独立 venv，断网沙箱运行（`NUMBA_CACHE_DIR` 指向 scratchpad）
- **样本**：`PROJECT-S5-OPTICS-FULL/assets/audio/mix.wav`（20 s，按 120 BPM 制作，分镜幕边界 0/5/10/15 s）
- **对照**：现有 `hyperframes beats`（经 `tools/_hf.py` 断网沙箱）

| 指标 | hyperframes beats | librosa beat_track |
|---|---|---|
| BPM | 120.1 | 117.5 |
| 拍数 / 首拍 | 39 / 0.005 s | 38 / 1.022 s（漏前 2 拍） |
| 与 0.5 s 网格误差 | ≈5 ms | 平均 24.8 ms，最大 35.7 ms |
| 耗时 | 0.6 s | 39.5 s（含首次 numba 编译；段落分析另计，共 52.7 s） |

段落检测（chroma + agglomerative，4 段）：边界 0 / 0.46 / 4.95 / 18.09 s，只命中 5 s 处的幕边界，10 s 与 15 s 均未检出。

## 结论

**不采用（reject）**：节拍精度与速度均不如现有 HF beats；段落检测在本样本上不可靠。
局限：样本为合成音乐，真实复杂音乐未测。若将来需要「段落 / 副歌」级结构，可另评专用模型（列入 watch）。
