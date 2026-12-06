# 双版本对照：PROJECT-S4-C (v004) vs PROJECT-S4-C-EVOLVE (v003)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S4-C (v004) | PROJECT-S4-C-EVOLVE (v003) |
|---|---|---|
| 时长（s） | 31.03 | 31.03 |
| 变化窗口数 | 16 | 18 |
| 窗口密度（个/s） | 0.52 | 0.58 |
| 静止中位数（s，measure） | 1.57 | 2.23 |
| 最长静止（s，check_output） | {'startFrame': 874, 'endFrame': 930, 'sec': 1.9} | {'startFrame': 94, 'endFrame': 144, 'sec': 1.7} |
| 转场空帧（blank-run） | 0 | 0 |
| 关键标签最小在屏（s） | — | — |
| 关键标签中位在屏（s） | — | — |
| 交付响度（LUFS） | {'I': -15.9, 'LRA': 0.9, 'TP': -3.8} | {'I': -15.9, 'LRA': 0.9, 'TP': -3.8} |

## 事件配对（measure events --map）

| PROJECT-S4-C (v004) s | PROJECT-S4-C-EVOLVE (v003) s | 偏差（帧） | PROJECT-S4-C (v004) 变化 | PROJECT-S4-C-EVOLVE (v003) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | appear r1c0,r1c1,r1c2,r2c1,r3c1,r3c2；change r0c0,r | appear r0c0,r0c1,r0c2,r1c0,r1c1,r1c2,r2c1,r2c2,r3c |
| 2.73 | 2.73 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 4.77 | 4.77 | +0 | appear r1c0,r1c1,r1c2；change r0c0,r0c1,r0c2,r0c3,r | cut；change r1c1；change r2c0,r2c1 |
| 6.73 | 6.73 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 9.23 | 9.23 | +0 | cut | cut |
| 13.87 | 13.87 | +0 | cut；change r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2 | cut |
| 16.53 | 16.53 | +0 | change r3c0,r3c1,r3c2 | change r3c1,r3c2 |
| 18.03 | 18.03 | +0 | cut | cut；change r1c1,r2c2；change r1c1,r1c2 |
| 22.20 | 22.20 | +0 | cut | cut；change r1c1；change r2c1 |
| 24.63 | 24.63 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 26.67 | 26.67 | +0 | disappear r0c0,r0c1,r0c2,r1c3,r2c0,r2c1,r2c2,r2c3； | cut；change r1c2；change r2c1,r2c2 |
| 28.60 | 28.60 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 30.37 | 30.37 | +0 | disappear r3c2；change r3c1 | disappear r3c2；change r3c1 |

- 未配对（PROJECT-S4-C (v004)）：22.77
- 未配对（PROJECT-S4-C-EVOLVE (v003)）：9.83, 10.97, 11.73, 12.57
- 连续运动区间（> 2 s）：PROJECT-S4-C (v004) 9.4–13.1, 18.2–21.7；PROJECT-S4-C-EVOLVE (v003) 19.1–21.9

## 色调对照（measure look --compare）

- 亮度比 0.81，对比度比 0.76，饱和度比 1.05，冷暖差 0.7，same_look = False

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | mixed | S4-C-EVOLVE(v003) 拆解细目丰富；S4-C(v004) 核心锚点与天平因果隐喻更凝练（三轮盲审 `seed=99` 核验） |
| 风格辨识度 | worse | 相对于升级后采用全片实体暖棉纸与机械天平的 S4-C(v004)，S4-C-EVOLVE 仍偏扁平暗框 UI 且 S002–S007 留有英文前缀（基于静态帧） |
| 画面审美与质感 | worse | `luma_ratio=0.81`，S4-C(v004) 暖棉纸聚光层次更符合 STYLE-002 暗房审片台质感（基于静态帧） |
| 动效与连续性 | mixed | S4-C(v004) 静止中位数 `1.57s` 优于 `2.23s` 且有 2 段 >2s 连续运动，S006 呈现逐项揭示；S4-C-EVOLVE 未连续播放未验证阻尼听感 |
| 音画与信息节奏 | equivalent | 13 处主事件偏差 `0 帧`，响度 `-15.9 LUFS` 完全一致（未听实际声音） |
