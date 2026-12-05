# 复刻对照：C 段

- 原段：REF-001 246.652–269.652 s（23.00 s）
- 复刻：`projects/PROJECT-S1-REPRO-C/exports/v009.mp4`（23.67 s）；按相对时间线性缩放对齐，时刻均为复刻时间轴
- 本地对照（含原片画面，**不入库**）：`local/side-by-side.mp4`、`local/pairs.png`

## 事件配对（measure events --map，4×4 网格窗口）

| 原片（缩放后 s） | 复刻 s | 偏差（帧） | 原片变化 | 复刻变化 |
|---|---|---|---|---|
| 0.05 | 0.00 | -1 | cut | appear r1c1,r2c0；change r1c0,r2c1,r2c2,r2c3,r3c1,r3c2；appear |
| 2.28 | 2.10 | -5 | disappear r2c1,r2c2；change r3c1,r3c2 | change r2c0,r2c1,r2c2,r2c3,r3c1,r3c2；change r0c1,r0c3,r1c0,r |
| 10.20 | 9.90 | -9 | change r2c1,r2c2,r3c1,r3c2；change r2c1,r2c2,r3c1,r3c2；appear | disappear r2c1,r2c2；change r1c1,r3c1,r3c2；change r1c1；appear |
| 14.00 | 13.90 | -3 | change r0c1,r2c1,r2c2,r3c1,r3c2；change r0c1,r1c1；change r1c1 | disappear r2c1,r2c2；change r3c1,r3c2 |
| 15.35 | 15.47 | +4 | disappear r0c1,r1c0,r1c1,r2c0,r2c1；change r0c0,r0c2,r0c3,r1c | disappear r0c0,r0c1；change r0c2,r1c0,r1c1,r1c2,r1c3,r2c0,r2c |
| 16.55 | 16.70 | +4 | change r0c0,r0c1,r1c0；appear r1c1；appear r2c1,r2c2；change r3 | disappear r2c1,r2c2；change r2c3,r3c1,r3c2 |
| 17.85 | 17.67 | -6 | appear r1c0；change r1c1；change r1c0,r1c1 | appear r2c0；change r2c1 |
| 19.33 | 19.67 | +10 | change r1c1；disappear r1c0,r1c1,r1c2,r1c3,r2c1,r2c2；change r | change r1c3,r2c2,r2c3；change r1c0,r1c2,r1c3,r2c0,r2c1,r2c2,r |
| 21.07 | 21.03 | -1 | change r1c1；change r1c3,r2c0,r2c1,r3c0,r3c1,r3c2；appear r1c1 | change r1c0 |
| 22.68 | 22.70 | +1 | change r0c2,r1c3；change r0c2；change r0c2；change r0c2；cut | change r2c1,r2c2,r3c1,r3c2 |

- 未配对（原片）：0.63, 7.20, 8.59, 13.42
- 未配对（复刻）：3.73, 8.03, 11.27, 11.60, 18.77, 21.60
- 连续运动区间（窗口 > 2 s，不参与配对）：原片 3.1–6.4, 11.7–14.0；复刻 4.8–8.8

## 节奏

| 指标 | 原片 | 复刻 |
|---|---|---|
| 变化窗口数 | 16 | 17 |
| 窗口/秒 | 0.70 | 0.72 |
| 静止中位数 s | 0.78 | 1.10 |
| 最长静止 s | 1.35 | 2.07 |

## 色调（measure look --compare，复刻 ÷ 原片）

- 亮度比 1.03，对比度比 1.02，饱和度比 0.84，冷暖差 2.3；HyperFrames 判定 same_look = True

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

### 独立复核（T7.2）与复核后迭代

Reviewer 报告全文：`../review-T7.2.md`（干净上下文，只看复核包与复刻 MP4，未接触原片视频）。下表是我对每条结论的核实与处理；修改后的对照数据见上方各表（已按新版本重跑）。

| Reviewer 结论 | 核实 | 处理 |
|---|---|---|
| 「陈默／声屿科技」完整在屏约 0.75 / 0.2 s | 属实 | 姓名在人物落定即揭示、公司随「声屿科技」，揭示 0.4 s；全景甩入锚点由「北」推到「系」；v009 两者各约 1 s（原片 ≥ 1.2 s，受 TTS 语速限制） |
| 人物卡没有连到图谱节点 | 属实（原片连到派系节点） | 新增钴蓝折线连到「映画系」；节点右移，人物滑入时不再遮住节点 |
| 锚点 9 个白框没有文字，像占位 | 属实 | 缩成锚点时去向框填满钴蓝，形成实心钴蓝块 |
| 「1 自研模型」随芯片缩到 0.55 | 属实 | 标签移出缩放组，单独平移到缩小后的芯片右侧，保持 tag 档 |
| 人群原位淡入；指南针先缩到左上停留 | 属实（核对 `process/c32-loop`：人群自下而上逐排从左侧滑入，指南针原大，人群到齐后向左上甩出） | 按过程帧重做 |
| 时钟晚于回路 | 属实（原片 f5972 时钟先落下） | 时钟与回路同时开始，时钟从上方落下 |
| 2.03–2.1 s 只有滑入中的色块 | 属实 | kit 转场重叠修正 |
| 行人、人群都是同一剪影 | 素材差距 | 不改，已列局限 |

**迭代记录（续）**：v005 → v006 → v007（首帧网点块即在屏，blank-run 0–0.4 s）→ v008/v009（指南针出画后的告警）。剩余 rotation_pivot_drift 出现在指南针整体平移出画时，属于包围盒位移，抽帧核对无偏心旋转。
