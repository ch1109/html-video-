# F07 动效与运动设计（Motion Design）分类体系重构结果报告

## 一、核心交付清单（均位于 `docs/taxonomy-loop/domains/F07/`）

- **代码与迁移脚本（5 个）**：
  - `f07_schema.py`：7 大类（`A–G`）/ 20 小类（`A01–G02`）/ 6 正交维度 / 10 纯净跨领域硬边界 / 43 条跨 12 独立权威主机条目级参考来源 / `make_term` 工厂（统一 `axis="motion_driver"`、`sourceKey="F07-v2/<id>"`、中文 `params` 键）。
  - `legacy_map.py`：54 个基线旧词（`W0653–W0668`、`W0716–W0753`）全量无损升级映射，完整保护测试锚点 `W0731`、`W0662`、`W0729` 与 `field=="07"`，补齐 6 维标签、`pairs`、`displayMode`、别名与双向 `near`。
  - `new_terms.py`：新增词条 Batch 1（`W1738–W1753`，16 词）。
  - `new_terms_extra.py`：新增词条 Batch 2（`W1754–W1768`，15 词）。
  - `migrate_f07.py`：含全量构建、完整 `past_patch` 回滚快照、双向 `near` 严格对称校验、`id_to_name` 一致性断言、零泄露/零日文异体字/零撞车/NMI/来源多样性校验，正式写入带 `lib.lock(ROOT)` 与 `v>=2` 防覆盖保护（本轮仅执行 `--dry-run`）。
- **专业文档与验证集（7 份）**：
  - `01_现状诊断.md`、`02_专业研究与参考来源.md`、`03_专业知识地图.md`
  - `04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`（均由 `migrate_f07.build_new_f07()` 直接机器同源生成）
  - `07_真实案例验证.md`（22 个真实知名案例，含 10 个 `[H]` 留出盲测集，覆盖率 100%）

## 二、终验脚本输出摘要

1. **`python3 docs/taxonomy-loop/domains/F07/migrate_f07.py --dry-run`**（退出码 `0`）：
   - `groups: 7` | `subs: 20` | `axes: 6` | `boundaries: 10`
   - `total_terms: 85`（`legacy_terms: 54` + `new_terms: 31`，连续编号 `W1738–W1768`）
   - `nmi_first_axis_group: 0.3848`（`< 0.70`）
   - `collisions_6dim: 0`（`= 0`）
   - `max_enum: spatial_dimension=二维平面位移与形变 (55/85=64.7%)`（`<= 80%`）
   - `src_total: 43` | `src_hosts: 12` | `src_top3_ratio: 0.4186`（`< 65%`） | `unused_src: 0` | `zero_indegree_new: 0`
   - `ALL CHECKS PASSED (0 errors). [DRY-RUN] 未修改任何线上库文件。`
2. **`python3 docs/taxonomy-loop/tests/audit_domain_draft.py --field 07`**（退出码 `0`）：
   - `大类=7 | 小类=20 | 轴=6 | 边界=10 | 旧词=54 | 新词=31 | 合计=85`
   - `P0=0 | P1=0 | P2=0`
   - `结论: PASS（可进入独立反向审计与正式迁移）`
3. **纯净度与安全红线复核**：
   - 内容文件（`f07_schema.py`、`legacy_map.py`、`new_terms.py`、`new_terms_extra.py` 及 `01–07.md`）零日文异体字、零内部编号泄露。
   - `library/atlas/07.json`、`library/atlas/past.json`、`library/atlas/links.txt`、`workbench/`、`tools/`、`tests/` 均未触碰，未执行任何 `git commit`/`git push` 或端口操作。

DONE
