# F15 视频类型与整片风格（Video Formats & Holistic Film Styles）v2 分类重构交付报告

## 一、交付物清单（全部位于 `docs/taxonomy-loop/domains/F15/`）

1. **核心代码与数据模块**
   - `f15_schema.py`：5 大类 / 16 锁定小类 / 6 专属正交轴 / 12 条零泄露硬边界 / 37 条核验非首页权威来源（16 独立主机域）
   - `legacy_map.py`：52 条基线旧词（`W1148–W1166, W1187–W1219`）全量升级映射（清洗 `W1195.say` 与 `W1208/W1211.when` 共 4 处泄露；补满 `W1148–W1166` 共 19 词第 4 条 `signs`；规范化 `W1190` 跨域近邻；消除基线 5 组撞车；全量补齐中文 `displayMode`、`mediaNeed`、`pairs`、`related` 与 `aliases`）
   - `new_terms.py`：新增词条第一批 `W2058–W2079`（22 条）
   - `new_terms_extra.py`：新增词条第二批 `W2080–W2101`（22 条）
   - `migrate_f15.py`：v2 迁移构建、双口径 8×8 NMI 计算、16 小类全挂链与硬锚点保护、全量自检脚本（严格 `--dry-run` 纪律，`RC=2` 防覆盖，`lib.lock`，原子写顺序 `past.json` → `15.json` → CSV）
2. **机器生成文档（100% 源自 `migrate_f15.build_new_f15()` 与 `f15_schema.SRC`）**
   - `02_专业研究与参考来源.md`（37 条非首页权威来源、16 域分布与词条引用映射）
   - `04_完整分类体系.md`（5 大类 / 16 锁定小类 / 96 条词条全量清单）
   - `05_维度与筛选字段.md`（6 正交轴定义、枚举分布及算术平均/几何平均双口径 8×8 NMI 矩阵）
   - `06_分类边界与关联关系.md`（12 条硬边界、摄影域「纪实摄影」跨领域移入承接说明、6 条 `cross: true` 跨域近邻、125 组 100% 双向对称域内近邻）
   - `08_旧分类迁移映射.csv`（全部 52 条旧词升级映射表，UTF-8-SIG）
3. **人工精写研究与验证文档**
   - `01_现状诊断.md`（基线 7 大量化缺陷、40 处泄露清单、上游单测红线与 v2 根治对照）
   - `03_专业知识地图.md`（比尔·尼科尔斯纪录片六模式、直接电影与法国真实电影、Screenlife、MV、结构主义实验电影与 6 轴正交解耦原理）
   - `07_真实案例验证.md`（24 部真实知名作品与栏目案例，含 10 个 `[H]` 留出验证案例，72/72 词条引用 100% 精确匹配 v2 真名）

## 二、核心指标与硬单测锚点核验

- **体系规模**：`5 大类 / 16 锁定小类 / 6 正交轴 / 12 硬边界 / 96 词条`（保留全部 52 条基线旧词与 59 条挂链 + 新增 44 条 `W2058–W2101`）。
- **上游 16 小类全覆盖锁定**：`len(subs) == 16`（`A01–A03, B01–B03, C01–C03, D01–D04, E01–E03`），且 **16/16 小类均至少保留 1 条基线已挂链老词**，确保上游全小类挂链单测原生全绿。
- **硬锚点保护**：`field == "15"`、`name == "视频类型与整片风格"`；`W1207`（`四季循环延时纪实`）保持 `state="own"` 与非空 `sourceKey`。
- **跨领域移入承接**：原属「摄影与镜头语言」领域的「纪实摄影」整片纪实肖像语义已由 `B01` 集群（核心承接词 `W2070` `视觉民族志与纪实肖像` 及 `W1151/W1193`）无缝承接，且公开 JSON 零内部编号泄露。
- **质量与防衰减指标**：
  - 全量 96 词 `displayMode` 为 **100% 中文人类可读短语**（彻底杜绝英文枚举）
  - 首轴 `epistemic_stance` vs `GROUP` 双口径 NMI：**算术平均 `0.3532`** / **几何平均 `0.3537`**（均 `< 0.70`）
  - 6 维完全撞车：**`0` 组**；最大单枚举占比：**`56.2%`**（`<= 80%`）
  - 内部编号泄露：**`0` 处**；禁用日文异体字 / `"扣出"`：**`0` 处**；零入度新增词：**`0` 条**
  - 来源多样性：`37` 条非首页权威来源横跨 `16` 个独立主机域，Top 3 占比 **`32.4%`**（`< 50%`），Wikipedia 占比 **`10.8%`**（`<= 15%`），新增词平均来源 **`2.77`** 条/词（`>= 2.5`），未引用冗余来源 **`0`** 条；显式 `cross: true` 跨域近邻 **`6`** 条。
- **安全边界核验**：线上 `library/atlas/15.json` 未被修改（实测 `v=1, terms=52`）。

## 三、原始校验命令与输出记录

> 环境说明：macOS 沙箱环境下 `.venv/bin/python` 返回 `Operation not permitted`，按约定回退至系统 `python3` 完成全部自检与审计。

### 1. `.venv/bin/python --version`
```text
/bin/sh: .venv/bin/python: Operation not permitted
```

### 2. `python3 docs/taxonomy-loop/domains/F15/migrate_f15.py --dry-run`
```text
=== F15 v2 自检统计 ===
  groups: 5
  subs: 16 (16/16 含基线已挂链老词)
  axes: 6
  boundaries: 12
  total_terms: 96
  legacy_terms: 52
  new_terms: 44
  avg_all_aliases: 5.19
  avg_new_aliases: 5.0
  avg_new_sources: 2.77
  cross_near_count: 6
  nmi_first_axis_group_arith: 0.3532
  nmi_first_axis_group_geom: 0.3537
  collisions_6dim: 0
  max_enum: viewing_context=流媒体知识与新闻特稿 (54/96=56.2%)
  src_total: 37
  src_hosts: 16
  src_top3_ratio: 0.3243
  src_wiki_ratio: 0.1081
  unused_src: 0
  zero_indegree_new: 0
  anchors: W1207=四季循环延时纪实(own)

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 3. `python3 docs/taxonomy-loop/tests/audit_domain_draft.py --field 15`
```text
=== F15 草稿硬验收报告 ===
大类=5 | 小类=16 | 轴=6 | 边界=12 | 旧词=52 | 新词=44 | 合计=96
小类分布: {'A01': 6, 'A02': 6, 'A03': 6, 'B01': 7, 'B02': 6, 'B03': 6, 'C01': 6, 'C02': 6, 'C03': 5, 'D01': 6, 'D02': 7, 'D03': 5, 'D04': 5, 'E01': 6, 'E02': 5, 'E03': 8}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

### 4. 附加完整性与安全边界核验
```text
07_case_terms_checked=72, bad=[]
live_15_untouched: v=1, terms=52
```

DONE
