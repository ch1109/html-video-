# F17 音乐与声音（Music & Sound Design）v2 专业分类体系重构 — 交付结果报告

## 一、交付清单（全部位于 `docs/taxonomy-loop/domains/F17/`）

- `f17_schema.py`：F17 v2 核心架构定义（7 大类 / 21 小类 / 6 正交轴 / 10 条硬边界 / 40 条已核验非首页权威来源池 / `make_term` 词条工厂）
- `legacy_map.py`：全部 64 个基线老词（`W1167–W1186`、`W1220–W1263`）的 v2 升级映射（补齐 18 个老词第 4 条 `signs`、`W1186` 强制单测锚点别名「相位」「单声道兼容」、修正 `W1173` 未命中 near 为 `W1235` 低频冲击落点、消除全部 5 组 6 维撞车、补全中文 `displayMode`/`mediaNeed`/`related`/别名）
- `new_terms.py`：新增词条第一批（`W2149–W2166`，18 词）
- `new_terms_extra.py`：新增词条第二批（`W2167–W2184`，18 词）
- `migrate_f17.py`：v2 迁移构建、双口径 8×8 NMI 检验、安全防覆盖（`v>=2` 退出码 2）、`lib.lock` 并发锁与深度自检脚本（本次仅执行 `--dry-run`）
- `01_现状诊断.md`：基线 64 词审计与 6 大结构缺陷诊断
- `02_专业研究与参考来源.md`：机生 40 条核验来源（21 个独立域名、Top 3 占比 30.0%、Wikipedia 占比 15.0%、0 根首页、0 未引用、40/40 含完整中文 `says`；已替换 2 条 HTTP 500 `dpamicrophones` 为零跳转 HTTP 200 的 Sweetwater `dpa_prox` 与 LANDR Blog `dpa_dict`、替换 `302/403` `oxf_diegesis` 为 Wikipedia HTTP 200，对齐 `dolby_space`/`dpa_prox`/`sos_conv` 真实原标题，注明 `34×200 + 6×403`）
- `03_专业知识地图.md`：7 大板块声音设计/配乐/后期工程知识地图与标准生产管线
- `04_完整分类体系.md`：7 大类 / 21 小类 / 100 活跃词条完整总表
- `05_维度与筛选字段.md`：6 条 ≤4 字正交轴定义、枚举覆盖分布及算术/几何双口径 8×8 NMI 矩阵
- `06_分类边界与关联关系.md`：10 条跨领域硬边界、5 条 `cross: true` 跨域桥接与 100% 双向对称 `near` 网络
- `07_真实案例验证.md`：22 例（11 例主验证 + 8 例具名 `[H]` 盲测保留 + 3 例公开行业工程工作流演示，已清理 Case 11 拼盘），117 次词条引用（84 个独立词条）100% 精准命中 v2 正式词名
- `08_旧分类迁移映射.csv`：全部 64 条基线老词一对一迁移映射与升级审计记录

## 二、核心重构与兼容成果

- **零破坏兼容**：`field == "17"`、`name == "音乐与声音"` 严格未改；64 个老词 ID 与 69 条资产挂链 100% 保留；`W1186`（单声道相位兼容）`aliases` 显式包含「相位」与「单声道兼容」（覆盖 `tests/test_look_catalog.py:63`）。
- **彻底解决首轴退化**：基线 `NMI(dim1, GROUP) = 1.0000` 降至 v2 首轴 `envelope_profile`（时间包络）`0.1302`（算术平均）/ `0.1308`（几何平均）；6 维全撞车由基线 5 组降至 **0 组**。
- **命名与语料纯净度**：0 插件/软件名、0 纯曲风歌单水词、0 内部编号泄露、0 日文异体字、0「扣出」、0「震荡」（全量使用「振荡」）、100% 中文 `displayMode`、100% 4 条 `signs`。
- **线上库安全边界**：`library/atlas/17.json` 未做任何修改（实测仍为 `v=1, name=音乐与声音, terms=64`）。

## 三、终验原始命令输出

> 说明：macOS 沙盒环境下 `.venv/bin/python --version` 返回 `Operation not permitted`，故自动回退至系统 `python3` 执行全部校验。

### 1. `python3 docs/taxonomy-loop/domains/F17/migrate_f17.py --dry-run`

```text
=== F17 v2 自检统计 ===
  groups: 7
  subs: 21
  axes: 6
  boundaries: 10
  total_terms: 100
  legacy_terms: 64
  new_terms: 36
  avg_all_aliases: 5.62
  avg_new_aliases: 5.03
  avg_new_sources: 2.72
  cross_near_count: 5
  nmi_first_axis_group_arith: 0.1302
  nmi_first_axis_group_geom: 0.1308
  collisions_6dim: 0
  max_enum: delivery_context=流媒体与中长视频 (68/100=68.0%)
  src_total: 40
  src_hosts: 21
  src_top3_ratio: 0.3
  src_wiki_ratio: 0.15
  unused_src: 0
  zero_indegree_new: 0

ALL CHECKS PASSED (0 errors).
[DRY-RUN] 未修改任何线上库文件。
```

### 2. `python3 docs/taxonomy-loop/tests/audit_domain_draft.py --field 17`

```text
=== F17 草稿硬验收报告 ===
大类=7 | 小类=21 | 轴=6 | 边界=10 | 旧词=64 | 新词=36 | 合计=100
小类分布: {'A01': 5, 'A02': 6, 'A03': 6, 'A04': 3, 'B01': 4, 'B02': 6, 'B03': 4, 'B04': 3, 'C01': 5, 'C02': 4, 'C03': 4, 'D01': 5, 'D02': 4, 'D03': 7, 'E01': 5, 'E02': 5, 'F01': 9, 'F02': 5, 'G01': 4, 'G02': 3, 'G03': 3}
P0=0 | P1=0 | P2=0
结论: PASS（可进入独立反向审计与正式迁移）
```

### 3. 案例词名与线上库未改动核验

```text
07_cases cited=117, unique=84, invalid=[]
live library/atlas/17.json: v=1, name=音乐与声音, terms=64
```

DONE
