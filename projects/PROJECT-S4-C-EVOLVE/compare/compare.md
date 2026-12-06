# 双版本对照：PROJECT-S4-C (v002) vs PROJECT-S4-C-EVOLVE (v001)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S4-C (v002) | PROJECT-S4-C-EVOLVE (v001) |
|---|---|---|
| 时长（s） | 31.03 | 31.03 |
| 变化窗口数 | 18 | 18 |
| 窗口密度（个/s） | 0.58 | 0.58 |
| 静止中位数（s，measure） | 2.03 | 2.23 |
| 最长静止（s，check_output） | {'startFrame': 93, 'endFrame': 144, 'sec': 1.733} | {'startFrame': 94, 'endFrame': 144, 'sec': 1.7} |
| 转场空帧（blank-run） | 0 | 0 |
| 关键标签最小在屏（s） | — | — |
| 关键标签中位在屏（s） | — | — |
| 交付响度（LUFS） | {'I': -15.9, 'LRA': 0.9, 'TP': -3.8} | {'I': -15.9, 'LRA': 0.9, 'TP': -3.8} |

## 事件配对（measure events --map）

| PROJECT-S4-C (v002) s | PROJECT-S4-C-EVOLVE (v001) s | 偏差（帧） | PROJECT-S4-C (v002) 变化 | PROJECT-S4-C-EVOLVE (v001) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | appear r0c1,r1c1,r1c2；change r0c0,r0c2,r0c3,r1c0,r | appear r0c0,r0c1,r0c2,r1c1,r1c2,r2c1,r2c2,r3c1,r3c |
| 2.73 | 2.73 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 4.77 | 4.77 | +0 | appear r0c1,r1c1,r1c2；change r0c0,r0c2,r0c3,r1c0,r | cut；change r1c1；change r2c0,r2c1 |
| 6.73 | 6.73 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 9.23 | 9.23 | +0 | appear r0c0,r0c1,r0c2,r1c0,r1c1,r1c2,r1c3；change r | cut |
| 13.87 | 13.87 | +0 | cut；change r1c0,r1c1,r1c2,r2c0,r2c1,r2c2 | cut |
| 16.53 | 16.53 | +0 | change r3c0,r3c1,r3c2 | change r3c1,r3c2 |
| 18.03 | 18.03 | +0 | cut | cut；change r1c1,r2c2；change r1c1,r1c2 |
| 22.20 | 22.20 | +0 | disappear r0c0,r0c1,r0c2,r0c3,r1c0,r1c1,r1c2,r1c3, | cut；change r1c1；appear r2c1 |
| 24.63 | 24.63 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 26.67 | 26.67 | +0 | disappear r0c0,r0c1,r0c2,r1c1,r2c0,r2c1,r3c1,r3c2； | cut；change r1c2；change r2c0,r2c1,r2c2,r2c3 |
| 28.33 | 28.60 | +8 | change r3c2；change r3c1,r3c2 | change r3c1,r3c2 |
| 30.37 | 30.37 | +0 | disappear r3c2；change r3c1 | disappear r3c2；change r3c1 |

- 未配对（PROJECT-S4-C (v002)）：15.53, 16.93, 29.73
- 未配对（PROJECT-S4-C-EVOLVE (v001)）：9.83, 10.97, 11.73, 12.57
- 连续运动区间（> 2 s）：PROJECT-S4-C (v002) 9.4–13.1, 18.2–21.7；PROJECT-S4-C-EVOLVE (v001) 19.1–21.9

## 色调对照（measure look --compare）

- 亮度比 1.09，对比度比 1.06，饱和度比 0.98，冷暖差 3.3，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | unverified | |
| 风格辨识度 | unverified | |
| 画面审美与质感 | unverified | |
| 动效与连续性 | unverified | |
| 音画与信息节奏 | unverified | |
