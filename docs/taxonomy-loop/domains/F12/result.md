# F12 灯光、影调与调色（Lighting, Tone & Color Grading）最终交付报告

## 1. 交付物清单（全部落盘 `docs/taxonomy-loop/domains/F12/`）
- **代码与迁移脚本**：`f12_schema.py`、`legacy_map.py`、`new_terms.py`（`W1935–W1955`）、`new_terms_extra.py`（`W1956–W1975`）、`migrate_f12.py`（严格 `past.json → 12.json → tmp+os.replace CSV` 顺序、`RC=2` 守卫、`W1397` 锚点校验）
- **机生权威文档与映射表**：`02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`（含全量 **8×8 双口径 NMI 矩阵**）、`06_分类边界与关联关系.md`（含跨 F10 核心概念分工表）、`08_旧分类迁移映射.csv`（50 行旧词对照）
- **专业研究与案例文档**：`01_现状诊断.md`、`03_专业知识地图.md`、`07_真实案例验证.md`（22 例含 10 例 `[H]`，93 处词名 100% 对齐）

## 2. 两轮审计（#41 / #42）清零汇总
- **规模与锚点**：`8` 大类 / `19` 小类 / `6` 专属正交轴 / `10` 硬边界 / `50` 旧词 + `41` 新词 = **`91`** 活词条；`W1397|色彩脚本|F01|own`（`sourceKey='P5-atlas/W0317'`）100% 锁定，4 处历史 `when` 泄露清零。
- **NMI 降耦**：`work_stage` 升级为跨 A–H 正交的「作用范围与控制粒度」，双口径 `NMI(work_stage, GROUP)` 由 `0.6989 / 0.7223` 降至 **`0.4058 / 0.4145`**；首轴 `tonal_key` 仅 **`0.1811 / 0.1832`**；全表 6 轴 × `GROUP`/`SUB` 最大仅 **`0.5325 / 0.5478`**。
- **质量与来源**：`mediaNeed=91/91`、`signs==4: 91/91`、`avg_all_aliases=5.59`、`collisions_6dim=0`、`asym_near=0`、`src_total=37 / src_hosts=11 / Top3=43.24% / Wikipedia=13.5% / unused_src=0`；线上 `library/atlas/12.json` 保持 **`v=1, terms=50`**。

## 3. 双硬检实测输出
### 1. `.venv/bin/python docs/taxonomy-loop/domains/F12/migrate_f12.py --dry-run`
```text
=== F12 v2 自检统计 ===
  groups: 8
  subs: 19
  axes: 6
  boundaries: 10
  total_terms: 91
  legacy_terms: 50
  new_terms: 41
  avg_all_aliases: 5.59
  avg_new_aliases: 5.0
  nmi_first_axis_group: 0.1811
  collisions_6dim: 0
  max_enum: color_strategy=中性还原与肤色忠实 (53/91=58.2%)
  src_total: 37
  src_hosts: 11
  src_top3_ratio: 0.4324
  unused_src: 0
  zero_indegree_new: 0
  w1397_anchor: W1397|色彩脚本|F01|own

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 2. `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 12`
```text
=== F12 草稿硬验收报告 ===
大类=8 | 小类=19 | 轴=6 | 边界=10 | 旧词=50 | 新词=41 | 合计=91
小类分布: {'A01': 7, 'A02': 4, 'A03': 3, 'B01': 6, 'B02': 4, 'B03': 3, 'C01': 6, 'C02': 5, 'D01': 5, 'D02': 5, 'E01': 4, 'E02': 6, 'E03': 4, 'F01': 7, 'F02': 7, 'G01': 5, 'G02': 4, 'H01': 3, 'H02': 3}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

DONE
