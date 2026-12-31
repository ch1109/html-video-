# 创作灵感库单领域重构 — 本机 Gemini App 外包任务书模板（融合 full-director-spec.md）

> 本模板沉淀自 `inspiration-library-curator/references/full-director-spec.md`（§1–§18）与 F02/F03 实战审计教训，用于将 `F04–F18` 单个领域的深度研究、分类设计、词条展开与 `--dry-run` 预演安全外包给本机 `/Applications/Gemini.app`（`gemini-app` MCP），由主控代理执行三道严格独立验收、生产迁移与隔离端口 `4301` 实机验收。

## 一、外包安全边界（最高红线，每次派单必附）
- **允许读写目录**：**仅限** `docs/taxonomy-loop/domains/F{FIELD}/`（以及按需读取 `docs/taxonomy-loop/baseline/atlas/{FIELD}.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md` 与 `docs/taxonomy-loop/domains/F03/migrate_f03.py` 作为工程结构范式参考）。
- **严禁触碰**：
  - 严禁写入或修改 `library/` 生产数据、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/` 或 `.workbench/library.json`！
  - 严禁启动/重启/关闭 `4173`、`4199`、`4301` 任何服务或执行 `git commit / push`。
  - 迁移脚本 `migrate_f{FIELD}.py` 在外包阶段**只允许运行 `--dry-run`** 验证通过，正式入库由主控代理验收后执行。
  - 严禁调用外部生图 API 或批量生成低质素材（本轮聚焦分类体系、词条与迁移代码；如需素材仅登记到 `mediaNeed` 与 `09_素材建设待办.md`）。

## 二、F02/F03 沉淀的 12 条硬验收红线（不过即 `followup` 打回）
1. **强制简体中文**：正文、定义、别名、文档统一简体中文（代码标识符、英文专业名、检索俗称除外）；**严禁混入日文异体字**（如 `圧`）或明显错别字（如 `扣出`）。
2. **零根首页 URL & 双独立域名**：`SRC` 字典中**所有 URL 必须是可核验的具体条目页**（Wikipedia 具体条目、MDN、W3C、NN/G、专业机构/期刊具体页面），**严禁根首页**（如 `https://example.com/`）；每条新增词条至少包含 **2 个不同域名 host** 的精准来源且内容高度相关；清理零引用 `SRC` 键。
3. **零内部编号泄露**：面向用户和 Agent 的 `prompt`、`displayMode`、`say`、`plain`、`signs`、`when`、`avoid` **严禁**出现 `待补挂`、`N937`、`E012`、`S001`、`W1103`、`F06`、内部排期号或「注：」编辑备注（内部素材待办只放在 `mediaNeed` 与 `09_素材建设待办.md`）。新词 `name` 采用纯中文简洁命名，**严禁末尾冗余英文括号**（英文专名放 `en`/`aliases`，防 `rule()` 双重括号）。
4. **完整继承并补齐硬边界**：必须保留基线 `{FIELD}.json` 中已有的全部 `boundaries` 并补齐当前领域所有重要相邻领域，确保 `f{FIELD}_schema.py` 中的 `BOUNDARIES` 与 `06_分类边界与关联关系.md` 完全一致；拟补挂任何既有资产前须核实其 `media.json` 真实画面描述，严禁凭名称猜挂。
5. **严禁概念越界与模板套皮**：独立设计符合本领域专业知识逻辑的大类/小类与正交维度（**严禁复制 F01/F02/F03 的维度名或数量结构**）；严格区分风格/流派、技法/原理、参数、媒介、用途与工程规范。
6. **小类均衡与承诺兑现**：**严禁空壳小类**与无正当理由的空薄小类（`<3` 词）；每个小类的名称和 `say` 副标题承诺的概念必须真实存在于该小类词条中，严禁货不对板。
7. **维度区分度与工程中性枚举**：单选轴（`one: True`）严格仅含 1 值；对工程规范/比例/参数类条目提供中性值（如「不限定…/规范通用」），绝不硬塞错误美学标签；任意非必填“通用”枚举覆盖率**不得超过 80%**；**严禁出现维度签名完全 100% 撞车的词条对**。
8. **单域 `related` 纯净与零孤立词**：单域 `related` **只允许指向本域真实存在的 `Wxxxx` ID**（跨库关联统一写入 `06_分类边界与关联关系.md`，严禁硬塞外域 ID）；**新增词条零入度孤立点 = 0**。
9. **无损保留旧 ID 与版本快照**：100% 保留基线全部旧词条原 `Wxxxx` ID；修改过核心字段的旧词条统一 `rev += 1` 并将旧版核心字段快照写入 `past_patch`（由主控正式迁入 `library/atlas/past.json`）；新词条 ID 从主控指定的起始编号严格连续递增，零重号、零跳号。
10. **规范 `near` 与双向辨析**：新词条的 `near` 不少于 1 条且由脚本自动按 `id` 回填 `name`；旧词条中原本缺 `id` 的本域内部 `near` 由脚本自动回填 `id`；跨领域无 `id` 的 `near` 统一标记 `"cross": true`；重点近义词对须拉开边界并尽量双向互辨。
11. **实战检索友好度**：`aliases` 与 `plain` 须覆盖专业中英文名、常用简称、口语大白话、常见异写（如 `Z型/Z形`、`S曲线`）及代表性作品/大师联想词。
12. **诚实可追溯交付**：`07_真实案例验证.md` 不少于 20 个真实案例（含至少 8 个独立留出样本 `[H]`），严禁编造片名/人名/数字/来源；所有文档中的大类/小类/词条数量必须与代码实测统计完全一致。
13. **F06 血泪防错铁律（新增必查）**：
    - **新词必填契约字段**：每条新增词条**必含** `"axis"`（对应 `AXES` 首轴键）、`"sourceKey"`（如 `"F07-v2/W1738"`）及 `"params"`（**严禁**使用 `"knobs"` 或英文子键，统一中文键 `("名称", "范围", "调了会怎样")`）。
    - **严禁盲猜 `near.id` / `related`**：写 Batch 2 或 `legacy_map` 前须先用 Python 打印全量 `id -> name` 对照表；每条 `near` 显式写明 `id` 与 `name`，并在 `migrate_fXX.py` 中强制断言一致与核心双向 `near` 对称。
    - **文档必须机生同步**：`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 须由 Python 脚本直接读取 `build_new_fXX()` 自动生成，禁止手写旧别名造成脱节。
    - **保护旧字段与扩大快照**：`migrate_fXX.py` 必须保留 `legacy_map.py` 中 `pairs`、`displayMode` 等升级字段；`past_patch` 快照必须完整覆盖所有被修改字段。
    - **严防 `Vxx-xx`/`Cxx-xx` 内部代号泄露**：`LEAK_RE` 同步覆盖 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?` 与 `注：`/`待补`。
    - **横向审计 #2 防衰减硬契约（新增必查）**：
      - `AXES[k]` **必含 `"dims": [...]` 列表与非空 `"ask"` 引导提问**，**严禁用 `"group"` 键**（`look_atlas.py` 只读 `dims`！）。
      - `mediaNeed` **必须 100% 覆盖全部新词**，直接写具体规格（不加 `待补：` 前缀，不含 `N/S/E/W/F` 内部编号）。
      - 防收紧红线：新词 `signs` 尽量满配 **4 条**、新词 `aliases` 均值 **`≥4.5`**、任意非通用枚举占比尽量 **`≤50%`**、`near.name` 与真实词名 100% 一致；`past.json` 必须写入顶层 `past[wid][str(old_rev)] = snap`。

## 三、要求交付的文件清单（落盘 `docs/taxonomy-loop/domains/F{FIELD}/`）
- `01_现状诊断.md`
- `02_专业研究与参考来源.md`
- `03_专业知识地图.md`
- `04_完整分类体系.md`
- `05_维度与筛选字段.md`
- `06_分类边界与关联关系.md`
- `07_真实案例验证.md`（≥20 真实案例，含 ≥8 个 `[H]` 独立留出样本）
- `f{FIELD}_schema.py`（`AXES`、`GROUPS`、`SUBS`、`BOUNDARIES`、`SRC`、`make_term`）
- `legacy_map.py`（100% 覆盖基线旧词条升级映射）
- `new_terms.py`（如需拆分可加 `new_terms_extra.py`，ID 从指定起始号连续递增）
- `migrate_f{FIELD}.py`（支持 `--dry-run`，参考 `F03/migrate_f03.py` 规范）
- `result.md`：汇总大类/小类/维度/边界/旧词/新词/总词数、小类分布、`--dry-run` 完整输出、潜在跨库关联清单、未挂链资产挂链建议及待核实事项，**最后一行严格写 `DONE`**。
