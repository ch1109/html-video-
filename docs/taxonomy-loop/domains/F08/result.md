# F08「动画艺术与表现形式」专业分类体系重构 — 执行报告

## 一、核心交付成果清单

所有文件均已严格限定写入 `docs/taxonomy-loop/domains/F08/`，线上 `library/`、`workbench/`、`tools/`、`tests/` 及 `.workbench/library.json` 零修改（已实测 `library/atlas/08.json` 仍为 `v=1, terms=50`）：

- **代码与迁移模块（5 个）**
  - `docs/taxonomy-loop/domains/F08/f08_schema.py`：7 大类 / 20 小类 / 6 条 F08 专属正交轴（全部含 `dims` 与非空 `ask`）/ 10 条跨领域硬边界 / 44 条已核验权威非首页来源（15 个独立主机域，Top 3 占比 `34.09%`，Wikipedia 仅占 `13.6%`）。
  - `docs/taxonomy-loop/domains/F08/legacy_map.py`：无损升级全部 50 个基线旧词（`W1283–W1298`、`W1324–W1357`），100% 保护测试锚点 `W1298`（物件拟人表演），净化基线 14 词残留的内部编号泄露，并加固 8 个与 F07 易重叠旧词的动画本体 `avoid` 护栏。
  - `docs/taxonomy-loop/domains/F08/new_terms.py`：新增 Batch 1 专业词条 22 条（`W1769–W1790`，覆盖 A01–C03）。
  - `docs/taxonomy-loop/domains/F08/new_terms_extra.py`：新增 Batch 2 专业词条 21 条（`W1791–W1811`，覆盖 C03 尾至 G03）。
  - `docs/taxonomy-loop/domains/F08/migrate_f08.py`：支持 `--dry-run`（仅内存构建校验）与 `--force`（带 `lib.lock`、`atlas._write`、`lib._cache._atomic_write_json` 及 `past[wid][str(old_rev)] = snap` 契约，并在 `v >= 2` 未传 `--force` 时以退出码 `2` 拒绝覆盖）。本次严格仅运行 `--dry-run`。
- **迁移映射与文档（8 个）**
  - `docs/taxonomy-loop/domains/F08/08_旧分类迁移映射.csv`（50 行全量旧词映射表）
  - `docs/taxonomy-loop/domains/F08/01_现状诊断.md`（基于基线 `6/16/5/7/50` 诊断缺口与 14 词泄露净化）
  - `docs/taxonomy-loop/domains/F08/02_专业研究与参考来源.md`（44 条权威条目全量归档与多样性核验）
  - `docs/taxonomy-loop/domains/F08/03_专业知识地图.md`（七大支柱与六条正交轴完整架构）
  - `docs/taxonomy-loop/domains/F08/04_完整分类体系.md`（由 `migrate_f08.build_new_f08()` 机生输出）
  - `docs/taxonomy-loop/domains/F08/05_维度与筛选字段.md`（由 `migrate_f08.build_new_f08()` 机生输出）
  - `docs/taxonomy-loop/domains/F08/06_分类边界与关联关系.md`（由 `migrate_f08.build_new_f08()` 机生输出）
  - `docs/taxonomy-loop/domains/F08/07_真实案例验证.md`（24 部中外经典与当代作品，含 12 例 `[H]` 留出集校验）

## 二、关键质量指标实测

- **结构规模**：`7 大类 / 20 小类 / 6 条正交轴 / 10 条硬边界 / 93 词`（50 旧词 + 43 新增词 `W1769–W1811`），0 薄子组（每子组 3–7 词）。
- **防衰减契约**：新增词 `signs` 100% 为 4 条、`aliases` 均值 `5.0 >= 4.5`、`mediaNeed` 100% 洁净无 `待补：` 与内部 ID、`params` 100% 中文键名且 ≥ 2 项、`prompt` 100% 含 `【】` 槽位。
- **正交与区分度**：第一主轴 `frame_cadence` 与大类 `NMI = 0.1156 < 0.70`；全库 93 词 6 维组合 **0 撞车**；最高单枚举占比 `52.7% <= 80%`；零入度新增词 = `0`；`NEW↔LEG` 双向 `near` 100% 对称。
- **来源与文本洁净度**：44 条权威非首页来源跨 15 个独立主机域，Top 3 占比 `34.09% < 65%`，未使用 `SRC` = `0`；全目录日文异体字及 `"扣出"` 扫描 **0 命中**。
- **跨域重叠保护**：对 `W1337`、`W1356`、`W1330`、`W1345`、`W1346`、`W1343`、`W1291`、`W1294` 8 个与 F07 易混旧词均原地保留 ID 并在 `avoid` 中明晰动画角色力学边界；基线 `W1336` 引用“延时摄影（时间压缩）”已显式标注 `cross: true`。

## 三、完整脚本实测输出

> 注：在当前 macOS 沙盒环境下 `.venv/bin/python` 受路径权限限制无法启动，脚本自动回退至系统 `python3` 完成全部检验。

```text
=== PYTHON: python3 ===
=== F08 v2 自检统计 ===
  groups: 7
  subs: 20
  axes: 6
  boundaries: 10
  total_terms: 93
  legacy_terms: 50
  new_terms: 43
  avg_new_aliases: 5.0
  nmi_first_axis_group: 0.1156
  collisions_6dim: 0
  max_enum: aesthetic_texture=清稿赛璐璐与锐利平面 (49/93=52.7%)
  src_total: 44
  src_hosts: 15
  src_top3_ratio: 0.3409
  unused_src: 0
  zero_indegree_new: 0

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。

=== F08 草稿硬验收报告 ===
大类=7 | 小类=20 | 轴=6 | 边界=10 | 旧词=50 | 新词=43 | 合计=93
小类分布: {'A01': 5, 'A02': 4, 'A03': 7, 'B01': 4, 'B02': 6, 'B03': 5, 'C01': 4, 'C02': 4, 'C03': 3, 'D01': 5, 'D02': 5, 'E01': 5, 'E02': 7, 'E03': 5, 'F01': 4, 'F02': 4, 'F03': 7, 'G01': 3, 'G02': 3, 'G03': 3}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）

FORBIDDEN_CHAR_SCAN: CLEAN (0 hits)
LIVE_08_UNTOUCHED: v=1, terms=50
MAPPING_CSV_ROWS: 50
```

DONE
