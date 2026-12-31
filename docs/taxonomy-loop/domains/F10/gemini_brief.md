# F10「视觉特效与合成（VFX & Compositing）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深影视视觉特效总监（VFX Supervisor）、Nuke/Houdini 合成指导与数字仿真研究专家的综合视角，独立完成 AI Video Studio 创作灵感库 **F10「视觉特效与合成」** 的深度专业重构。

当前 F10 基线（`docs/taxonomy-loop/baseline/atlas/10.json`）：
- `6 大类 / 16 小类 / 5 通用轴（dim1–dim5） / 6 条硬边界 / 55 旧词（W0862–W0879、W0910–W0946）`
- **核心兼容保护**：
  - 必须 100% 保留全部 `55` 个旧词原 `Wxxxx` ID；
  - 保留 `W0540` 跨库关联检查兼容性（见 `tests/test_look_p5_atlas.py:59`），严禁删改基线已有资产挂链关系。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F10/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/10.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F08/`（仅参考工程契约与 `migrate_f08.py` 原子写盘范式，**严禁照抄大类/小类/维度名**！）。
- **严禁触碰**：`library/`、`library/atlas/10.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f10.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝 9 大类 / 6 轴套皮！）**：
   - 必须依据**合成任务、物理现象与信号类型、管线依赖、媒介来源、真实感取向、光学与空间交互层级、时间/动态驱动**独立设计大类/小类与正交轴（建议 **6–7 轴**，`dims` 必填 + `ask` 必填）。
   - **必须覆盖的核心专业知识域（但不得限于此）**：
     - **抠像、遮罩与分层提取**：色键/亮度键、Roto 逐帧手绘转描、AI 语义/发丝抠像、溢色消除（Despill）、边缘光包裹（Light Wrap）、Cryptomatte / ID Matte 工业级对象遮罩
     - **跟踪、匹配移动与修补重建**：2D 平面跟踪/屏幕替换、3D 反求摄影机（Matchmove）、物体/面部网格跟踪（Geo/SmartVector）、威亚/穿帮擦除（Prep/Paint/Rig Removal）、净底贴片重建、AI 局部重绘/扩画（Inpainting / Outpainting）
     - **场景延伸、数字绘景与线性多通道合成**：2.5D 数字绘景（DMP）、天空替换、AOV 多通道重建（Beauty/Diffuse/Specular/Emission/Z-Depth）、深度合成（Deep Compositing）、实拍投影融合与接触阴影、HDRI 反射匹配、LED 虚拟制片（ICVFX）
     - **空气、天气与粒子/刚体/流体物理仿真**：体积雾/干冰/微尘、雨雪/玻璃水迹、烟火/爆裂/冲击波、刚体破碎（RBD）、流体飞溅（FLIP）、布料/毛发/群集/软体物理模拟、实拍物理特效融合（Practical FX）
     - **光学、镜头畸变与光效合成**：畸变去矫正与重叠加（Undistort/Redistort）、辉光/光晕/变形宽银幕眩光/星芒、色散/折射/焦散、热浪畸变、运动模糊（Motion Blur / Vector Blur）与光带拖尾
     - **模拟媒介做旧与数字故障/着色器**：胶片颗粒/划痕/片门微抖/烧灼、VHS/CRT 扫描线、数据融化（Datamoshing）/像素排序/马赛克、伪彩/热成像/夜视/全息线框
     - **空间变形与时间重构合成**：透视/镜像/极坐标形变、同屏分身/多曝叠像、时间切片（Slit-Scan）、光流补帧/变速重定时、局部冻结（Cinemagraph）
     - **AI 与当代前沿合成管线**：生成式重照明（Relighting）、单目深度估计驱动合成（Z-Depth Relight/DOF）、神经辐射场/3DGS 实拍场景融合合成
   - **硬边界 ≥8 条**（继承基线 6 条：转场、动效与运动、灯光/影调与调色、三维与空间、程序化视频与创意编程、视频类型与整片风格；补充至少：摄影与镜头语言、剪辑手法与节奏、色彩与材质）。
   - **首轴低耦合硬红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车；非通用单枚举占比尽量 `≤50%`（严禁 `>80%`）。

2. **全量防衰减与工程硬契约（一条违反即打回！）**：
   - **新词 ID 严格从 `W1851` 起连续递增**，零重号、零跳号；100% 保留全部 `55` 个基线旧词原 `Wxxxx` ID。建议展开至 **`~95–115` 活词条**（视真正独立 VFX/合成机制而定，宁精勿凑）。
   - **新词质量红线**：`signs` 必须满配 **4 条**具体可辨特征；`aliases` 均值 **`≥4.5` 个/新词**；`mediaNeed` **100% 覆盖全部新词**（直接写具体处理前后对照/合成拆解样片规格，**禁加 `待补：` 前缀、禁含内部 ID**）。
   - **`AXES` 契约铁律**：每个 `AXES[k]` **必含 `"dims": [...]` 列表（严禁用 `"group"`！）** 与非空 `"ask"` 引导提问。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F10-v2/{tid}"`）、`"params"`（统一中文键 `[{"名称","范围","调了会怎样"}]`，严禁用 `knobs` 或英文键）。
   - **防错位铁律**：每条 `near` 显式写 `"id"` 和 `"name"`，在 `migrate_f10.py` 强制校验一致与 `NEW↔LEG` 双向 `near` 100% 对称。
   - **权威来源铁律**：每条新词 ≥2 个不同独立域名 host 且 100% 精准对题、零根首页、零 404/过时版本；`SRC` Top 3 主机占比 **`< 65%`**、零未使用键（优先 Foundry Nuke 文档、SideFX Houdini 文档、ACES/OpenColorIO/Cryptomatte 规范、Blender VFX/Compositor 文档、Adobe After Effects 文档、fxguide、Wikipedia 精准条目、arXiv 神经渲染/抠像/重照明论文等；尽量减少易 403 站点比例）。
   - **安全迁移脚本 `migrate_f10.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`，`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；`past.json` **严格写入顶层词条 ID `past[wid][str(old_rev)] = snap`**；保留 `legacy_map` 的 `pairs`/`displayMode`；输出 `08_旧分类迁移映射.csv`；检测线上 `10.json` `v>=2` 默认拒绝覆写（`RC=2`）。
   - **文档 100% 机生同步**：`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 必须由 Python 脚本直接从 `migrate_f10.build_new_f10()` 生成；`01_现状诊断.md` 须如实反映基线 `6/16/5/6/55`；`07_真实案例验证.md` ≥20 个真实知名电影/剧集/广告 VFX 与合成拆解案例（含 ≥8 个 `[H]` 独立留出样本）。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F10/`）
1. `01_现状诊断.md`–`07_真实案例验证.md`
2. `f10_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f10.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F10/migrate_f10.py --dry-run`（若沙盒 `.venv/bin/python` 受限，自动回退 `python3` 并注明）
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 10`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、首轴 `NMI`、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单及待核实项，**最后一行严格写 `DONE`**。
