# F11「摄影与镜头语言（Cinematography & Lens Language）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深电影摄影指导（Director of Photography, DP）、光学镜头专家与视觉调度设计师的综合视角，独立完成 AI Video Studio 创作灵感库 **F11「摄影与镜头语言」**（物理库映射：`C01, C02, C06`）的深度专业重构。

当前 F11 基线（`docs/taxonomy-loop/baseline/atlas/11.json`）实测画像：
- `6 大类 / 12 小类 / 5 通用轴（dim1–dim5） / 7 条硬边界 / 47 旧词（W0669–W0715）`
- 现有资产：`59` 条挂链关系（`55` 个唯一资产，`demo=50 / near=9`，前缀 `N=52, S=6, E=1`），**0 个零挂链旧词**
- 基线 `field.say`：「收景别、机位角度、焦段景深、镜头运动与调度覆盖，不管静态排版、灯光调色与剪辑点。」
- 基线关键缺陷清单（必须在 `01_现状诊断.md` 如实反映并在重构中修复）：
  1. **首轴高耦合失真**：基线 `NMI(dim1, group) = 0.856`（远超 `<0.70` 硬红线），`dim2` NMI 亦达 `0.680`；
  2. **空薄小类**：`C02 变焦与复合光学` 仅 `2` 词（`<3` 词）；`F` 大类仅 `1` 个小类 `3` 词，结构失衡；
  3. **9 组全维度 100% 撞车词条对**：`[W0670,W0689]`、`[W0673,W0693]`、`[W0678,W0699]`、`[W0682,W0706]`、`[W0695,W0698]`、`[W0696,W0697]`、`[W0702,W0707]`、`[W0703,W0704]`、`[W0708,W0709]`；
  4. **`near` 缺 ID 与高度非对称**：基线 `87` 条可解析本域边中 **`45` 条（`52%`）非对称**，另有 `43` 条 `near` 缺少 `id`，其中 `7` 条指向本域不存在的名称或跨领域对象（如 `W0700` → `甩镜转场（转场领域）`、`W0711` → `剪辑节奏快切（剪辑领域）`、`W0713` → `故意跳切（剪辑领域）`），须区分本域 `id` 补全与跨领域 `"cross": true` 标注；
  5. **别名薄弱 & 字段缺口**：旧词 `aliases` 均值仅 **`2.04`**（远低于 `≥4.5`），`mediaNeed` 与 `displayMode` 覆盖率均为 **`0/47`**；`related` 全部为空（`0/47`）；
  6. **来源过度集中**：基线 `96` 条来源仅 `11` 个独立域名，Top 3（`en.wikipedia.org=43`、`studiobinder.com=22`、`nfi.edu=10`）占比高达 **`78.1%`**（超 `<65%` 红线）；
  7. **词名冗余括号**：`W0677` 词名 `移焦（焦点转移）` 末尾带中文括号解释，建议升级评估（可保留旧名于 `aliases` 并在 `past` 记录旧版快照）。

### 核心兼容与单测保护锚点
- 必须 100% 保留全部 `47` 个旧词原 `Wxxxx` ID（`W0669–W0715`）及基线 `59` 条挂链关系；
- 核查 `tests/test_look_*.py` 仅存在 `test_look_atlas.py:165` 对 `"11"` 作为 `moved` 目标域的引用，**无硬编码旧大类数/小类数/词名断言**；但仍须确保 `11.json` 合法且 `atlas.check(ROOT)` 全绿；
- 公开字段零泄露内部 ID（包括 `links.txt` 资产编号如 `N060`、`S001` 与领域编号 `F11`、`C01`、`Wxxxx`）。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F11/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/11.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/` 或 `F09/`（仅参考工程契约与 `migrate_fXX.py` 原子写盘范式，**严禁照抄大类/小类/维度名与结构**！）。
- **严禁触碰**：`library/`、`library/atlas/11.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f11.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝 6/9 大类或 `dim1–dim5` 套皮，严禁方向/速度变体凑数！）**：
   - **严禁把「左摇」与「右摇」、「快推」与「慢推」、「24mm 广角」与「35mm 广角」拆成多个词条凑数！** 方向、速度、焦距毫米数、光圈档位、幅度、时长一律归入 `params` 中文参数表或维度枚举。
   - **建议大类与小类架构**（可按研究结论微调，建议 `7–8` 大类 / `18–21` 小类，消灭 `<3` 词空薄小类）：
     - `A` 景别尺度与画幅占比（远景/全景/建立、中景/牛仔景、近景/特写/极特写/插入细节）
     - `B` 机位高度、角度与观察立场（平视/仰拍/俯拍/正顶/贴地/斜角滚转、主观 POV/过肩/反过肩/偷窥遮挡/镜像反射/打破第四堵墙）
     - `C` 光学焦段、特种镜头与透视（广角/标准/长焦压缩/微距/鱼眼/探针镜头/移轴/变形宽银幕 Anamorphic）
     - `D` 景深控制、焦面与光学成像质感（深焦/浅景深/移焦/跟焦/双焦镜/超焦距/柔焦滤镜/光学暗角与呼吸效应）
     - `E` 原地轴向运动与光学变焦（定点横摇/俯仰/滚转/甩镜、光学变焦/推拉变焦/快速急推变焦 Crash Zoom）
     - `F` 物理位移运镜与特种支撑（推拉/横移/升降/摇臂、跟随/引领/环绕/SnorriCam 绑身/稳定器/手持/航拍穿越/Motion Control 机械臂/车载追拍/移动延时）
     - `G` 多机调度、轴线与跨镜接续语法（主镜与覆盖/双人三人关系/镜内走位调度/长镜接力、180° 轴线与正反打/30° 规则/视线匹配/动作接续/越轴重建）
     - `H` 虚拟摄影机、三维与计算成像（多层视差/跨量级缩放/正交与等轴测投影/虚拟无人机穿梭/360° 全景取景/慢门运动拖影拍法）
   - **建议正交维度体系（6–7 轴，彻底告别通用 `dim1–dim5`）**：
     - 首轴（必填 `one=True`，且**须确保 `NMI(first_axis, group) < 0.70`**，建议以 **`support`「物理支撑与驱动机制」** 为首轴：`锁死三脚架 / 云台定点转动 / 轨道与直线滑移 / 摇臂与空中载具 / 稳定器或身体跟随 / 手持自然呼吸 / 光学镜片变焦调焦 / 虚拟或机械编程`，使同一大类跨不同支撑、打破 `dim1` 与 `group` 的高耦合！）；
     - `frame_scale`（景别与画幅占比，`one=False`）；
     - `camera_angle`（机位高度与观察立场，`one=False`）；
     - `lens_char`（光学透视与成像特征，`one=False`）；
     - `focus_strategy`（焦面与清晰度策略，`one=True`）；
     - `narrative_function`（镜头叙事与心理功能，`one=False`）；
     - `prod_context`（典型拍摄与制作语境，可选，`one=False`）。
   - **硬边界 ≥10 条**：必须完整继承基线 `7` 条（构图与版式、灯光、影调与调色、剪辑手法与节奏、转场、动效与运动、三维与空间、视觉特效与合成），并至少补充 `3` 条（建议：平面设计与视觉传达、动画艺术与表现形式、选题、脚本与叙事，或视频类型与整片风格）。
   - **首轴低耦合 & 区分度红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车（彻底消除基线 9 组撞车！）；任意非通用枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **新词 ID 起始编号**：新词 ID 严格从 **`W1894`** 起连续递增，零重号、零跳号；100% 保留全部 `47` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~85–102` 活词条**（保留 47 旧词 + 约 38–55 新词，宁精勿凑）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"` 键！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F11-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，**严禁使用 `knobs` 或英文子键**）。
   - **质量满配红线**：全部旧词与新词 **`signs` 满配 4 条**；**`aliases` 均值 `≥4.5` 个/词**（重点补厚旧词基线 `2.04`）；**`mediaNeed` 100% 覆盖全部旧+新词**（直接写 A/B 同场景对照拍摄样片规格，**禁加 `待补：` 前缀、禁含任何内部编号**）；升级旧词时逐条核验 **`say` 与 `params`、`dimValues` 零自相矛盾**。
   - **防错位与双向对称铁律**：每条本域 `near` 显式写 `"id"` 和 `"name"`（跨领域 `near` 统一标 `"cross": true` 并剥离括号域标签外的误导）；在 `migrate_f11.py` 中强制校验 `near.id↔name` 100% 一致与**全量本域 `near` 100% 双向对称**。
   - **零泄露与简体中文铁律**：`LEAK_RE` 递归扫描全部公开字段（含 `sample/axes/groups/subs/boundaries/prompt/displayMode/mediaNeed/say/plain/signs/when/avoid/params/aliases/sources/near[].diff`），严禁出现 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?`、`Wxxxx`/`Nxxx`/`Exxx`/`Sxxx`/`Fxx`、`待补`、`注：`、`TODO`/`FIXME`/`TBD`；严禁日文异体字与错别字（`圧/図/気/説/関/応/変/実/広/扣出`）；新词 `name` 严禁末尾冗余英文括号。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且精准对题；**零根首页、零 404/虚构 URL、零未使用 `SRC` 键**；**`SRC` Top 3 主机占比严格 `< 65%`**（基线 `78.1%` 必须压降！）；**严防 403 滥挂与标题脑补**（所有来源标题必须核对原文实际标题，优先开放可直访的权威文档/院校电影词典/镜头厂白皮书，如 ASC American Cinematographer、ShotDeck/StudioBinder、ARRI/RED/Sony Cine/Cooke Optics/Zeiss 镜头学院、Columbia Film Language Glossary、Yale Film Analysis、Wikipedia 精准条目、Blender/Unreal Camera 文档、No Film School 等）。
   - **安全迁移脚本 `migrate_f11.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`；`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；`past.json` 严格写入顶层词条 ID **`past[wid][str(old_rev)] = snap`**（完整快照全部被改旧字段）；保留 `legacy_map` 的 `pairs`/`displayMode`/`mediaNeed`；输出 `08_旧分类迁移映射.csv`；检测线上 `11.json` `v>=2` 默认拒绝覆写并返回 **`RC=2`**。
   - **文档机生同步与全量 NMI 矩阵**：
     - `01_现状诊断.md` 如实反映基线 `6/12/5/7/47`、`59` 挂链/`55` 资产、`NMI(dim1,group)=0.856`、9 组撞车与 Top 3 主机 `78.1%`；
     - `02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 必须由 Python 脚本直接从 `migrate_f11.build_new_f11()` 与 `SRC` 机生同步，严禁手写脱节；
     - `05_维度与筛选字段.md` **必须披露全量 NMI 矩阵**（全部维度 × 大类，以及全部维度 × 维度两两 NMI 矩阵与枚举分布）；
     - `07_真实案例验证.md` **≥20 个真实知名电影/剧集/纪录片/MV 摄影案例**（含 **≥8 个 `[H]` 独立留出样本**），片名、年份、导演、摄影指导与运镜/光学事实必须真实可查、**零史实错配**。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F11/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f11_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f11.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F11/migrate_f11.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 11`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、全量 NMI 摘要、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
