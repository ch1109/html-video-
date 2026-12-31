# F13「剪辑手法与节奏（Editing Techniques & Rhythm）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深电影剪辑指导（Film Editor）、蒙太奇理论研究专家与纪录片/短视频节奏总监的综合视角，独立完成 AI Video Studio 创作灵感库 **F13「剪辑手法与节奏」**（物理库映射：`D01, D02`）的深度专业重构。

当前 F13 基线（`docs/taxonomy-loop/baseline/atlas/13.json`）实测画像：
- `6 大类 / 13 小类 / 5 通用轴（dim1–dim5） / 6 条硬边界 / 50 旧词（W0754–W0772、W0814–W0844）`
- 现有资产：`62` 条挂链关系（`58` 个唯一资产，`demo=50 / near=12`，前缀 `N=59, E=2, S=1`），**0 个零挂链旧词**
- 基线 `field.say`：「把镜头与声音切开、排序并控制长短、停顿与声画先后的剪辑做法」
- 基线关键缺陷清单（必须在 `01_现状诊断.md` 如实反映并在重构中修复）：
  1. **硬边界内部编号泄露（3 处 P0 隐患）**：基线 `boundaries` 中以下 3 处含资产 ID 泄露，重构时**必须彻底清洗**：
     - `boundaries[2].归那边的例子`：`（如 N073、N141）`
     - `boundaries[3].归那边的例子`：`（如 N145 错开一点点）`
     - `boundaries[5].归这边的例子`：`（如 N251）`
  2. **`signs` 严重不足（17/50 旧词未满配）**：`W0755–W0772` 中有 **`17` 条旧词仅 `3` 条 `signs`**（`W0755, W0756, W0758–W0772`），重构时必须全部补满 **4 条**可辨识特征；
  3. **2 组全维度 100% 撞车词条对**：`[W0756,W0757]`、`[W0826,W0842]`；
  4. **`near` 缺 ID 与极度非对称**：基线 `50` 条可解析本域边中 **`38` 条（`76%`）非对称**，另有 `19` 条 `near` 缺少 `id`，须全部补齐 `id`/`name` 并实现双向对称；
  5. **别名不足 & 字段缺失**：旧词 `aliases` 均值仅 **`2.92`**（低于 `≥4.5`），`mediaNeed` 与 `displayMode` 覆盖率均为 **`0/50`**，`related` 全部为空（`0/50`）；
  6. **来源过度集中**：基线 `113` 条来源仅 `9` 个独立域名，Top 3（`en.wikipedia.org=48`、`filmanalysis.yale.edu=24`、`filmsite.org=18`）占比高达 **`79.6%`**（严重超 `<65%` 红线）；
  7. **跨领域移入缺口未承接**：`01.json` 中已标记 `moved -> dest="13"` 的概念 **「档案影像拼贴 / Archival footage collage（Found footage）」** 目前在基线 `13.json` 中尚无专门对应活词条，本次重构必须补建！

### 核心兼容与单测保护锚点
- 必须 100% 保留全部 `50` 个旧词原 `Wxxxx` ID（`W0754–W0772`、`W0814–W0844`）及基线 `62` 条挂链关系；
- **跨库移入承接核查（`tests/test_look_p5_atlas.py:52`）**：`01` 域 `W0282`（档案影像拼贴 / Archival footage collage）已移归 `dest="13"`。新版 F13 **必须新增对应活词条**（如「档案影像拼贴剪辑」/ `Found Footage Collage Editing`），并在 `06_分类边界与关联关系.md` 与 `result.md` 记录承接说明（注意：**公开词条字段严禁泄露 `W0282` 或 `01 域` 等内部 ID！**）；
- **检索兼容保护（`tests/test_look_catalog.py:62`）**：虽然 `test_look_catalog.py` 断言的是 `catalog` 物理库 `D01`（`assert hits("D01", a="声音", b="提前") == ["J 切"]`），但 F13 图谱重构时务必保留 `W0758` 的标准词名 **`"J 切"`** 以及 `plain/aliases` 对「声音提前/声先画后」的精准命中；同理保留 `W0759` 标准词名 `"L 切"`；
- **边界命名保护（`tests/test_look_intake_ft.py:100`）**：保持本域中文规范名「剪辑手法与节奏」，与「转场」硬边界清晰对立（看得见交换过程归 F09，靠切点帧/镜长/声画偏移/变速成立归 F13）。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F13/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/13.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/` 或 `F09/`（仅参考工程契约与 `migrate_fXX.py` 原子写盘范式，**严禁照抄大类/小类/维度名与结构**！）。
- **严禁触碰**：`library/`、`library/atlas/13.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f13.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝通用 `dim1–dim5` 或 F11/F12 套皮，严禁时长/倍速变体凑数！）**：
   - **严禁把「0.5 秒快切」与「1 秒快切」、「2 倍速」与「4 倍速」拆成多个词条凑数！** 帧数、镜长秒数、倍速曲线、淡化毫秒数一律归入 `params` 中文参数表或维度枚举。
   - **建议大类与小类架构**（可按研究结论微调，建议 `7–8` 大类 / `18–21` 小类）：
     - `A` 连续性剪辑与视线覆盖（动作接剪/视线匹配/方向接续/正反打对话切/多机位同步切；景别推进 Cut-In/离题插切 Cutaway/反应镜头/插入镜头/放大跳景别藏剪口 Punch-In/30° 规则切点应用）
     - `B` 声画错切与节拍对位（J 切/L 切/声音桥接/对白抢切叠话/音频剪口微淡化；节拍同步/语音重音卡点/错拍延迟揭示/声画双节奏对位/节奏性静音断层）
     - `C` 匹配硬切、多线并行与分屏（图形匹配/连续动作跨场匹配/声音匹配硬切；交叉剪辑/平行对照/多格分屏同步/跨格动作接力/画中画对比剪辑）
     - `D` 蒙太奇理论与异质拼贴（库里肖夫情绪投射/对比蒙太奇/隐喻联想/理性蒙太奇；爱森斯坦度量-节奏-调性-泛音剪辑法；**档案影像拼贴剪辑 / Found Footage Collage——承接原移入缺口**、拼贴节奏与快闪碎片蒙太奇）
     - `E` 时间塑形、跳切与非线性改写（跳切/定机位跨时硬切/隐形遮挡接缝/时间省略蒙太奇；速度重映射/定格暂停/抽帧延时/重叠重复剪辑/倒放与回环剪辑/闪回闪前剪辑锚点）
     - `F` 镜长曲线与呼吸节奏（等长节拍快切/递进加速/三快一停蓄力/高频闪切；长镜留白/快慢交替/高潮前静拍骤停/多轮紧松波浪）
     - `G` 口播、信息阅读与当代短视频范式（口播去冗/思考留顿/B-Roll 铺底覆盖/呼吸感跳剪；字幕阅读停留/一屏一拍清场/语义分组切屏/冷开场三秒钩子切法/预告片三段节奏剪辑）
   - **建议正交维度体系（6–7 轴，引入沃尔特·默奇《眨眼之间》剪辑六法则视角）**：
     - 首轴（必填 `one=True`，且**须确保 `NMI(first_axis, group) < 0.70`**，建议以 **`murch_priority`「默奇剪辑第一优先级」** 或 **`time_op`「时间改造方式」** 为首轴——例如 `情绪优先 / 推进故事 / 节奏体感 / 视线追踪 / 平面连贯 / 空间连贯`，由于几乎每个大类都跨多种优先级，`NMI` 会天然极低且专业含金量极高！）；
     - `cut_layer`（作用层级：单刀切点 / 双镜连接 / 段落编排 / 声画关系 / 整片呼吸，`one=True`）；
     - `cut_basis`（切点触发依据，`one=False`）；
     - `time_relation`（片中时间相对现实时间的变化，`one=True`）；
     - `av_sync`（声画同步与先后机制，`one=True`）；
     - `tempo_shape`（节奏起伏轮廓，`one=False`）；
     - `format_context`（常见成片场景：剧情叙事/纪录访谈/口播科普/广告MV预告/实验艺术，`one=False`）。
   - **硬边界 ≥9 条**：完整继承基线 `6` 条（转场、摄影与镜头语言、选题、脚本与叙事、动效与运动、音乐与声音、构图与版式；**务必清洗其中 3 处 `Nxxx` 泄露！**），并至少补充 `3` 条（建议：视频包装与栏目、视频类型与整片风格、视觉特效与合成 / 动画艺术与表现形式）。
   - **首轴低耦合 & 区分度红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车（彻底消除基线 2 组撞车！）；任意非通用枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **新词 ID 起始编号**：新词 ID 严格从 **`W1976`** 起连续递增，零重号、零跳号；100% 保留全部 `50` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~88–106` 活词条**（保留 50 旧词 + 约 38–56 新词，宁精勿凑）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"` 键！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F13-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，**严禁使用 `knobs` 或英文子键**）。
   - **质量满配红线**：全部旧词与新词 **`signs` 满配 4 条**（务必补满基线 `17` 条仅 3 条 `signs` 的旧词！）；**`aliases` 均值 `≥4.5` 个/词**（从基线 `2.92` 大幅提厚）；**`mediaNeed` 100% 覆盖全部旧+新词**（直接写同素材不同切点/声画偏移/镜长对照样片规格，**禁加 `待补：` 前缀、禁含任何内部编号**）；升级旧词时逐条核验 **`say` 与 `params`、`dimValues` 零自相矛盾**。
   - **防错位与双向对称铁律**：每条本域 `near` 显式写 `"id"` 和 `"name"`（跨领域 `near` 统一标 `"cross": true`）；在 `migrate_f13.py` 中强制校验 `near.id↔name` 100% 一致与**全量本域 `near` 100% 双向对称**。
   - **零泄露与简体中文铁律**：`LEAK_RE` 递归扫描全部公开字段（含 `boundaries`！），**必洗净基线 `boundaries[2,3,5]` 遗留的 3 处 `Nxxx` 泄露**；严禁出现 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?`、`Wxxxx`/`Nxxx`/`Exxx`/`Sxxx`/`Fxx`、`待补`、`注：`、`TODO`/`FIXME`/`TBD`；严禁日文异体字与错别字（`圧/図/気/説/関/応/変/実/広/扣出`）；新词 `name` 严禁末尾冗余英文括号。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且精准对题；**零根首页、零 404/虚构 URL、零未使用 `SRC` 键**；**`SRC` Top 3 主机占比严格 `< 65%`**（基线 `79.6%` 必须压降！）；**严防 403 滥挂与标题脑补**（优先开放可直访的权威文档：Adobe Premiere Pro / DaVinci Resolve / Final Cut Pro 官方剪辑手册、Kdenlive / Blender / Audacity 文档、Yale Film Analysis、Columbia Film Language Glossary、No Film School / StudioBinder 具体文章、Wikipedia 精准条目、BFI / Criterion / 沃尔特·默奇访谈等）。
   - **安全迁移脚本 `migrate_f13.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`；`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；`past.json` 严格写入顶层词条 ID **`past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`/`mediaNeed`；输出 `08_旧分类迁移映射.csv`；检测线上 `13.json` `v>=2` 默认拒绝覆写并返回 **`RC=2`**。
   - **文档机生同步与全量 NMI 矩阵**：
     - `01_现状诊断.md` 如实反映基线 `6/13/5/6/50`、`62` 挂链/`58` 资产、3 处边界泄露、17 条旧词缺 `signs`、2 组撞车、Top 3 主机 `79.6%` 与档案影像拼贴承接缺口；
     - `02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 必须由 Python 脚本直接从 `migrate_f13.build_new_f13()` 与 `SRC` 机生同步，严禁手写脱节；
     - `05_维度与筛选字段.md` **必须披露全量 NMI 矩阵**（全部维度 × 大类，以及全部维度 × 维度两两 NMI 矩阵与枚举分布）；
     - `07_真实案例验证.md` **≥20 个真实知名电影/纪录片/MV/广告剪辑案例**（含 **≥8 个 `[H]` 独立留出样本**），片名、年份、导演、剪辑师与切点/蒙太奇事实必须真实可查、**零史实错配**（尤其注意经典蒙太奇与新浪潮作品的准确片名与剪辑师署名！）。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F13/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f13_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f13.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F13/migrate_f13.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 13`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、全量 NMI 摘要、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单（含档案影像拼贴承接说明）及待核实项，**最后一行严格写 `DONE`**。
