# S31 设计

## 一份数据驱动全部

`library/source/`（只读基线）＋ `library/revisions/<ID>/`（只追加）＋ `library/facts.json`（程序测量）。
页面、提示词、参数、检索、冲突检查和 Agent 指令都从这里即时生成，不另存一份。

| 模块 | 职责 |
|---|---|
| `tools/look_library.py` | 规格字段的校验、保存、恢复 |
| `tools/look_facts.py` | 从源码和画面提取客观事实：时长、运动曲线、停顿、主色、可用参数 |
| `tools/look_sketch.py` | 示意实时页；参数由源码自动得出 |
| `tools/look_prompts.py` | 八种提示词，人工改过的单独保存 |
| `tools/look_analysis.py` | 找缺口、出资料包、校验导入、查过期 |
| `tools/look_replica.py` | 复刻对比与达标判定 |
| `tools/look_resolve.py` / `look_recommend.py` | 维度解析、冲突检查、检索与推荐 |
| `workbench/js/look-{detail,stage,params,prompts}.js` | 详情页、播放器、参数、提示词 |

## 规格字段

- 描述：`oneLine` `plain` `pro` `terms` `principle` `attention` `mood` `core` `mistakes`
- 复刻：`build` `phases`（时间、触发、状态、做法、目的、声音）`checks` `limits`
- 借用：`dims`（十个维度）`dimNotes`（依赖、冲突、排除）
- 使用：`fit` `unfit` `cases` `variants` `pairs` `adaptable` `free`
- 检索：`aliases`（日常说法）`traits`（方向、空间、重心、明暗、速度）
- 技术：`tech`（原理、何时用、何时不用、参数、常见错误、计时、导出）
- `claims` 标依据：看到的、源码、推断、建议、待验证。`en` 为英文同名字段。

文中的时间、颜色、文案、参数写成 `{t:1.2}` `{c:#12161f}` `{x:文案}` `{p:key}`，改参数时提示词跟着变。
导入时逐个核对：时间不能超出片长，颜色和文案必须真在源码里。

## 参数为什么可信

示意的参数来自源码里的文字、颜色和时长。每一个都实际改过并渲染，画面没变化的 54 个已剔除，不显示。

## 三类页面

- 风格：效果解析、提示词、应用场景、时间轴、视觉与运动、变体、技术、相关。
- 动效：过程与触发、运动拆解提前；借用配套风格画面时写明能看到什么。
- 技术：五条示例与源码提前，接着是原理、参数、常见错误。

## 新增资产怎么维护

1. `look_sketch.py` 或样片协议加入画面。
2. `look_facts.py build <ID>` 测量事实。
3. `look_analysis.py packet <ID>` 出资料包：源码、关键帧、缺失项。
4. Agent 写稿，`look_analysis.py import <稿件>` 校验并入库；`check` 查空泛词、重复、残留占位。
5. `look_analysis.py gaps` 看还缺什么；`stale` 列出画面改过、内容没重新分析的条目。
6. `node tests/look_sketch_load.mjs` 逐条真实加载。

只补一条就只给一个编号，不影响其他条目。

## 页面精简（用户看过后调整，优先于上文页面结构）

- 去掉：时间轴（动效为“过程与触发”）、技术实现、相关推荐、“版本、来源与完成情况”。
- 合并：应用场景与创意变体为一块，场景只写画面一句，变体只写改变一句，各最多 3 条。
- 其余只留人要看的几句：效果解析一段加“一定要有 / 别这样做”各最多 3 条；每个维度一句话；提示词正文默认收成 7 行；技术参数表和主题适配点开才显示。
- 顺序：风格与动效为效果解析、提示词、应用场景与变体、视觉与运动；技术为五条示例、是什么、常见错误与参数、提示词、应用场景。
- 数据没有删：搭建步骤、阶段说明、参数等仍供提示词、搜索和 Agent 接口使用。
- 旧版本恢复不再有页面入口，历史仍完整保存；“修改”移到首屏。
