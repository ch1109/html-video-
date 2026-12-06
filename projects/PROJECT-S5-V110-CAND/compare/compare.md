# 双版本对照：PROJECT-S5-V100-BASE (v002) vs PROJECT-S5-V110-CAND (v002)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S5-V100-BASE (v002) | PROJECT-S5-V110-CAND (v002) |
|---|---|---|
| 时长（s） | 11.87 | 11.87 |
| 变化窗口数 | 6 | 6 |
| 窗口密度（个/s） | 0.51 | 0.51 |
| 静止中位数（s，measure） | 2.80 | 3.77 |
| 最长静止（s，check_output） | {'startFrame': 196, 'endFrame': 259, 'sec': 2.133} | {'startFrame': 197, 'endFrame': 259, 'sec': 2.1} |
| 转场空帧（blank-run） | 0 | 0 |
| 关键标签最小在屏（s） | — | — |
| 关键标签中位在屏（s） | — | — |
| 交付响度（LUFS） | {'I': -15.9, 'LRA': 0.9, 'TP': -4.3} | {'I': -15.9, 'LRA': 0.9, 'TP': -4.3} |

## 事件配对（measure events --map）

| PROJECT-S5-V100-BASE (v002) s | PROJECT-S5-V110-CAND (v002) s | 偏差（帧） | PROJECT-S5-V100-BASE (v002) 变化 | PROJECT-S5-V110-CAND (v002) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | appear r1c0,r1c1,r1c2；change r0c0,r0c1,r0c2,r0c3,r | appear r1c0,r1c1,r1c2；change r0c0,r0c1,r0c2,r0c3,r |
| 4.10 | 4.10 | +0 | cut；change r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2 | cut；change r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2 |
| 6.50 | 6.50 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 8.60 | 8.60 | +0 | cut | cut |
| 9.17 | 9.17 | +0 | change r2c1,r2c2；appear r2c1,r2c2；change r2c0,r2c3 | change r2c1,r2c2；appear r2c1；change r2c0,r2c2,r2c3 |
| 11.50 | 11.50 | +0 | disappear r3c1,r3c2 | disappear r3c1,r3c2 |

- 未配对（PROJECT-S5-V100-BASE (v002)）：无
- 未配对（PROJECT-S5-V110-CAND (v002)）：无
- 连续运动区间（> 2 s）：PROJECT-S5-V100-BASE (v002) 无；PROJECT-S5-V110-CAND (v002) 无

## 色调对照（measure look --compare）

- 亮度比 1.01，对比度比 1.01，饱和度比 0.99，冷暖差 0.1，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | unverified | |
| 风格辨识度 | unverified | |
| 画面审美与质感 | unverified | |
| 动效与连续性 | unverified | |
| 音画与信息节奏 | unverified | |
