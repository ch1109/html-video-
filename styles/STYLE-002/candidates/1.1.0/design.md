# STYLE-002《暗房审片台 · Obsidian Lightbox》演进候选 1.1.0 设计说明

> 状态：**`candidate`（S5 `AT-12` 升级对照候选，绝不改动不可变正式版 `1.0.0`）**

## 相对 `1.0.0` 的 4 项明确演进（吸收 `ADR-005-s4-efficiency.md` 与 `BP-037`）
1. **暖棉纸实体叠层边界强化**：`color.palette` 新增 `paperEdge: "#D6CBB4"`，`elements.cardBlock` 显式升级为 `{"fill": "paper", "text": "paperInk"}`，替代原先偏沉闷的 `lightbox` 底卡。
2. **远距/小屏字阶可读性提升**：`typography.scale.label` 从 `72px` 微升至 `76px`、`caption` 从 `42px` 微升至 `44px`（均满足 `minSize >= 40px` 与防溢出边界）。
3. **紧凑出字节奏**：`motion.durations.reveal` 由 `0.65s` 收紧至 `0.56s`，让短篇审计立论首拍落位更干脆。
4. **不可变治理约束**：既有项目继续锁定 `STYLE-002@1.0.0`，通过 `PROJECT-S5-V100-BASE` vs `PROJECT-S5-V110-CAND` 同脚本盲审验证后再由用户裁决是否发布 `1.1.0`。
