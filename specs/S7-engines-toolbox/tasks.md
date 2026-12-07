# S7 多引擎与工具箱 — 任务（tasks.md）

> 状态：**进行中** ｜ 每批独立提交，测试全绿

- [ ] A 修复 W3b-T1 交付取片缺陷：先写失败用例，再修 `deliver.py`
- [ ] B1 编写引擎行为特征测试，固定指纹、门禁文本、渲染命令
- [ ] B2 新增 `tools/engines/registry.py`，迁移 hyperframes 和 html-director；各调用点改为查注册表
- [ ] B3 新增 `GET /api/engines`，前端引擎筛选和新建表单改为读取该接口
- [ ] C 锁定 Remotion 依赖；`_remotion.py`；`_privacy` 登记；doctor 增加 Remotion 检查；显式声明 puppeteer-core；外连实测
- [ ] D `init --engine remotion` 生成骨架；生成 timing.ts、tokens.ts、fonts.ts；lint 覆盖 .ts/.tsx
- [ ] E remotion 引擎的 check、preview、render、指纹、门禁；纯 CLI 出片
- [ ] F 工作台：打开 Studio（`open_engine_studio`），新建 remotion 项目；first_cut 增加 scaffold 步骤
- [ ] G Agent：按引擎提供 brief；接入 Remotion 官方 skills 与 `Skill` 白名单；实测能否加载
- [ ] H 两个引擎对照出片；写 ADR-010（含许可依据）；同步 README 与 PROJECT.md
- [ ] I1 写工具目录 `system/toolbox/`（catalog.json、TOOLBOX.md）
- [ ] I2 逐个评估 trial 项，写评估单；向用户汇报 adopt 候选
- [ ] I3 （用户同意后）接入 adopt 项；工作台增加「工具箱」页
- [ ] 二期：TSX 配方、W3b 其余部分
