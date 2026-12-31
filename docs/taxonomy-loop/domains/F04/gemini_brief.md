# 任务书：AI Video Studio｜F04「字体与文字设计」专业分类体系全面重构

> 本任务依据 `full-director-spec.md` 与 `docs/taxonomy-loop/OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md` 下发给本机 Gemini App（Task 模式）独立执行。你负责完成 F04 的深度研究、分类设计、词条展开、真实案例验证与迁移脚本预演（`--dry-run`）；主控代理将在你交付后执行三道独立严格验收（硬检脚本 + 独立反向审计 + 正式入库与 `4301` 实机验证）。

---

## 一、任务目标与背景
把创作灵感库 **F04「字体与文字设计」** 从当前粗糙的基线结构升级为与其专业复杂度相匹配、具备独立多维检索与创作教学价值的专业分类体系。

### 现有 F04 基线事实（只读参考：`docs/taxonomy-loop/baseline/atlas/04.json`）
- 大类 **6 个**：`A` 基础字形与气质、`B` 层级与双语混排、`C` 强调与手写批注、`D` 创意字形与轮廓、`E` 排印系统与专项文本、`F` 字幕排印与可变字体
- 小类 **12 个**：`A01`–`F02`
- 维度 **5 轴**（通用泛键 `dim1..dim5`）：`文字任务`、`字形骨架与气质`、`强调手段`、`排布方式`、`读屏条件`
- 词条 **46 条**（全部 `state=own`，ID 区间 `W1048–W1110` 有跳号，务必读取 `baseline/atlas/04.json` 获取全部精确 46 个 ID，**100% 原样保留！**）
- 现有硬边界 **7 条**（**必须全部继承并完善！**）：`动效与运动`、`视频包装与栏目`、`平面设计与视觉传达`、`构图与版式`、`剪辑手法与节奏`、`色彩与材质`、`三维与空间`
- 物理库 `V04` 共有 51 资产，当前已挂链 52 资产（含跨库关联），**1 条未入 F04 链的既有资产**：
  - `N937`（`气球字母膨体`，`sub=创意字形`）：将字符或符号三维挤出并施加内部气压鼓胀，留出热压封口细皱边与沿弧拉伸的金属反光带（目前挂在别处，请在 `result.md` 评估是否建议 `demo`/`near` 补挂至对应创意装饰字词条）。
- 已知测试保护：`tests/test_look_p5_atlas.py` 引用了 `W1071`（`S072 -> W1071`），**绝对禁止删除或改写 `W1071` ID**。
- **新词条起始 ID**：全局当前最大 ID 为 `W1565`，**F04 新增词条必须从 `W1566` 起严格连续递增**（零重号、零跳号）！

---

## 二、专业研究与独立分类要求（严禁抄袭 F01/F02/F03 模板）
请以资深字体排印学者、中文字体设计师（方正/汉仪/TypeSchool/Typotheque 视角）、国际排版师与影视字幕总监综合视角独立研究（中英文双语资料，如 VOX-ATypI、Robert Bringhurst《字体排印风格要素》、Ellen Lupton《Thinking with Type》、高桥善丸/小林章/厉致谦/刘育黎中文排印理论、GB/T 15834 标点规范、W3C CLReq 中文排版需求、OpenType Variable Fonts & Feature Tags、Netflix Timed Text Style Guide、BBC Subtitle Guidelines）。

### 重点研究盲区与必辨边界
1. **西文字体分类（vox-ATypI / Bringhurst 体系）**：旧体衬线（Old-Style/Garalde）、过渡衬线（Transitional）、现代衬线（Didone/Bodoni）、粗衬线（Slab Serif/Egyptian）、人文无衬线（Humanist Sans）、新怪诞（Neo-Grotesque/Helvetica）、几何无衬线（Geometric/Futura）、展示与装饰体、等宽与编程连字（Coding Ligatures）、手写体与花体（Script/Calligraphy/Blackletter）。
2. **中文字体与东亚汉字排印**：宋体/明朝体（现代新闻宋 vs 老宋/康熙字典体）、黑体（人文黑/几何黑/现代黑）、楷体与魏碑、隶书与篆书、圆体与综艺美术字、行书/草书/毛笔书法字、手绘涂鸦与民间匾额招牌体、竖排直书与避头尾规则（Kinsoku）、标点挤压（CLReq）、中宫/重心/布白/字面率核心特征。
3. **字形结构、微排印与层级规则**：字阶比例（Type Scale / 模块化音阶）、行高（Leading）与行长（Measure 45–75 字符）、字距（Tracking）与字偶距（Kerning）光学微调、基线网格（Baseline Grid）、孤行寡行控制（Widows & Orphans）、首字下沉（Drop Cap）、小型大写（Small Caps）与旧式数字（Oldstyle Figures）vs 表格等宽数字（Tabular Lining）、连字（Ligatures）与替代字形。
4. **可变字体与现代屏幕排印**：Variable Font 轴（`wght`/`wdth`/`opsz`/`GRAD`/`ital`/`slnt`）、光学尺寸（Optical Size）、流体响应字号（`clamp()`）、屏幕亚像素与小屏高可读设计、无障碍字体与阅读障碍友好字体（Hyperlegible/OpenDyslexic）。
5. **字体搭配与双语混排**：同族混排、反差搭配（衬线标题+无衬线正文）、中西文基线对齐与视觉字号补偿（通常英文缩放 88%–95% / 微调基线）、日韩汉字与中文混排注意事项。
6. **创意展示字形与实验排印（静态造型层面）**：镂空/轮廓/阴影/层叠、像素与点阵字、液态/膨体/扭曲/错位切块、反白与负形嵌字、立体挤出与透视字、沿路径排印、极简瑞士大字报排版（Swiss/Editorial Typography）、解构/实验粗野排印。
7. **影视标题与字幕排印规范（静态规则层面）**：Netflix/BBC 字幕安全行宽与断行（语义意群不断词）、字底处理（半透明底条/投影/描边对比度 WCAG AA）、双语字幕主次比例、片头电影感宽字距全大写标题、动态字效与花字组件边界区分（动态运动归 F07、包装框体组件归 F14、三维渲染材质归 F06/F05、字放画面哪个安全区归 F03）。

> **严禁机械凑数**，按领域真实专业复杂度决定合理的大类/小类/词条数量（参考区间约 8–12 大类、22–32 小类、90–145 活词条，但完全以专业科学性与不重复、不空薄为最高准则）。

---

## 三、外包安全边界（最高红线）
- **允许写入目录**：**仅限** `/Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/docs/taxonomy-loop/domains/F04/`。
- **严禁触碰**：`library/` 生产数据、`library/atlas/links.txt`、`library/atlas/past.json`、`workbench/`、`tools/`、`tests/`、`.workbench/library.json`；严禁启停 `4173/4199/4301` 端口；严禁执行 `git commit / push`。
- 你的 `migrate_f04.py` **只允许执行 `--dry-run` 预演**（验证全部断言通过），正式迁移由主控验收后执行。

---

## 四、12 条硬验收红线（主控将跑 `audit_domain_draft.py --field 04` + 两轮独立反向审计，不过即 `followup` 打回）
1. 强制简体中文，**严禁日文异体字**（如 `圧/図/気/説/関/応/変/実/広`）与错别字（如 `扣出`）。
2. `SRC` 字典 **0 根首页 URL**，全部必须是可核验具体条目页（如 Wikipedia 具体条目、W3C CLReq、MDN、Microsoft/Google OpenType 文档、Netflix Timed Text Style Guide、NN/G、IxDF 等）；每条新词 **≥2 个不同域名 host** 且主题高度相关；清理零引用 `SRC` 键。
3. `prompt`、`displayMode`、`say`、`plain`、`signs` **严禁泄露任何内部编号/待办**（如 `待补挂`、`N937`、`S072`）。
4. 完整继承并完善基线 **7 条硬边界**，`f04_schema.py` 的 `BOUNDARIES` 与 `06_分类边界与关联关系.md` 完全一致。
5. 独立设计专属大类/小类与 **5–7 个 F04 专属正交英文键名维度**（禁用通用 `dim1..dim5`，禁用复制 F01/F02/F03 维度名）。
6. **0 空壳小类**，**0 空薄小类（<3 词）**；每个小类名称和 `say` 承诺的内容必须真实存在对应词条。
7. 单选轴（`one: True`）严格单值；为规范/微排印参数类词条设置中性值，避免强塞错误风格标签；任何非必填通用值覆盖率 **≤80%**；**0 对全维度 100% 撞车词条对**。
8. 单域 `related` 只允许指向 F04 本域真实存在的 `Wxxxx` ID（跨库关联统一写入 `06_分类边界与关联关系.md`）；**新增词条零入度 = 0**。
9. **100% 保留基线 46 个旧 ID**（特别保护 `W1071`）；旧词 `rev += 1` 并将旧核心快照记入 `past_patch`；新词从 **`W1566`** 严格连续递增，零跳号零重号。
10. 新词 `near >= 1` 并自动按 `id` 回填 `name`；旧词本域内部缺 `id` 的 `near` 自动回填 `id`，跨库无 `id` 标记 `"cross": true`；重点近义词对拉开边界。
11. `aliases` 与 `plain` 全面覆盖创作者高频俗称、中英文、行业缩写与异写（如 `衬线体/宋体/明朝/无衬线/黑体/等宽/字距/行高/字偶距/避头尾/标点挤压/可变字体/连字/小大写/旧式数字/等宽数字/防抖数字/首字下沉/中英混排/字幕断行/底条/描边/空心字/毛笔字/手写体/膨体字/Helvetica/Futura/Bodoni/思源黑体/思源宋体/Fira Code`）。
12. `07_真实案例验证.md` 不少于 **20 个真实案例**（含至少 **8 个 `[H]` 独立留出样本**），严禁编造事实；所有文档中的大类/小类/词条数字必须与代码实测完全一致。

---

## 五、交付清单（全部写入 `docs/taxonomy-loop/domains/F04/`）
1. `01_现状诊断.md`
2. `02_专业研究与参考来源.md`
3. `03_专业知识地图.md`
4. `04_完整分类体系.md`
5. `05_维度与筛选字段.md`
6. `06_分类边界与关联关系.md`
7. `07_真实案例验证.md`（≥20 案例，含 ≥8 `[H]` 留出样本）
8. `f04_schema.py`（参考 `F03/f03_schema.py` 导出 `AXES`, `GROUPS`, `SUBS`, `BOUNDARIES`, `SRC`, `make_term`）
9. `legacy_map.py`（导出 `LEGACY_UPGRADE`，精确覆盖 `baseline/atlas/04.json` 全部 46 旧 ID）
10. `new_terms.py`（如拆分可增 `new_terms_extra.py`，均导出 `NEW_TERMS*` list）
11. `migrate_f04.py`（参考 `F03/migrate_f03.py`，支持 `--dry-run` 且不修改生产文件）
12. `result.md`：写入执行汇总（大类/小类/轴/边界/旧词/新词/总数、小类分布、执行 `migrate_f04.py --dry-run` 与 `audit_domain_draft.py --field 04` 的真实输出、对 `N937` 的挂链建议、跨库关联清单及待复核项），**最后一行严格写 `DONE`**。
