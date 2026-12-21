# 剪辑与交付验证记录 · 2026-12-21

## 本轮范围

本地基线 `391cd71` 保存已有源码、依赖清单与测试。`1cd993b` 接通剪辑范围、版本证据、商用授权和人工复核。复现时在仓库根目录执行下列命令。全量测试建议在独立工作区运行。

独立副本运行 `.venv/bin/python -m pytest -q -o addopts=`，725 项通过。随后补入旧预算账本兼容和真人口播检查程序，复跑 `tests/test_brief.py`、`tests/test_cache_and_budget.py` 和 `tests/test_edited_talk.py`，16 项通过。两次报告按测试名称去重后共 728 项，与最终收集数量一致。

| 验证 | 命令 | 覆盖与结果 |
| --- | --- | --- |
| 接口和类型 | `.venv/bin/python tools/ops.py export --check` 和 `node_modules/.bin/tsc -p workbench/editor --noEmit` | 注册表与源码一致，类型检查通过 |
| 切分与裁剪 | `node tests/editor_keyframes.mjs` | Python 操作后调用播放器求值。6 种曲线、5 个属性、3 个位置，共 13,680 次逐帧比对，误差小于 0.0001 |
| 中断恢复 | `.venv/bin/python -m pytest tests/test_edit_export_recovery.py` | 用模拟编码器中断导出登记、清单保存、状态推进和终检入口。重试跳过旧版本。检查终检失败和版本清单变化时的阻断 |
| 剪辑台 | `node tests/e2e_editor.mjs` | 三轮通过。每轮分别用 1280×720 和 1440×900 窗口验证范围、锁定、草稿冲突、丢失素材提示及单击导出。拦截浏览器剪贴板写入并核对内容，未验证操作系统剪贴板权限 |
| 真实渲染 | `.venv/bin/python tests/editor_delivery.py` | 三个工程各渲染两次 12 帧，用 FFmpeg 对比解码后画面。筛选素材与加载全部素材共 36 帧相同。未据此推算全片提速或音频一致性 |
| 工作台 | `node tests/e2e_workbench.mjs` | 临时项目使用模拟外部 Agent，覆盖返修、人工复核、批准、ZIP 下载和首版流程。没有批准实际作品 |
| 预算 | `.venv/bin/python -m pytest tests/test_cache_and_budget.py` | 两个进程各预留 8，限额 10 时仅一个成功。新旧账本的未知费用持续占用额度，重复结算不重复计费 |

## 真实样片与交付

浏览器和逐帧测试从 `../剪辑台验证` 复制 `media/` 与项目到临时目录。可用 `AVS_EDITOR_FIXTURES` 指向同结构目录。所需工程见 `tests/fixtures/editor/cases.json`。两份作品工程副本、一份横屏功能样片均来自本机，Git 不提供这些测试素材。

| 工程 | 范围 | 结果 |
| --- | --- | --- |
| `P-TASK-20261216-05` | `[361,373)` | 12 帧一致。浏览器另测 `[361,418)` 的 57 帧交接 |
| `PROJECT-S7-RMT-CMP` | `[114,126)` | 12 帧一致 |
| `EDIT-STUDIO-LANDSCAPE` | `[58,70)` | 第 60 帧切分后 12 帧一致。改字幕后导出 150 帧 `v004`，停在待审片 |

横屏草案包核对了视频 SHA-256、分镜 `desk` 与 `second`、时长、字幕文本和版本检查报告。逐帧测试还核对了整个输入目录前后的文件摘要。三份旧成片与登记摘要相符，但旧指纹无法单独核对当时的渲染环境。系统提示在副本重新导出。请勿给旧作品补造证明。

## 恢复条件

- 通过 `git archive 1cd993b` 还原代码和清单。复用本机 Python 环境与 Node 依赖。未在空白机器重新安装。还原副本的类型、注册表、曲线检查和 46 项专项测试通过，两个窗口均完成导出。
- Git 忽略 `.otf`。缺少字体时工作台风格晋升会失败。按 `media/fonts/fonts.json` 从本地备份还原 `NotoSansSC-Regular.otf` 和 `NotoSansSC-Black.otf`，核对 SHA-256。工作台端到端测试启动前会检查字体。恢复两份字体后，副本通过了工作台返修、批准、ZIP 下载与首版流程。版本清单仅保存渲染源文件和依赖清单摘要，原始素材、字体、作品及依赖环境仍需单独保存。
- 若工作台已经运行，请重启后刷新剪辑页。交接和版本规则见 [剪辑台协议](../edit.md)。

## 待真人素材和用户判断

[三片对照](review-three.html) 需要原仓库的六个本地 MP4。浏览器已读到三对视频的时长，分别为 18 秒、68.4 秒、34.17 秒。打点和刷新恢复通过。偏好、原因及保留项由用户填写。该页只保存本机记录，不改变审批状态。

真人口播遵循 [混合剪辑规范](../../system/standards/editing-grammar.md)。准备授权粗剪底片后，在副本登记 `inputMode=edited-talk`、素材路径和摘要、`safeZones.subject`、分镜 `sourceMapping`、镜头 `displayMode` 和归一化的 `overlayBox`。使用 B-roll、花字、证据或动态图形，按语义选镜头。运行 `.venv/bin/python -m tests.edited_talk projects/<项目编号> <底片素材编号>`。该命令只读，适用于单条同帧率、同速且完整保留的底片，检查当前分镜与最新成片。变帧率、裁切变速、主体移动或多来源需要另核映射。

`tests/test_edited_talk.py` 用测试图和正弦音验证检查程序。合成音不能作为真人实测。静音检测无法识别被背景音乐掩盖的口播断点。仍需逐段听审口型与主音连续性，看片核对真实遮挡。独立画布内部、文字图形模板和完整动画过程也需要人工核对。
