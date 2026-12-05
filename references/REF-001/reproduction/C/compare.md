# 复刻对照：C 段

- 原段：REF-001 246.652–269.652 s（23.00 s）
- 复刻：`projects/PROJECT-S1-REPRO-C/exports/v004.mp4`（23.70 s）；按相对时间线性缩放对齐，时刻均为复刻时间轴
- 本地对照（含原片画面，**不入库**）：`local/side-by-side.mp4`、`local/pairs.png`

## 事件配对（measure events --map，4×4 网格窗口）

| 原片（缩放后 s） | 复刻 s | 偏差（帧） | 原片变化 | 复刻变化 |
|---|---|---|---|---|
| 0.05 | 0.07 | +1 | cut | change r2c0,r2c1,r2c2,r2c3,r3c1,r3c2；change r1c3,r2c2,r2c3；c |
| 10.21 | 9.90 | -9 | change r2c1,r2c2,r3c1,r3c2；change r2c1,r2c2,r3c1,r3c2；appear | disappear r2c1,r2c2；change r1c1,r3c1,r3c2；change r1c1；appear |
| 13.44 | 13.20 | -7 | appear r0c0 | change r1c2 |
| 14.02 | 13.90 | -4 | change r0c1,r2c1,r2c2,r3c1,r3c2；change r0c1,r1c1；change r1c1 | disappear r2c1,r2c2；change r3c1,r3c2 |
| 15.37 | 15.33 | -1 | disappear r0c1,r1c0,r1c1,r2c0,r2c1；change r0c0,r0c2,r0c3,r1c | disappear r0c0,r0c1,r1c0,r2c0；change r0c2,r1c1,r1c2,r1c3,r2c |
| 16.58 | 16.70 | +4 | change r0c0,r0c1,r1c0；appear r1c1；appear r2c1,r2c2；change r3 | disappear r2c1,r2c2；change r2c3,r3c1,r3c2 |
| 17.88 | 17.67 | -6 | appear r1c0；change r1c1；change r1c0,r1c1 | appear r2c0；change r2c1 |
| 19.35 | 19.67 | +9 | change r1c1；disappear r1c0,r1c1,r1c2,r1c3,r2c1,r2c2；change r | change r1c3,r2c2,r2c3；change r1c0,r1c2,r1c3,r2c0,r2c1,r2c2,r |
| 21.10 | 21.03 | -2 | change r1c1；change r1c3,r2c0,r2c1,r3c0,r3c1,r3c2；appear r1c1 | change r1c0 |
| 22.71 | 22.70 | +0 | change r0c2,r1c3；change r0c2；change r0c2；change r0c2；cut | change r2c1,r2c2,r3c1,r3c2 |

- 未配对（原片）：0.63, 2.29, 7.21, 8.60
- 未配对（复刻）：1.63, 3.57, 7.90, 11.27, 18.77, 21.60
- 连续运动区间（窗口 > 2 s，不参与配对）：原片 3.1–6.4, 11.7–14.1；复刻 4.8–8.8

## 节奏

| 指标 | 原片 | 复刻 |
|---|---|---|
| 变化窗口数 | 16 | 17 |
| 窗口/秒 | 0.70 | 0.72 |
| 静止中位数 s | 0.78 | 1.10 |
| 最长静止 s | 1.35 | 2.07 |

## 色调（measure look --compare，复刻 ÷ 原片）

- 亮度比 1.04，对比度比 0.94，饱和度比 0.75，冷暖差 3.7；HyperFrames 判定 same_look = True

## 缓动（measure curve --compare）

- 本段未指定

## 结论

<!-- 结论：以下由模型与 Reviewer 填写，重跑 compare_repro 时保留 -->

> 判断人：模型（基于 pairs.png、side-by-side.mp4 与上表），**待 T7 独立 Reviewer 复核**。结论口径：复刻与原片的接近程度。

| 维度 | 结论 | 依据 |
|---|---|---|
| 版式 | equivalent | 右缘锚点位置与尺度、左侧话题区、路径线折入锚点、三排人群回路、编号清单累加均与原片对位（pairs 7.9 / 13.4 / 17.7 / 22.7 s）。**有意偏离**：锚点名用 tag 档常驻，原片锚点文字随图谱缩小到不可读（GEN-013 机会项） |
| 动效 | equivalent | 甩到北辰系全景 → 停 → 缩成锚点、路径线生长、行走（两帧步态）、指南针摇摆、回路描线带箭头、清单缩到左上、上升箭头均与过程帧一致；行走剪影无肢体细节 |
| 节奏 | equivalent（有偏差） | 变化窗口 0.72 /s 对 0.70 /s；10 组事件配对。S001 只有 2.2 s（原片 3.4 s），原因是 TTS 前段语速快，姓名标签已提前到「声屿科技」出现 |
| 色调 | equivalent | v002 时 `same_look = false`（饱和度比 0.72）；v003 加粗流束后 `same_look = true`（0.75） |
| 素材差距 | worse | 两位人物为真人抠像 → 无脸剪影；行走人群与指南针、芯片为写实素材 → 简化 SVG |

**迭代记录**：v001 → v002 人物卡按 cue 出现、姓名提前、步态初值；v002 → v003 按对照加粗流束、话题标签改 tag 档、指南针缩到左上保留、箭头加长；v004 修指南针被标签遮挡。
