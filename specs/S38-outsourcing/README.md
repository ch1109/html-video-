# S38 灵感库内容外包规划

状态：**规划待确认**。本轮只新增文档，没有派发新批次，没有改功能和内容数据。盘点日期 2026-12-26。

| 顺序 | 文件 | 内容 |
|---|---|---|
| 1 | [1-todo.md](1-todo.md) | 现状和完整待办 |
| 2 | [2-cautions.md](2-cautions.md) | 外包注意事项 |
| 3 | [3-fields.md](3-fields.md) | 17 个领域的分类任务 |
| 4 | [4-detail-pages.md](4-detail-pages.md) | 12 种详情页的内容任务 |
| 5 | [5-batches.md](5-batches.md) | 分批和顺序 |
| 6 | [6-delivery.md](6-delivery.md) | 怎么发、怎么交、怎么验收 |
| 7 | [7-decisions.md](7-decisions.md) | 要你先定的事 |

- `tasks.csv`：全部任务，一行一个，18 列，可以用表格软件打开筛选。
- `send/`：20 份写好的任务书，每份自带全部背景，可以整份发给其他模型。
- `kit/`：任务书的组成部分和其余几类任务的模板。
- `build.py`：数据有变化时重跑，更新现状表、任务表和任务书。在仓库根目录运行 `.venv/bin/python specs/S38-outsourcing/build.py`。
