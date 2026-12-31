# F10 视觉特效与合成（VFX & Compositing）— v2 专业分类体系重构交付报告

## 一、核心交付清单（均位于 `docs/taxonomy-loop/domains/F10/`）

1. **代码与迁移脚本（5 个模块，严格仅执行 `--dry-run`）**：
   - `f10_schema.py`：8 大类（`A–H`）/ 23 小类（`A01–H02`）/ 6 条专属正交轴（全部显式含 `"dims"` 与 `"ask"`，禁止 `"group"`）/ 10 条跨领域硬边界 / 38 条精准非首页权威来源（跨 13 独立主机域）。
   - `legacy_map.py`：全部 55 条基线旧词（`W0862–W0879`、`W0910–W0946`）无损升级映射，补齐 6 维标签、双向 `near`、`pairs`、`displayMode`、`extra_aliases` 与 `extra_plain`。
   - `new_terms.py`：第一批 22 条新增专业词（`W1851–W1871`、`W1889`，覆盖 `A–C` 大类）。
   - `new_terms_extra.py`：第二批 21 条新增专业词（`W1872–W1888`、`W1890–W1893`，覆盖 `D–H` 大类）。
   - `migrate_f10.py`：安全迁移与全量防衰减自检脚本（正式写入受 `with lib.lock(ROOT):`、`atlas._write`、`lib._cache._atomic_write_json` 保护，`past[wid][str(old_rev)] = snap` 完整快照，且默认拒绝覆盖 `v >= 2` 线上库除非显式 `--force`）。
2. **机生权威文档与映射表（由 `migrate_f10.build_new_f10()` 直接导出）**：
   - `08_旧分类迁移映射.csv`（55 行旧词迁移对照表，UTF-8 BOM）
   - `04_完整分类体系.md`（8 大类 / 23 小类 / 98 词全览）
   - `05_维度与筛选字段.md`（6 条专属正交轴与枚举分布统计）
   - `06_分类边界与关联关系.md`（10 条跨领域硬边界与全量双向 `near` 表）
3. **专业研究与案例验证文档**：
   - `01_现状诊断.md`（基线 `6/16/5/6/55` 诊断与 v2 蓝图）
   - `02_专业研究与参考来源.md`（38 条权威非首页来源，跨 13 主机域，Top 3 占比 47.4%，Wikipedia 占 5.3%）
   - `03_专业知识地图.md`（VFX 工业管线全景与 6 条核心物理法则）
   - `07_真实案例验证.md`（24 个真实影视/广告特效拆解案例，含 12 例 `[H]` 盲测，100% 命中且词名逐字对齐）

## 二、安全边界与兼容保护核验

- **线上库零修改**：`library/atlas/10.json` 保持原样（`v=1, terms=55`），未触碰 `links.txt`、`past.json`、`workbench/`、`tools/`、`tests/` 或任何端口，未执行 `git commit/push`。
- **跨库锚点 `W0540` 兼容保护**：`W0540` 未写入 `10.json`，保持其在既有全库索引中 `state == "moved"` 且 `dest == "10"` 的单测契约（`tests/test_look_p5_atlas.py:59`）完好无损。
- **Python 环境说明**：macOS 沙箱环境下 `.venv/bin/python` 返回 `Operation not permitted`，已自动回退至系统 `python3` 完成全部脚本校验与官方审计。
- **禁用字与内部泄露扫描**：全目录 `.md/.py/.csv` 扫描 `[圧図気説関応変実広]|扣出` 命中 `0` 次；全量公开字段内部 ID 泄露 `0` 次。

## 三、自检与官方硬验收实测输出（原样记录）

### 1. `python3 docs/taxonomy-loop/domains/F10/migrate_f10.py --dry-run`
```text
=== F10 v2 自检统计 ===
  groups: 8
  subs: 23
  axes: 6
  boundaries: 10
  total_terms: 98
  legacy_terms: 55
  new_terms: 43
  avg_new_aliases: 5.0
  nmi_first_axis_group: 0.2927
  collisions_6dim: 0
  max_enum: optical_realism=物理摄影光学写实 (61/98=62.2%)
  src_total: 38
  src_hosts: 13
  src_top3_ratio: 0.4737
  unused_src: 0
  zero_indegree_new: 0

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 2. `python3 docs/taxonomy-loop/tests/audit_domain_draft.py --field 10`
```text
=== F10 草稿硬验收报告 ===
大类=8 | 小类=23 | 轴=6 | 边界=10 | 旧词=55 | 新词=43 | 合计=98
小类分布: {'A01': 5, 'A02': 3, 'A03': 3, 'B01': 4, 'B02': 3, 'B03': 5, 'C01': 5, 'C02': 4, 'C03': 3, 'D01': 5, 'D02': 5, 'D03': 7, 'E01': 5, 'E02': 5, 'E03': 4, 'F01': 4, 'F02': 4, 'F03': 4, 'F04': 4, 'G01': 4, 'G02': 5, 'H01': 4, 'H02': 3}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

DONE
