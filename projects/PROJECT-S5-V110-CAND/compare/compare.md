# 双版本对照：PROJECT-S5-V100-BASE (v003) vs PROJECT-S5-V110-CAND (v003)

- 本地对照视频：`local/side-by-side.mp4`
- 本地成对联系表：`local/pairs.png`

## 客观指标对照

| 指标 | PROJECT-S5-V100-BASE (v003) | PROJECT-S5-V110-CAND (v003) |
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

| PROJECT-S5-V100-BASE (v003) s | PROJECT-S5-V110-CAND (v003) s | 偏差（帧） | PROJECT-S5-V100-BASE (v003) 变化 | PROJECT-S5-V110-CAND (v003) 变化 |
|---|---|---|---|---|
| 0.00 | 0.00 | +0 | appear r1c0,r1c1,r1c2,r2c1,r3c1,r3c2；change r0c0,r | appear r1c0,r1c1,r1c2,r2c1,r3c1,r3c2；change r0c0,r |
| 4.10 | 4.10 | +0 | cut；change r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2 | cut；change r1c0,r1c1,r1c2,r1c3,r2c0,r2c1,r2c2 |
| 6.50 | 6.50 | +0 | change r3c1,r3c2 | change r3c1,r3c2 |
| 8.60 | 8.60 | +0 | cut | cut |
| 9.17 | 9.17 | +0 | change r2c1,r2c2；appear r2c1,r2c2；change r2c0,r2c3 | change r2c1,r2c2；appear r2c1；change r2c0,r2c2,r2c3 |
| 11.50 | 11.50 | +0 | disappear r3c1,r3c2 | disappear r3c1,r3c2 |

- 未配对（PROJECT-S5-V100-BASE (v003)）：无
- 未配对（PROJECT-S5-V110-CAND (v003)）：无
- 连续运动区间（> 2 s）：PROJECT-S5-V100-BASE (v003) 无；PROJECT-S5-V110-CAND (v003) 无

## 色调对照（measure look --compare）

- 亮度比 1.01，对比度比 1.01，饱和度比 0.99，冷暖差 0.1，same_look = True

## 结论（按 style-genome.md §6 填写）

<!-- 结论：以下由模型与 Reviewer 填写，重跑对照时保留 -->

| 维度 | 结论（better / equivalent / worse / mixed / unverified） | 依据 |
|---|---|---|
| 内容表达 | equivalent | 同一脚本与音频驱动下，两版本 `S001–S003` 核心税率 `8.25% → 28.4%`、天平对比、两步留痕与口播字幕均完整清晰（`v003` 已消除 S001 末行孤词）。 |
| 风格辨识度 | equivalent | 均严格呈现 `STYLE-002` 暗房底色、暖棉纸与朱红/黄铜元素，零越界。 |
| 画面审美与质感 | equivalent | `same_look = True`（亮度/对比度比 `1.01`、饱和度 `0.99`、冷暖差 `0.1`），`9.1/10` 同级；静态帧中 `1.0.0` 与 `1.1.0` 感官差距微弱。 |
| 动效与连续性 | unverified | 基于静态帧审计，未做连续播放体验；客观指标显示 `1.1.0` `staticRunSec` 短 1 帧（`2.10s` vs `2.133s`），`1.0.0` `holdMedianSec` 略紧凑（`2.80s` vs `3.77s`）。 |
| 音画与信息节奏 | unverified | 交付响度同为 `-15.9 LUFS`（LRA `0.9`）、6/6 事件 0 帧偏，主观听感待实播裁决；Round 2 独立盲审（`seed=77`）未见 `1.1.0` 超越依据（微弱倾向基准 `1.0.0`），故按实记为 `equivalent`。 |
