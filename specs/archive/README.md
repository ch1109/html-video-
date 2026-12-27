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

## 阶段 A 增补归档（2026-12-27）

按波次四《外层目录盘点与整理清单》执行纯复制字节级无损归档（外层原件均保留未删、未移）：

| 归档路径 | 原路径 | 内容说明 | 校验结论 |
| --- | --- | --- | --- |
| `inspiration-v4-devpack/` | `/Users/chch/Desktop/视频创作系统/AI_Video_Studio_创作灵感库_开发包_v4.0/` | 创作灵感库 v4.0 原始输入开发包（8 个文件：`AI_Video_Studio_创作灵感库_PRD_v4.0.md`、`catalog.json`、`acceptance.csv`、`work.csv`、`check.py`、`README.md`、`examples/{task,result}.json`，与 `specs/S34-inspiration-v4/` SHA-256 零重合） | `diff -rq` 0 差异 |
| `snapshot-20261223/` | `/Users/chch/Desktop/视频创作系统/output/pdf/{结构化上下文.md,覆盖与未验证事项.md}` | 2026-12-23 全局产品全景档案中的两份轻量文字快照（合计约 143KB；大体积 PDF/ZIP 原件暂留外层 `output/`） | `diff -q` 0 差异（2/2） |
| `代码视频风格参考库_v1.md` | `/Users/chch/Desktop/视频创作系统/代码视频风格参考库.md` | v1.0 风格参考库原件（`S001–S179`，179 条表格行已在 `library/source/v2/代码视频风格参考库_v2.md` 一字不差保留） | `diff -q` 0 差异 |

### 关键 SHA-256 指纹

```text
e8c9ba3701ec6fb7700a44107bef97ab989a2ae1d907e43bfee1836c979a7fae  inspiration-v4-devpack/AI_Video_Studio_创作灵感库_PRD_v4.0.md
9d5fd09203a5f77d94b21d5700d9260f1964f9ca0771b7717ebc6adc5670defa  inspiration-v4-devpack/README.md
9ceaf475d666f61a158b444cd01025dbd70c4dfe75c0c26256ac5415bb1f76bd  inspiration-v4-devpack/acceptance.csv
5388c0c56de9de32d7a05f1f2adb84958950bb89edb21c99b1e16db8c7e0384f  inspiration-v4-devpack/catalog.json
af42db8516afd94df1b4327e8a157109f8a83331db2648aa365f18d4591d4d3e  inspiration-v4-devpack/check.py
bcd0079619e55a376e4909c41305c933ef7037ca47ed876deb25f23a7de1ca29  inspiration-v4-devpack/examples/result.json
5be9f881140581da0a556dbf86b4928a25b19e9d952fe61ac1c4e8f12f7749fe  inspiration-v4-devpack/examples/task.json
dac5c4c0a32539afc0822529d5689b9745e7893e5a01f82cb79740a6c4b5995b  inspiration-v4-devpack/work.csv
136a3c6d218f33b521d72c6df170dd12fc579e3a37da671bc4459b75867f6e04  snapshot-20261223/结构化上下文.md
40e8b60d7862bc88c3cf39ae0d823219f5f0d8db1be10d918cd5692b21d6e18f  snapshot-20261223/覆盖与未验证事项.md
cb9dad35805a3e6aae42b443108477dbd01a66284b7c8256bda605c518b12851  代码视频风格参考库_v1.md
```
