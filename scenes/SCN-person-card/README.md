# SCN-person-card@0.1.0（三拍人物身份卡与决策对照组件）

- **能力粒度**：`component`（`M3`）
- **兼容风格**：`STYLE-001@0.1.0`
- **参考预览**：[contact-sheet.png](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-S2-MIG-3/previews/contact-sheet.png)

## 1. 适用语义与核心规则
用于涉及基金投委会、监管决策人或关联主体对照场景（`GEN-003`）：
- **必须保留身份头衔**：角色黑标签置于人物卡上方 `top: 298px`（垂直避开右上常驻锚点区间 `y: 205..285`）。
- **否定框严格隔离**：底部 `abstainText` 灰盒置于 `top: 816px`，与卡片保持 `32px` 垂直留白；钴蓝划除 `×` SVG 严格限定在框体内，禁止跨撞蓝块边缘或相邻栏。

## 2. 参数契约（`paramsSchema`）
| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `roleTitle` | string | 必填，2–10 字符 | 角色头衔标签 |
| `personName` | string | 可选，0–8 字符 | 可选虚构人名（与头衔拼合显示） |
| `pose` | string | 必填，`suit / casual` | 调用 `KIT.art.person` 的服装姿态 |
| `layout` | string | 必填，`left / center` | 配合右缘锚点/旁栏时选 `left`，单卡聚焦选 `center` |
| `abstainText` | string | 可选，0–10 字符 | 底部对照状态框文字（如 `仅投票弃权（无效）`） |
| `crossOut` | boolean | 可选 | 是否对该对照状态加钴蓝双斜线划除 |

## 3. 边界测试实测
- `examples/short.json`（极简 3 字头衔、居中布局、无否定框）与 `examples/long.json`（10 字头衔+10 字否定框+左偏布局）均通过 `compile_tokens lint` 与离线 `hyperframes check`。
