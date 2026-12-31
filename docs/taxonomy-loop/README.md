# AI Video Studio｜创作灵感库全领域专业分类重构 Loop 工程

本目录记录对创作灵感库 `F02—F18` 共 17 个专业领域逐域进行深度研究、独立分类设计、数据迁移、产品接入、独立审计、自动化测试与隔离实机验收的完整持久化工程档案。

## 一、核心原则
1. **以 F01 为研究深度基准，绝不套用 F01 的分类结构、数量或维度模板**。
2. **严格串行推进**：每次集中彻底完成一个领域（STEP 01–16），通过质量验收并更新检查点后，自动进入下一领域。
3. **四维完成度分离统计**：分类完成度 / 内容完成度 / 媒体完成度 / 功能完成度必须分别统计，严禁笼统 100%。
4. **无损数据与资产保护**：原 `Wxxxx` ID 永久稳定，修订写入 `library/atlas/past.json`，不删 `library/media/`、`library/samples/`、`library/revisions/` 原文件。
5. **隔离验收**：所有实机检查与浏览器截图一律使用端口 **`4301`**，严禁触碰 `4199` 与 `4173`。

## 二、目录结构
- `baseline/`：重构前只读基线快照（`taxonomy.json`、`atlas/*.json`、`atlas/links.txt`、`catalog/`）
- `LOOP_STATE.json`：机器可读工程状态与断点恢复锚点
- `MASTER_PLAN.md`：F02—F18 路线图与每 3 域横向审计节点
- `PROGRESS.md`：18 域四维分离进度看板
- `BASELINE.md`：实时脚本采集的重构前真实基线
- `QUALITY_STANDARD.md`：STEP 01–16 质量硬门槛与词条标准
- `DOMAIN_BOUNDARIES.md`：18 域与 34 物理库边界契约
- `DECISIONS.md` / `BLOCKERS.md` / `CHANGELOG.md` / `MEDIA_BACKLOG.md` / `REGRESSION.md`
- `domains/F02/` .. `domains/F18/`：各域 12 份标准交付物与幂等迁移脚本
- `tests/`：可重复执行的完整性检查与实机浏览器验收脚本
- `evidence/`：基线与各域实机截图证据
- `reports/`：每 3 域横向审计报告与最终总报告

## 三、断点恢复与验证命令
```bash
cd /Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2

# 1. 读取当前状态
cat docs/taxonomy-loop/LOOP_STATE.json

# 2. 完整性与防回退校验
.venv/bin/python docs/taxonomy-loop/tests/check_taxonomy_integrity.py
.venv/bin/python tools/look_atlas.py check
.venv/bin/python tools/look_views.py check
.venv/bin/python -m tools.look_pages check
.venv/bin/python tools/look_works.py check

# 3. 视觉静态红线门禁与类型检查
npm run check:visual:static
npm run typecheck

# 4. 隔离端口 4301 启动与实机门禁（测完立即停止）
.venv/bin/python tools/workbench.py --port 4301
node tools/visual_design_gate.mjs --live --base=http://127.0.0.1:4301
```
