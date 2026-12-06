# S4 效率与复用基线报告（AT-23）

> 质量优先口径（PRD §19.3）：原创比例高不等同于低效；仅对照相同类型、相似难度与同质量达标前提下的无效重跑与真实耗时。

- 项目总数：26（已出片 26，总导出 104 次，质检达标 8 个）
- 导出墙钟统计：均值 31.09s · 中位数 11.8s · 最慢 242.65s
- 分镜与缓存：配方装配 38 镜 / 原创定制 63 镜 · 缓存有效 116/116 (1.0) · 失败跑次 54
- 基线对照结论：`verified-equivalent-or-better`（外部纯人工基线：`unknown`）

## 按队列分组（`byGroup.cohort`）

| 队列 | 项目数 | 中位墙钟(s) | 最慢墙钟(s) | 配方/原创镜 | 质量达标 | 失败跑次 |
|---|---:|---:|---:|---:|---:|---:|
| other | 9 | 9.09 | 12.90 | 2/19 | 0 | 10 |
| s2-coldstart | 4 | 16.90 | 17.29 | 0/16 | 0 | 39 |
| s3-production | 2 | 231.09 | 242.65 | 0/18 | 0 | 1 |
| s4-evolve | 1 | 12.79 | 12.79 | 0/7 | 1 | 0 |
| s4-reuse | 6 | 9.68 | 15.77 | 26/1 | 3 | 4 |
| s5-multistyle | 4 | 8.43 | 10.05 | 10/2 | 4 | 0 |

## 全部工程明细

| 项目 | 队列 | 引擎 | 画幅 | 导出 | 最新墙钟(s) | 缓存(有效/总) | 配方/原创 | 质量达标 | 失败/无关重跑 | 外部费用 |
|---|---|---|---|---:|---:|---:|---:|:---:|---:|---:|
| PROJECT-CRS-16X9-DIRECTOR | other | html-director | 1920×1080 | 2 | null | 0/0 | 0/0 | ❌ | 0/— | unknown |
| PROJECT-M1-DIRECTOR | other | html-director | 1080×1920 | 1 | null | 0/0 | 0/0 | ❌ | 0/— | unknown |
| PROJECT-M2-DIRECTOR | other | html-director | 1080×1920 | 1 | null | 0/0 | 0/0 | ❌ | 0/— | unknown |
| PROJECT-M3-DIRECTOR | other | html-director | 1080×1920 | 1 | null | 0/0 | 0/0 | 待评 | 0/— | unknown |
| PROJECT-S0-SMOKE | other | hyperframes | 1080×1920 | 7 | 8.42 | 0/0 | 0/2 | 待评 | 3/— | unknown |
| PROJECT-S1-REPRO-A | other | hyperframes | 1080×1920 | 5 | 11.45 | 0/0 | 0/7 | 待评 | 4/— | unknown |
| PROJECT-S1-REPRO-B | other | hyperframes | 1080×1920 | 7 | 9.09 | 0/0 | 0/3 | 待评 | 0/— | unknown |
| PROJECT-S1-REPRO-C | other | hyperframes | 1080×1920 | 9 | 12.90 | 0/0 | 0/7 | 待评 | 0/— | unknown |
| PROJECT-S2-EVOLVE | s2-coldstart | hyperframes | 1080×1920 | 5 | 16.84 | 0/0 | 0/4 | 待评 | 2/— | unknown |
| PROJECT-S2-MIG-1 | s2-coldstart | hyperframes | 1080×1920 | 9 | 16.96 | 0/0 | 0/4 | 待评 | 7/— | unknown |
| PROJECT-S2-MIG-2 | s2-coldstart | hyperframes | 1080×1920 | 7 | 15.05 | 0/0 | 0/4 | 待评 | 7/— | unknown |
| PROJECT-S2-MIG-3 | s2-coldstart | hyperframes | 1080×1920 | 12 | 17.29 | 0/0 | 0/4 | 待评 | 23/— | unknown |
| PROJECT-S3-FULL-OISP | s3-production | html-director | 1080×1920 | 3 | 242.65 | 11/11 | 0/13 | 待评 | 0/— | unknown |
| PROJECT-S3-VISUAL-16X9 | s3-production | html-director | 1920×1080 | 2 | 219.54 | 9/9 | 0/5 | 待评 | 1/— | unknown |
| PROJECT-S4-A | s4-reuse | hyperframes | 1080×1920 | 3 | 12.16 | 11/11 | 7/0 | ✅ | 0/0 | unknown |
| PROJECT-S4-B | s4-reuse | hyperframes | 1080×1920 | 3 | 12.31 | 11/11 | 6/1 | ✅ | 3/0 | unknown |
| PROJECT-S4-C | s4-reuse | hyperframes | 1080×1920 | 4 | 15.77 | 11/11 | 7/0 | ✅ | 0/0 | unknown |
| PROJECT-S4-C-EVOLVE | s4-evolve | hyperframes | 1080×1920 | 3 | 12.79 | 11/11 | 0/7 | ✅ | 0/0 | unknown |
| PROJECT-S4-REUSE-1 | s4-reuse | hyperframes | 1080×1920 | 2 | 6.80 | 6/6 | 2/0 | 待评 | 1/— | unknown |
| PROJECT-S4-REUSE-2 | s4-reuse | hyperframes | 1080×1920 | 1 | 7.20 | 6/6 | 2/0 | 待评 | 0/— | unknown |
| PROJECT-S4-REUSE-3 | s4-reuse | hyperframes | 1080×1920 | 1 | 6.69 | 6/6 | 2/0 | 待评 | 0/— | unknown |
| PROJECT-S5-MIX-CHECK | s5-multistyle | hyperframes | 1080×1920 | 4 | 7.14 | 6/6 | 1/1 | ✅ | 0/0 | unknown |
| PROJECT-S5-OPTICS-DEMO | other | hyperframes | 1920×1080 | 2 | 6.01 | 6/6 | 2/0 | 待评 | 3/— | unknown |
| PROJECT-S5-OPTICS-FULL | s5-multistyle | hyperframes | 1920×1080 | 4 | 10.05 | 8/8 | 3/1 | ✅ | 0/0 | unknown |
| PROJECT-S5-V100-BASE | s5-multistyle | hyperframes | 1080×1920 | 3 | 8.14 | 7/7 | 3/0 | ✅ | 0/0 | unknown |
| PROJECT-S5-V110-CAND | s5-multistyle | hyperframes | 1080×1920 | 3 | 8.71 | 7/7 | 3/0 | ✅ | 0/0 | unknown |
