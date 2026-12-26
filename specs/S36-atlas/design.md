# S36 设计

规则见 `system/standards/look-atlas.md`，取舍见 `system/decisions/ADR-024-atlas.md`。这里只写怎么接。

## 文件

| 文件 | 作用 |
|---|---|
| `library/taxonomy.json` 的 `fields` | 18 个领域和它们的库 |
| `library/atlas/` | 词条、原词去向、词条对应的作品、组合、旧版本、大白话题目 |
| `tools/look_atlas.py` | 读取、搜索、写回、撤回、检查、确认清单 |
| `tools/look_rules.py` | 引用格式 `W0233@2`，按维度判断冲突 |
| `tools/look_jobs.py` | `term` 考据、`mark` 标特征，`next picture` 给考据过的词补图 |
| `workbench/js/look-atlas.js` | 三种找法、词条页、组合页 |

## 网址

`#looks?d=craft` 是领域目录。`d=craft&g=01` 是图片风格，`v=effect|feel|terms` 切换找法，`s=B01` 是小类，`w=surface:wash` 是特征。词条 `term=W0233`，组合 `combo=CB01`。旧网址 `d=style`、`d=visual`、`l=V01` 等自动落到对应领域。

## 内容生产

```
.venv/bin/python tools/look_intake.py next term --count 2      # 考据，先试产两个
.venv/bin/python tools/look_intake.py next mark --count 2      # 给 47 张同题图标造型
.venv/bin/python tools/look_intake.py accept G2301 --saw "打开了哪几个来源，核对了什么"
.venv/bin/python tools/look_atlas.py review                    # 合并、移走、有争议的清单
.venv/bin/python tools/look_intake.py next picture --count 5   # 考据过的词，每个任务 3 张图
.venv/bin/python tools/look_atlas.py status
```

## 再做一个领域

1. 列词，和用户确认边界。2. 照 `01.json`、`source-01.csv` 加 `<编号>.json`、`source-<编号>.csv`，并在 `fields` 上标 `atlas`。3. 考据、确认清单、补图。

现在 `look_atlas.view`、考据派活和页面只取领域 01。做第二个领域时，要让它们带上领域编号，并决定声音、动效这类不出图的领域用什么样例。
