# 历史 PRD 与映射表归档

归档日期：2026-12-26

本目录收纳此前游离于工作区外层根目录的历史规格文档与配套映射表副本，统一纳入仓库版本管理以便追溯。外层原件暂留待协调者收尾确认后清理。

## 归档文件清单

| 文件 | 原路径 | 用途说明 |
| --- | --- | --- |
| `AI_Video_Studio_全类型详情页重构_PRD_v2.0.md` | `/Users/chch/Desktop/视频创作系统/AI_Video_Studio_全类型详情页重构_PRD_v2.0.md` | 全类型详情页重构 v2.0 需求文档（对应 S37 体验分型、对照台同步与局部提取规范） |
| `AI_Video_Studio_393项详情页映射_v2.0.csv` | `/Users/chch/Desktop/视频创作系统/AI_Video_Studio_393项详情页映射_v2.0.csv` | 393 个做法条目的详情页体验映射配套表（运行时数据已落地在 `library/catalog/experience.csv`） |
| `AI_Video_Studio_创作灵感库_PRD_v1.0.md` | `/Users/chch/Desktop/视频创作系统/AI_Video_Studio_创作灵感库_PRD_v1.0.md` | 创作灵感库 v1.0 早期需求文档 |

## 代码引用核查

已检索 `tools/`、`tests/`、`workbench/`、`library/` 与 `specs/`：

- **运行时与测试代码零引用**：`tools/`、`tests/`、`workbench/`、`library/` 下无任何文件引用上述外层 PRD 或 CSV 文件路径。
- **文档历史溯源**：仅 `specs/S32-inspiration-library/requirements.md` 第 3 行在来源说明中提及 `《AI_Video_Studio_创作灵感库_PRD_v1.0.md》`。
