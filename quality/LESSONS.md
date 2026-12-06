# LESSONS — 反模式库与复盘

> 共享经验库。普通生产只读；新增或修改条目须经归因、候选、回归与用户批准（AP-011）。
> 来源：AP-001~012 迁自 `system/DOCUMENTATION.md` §10.3；`LC-*` 为候选条目，尚未晋升。

## 反模式（已批准）

| ID | 反模式 | 识别线索 | 修正与检验 |
|---|---|---|---|
| AP-001 | 动态 PPT 化 | 镜镜标题+卡片，无语义差异 | 按语义重构 Scene；查 3 种迁移构图变化 |
| AP-002 | 无意义运动 | 所有元素重复弹入退场 | 为每个主要运动注明语义作用，删冗余动作 |
| AP-003 | 风格漂移 | 字体/色板/素材质感不统一 | 强制 `tokens.css` 注入 + 联系表对照 |
| AP-004 | 视觉拥挤 | 多个主次不明的图文装饰 | 建立单一焦点、阶段揭示、手机尺度核查 |
| AP-005 | 素材堆砌 | 多张配图重复同一含义 | 保留必要焦点，核查每项素材功能 |
| AP-006 | 机械转场 | 每镜清空画面重新入场 | 改用共享 DOM 元素的 Scene 连续演进或果断硬切 |
| AP-007 | 字幕复读 | 完整口播同时作为中心大标题 | 画面只留关键词/数据，完整句交字幕 |
| AP-008 | 虚假完成 | 只有代码/单张截图，无可播放 MP4 | 必须完成真实渲染、`ffprobe` 与联系表检查 |
| AP-009 | 过度模板化 | 新主题照搬旧场景顺序 | 按语义重选表达，跑迁移验证 |
| AP-010 | 虚构证据 | AI 生成图冒充政策原件或现场 | 替换合法真实资料并核查来源 |
| AP-011 | 隐性规则污染 | 单次局部反馈静默改全局样式 | 走归因、候选版本、回归与审批 |
| AP-012 | 无关资源重做 | 局部改字触发全片重新生图/配音 | 核查依赖与缓存，保留未变更资产 |
| AP-013 | 廉价网页看板化（门禁合规陷阱） | 扁平纯色方框、粗黑边白卡、白底贴纸强混、死板灰底，虽门禁全绿但无短片质感 | 按 `director-craft.md` 建立题材专属实体材质世界、统一摄影光位与海报级构图；不以门禁通过替代审美验收 |
| AP-014 | 机械微动与无性格动效 | 整屏生硬推切、元素同时淡入、为躲 `static-run` 硬加无语义 `scale 1.0→1.08` 微动 | 用「变化」代替「出现」、跨幕元素变形传递、带物理重量/过冲/震颤与词级卡点的定制运动曲线 |

---

## S2-T7 审美验收教训（2026-12-06，用户退回重铸）

- **用户反馈**：「素材、UI 质感太廉价了，动效也很一般不灵动。」
- **处理决策**：立即**暂缓 `STYLE-001@1.0.0` L5 发布**，不得将尚显廉价的网页卡片配方固化进共享库；沉淀 `system/standards/director-craft.md` 与 `AP-013` / `AP-014`；先在 `PROJECT-M3-DIRECTOR` 打穿作品集级材质、摄影美术、镜头传递与物理动效天花板，经用户对比验收后再重塑正式风格资产。

## 已批准工程实践与工具规则（BP-001–BP-031，2026-12-06 用户批复）

> 以下条目经 S0/S1 真实运行验证并由用户在 S1 收尾时批复晋升（保留原 `LC-*` 来源编号以便 ADR 与提交记录追溯）。

| ID | 来源 | 现象 | 根因 | 已落地规则 | 回归检测 |
|---|---|---|---|---|---|
| BP-001 | LC-S0-01 | 字幕最后一字单独折行（「优 / 惠」） | check 不检查字幕断行语义；字幕带宽度不足 | `emit_timing` 按字幕带宽度 ÷ 字号算单行上限，在 jieba 词边界处均衡拆分 | `test_long_caption_split_balanced_with_own_timing` |
| BP-002 | LC-S0-02 | 成片响度比口播源高 3 LU | 单声道源被上混为立体声 | 口播按交付声道布局做两遍 loudnorm | `check_output` loudness |
| BP-003 | LC-S0-03 | 对齐「看起来全对」但边界偏移 0.6 s | 只看覆盖率，没有时间精度基准 | `pause-agreement`：以标点处真实停顿为参照，> 3 帧判 needs-review | `test_pause_agreement_*` |
| BP-004 | LC-S0-04 | 强制对齐无法发现念错 | 以脚本为输入，覆盖率恒为 1 | 强制对齐引擎固定跟一道 ASR 内容核对，有差异至少 needs-review | `test_content_check_*`；念错音频实测 |
| BP-005 | LC-S0-05 | 重对齐后动画节拍错位 | cue 帧是手写数值 | cue / 镜头起点绑定 token 锚点，`--rebase` 重推，并校验锚点文字 | `CUE_ANCHOR_DRIFT` / `SHOT_ANCHOR_DRIFT` / `ANCHOR_TEXT_MISMATCH` |
| BP-006 | LC-S0-06 | 检查通过后又改工程，凭旧报告放行 | 报告和工程版本没有绑定 | 报告记录 composition 指纹；门禁与 `render.py` 比对 | 注入用例 `stale` |
| BP-007 | LC-S0-07 | 第三方依赖静默上报遥测 / 静默下载 | 默认开启 | `tools/_privacy.py` 统一关闭，模型已缓存时离线 | `test_privacy.py`；禁网沙箱实跑 |
| BP-008 | LC-S0-08 | 退场动画把文字带出平台安全区 | 只检查静止版式，忽略运动路径 | 退场改为原地收缩淡出；check 加 `--at-transitions` | `PLATFORM_SAFE_ZONE` |
| BP-009 | LC-S0-09 | 联系表看不到转场过程 | 均匀采样只落在转场首尾 | cue 标 `contact: dense`，在其后 1 秒加密采样 6 帧 | `test_dense_cue_window_*` |
| BP-010 | LC-S0-10 | 状态机静默倒退 | 倒退只检查目标状态的门禁 | 倒退须经 `revising` 并写原因 | `test_backward_jump_*` |
| BP-011 | LC-S0-11 | 检查一项没跑却判通过（tokens lint 的 checks 为空） | 结果只记问题、不记执行了哪些检查 | lint 每条规则一项检查；没有扫描到文件时记 not-tested | `test_lint_on_empty_dir_is_not_a_pass` |
| BP-012 | LC-S0-12 | 片尾 2.5 s 无声静止未被发现 | 静音检查只看中段；片长手写 | 首尾静音以 50 ms 精度测量并设上限；时间轴检查尾留，`index.html` 时长须等于时间轴总长 | `edge-silence`、`TAIL_TOO_LONG`、`COMPOSITION_DURATION_MISMATCH` |
| BP-013 | LC-S0-13 | 首帧黑屏（平台封面） | 入场动画从透明开始；背景视频让 craft 的首帧检查放行 | 首帧即显示主体；终检测首帧亮像素占比 | `first-frame` |
| BP-014 | LC-S0-14 | 共享元素边移动边与正文叠字 | 位移与旧内容退场在时间上重叠 | 先让位（旧内容退场）、再变形（原地换字）、最后位移 | 加密联系表 + 独立复核 |
| BP-015 | LC-S0-15 | 复核员误判「检查没接入」 | 复核包只给结果，不给覆盖范围和反例证明 | `tools/review_packet.py` 附带覆盖范围、时间轴校验、注入回归和成片哈希 | 复核报告 |
| BP-016 | LC-S0-16 | 对正在消失的文字测出低对比度 | 对比度在退场结束点采样，元素几乎透明 | 不调整采样时间规避；另按帧号对每个 cue 后的稳态帧单独采样，过渡态与稳态 warning 分开统计 | `contrast-steady` |
| BP-017 | LC-S0-17 | 静止画面检测失效 | 背景颗粒每帧都在变，freezedetect 判定为运动 | 缩到 270×480、帧差 > 16 灰阶才算变化，求最长静止段 | `static-run` |
| BP-018 | LC-S0-18 | 原位换字出现「5五」重影 | 新旧字形交叉淡变，两者同时半透明 | 换字先淡出旧字、再淡入新字，不交叉 | 加密联系表 + 独立复核 |
| BP-019 | LC-S0-19 | 标题擦除停在半个字形，且晚于口播 | clipPath 擦除按像素推进，与字边界无关；擦除接在长位移之后 | 中文标题整行淡入/位移；画面信息须在对应口播结束前完整 | `appearsBy` 断言 |
| BP-020 | LC-S0-20 | `--at` 指定的时刻没进入对比度采样 | HyperFrames 对比度每次最多 5 个时刻，且从含过渡采样的网格均匀抽取 | 稳态时刻 5 个一组，单独跑不带 `--at-transitions` 的 check | `test_steady_times_*`、`test_chunks_*` |
| BP-021 | LC-S1-01 | 新画面滑入途中出现约 0.3 s 空白灰屏（B v002） | 新画面的标签、底座、静物都等滑入结束才出现，画面整体先滑进来一块空底 | 新画面带着主要内容一起滑入，只有「信息点」按口播揭示（GEN-007 反例已写明） | 转场加密抽帧 + 成对帧对照 |
| BP-022 | LC-S1-02 | 元素整个看不见，所有检查都通过（B v001 纸堆） | 子 SVG 绝对定位、容器高度为 0，容器上的 clip-path 把内容全部裁掉 | 需要裁切揭示的容器必须有尺寸（SVG 改为相对定位撑开） | 联系表人工核对；关键元素加 `appearsBy` |
| BP-023 | LC-S1-03 | 父画面已隐藏，子元素仍然显示 | 子元素 `visibility: visible` 会覆盖父元素的 hidden | kit 的 `show()` 一律用 `inherit`；有逐帧切换的子元素在 0 时刻先给初值 | hyperframes `gsap_nested_visibility` |
| BP-024 | LC-S1-04 | 转场比原片晚约 1 s，但时间轴校验全部通过 | 锚点选在「名词出现」而不是「话题切换」的字上；校验只能保证锚点不漂移，不能保证锚点选得对 | 复刻时以原片过程帧为准，选话题切换处的字作锚点 | `compare_repro` 事件配对 + 成对帧 |
| BP-025 | LC-S1-05 | 测出的缓动是 elastic、过冲 440%（A 段方块） | ROI 内同时有旧画面甩出和运动模糊，曲线被污染 | rmse > 0.2 只作参考，不下结论；测量窗口避开转场重叠 | `compare.md` 缓动表注记 |
| BP-026 | LC-S1-06 | 成片比时间轴多 1 帧（C 段 711 帧） | `data-duration` 四舍五入到 3 位小数后进位，HyperFrames 渲染帧数向上取整 | 时长按 3 位小数截断；校验要求截断值 | `test_composition_duration_truncates_*`、`check_output` duration |
| BP-027 | LC-S1-07 | 状态机直接抛异常 | project.json 初始状态写成不在状态机内的 `draft` | 当前状态未知时报 `UNKNOWN_STATUS` | `test_unknown_current_status_reported_not_crash` |
| BP-028 | LC-S1-08 | 同一种 TTS，对齐引擎的精度因段而异（A 段 FunASR 整段偏移 0.33 s） | 强制对齐对 TTS 的连读与语速敏感 | 每条口播跑停顿一致性比较，选最好的引擎，并记在 `project.json` 的 `timing.aligner` | `pause-agreement` |
| BP-029 | LC-S1-09 | 转场中间 3–5 帧只剩底色或字幕（A 17.53 s、B 7.87 s、C 2.03 s），所有检查都通过 | 重叠按「时间」计：旧画面在新画面开始滑入后 0.1 s 就甩完，但新画面要走约 0.13 s 内容才露头 | kit `whip` 让旧画面甩到新画面露头之后再 overlap 秒 | `check_output` blank-run（`test_blank_run_flags_empty_frames_between_states`） |
| BP-030 | LC-S1-11 | 画面 3.5 s 不变，静止检测只报 1.47 s | 帧差把字幕换句算作画面变化 | 静止检测遮掉字幕带 | `test_static_run_ignores_caption_band_changes` |
| BP-031 | LC-S1-10 | 关键标签只完整在屏 0.1–0.2 s（A「拒绝了」、C「声屿科技」），appearsBy 断言照样通过 | 断言只查「出现了」，不查「完整可读多久」；TTS 语速快时转场挤压标签 | `emit_timing.py` 支持 `cue.verify` `holdsFor` 可读时长校验（默认 ≥ 1.0 s，不足阻断 `LABEL_HOLD_TOO_SHORT`）与同期字幕复读告警 `LABEL_REPEATS_CAPTION`（≤ 5 字短词与白名单豁免），并在 `timing.js` 导出 `labelHolds` | `tests/test_emit_timing.py` 可读时长/复读单测 + S2 四工程实测 |
| BP-032 | S3-T8.1-01 | `runs/cache-index.json` 产物全记 `sha256: "MISSING"`，`revise` 仍刷新未改场景 | `record_step` 传入相对路径与工程前缀重复拼接；`assemble` 未先判定场景级 `is_hit` | `_norm_output_rel` 按 `resolve()` 对齐工程绝对路径消除双倍前缀；`assemble_project` 命中 `scene:<id>` 时跳过覆写；`revise` 显式保留 `emit_timing` | `test_cache_relative_project_path_no_double_prefix_*` + `test_assemble_skips_untouched_*` |
| BP-033 | S3-T8.1-02 | 为躲 `static-run` 在 `SC07` 塞入 `76%→42%` 回跳进度条与转场交叉叠字 | 机械微动 `AP-014` 违背进度语义；跨幕退场/入场时间重叠 | 进度条须随词级节拍严格单调推进；切幕改用拍前短收束并于正拍 `T` 零重叠切换 `visibility`；纯阅读静帧保留 `needs-review` 诚实记录 | 独立 Reviewer 网格逐格对照 + `VISUAL-16X9 v002` `contact-sheet.png` |
| BP-034 | S3-T8.1-03 | `SC05` 视窗提前 `8.53s` 冻结首帧，正片嵌入 `AUDIO: MUTE` 等调试词 | `displayMode="talk-text"` 阶段展开了尚未开始驱动的 B-roll 容器；原型调试 tag 未替换 | 纯口播引导段使用专用导览版式，B-roll 容器严格对齐素材起始帧再展开；视窗 HUD 仅展示世界观内业务语义标牌 | `FULL-OISP` `v003-grid.png`（`126s` vs `136s`） |
| BP-035 | S3-T8.1-04 | `SC02–SC03` 红线压字 `kicker` 32s；16:9 示波器波形平移左右断尾 | 公共装饰条 `y` 位移侵占舞台 `top` 净空；SVG 路径仅生成视窗 `[0, W]` 区间 | 公共标尺与 `.sc-layer` 保留 ≥ 25px 硬件级净空禁止越线；水平平移波形生成左右冗余坐标并用 SVG `<clipPath>` 裁剪 | `FULL-OISP v003` + `VISUAL-16X9 v002` 复核网格 |
| BP-036 | S4-T5 | 多场景装配切幕瞬间存在毫秒级黑帧缝隙或残影 | `assemble.py` 对多幕结束毫秒时间采用四舍五入，与 HyperFrames 30fps 整数帧左闭右开区间产生 1 帧错位 | 统一使用 `math.floor(frames * 1000 / fps)` 计算场景起止毫秒区间并补充 `tests/test_assemble.py` 边界单测 | `PROJECT-S4-{A,B,C}` v002/v003；`pytest` 回归 |
| BP-037 | S4-T5 | 纯平面文字卡片廉价感、`container_overflow` 越界与序号读法歧义 | 缺少实体材质叠层与中文字标规范；动画 `xPercent` 越过父容器且 `03` 未明确前缀单位与语义 | 在 `SCN-lightbox-*` 统一 `#EAE2D1` 暖棉纸叠层与中文印章/抬头；收敛 `xPercent: 0->160` 清除溢出并规范 `03 项` 读法与完结句 | `SCN-lightbox-{steps,broll,dossier,balance}`；S4 三轮独立评审 |
| BP-038 | S4-T5/T6 | 静态共享配方初次盲测落后于一次性全定制 `evolve` 版；复盘易漏记失败跑次 | 定制片视觉升级未及时反哺共享库；台账只报成功版耗时易掩盖试错成本 | 将 `evolve` 有效技法反哺共享配方并以双盲互换种子（`seed=42/88 -> 99`）验证复利反超；台账如实记全 `failedRuns` 与 `unknown` 基线 | `PROJECT-S4-C` vs `PROJECT-S4-C-EVOLVE` 三轮盲审；`effort-ledger.json` |
| BP-039 | S5-T3/T5 | `[-320, 2040]` 裁剪波形触发 `container_overflow`，卡片低透明淡入触发过渡期 `contrast_aa_failure` | HyperFrames 按节点原几何盒测溢出且采样到半透过渡帧对比度 | 动态正弦示波器改由 `[24, 1626]` 内 `gsap` `onUpdate` 驱动相位重绘，块级元素用 `clipPath` 揭示替代低透明起步 | `SCN-optics-waveform` + `OPTICS-FULL v004` + `MIX-CHECK v004` |
| BP-040 | S5-T5 | 仓内新建同名 `candidates/1.1.0` 后，沙箱模拟晋升 `1.1.0` 与同名转正触发 `sync_registry` `DUPLICATE_ID` | `candidates/<v>` 与 `versions/<v>` 共存导致注册表同 ID 冲突 | `promote_style_version` 在同名转正通过历史指纹核验后清理冗余 `cand_dir`，回归沙箱采用孤立升级号（`1.9.0`）并显式覆盖同名清理断言 | `tools/promote.py` + `scripts/min_regression.py` + `tests/test_promote_and_s5.py` |
| BP-041 | S5-T4/T6 | 微调式候选版 `STYLE-002@1.1.0` 在 `seed=77` 匿名盲审中未体现明显优势 | 仅微调字号与入场时长未形成结构级质感跨越 | 坚持 `AT-12/AT-26`“未获认可不得称超越”，维持 `1.0.0` 主基线与 `1.1.0` `candidate` 留档，待有足够差异度演进后再提请转正 | `V100-BASE` vs `V110-CAND` `compare.md` + `ADR-006` |

## 候选经验状态

> 原 `LC-S1-10` 已于 S2-T1 自动化落地，并于 S2-T7 晋升为 `BP-031`；S3 沉淀 `BP-032`–`BP-035`；S4 沉淀 `BP-036`–`BP-038`；S5-T6.2（2026-12-06）经用户验收正式晋升 `BP-039`–`BP-041`；当前无未落地 `LC-*` 候选条目。
