# F09「转场效果（Transitions）」专业分类体系重构 — 完工报告

## 一、核心交付清单（均位于 `docs/taxonomy-loop/domains/F09/`）

### 可迁移数据源与自检脚本（5 个 Python 模块 + 1 个映射表）
1. `f09_schema.py` — 8 大类（A–H）/ 21 小类（A01–H02）/ 6 条专属正交轴（全部含 `dims` 与 `ask`，严禁 `group`）/ 10 条跨领域硬边界 / 37 条核验非首页权威来源（14 个独立域名）与 `make_term` 工厂。
2. `legacy_map.py` — 基线全部 41 个旧词（`W0568–W0583`、`W0604–W0628`）无损保留 ID 升级映射；严格保留单测锚点 `W0568`（`交叉叠化`）中的 `"两个画面慢慢融在一起"`；补齐 6 维 `dimValues`、`pairs`、`displayMode`、双向 `near` 与现代别名。
3. `new_terms.py` — 新增专业词条 Batch 1（`W1812–W1831`，20 词，覆盖 A–E 大类）。
4. `new_terms_extra.py` — 新增专业词条 Batch 2（`W1832–W1850`，19 词，覆盖 F–H 大类，补齐声音先导与听觉节拍、数据熔融与模拟故障、光流/深度/着色器/View Transition API 与 AI 生成式转场）。
5. `migrate_f09.py` — 完整构建、深度自检与原子落盘迁移脚本（`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json` + `past[wid][str(old_rev)]` 快照，拒绝无 `--force` 覆盖 `v>=2`；本次仅运行 `--dry-run`）。
6. `08_旧分类迁移映射.csv` — 由 `migrate_f09.export_mapping_csv()` 自动导出的 41 行旧词迁移台账。

### 完整研究与验收文档（7 份 Markdown）
1. `01_现状诊断.md` — 基于冻结基线 `docs/taxonomy-loop/baseline/atlas/09.json`（6 大类 / 16 小类 / 5 通用轴 / 5 硬边界 / 41 旧词 / 0 基线泄露）的深度问题诊断与 v2 重构目标。
2. `02_专业研究与参考来源.md` — 37 条精准非首页权威来源全集（14 个独立域名，Top 3 占比 `37.84% < 65%`，Wikipedia 占比 `10.81% <= 15%`，0 首页，0 闲置）。
3. `03_专业知识地图.md` — 转场领域三维知识骨架、6 轴正交决策模型与“反方向/速度注水、参数下沉至 `params`”原则。
4. `04_完整分类体系.md` — 由 `migrate_f09.build_new_f09()` 实时机生，与可迁移数据 100% 同步。
5. `05_维度与筛选字段.md` — 由 `migrate_f09.build_new_f09()` 实时机生，含 6 轴定义、NMI、撞车与全量枚举分布。
6. `06_分类边界与关联关系.md` — 由 `migrate_f09.build_new_f09()` 实时机生，含 10 条跨领域硬边界与 80 词 `near` 双向辨析表。
7. `07_真实案例验证.md` — 24 个真实知名影视/广告/MV/交互经典切口案例（含 12 个 `[H]` 留出检验），全部映射词名与 `build_new_f09()` 精确一致。

---

## 二、执行环境与安全边界核验

- **Python 运行环境说明**：macOS 沙盒拦截 `.venv/bin/python`（`Operation not permitted`），按纪律透明回退至系统 `python3`（`Python 3.13.18`）完成全部校验与文档机生。
- **线上库只读保护**：`library/atlas/09.json` 保持未修改状态（实测 `{'v': 1, 'terms': 41}`）；未改动 `library/`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；未触碰任何端口或 `git` 提交。
- **禁用字与洁净度扫描**：F09 目录全部 `.py` / `.md` / `.csv` 文件扫描日文异体字 `[圧図気説関応変実広]` 与 `"扣出"` 结果为 `0` 命中；公开字段内部 ID 泄露为 `0`。

---

## 三、`migrate_f09.py --dry-run` 完整实测输出

```text
=== F09 v2 自检统计 ===
  groups: 8
  subs: 21
  axes: 6
  boundaries: 10
  total_terms: 80
  legacy_terms: 41
  new_terms: 39
  avg_new_aliases: 5.0
  nmi_first_axis_group: 0.2068
  collisions_6dim: 0
  max_enum: continuity_logic=建立隐喻呼应与风格统一 (44/80=55.0%)
  src_total: 37
  src_hosts: 14
  src_top3_ratio: 0.3784
  unused_src: 0
  zero_indegree_new: 0

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

---

## 四、`docs/taxonomy-loop/tests/audit_domain_draft.py --field 09` 完整实测输出

```text
=== F09 草稿硬验收报告 ===
大类=8 | 小类=21 | 轴=6 | 边界=10 | 旧词=41 | 新词=39 | 合计=80
小类分布: {'A01': 4, 'A02': 4, 'A03': 6, 'B01': 3, 'B02': 4, 'B03': 6, 'C01': 3, 'C02': 3, 'C03': 3, 'D01': 3, 'D02': 4, 'D03': 3, 'E01': 4, 'E02': 3, 'E03': 5, 'F01': 3, 'F02': 4, 'G01': 4, 'G02': 4, 'H01': 4, 'H02': 3}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

DONE
