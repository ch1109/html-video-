# 架构与分类关键决策日志（DECISIONS）

## D-001（2026-12-29）：修复 `look_atlas.view()` 字符串 `dimValues` 漏计 Bug
- **背景**：基线脚本发现 `02..18.json` 中单选维度采用 `str` 存储，`look_atlas.py` 仅判断 `isinstance(vals, list)`，导致 F03/F09/F11/F18 全轴及多域单选轴 `termCount=0`。
- **决策**：在 `look_atlas.py` `view()` 中统一兼容 `list[str]` 与 `str`，同时在各域重构迁移时将新版 `dimValues` 统一标准化为 `list[str]`。

## D-002（2026-12-29）：保留 `library/atlas/*.json` 的 `group.id` 单字母约束与 `view()` 非 01 领域返回空 `combos`/`feel` 契约
- **依据**：`tools/look_atlas.py` `check()` 与 `tests/test_look_atlas.py` 硬约束。跨词条组合通过新增可选字段 `pairs` 与 `related` 表达，避免破坏既有契约。

## D-003（2026-12-29）：前端补齐非 F01 领域中文轴名、多字段分词检索与分类真实计数
- **修改**：`workbench/js/look-browse.js` 与 `workbench/js/look-atlas.js`，零静态内联样式，严格保持纯白画廊视觉规范。

## D-004（2026-12-29）：F02 升级重构同步更新 `tests/test_look_p5_atlas.py` 断言
- **背景**：F02 从旧 7 大类/16 小类（硬编码三入口）升级为 10 大类/30 小类独立专业体系后，`W1395 复古票据版式` 归入 `H02 工程晒图与票据印品`，`W1396 网络粗野主义界面` 归入 `J01 屏幕美学与隐喻界面`。
- **决策**：保留原 ID、名称、`state=="own"`、`clean()==[]` 全部核心断言，仅同步更新 `sub` 期望值。

## D-005（2026-12-29）：F04–F18 采用 `full-director-spec.md` + 本机 Gemini App 外包生产、主控三道严格验收模式
- **背景**：用户明确指示后续领域可借助 `full-director-spec.md` 规范把单领域研究/分类设计/词条展开/预演任务外包给本机 `/Applications/Gemini.app`，主控负责严格验收。
- **决策**：沉淀 `OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`（12 条硬验收红线）与只读硬检脚本 `tests/audit_domain_draft.py`；外包阶段**只允许读写 `docs/taxonomy-loop/domains/FXX/` 且仅执行 `--dry-run`**，严禁外包直写 `library/`、`workbench/`、`tools/` 或触碰 `4199`/`4173`；主控依次执行硬检脚本 → 独立反向审计（有问题则 `followup` 打回修补）→ 正式迁移与隔离端口 `4301` 实机验收。

