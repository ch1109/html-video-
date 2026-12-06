# 双版本对照：PROJECT-S2-MIG-3 (v008) vs PROJECT-S2-EVOLVE (v003)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S2-MIG-3 (v008) | PROJECT-S2-EVOLVE (v003) |
|---|---|---|
| 时长（s） | 43.00 | 43.00 |
| 变化窗口数 | 31 | 28 |
| 窗口密度（个/s） | 0.72 | 0.65 |
| 静止中位数（s，measure） | 1.33 | 1.25 |
| 最长静止（s，check_output） | {'startFrame': 407, 'endFrame': 469, 'sec': 2.1} | {'startFrame': 793, 'endFrame': 847, 'sec': 1.833} |
| 转场空帧（blank-run） | 0 | 0 |
| 关键标签最小在屏（s） | 1.38 | 1.38 |
| 关键标签中位在屏（s） | 3.25 | 3.53 |
| 交付响度（LUFS） | {'I': -16.0, 'LRA': 0.9, 'TP': -3.9} | {'I': -16.0, 'LRA': 0.9, 'TP': -3.9} |

## 事件配对（measure events --map）

| PROJECT-S2-MIG-3 (v008) s | PROJECT-S2-EVOLVE (v003) s | 偏差（帧） | PROJECT-S2-MIG-3 (v008) 变化 | PROJECT-S2-EVOLVE (v003) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | change r1c1,r1c2,r2c2,r3c1,r3c2；appear r2c1 | disappear r1c2；change r1c1,r2c1,r2c2,r3c1,r3c2 |
| 1.37 | 1.30 | -2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 |
| 2.70 | 2.70 | +0 | disappear r2c1,r2c2；change r1c1,r1c2,r3c1,r3c2 | appear r2c1,r2c2；change r1c2,r3c1,r3c2 |
| 4.03 | 4.03 | +0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2；change r0c0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2 |
| 5.33 | 5.67 | +10 | change r0c1；change r0c1 | change r0c1；disappear r2c1,r2c2；change r2c3,r3c1,r |
| 6.07 | 6.57 | +15 | disappear r2c1,r2c2；change r0c2,r2c3,r3c1,r3c2 | change r0c2 |
| 7.37 | 7.67 | +9 | change r1c2；appear r2c1,r2c2；change r2c0,r2c3,r3c1 | change r1c2,r2c0,r2c3,r3c1,r3c2；appear r2c1,r2c2 |
| 9.17 | 9.07 | -3 | change r1c2 | change r0c1,r0c2,r1c1,r1c2,r2c1,r2c2；appear r1c3；a |
| 10.50 | 10.50 | +0 | appear r2c0,r2c1,r2c2,r2c3；change r2c2,r2c3,r3c1,r | appear r2c0,r2c1,r2c2,r2c3；change r2c2,r2c3,r3c1,r |
| 12.47 | 12.47 | +0 | disappear r0c0,r0c1,r0c2,r1c0,r1c1,r1c2,r1c3,r2c0, | disappear r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2,r2c3； |
| 15.60 | 15.53 | -2 | change r1c0；appear r0c0,r1c1,r1c2,r1c3；change r0c1 | appear r1c1；change r1c2 |
| 19.70 | 19.70 | +0 | appear r2c1,r2c2；change r2c0,r3c1,r3c2 | appear r2c1,r2c2；change r2c0,r3c1,r3c2 |
| 21.10 | 21.10 | +0 | appear r0c0,r0c1,r1c2,r2c0,r2c1；change r0c0,r0c2,r | disappear r2c0,r2c1,r2c2；change r0c0,r0c1,r0c2,r0c |
| 24.33 | 24.33 | +0 | disappear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c | appear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c2 |
| 25.70 | 25.70 | +0 | disappear r2c1；change r2c2,r3c1,r3c2 | disappear r2c1；change r2c2,r3c1,r3c2；change r0c2；a |
| 27.13 | 27.13 | +0 | disappear r2c1,r2c2；change r3c1,r3c2 | disappear r2c1,r2c2；change r3c1,r3c2 |
| 28.20 | 28.20 | +0 | appear r2c0,r2c1,r2c2；change r2c1,r3c1,r3c2 | appear r2c0,r2c1,r2c2；change r1c3,r2c1,r3c1,r3c2 |
| 29.90 | 29.90 | +0 | disappear r0c3,r1c2,r2c0,r2c1,r2c2,r3c1,r3c2；chang | disappear r2c2；cut；change r3c0；change r0c0,r1c0；ap |
| 31.87 | 31.87 | +0 | appear r2c1,r2c2；change r3c1,r3c2 | appear r2c1,r2c2；change r3c1,r3c2；appear r1c2 |
| 33.27 | 33.67 | +12 | change r0c0,r0c1；appear r2c1,r2c2；change r3c1,r3c2 | appear r2c1,r2c2；change r3c1,r3c2；change r1c2；appe |
| 36.53 | 36.50 | -1 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 | change r1c2；appear r2c1,r2c2；change r3c1,r3c2 |
| 38.00 | 38.00 | +0 | change r2c1,r2c2 | change r2c1,r2c2 |
| 39.03 | 39.03 | +0 | change r2c1,r2c2,r3c1,r3c2；appear r2c0,r2c1,r2c2,r | change r2c1,r2c2,r3c1,r3c2；appear r2c0,r2c1,r2c2,r |
| 40.50 | 40.50 | +0 | appear r2c1,r2c2；change r3c1,r3c2 | change r2c1,r2c2,r3c1,r3c2；change r1c2,r2c0,r2c1,r |

- 未配对（PROJECT-S2-MIG-3 (v008)）：13.30, 15.10, 17.40, 22.97, 31.10, 34.60, 41.73
- 未配对（PROJECT-S2-EVOLVE (v003)）：4.77, 14.57, 16.33, 35.30
- 连续运动区间（> 2 s）：PROJECT-S2-MIG-3 (v008) 无；PROJECT-S2-EVOLVE (v003) 无

## 色调对照（measure look --compare）

- 亮度比 1，对比度比 1.04，饱和度比 0.99，冷暖差 0.4，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | unverified | |
| 风格辨识度 | unverified | |
| 画面审美与质感 | unverified | |
| 动效与连续性 | unverified | |
| 音画与信息节奏 | unverified | |
