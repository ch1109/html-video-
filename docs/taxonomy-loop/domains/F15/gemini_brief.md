# F15「视频类型与整片风格（Video Formats & Holistic Film Styles）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深影视内容总策划、纪录片与非虚构影像研究专家、视频类型学导演的综合视角，独立完成 AI Video Studio 创作灵感库 **F15「视频类型与整片风格」**（物理库映射：`X01`）的深度专业重构。

当前 F15 基线（`docs/taxonomy-loop/baseline/atlas/15.json`）实测画像：
- `5 大类 / 16 小类 / 5 通用轴（dim1–dim5） / 11 条硬边界 / 52 旧词（W1148–W1166、W1187–W1219）`
- 现有资产：`59` 条挂链关系（`55` 个唯一资产，`demo=54 / near=5`，前缀 `N=42, S=17`），**0 个零挂链旧词**
- 基线 `field.say`：「决定整条片子从头到尾遵循的节目形态与视听统一规则的做法」
- 基线关键缺陷清单（必须在 `01_现状诊断.md` 如实反映并在重构中修复）：
  1. **硬边界与词条海量内部编号泄露（36 + 3 处 P0 隐患）**：
     - 边界泄露 `36` 处：分布在 `boundaries[3]`（视频包装与栏目，6 处）、`boundaries[5]`（平面设计与视觉传达，3 处）、`boundaries[7]`（字体与文字，1 处）、`boundaries[8]`（色彩与材质，9 处）、`boundaries[9]`（视觉特效与合成，12 处）、`boundaries[10]`（灯光、影调与调色，5 处）；
     - 词条 `.when` 泄露 `3` 处：`W1208.when` 含 `N244/S004`、`W1211.when` 含 `S099`；
     - 全部必须彻底清洗！
  2. **`signs` 严重不足（19/52 旧词未满配）**：`W1148–W1166` 共 **`19` 条旧词仅 `3` 条 `signs`**，重构时必须全部补满 **4 条**可辨识特征；
  3. **5 组全维度 100% 撞车词条对**：`[W1148,W1149,W1187]`、`[W1150,W1192]`、`[W1156,W1191]`、`[W1157,W1206]`、`[W1161,W1215]`；
  4. **`near` 缺 ID、跨领域混入与高度非对称**：基线 `58` 条可解析本域边中 **`36` 条（`62%`）非对称**，另有 `27` 条 `near` 缺少 `id`，含 `1` 条未标 `cross` 的跨领域 `near`（`W1190` → `动态排名赛道榜（包装域）`）；
  5. **别名薄弱 & 字段缺口**：旧词 `aliases` 均值仅 **`2.37`**（远低于 `≥4.5`），`mediaNeed` 与 `displayMode` 覆盖率均为 **`0/52`**，`related` 全部为空（`0/52`）；
  6. **来源贴线风险**：基线 `105` 条来源共 `19` 个独立域名，Top 3（`en.wikipedia.org=50`, `filmsite.org=12`, `filmanalysis.yale.edu=6`）占比 **`64.8%`**（极其贴近 `<65%` 红线，重构须大幅多样化压至 `<55%`！）；
  7. *基线结构参考*：`dim1` NMI 为 `0.493`（良好），但 `dim2` NMI 已达 `0.626`，`dim4=中密度图文并进` 占 `46%`。

### 核心兼容与单测保护锚点（极高优先级！）
- 必须 100% 保留全部 `52` 个旧词原 `Wxxxx` ID（`W1148–W1166`、`W1187–W1219`）及基线 `59` 条挂链关系；
- **强制单测硬锚点 #1（`tests/test_look_p5_t08_zero.py:50-55`）**：
  ```python
  def test_f15_all_sixteen_subcategories_covered() -> None:
      f15 = atlas.load(ROOT, "15")
      subs = {s["id"] for s in f15["subs"]}
      assert len(subs) == 16
      own_terms = {t["id"]: t["sub"] for t in f15["terms"] if t.get("state") == "own"}
      covered = {own_terms[x["term"]] for x in atlas.links(ROOT) if x["term"] in own_terms}
      assert covered == subs, f"F15 仍缺小类: {sorted(subs - covered)}"
  ```
  - **架构决策硬锁定**：**必须严格保留基线 `16` 个小类（`A01–A03, B01–B03, C01–C03, D01–D04, E01–E03`，`len(subs) == 16` 绝对不增不减！）**，且**全部 16 个小类必须各自保留至少 1 条基线已挂链旧词**，确保 `tests/test_look_p5_t08_zero.py` 原生 100% 全绿！每小类建议 `5–7` 词，总计 `~88–104` 活词条；
- **领域名硬锚点**：`field.name` 必须严格保留基线 **`"视频类型与整片风格"`**；
- **强制单测硬锚点 #2（`tests/test_look_p5_atlas.py:100`）**：`"S139": ("W1207", "15", "near")` —— `W1207`（四季循环延时纪实）必须保持 `field="15"`、`state="own"`、`sourceKey` 非空且保留 `S139` 的 `near` 挂链；
- **跨库移入承接核查（`tests/test_look_p5_atlas.py:53`）**：`01` 域 `W0333`（纪实摄影 / Documentary photography）已标记 `moved -> dest="15"`。新版 F15 须核对纪实类词条群（或新增对应活词条）明确承接该上位概念，并在 `06_分类边界与关联关系.md` 与 `result.md` 注明（注意：**公开词条字段严禁出现 `W0333` 或 `01 域` 等内部 ID！**）。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F15/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/15.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/` 或 `F09/`（仅参考工程契约与 `migrate_fXX.py` 原子写盘范式，**严禁照抄大类/小类/维度名与结构**！）。
- **严禁触碰**：`library/`、`library/atlas/15.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f15.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝通用 `dim1–dim5` 或套皮，严禁把平台名/题材话题当视频类型！）**：
   - **严禁把「美食类/科技类/宠物类/旅游类」或「抖音风/B站风/小红书风」当作独立视频类型词条凑数！** 决定 F15 分类的必须是**整片的视听组织范式、叙事/论证契约、媒介构成与统一美学规则**（例如 Bill Nichols 纪录片六模式、Screenlife、Video Essay、Explainer、Mockumentary、City Symphony、Music Video 范式、Slow Cinema、Found-Footage 等）。
   - **严禁把「1 分钟短版」与「10 分钟长版」拆成两个词条凑数！** 时长范围、画幅比例、镜头均长、旁白语速一律归入 `params`。
   - **建议大类与 16 小类优化框架**（兼容 `test_look_p5_t08_zero.py` `len(subs)==16` 原生全绿；可微调小类名称/副标题使承诺与扩充词条匹配，并确保 16/16 小类均有已挂链旧词覆盖！）：
     - `A` 解说、数据与动态杂志（`A01` 证据型动态杂志、`A02` 数据新闻与图表解说、`A03` 动态图解与机制解说）
     - `B` 纪实、调查与影像随笔（`B01` 观察与参与纪实——承接纪实模式并增补参与式/反思式/纪实肖像、`B02` 档案调查与重建纪实、`B03` 影像随笔与诗意纪录片）
     - `C` 屏幕、拼贴与空间叙事（`C01` 桌面与屏幕叙事、`C02` 动态拼贴与发现影像、`C03` 空间轴线与滚动长卷）
     - `D` 母题短片、海报宣言与绘本（`D01` 母题贯穿与视觉诗短片、`D02` 动态排版、MV 与海报短片、`D03` 悬念预告与概念造势片、`D04` 绘本、纸本与非写实寓言叙事）
     - `E` 演播、短剧与实操评测（`E01` 访谈播客与圆桌演播、`E02` 情景短剧与伪纪录喜剧、`E03` 实操演示、跟练、评测与生活流任务片）
     - *可按研究需要扩充的核心经典与当代范式词条（约 `36–52` 条）*：参与式纪录片（Participatory）、诗意纪录片（Poetic）、反思式纪录片（Reflexive）、解释型纪录片（Expository / Voice-of-God）、真实电影（Cinéma Vérité）、视觉民族志短片、历史地图沙盘战争/地缘解说、第一人称 Vlog 生活流、深度拆解/拆机评测、盲测对照挑战片、概念演出型音乐录影带（Performance/Narrative/Concept MV）、品牌形象宣言片（Brand Manifesto）、公益广告短片（PSA）、工业/科学原理解析片、实验结构主义电影（Structural Film）、无声默片视觉喜剧、音频播客可视化视频、长镜头一镜到底叙事短片、新闻调查深度特稿（Visual Investigation）等。
   - **建议正交维度体系（6–7 轴，彻底告别通用 `dim1–dim5`）**：
     - 首轴（必填 `one=True`，且**须确保 `NMI(first_axis, group) < 0.70`**，建议以 **`epistemic_stance`「真实性与表达契约」** 为首轴：`客观记录与观察 / 证据调查与论证 / 机制拆解与教学 / 主观随笔与诗化 / 虚构演绎与戏剧 / 造势宣言与美学实验`，跨越多大类、NMI 天然 `<0.60`！）；
     - `unified_rule`（整片视听统一锚点，`one=False`）；
     - `progression_arc`（整片时间与段落推进逻辑，`one=True`）；
     - `narrator_mode`（叙述者露面与视点，`one=True`）；
     - `media_mix`（主导素材构成：实拍现场 / 历史档案 / 录屏界面 / 图表与矢量 / 绘本拼贴 / 演播室多机，`one=False`）；
     - `info_density`（信息负荷与呼吸节奏，`one=True`）；
     - `viewing_context`（典型观看场景与画幅，`one=False`）。
   - **硬边界 ≥11 条**：完整继承基线全部 **`11`** 条硬边界（选题、脚本与叙事、剪辑手法与节奏、动效与运动、视频包装与栏目、动画艺术与表现形式、平面设计与视觉传达、摄影与镜头语言、字体与文字、色彩与材质、视觉特效与合成、灯光、影调与调色；**务必洗净全部 36 处内部编号泄露！**），可按需补第 12 条（音乐与声音）。
   - **首轴低耦合 & 区分度红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车（彻底消除基线 5 组撞车！）；任意非通用枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **UI 4 字短轴名硬规范（沿用 F14 标杆）**：推荐采用 **6 个专属正交轴**，**每个轴中文 `name` 严格控制在 `4` 字以内**（如 `表达契约 / 统一锚点 / 推进逻辑 / 叙述视点 / 媒介构成 / 观看场景`），确保 `1440px` 宽下右侧「分类 5/16」完整露出零裁切！
   - **`displayMode` 中文可读硬规范（避坑 `F14-P2-01`）**：全部 52 旧词与全部新增词条的 `displayMode` **必须写中文可读展示形态**（如「30 秒实拍与档案穿插对照样片」），**严禁出现 `video_demo` 等英文枚举值**！
   - **新词 ID 起始编号**：新词 ID 严格从 **`W2058`** 起连续递增，零重号、零跳号；100% 保留全部 `52` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~88–104` 活词条**（保留 52 旧词 + 约 36–52 新词，宁精勿凑）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"` 键！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F15-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，**严禁使用 `knobs` 或英文子键**）。
   - **质量满配红线**：全部旧词与新词 **`signs` 满配 4 条**（务必补满 `W1148–W1166` 共 `19` 条旧词！）；**`aliases` 均值 `≥4.5` 个/词**（重点补厚旧词基线 `2.37`）；**`mediaNeed` 100% 覆盖全部旧+新词**（直接写 15–60 秒整片节奏样本与分镜骨架卡规格，**禁加 `待补：` 前缀、禁含任何内部编号**）；升级旧词时逐条核验 **`say` 与 `params`、`dimValues` 零自相矛盾**。
   - **防错位与双向对称铁律**：每条本域 `near` 显式写 `"id"` 和 `"name"`（跨领域 `near` 如 `W1190 -> 动态排名赛道榜` 统一标 `"cross": true`）；在 `migrate_f15.py` 中强制校验 `near.id↔name` 100% 一致与**全量本域 `near` 100% 双向对称**。
   - **零泄露与简体中文铁律**：`LEAK_RE` 递归扫描全部公开字段（含 `boundaries`！），**必洗净基线 `36` 处边界泄露与 `W1208/W1211` `when` 泄露**；严禁出现 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?`、`Wxxxx`/`Nxxx`/`Sxxx`/`Fxx`、`待补`、`注：`、`TODO`/`FIXME`/`TBD`；严禁日文异体字与错别字（`圧/図/気/説/関/応/変/実/広/扣出`）；新词 `name` 严禁末尾冗余英文括号。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且精准对题，**全量新词平均来源数 `≥ 2.5`**（响应横向审计 #4 建议）；**零根首页、零 404/虚构 URL、零未使用 `SRC` 键**；**`SRC` Top 3 主机占比严格 `< 65%`（强烈建议压至 `<50%`！Wikipedia `≤ 15%`！）**；**严防 403 滥挂与标题脑补**（优先开放可直访的权威文档与电影档案机构：BFI、Criterion、IDA / Documentary.org、Nieman Storyboard、Tate、Yale Film Analysis、Columbia Film Language Glossary、No Film School / StudioBinder、Wikipedia 精准条目、NYT Visual Investigations 方法论、Bill Nichols 学术引用页等）。
   - **安全迁移脚本 `migrate_f15.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`；`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；写盘顺序严格 **`past.json` → `15.json` → `tmp + os.replace` 输出 `08_旧分类迁移映射.csv`**；`past.json` 严格写入顶层词条 ID **`past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`/`mediaNeed`；校验 `aliases` 零重复自身 `en` 项、高频俗称无抢排、`08` 备注 `Wxxxx（词名）` 与真名 100% 一致；至少补充 `4–6` 条 `cross: true` 跨领域近邻（含 `W1190` 跨包装）；检测线上 `15.json` `v>=2` 默认拒绝覆写并返回 **`RC=2`**。
   - **文档机生同步与全量双口径 NMI 矩阵**：
     - `01_现状诊断.md` 如实反映基线 `5/16/5/11/52`（`dim1–dim5` 为 **5 条领域初版轴**）、`59` 挂链/`55` 资产、36+3 处泄露、19 条旧词缺 `signs`、5 组撞车与 Top 3 主机 `64.8%`；
     - `02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`08_旧分类迁移映射.csv` 必须由 Python 脚本直接从 `migrate_f15.build_new_f15()` 与 `SRC` 机生同步；`02` 须如实记录精确原标题与 HTTP 状态；
     - `05_维度与筛选字段.md` **必须披露完整 8×8 双口径（`算术平均 / 几何平均`）NMI 矩阵**（6 轴 + `GROUP` + `SUB`）与全部枚举分布；
     - `07_真实案例验证.md` **≥20 个真实知名纪录片/电影/视频论文/Screenlife/MV/品牌短片案例**（含 **≥8 个 `[H]` 独立具名留出样本**），片名、年份、导演与类型特征必须真实可查、**零史实错配**、全部加粗词条名与 `build_new_f15()` 零漂移。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F15/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f15_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f15.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F15/migrate_f15.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 15`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布（**明确核对 `len(subs)==16` 与挂链小类覆盖！**）、全量 NMI 摘要、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单（含 `W1207` 保护与 `纪实摄影` 承接核对）及待核实项，**最后一行严格写 `DONE`**。
