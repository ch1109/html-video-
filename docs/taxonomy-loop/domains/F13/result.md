# F13「剪辑手法与节奏」专业分类体系重构 — 交付验收报告（双审清零返修版）

## 一、交付物总览（全部位于 `docs/taxonomy-loop/domains/F13/`）

1. `f13_schema.py` — 7 大类 / 17 小类 / 6 专属正交轴（含 `dims` 与 `ask`，无 `group`）/ 10 条硬边界（0 内部编号泄露）/ 32 条核验非首页权威来源（12 独立域名，Top 3 = 37.5%，Wikipedia = 9.4%）；4 条 Frame.io Cloudflare 403 来源（`fio_nocov` / `fio_tbe` / `fio_tricks` / `fio_master`）已对齐精确原标题。
2. `legacy_map.py` — 50 个基线旧词（`W0754–W0772`、`W0814–W0844`）全量升级映射：17 个 3-sign 旧词全部补齐至 4 条 `signs`；`W0758`（`J 切`）补齐精确「声音提前」「J切」并保留「声先画后」；`W0759`（`L 切`）补齐无空格「L切」；解除 `W0762` / `W0764` 别名抢排（移出「平行剪辑」「理性蒙太奇」「Intellectual Montage」）；清洗全部 9/50 旧词 `aliases` 重复自身 `en` 项（全库 `dup_en = 0`）；新增 4 条 `cross: true` 跨领域近邻（`W0754`/`W0755`/`W0758`/`W0767`）；2 组全维撞车消重，100% 补齐 `mediaNeed` / `displayMode` / `pairs` / `related`。
3. `new_terms.py` & `new_terms_extra.py` — 40 个连续编码新增词条（`W1976–W2015`），含 `axis="murch_priority"`、`sourceKey="F13-v2/Wxxxx"`、4 条 `signs`、`>= 5` 唯一 `aliases`、中文 `params`（`名称`/`范围`/`调了会怎样`）、含 `【】` 槽位 `prompt` 与 `>= 2` 独立主机来源；全局修正 `W1988`「理性辨证思想蒙太奇」→ **「理性辩证思想蒙太奇」**（补精确「理性蒙太奇」「Intellectual Montage」）；`W1994` 补全《有声电影宣言》第三位联署者 **亚历山德罗夫（Grigori Alexandrov）**；`W1996` 补 `cross: true` 近邻「形变融合转场」；`W1991` **档案影像拼贴剪辑**（`D02`）完整承接历史迁入缺口且公开字段零内部编号泄露。
4. `migrate_f13.py` — 支持 `--dry-run` 与 `--force`、`lib.lock` 并发锁、`past.json` 旧 rev 快照归档与全量防衰减自检；已修正 `review_notes` 中 `W0756`/`W0757`/`W0826`/`W0842` 4 条 ID↔词名错位，并新增 `cross` 必填校验与 `review_notes` 词名一致性程序化正则校验。
5. `01_现状诊断.md` — 完整记录基线 7 大缺陷（更正 `dim1–dim5` 为 5 条领域初版轴，并同步 `W0758`/`W0759` 别名说明）。
6. `02_专业研究与参考来源.md` — 机生同步重建，涵盖 32 条核验来源与 12 独立域名分布，如实披露 `27 × HTTP 200 + 5 × Cloudflare 403`（4 条 Frame.io + 1 条 Backstage）及精确原标题对齐说明。
7. `03_专业知识地图.md` — 已同步修正「理性辩证思想蒙太奇」用词。
8. `04_完整分类体系.md` — 机生同步重建，完整列出 7 大类 / 17 小类 / 90 词条明细。
9. `05_维度与筛选字段.md` — 机生同步重建，含 6 条正交轴枚举分布（备案 `format_context=剧情叙事与电影长片` `64/90=71.1%`）与完整 **8×8 双口径 `算术平均 / 几何平均` NMI 矩阵**（6 轴 + `GROUP` + `SUB`）。
10. `06_分类边界与关联关系.md` — 机生同步重建，含 10 条硬边界、`W1991` 承接说明、5 条 `cross: true` 跨领域分工表及 100% 双向对称内部 `near` 关系表。
11. `07_真实案例验证.md` — 22 例真实案例（12 例标杆 + 8 例具名 `[H]` 留出盲测 + 2 例公开行业结构范式演示），标题与正文完全对齐；Case 01 改为「轨道核武器平台/卫星（常泛称太空船）」；Case 04 修正「理性辩证思想蒙太奇」；Case 16《惊魂记》精确为约 78 机位 / 52 切口；96 处引用覆盖 74 个独立词条，零漂移。
12. `08_旧分类迁移映射.csv` — 机生同步重建（UTF-8-SIG，50 行），`W0756`/`W0757`/`W0826`/`W0842`/`W0758`/`W0759` 复核说明 100% 精确对齐真名。

---

## 二、双审返修后最终验收原样输出

### 1. `.venv/bin/python docs/taxonomy-loop/domains/F13/migrate_f13.py --dry-run` 原样输出

```text
=== F13 v2 自检统计 ===
  groups: 7
  subs: 17
  axes: 6
  boundaries: 10
  total_terms: 90
  legacy_terms: 50
  new_terms: 40
  avg_all_aliases: 5.54
  avg_new_aliases: 5.05
  nmi_first_axis_group: 0.1471
  collisions_6dim: 0
  max_enum: format_context=剧情叙事与电影长片 (64/90=71.1%)
  src_total: 32
  src_hosts: 12
  src_top3_ratio: 0.375
  unused_src: 0
  zero_indegree_new: 0
  anchors: J=W0758:J 切 | L=W0759:L 切 | Collage=W1991:档案影像拼贴剪辑(D02)

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 2. `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 13` 原样输出

```text
=== F13 草稿硬验收报告 ===
大类=7 | 小类=17 | 轴=6 | 边界=10 | 旧词=50 | 新词=40 | 合计=90
小类分布: {'A01': 6, 'A02': 6, 'A03': 3, 'B01': 7, 'B02': 7, 'C01': 5, 'C02': 6, 'D01': 5, 'D02': 5, 'E01': 6, 'E02': 5, 'E03': 3, 'F01': 6, 'F02': 7, 'G01': 5, 'G02': 4, 'G03': 4}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

### 3. 正交 NMI（算术 / 几何）、检索实测与线上安全核验

- **各轴对 `GROUP` / `SUB` 双口径 NMI**（完整 8×8 矩阵见 `05_维度与筛选字段.md`）：
  - `murch_priority`: `GROUP=0.1471/0.1483` | `SUB=0.2408/0.2523`
  - `cut_layer`: `GROUP=0.3520/0.3539` | `SUB=0.4713/0.4911`
  - `time_relation`: `GROUP=0.2518/0.2539` | `SUB=0.3727/0.3913`
  - `av_sync`: `GROUP=0.1695/0.1722` | `SUB=0.2813/0.3003`
  - `tempo_shape`: `GROUP=0.2466/0.2475` | `SUB=0.4264/0.4286`
  - `format_context`: `GROUP=0.3066/0.3071` | `SUB=0.4189/0.4308`
- **检索消抢排实测**：`Q[理性蒙太奇]` / `Q[Intellectual Montage]` → `W1988 理性辩证思想蒙太奇`；`Q[平行剪辑]` / `Q[Parallel Editing]` → `W0827 平行对照剪辑`；`Q[声音提前]` / `Q[声先画后]` / `Q[J切]` → `W0758 J 切`；`Q[L切]` → `W0759 L 切`。
- **错字/重复/泄露/案例核验**：全目录 `辨证` **0 命中**；全量 `dup_en_in_aliases = 0`；公开字段 `W0282`/`N073`/`N141`/`N145`/`N251` **0 泄露**；`cross: true` 跨领域近邻 **5 条**；`07_真实案例验证.md` 96 处引用（74 独立词条）**0 漂移**；`library/atlas/13.json` 仍为 **`v=1, terms=50`**。

DONE