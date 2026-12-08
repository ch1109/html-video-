# S7 二期 · Remotion TSX 配方 — 任务（p2-tasks.md）

> 状态：**待用户确认 Q1–Q3 后开始** ｜ 需求：`p2-requirements.md` ｜ 设计：`p2-design.md`

- [ ] T1 manifest `engine` 字段与引擎一致性校验（两侧装配都报 `RECIPE_ENGINE_MISMATCH`），单测
- [ ] T2 Remotion 装配：复制配方副本、生成带标记的幕组件、不覆盖手写、副本被改报错；`supports.recipes = True`
- [ ] T3 `studio.py eject` 与工作台「转为手写」按钮
- [ ] T4 `validate_recipes.py --check-rmt` 真实渲染校验，接入 `min_regression.py`
- [ ] T5 首批配方（按 Q1）：提炼、参数化、改用 tokens 角色、short/long 样例、README、预览图；状态 `validated`
- [ ] T6 工作台配方下拉按引擎过滤；first_cut 对 Remotion 优先用配方；Agent 提示词补配方与 eject 说明
- [ ] T7 验收：同脚本全配方装配出片（P2-A2），与一期手写片并排对照（P2-A5）
- [ ] T8 回归（pytest、min_regression、e2e、validate_recipes），ADR-010 追补、README、PROJECT.md 同步、提交
