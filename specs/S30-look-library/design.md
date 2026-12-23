# S30 设计

决策与取舍见 `system/decisions/ADR-020-look-library.md`。

## 数据

```text
library/
  source/v2/        原始 JSON、MD 与摘要，只读
  revisions/<ID>/   人工修改、AI 规格、新收录；只追加
  facets.txt        239 条风格的气质、密度、能量、正式度、内容（AI 推断）
  specs.json        首批 13 条完整规格的来源稿
  tests.json        六组统一测试内容，按角色填进样片参数
  bindings.json     旧集锦与风格的对应（待用户确认）
  evidence/<ID>.json  导出与 Agent 使用证据，带样片摘要
  samples/<ID>/     manifest.json、sample.js，动效另有 effect.js
  recipes/<ID>/     配方，只记组合关系，不带镜头与帧
projects/<ID>/review/look/   作品的选择修订、当前指针、回执、看片判断
```

编号：风格从 S240、动效从 E061 续编，在锁内分配。技术按源顺序固定为 T001 至 T070。

## 代码

| 文件 | 职责 |
|---|---|
| `tools/look_library.py` | 资产、修订、建议、收录、证据 |
| `tools/look_recommend.py` | 检索、相似、自然语言推荐，否定词是硬过滤 |
| `tools/look_resolve.py` | 解析、冲突、应用、撤销、上下文、回执、配方 |
| `tools/look_review.py` | 成片核对与人工判断 |
| `tools/look_samples.py` | 样片装配、导出、与预览逐帧核对 |
| `tools/look_api.py` | 页面与 Agent 共用的入口 |
| `workbench/js/looks.js` | 发现、详情、比较、收录 |
| `workbench/js/look-stage.js` | 沙箱舞台与共用时钟 |
| `workbench/js/look-mix.js` | 正在搭配的组合 |
| `workbench/js/look-apply.js` | 应用预览、作品现状、核对 |
| `workbench/js/look-picker.js` | 弹层，供首页与分镜使用 |
| `workbench/editor/looks.tsx` | 剪辑台入口，用同页 iframe 隔开两套样式 |

比较没有单独成文件：它与详情共用舞台和时钟，合在 `looks.js` 更短。

## 优先级

显式锁定 > 时间段 > 镜头 > 幕 > 整部 > 风格默认。同级矛盾不替用户决定，返回冲突和修改办法。

## 样片协议

`create({root, w, h, params, …})` 返回 `{seek(t), facts?}`。画面只由时间决定：随机用固定种子，物理用固定步长先算完再读取。清单声明参数、画幅、运行方式。

样片与外部代码都在 `sandbox="allow-scripts"` 的 iframe 里，并由响应头 CSP 禁止联网。外部代码默认不运行，点击后才运行。纯死循环无法由父页强行中断，只能关闭页面，已写进界面提示。

## 视觉

作品画面做主角：一大两小的放映墙，保持原画幅；没有样片的只列文字，不做假封面。沿用工作台颜色与字体，不加卡片底、渐变和入场动画。减少动态偏好下不自动播放；离开画面的视频会停。
