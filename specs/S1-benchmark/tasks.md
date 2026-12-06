# S1 标杆风格研究 — 任务清单（tasks.md）

> 状态：**已完成并关闭（2026-12-06）**｜每个任务完成后单独 commit 并勾选｜括号内为对应需求

## T0 前置（S0 收尾时已完成）
- [x] T0.1 `_hf.py` 改为本地子命令白名单；读取参考内容的命令（measure/audio/diff/transcribe/beats）在断网沙箱中运行（R7.1）
- [x] T0.2 实测：沙箱阻断外连；`measure cuts`、`measure probe`、`transcribe` 在沙箱内可用

## T1 导入（TDD，R1）
- [x] T1.1 `tools/ref_import.py` 及单测：sha256、规格、解码和音轨检查、幂等移动、`source.json`
- [x] T1.2 导入 `REF-001`：原片移入 `references/REF-001/source/`；登记非原作元素（频道角标等）
- 验证：`pytest tests/test_ref_import.py`；`source.json` 中的 sha256 与原文件一致

## T2 解析工具（TDD，R2）
- [x] T2.1 `tools/ref_analyze.py`：shots（按 ≤60 s 分段调用 `measure cuts` 后合并）、keyframes、overview
- [x] T2.2 events 与 process：对指定区间取事件和连续过程帧
- [x] T2.3 transcript：沙箱内 whisper.cpp 整句转写 + 繁转简；audio：响度、静默、语音和非语音分布
- [x] T2.4 measures：在代表段上实测 curve、ink、look 三个子命令能否在沙箱内运行；不能的回退到 ffmpeg 实现（结论：三者都能运行；ink 在标签背后有色块或照片时判读失效，改为网格人工读数 `manual-grid-readings.json`）
- [x] T2.5 缓存：以输入 sha256 加参数为键，重跑时命中缓存
- 验证：单测全绿；实跑 REF-001 全片，记录耗时

## T3 拆解（R2、R3）
- [x] T3.1 全片镜头表和台词对齐，写入 `motion.md` 第 9 节（全部 51 个镜头）
- [x] T3.2 撰写 `motion.md` 第 1–8 节和第 10–11 节，每条观察标置信度并引用证据路径
- [x] T3.3 归纳 `GEN-xxx`（identity / grammar / motif / content-specific / opportunity），记入不变量、可适配关系和反例
- [x] T3.4 确定 3 个复刻段（C 段在 shot 27 和 shot 32 中二选一），对代表段做过程帧级拆解和测量
- 验证：每个 GEN 都至少有 1 个证据路径存在；用户的偏好依据与 spec 评审时的回答一致

## T4 候选风格包（TDD，R5）
- [x] T4.1 扩展 `tokens.schema.json`（background / elements / layout / rules / audio），保证 S0 的 tokens 仍能通过校验
- [x] T4.2 扩展 `compile_tokens` 的编译与 lint，加入 `tokens.evidence.json` 覆盖率检查
- [x] T4.3 撰写 `styles/STYLE-001/candidates/0.1.0/design.md` 和 `tokens.json`，编译出 `tokens.css`
- 验证：`pytest` 全绿；evidence 覆盖率 100%；S0 冒烟项目重跑 lint 和 check 仍然通过

## T5 复刻（R4）
- [x] T5.1 建立 `projects/PROJECT-S1-REPRO/`：`project.json`（creativeMode study，referenceRefs REF-001，tts-preview）
  - **偏差**：实际拆成 `PROJECT-S1-REPRO-A/B/C` 三个项目。原因：`emit_timing`、`hf_check`、`render` 和状态机都按「一个项目 = 一条口播 = 一条时间线」设计，三段各有独立口播和对齐结果，合成一个项目会让帧坐标和门禁报告互相覆盖。三段共用同一份候选 tokens（`tokensPath`）和 kit。记入 ADR-002。
- [x] T5.2 生成替代素材（剪影、物件、静物、纹理）并登记 `assets.json`
  - 原创 SVG 造型集中在风格候选 `kit/art.js`，由 `scripts/s1_prepare.py` 复制到各项目并登记 sha256；`art.js` 标 `placeholder`，素材缺口单列
- [x] T5.3 A 段：TTS → 对齐 → storyboard → composition → 门禁链 → 渲染（v002，21.53 s，原段 20.96 s，+2.7%）
- [x] T5.4 B 段：同上（v004，14.00 s，原段 13.13 s，+6.6%）
- [x] T5.5 C 段：同上（连续 Scene，共享 DOM 演进）（v002，23.67 s，原段 23.00 s，+2.9%）
- 验证：每段 `check_output` 通过；时长与原段偏差不超过 ±10%；联系表能看到过程帧

## T6 对照（TDD，R4.5）
- [x] T6.1 `tools/compare_repro.py` 及单测：相对时间对齐、成对联系表、事件配对、缓动和色调对照（11 个单测；measure 结果按输入 sha256 + 参数缓存）
- [x] T6.2 实测 HyperFrames `diff` 能否在断网沙箱中运行、是否需要登录；结论记入 ADR-002
  - 结果：断网沙箱可运行、无需登录（3 s 区间 8.2 s）；逐帧 SSIM、只支持固定 `--offset`，不支持时间缩放；占位素材复刻得分 0.82 主要反映素材差距，不纳入对照主指标
- [x] T6.3 对 3 段分别生成对照，写 `reproduction/<段>/compare.md`（位于 `references/REF-001/reproduction/`）
- [x] T6.4 按对照结果迭代复刻（审美迭代不设轮数），每轮记录改了什么、改善或退化了什么（A v003、B v005、C v004；记录在各 compare.md 的迭代记录）
- 验证：`compare.json` 中每个事件都有配对或明确标为未配对

## T7 独立复核（R6）
- [x] T7.1 扩展 `review_packet.py --mode repro` 及单测（4 个新单测；复核包写到 `reproduction/<段>/local/`）
- [x] T7.2 干净上下文 Reviewer 复核 3 段；核实其结论后决定迭代或交付
  - 结果：采纳除「B 段转场方向」外的全部问题并迭代（A v005 / B v007 / C v009）；报告与处理见 `references/REF-001/reproduction/review-T7.2.md` 与各段 compare.md

## T8 交付与收尾（R8）
- [x] T8.1 交付用户：3 段复刻、并排对照、`motion.md`、候选 design 和 tokens、复核报告、局限、待确认项（A v005 / B v007 / C v009）
- [x] T8.2 记录用户反馈并归因；按反馈迭代（2026-12-06 用户确认 Q1–Q4 认同；GEN-001 转为 `user-selected`，`BP-001`–`BP-030` 批复晋升，`LC-S1-10` 排入 S2-T1）
- [x] T8.3 写 ADR-002（S1 结论：选段、工具能力、帧率、素材缺口、`diff` 可用性）；更新 LESSONS、README、PROJECT.md
- [x] T8.4 用户认可后，请用户确认是否进入 S2（2026-12-06 用户确认收尾，待确认 `specs/S2-migration/` 草案后启动 S2）
