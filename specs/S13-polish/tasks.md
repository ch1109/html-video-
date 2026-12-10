# S13 打磨阶段 P1：清账与减负 — 任务（tasks.md）

> 状态：**草案，待用户确认 Q1–Q3 后实施** ｜ 需求：`requirements.md` ｜ 设计：`design.md`

- [ ] **T0 规格确认**：用户回复 Q1–Q3 与附录 A（至少 B 类）；记录到 `decisions.md`
- [ ] **T1 旁挂元数据**（design §2.2）
  - [ ] T1.1 先写测试 `tests/test_workbench_ledger.py`：手工导演项目可归档、打标签、取消归档；改 engine 仍返回 `UNSUPPORTED_PROJECT`；导演指纹不变；`list_projects` 能读到旁挂值
  - [ ] T1.2 实现 `_infer_director_meta` 覆盖逻辑与 `update_project_meta` 旁挂分支
  - [ ] T1.3 grep 根目录 json 通配读取，确认旁挂文件不进交付或登记；全量 pytest
  - [ ] 提交：`feat(S13-T1): 无 project.json 的导演手工项目可归档与打标签（旁挂元数据）`
- [ ] **T2 按名单归档**（design §2.1）
  - [ ] T2.1 经 `tools/ops.py call project.update_meta` 归档附录 B 的 21 个项目，给 4 个标杆打标签
  - [ ] T2.2 验证：
    - `project.list` 中 `archived` 计数；
    - 全量 `.venv/bin/pytest -q`、`scripts/min_regression.py`、`scripts/validate_recipes.py`、`tools/sync_registry.py`、`node tests/e2e_workbench.mjs`；
    - 用 puppeteer 截图工作台默认视图与「已归档」页签。
  - [ ] 提交：`chore(S13-T2): 归档 S0–S5 阶段样片，标杆项目加标签`
- [ ] **T3 决策落地**（design §1）
  - [ ] T3.1 写入 `decisions.md`，同步 ADR、spec 状态头和 PROJECT.md「待办」
  - [ ] T3.2 B2 获批时单独实现颜色标记，附测试与 ADR-015 更正
  - [ ] 提交：`docs(S13-T3): 决策清单结论落档`；B2 单独提交 `fix(S13-T3): 导演普通 MP4 写入 BT.709 + sRGB 颜色标记`
- [ ] **T4 当前状态一页纸**（design §3）
  - [ ] `tasks/todo.md` 改写为看板并归档旧版；PRD 当前状态节；README「从这里开始」
  - [ ] 提交：`docs(S13-T4): 当前状态看板、PRD 状态摘要与 README 入口`
- [ ] **T5 收尾**：PROJECT.md 记踩坑；把 P2「声音」规格草案写进 `specs/S13-polish/p2-*.md`，**写完停下等确认**
