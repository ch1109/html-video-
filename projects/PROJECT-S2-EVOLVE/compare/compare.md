# 双版本对照：PROJECT-S2-MIG-3 (v011) vs PROJECT-S2-EVOLVE (v005)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S2-MIG-3 (v011) | PROJECT-S2-EVOLVE (v005) |
|---|---|---|
| 时长（s） | 43.00 | 43.00 |
| 变化窗口数 | 31 | 27 |
| 窗口密度（个/s） | 0.72 | 0.63 |
| 静止中位数（s，measure） | 1.30 | 1.25 |
| 最长静止（s，check_output） | {'startFrame': 401, 'endFrame': 469, 'sec': 2.3} | {'startFrame': 792, 'endFrame': 847, 'sec': 1.867} |
| 转场空帧（blank-run） | 0 | 0 |
| 关键标签最小在屏（s） | 1.38 | 1.38 |
| 关键标签中位在屏（s） | 3.25 | 3.53 |
| 交付响度（LUFS） | {'I': -16.0, 'LRA': 0.9, 'TP': -3.9} | {'I': -16.0, 'LRA': 0.9, 'TP': -3.9} |

## 事件配对（measure events --map）

| PROJECT-S2-MIG-3 (v011) s | PROJECT-S2-EVOLVE (v005) s | 偏差（帧） | PROJECT-S2-MIG-3 (v011) 变化 | PROJECT-S2-EVOLVE (v005) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | change r1c1,r1c2,r2c2,r3c1,r3c2；appear r2c1 | disappear r1c2；change r1c1,r2c1,r2c2,r3c1,r3c2 |
| 1.37 | 1.30 | -2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 |
| 2.70 | 2.70 | +0 | appear r2c1,r2c2；change r1c2,r3c1,r3c2 | appear r2c1,r2c2；change r1c2,r3c1,r3c2 |
| 4.03 | 4.03 | +0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2；change r0c0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2 |
| 5.33 | 5.67 | +10 | change r0c1；change r0c1 | change r0c1；disappear r2c1,r2c2；change r2c3,r3c1,r |
| 6.07 | 6.57 | +15 | disappear r2c1,r2c2；change r0c2,r2c3,r3c1,r3c2 | change r0c2 |
| 7.33 | 7.70 | +11 | change r1c2；appear r2c1,r2c2；change r2c0,r2c3,r3c1 | change r1c2,r2c0,r2c3,r3c1,r3c2；appear r2c1,r2c2 |
| 10.50 | 10.50 | +0 | appear r2c0,r2c1,r2c2；disappear r2c2；change r2c1,r | appear r2c0,r2c1,r2c2；disappear r2c2；change r2c1,r |
| 12.40 | 12.40 | +0 | disappear r0c0,r0c1,r0c2,r1c0,r1c1,r1c2,r1c3,r2c0, | disappear r1c1,r1c2,r2c0,r2c1,r2c2；change r0c0,r0c |
| 15.10 | 15.10 | +0 | appear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c2 | appear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c2；a |
| 19.70 | 19.70 | +0 | appear r2c1,r2c2；change r2c0,r3c1,r3c2 | appear r2c1,r2c2；change r2c0,r3c1,r3c2 |
| 21.03 | 21.10 | +2 | change r0c2,r1c0,r1c1,r1c2,r1c3,r2c2,r3c1,r3c2；dis | disappear r2c0,r2c1,r2c2；change r0c0,r0c1,r0c2,r0c |
| 24.33 | 24.33 | +0 | disappear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c | disappear r2c1,r2c2；change r2c0,r2c3,r3c0,r3c1,r3c |
| 25.70 | 25.70 | +0 | disappear r2c1；change r2c2,r3c1,r3c2 | disappear r2c1；change r2c2,r3c1,r3c2；change r0c1；d |
| 27.13 | 27.13 | +0 | disappear r2c1,r2c2；change r3c1,r3c2 | disappear r2c1,r2c2；change r3c1,r3c2 |
| 28.20 | 28.20 | +0 | appear r2c0,r2c1,r2c2；change r2c1,r3c1,r3c2 | appear r2c0,r2c1,r2c2；change r1c2,r1c3,r2c1,r3c1,r |
| 29.90 | 29.87 | -1 | disappear r0c0；disappear r2c0,r2c1,r2c2；change r0c | change r0c0,r0c1,r0c2,r0c3,r1c0,r1c1,r1c2,r1c3,r2c |
| 31.87 | 31.87 | +0 | appear r2c1,r2c2；change r3c1,r3c2 | appear r2c1,r2c2；change r3c1,r3c2；disappear r0c2,r |
| 34.60 | 35.07 | +14 | appear r1c0,r1c1,r2c0,r2c1；disappear r2c1；change r | change r1c2；disappear r2c1；change r2c2,r3c1,r3c2 |
| 38.00 | 38.00 | +0 | change r2c1,r2c2 | change r2c1,r2c2 |
| 39.03 | 39.03 | +0 | disappear r2c2；change r2c1,r3c1,r3c2；appear r2c0,r | disappear r2c2；change r2c1,r3c1,r3c2；appear r2c0,r |
| 40.50 | 40.50 | +0 | appear r2c1,r2c2；change r3c1,r3c2 | change r0c2,r1c2,r1c3,r2c0,r2c1,r2c2,r3c1,r3c2；cha |

- 未配对（PROJECT-S2-MIG-3 (v011)）：9.17, 13.30, 15.60, 17.40, 18.40, 19.00, 33.07, 37.00, 41.73
- 未配对（PROJECT-S2-EVOLVE (v005)）：4.77, 14.47, 16.33, 33.67, 36.00
- 连续运动区间（> 2 s）：PROJECT-S2-MIG-3 (v011) 无；PROJECT-S2-EVOLVE (v005) 无

## 色调对照（measure look --compare）

- 亮度比 1，对比度比 1.03，饱和度比 1.03，冷暖差 -0.2，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | mixed | 盲审阶段 Version Y（`evolve v003`）因 S002 4 层持股全名链与 S003 投委会防火墙获评内容更完整；S2-T5.2 修订后 Version X（`M3 v011`）亦补齐 S002 实名节点、S003 角色标与 S004 三项明文参数，实际清晰度与优劣待用户观看终裁。 |
| 风格辨识度 | equivalent | `measure look` 实测 `same_look = True`（亮度比 `1`，对比度比 `1.03`，饱和度比 `1.03`，冷暖差 `-0.2`），修订后双方在 S002–S004 均保留右上角常驻锚点（`GEN-005`）且统一 86px 黑标签留白。 |
| 画面审美与质感 | mixed | 盲审检出双方原版各有 1 处阻塞排版（X 孤字换行 vs Y S003 三栏挤撞）现已均经 S2-T5.2 修复并通过成对帧复验（`blind-pairs.png`），物理隐喻张力与极简锚点路线各有取舍，待用户审美终裁。 |
| 动效与连续性 | unverified | 双方修订后均保持 `blank-run = 0`、无连续运动超 2s 区间且 `static-run` 达标（2.300s vs 1.867s）；但缓动阻尼、平滑度与转场衔接手感属静态帧**未覆盖范围**，待实际播放 `blind-side-by-side.mp4` 终裁。 |
| 音画与信息节奏 | unverified | 客观响度等价（均 `-16.0 LUFS / -3.9 dBTP`）、变化窗口密度均在目标带（`0.72/s` vs `0.63/s`）、关键标签最小在屏同为 `1.38s`；但口播节奏咬合与 SFX 听感属静态/包络**未覆盖范围**，待实际观看终裁。 |
