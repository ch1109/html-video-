# 任务书：AI Video Studio｜F06「三维与空间设计」专业分类体系全面重构

> 本任务依据 `full-director-spec.md`、`OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md` 及横向审计 #1 防衰减铁律下发给本机 Gemini App（Task 模式）独立执行。

---

## 一、任务目标与基线事实（只读参考：`docs/taxonomy-loop/baseline/atlas/06.json`）
将 **F06「三维与空间设计」** 升级为覆盖三维造型、建模拓扑、雕刻、空间构成、场景环境美术、产品/建筑可视化、角色造型、渲染管线与非真实感着色的独立多维专业知识体系。

### 现有 F06 基线事实
- 大类 **6 个**：`A` 几何造型与手作感、`B` 三维表面与着色管线、`C` 空间微缩与内部剖视、`D` 结构拆解与线框透视、`E` 场景陈设与叙事布置、`F` 美术母题、造型与连续性
- 小类 **12 个**：`A01`–`F02`
- 词条 **44 条**（全部 `state=own`，ID 区间 `W1264–W1323` 有跳号，务必读取 `baseline/atlas/06.json` 精确保留全部 **44 个原 ID**！）
- 现有硬边界 **10 条**（**必须全部保留，且 `boundaries[i]["相邻领域"]` 严禁带 `（Fxx）` 内部编号！**）：`图片与视觉艺术风格`、`平面设计与视觉传达`、`字体与文字`、`色彩与材质`、`视觉特效与合成`、`摄影与镜头语言`、`动效与运动`、`动画艺术与表现形式`、`灯光、影调与调色`、`视频包装与栏目`
- **测试保护**：`tests/test_look_p5_atlas.py:95` 引用了 `E076 -> W1298 demo (08)`，**严禁删改 `W1298` ID**。
- **挂链说明**：`V06` 物理库实际存的是旧版信息图表资产（均已挂在 F02），本轮默认 `NEW_LINKS = []`，严禁盲抢其他域 `demo`。
- **新词条起始 ID**：全局当前最大 ID 为 `W1686`，**F06 新增词条必须从 `W1687` 起严格连续递增**（零重号、零跳号）！

---

## 二、专业研究与独立分类要求（严禁抄袭 F01–F05 结构，严禁凑 `9/10 大类 + 6/7 轴`）
请以资深三维美术总监（Pixar / Blender / Houdini / Cinema 4D / Unreal Engine 视角）、建筑与空间设计学者、数字雕刻师与游戏环境美术指导视角独立研究（中英文双语资料）。

### 重点研究盲区与必辨边界
1. **建模方法与拓扑技术**：多边形硬表面建模（Sub-D 细分曲面、倒角权重 Bevel、布尔 Booleans）、NURBS 精确工业曲面、体素建模（Voxel）、数字雕刻（Digital Sculpting：ZBrush/动态拓扑）、程序化建模（Geometry Nodes/Houdini）、3D 高斯泼溅（3D Gaussian Splatting）与摄影测量扫描（Photogrammetry/LiDAR）、参数化建筑表皮（Grasshopper/Voronoi）。
2. **三维造型语言与几何风格**：低多边形（Low-Poly）/平面着色（Flat Shading）、高精写实硬表面（Kitbashing/Greebles）、等距微缩与沙盘（Isometric/Diorama）、体素像素方块、黏土手作软体/毛绒纤维、充气膨体/气球软雕塑（区分 F04 平面轮廓字！）、卡通三渲二/Cel Shading 与手绘笔触 NPR、白模/粘土检视渲染（Clay Render）。
3. **空间构成、建筑可视化与环境美术**：建筑剖面/透视剖屋（Cutaway/Section Box）、爆炸分解图与装配展开（Exploded View，区分 F02 平面信息图解）、线框叠层与 X 光透视（Wireframe/X-Ray）、模块化环境拼接（Modular Kits）、白盒灰盒关卡原型（Greybox/Blockout）、景深层次环境叙事（Environmental Storytelling）、粗野主义/极简清水/赛博巨构/东方园林室内外空间原型、无限镜屋与超现实非欧空间。
4. **渲染引擎、光照积分与非写实着色**：路径追踪（Path Tracing/GI 全局光照）、光栅化实时渲染（Real-time PBR/Lumen/Nanite）、次表面散射体积感/SSS 模型表现（区分 F05 纯材质物理定义）、环境光遮蔽（AO/Cavity）、卡通三渲二与半调网点着色、线稿描边轮廓渲染（Inverted Hull/Freestyle）、景深散景与微缩移轴模拟。
5. **产品/工业可视化与陈设叙事**：影棚无影棚拍（Cyclorama/Sweep）、悬浮拆解与核心剖视、CMF 组合渲染（区分 F05 单一材质定义）、场景道具年代磨损与生活叙事陈设（Set Dressing）、跨镜空间连续性与同景异时。
6. **核心硬边界（必须精准切分，与基线 10 条一致！）**：
   - vs **色彩与材质（F05）**：单一材质表面光学/肌理/IOR/PBR 基准归 F05；三维几何造型、建模拓扑、空间构成、场景搭建与渲染着色管线归 F06。
   - vs **视觉特效与合成（F10）**：流体/烟火/爆炸/破碎/粒子物理仿真与抠像合成归 F10；静态/结构三维空间造型与渲染风格归 F06。
   - vs **灯光、影调与调色（F12）**：布光光位光比与后期 LUT 调色归 F12；全局光照渲染管线（GI/Path Tracing/AO/Clay 白模）归 F06。

---

## 三、前置防错铁律（F04/F05 两轮返修经验全量固化）
1. **允许写入目录**：**仅限** `docs/taxonomy-loop/domains/F06/`；严禁触碰 `library/`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`、`4173/4199/4301` 端口或 `git commit / push`。
2. **首轴低耦合正交（`NMI < 0.70`）**：禁止首轴 1:1 复刻 `group` 大类；按本领域本质自然定大类数（如 8/9/11）与轴数（建议 **5–6 轴**或视需要，注意 `1440px` 宽下 6 轴单行显示最舒展，但绝不强凑！）。
3. **纯中文 `name` + 对外全字段零泄露**：`name` 禁末尾英文括号；`say/signs/plain/when/avoid/pairs/prompt/displayMode` 及 `boundaries[i]["相邻领域"]` 禁出现 `W/F/N/S/E` 编号、`待补`、`注：`；所有新词 `prompt` 必含 `【】` 槽位。
4. **`SRC` 零根首页 / 零 404 / 高多样性**：覆盖 Blender Docs、Houdini Docs、Unreal Engine Docs、ZBrush/Maxon、PBR Book、Kerbl et al. 3DGS、Wikipedia 具体条目、Tate、ArchDaily、Polycount Wiki 等多元权威源，严禁拿无关页面凑第二域名，Top 3 域名占比 `<65%`。
5. **科学数字核验**：涉及 3DGS（Kerbl 2023）、Nanite、Lumen、Sub-D Catmull-Clark（1978）、NURBS、体素、AO、Path Tracing（Kajiya 1986 渲染方程）等务必真实准确。
6. **双向 `near` 与迁移安全**：补齐 `NEW↔LEG`、`NEW↔NEW` 双向 `near`；保留 `W1298` 及全部 44 旧 ID，`rev += 1` 写 `past_patch`，重写 `doc["sample"]` 对齐新大类字母，保持 `doc["name"] = "三维与空间"`；`migrate_f06.py` 强制 `with lib.lock(ROOT):` + `v>=2` 默认拒绝覆写保护，仅运行 `--dry-run`。
7. **文档数字 100% 脚本实测同步**；跑通 `audit_domain_draft.py --field 06`（`P0=0 | P1=0 | P2=0`）与 `migrate_f06.py --dry-run`，写出 `result.md` 末行严格写 **`DONE`**。

---

## 四、交付清单（全部落盘 `docs/taxonomy-loop/domains/F06/`）
`01_现状诊断.md`、`02_专业研究与参考来源.md`、`03_专业知识地图.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`07_真实案例验证.md`（≥20 真实案例，含 ≥8 `[H]` 留出样本）、`f06_schema.py`、`legacy_map.py`、`new_terms.py`（及可选 `new_terms_extra.py`）、`migrate_f06.py`、`result.md`（末行 `DONE`）。
