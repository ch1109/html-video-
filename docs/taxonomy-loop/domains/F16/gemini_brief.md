# F16「程序化视频与创意编程（Procedural Video & Creative Coding）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深创意编程艺术家（Creative Coder）、实时图形与着色器工程师（Shader/Graphics Engineer）及生成艺术研究专家的综合视角，独立完成 AI Video Studio 创作灵感库 **F16「程序化视频与创意编程」**（聚合域，无独立物理库）的深度专业重构。

当前 F16 基线（`docs/taxonomy-loop/baseline/atlas/16.json`）实测画像：
- `5 大类 / 12 小类 / 5 通用轴（dim1–dim5） / 7 条硬边界 / 37 旧词（W1358–W1394）`
- 现有资产：`38` 条挂链关系（`36` 个唯一资产，`demo=37 / near=1`，前缀 `S=18, N=17, E=3`），**0 个零挂链旧词**
- 基线 `field.say`：「靠代码规则、数学噪声、物理模拟与实时数据声音驱动生成画面的做法」
- 基线关键缺陷清单（必须在 `01_现状诊断.md` 如实反映并在重构中修复）：
  1. **全库最严重内部编号泄露（48 + 36 = 84 处 P0 隐患！）**：
     - 词条 `.when` 泄露 `48` 处（波及 **`25/37` 条旧词**：`W1358–W1374, W1380, W1382, W1386, W1387, W1388, W1389, W1390, W1393`），满篇都是 `（承接第一波移入的 W0526 元胞自动机）`、`（对应 S114）` 等编辑备注；
     - 边界泄露 `36` 处（分布在 `boundaries[0,1,2,3,5,6]`）；
     - **重构时必须 100% 彻底清洗！**
  2. **首轴超高耦合 & 枚举逼近失真**：基线 `NMI(dim1, group) = 0.825`（严重超 `<0.70` 硬红线！），`dim2=时间与伪随机种子` 覆盖率高达 **`78.4%`（`29/37`）**（逼近 80% 失真上限！）；
  3. **`signs` 严重不足（17/37 旧词未满配）**：`W1358–W1374` 共 **`17` 条旧词仅 `3` 条 `signs`**，必须全部补满 **4 条**具体可辨的动态/视觉特征；
  4. **3 组全维度 100% 撞车词条对**：`[W1358,W1379]`、`[W1375,W1377]`、`[W1389,W1391]`；
  5. **`near` 缺 ID 与高度非对称**：基线 `41` 条可解析本域边中 **`23` 条（`56%`）非对称**，另有 `21` 条 `near` 缺少 `id`；
  6. **别名不足 & 字段缺口**：旧词 `aliases` 均值 **`3.32`**（低于 `≥4.5`），`mediaNeed` 与 `displayMode` 覆盖率均为 **`0/37`**，`related` 全部为空（`0/37`）；
  7. **来源过度集中**：基线 `81` 条来源仅 `12` 个独立域名，Top 3（`en.wikipedia.org=36`, `developer.mozilla.org=14`, `natureofcode.com=10`）占比高达 **`74.1%`**（超 `<65%` 红线！）。

### 核心兼容与移入承接锚点
- **领域名硬锚点**：`field.name` 必须严格保留基线 **`"程序化视频与创意编程"`**；
- 必须 100% 保留全部 `37` 个旧词原 `Wxxxx` ID（`W1358–W1394`）及基线 `38` 条挂链关系；
- **`01.json` 移入 `16` 域的 8 项上位概念完整承接核查**（含 `tests/test_look_p5_atlas.py:58` 硬锚点 `"W0531": "16"`）：
  - `W0056` 生成艺术（Generative Art）
  - `W0522` 算法艺术（Algorithmic art）
  - `W0523` 粒子系统（Particle system）
  - `W0525` 噪声生成（Procedural noise）
  - `W0526` 元胞自动机（Cellular automaton）
  - `W0531` 数据艺术（Data art —— **单测锚点**）
  - `W0532` 着色器艺术（Shader art）
  - `W0543` 反馈影像（Video feedback）
  - **要求**：新版 F16 必须让上述 8 个概念均有明确的活词条或上位概念精准承接，并在 `06_分类边界与关联关系.md` 与 `result.md` 出具承接映射表（**严禁在任何公开词条字段里出现 `W0056/W0522/...`、`第一波移入` 等内部 ID 与备注！**）。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F16/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/16.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/` 或 `F09/`（仅参考工程契约与 `migrate_fXX.py` 原子写盘范式，**严禁照抄大类/小类/维度名与结构**！）。
- **严禁触碰**：`library/`、`library/atlas/16.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f16.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **最高概念红线：严禁把框架名/软件名当分类或词条凑数！**
   - **严禁**将 `Three.js`、`p5.js`、`Processing`、`TouchDesigner`、`GLSL`、`HLSL`、`Shadertoy`、`Manim`、`Remotion`、`Houdini`、`Blender Geometry Nodes`、`Max/MSP`、`Hydra`、`Cables.gl`、`OpenFrameworks`、`Notch` 等库/框架/语言/软件名称用作大类、小类或独立词条！
   - **必须严格分层**：
     - **算法原理**（数学模型：Perlin/Simplex/Curl 噪声、Gray-Scott 反应扩散、Voronoi、SDF、L-System、CA、WFC、FFT、奇异吸引子）
     - **生成机制**（演化方式：离散规则迭代、连续场采样、粒子动力学、物理约束求解、GPU 逐像素求值、Ping-Pong 递归反馈、外部信号映射）
     - **渲染方式**（管线载体：2D 矢量路径、2D 像素画布、GPU 片元着色、3D 网格实例化、光线步进距离场、帧缓冲反馈、无头模板批量渲染）
     - **视觉表现**（观众实际看到的动态秩序、形态、色彩与节奏规律）
     - **技术栈**（框架/引擎/库名——**仅允许写入 `displayMode`/`plain`/`aliases` 的工具示例或 `03_专业知识地图.md` 的「代表实现工具对照表」中，绝不作为分类主干！**）
   - **严禁**把「红粒子」和「蓝粒子」、「快波浪」和「慢波浪」拆成多个词条凑数；频率、粒子数、迭代步数、衰减系数、随机数种子一律归入 `params`。

2. **彻底独立的大类/小类与正交轴设计（拒绝通用 `dim1–dim5` 与套皮）**：
   - **建议大类与小类架构**（建议 `7–8` 大类 / `18–20` 小类）：
     - `A` 程序化几何、细分与空间铺砌（网格参数化图案/Voronoi 晶胞划分/Delaunay 三角剖分/Truchet 周期瓦片/递归细分与 L-System/波函数坍缩 WFC/极坐标与超公式曲线/分形递归缩放）
     - `B` 噪声场、流场与离散有机演化（平滑噪声场/流场丝线/Curl 无散度旋度场/等高线波纹/元胞自动机/反应扩散有机纹/黏菌觅食网络 Physarum）
     - `C` 粒子系统、群体涌现与吸引子轨迹（粒子塑形重组/风场剥离飘散/落沙堆积/曲线路径牵引/群集仿生 Boids/浮力气泡/奇异吸引子轨迹）
     - `D` 物理力学、连续介质与弹性计算（刚体碰撞堆叠/重力分拣轨道/弹簧质点弹性网/双色流体混合/软体挤压/织物风吹/弹性波动方程模拟）
     - `E` 逐像素着色、距离场与视觉反馈（交互着色器波场/光线步进距离场 SDF/多源水面涟漪/域扭曲像素流变/视觉反馈迭代 Ping-Pong/声控伪彩热场/实时半调网点与误差扩散抖动）
     - `F` 音频、传感器与实时交互映射（频段分层映射/环形径向频谱/节奏音符轨道/强弱拍事件盖印/音频地形山脊/时域示波器/李萨如相位图/滚动声谱瀑布/体感光流驱动图形）
     - `G` 数据驱动、数学演绎与参数化出片（参数化数据驱动出片/实时数据绑定动态图表/函数与声控可变字轴/数据艺术与信息雕塑/向量场与数学公式渐进演绎/关系拓扑网络演化）
   - **建议正交维度体系（6–7 轴，彻底打破 `dim1` NMI `0.825` 与 `dim2` 78.4% 过载！）**：
     - 首轴（必填 `one=True`，且**须确保 `NMI(first_axis, group) < 0.70`**，建议以 **`visual_emergence`「核心视觉形态与涌现类型」** 为首轴：`几何秩序与离散铺砌 / 连续场流动与有机纹 / 离散群体与碰撞堆叠 / 曲面光影与像素变形 / 波形频谱与符号图表 / 递归自相似与轨迹闭环`，跨算法家族分布均匀，NMI 稳压 `<0.60`！）；
     - `algo_family`（算法原理家族，`one=False`）；
     - `gen_mechanism`（核心生成与演化机制，`one=True`）；
     - `render_paradigm`（渲染与计算载体，`one=True`：2D 矢量与路径 / 2D 粒子与像素画布 / GPU 逐像素着色 / 3D 网格与实例化 / 光线步进距离场 / 数据模板无头渲染）；
     - `input_driver`（外部驱动信号，`one=False`，**严禁出现 `时间与伪随机种子` 单项 `>50%`，须细拆为「确定性函数与几何参数」「伪随机种子与噪声」「实时时间累积」「音频频段与节拍」「外部物理与约束」「实时数据与传感器」**！）；
     - `determinism_time`（可控性与时间演化特征，`one=True`）；
     - `output_use`（典型成片与交互用途，`one=False`）。
   - **硬边界 ≥9 条**：完整继承基线 `7` 条（动效与运动、视觉特效与合成、图片与视觉艺术风格、三维与空间、音乐与声音、视频包装与栏目、字体与文字；**务必洗净全部 36 处边界泄露！**），并至少补充 `2` 条（建议：剪辑手法与节奏、视频类型与整片风格 / 构图与版式）。
   - **首轴低耦合 & 区分度红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车（彻底消除基线 3 组撞车！）；任意非通用枚举占比尽量 `≤50%`（严禁 `>80%`）。

3. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **UI 4 字短轴名硬规范（沿用 F14/F15 标杆）**：推荐采用 **6 个专属正交轴**，**每个轴中文 `name` 严格控制在 `4` 字以内**（如 `视觉涌现 / 算法家族 / 生成机制 / 渲染载体 / 驱动信号 / 成片用途`），确保 `1440px` 宽下右侧「分类 X/Y」完整露出零裁切！
   - **`displayMode` 中文可读硬规范（避坑 `F14-P2-01`）**：全部 37 旧词与全部新增词条的 `displayMode` **必须写中文可读展示形态**（如「12 秒双种子实时流场对照动画」），**严禁出现 `video_demo` 等英文枚举值**！
   - **新词 ID 起始编号**：新词 ID 严格从 **`W2102`** 起连续递增，零重号、零跳号；100% 保留全部 `37` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~78–96` 活词条**（保留 37 旧词 + 约 41–59 新词，宁精勿凑）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"` 键！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F16-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，**严禁使用 `knobs` 或英文子键**）。
   - **质量满配红线**：全部旧词与新词 **`signs` 满配 4 条**（务必补满 `W1358–W1374` 共 `17` 条旧词！）；**`aliases` 均值 `≥4.5` 个/词**（从基线 `3.32` 提厚）；**`mediaNeed` 100% 覆盖全部旧+新词**（直接写无实拍底图的代码生成实时动画与双种子/双参数对照样片规格，**禁加 `待补：` 前缀、禁含任何内部编号**）；升级旧词时逐条核验 **`say` 与 `params`、`dimValues` 零自相矛盾**。
   - **防错位与双向对称铁律**：每条本域 `near` 显式写 `"id"` 和 `"name"`（跨领域 `near` 统一标 `"cross": true`）；在 `migrate_f16.py` 中强制校验 `near.id↔name` 100% 一致与**全量本域 `near` 100% 双向对称**。
   - **零泄露与简体中文铁律**：`LEAK_RE` 递归扫描全部公开字段（含 `boundaries` 与全部旧词 `.when`！），**必洗净基线 `48` 处词条泄露与 `36` 处边界泄露**；严禁出现 `[VCABDGHEFNSWE]\d{2}(?:-\d{1,3})?`、`Wxxxx`/`Nxxx`/`Sxxx`/`Exxx`/`Fxx`、`待补`、`注：`、`TODO`/`FIXME`/`TBD`；严禁日文异体字与错别字（`圧/図/気/説/関/応/変/実/広/扣出`）；新词 `name` 严禁末尾冗余英文括号。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且精准对题，**全量新词平均来源数 `≥ 2.5`**（沿用 F15 标杆）；**零根首页、零 404/虚构 URL、零未使用 `SRC` 键**；**`SRC` Top 3 主机占比严格 `< 50%`（基线 `74.1%` 必须大幅压降！Wikipedia `≤ 15%`！）**；**严防 403 滥挂与标题脑补**（优先开放可直访的权威经典教程与论文：The Book of Shaders、Inigo Quilez Articles、Nature of Code、Red Blob Games、MDN WebGL/Canvas/Web Audio、p5.js/Processing 官方参考仅作具体算法示例页且勿作主导、arXiv 图形学/模拟/反馈论文、Karl Sims Reaction-Diffusion、Craig Reynolds Boids、Wikipedia 精准条目、3Blue1Brown/SIGGRAPH 开放资料等）。
   - **安全迁移脚本 `migrate_f16.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`；`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；写盘顺序严格 **`past.json` → `16.json` → `tmp + os.replace` 输出 `08_旧分类迁移映射.csv`**；`past.json` 严格写入顶层词条 ID **`past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`/`mediaNeed`；校验 `aliases` 零重复自身 `en` 项、高频俗称无抢排、`08` 备注 `Wxxxx（词名）` 与真名 100% 一致；至少补充 `4–6` 条 `cross: true` 跨领域近邻；检测线上 `16.json` `v>=2` 默认拒绝覆写并返回 **`RC=2`**。
   - **文档机生同步与全量双口径 NMI 矩阵**：
     - `01_现状诊断.md` 如实反映基线 `5/12/5/7/37`（`dim1–dim5` 为 **5 条领域初版轴**）、`38` 挂链/`36` 资产、84 处内部泄露、`NMI(dim1,group)=0.825`、`dim2=78.4%`、17 条旧词缺 `signs`、3 组撞车与 Top 3 主机 `74.1%`；
     - `02_专业研究与参考来源.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`08_旧分类迁移映射.csv` 必须由 Python 脚本直接从 `migrate_f16.build_new_f16()` 与 `SRC` 机生同步；`02` 须如实记录精确原标题与 HTTP 状态；
     - `03_专业知识地图.md` 单独附「算法原理 × 渲染方式 × 代表工具技术栈对照表」（彻底解耦概念与工具名！）；
     - `05_维度与筛选字段.md` **必须披露完整 8×8 双口径（`算术平均 / 几何平均`）NMI 矩阵**（6 轴 + `GROUP` + `SUB`）与全部枚举分布；
     - `07_真实案例验证.md` **≥20 个真实知名创意编程/生成艺术/音画互动/科学可视化作品案例**（含 **≥8 个 `[H]` 独立具名留出样本**，如 Vera Molnár、Casey Reas、Ryoji Ikeda、Refik Anadol、Inigo Quilez、Daniel Shiffman、Nervous System、Karl Sims、Robert Hodgin、John Maeda、Memo Akten、Zach Lieberman 等可核验代表作），**零史实错配**、全部加粗词条名与 `build_new_f16()` 零漂移。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F16/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f16_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f16.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F16/migrate_f16.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 16`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、全量 NMI 摘要、来源域名 Top 3 占比、两个校验命令完整输出、8 项移入上位概念承接核对表、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
