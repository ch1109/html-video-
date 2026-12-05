# ADR-002 S1 标杆学习：参考解析、风格候选与三段复刻

- 状态：**提议**（待用户审看三段复刻与对照后确认；确认前 STYLE-001 只是候选）
- 日期：2026-12-06
- 关联：`specs/S1-benchmark/`、`references/REF-001/`、`styles/STYLE-001/candidates/0.1.0/`、`projects/PROJECT-S1-REPRO-{A,B,C}/`、ADR-001

## 1. 结论

1. **参考片解析链可以在本机断网完成**：`ref_import` → `ref_analyze`（cuts / events --map / transcript / audio / process / measure curve·ink·look）全部经 `tools/_hf.py` 在 `sandbox-exec` 断网沙箱中运行，没有任何上传。产物见 `references/REF-001/analysis/`。
2. **风格可以用「tokens + kit」稳定复现**：候选 STYLE-001 0.1.0 的 tokens（108 个值，证据覆盖 108/108）加一套 kit（`kit.css` / `kit.js` / `art.js`）支撑了三段不同类型的复刻。经过一轮对照迭代后，三段的版式、动效、节奏、色调由模型判为 equivalent（见 §5，待用户确认）。
3. **最大差距是素材，不是风格语法**：真人抠像、写实金属、讲话视频被原创剪影和 SVG 替代。这是 S1 授权下的已知缺口，在对照中单列，不计入风格结论。
4. **对照方法定为「相对时间缩放 + 事件窗口配对 + look/curve 对照 + 成对帧」**（`tools/compare_repro.py`）。HyperFrames `diff` 不作复刻主指标（§4）。
5. **偏差**：spec 中的单个复刻项目拆成三个项目（§3）。

## 2. 选段与复刻样片

| 段 | 原片区间 | 复刻 | 帧数 / 时长（原段） | 渲染耗时 | 对齐引擎 |
|---|---|---|---|---|---|
| A 人物开场 | shot 00，0.000–20.957 s | `PROJECT-S1-REPRO-A` v003 | 646 / 21.53 s（20.96 s，+2.7%） | 11.6 s | WhisperX（三引擎停顿一致性实测最好：平均 72 ms） |
| B 隐喻物件 | shot 01，20.957–34.087 s | `PROJECT-S1-REPRO-B` v005 | 420 / 14.00 s（13.13 s，+6.6%） | 9.3 s | FunASR |
| C 组织图谱 | shot 32，246.652–269.652 s | `PROJECT-S1-REPRO-C` v005 | 710 / 23.67 s（23.00 s，+2.9%） | 13.3 s | FunASR |

- 画布 1080×1920 @30 fps（原片 23 fps；对照按相对时间缩放）。
- 口播：macOS `say -v Tingting`，三段语速分别为 285 / 290 / 240，用来贴近原段时长；两遍 loudnorm 到 -16 LUFS。人名和机构名换成虚构称呼。
- 三段的门禁链全部通过：tokens lint、hyperframes check、render.py、check_output、联系表。check 只剩 warning：container_overflow、escaped_container、panel_out_of_canvas、rotation_pivot_drift、line_unread，都已逐条核对，属于整屏甩出时的出画帧或图谱节点文字。
- C 段选 shot 32 而不选 shot 27，理由见 `motion.md` §12.1。

## 3. 偏差：三个项目而不是一个

spec T5.1 写的是一个 `PROJECT-S1-REPRO`。实际拆成 A/B/C 三个项目，原因是 `emit_timing`、`hf_check`、`render`、状态机都按「一个项目 = 一条口播 = 一条时间线」设计；三段各有独立的口播和对齐结果，合在一起会让帧坐标和检查报告互相覆盖。三段共用同一份候选 tokens（`project.json` 的 `tokensPath`，由 `tools/_project.py` 解析，限定在仓库内），kit 由 `scripts/s1_prepare.py` 复制，项目内不手改。

## 4. 工具能力实测

| 能力 | 结论 |
|---|---|
| `measure cuts / events --map / frames / curve / ink / look` | 断网沙箱可运行。`ink` 在彩色或照片背景上失效，改用 544 px 网格人工读数（`manual-grid-readings.json`）；`curve` 在转场重叠或运动模糊时被污染（rmse > 0.2 只作参考） |
| `measure look --compare` | 可直接给出亮度、对比度、饱和度比和冷暖差，并给出 `same_look` 判定；三段最终都为 true |
| `measure curve --compare` | 返回 reference / yours / compare 三个列表；帧数按各自帧率计。B 段标签揭示两边同族（宽度 0.65 s 对 0.60 s）；A 段方块滑入被转场污染，不下结论 |
| `hyperframes diff` | 断网沙箱可运行、无需登录（3 s 区间耗时 8.2 s）。它做逐帧像素 SSIM，只支持固定 `--offset`，不支持时间缩放；B 段 21–24 s 得分 0.82，主要反映素材差距。**不作复刻主指标** |
| `hyperframes transcribe`（whisper.cpp） | 原片转写可用，但人名误识多，只作对位参考 |
| 三个对齐引擎（TTS 口播） | A 段 FunASR 在 9.6–18.2 s 整段提前约 0.33 s，改用 WhisperX；B/C 段 FunASR 合格。**对齐引擎须逐条口播实测，不能固定** |

## 5. 对照与迭代

详见 `references/REF-001/reproduction/{A,B,C}/compare.md`。含原片画面的并排视频和成对帧只留本地（`local/`，不入库）。

| 段 | 迭代 | 对照驱动的关键修改 |
|---|---|---|
| A | v001 → v003 | 会议室标签锚点；X 画完即甩；人物卡在「他创业后」甩出，提问者在「问得很细」入画（各提前约 1 s）；问句气泡放大到 tag 档 |
| B | v001 → v005 | 纸堆被 clip-path 全部裁掉（容器高度为 0）；转场中途空白灰屏约 0.3 s；转场方向按过程帧改为右推；补上「没做成」时手柄翻落；沙漏细长化 |
| C | v001 → v005 | 流线加粗后 `same_look` 由 false 变 true（饱和度比 0.72 → 0.75）；话题标签改 tag 档；指南针缩到左上保留；锚点名以可读字号常驻（GEN-013 改善，有意偏离原片） |

节奏：三段的变化窗口密度与原片接近（0.84 / 0.79 / 0.72 对 0.81 / 0.84 / 0.70 个/秒）。复刻的静止中位数更长（A 段 0.97 s 对 0.61 s），原片的短 hold 可能来自实拍颗粒和讲话视频的持续微动，是否属于风格待用户判断。

## 6. 独立复核

（待 T7.2 Reviewer 报告回来后填写：结论、采纳与否、据此做的修改。）

## 7. 已知局限

- 模型和 Reviewer 都只能看离散帧和测量值，不能感知连续运动的手感，也不能听声音；BGM 和音效记为 unknown。
- 占位 TTS 的句内语速与原声不同：字级锚点能保证「词到画到」，但复现不了原声的停顿与重音；C 段 S001 只有 2.2 s（原片 3.4 s）。
- 缓动名是对实测曲线的最近拟合，0.5 s 左右的运动只有 12–15 帧，置信度有限。
- STYLE-001 仍是候选：GEN-001（冷灰 + 单一钴蓝 + 黑标签）是否属于身份、交付平台与字幕高度、BGM/音效、虚构称呼都待用户确认（`motion.md` §12.5）。

## 8. 进入 S2 的前提

1. 用户审看三段复刻与对照，确认或修正 §1 的结论与 `motion.md` §12.5 的待确认项。
2. 用户确认后，STYLE-001 从 `candidates/0.1.0` 晋升为 approved（`rules.locked` 按用户决定）。
3. S2 用同一风格为一条全新脚本做「忠实迁移」与「创新候选」两版，用实际动态对照验证改善。
