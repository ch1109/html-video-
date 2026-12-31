# 质量标准与 F01 基准分析（QUALITY_STANDARD）

## 一、F01 参考基准经验与不足
- **成功经验**：
  - 9 个彼此正交的语义维度（`school / medium / form / shape / craft / mood / culture / era / tech`），所有活词条 100% 填写标准化 `dimValues` 数组，支持同维 OR / 跨维 AND 交叉检索。
  - 每个词条拥有清晰的大白话说法（`plain`）、≥3 条可见识别特征（`signs`）、≥1 条易混词辨析（`near`）、至少 2 个不同域名来源（`sources`）。
  - 通过 `past.json` 与 `rev` 递增机制保证旧作品引用不失效。
- **已知不足（F02—F18 必须主动改进）**：
  - F01 早期把「小车站」单一题材过度复用到 375 张图，后续虽清零但提醒我们**本轮分类工程绝不批量刷低质素材**。
  - 并非所有领域都适合套用 F01 的 9 个艺术史维度或 400+ 词条规模；每个领域必须依据自身专业本体独立设计维度名、枚举值与树状层级。

## 二、硬性验收门槛（单域 PASSED 必过）
1. **专业完整性**：独立联网中英文研究 + 真实可访问来源；12 问知识地图；独立维度设计；≥20 个真实作品验证（≥8 留出样本）；两轮独立反向审计（专业科学性 + 创作者检索实用性）。
2. **分类质量**：无重复概念/同义词凑数；参数与变体不冒充独立分类；`group.id` 为单大写字母，`sub.id` 首字母匹配父大类；无空壳大类/小类；`dimValues` 统一为 `list[str]` 且主轴必含。
3. **词条字段标准**：`id / name / en / aliases / plain / sub / also / axis / dimValues / state / rev / say(≥12字) / signs(≥3条,每条≥5字) / near(≥1条,diff≥6字) / when / avoid / pairs / params / prompt / displayMode / mediaNeed / related / sources(≥2不同host) / sourceKey`。
4. **数据兼容与保护**：100% 保留原有 `Wxxxx` ID；修订前快照写入 `library/atlas/past.json`；`links.txt` 原有效关联不丢失；迁移脚本幂等且支持 `--dry-run`。
5. **产品接入与验证**：`look_atlas check`、`look_views check`、`look_pages check`、`look_works check`、`check_taxonomy_integrity.py`、`npm run check:visual:static`、`npm run typecheck`、相关 pytest 全绿；Agent `ops.py` 实测有效；隔离端口 `4301` 视觉门禁 20/20 + ≥15 条真实检索用例通过 + 关键截图经 `read_file` 亲眼审图通过。
6. **防回退**：F01 保持 597 总 / 438 活 / 9 轴零破坏，此前已完成领域回归全绿，无未解决 P0/P1。
