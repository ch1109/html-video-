# S6-W3b 审片与交付决策 · 补完 — 任务清单（w3b-tasks.md）

> 状态：**已完成**（2026-12-08；Q1 暂不做 R6 → T7 跳过；走查记录 `evidence/w3b-walkthrough.md`，Claude 模拟，非用户本人确认） ｜ 需求：`w3b-requirements.md` ｜ 设计：`w3b-design.md`

- [x] T1 修复交付取片缺陷（R3）：先写失败用例，再修 `deliver.py`；单独提交（2026-12-07，随 S7 批次 A 提交）
- [x] T2 `tools/qc_explain.py` 与单测；把指纹过期判断提成与 `project_state` 共用的函数
- [x] T3 质检页重写：结论句、待处理项、跳帧、通过项折叠、原始数据折叠
- [x] T4 批准绑定版本：服务端 5 项校验、补全记录字段、批准弹窗加知情勾选
- [x] T5 `tools/export_srt.py` 与单测，接入交付包
- [x] T6 封面：`grab_cover`、接口、按钮与快捷键 C、交付页缩略图、放入交付包
- [-] T7 （仅当 Q1 确认要做）平台预设 —— 跳过：Q1 按建议暂不做
- [x] T8 回归：全量 `pytest`、`min_regression.py`、`e2e_workbench.mjs`；在临时副本上真实走查（W3b-A6）
- [x] T9 ADR-008 补记 W3b、README 与 `.claude/PROJECT.md` 同步、提交
