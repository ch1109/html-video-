# T4 验收样例记录（2026-12-09）

> 执行人：Claude（Agent）。下面的观看结论是 Agent 看图后写的，**不是用户本人的验收或打分**。

## T4.1 透明叠加片 `PROJECT-S12-ALPHA-SAMPLE` v001

- 规格：1920×1080，30fps，10.0 秒，无声，html-director，STYLE-002@1.0.0，`delivery.alpha=true`，预览底色 #808080。
- 全程走标准操作接口：`project.create`（alpha）→ `project.plan` → `project.assemble` → `project.preview` → `project.check`（含 `alpha-probe`：两幕中点 alpha 平均 13.2 / 8.7，结论 ok）→ `project.render`。
- 产物：母版 `exports/v001.mov`（ProRes 4444，yuva444p12le，115.6 MB）；审片版 `exports/v001.mp4`（铺 #808080，0.45 MB），两者都是 300 帧。
- 终检 `checks/output.json`：needs-review。没有失败项，以下三项待复核：
  - `static-run` 6.13–8.90 秒（2.8 秒）：人名条停留，**有意落版**，人名需要停住给人读；停留中有一次光沿刻线滑过（7.1–8.1 秒），但光点面积太小，没被算作画面变化。
  - `blank-run` 0.00–0.77、4.70–5.47、9.43–9.97 秒：分别是光束点燃、光束从标题落到人名条、熄灭。叠加片的大部分画面本来就是透明的，这三段是**有意的转场**。
  - `alpha-edges`：需要看三底联系表，结论见下。
- **三底联系表结论**（`evidence/t4-alpha-sheet-v001.png`，另有 2 倍放大的 `evidence/t4-alpha-edges-2x.png`）：
  - 白底：象牙白标题的外围只有有意加的柔和深色投影，看不到黑边；朱红辉光过渡自然，没有发灰发脏。
  - 黑底：字形、黄铜刻度和衬板渐隐处都看不到白边或亮边。
  - 棋盘格：衬板向右渐隐到完全透明，没有硬边。
  - 结论：straight alpha 在 ffmpeg 合成中处理正确，**没有发现暗边或白边**。
  - 局限：纯白底上象牙白标题的对比度偏低，靠投影维持可读性；如果要叠在雪景、白墙这类大面积亮底上，建议剪辑时把预览底色换成亮底再看一遍，必要时加重投影。
- 作品包：`exports/v001.html`（0.63 MB），verify 通过：与源工程 SSIM 0.9997，与 MP4 0.999，零外部请求，隐私扫描无泄漏。透明作品在作品包里铺预览底色显示。

## T4.2 真实任务 `P-TASK-20261208-01`（TASK-20261208-01）v002 作品包

- 经 `project.export_html_package` 导出 `exports/v002.html`，1,230,435 字节（字体子集 2 个，222,076 字节）。
- verify：pass。6 幕与源工程无损截图 SSIM 全部为 1.0；与 MP4 为 0.9734–0.9806（颗粒质感的压缩损失，只用于防版本错配）；断网打开时零外部请求；隐私扫描无泄漏；播放 0.6 秒后时间前进 0.535 秒。
- 作品包已登记到 v002 导出条目的 `packages[]`，审片页会出现下载链接。这**不改变** v002 待用户验收的状态。

## 过程中发现并修复的问题

- `project.plan`：分镜 cue 缺少 `name` 时，emit_timing 直接崩溃（KeyError）。现在报 `CUE_INVALID` 并给出正确格式示例（b1c8f5b）。
- `qc_explain` 词典缺少 T2 新增的 5 个 alpha 检查项条目，样例项目一产生真实报告，`test_dictionary_covers_every_existing_check_name` 就会失败。已补上中文名、含义和格式化，alpha-coverage 可跳转到抽查帧。
