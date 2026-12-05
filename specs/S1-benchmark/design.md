# S1 标杆风格研究 — 技术设计（design.md）

> 状态：**已确认（2026-12-05）**｜对应 `requirements.md` R1–R8

## 1. 流程总览

```text
inbox/ 参考片
  └─▶ ref_import ─▶ references/REF-001/source.json（sha256、规格、授权 study-only、非原作元素）
        └─▶ ref_analyze（本地；HyperFrames measure 在断网沙箱中运行）
              ├─ shots.json      镜头表（measure cuts，按 ≤60 s 分段）
              ├─ keyframes/      每镜中点帧 + 总览图
              ├─ process/        事件与转场附近的连续过程帧（measure events / frames）
              ├─ transcript.json 本地转写（整句 + 时间码）
              ├─ audio.json      响度、静默、语音与非语音分布、触发点
              └─ measures/       代表段的 curve / ink / look 测量
        └─▶ motion.md（模型撰写：12 节 + GEN-xxx，引用上面的证据路径）
              └─▶ 候选 styles/STYLE-001/candidates/0.1.0/{design.md, tokens.json → tokens.css}
                    └─▶ projects/PROJECT-S1-REPRO/（3 段复刻，共用候选 tokens）
                          └─▶ S0 门禁链：lint → hf_check → render → check_output → 联系表
                                └─▶ compare_repro：并排视频、成对联系表、事件偏差、缓动、色调
                                      └─▶ review_packet（扩展）→ 独立 Reviewer → 用户验收
```

**分工原则**（AGENTS「确定性工作交给代码」）：抽帧、测量、对照、门禁由脚本完成；观察解读、基因归纳、复刻导演、取舍判断由模型完成，所有结论都引用证据路径。

## 2. 目录增量（只建用到的）

```text
references/REF-001/
  source.json            # 元数据与授权；原片放 source/（*.mp4 已被 .gitignore 忽略）
  source/ref.mp4         # 从 inbox 移入，仓库内只存一份
  analysis/              # shots.json、transcript.json、audio.json、measures/*.json
  keyframes/             # 镜头中点帧、overview.png（入 git，帧为缩略尺寸）
  process/               # 代表段的连续过程帧（入 git，缩略尺寸）
  motion.md
  reproduction/          # 对照说明 compare-*.md；并排视频只留本地（*.mp4 忽略）
styles/STYLE-001/
  candidates/0.1.0/      # design.md、tokens.json、tokens.css（编译产物）
projects/PROJECT-S1-REPRO/
  （与 S0 项目结构相同；3 段复刻对应同一 composition 里的 3 个 Scene，或 3 个子 composition，见 §5）
tools/
  ref_import.py  ref_analyze.py  compare_repro.py   # 新增
  review_packet.py                                  # 扩展：复刻对照模式
  schemas/tokens.schema.json                        # 扩展
```

**帧的版权处理**：仓库里的关键帧和过程帧只用于本地研究；缩到宽 270 px 入库，便于追溯。不对外发布，`source.json` 中写明。如果你不希望任何原片画面进 git，可以改为全部忽略，只在本机保留。

## 3. 新工具设计（TDD，沿用 `_contract` 统一返回契约）

### 3.1 `ref_import.py --src inbox/x.mp4 --id REF-001 [--note …]`
- 计算 sha256，跑 ffprobe，复用 `check_output` 的完整解码与音轨探测，写 `source.json`。
- 原片**移动**（而非复制）到 `source/ref.mp4`。目标已存在且 sha256 相同时视为幂等；不同则拒绝。
- 非原作元素：调用 `measure ink`/`look` 不现实，改为由模型看总览图后在 `source.json.nonOriginal[]` 手工登记区域（例如右上角频道角标），供复刻和 lint 排除。

### 3.2 `ref_analyze.py --ref references/REF-001 [--only shots,keyframes,…] [--range a,b]`
| 子步骤 | 实现 | 产物 |
|---|---|---|
| shots | `_hf.run(["measure","cuts",…])`（沙箱）；超过 60 s 按 cut 分段调用后合并 | `analysis/shots.json`（秒与帧，fps=23） |
| keyframes | ffmpeg 抽每镜中点；拼 overview | `keyframes/*.png` |
| events | `measure events --map`（沙箱），只对选定区间 | `analysis/events-<range>.json` |
| process | `measure frames --events` 或 ffmpeg 连续帧（每个事件前后各 N 帧） | `process/<range>/*.png` |
| transcript | `align_audio` 的 hf-transcribe 引擎（whisper.cpp，沙箱）+ 繁转简；只取整句时间码 | `analysis/transcript.json` |
| audio | ffmpeg ebur128、silencedetect；`measure`/`audio` 的本地子命令（沙箱）做触发点；**不用 describe** | `analysis/audio.json` |
| measures | `measure curve / ink / look`（沙箱）对代表段 | `analysis/measures/*.json` |

所有子步骤可单独重跑并带缓存（输入 sha256 加参数作为键），避免对 6 分钟原片重复计算。

### 3.3 `compare_repro.py --ref-range a,b --repro exports/vNNN.mp4 --out reproduction/<seg>/`
- **对齐方式**：按段内相对时间线性缩放（复刻时长 ÷ 原段时长），把原段重采样到复刻的 fps 和时长（只用于对照）。
- **并排视频**：原段缩放到与复刻同高，左原右复刻，底部标相对时码。只留本地。
- **成对联系表**：在同一组相对时刻（按两边的事件合并去重）各取一帧并成对拼图。
- **事件偏差**：两边各跑 `measure events`，按顺序配对，输出时刻差（帧）。配对不上的列出来，不硬配。
- **缓动对照**：对指定元素区域各跑 `measure curve`，比较时长、过冲和最接近的缓动名。
- **色调对照**：`measure look` 的对比模式（原生支持与另一视频比较）。
- 输出 `compare.json` 和 `compare.md`（表格与结论占位，结论由模型和 Reviewer 填写，标 better / equivalent / worse / unverified）。
- HyperFrames `diff`（按项目给原片打分）在本阶段先做**能力实测**：确认它能在断网沙箱里运行、不需要登录，才纳入；否则记入 ADR-002，不依赖它。

## 4. tokens schema 扩展（向后兼容 S0）

新增可选节；S0 的 tokens 不加这些节也必须继续通过校验：

| 节 | 内容 | 来源 |
|---|---|---|
| `background` | 底色、渐变或纹理策略、颗粒强度、允许的变体 | `measure look` 加取色 |
| `elements` | 标签框（底色、字色、内边距、圆角）、色块偏移（方向和距离）、描边线宽、网点纹理、图片处理（灰度、对比度） | 帧测量 + `measure ink` |
| `layout` | 网格列、主体区、字幕带、底部静物带 | 关键帧测量 |
| `rules` | L1 红线候选：禁用色、角标保护区；`locked: false` 表示候选，只有用户确认才转为 true | 用户确认 |
| `audio`（可选） | 目标响度、旁白与 BGM 关系 | `audio.json`（BGM 情绪标 unknown） |

- 每个值旁边用 `evidence`（GEN ID 或测量文件）注释。JSON 不支持注释，所以并行写 `tokens.evidence.json`，按 JSON 路径映射到证据，由 lint 检查覆盖率。
- `compile_tokens` 扩展：新节编译成 CSS 变量；lint 的色板规则把 `elements`、`background` 中的颜色并入允许集合。

## 5. 复刻选段（暂定，全片解析后最终确认）

| 段 | 原片区间 | 覆盖 | 为什么选它 |
|---|---|---|---|
| A 开场人物登场 | 0:00–0:21（shot 0，21 s 无硬切） | 关键排版：灰度人物衬偏移蓝块、黑底姓名标签、字幕位、底部静物带、角标避让 | 全片复用最多的版式（总览中至少 8 次人物卡） |
| B 隐喻物件与标签 | 0:21–0:34（shot 1，13 s） | 核心动效：物件入场、标签弹出、强调色填充（沙漏中的蓝） | 「银灰物件 + 一个蓝色关键点」的隐喻手法 |
| C 组织图谱连续 Scene | 3:22–3:46（shot 27，24 s）或 4:07–4:30（shot 32，23 s），解析后二选一 | 连续 Scene：蓝色分支流线生长、节点标签、镜头推移，跨镜头共享元素 | 最有辨识度的动态段落，也是最难的一段（PRD 要求不只复刻容易的） |

- 三段合计约 58 s，渲染为 1080×1920。帧率先用 30 fps（项目统一坐标）；对照时按时间重采样。要不要把风格的交付帧率定为 23 或 24，在 ADR-002 依据实测决定。
- 每段复刻都是独立项目内的一个 Scene，共用候选 tokens；三段分别渲染、分别对照，便于局部迭代（AT-08 雏形）。

## 6. 替代素材策略（R4.3）

| 原片元素 | 替代方式（默认，本地生成） | 已知差距 |
|---|---|---|
| 灰度抠像真人 | SVG 程序绘制的中性半身剪影，加灰度渐变和网点 | 没有真实摄影质感，是最大缺口 |
| 银灰质感物件（沙漏、奖杯、水龙头等） | SVG 加 CSS 渐变模拟金属高光；形状为简化原创造型 | 立体感和材质弱于原片 |
| 底部桌面静物 | 少量 SVG 简化静物 | 同上 |
| 背景纹理 | 程序生成冷灰底 + 细颗粒（沿用 S0 的 ffmpeg 纹理方法） | 预期接近 |
| 组织图谱流线 | SVG 路径 + GSAP 描边动画（原创实现，不追帧） | 预期可接近，这是验证重点 |

如果你提供有授权的人物或物件素材，就替换对应项，`assets.json` 登记授权。不调用 Pexels、生图或生视频。

## 7. 复核包扩展（R6）

`review_packet.py --mode repro`：在 S0 复核包的基础上，增加原段过程帧（缩略）、复刻过程帧、成对联系表、`compare.json`、候选 `design.md` 和 `tokens.json`、`motion.md` 中相关的 GEN 摘要。Reviewer 只读这个目录和复刻 MP4（原片不交给它，避免它去读其他内容）。覆盖说明写明：运动只按离散帧和测量值评估，声音只看包络。

## 8. 测试策略

- 纯函数（分段合并、相对时刻对齐、事件配对、证据覆盖率、schema 兼容）全部单测。
- 媒体相关测试用 ffmpeg lavfi 现场合成的小视频，不使用参考片，测试数据里不出现原片内容。
- `_hf` 的沙箱和白名单已有单测；新增「沙箱内 `measure` 可运行」的集成测试（macOS 才跑）。

## 9. 风险与回退

| 风险 | 应对 |
|---|---|
| 替代素材拉低复刻质感，影响你对样片的判断 | 对照材料把「素材差距」和「版式/动效差距」分开标注；版式和动效是本阶段的验证对象 |
| 6 分钟原片解析耗时 | 分段加缓存；深度测量只做 3 个代表段 |
| `measure` 部分子命令在沙箱里需要浏览器而崩溃 | 实测后回退到 ffmpeg 实现，并记入 ADR-002 |
| 转写错误 | 只用于逐镜台词和复刻口播文本；复刻文本可人工修正，并记录差异 |
| 23 fps 原片与 30 fps 复刻对照失真 | 对照全部按秒对齐，帧差只作参考；必要时用原片帧率渲染一版对照 |
| 模型误判你的偏好 | 偏好依据默认 inferred；spec 评审时请你说明最喜欢的部分 |
