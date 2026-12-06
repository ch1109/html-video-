# `PROJECT-S5-V100-BASE` vs `PROJECT-S5-V110-CAND` 双版本匿名盲审报告（AT-12）

> **审校边界声明（Mandatory Disclosure）**：两轮匿名盲审均由干净上下文独立 `research` Reviewer 在严格隔离 `blind-key.json` 的条件下执行，**仅基于静态帧、对照指标与音频包络统计，未做连续播放动态手感与主观听感试听**。

---

## 1. 盲审与揭盲结果（`seed=77`）

- **盲审标签映射（仅于 Round 2 独立复评完结后揭盲）**：
  - **Version X** = `PROJECT-S5-V110-CAND (v003)`（候选 `STYLE-002@1.1.0`）
  - **Version Y** = `PROJECT-S5-V100-BASE (v003)`（不可变基准 `STYLE-002@1.0.0`）
- **上轮共性整改关闭**：Round 1 指出的 `SC01` 副注末两字折行已在 Round 2（`v003`）彻底消除（`"表象税负低廉但暗藏穿透"` 在两片中均单行完整）；两片均达 `check_output` **11/11 全 `pass`**（无空帧 `blank-run = []`，`static-run` X `2.10s` / Y `2.133s`）。
- **独立匿名裁决**：
  - **视觉与风格**：两版本 `same_look = True`（亮度比 `1.01`、对比度比 `1.01`、饱和度比 `0.99`、冷暖差 `0.1`），视觉品质完全等效（Round 1 两版本同为 **`9.1 / 10 = 4.55 / 5.0`**）；
  - **Round 2 偏好倾向**：独立 Reviewer 在未见密钥状态下**微弱偏好 Version Y（即基线 `1.0.0`，`holdMedianSec: 2.80s` 略紧凑于 X 的 `3.77s`）**，认为 `1.1.0` 与 `1.0.0` 整体表现**等效**、未产生足以替代 `1.0.0` 的压倒性体验跃升。
- **AT-12 版本治理实证结论**：
  1. `styles/STYLE-002/versions/1.0.0/tokens.json` SHA-256（`d531d0dbe94196b5d9b5af3e4712e86c1df7ea52e4168c624033341827d47b1a`）及全部历史 S3/S4 工程锁定 **100% 纹丝未动**；
  2. `STYLE-002@1.1.0` 候选可被既有 `SCN-lightbox-*` 配方无改源码兼容继承并出片（`assemble` 正常发射非阻断 `RECIPE_STYLE_UNDECLARED` 提醒），按 PRD §19.1 **“未获认可不得称超越”**，诚实判定两者等效并提请用户在 T6.1 实播裁决是否发布 `1.1.0` 或保持其为 `candidate`。
