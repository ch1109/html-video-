# F17「音乐与声音设计（Music & Sound Design）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深影视声音总监（Supervising Sound Editor）、拟音与声音设计师（Foley & Sound Designer）、配乐指导及播客/视频混音师的综合视角，独立完成 AI Video Studio 创作灵感库 **F17「音乐与声音设计」**（物理库映射：`A01, A02, A03, A04`）的深度专业重构。

当前 F17 基线（`docs/taxonomy-loop/baseline/atlas/17.json`）实测画像：
- `5 大类 / 14 小类 / 5 通用轴（dim1–dim5） / 7 条硬边界 / 64 旧词（W1167–W1186、W1220–W1263）`
- 现有资产：`69` 条挂链关系（`66` 个唯一资产，`demo=64 / near=5`，全部前缀 `N=69`），**0 个零挂链旧词**
- 基线 `field.say`：「为视频选择、设计与处理配乐、音效、环境声、人声表演及混音修复的做法」
- 基线关键缺陷清单（必须在 `01_现状诊断.md` 如实反映并在重构中修复）：
  1. **全库最极端首轴耦合（`NMI=1.000`！）**：基线 `NMI(dim1, group) = 1.000`（`dim1 声音类别` 与大类 `A–E` 100% 一一等价，完全丧失正交筛选意义！），且 `NMI(dim2, group) = 0.725` 亦超 `<0.70` 硬红线；
  2. **`signs` 缺口（18/64 旧词未满配）**：`W1168, W1169, W1170, W1171, W1172, W1174, W1175, W1176, W1177, W1178, W1179, W1180, W1181, W1182, W1183, W1184, W1185, W1186` 共 **`18` 条旧词仅 `3` 条 `signs`**，必须全部补满 **4 条**具体可听特征；
  3. **5 组全维度 100% 撞车词条对**：`[W1169,W1224,W1225]`、`[W1171,W1227]`、`[W1175,W1240]`、`[W1185,W1258]`、`[W1186,W1263]`；
  4. **`near` 缺 ID 与极度非对称**：基线 `63` 条可解析本域边中 **`49` 条（`78%`）非对称**，另有 `20` 条 `near` 缺少 `id`，且 `W1173`（多普勒掠过声）有 `1` 条未匹配名称 `冲击强调音`（应指向真实本域词条如 `W1235 低频冲击落点`）；
  5. **别名偏薄 & 字段缺口**：旧词 `aliases` 均值仅 **`2.98`**（低于 `≥4.5`），`mediaNeed` 与 `displayMode` 覆盖率均为 **`0/64`**，`related` 全部为空（`0/64`）；
  6. *基线优势保留*：零内部编号泄露，无 `<3` 词薄小类，Top 3 主机占比 `58.2%`（`16` 域名，`en.wikipedia.org=59`, `filmsound.org=12`, `dolmetsch.com=11`）**已在 `<65%` 线内，扩词时须继续压降并保持 `<65%`！**

### 核心兼容与单测保护锚点
- **领域名硬锚点**：`field.name` 必须严格保留基线 **`"音乐与声音"`**（严禁改为「音乐与声音设计」）；
- 必须 100% 保留全部 `64` 个旧词原 `Wxxxx` ID（`W1167–W1186`、`W1220–W1263`）及基线 `69` 条挂链关系；
- **关联检索保护（`tests/test_look_catalog.py:63`）**：该单测断言物理库 `A04`（`assert hits("A04", a="相位") == ["单声道兼容"]`），F17 图谱重构时务必在 `W1186`（单声道相位兼容）的 `aliases` 中同时精确补入 **`"相位"`** 与 **`"单声道兼容"`**；
- 注：`tests/test_look_intake_ft.py` 与 `tests/test_look_phase3.py` 中的 `A01`/`A02`/`A01-1` 为临时 mock 测试数据，**非 `17.json` 硬编码断言**。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F17/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/17.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/` 或 `F09/`（仅参考工程契约与 `migrate_fXX.py` 原子写盘范式，**严禁照抄大类/小类/维度名与结构**！）。
- **严禁触碰**：`library/`、`library/atlas/17.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f17.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝通用 `dim1–dim5` 与 `NMI=1.000`，严禁把曲风歌单或插件名凑词！）**：
   - **严禁把商用音频插件/软件名（如 `FabFilter`、`iZotope RX`、`Serum`、`Pro Tools`、`Audition`）或单纯曲风标签列表（流行/摇滚/爵士/古风/电音逐一罗列）当成声音设计方法词条凑数！** BPM 速度、分贝 dB、响度 LUFS 目标值、EQ 频段 Hz、混响衰减秒数、侧链释放 ms 一律归入 `params` 中文参数表。
   - **建议大类与小类架构**（可按研究结论微调，建议 `7–8` 大类 / `19–22` 小类）：
     - `A` 配乐功能、铺底与律动织体（铺底与氛围配乐、律动与节拍配乐、情绪与叙事配乐：含主导动机 Leitmotif、音画同步点奏 Mickey-Mousing、张力休止与尾奏落版）
     - `B` 动作拟音与声音设计（动作拟音与接触声、转场与强调音效、合成器与超现实音效设计：如 Sub Drop/颗粒合成氛围/时间拉伸异化音效、界面与品牌提示声）
     - `C` 环境声景与空间听觉（环境底声与声桥、分层声景与远近透视、主观与叙事内/外声源设计：Diegetic / Non-diegetic / Trans-diegetic 跨界声源、声学遮挡）
     - `D` 旁白、对白表演与声音叙事（叙事与讲解语气、重音停顿与情绪递进、多人接话与角色声线区分、后期配音 ADR 与群杂 Walla 补录）
     - `E` 音频修复、降噪与清晰度重建（稳态底噪/风噪/喷麦/咔嗒/口水音修复、去混响收干与同场底噪补缝、失真削波修复与人声分离提取）
     - `F` 混音动态、频率雕刻与空间混响（对白闪避与侧链压限、齿音控制与动态压缩、EQ 频率避让与多段音色匹配、卷积/算法混响与延迟塑形）
     - `G` 同步校准、立体声像与响度母带（画音唇形同步、双麦相位时间对齐、单声道相位兼容、综合响度 LUFS 与真峰值达标、全景声/双耳空间音频定位 Ambisonics/Binaural）
   - **建议正交维度体系（6–7 轴，彻底消灭 `NMI=1.000` 与 `0.725`！）**：
     - 首轴（必填 `one=True`，且**须确保 `NMI(first_axis, group) < 0.70`**，建议以 **`envelope_profile`「时间包络与持续走势」** 为首轴：`瞬态点状爆发 / 渐强推升或渐弱收束 / 稳态连续铺底 / 分段律动起伏 / 动态响应与全局校准`，音乐/音效/环境/人声/混音五大域全都能跨不同包络，NMI 稳压 `<0.45`！）；
     - `diegetic_mode`（叙事声源位置：画面内发声 Diegetic / 画外配乐旁白 Non-diegetic / 声画跨界过渡 / 纯工程处理，`one=True`）；
     - `freq_focus`（核心听觉频段焦点，`one=False`）；
     - `sync_relation`（与画面/剪辑的耦合关系，`one=True`）；
     - `sound_role`（核心听觉职能，`one=False`，控制多值分布避免 `NMI > 0.70`）；
     - `production_stage`（制作环节：前期配乐与录制 / 后期拟音与声设 / 对白编辑与修复 / 混音与母带交付，`one=True`）；
     - `delivery_context`（典型视频与播放终端语境，`one=False`）。
   - **硬边界 ≥10 条**：完整继承基线 `7` 条（剪辑手法与节奏、转场、视频包装与栏目、选题、脚本与叙事、动效与运动、程序化视频与创意编程、视频类型与整片风格），并至少补充 `3` 条（建议：视觉特效与合成、摄影与镜头语言、动画艺术与表现形式）。
   - **首轴低耦合 & 区分度红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车（彻底消除基线 5 组撞车！）；任意非通用枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **UI 4 字短轴名硬规范（沿用 F14–F16 标杆）**：推荐采用 **6 个专属正交轴**，**每个轴中文 `name` 严格控制在 `4` 字以内**（如 `时间包络 / 叙事声源 / 频段焦点 / 声画耦合 / 制作环节 / 终端语境`），确保 `1440px` 宽下右侧「分类 X/Y」完整露出零裁切！
   - **`displayMode` 中文可读硬规范（避坑 `F14-P2-01`）**：全部 64 旧词与全部新增词条的 `displayMode` **必须写中文可读展示形态**（如「10 秒干湿双轨波形与频谱对照试听」），**严禁出现 `audio_demo`/`video_demo` 等英文枚举值**！
   - **新词 ID 起始编号**：新词 ID 严格从 **`W2149`** 起连续递增，零重号、零跳号；100% 保留全部 `64` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~96–118` 活词条**（保留 64 旧词 + 约 32–54 新词，宁精勿凑）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"` 键！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F17-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，**严禁使用 `knobs` 或英文子键**）。
   - **质量满配红线**：全部旧词与新词 **`signs` 满配 4 条**（务必补满基线 `18` 条仅 3 条 `signs` 的旧词！）；**`aliases` 均值 `≥4.5` 个/词**（重点补厚旧词基线 `2.98`）；**`mediaNeed` 100% 覆盖全部旧+新词**（直接写 5–15 秒纯听觉/声画同步 A/B 对照音频样片与响度/频谱标注规格，**禁加 `待补：` 前缀、禁含任何内部编号**）；升级旧词时逐条核验 **`say` 与 `params`、`dimValues` 零自相矛盾**。
   - **防错位与双向对称铁律**：每条本域 `near` 显式写 `"id"` 和 `"name"`（修正 `W1173` 未匹配项 `冲击强调音`）；**至少补充 `5–7` 条 `cross: true` 跨领域近邻**（重点衔接转场域 J-Cut/L-Cut/Riser/Room Tone 与剪辑域声音匹配硬切）；在 `migrate_f17.py` 中强制校验 `near.id↔name` 100% 一致与**全量本域 `near` 100% 双向对称**。
   - **零泄露与简体中文铁律**：`LEAK_RE` 递归扫描全部公开字段（含 `boundaries`！），严禁出现 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?`、`Wxxxx`/`Nxxx`/`Sxxx`/`Fxx`、`待补`、`注：`、`TODO`/`FIXME`/`TBD`；严禁日文异体字与错别字（`圧/図/気/説/関/応/変/実/広/扣出/震荡`——物理波形一律写 `振荡`）；新词 `name` 严禁末尾冗余英文括号。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且精准对题，**全量新词平均来源数 `≥ 2.5`**；**零根首页、零 404/虚构 URL、零未使用 `SRC` 键**；**`SRC` Top 3 主机占比严格 `< 45%`（Wikipedia `≤ 15%`！）**；**严防 403 滥挂与标题脑补**（优先开放可直访的权威文档：EBU R128 / ITU-R BS.1770 响度规范、Audacity Manual、Kdenlive/DaVinci Fairlight 文档、Filmsound.org、Dolmetsch Music Dictionary、Sound on Sound 公开技术指南、MDN Web Audio API、Wikipedia 精准条目、AES / BBC R&D Audio 文献等）。
   - **安全迁移脚本 `migrate_f17.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`；`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；写盘顺序严格 **`past.json` → `17.json` → `tmp + os.replace` 输出 `08_旧分类迁移映射.csv`**；`past.json` 严格写入顶层词条 ID **`past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`/`mediaNeed`；校验 `aliases` 零重复自身 `en` 项、高频俗称无抢排、`08` 备注 `Wxxxx（词名）` 与真名 100% 一致；检测线上 `17.json` `v>=2` 默认拒绝覆写并返回 **`RC=2`**。
   - **文档机生同步与全量双口径 NMI 矩阵**：
     - `01_现状诊断.md` 如实反映基线 `5/14/5/7/64`（`dim1–dim5` 为 **5 条领域初版轴**）、`69` 挂链/`66` 资产、`NMI(dim1,group)=1.000` 与 `dim2=0.725`、18 条缺 `signs`、5 组撞车、78% `near` 非对称与 Top 3 主机 `58.2%`；
     - `02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`08_旧分类迁移映射.csv` 必须由 Python 脚本直接从 `migrate_f17.build_new_f17()` 与 `SRC` 机生同步；`02` 须如实记录精确原标题与 HTTP 状态；
     - `05_维度与筛选字段.md` **必须披露完整 8×8 双口径（`算术平均 / 几何平均`）NMI 矩阵**（6 轴 + `GROUP` + `SUB`）与全部枚举分布；
     - `07_真实案例验证.md` **≥20 个真实知名电影/纪录片/动画/游戏/播客声音设计与配乐案例**（含 **≥8 个 `[H]` 独立具名留出样本**，如 Ben Burtt、Walter Murch、Gary Rydstrom、Hans Zimmer、Jonny Greenwood、Trent Reznor & Atticus Ross、久石让、Denis Villeneuve《沙丘》/Mark Mangini、埃德加·赖特等真实作品），**零史实错配**、全部加粗词条名与 `build_new_f17()` 零漂移。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F17/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f17_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f17.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F17/migrate_f17.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 17`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、全量 NMI 摘要、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
