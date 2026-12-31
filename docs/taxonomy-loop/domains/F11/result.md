# F11 摄影与镜头语言（Cinematography & Lens Language）— v2 专业分类体系重构最终交付报告

## 一、交付清单（全部落盘于 `docs/taxonomy-loop/domains/F11/`）
- **核心代码与迁移脚本**：`f11_schema.py`、`legacy_map.py`、`new_terms.py`（`W1894–W1914`）、`new_terms_extra.py`（`W1915–W1934`）、`migrate_f11.py`（严格 `past.json → 11.json → tmp+os.replace CSV` 原子顺序与 `RC=2` 守卫）
- **机生权威文档与映射表**：`02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`（含全量 `6 轴 + GROUP + SUB` 双口径 NMI 矩阵）、`06_分类边界与关联关系.md`、`08_旧分类迁移映射.csv`（47 行旧词对照）
- **专业研究与案例文档**：`01_现状诊断.md`、`03_专业知识地图.md`、`07_真实案例验证.md`（25 例含 12 例具名 `[H]`，79 处词名 100% 对齐）

## 二、两轮审计（#29 / #30）清零指标汇总
- **规模**：`8` 大类 / `20` 小类 / `6` 专属正交轴 / `10` 硬边界 / `47` 旧词 + `41` 新词（`W1894–W1934`）= **`88`** 活词条
- **正交与区分度**：首轴 `NMI(support, group) = 0.4666`（基线 `0.856`），**9 组撞车 → `0 组`**，`camera_angle` 互斥冲突 **`0`**，`lens_char` 消除 `1.1%` 孤立死枚举（现 `变形宽银幕或特种画幅光学=5` 词）
- **质量满配**：`mediaNeed=88/88`、`signs==4: 88/88`、`avg_all_aliases=5.65`（已清洗 30/47 自身 `en` 重复项）、`avg_new_aliases=5.0`、`asym_near=0`、跨界 `cross:true=5`
- **来源多样性**：`src_total=47` / **`src_hosts=18` 个独立域名** / `Top3=53.19% (<65%)` / `Wikipedia=14.89% (≤15%)` / `unused_src=0`（全部实测 `HTTP 200`，零 `403/404`/根首页）
- **线上库保护**：`library/atlas/11.json` 保持 **`v=1, terms=47`** 未修改。

## 三、双硬检实测输出
### 1. `.venv/bin/python docs/taxonomy-loop/domains/F11/migrate_f11.py --dry-run`
```text
=== F11 v2 自检统计 ===
  groups: 8
  subs: 20
  axes: 6
  boundaries: 10
  total_terms: 88
  legacy_terms: 47
  new_terms: 41
  avg_new_aliases: 5.0
  avg_all_aliases: 5.65
  nmi_first_axis_group: 0.4666
  collisions_6dim: 0
  max_enum: frame_scale=中景与牛仔景 (53/88=60.2%)
  src_total: 47
  src_hosts: 18
  src_top3_ratio: 0.5319
  wiki_ratio: 0.1489
  unused_src: 0
  zero_indegree_new: 0

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 2. `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 11`
```text
=== F11 草稿硬验收报告 ===
大类=8 | 小类=20 | 轴=6 | 边界=10 | 旧词=47 | 新词=41 | 合计=88
小类分布: {'A01': 4, 'A02': 3, 'A03': 4, 'B01': 5, 'B02': 4, 'B03': 4, 'C01': 3, 'C02': 3, 'C03': 5, 'D01': 5, 'D02': 4, 'E01': 4, 'E02': 4, 'F01': 5, 'F02': 5, 'F03': 5, 'G01': 7, 'G02': 5, 'H01': 4, 'H02': 5}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

DONE
