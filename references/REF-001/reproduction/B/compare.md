# 复刻对照：B 段

- 原段：REF-001 20.957–34.087 s（13.13 s）
- 复刻：`projects/PROJECT-S1-REPRO-B/exports/v005.mp4`（14.00 s）；按相对时间线性缩放对齐，时刻均为复刻时间轴
- 本地对照（含原片画面，**不入库**）：`local/side-by-side.mp4`、`local/pairs.png`

## 事件配对（measure events --map，4×4 网格窗口）

| 原片（缩放后 s） | 复刻 s | 偏差（帧） | 原片变化 | 复刻变化 |
|---|---|---|---|---|
| 2.64 | 3.13 | +15 | appear r0c1；appear r0c3；change r0c2,r1c0,r1c1,r2c1,r2c2；chan | disappear r2c1,r2c2；change r3c1,r3c2；appear r0c1,r0c2,r0c3 |
| 4.03 | 4.17 | +4 | change r0c2,r1c0,r1c1,r2c1,r2c2,r3c1,r3c2；change r0c2,r1c0,r | appear r1c3,r2c1,r2c2；change r3c1,r3c2；change r1c2 |
| 5.61 | 5.47 | -4 | change r0c2,r1c0,r1c1,r2c1；disappear r1c2,r1c3,r2c2；change r | disappear r1c3；change r1c2,r2c2,r2c3,r3c1,r3c2,r3c3；appear r |
| 6.49 | 6.57 | +2 | change r0c2,r1c0,r1c1,r2c2,r2c3；change r0c2,r1c0,r1c1,r2c1；c | appear r2c2,r2c3；change r2c1,r2c2,r3c1,r3c2；disappear r0c1,r |
| 7.93 | 7.43 | -15 | disappear r0c1,r0c2,r0c3,r1c0,r1c1；disappear r3c2 | change r1c2,r1c3,r2c0,r2c1,r2c2,r2c3,r3c0,r3c1,r3c2；disappea |
| 9.78 | 9.43 | -10 | appear r1c1,r1c2 | change r2c1；change r0c2,r0c3,r2c2,r3c1,r3c2；appear r2c1 |
| 11.22 | 11.17 | -2 | appear r0c3；change r0c1,r0c2,r2c1,r2c2；change r0c1,r0c2,r2c1 | appear r2c2；change r2c1,r3c1,r3c2 |

- 未配对（原片）：0.05, 1.34, 12.70
- 未配对（复刻）：0.80, 1.87, 11.90, 13.37
- 连续运动区间（窗口 > 2 s，不参与配对）：原片 8.0–12.0；复刻 无

## 节奏

| 指标 | 原片 | 复刻 |
|---|---|---|
| 变化窗口数 | 11 | 11 |
| 窗口/秒 | 0.84 | 0.79 |
| 静止中位数 s | — | 0.87 |
| 最长静止 s | — | 1.47 |

## 色调（measure look --compare，复刻 ÷ 原片）

- 亮度比 1.02，对比度比 0.88，饱和度比 1.17，冷暖差 -3.2；HyperFrames 判定 same_look = True

## 缓动（measure curve --compare）

| 名称 | 属性 | 时长（帧，原片 23 fps → 复刻 30 fps） | 缓动 | 过冲 % | 同族 | 曲线 rmse |
|---|---|---|---|---|---|---|
| 标签「极大的耐心」揭示（GEN-002） | x | 16 → 16 | power2.out → sine.out | 0 → 0 | False | 0.112 |
| 标签「极大的耐心」揭示（GEN-002） | y | None | None | None | None | — |
| 标签「极大的耐心」揭示（GEN-002） | w | 15 → 18 | power1.out → sine.out | 0 → 0 | False | 0.099 |
| 标签「极大的耐心」揭示（GEN-002） | h | 1 → 1 | none → none | 0 → 0 | True | 0 |
| 标签「极大的耐心」揭示（GEN-002） | ink | 15 → 19 | power2.out → power1.out | 0 → 0 | True | 0.109 |

> 注意：ROI 内若有其他运动（转场重叠、模糊），曲线会被污染；rmse 大于 0.2 的行只作参考。

## 结论

<!-- 结论：以下由模型与 Reviewer 填写，重跑 compare_repro 时保留 -->

> 判断人：模型（基于 pairs.png、side-by-side.mp4 与上表），**待 T7 独立 Reviewer 复核**。结论口径：复刻与原片的接近程度。

| 维度 | 结论 | 依据 |
|---|---|---|
| 版式 | equivalent（有偏差） | 沙漏 + 紧贴的蓝柱、标签、纸堆柱 + 钴蓝底座 + 街机、底部静物带均对位；「等待的时间」标签为避让街机用 label 档，字号约为原片 0.77 倍 |
| 动效 | equivalent | 标签揭示 `curve`：宽度 15 帧@23 fps（0.65 s）对 18 帧@30 fps（0.60 s），power1.out 对 sine.out（曲线 rmse 0.099），ink 同族；转场方向按过程帧实测为「旧画面右推、新画面自左入」（kit 新增 right 方向）；v005 补上「没做成」时手柄翻落 |
| 节奏 | equivalent | 变化窗口 0.79 /s 对 0.84 /s；7 组事件配对，标签出现比原片晚约 0.5 s（TTS 在「需要极大的耐心」之前的语速与原声不同，按字级锚点仍对在「需」上） |
| 色调 | equivalent | `same_look = true`；饱和度比 1.17（复刻的蓝柱更纯） |
| 素材差距 | worse | 原片沙漏为写实金属与玻璃，纸堆凌乱有厚度，手柄与扶手椅为实物摄影；复刻为简化 SVG |

**迭代记录**：v001 纸堆被 clip-path 全部裁掉 → v002 修复；v002 转场中途空白灰屏约 0.3 s → v003 新画面带内容滑入；v004 标签锚点；v005 按对照补手柄坠落、沙漏细长化、蓝柱贴近、街机落在纸堆上。
