# S6-W3 审片与交付决策工作台 — 需求文档（w3-requirements.md）

> 状态：**定稿** ｜ 前置：`specs/S6-workbench/{requirements,design,tasks}.md`（W1 已收口，见 `ADR-007`）｜ 规范来源：`PRD.md §12.3`、`§14.1`、`AT-10`、`AT-12`

## 1. 背景与目标

W1 已打通「批注 → Agent 修订 → 并排逐条对照 → 人工签收（`approved`）」。进入 W3 阶段，用户需要在一个界面里完成从**审片决策到正式交付归档**的最后一公里，同时能够将高价值审片反馈按六类归因沉淀并晋升候选风格：

1. **五类交付物一键归档（W3-A1）**：基于 `PRD §12.3`，支持从命令行或工作台导出独立版本号的交付归档目录 `deliverables/<ver>/` 与 `<pid>-<ver>-delivery.zip`，内含成片、可编辑工程与风格令牌、分镜与素材版权清单、质量检查与独立复核报告、交付说明 `DELIVERY.md` 与结构化 `delivery-manifest.json`。
2. **门禁与版权边界（W3-A2）**：
   - 未进入 `approved` 状态的项目默认阻断正式交付（`DELIVERY_NOT_APPROVED`）；允许显式传入 `--allow-draft` / 工作台「导出草案交付包」生成标记 `draft=true` 的草案包，但 `delivery-manifest.json` 与 `DELIVERY.md` 必须显著标示「非正式批准交付」。
   - 素材商业授权校验：扫描 `storyboard.json` 引用的素材及工程内置素材，若存在 `unverified`、`reference-only` 或 `forbidden` 授权标记，必须阻断交付（`LICENSE_VIOLATION`），防止未授权素材流入商用交付包。
   - 历史交付版本号不可覆盖；同版本号冲突时阻断写入（`DELIVERY_EXISTS`）或自动递增小版本号（按调用策略）。
3. **审片批注六类归因分诊面板（W3-A3）**：在审片右侧直接呈现按 `PRD §14.1` 六类归因（本地项目 / 可共享配方 / 风格令牌与约束 / 执行器与工具链 / 质量检查与门禁 / 规划或提示词逻辑）聚合的统计分布与可沉淀建议，复用 `tools/promote.py:triage_feedback` 逻辑。
4. **候选风格晋升 L5 正式版（W3-A4）**：在「资产与基因库 → 风格系统」卡片中，未锁定的候选风格可发起「晋升为 L5 正式版」审批操作：填写目标 SemVer 版本号、审批人、晋升理由与（可选）证据基准路径，并强制勾选不可变锁定确认框后调用 `promote_style_version`（AT-12），晋升后自动刷新风格列表与全局索引。
5. **双轨独立原则（AT-10）**：`tools/deliver.py` 与 `python tools/studio.py deliver` 不依赖工作台进程或 HTTP 服务，纯 CLI 可独立完整执行与验收。
