# 双版本对照：PROJECT-S2-MIG-3 (v012) vs PROJECT-S2-EVOLVE (v005)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S2-MIG-3 (v012) | PROJECT-S2-EVOLVE (v005) |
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

| PROJECT-S2-MIG-3 (v012) s | PROJECT-S2-EVOLVE (v005) s | 偏差（帧） | PROJECT-S2-MIG-3 (v012) 变化 | PROJECT-S2-EVOLVE (v005) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | change r1c1,r1c2,r2c2,r3c1,r3c2；appear r2c1 | disappear r1c2；change r1c1,r2c1,r2c2,r3c1,r3c2 |
| 1.37 | 1.30 | -2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 | change r1c2,r3c1,r3c2；disappear r2c1,r2c2 |
| 2.70 | 2.70 | +0 | appear r2c1,r2c2；change r1c2,r3c1,r3c2 | appear r2c1,r2c2；change r1c2,r3c1,r3c2 |
| 4.03 | 4.03 | +0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2；change r0c0 | appear r2c1,r2c2；change r0c1,r3c1,r3c2 |
| 5.33 | 5.67 | +10 | change r0c1；change r0c1 | change r0c1；disappear r2c1,r2c2；change r2c3,r3c1,r |
| 6.07 | 6.57 | +15 | disappear r2c1,r2c2；change r0c2,r2c3,r3c1,r3c2 | change r0c2 |
| 7.27 | 7.70 | +13 | appear r0c0,r0c1；change r0c2,r1c2；appear r2c1,r2c2 | change r1c2,r2c0,r2c3,r3c1,r3c2；appear r2c1,r2c2 |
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

- 未配对（PROJECT-S2-MIG-3 (v012)）：9.17, 13.30, 15.60, 17.40, 18.40, 19.00, 33.07, 37.00, 41.73
- 未配对（PROJECT-S2-EVOLVE (v005)）：4.77, 14.47, 16.33, 33.67, 36.00
- 连续运动区间（> 2 s）：PROJECT-S2-MIG-3 (v012) 无；PROJECT-S2-EVOLVE (v005) 无

## 色调对照（measure look --compare）

- 亮度比 1，对比度比 1.02，饱和度比 1.05，冷暖差 -0.6，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | better（EVOLVE 相对 MIG-3） | 第 2 轮严格盲审（`blind-review-report-r2.md`，`X = MIG-3 v012`、`Y = EVOLVE v005`）判定 Y 在内容表达上明显胜出（X 相对 Y 为 `worse`）：EVOLVE 具象化了四层股权穿透栈、投委会三席位 + 隔离防火墙、及具体芯片/AI 参数清单；MIG-3 后段缩图过小且 S003 右半区留白。 |
| 风格辨识度 | mixed | `measure look` 实测 `same_look = True`（亮度比 `1`，对比度比 `1.02`，饱和度比 `1.05`，冷暖差 `-0.6`），双方均守住 `STYLE-001` 身份；MIG-3 全片保持 `穿透监管` 右缘锚点一致（`GEN-005`），EVOLVE 锚点随段落由 `50% 多层穿透`→`50% 穿透链`→`穿透监管` 漂移但 S004 镜头带边框卡片收口更完整。 |
| 画面审美与质感 | mixed | 第 2 轮盲审确认**双方均无 blocking 缺陷**：MIG-3 S001 保险柜对称「×」更利落、三地标签随否定降饱和；EVOLVE S002–S004 构图更均衡且镜头卡片收口完整，但 S001 垂直光束+斜线演进图形在静态帧上不如对称「×」干脆。 |
| 动效与连续性 | unverified（客观无空帧且静止更短） | 双方 `blank-run = 0`、无连续运动 > 2s；EVOLVE 最长静止更短（`1.867s` vs `2.30s`）、变化窗口 27 个（`0.63/s`）vs MIG-3 31 个（`0.72/s`）。基于离散帧与客观度量，缓动阻尼、滑移顺滑度与最终是否超越须待用户实际观看 `local/blind-side-by-side.mp4` 裁定。 |
| 音画与信息节奏 | unverified（客观响度与标签可读等价） | 双方时长均为 `43.00s`、交付响度一致（`-16.0 LUFS / -3.9 dBTP`）、关键标签最小在屏同为 `1.38s`（EVOLVE 中位 `3.53s` vs MIG-3 `3.25s`）。真实口播咬合与音效听感属**未覆盖范围**，须待用户实际观看终裁。 |
