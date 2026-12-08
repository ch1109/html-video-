# 评估单 · color-thief + culori（参考片色板提取 → tokens 候选）

- **日期 / 评估人**：2026-12-07 / Claude
- **版本**：colorthief 3.5.0（MIT，Node 下依赖 sharp ≥0.33 解码）、culori 4.0.2（MIT）；独立 node 目录 `npm install --ignore-scripts`，断网沙箱运行
- **隐私**：两包源码无外部地址；sharp 以平台二进制包分发（无安装脚本下载）；沙箱断网运行成功
- **样本**：REF-001 的 52 张关键帧（`references/REF-001/keyframes/`）
- **对照**：`STYLE-001@0.1.0` 候选色板（8 色，经 S1 证据核对，`tokens.evidence.json`）。现有能力为 `hyperframes measure look`，只能求**手工框选区域**的平均色，无法自动给出全片色板。

## 方法

每帧取 6 色 → 按 OKLab 欧氏色差 < 0.04 聚类计数 → 取前 12 色 → 对目标色板每色找最近者（色差 < 0.05 记为命中）。

## 结果

- 耗时 1.25 s（52 帧）。
- 命中 **6 / 8**：ground（0.018）、cobalt（0.021）、ink（0.023）、steelLight（0.023）、steel（0.034）、steelDark（0.046）。
- 未命中：cobaltDeep（0.107，面积小的深色块）、white（0.13，细字号白字面积太小）。
- 噪声：前 12 色中混入照片 / 肤色 / 紫色等非风格色（#af7de0、#958777 等），需要人工剔除。

## 结论

**有实际收益，建议 adopt（待用户决定）**：能在 1–2 秒内自动给出覆盖主色的候选色板，并可用 culori 直接换算 OKLCH，供风格学习时作为色板证据起点。补上的是现有手工 ROI 取色缺少的「全片主色」视角。
限制：不能替代人工判断（小面积强调色会漏、照片色会混入）；结果只能标为候选或证据，不能直接写入已批准风格。

**接入结果（2026-12-08 用户决定接入）**：已按下列方式实施，见 ADR-011 §8。

原建议接入方式：
- 新增 `tools/palette_extract.mjs`：封装 colorthief 与 culori，在 package.json 中精确锁版本，并在断网沙箱中运行；
- 新增 `ref_analyze palette` 步骤：输出 `analysis/palette.json`，包含色值、频次和 OKLCH；
- 风格学习时，作为 `tokens.evidence.json` 的候选来源。
