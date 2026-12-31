# F07「动效与运动设计（Motion Design）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深动效总监（Motion Director）、动画物理研究专家、UI/UX 交互动效规范架构师与知识架构师的综合视角，独立完成 AI Video Studio 创作灵感库 **F07「动效与运动设计」** 的深度专业重构。

当前 F07 基线（`docs/taxonomy-loop/baseline/atlas/07.json`）规模偏小且结构较粗：
- 仅 `6 大类 / 16 小类 / 5 泛轴（dim1..dim5） / 6 条硬边界 / 54 词条（W0653–W0668、W0716–W0753）`
- 现有资产：`67` 条挂链关系（`65` 个唯一资产）
- **核心测试保护 ID**（`tests/test_look_p5_atlas.py:96,101,102` 明确引用，**严禁删改 ID、严禁改变 `field=="07"`**）：**`W0731`（排线阴影填充）、`W0662`（错峰序列编排）、`W0729`（逐字打字与回删）**。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F07/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/07.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F06/`（参考 `f06_schema.py`/`migrate_f06.py` 工程契约，**严禁照抄 F06 的大类/小类/维度名**！）。
- **严禁触碰**：`library/`、`library/atlas/07.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f07.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝 9 大类 / 6 轴模板套皮）**：
   - 根据动效与运动设计自身专业规律设计最贴切的**大类数、小类数、专属正交轴（6–7 轴）与跨领域硬边界（≥7 条，完整继承基线 6 条并补充平面/构图/字体/色彩/三维/声音边界）**。
   - **必须覆盖的核心专业知识域（但不得限于此）**：
     - 经典动画 12 原则与时间节奏（缓动贝塞尔曲线、三阶/指数/反冲曲线、预备蓄力、过冲/阻尼弹簧 ODE、时间重映射/定格步进帧率、挤压拉伸与体积守恒、弧线轨迹、跟随重叠）
     - 运动学与约束联动（正向/反向动力学 FK/IK、父子级层级继承、路径约束/切线朝向、属性表达式/摆动/弹性联动、遮罩跟踪 Matte）
     - 物理仿真与有机运动（刚体/软体/布料、粒子力场与群集/Boids、流体粘连 Metaball、噪声/流场驱动）
     - 动态图形与排版（Kinetic Typography 字重/字距/基线波峰、路径描边 Trim Path、形状变形 Morphing/Path Interpolation、动态布尔、分形与程序化生成、遮罩揭露与翻牌）
     - 数据与信息可视化动效（数值滚动计数、排名竞速、桑基分流、点阵聚合、地图轨迹推进、状态变化补间与焦点高亮）
     - 编排系统与音画驱动（Stagger 错峰序列、节奏节拍卡点、FFT 频段/响度驱动、视差纵深、多米诺连锁传力、信息进退场编舞）
     - UI/UX 与空间微交互动效（Material Motion / Apple Spring 规范、共享元素转场 Shared Element、手势跟手惯性/阻尼回弹、骨架屏/微反馈/无障碍减弱动态 `prefers-reduced-motion`）
     - 整片 Motion 美学流派与工艺（克制几何极简、瑞士网格动力学、粗野快切动能、液态有机、手绘沸腾线/降帧拼贴、机械精密步进）
   - **首轴低耦合硬红线**：首轴（`axis`）与大类 `group` 的归一化互信息 **`NMI < 0.70`**（严禁首轴 1:1 复刻大类）。
   - **维度签名零撞车**：任意两条词条的完整维度签名不可 100% 相同；单选轴严格 1 值；任意非通用枚举覆盖率 `≤80%`；严禁混拼对立枚举值。

2. **F06 血泪防错硬契约（一条违反即打回！）**：
   - **新词 ID 严格从 `W1738` 起连续递增**，零重号、零跳号；100% 保留全部 `54` 个基线旧词原 `Wxxxx` ID（`W0653–W0668`、`W0716–W0753`）。
   - **每条新增词条必填**：
     - `"axis"`：等于 `AXES` 首轴键名（防 `look_atlas.one()` KeyError）
     - `"sourceKey"`：如 `f"F07-v2/{tid}"`（防 `look_atlas.check()` 报错）
     - `"params"`：**严禁**用 `"knobs"` 或英文子键，**全部统一中文键 `[{"名称": ..., "范围": ..., "调了会怎样": ...}]`**
   - **严禁盲猜 `near.id` 与 `related`**：写完所有批次前，必须用 Python 打印全量 `id -> name` 对照表；每条 `near` 显式同时写 `"id"` 与 `"name"`，并在 `migrate_f07.py` 中强制断言 `near.id` 对应的真实词条名等于 `near.name`，且核心 `NEW↔LEG` 双向 `near` 100% 对称。
   - **保留 `legacy_map.py` 全部升级字段**：`migrate_f07.py` 必须读取并保留 `up.get("pairs")`、`up.get("displayMode")` 等字段；`past_patch` 快照完整覆盖所有被修改的旧字段（`sub/say/signs/near/axis/dimValues/en/plain/when/avoid/pairs/displayMode/params`）。
   - **零内部代号泄露**：对外字段（含 `boundaries`、`say/signs/when/avoid/prompt/displayMode/plain/pairs`）严禁出现 `W/F/N/S/E/V/C`+数字代号、`注：`、`待补`、`TODO`；`name` 纯中文简洁命名（严禁尾随英文括号）；严禁日文异体字（如 `圧`/`図`/`気`）或错别字。
   - **权威来源铁律**：每条新词条 ≥2 个不同域名 host 且内容高度精准对题（**严禁凑数、严禁根首页、严禁 404/过时版本 URL**）；`SRC` 池 Top 3 主机占比 **`< 65%`**、零未使用键。推荐权威站点：W3C CSS Easing/Animations/Web Animations API 规范、MDN Web Docs 具体 API 页、Material Design 3 Motion、Apple Human Interface Guidelines Motion、GSAP/Framer Motion/Lottie/Rive 官方具体文档、Disney Twelve Principles 相关权威资料、Robert Penner Easing 原理、Wikipedia 精准条目、NN/G Animation Usability 文章、arXiv/SIGGRAPH 经典论文等。**请在提交前尽可能自行验证 URL 可达且真实对应。**
   - **文档 100% 机生同步**：`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` **必须由 Python 脚本直接读取 `migrate_f07.build_new_f07()` 自动生成**，严禁手写别名导致与代码脱节！
   - **`07_真实案例验证.md`**：≥20 个真实知名动效/设计系统/片头/科普视频案例，其中至少 8 个标记 `[H]` 为独立留出样本；严禁编造虚构作品名或数字。
   - **物理库防误覆写与加锁**：`migrate_f07.py` 正式写盘须用 `with lib.lock(ROOT):` 且检测线上 `07.json` `v>=2` 时默认拒绝覆写（返回码 `2`，仅 `--force` 放行）。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F07/`）
1. `01_现状诊断.md`、`02_专业研究与参考来源.md`、`03_专业知识地图.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`07_真实案例验证.md`
2. `f07_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f07.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F07/migrate_f07.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 07`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、首轴 `NMI`、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
