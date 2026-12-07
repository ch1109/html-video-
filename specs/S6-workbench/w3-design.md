# S6-W3 审片与交付决策工作台 — 设计文档（w3-design.md）

> 对应需求：`specs/S6-workbench/w3-requirements.md` ｜ 架构对齐：`system/DOCUMENTATION.md`、`tools/promote.py`、`tools/workbench_api.py`

## 1. 模块边界与数据流

```
CLI 路径（AT-10 独立）:
  tools/deliver.py / studio.py deliver
      └── build_delivery_bundle(project_dir, *, root, version, allow_draft)
             ├── 校验 project.json 状态（approved 或 allow_draft）
             ├── 扫描 storyboard.json + media/*.meta.json 商业授权（禁止 unverified / reference-only / forbidden）
             ├── 收集 5 类交付物（成片 / 可编辑工程 / 分镜与素材清单 / 质量报告 / 交付说明）
             └── 写入 projects/<pid>/deliverables/<ver>/ + <pid>-<ver>-delivery.zip + delivery-manifest.json + DELIVERY.md

工作台 HTTP + ES Module 路径:
  review.js [交付与分诊 tab]
      ├── GET  /api/projects/<id>               -> 新增 deliverables[] 列表（含 zipUrl、manifestUrl、draft、createdAt）
      ├── GET  /api/promote/triage?projectId=id -> 复用 promote.triage_feedback 六类归因统计
      └── POST /api/projects/<id>/deliver       -> { version?, allowDraft? } -> deliver_project_api -> build_delivery_bundle
  assets.js [风格系统 tab]
      └── POST /api/styles/promote              -> { styleId, fromCandidate, toVersion, approver, reason, evidenceBase?, confirmLock: true }
                                                  -> promote_style_api -> promote.promote_style_version + sync_registry.sync_all
```

## 2. 交付包目录与 Manifest 契约

输出根目录：`projects/<pid>/deliverables/<ver>/`（其中 `<ver>` 缺省取最新 `exports[-1].version` 或 `v1`，经 `validate_ident` 校验合法文件名；若同目录已存在且未传新版本号，按 `_next_delivery_version` 或报错处理——CLI 传显式 `--version` 时若目录/ZIP 已存在返回 `DELIVERY_EXISTS`，工作台缺省未传 `version` 时自动递增为 `<base>-b2` / `v2` 并保留历史版本）。

目录内部固定结构：
1. `01-video/`：最新导出的成片 MP4（或 HTML 导演直出无 MP4 时复制 `output_video.html` 并记录成片说明）及字幕文件（若存在）。
2. `02-editable/`：实际工程源码（HTML 导演 `output_video.html` / `composition/`、`style/tokens.json`、`tokens.css` / `tokens.js` 或共享 `tokensPath` 指向的 tokens 包）。
3. `03-storyboard-assets/`：`plan/storyboard.json`、`plan/timing.json`（若存在）及生成的 `assets-license-inventory.json`。
4. `04-quality-reports/`：`checks/*.json`、`review/*.md`、`review/frames/` 联系表与复核截图（若存在）。
5. `DELIVERY.md` 与 `delivery-manifest.json`（第 5 类交付说明，含 5 大类文件清单、sha256、规格、项目审批状态、`draft` 标记、授权检查结果及未验证项说明）。
6. 打包归档：`projects/<pid>/deliverables/<ver>/<pid>-<ver>-delivery.zip`（ZIP 内路径以 `<pid>-<ver>/` 为根前缀，无目录穿越）。

## 3. 商业授权拦截规则

1. 解析 `plan/storyboard.json` 内每个 Scene/Shot 的素材引用（`assetRef`/`assetId`/`src`/`mediaId` 以及 `assets` 数组或 `params` 中的素材 ID）。
2. 对项目 `media/catalog.json` 或全局 `media/footage/*.meta.json` 查找 `license` 字段。
3. 若发现任一引用素材或候选版权字段属于 `{"unverified", "reference-only", "forbidden"}`（大小写不敏感），立即阻断并报告 `LICENSE_VIOLATION`（列出违规素材 ID 与原因），不生成交付目录与 ZIP。
4. 若某项目本身 `license` 元数据标记为非商用（如 `project.json` 含 `commercialBlocked: true`）亦同等拦截。

## 4. 候选风格晋升 API（`POST /api/styles/promote`）

- 必填校验：`confirmLock === true`（否则 400 `CONFIRM_LOCK_REQUIRED`）、`styleId`、`fromCandidate`、`toVersion`（严格 SemVer）、`approver`。
- 调用 `promote.promote_style_version(root, style_id, from_candidate=..., to_version=..., approver=..., reason=..., evidence_base=...)`。
- 若返回存在 `blocking` / `issues`：映射为 409/400 `WorkbenchError("PROMOTE_STYLE_FAILED", ...)`。
- 晋升成功后调用 `sync_registry.sync_all(root)` 更新全局注册表并返回最新 `styles` 列表项与晋升摘要。
