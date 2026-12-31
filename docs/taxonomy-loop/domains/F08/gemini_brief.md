# F08「动画艺术与表现形式（Animation Art & Performance）」专业分类体系重构任务书（外包至本机 Gemini App）

## 一、目标与背景
请以资深动画导演、定格/二维/实验动画艺术史学者与角色表演指导的综合视角，独立完成 AI Video Studio 创作灵感库 **F08「动画艺术与表现形式」** 的深度专业重构。

当前 F08 基线（`docs/taxonomy-loop/baseline/atlas/08.json`）：
- `6 大类 / 16 小类 / 5 通用轴 / 7 条硬边界 / 50 旧词（W1283–W1298、W1324–W1357）`
- 现有资产：`57` 条挂链关系（`56` 个唯一资产）
- **核心测试保护 ID**（`tests/test_look_p5_atlas.py:95` 明确引用，**严禁删改 ID、严禁改变 `field=="08"`**）：**`W1298`（物件拟人表演）**。
- **特别提醒（跨库去重边界）**：基线 F08 中存在若干与 F07（动效与运动设计）相邻或交叠的概念（如 `W1337 反向动力学IK解算`、`W1356 群聚游动避障`、`W1330 无缝多层视差滚动`、`W1345 弧线运动轨迹`、`W1346 慢入慢出间距控制`、`W1343 待机微动与呼吸循环`、`W1291 预备蓄力动作`、`W1294 延迟跟随与重叠`）。**严禁删除这些旧 ID！** 请在 F08 语境下清晰强化它们面向「**角色表演、生物体魄、动画工艺与叙事演艺**」的侧重，并在 `avoid` / `BOUNDARIES` 中划清与 F07（通用 UI/图形/排版运动曲线）的边界。

## 二、安全边界（最高红线）
- **仅允许读写**：`docs/taxonomy-loop/domains/F08/` 目录内的文件。
- **只读参考**：`docs/taxonomy-loop/baseline/atlas/08.json`、`docs/taxonomy-loop/DOMAIN_BOUNDARIES.md`、`docs/taxonomy-loop/QUALITY_STANDARD.md`、`docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`、`docs/taxonomy-loop/domains/F07/`（仅参考工程契约与 `migrate_f07.py` 原子写盘范式，**严禁照抄大类/小类/维度名**！）。
- **严禁触碰**：`library/`、`library/atlas/08.json`、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启动/停止 `4173`/`4199`/`4301` 任何服务；严禁执行 `git commit/push`；`migrate_f08.py` **只允许运行 `--dry-run`**。

## 三、专业研究与独立分类设计要求
1. **彻底独立设计（拒绝 9 大类 / 6 轴套皮与趋同）**：
   - 根据动画艺术与表演工艺自身知识逻辑，独立设计**大类数、小类数、专属正交轴（6 轴）与跨领域硬边界（≥8 条，完整继承基线 7 条并补充至少 F13 剪辑 / F17 声音 / F04 字体或 F15 整片风格相关边界）**。
   - **必须覆盖的核心专业知识域（但不得限于此）**：
     - 传统二维手绘与赛璐璐工艺（铅笔清稿/纸上逐帧、无纸数字逐帧、赛璐璐多层叠拍、多平面摄影机 Multiplane、原画/一原二原/中间画、限帧/一拍二/一拍三/Sakuga 作画爆发）
     - 定格动画与物理材料工艺（黏土定格 Claymation、球窝骨架偶动画 Armature/Stop-motion、替身打印换脸 Replacement、纸雕剪纸多平面 Cutout、皮影戏/剪影动画 Silhouette、玻璃油彩/粉彩、沙画、针幕 Pinscreen、真人定格 Pixilation、微缩实景摄影）
     - 实验动画与非传统媒介（直接在胶片刻画/彩绘 Drawn-on-film、定格刮蜡/碳粉炭笔擦除、实物拼贴/现成影像 Found footage、抽象几何交响 Visual music）
     - 三维风格化动画与混合媒介工艺（三维角色关键帧表演、非写实渲染融合手绘逐帧、2D/3D 混合实拍、毛毡/织物/木偶 CG 模拟工艺、抽帧美学）
     - 角色表演、演技与肢体力学（迪士尼 12 原则的角色表演侧、表演节拍 Beats、潜台词微表情与眨眼顿拍、重心/重量感/惯性、口型音素 Viseme、面部 Blend Shapes、接触点空间切换、群戏/双人互动戏）
     - 数字绑定与动作驱动（二维纸偶 Cut-out Rig/变形网格、转描 Rotoscoping、动作捕捉 Retargeting 与手工精修、程序辅助动画）
     - 当代世界动画美学流派（经典好莱坞橡皮管 Rubber Hose、UPA 现代扁平风格、日本有限动画与作画 Sakuga、欧洲/东欧作者定格与诗意实验、中国水墨/剪纸/木偶民族动画学派、独立短片粗犷铅笔/素描风）
   - **首轴低耦合硬红线**：`NMI(first_axis, group) < 0.70`；全维签名零撞车；任意单枚举覆盖率尽量 `≤ 50%`（严禁 `> 80%`）。

2. **F06 + 横向审计 #2 防衰减硬契约（一条违反即打回！）**：
   - **新词 ID 严格从 `W1769` 起连续递增**，零重号、零跳号；100% 保留全部 `50` 个基线旧词原 `Wxxxx` ID（`W1283–W1298`、`W1324–W1357`）。建议合理展开至 **`~90–105` 活词条**（即新增 ~40–55 个有实质独立价值的新词，不凑数也不保守收缩）。
   - **新词质量防衰减红线**：
     - **`signs` 必须满配 `4` 条**（具体可辨认的专业视觉/工艺特征，禁空泛套话）！
     - **`aliases` 均值 `≥ 4.5` 个/新词**（覆盖中文专业名、英文名、俗称、行业简称、代表学派/工具名）！
     - **`mediaNeed` 100% 覆盖全部新词**：直接写具体动态/对照制作规格（如 `"4 秒 24fps/12fps 对照样片，展现……"`），**禁加 `待补：` 前缀，禁含 `N/S/E/W/F` 内部编号**！
   - **`AXES` 契约铁律（严禁重犯 F06/F07 错写 `group`！）**：
     - 每个 `AXES[k]` **必须**包含 `"dims": [...]` 列表（`look_atlas.py` 只读 `dims`！**严禁用 `"group"`**）、`"ask"` 非空中文引导提问、`"one": True/False`、`"name"`、`"values"`。
   - **词条必填契约**：每条新词必含 `"axis"`（首轴键名）、`"sourceKey"`（`f"F08-v2/{tid}"`）与 `"params"`（统一中文键 `[{"名称", "范围", "调了会怎样"}]`，严禁用 `knobs` 或英文键）。
   - **严禁盲猜 `near.id` / `related`**：写完所有批次前用 Python 打印全量 `id -> name` 表；每条 `near` 显式写 `"id"` 和 `"name"`，并在 `migrate_f08.py` 强制校验一致与 `NEW↔LEG` 双向 `near` 100% 对称。
   - **零泄露与纯净中文**：对外字段（含 `boundaries`/`mediaNeed`）零 `W/F/N/S/E/V/C` 编号、`注：`、`待补`、`TODO`；`name` 纯中文简洁无尾随英文括号；零日文异体字/错别字。
   - **权威来源铁律**：每条新词 ≥2 个不同域名 host 且 100% 精准对题、零根首页、零 404/过时版本；`SRC` Top 3 主机占比 **`< 65%`**、零未使用键；**控制 `en.wikipedia.org` 比例，优先引入权威机构/博物馆/学术/软件文档**（如 Academy/Oscars、Britannica 避开 403、NFB 国家电影局、MoMA/Tate/V&A、Disney/Pixar/Aardman/Laika/Cartoon Brew/Animation World Network、Blender Grease Pencil / OpenToonz / Dragonframe / Toon Boom 官方文档、arXiv/SIGGRAPH 经典论文等，尽可能自测可达）。
   - **安全迁移脚本 `migrate_f08.py`**：使用 `sys.path.insert(0, str(ROOT))` + `from tools import look_atlas as atlas, look_library as lib`，`with lib.lock(ROOT):` + `atlas._write` + `lib._cache._atomic_write_json`；`past.json` **严格写入顶层词条 ID `past[wid][str(old_rev)] = snap`**；读取保留 `legacy_map` 的 `pairs`/`displayMode`；自动输出 `08_旧分类迁移映射.csv`；检测线上 `08.json` `v>=2` 默认拒绝覆写（返回码 `2`）。
   - **文档 100% 机生同步**：`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md` 必须由 Python 脚本直接读取 `migrate_f08.build_new_f08()` 自动生成！
   - **`07_真实案例验证.md`**：≥20 个真实知名动画电影/短片/系列（含年份、导演/工作室，覆盖传统手绘/定格/实验/水墨/剪纸/日本作画/三维风格化等），含 ≥8 个 `[H]` 独立留出样本，词名与 `build_new_f08()` 100% 一致。

## 四、交付清单（落盘 `docs/taxonomy-loop/domains/F08/`）
1. `01_现状诊断.md`（必须如实反映基线 `6/16/5/7/50`）、`02_专业研究与参考来源.md`、`03_专业知识地图.md`、`04_完整分类体系.md`、`05_维度与筛选字段.md`、`06_分类边界与关联关系.md`、`07_真实案例验证.md`
2. `f08_schema.py`、`legacy_map.py`、`new_terms.py`（可拆 `new_terms_extra.py`）、`migrate_f08.py`
3. 交付前**必须亲自跑通以下两个命令并把完整输出贴入 `result.md`**：
   - `.venv/bin/python docs/taxonomy-loop/domains/F08/migrate_f08.py --dry-run`
   - `.venv/bin/python docs/taxonomy-loop/tests/audit_domain_draft.py --field 08`（要求 **`P0=0 | P1=0 | P2=0 | PASS`**）
4. `result.md`：汇总大类/小类/轴/边界/旧词/新词/总词数、小类分布、首轴 `NMI`、来源域名 Top 3 占比、两个校验命令完整输出、跨库关联清单（特别是与 F07/F06/F01 交叠说明）及待核实项，**最后一行严格写 `DONE`**。
