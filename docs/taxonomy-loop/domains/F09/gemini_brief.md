# F09「转场效果（Transitions）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深影视剪辑指导、视觉特效合成总监与动态转场研究专家的综合视角，独立完成 AI Video Studio 创作灵感库 **F09「转场效果」** 的深度专业重构。

当前 F09 基线（`docs/taxonomy-loop/baseline/atlas/09.json`）：
- `6 大类 / 16 小类 / 5 通用轴（dim1–dim5） / 5 条硬边界 / 41 旧词（W0568–W0583、W0604–W0628）`
- 现有资产：`59` 条挂链关系（`56` 个唯一资产）
- **核心兼容保护**：
  - 必须 100% 保留全部 `41` 个旧词原 `Wxxxx` ID；
  - `W0568`（`交叉叠化`）必须保留能被 **`"两个画面慢慢融在一起"`** 精确命中的 `plain`/`aliases`（`tests/test_look_atlas.py:255-259` 强校验！）。
  - *说明*：`tests/test_look_atlas.py` 中旧的 `len(groups)==6 / len(subs)==16 / dim1` 断言将在主控正式迁入 F09 v2 时同步更新，**请勿为了迁就旧测试而限制独立专业分类设计！**

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F09/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/09.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/`（仅参考工程契约与 `migrate_f08.py` 原子写盘范式，**严禁照抄大类/小类/维度名**！）。
- **严禁触碰**：`library/`、`library/atlas/09.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f09.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝 9 大类 / 6 轴套皮，严禁拿方向/速度变体凑数！）**：
   - 核心原则：**把“左→右滑入”和“右→左滑入”、或“慢淡黑”和“快淡黑”拆成多个词条属于严重凑数，绝对禁止！** 方向、速度、时长、边缘羽化一律归入 `params` 参数字段或维度枚举！
   - 必须从**连接机制、视觉锚点、前后镜头关系、素材前提、空间/时间逻辑、实现技术路径、叙事与情绪功能**独立建立大类/小类与正交轴（建议 **6–7 轴**，`dims` 必填 + `ask` 必填）。
   - **必须覆盖的核心专业知识域（但不得限于此）**：
     - 光学与明暗交叠（硬切之外的交叉叠化、Luma/相加/正片叠底混合、淡黑/淡白/纯色、胶片漏光/烧灼、闪白/快门频闪、景深失焦/光圈散景、眩光、色差）
     - 几何划像、物理遮挡与动态蒙版（前景遮挡擦除、物件穿越、线性/径向/百叶/时钟几何划像、字腔徽标开窗、亮度/Alpha 遮罩、水墨晕染/烟雾/液体有机遮罩）
     - 摄影机运镜与空间穿越（甩镜 Whip Pan、动势方向匹配、无缝穿门/孔洞 Zoom-Through、无人机俯冲穿越、360°/旋转翻滚、时间冻结环绕）
     - 匹配与叙事连续性转场（图形同形同色 Match Cut、动作顺势接续 Match-on-Action、构图/视点锚点、形态变形 Morph、共享容器展开、跨时空同机位渐变）
     - 平面/物理与三维翻折（整页推挤/滑动、视差层叠推拉、撕纸/揉纸/折页、三维翻面/立方体/翻牌、玻璃碎裂、颗粒/沙尘消散、像素重组）
     - 数字媒介与信号故障（数字故障/数据损坏 Datamoshing、RGB 色相偏移、扫描线/显像管开关机、快门拖影/帧混叠）
     - 声音与节拍驱动转场（J-Cut / L-Cut 声画错位先导、强音冲击遮蔽 Impact/Riser、乐句卡点硬切、呼吸静音断层、音频环境声缝合）
     - 程序化 / AI 生成式与实验转场（光流插帧 Morph、深度视差位移转场、AI 首尾帧潜空间插值过渡、代码着色器 Shader 溶解/噪声场）
   - **硬边界 ≥8 条**（继承基线 5 条：剪辑手法与节奏、视觉特效与合成、动效与运动、视频包装与栏目、摄影与镜头语言；补充至少：动画艺术与表现形式、音乐与声音设计、程序化视频与创意编程）。
   - **首轴低耦合硬红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车；非通用单枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **新词 ID 严格从 `W1812` 起连续递增**，零重号、零跳号；100% 保留全部 `41` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~75–92` 活词条**（视真正独立机制而定，宁精勿凑）。
   - **新词质量红线**：`signs` 必须满配 **4 条**具体可辨特征；`aliases` 均值 **`≥4.5` 个/新词**；`mediaNeed` **100% 覆盖全部新词**（直接写具体双镜头过渡样片规格，**禁加 `待补：` 前缀、禁含内部 ID**）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"`！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F09-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，严禁用 `knobs` 或英文键）。
   - **防错位铁律**：每条 `near` 显式写 `"id"` 和 `"name"`，在 `migrate_f09.py` 强制校验一致与 `NEW↔LEG` 双向 `near` 100% 对称。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且 100% 精准对题、零根首页、零 404/过时版本；`SRC` Top 3 主机占比 **`< 65%`**、零未使用键（优先 Adobe Premiere/AE/DaVinci Resolve 官方文档、W3C/MDN CSS/WebGL Transitions、GL Transitions 规范、No Film School / StudioBinder / MasterClass 具体指南、Wikipedia 精准条目、arXiv 光流/潜空间视频论文等；尽可能减少易 403 站点比例）。
   - **安全迁移脚本 `migrate_f09.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`，`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；`past.json` **严格写入顶层词条 ID `past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`；输出 `08_旧分类迁移映射.csv`；检测线上 `09.json` `v>=2` 默认拒绝覆写（`RC=2`）。
   - **文档 100% 机生同步**：`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 必须由 Python 脚本直接从 `migrate_f09.build_new_f09()` 生成；`01_现状诊断.md` 须如实反映基线 `6/16/5/5/41`；`07_真实案例验证.md` ≥20 个真实知名电影/广告/MV/短片转场案例（含 ≥8 个 `[H]` 独立留出样本）。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F09/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f09_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f09.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F09/migrate_f09.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 09`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、首轴 `NMI`、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
