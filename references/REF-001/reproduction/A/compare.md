# 复刻对照：A 段

- 原段：REF-001 0.000–20.957 s（20.96 s）
- 复刻：`projects/PROJECT-S1-REPRO-A/exports/v003.mp4`（21.53 s）；按相对时间线性缩放对齐，时刻均为复刻时间轴
- 本地对照（含原片画面，**不入库**）：`local/side-by-side.mp4`、`local/pairs.png`

## 事件配对（measure events --map，4×4 网格窗口）

| 原片（缩放后 s） | 复刻 s | 偏差（帧） | 原片变化 | 复刻变化 |
|---|---|---|---|---|
| 0.00 | 0.03 | +1 | cut；change r3c2,r3c3 | change r2c1,r2c2,r3c1,r3c2；appear r0c1,r0c2,r1c1,r1c2,r1c3,r |
| 5.45 | 5.53 | +2 | disappear r0c1,r0c3,r1c1,r1c2,r1c3,r2c1,r2c3 | change r0c0,r0c2,r0c3,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2,r2c3,r3c |
| 8.22 | 8.27 | +1 | appear r0c3,r1c1,r1c3,r2c1,r2c2,r3c2 | change r2c1,r2c2,r3c1,r3c2；change r1c2；cut |
| 10.99 | 10.80 | -6 | change r1c2,r2c2,r2c3,r3c1,r3c2,r3c3；disappear r2c1 | disappear r2c1；change r2c2,r3c1,r3c2；appear r2c1；change r2c2 |
| 12.78 | 12.37 | -12 | appear r2c1,r2c2 | disappear r2c1,r2c2；change r3c1,r3c2 |
| 13.27 | 13.37 | +3 | disappear r0c1,r0c2,r0c3,r1c0,r1c1,r1c2,r1c3,r2c2,r2c3；chang | disappear r0c0,r0c1,r0c2,r0c3,r1c0,r2c0,r2c1,r3c0,r3c2,r3c3； |
| 15.86 | 16.13 | +8 | disappear r1c3,r2c3,r3c3 | appear r2c1,r2c2；change r3c1,r3c2 |
| 17.33 | 16.97 | -11 | disappear r0c1,r0c2,r0c3；disappear r2c1,r3c1,r3c2,r3c3；appea | change r2c1；cut；appear r1c2,r2c2,r2c3,r3c3；change r1c3,r2c1, |
| 19.39 | 19.43 | +1 | appear r2c1 | appear r2c2；change r2c0,r2c1,r3c1,r3c2 |

- 未配对（原片）：0.54, 4.24, 8.09, 9.56, 14.34, 21.13
- 未配对（复刻）：1.13, 2.17, 3.67, 4.80, 6.83, 8.93, 15.13, 18.30, 20.50
- 连续运动区间（窗口 > 2 s，不参与配对）：原片 1.0–10.8, 14.3–21.6；复刻 无

## 节奏

| 指标 | 原片 | 复刻 |
|---|---|---|
| 变化窗口数 | 17 | 18 |
| 窗口/秒 | 0.81 | 0.84 |
| 静止中位数 s | 0.61 | 0.97 |
| 最长静止 s | 1.13 | 1.57 |

## 色调（measure look --compare，复刻 ÷ 原片）

- 亮度比 1.04，对比度比 0.94，饱和度比 0.80，冷暖差 0.2；HyperFrames 判定 same_look = True

## 缓动（measure curve --compare）

| 名称 | 属性 | 时长（帧，原片 23 fps → 复刻 30 fps） | 缓动 | 过冲 % | 同族 | 曲线 rmse |
|---|---|---|---|---|---|---|
| 钴蓝方块滑入（GEN-007） | x | 13 → 23 | power1.out → back.out(0.8) | 0 → 12.5 | False | 0.202 |
| 钴蓝方块滑入（GEN-007） | w | 20 → 8 | back.out(1.0) → none | 4.6 → 0 | False | 0.297 |
| 钴蓝方块滑入（GEN-007） | ink | 19 → 8 | back.out(0.7) → none | 3.3 → 0 | False | 0.276 |

> 注意：ROI 内若有其他运动（转场重叠、模糊），曲线会被污染；rmse 大于 0.2 的行只作参考。

## 结论

<!-- 结论：以下由模型与 Reviewer 填写，重跑 compare_repro 时保留 -->

> 判断人：模型（基于 pairs.png、side-by-side.mp4 与上表），**待 T7 独立 Reviewer 复核**。结论口径：复刻与原片的接近程度。

| 维度 | 结论 | 依据 |
|---|---|---|
| 版式 | equivalent | 空间 → 人物卡 → 工牌 → 方块 → 证据照片 → 时钟 → 问句，7 个画面状态与原片逐一对位（pairs 1.1 / 4.2 / 9.6 / 13.4 / 16.1 / 19.4 s）；偏移钴蓝块、黑底标签、底部静物带位置一致 |
| 动效 | equivalent（结构）／unverified（曲线） | 整屏上甩 + 右侧滑入、标签左缘固定向右揭示、X 两笔描出均与过程帧一致；钴蓝方块滑入的 `curve` 被转场重叠和水平运动模糊污染（rmse 0.20–0.30），时长与缓动不下结论 |
| 节奏 | equivalent | 变化窗口 0.84 /s 对原片 0.81 /s；9 组事件配对，偏差多在 ±12 帧；v003 按对照把「人物卡甩出」「提问者入画」各提前约 1 s。复刻的静止中位数更长（0.97 s 对 0.61 s），原片的短 hold 可能来自实拍颗粒和讲话视频，未追 |
| 色调 | equivalent | `same_look = true`；饱和度比 0.80（原片有实拍肤色与更多蓝色画面） |
| 素材差距 | worse | 无真实摄影抠像：人物为无脸剪影，办公实景为示意图，原片 10.8–13.4 s 的讲话视频在复刻中是静态剪影；金属物件无写实质感 |

**迭代记录**：v001 → v002 锚点对齐（会议室标签、X 后即甩、问号放大）；v002 → v003 按对照提前两处转场、问句气泡放大到 tag 档（kit 级修改）。
