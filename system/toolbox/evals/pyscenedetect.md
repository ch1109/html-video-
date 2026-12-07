# 评估单 · PySceneDetect（镜头切分）

- **日期 / 评估人**：2026-12-07 / Claude（看图判读由 Claude 完成，未经用户确认）
- **版本**：scenedetect 0.6.7（opencv-headless），独立 venv（scratchpad），运行在 `_hf.NO_NETWORK_PROFILE` 断网沙箱
- **样本**：REF-001 参考片（544×960，23fps，379 s，8716 帧；动态图形类解说片）
- **对照**：现有 `hyperframes measure cuts`（`references/REF-001/analysis/shots.json`，50 个切点）。注意它不是人工标注真值，因此对分歧点抽帧判读。

## 结果（容差 ±2 帧）

| 检测器 | 耗时 | 切点数 | 与 HF 一致 | 仅 PySceneDetect | 仅 HF |
|---|---|---|---|---|---|
| Content（默认 27） | 1.6 s | 5 | 3 | 2 | 47 |
| Content 15 | 1.6 s | 46 | 14 | 32 | 36 |
| Content 10 | 1.6 s | 85 | 33 | 52 | 17 |
| Adaptive 2.0 | 1.6 s | 10 | 9 | 1 | 41 |
| Histogram | 1.6 s | 26 | 4 | 22 | 46 |
| Hash | 1.6 s | 81 | 20 | 61 | 30 |

抽帧判读（随机种子 7，各 6 个，切点前后 ±0.2 s；证据图 `evidence/pyscenedetect-*-REF001.png`，**含原片画面，仅本地，不对外发布**）：

- **仅 HF 的 6 个**（Adaptive 漏检）：6/6 是真实镜头切换（人像→人像、楼宇→线框卡、人像→空镜、产品图切换、阶梯图→空镜、问题卡→空镜）。同灰底的图形切换整体像素差异小，Content/Adaptive 检测不到。
- **仅 PySceneDetect 的 6 个**（Content 15）：约 5/6 是镜头内元素滑动或擦除动画（误检），只有 62.5 s 一处疑似真切点。

## 结论

**不采用（reject，用于动态图形参考片）**：在本仓库主要的参考片类型上，召回和精度都明显不如现有 HF 切分；唯一的优势是速度（1.6 s），但 HF 切分本来也不是瓶颈。
若将来用户提供实拍素材（真实摄像机镜头），可重新评估。目录中改为 `watch`，理由已写明。
