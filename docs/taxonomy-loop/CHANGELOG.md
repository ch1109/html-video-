# 变更日志（CHANGELOG）

## 2026-12-30 — 终版分类体系精修与全局实机复验 PASSED（`GLOBAL-FINAL-POLISHED-18of18-v2`）
- **17/17「六零满分净域」全面达成**：`F02`（首轴升级 `组织机制 NMI=0.474`、`colls=0`、补 `W2231/W2232` 至 `144` 词）、`F04`（首轴升级 `画面层级职责 NMI=0.501`）、`F03–F08` 补 `238` 条 `mediaNeed` 与 `16` 条第 4 `signs`、`F09` 补 `40` 条第 4 `signs`、`F14` 清零 `42` 条英文 `video_demo`、`F03–F13` 补齐 4 字 `short` 短轴名、`4/4` 组重名与 `10/10` 处别名碰撞 100% 建 `cross:true` 消歧、`past.json` 无损合入至 **`1,453`** 顶层键（`non_W=[]`）。
- **检索引擎、1440px UI 与测试套件全面升级**：`tools/look_atlas.py` 透传 `short` 并对标题双字加权（`视觉层次`→`F03:W0783` Top1）；`tools/look_recommend.py` 精修 `NEGATION`（`不要鸡汤的科普` 保留 `科普`）；`look-browse.js` 实现 4 字短轴药丸、顶栏自动滚入视野、加载态防闪显 `1641` 项、`termHits` 置顶 12 张；`look-atlas.js` 支持跨领域 `near` 一键跳转；补齐 `FEEL_TEMPO_ZH/FEEL_DIR_ZH`；加固 `e2e_domain_verify.mjs` 的 `dimTrigger` 与 `J07 waitForFunction`。
- **全绿实机复验**：`look_atlas 2232/1446/24`、`check_taxonomy_integrity 01..18 PASS`、`check:visual:static 5/5`、`pytest look_* 498/498` + 快速契约 `74/74`、`4301` 实机 `F02/F04/F10/F14` **`4×31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、6 大跨领域任务 **`32/32` HTTP 200 且 `32/32`（100%）精准进 Top 12**、3 张终版截图亲眼核验通过（`GLOBAL-OBS-01/02` 与 `F10 filterOverflowX=0` 根治实证）；核销全部已闭环 P2 与 `HIST-01`；`LIB_SHA_RESTORED=OK`、`PORT_4301_LINES=0`。

## 2026-12-30 — 全局最终总验收 PASSED（`GLOBAL-FINAL-ACCEPTED-18of18`）
- **全库 8 份最终交付报告齐备**（`docs/taxonomy-loop/reports/final/01..08*.md`）：`01–05` 与 `08` 由 `@auditor-science` 机生落盘，`06`（全局审计与实机测试报告）与 `07`（全部待补素材清单）由 `@integrator` 机生落盘。
- **全量回归与完整性全绿**：`look_atlas 2230/1446/24`、`look_views 393/49`、`look_pages 1230`、`look_works 140`、`check_taxonomy_integrity --strict-fields 01..18` PASS、`check:visual:static 5/5`（0 违规，35ms）、**`pytest tests/test_look_*.py` `498/498` 全绿（`HIST-01` 专项与全量均实测 PASS！）**、`past.json` `1378` 键零污染、`links` `1446` 条零断链、`ops.py` 抽查 3/3 `pass`。
- **隔离端口 `4301` 实机验收**：`visual_design_gate --live` **`20/20 (WCAG AA 0/2441)`**、6 项跨领域真实创作任务 **`32/32` HTTP 200（`31/32` 目标域进 Top 12，均耗时 `717.4ms`）**、留存并亲眼核验 2 张全局实机截图（清理 1 张误路由废图），如实登记 `GLOBAL-OBS-01/02` 体验观察；`LIB_SHA_RESTORED=OK`、`PORT_4301_LINES=0`。

## 2026-12-30 — F18 选题、脚本与叙事重构 PASSED（18/18 全部单域收官！全库 2,230 词！）
- F18 从 `6 大类 / 14 小类 / 5 轴 / 44 词条` 升级为 **`7 大类 / 20 小类 / 6 条 4 字短轴 / 10 硬边界 / 90 活词条`**（保留全部 44 旧 ID + 新增 `W2185–W2230` 共 46 词，精确承接 5 项世界观移入概念 `W2221/W2222/W2223/W2224/W2226` 且零 `W0500–W0504` 泄露；首轴 `NMI=0.183`、全量最大 `0.5683/0.5690`、`collisions_6dim=0`、`asym_near=0`、`cross_near=7`、`aliases` 均值 `5.52`/新词 `5.04`、`41` 条来源严格去 `www.` 跨 `16` 主机 Top3=`31.71%`、Wiki=`9.76%`、新词来源均值 **`3.04`** 创全库新高！）。
- `@auditor-search`（#124）在迁入前精准截获 `migrate_f18.py` `past["18"]` 顶层键污染与自造锁 P0，`@producer`（#125）全面对标 F17 根治并补齐高频别名（`黄金三秒`/`节拍表`/`Save the Cat`），`#126` 终局复核 `PASS`。
- 同步更新 `tests/test_look_atlas.py:237` 旧断言（`6/14/20 → 7/20/90`）并在 `e2e_domain_verify.mjs` 新增 `"18"` 段 18 条真实检索用例。
- 全套验证：`FIRST_RUN_RC=0` / `SECOND_RUN_RC=2`、`look_atlas 2230/1446/24`、`look_views 393/49`、`look_pages 1230`、`look_works 140`、`check_taxonomy_integrity 01–18 PASS`、`ops.py call pass`（`W2222 硬科幻`）、`past.json` `1378` 顶层键无 `"18"` / `"18_v1_backup"`、`pytest 67/67`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`LIB_SHA_RESTORED=OK` 且 `PORT_4301` 零监听残留。
- 下一步：触发全库 18 域最终总验收与历史遗留项/跨库重名清扫。

## 2026-12-30 — F17 音乐与声音重构 PASSED + 横向审计 #5（F14–F16）PASS（17/18 完成！）
- 阶段性横向防衰减审计 #5（[CROSS_AUDIT_05_F14_F16.md](reports/CROSS_AUDIT_05_F14_F16.md)）结论 **`PASS`**（0 P0/0 P1 新生衰减）。
- F17 从 `5 大类 / 14 小类 / 5 轴 / 7 边界 / 64 词条`（全库最极端耦合 **`NMI=1.0000`**、`78%` 非对称 `near`）升级为 **`7 大类 / 21 小类 / 6 条 4 字短轴 / 10 硬边界 / 100 活词条`**（首轴 **`NMI=0.1302/0.1308`**、`collisions_6dim=0`、`asym_near=0`、跨 `F01–F16` 零主词重名 + 零别名碰撞、`40` 条来源严格去 `www.` 跨 `20` 主机 Top 3=`32.50%`、Wiki=`15.00%`、`avg_new_sources=2.72`）。
- 三道防线（`@auditor-science`、`@auditor-search` 与 `@integrator` 的 `look_atlas.py check`）精准拦截并 100% 根治：`state:"own"` 缺失、`boundaries` 4 键与 `sample` 3 键漂移、`dpa_prox/dpa_dict` `HTTP 500` 与 `shure` 软跳转（最终换 `blog.landr.com` 200 直达）、以及 36 新词 `sources[].says` 缺失，并永久固化进 `migrate_f17.py` 防 `F18` 复发。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 2184/1446/24`、`check_taxonomy_integrity 01–17 PASS`、`ops.py call pass`（`W1186 相位`）、`past.json` `1334` 顶层键无 `17_v1_backup`、`pytest 67/67`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 终局最后一域：**`F18`**（`W2185` 起，注意更新 `tests/test_look_atlas.py:237` 旧断言 `6/14` 并承接 5 项世界观移入概念！）。

## 2026-12-30 — F16 程序化视频与创意编程重构 PASSED（Top3=24.39% 断层新低！全库 2,148 词）
- 从 `5 大类 / 12 小类 / 5 轴 / 7 边界 / 37 词条`（全库最重 84+ 处内部泄露、`78.4%` 过载、`NMI=0.825`）升级为 **`7 大类 / 19 小类 / 6 条 4 字短轴 / 10 硬边界 / 84 活词条`**（保留全部 37 旧 ID + 新增 `W2102–W2148` 共 47 词，`framework_name_hits=[]` 五层解耦，首轴 `NMI=0.4496/0.4500`，`max_enum=58.3%`，`collisions_6dim=0`，`41` 条来源跨 **`20` 主机 Top 3=`24.39%`（断层新低！）**、Wiki=`9.76%`、`avg_new_sources=2.77`）。
- 经本机 Gemini App `16m22s` 完成初版 + 两轮独立审计（双 **0 P0**：`@auditor-science` 2 P1/2 P2、`@auditor-search` 1 P1/2 P2）清零后二次复核双 **`PASS`**：补齐 `生成艺术(W1358)`/`算法艺术(W1375)`（8/8 移入概念精确承接且零泄露）、修正《Body Paint》、修 `sp_vol` 双斜杠为 `HTTP/2 200`、`震荡→振荡`、`cross_near` 扩至 `9` 条。
- 顺手将 `e2e_domain_verify.mjs` `J08`/`REG F01` 路由等待升级为 `waitForSelector` 消除瞬时抖动。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 2148/1446/24`、`check_taxonomy_integrity 01–16 PASS`、`ops.py call pass`（`W1358`）、`past.json` `1270` 顶层键无 `16_v1_backup`、`pytest 67/67`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步触发阶段性横向防衰减审计 #5（F14–F16），并进入最后两域：`F17`（`W2149` 起）。

## 2026-12-30 — F15 视频类型与整片风格重构 PASSED（首次初版双审直通！全库 2,101 词）
- 从 `5 大类 / 16 小类 / 5 轴 / 11 边界 / 52 词条`（含 39 处内部泄露、`5` 组撞车）升级为 **`5 大类 / 16 锁定小类（16/16 全覆盖）/ 6 条 4 字短轴 / 12 硬边界 / 96 活词条`**（保留全部 52 旧 ID 含 `W1207` + 新增 `W2058–W2101` 共 44 词含 `W2070` 承接「纪实摄影」，首轴 `NMI=0.3532/0.3537`，`max_enum=56.2%` 历史最均衡，`collisions_6dim=0`，`Top3=32.43%` 再破全库新低，`avg_new_sources=2.77`）。
- 经本机 Gemini App `15m32s` 一次完成初版即获 `@auditor-science`（#84）与 `@auditor-search`（#85）**首次初版双审直通 `PASS`（0 P0 / 0 P1）**，顺手修正 `01` 基线 5 轴定性、`soc_slow` 升 `https://`、`fio_corp` 规范 slug 与 `02` 状态说明。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 2101/1446/24`、`check_taxonomy_integrity 01–15 PASS`、`ops.py call pass`（`W1154`）、`past.json` `1233` 顶层键无 `15_v1_backup`、**`pytest 67/67`（含 `test_look_p5_t08_zero.py` 16/16 小类全覆盖原生通过！）**、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过（中文 `displayMode` 与 6 条 4 字短轴完美）、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步进入 `F16`（任务书 `F16/gemini_brief.md` 已预研就绪，待填起始 ID **`W2102`**，完成后触发横向审计 #5 F14–F16）。

## 2026-12-30 — F14 视频包装与栏目重构 PASSED + 横向审计 #4（F11–F13）PASS
- 阶段性横向防衰减审计 #4（[CROSS_AUDIT_04_F11_F13.md](reports/CROSS_AUDIT_04_F11_F13.md)）结论 **`PASS`**（0 P0/0 P1 新生衰减）。
- F14 从 `6 大类 / 17 小类 / 5 轴 / 7 边界 / 54 词条`（基线 `NMI=0.870`、20 处边界泄露）升级为 **`8 大类 / 20 小类 / 6 条 4 字短轴 / 11 条硬边界 / 96 活词条`**（保留全部 54 旧 ID 含 `W1127`/`W1071` 硬锚点 + 新增 `W2016–W2057` 共 42 词，首轴 `NMI=0.2500/0.2530`，`collisions_6dim=0`，`avg_all_aliases=5.60`、`new_avg_sources=2.62`、`Top3=34.29%` 再破全库新低）。
- 经本机 Gemini App `15m38s` 一次完成初版 + 两轮独立审计（双 **0 P0**：`@auditor-science` 3 P1/2 P2、`@auditor-search` 1 P1/3 P2）清零后二次复核双 **`PASS`**：补第 11 条硬边界「转场」、补强 5 条 `cross:true` 跨界近邻、修复 `Q[MOGRT]`/`Q[安全框]`、区分 F1 Timing Tower 与 `W1144`、案例 24 具名化。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 2057/1446/24`、`check_taxonomy_integrity 01–14 PASS`、`ops.py call pass`（`W1068`）、`past.json` `1181` 顶层键无 `14_v1_backup`、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过（6 条 4 字短轴与 `分类 8/20` 留白充裕）、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步进入 `F15`（任务书 `F15/gemini_brief.md` 已预研就绪，待填起始 ID **`W2058`**，严守 `test_look_p5_t08_zero.py` 16 小类全覆盖硬锚点！）。

## 2026-12-30 — F13 剪辑手法与节奏重构 PASSED（全库突破 2,015 词！）
- 从 `6 大类 / 13 小类 / 5 轴 / 6 边界 / 50 词条` 升级为 **`7 大类 / 17 小类 / 6 专属正交轴 / 10 条硬边界 / 90 活词条`**（保留全部 50 旧 ID 含 `W0758 J 切`/`W0759 L 切` + 新增 `W1976–W2015` 共 40 词含 `W1991 档案影像拼贴剪辑`，首轴 `NMI=0.1471`、全表 8×8 双口径最大仅 `0.4713/0.4911`，`collisions_6dim=0`，`avg_all_aliases=5.54`）。
- 经本机 Gemini App 一次完成初版 + 两轮独立审计（`@auditor-science` 2 P0/3 P1/3 P2、`@auditor-search` 0 P0/3 P1/3 P2）精准清零后二次复核双 **`PASS`**：修正 `W1988`「辨证→辩证」、补齐 `05` 8×8 双口径 NMI 矩阵、修正 `review_notes` 4 条 ID↔词名错位、消除 `理性蒙太奇`/`平行剪辑` 别名抢排、`W1994` 补亚历山德罗夫、`07` 修正《惊魂记》78/52 与《2001》、4 条 Frame.io 标题对齐（`32` 条跨 `12` 主机 Top 3=`37.50%` 全库最优）、补强 5 条 `cross:true` 跨界近邻、`W0282`/`N073`/`N141`/`N145`/`N251` 全零泄露。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 2015/1446/24`、`check_taxonomy_integrity 01–13 PASS`、`ops.py call pass`（`W1988`）、`past.json` `1127` 顶层键无 `13_v1_backup`、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过（1440px 下 6 轴药丸与 `分类 7/17` 无裁切）、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步触发阶段性横向防衰减审计 #4（F11–F13）；`F14/gemini_brief.md` 已预研就绪（待填起始 ID **`W2016`**）。

## 2026-12-30 — F12 灯光、影调与调色重构 PASSED
- 从 `6 大类 / 13 小类 / 5 轴 / 6 边界 / 50 词条`（基线 `NMI=0.681`, `5` 组撞车）升级为 **`8 大类 / 19 小类 / 6 专属正交轴 / 10 条硬边界 / 91 活词条`**（保留全部 50 旧 ID 含硬锚点 `W1397: ("12", "色彩脚本", "F01")` + 新增 `W1935–W1975` 共 41 词，首轴 `NMI=0.1811`，`collisions_6dim=0`，`avg_all_aliases=5.59`、`avg_new_aliases=5.0`）。
- Mac 解锁后通过本机 Gemini App 一次完成初版，经两轮独立审计（`@auditor-science` 2 P0/4 P1/2 P2、`@auditor-search` 0 P0/2 P1/3 P2）精准清零后二次复核双 **`PASS`**：`work_stage` 升级为跨 A–H 正交「作用范围与控制粒度」使双口径 NMI 由 `0.6989/0.7223` 暴降至 `0.4058/0.4145`、全表 8×8 双口径最大仅 `0.5325/0.5478`；彻底清洗 4 处旧 `when` 泄露、`W0951` 补第 4 条 `signs`（91/91）、`mediaNeed=91/91`、`boundaries[3]` 与 F10 对称咬合、`07` 修正《第三人》/《寄生虫》Kevin Kang/《奥本海默》Halation、`ue_hdri` 升级与 3 条泛挂来源替换至 `37` 条跨 `11` 主机 Top 3=`43.24%`。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 1975/1446/24`、`check_taxonomy_integrity 01–12 PASS`、`ops.py call pass`（`W0948`）、`past.json` `1077` 顶层键无 `12_v1_backup`、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步进入 `F13`（任务书 `F13/gemini_brief.md` 已预研就绪，待填起始 ID **`W1976`**，完成后触发横向审计 #4 F11–F13）。

## 2026-12-30 — F11 摄影与镜头语言重构 PASSED + 横向审计 #3（F08–F10）落盘
- 阶段性横向防衰减审计 #3（[CROSS_AUDIT_03_F08_F10.md](reports/CROSS_AUDIT_03_F08_F10.md)）结论 `CONDITIONAL_PASS`（**0 P0、零质量衰减**，F10 9 字段均值 `844.6` 创全库新高）。
- F11 从 `6 大类 / 12 小类 / 5 轴 / 7 边界 / 47 词条`（基线 `NMI=0.856`, `9` 组撞车）升级为 **`8 大类 / 20 小类 / 6 专属正交轴 / 10 条硬边界 / 88 活词条`**（保留全部 47 旧 ID 含 `W0677` + 新增 `W1894–W1934` 共 41 词，首轴 `NMI=0.4666`，`0` 撞车，`avg_all_aliases=5.65`、`avg_new_aliases=5.0`）。
- 锁屏期间（`code: 18`）原地独立高质量构建，经两轮独立审计（`@auditor-science` 2 P0/3 P1/2 P2、`@auditor-search` 0 P0/2 P1/3 P2）精准清零后二次复核双 **`PASS`**：`07` 扩至 25 例去拼盘且史实精确、补齐 `mediaNeed=88/88` 与 `signs==4: 88/88`、`support` 新增 `不限支撑（画幅与光学属性）`、`camera_angle` 15 词互斥清零、`lens_char` 消除死枚举、清洗 30/47 旧词重复 `en` 别名、替换 8 词光学/FPV 精准源至 `47` 条跨 **`18` 独立主机**（全库新高）Top 3=`53.19%`、Wiki=`14.89%`。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 1934/1446/24`、`check_taxonomy_integrity 01–11 PASS`、`ops.py call pass`（`W1910`）、`past.json` `1027` 顶层键无 `11_v1_backup`、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`PORT_4301_LINES=0` 且 `LIB_SHA_RESTORED=OK`。
- 下一步进入 `F12`（任务书 `F12/gemini_brief.md` 已预研就绪，待填起始 ID **`W1935`**，严守 `W1397: ("12", "色彩脚本", "F01")`）。

## 2026-12-30 — F10 视觉特效与合成重构 PASSED
- 从 `6 大类 / 16 小类 / 5 轴 / 6 边界 / 55 词条` 升级为 **`8 大类 / 23 小类 / 6 专属正交轴 / 10 条硬边界 / 98 活词条`**（保留全部 55 旧 ID，`W0540` 保持 `01.json` `moved → 10` 零写入 + 新增 `W1851–W1893` 共 43 词，首轴 `NMI = 0.3035`，`collisions_6dim = 0`，`avg_new_aliases = 5.0`）。
- 经 Gemini App 外包初版 + 两轮独立审计（`@auditor-science` `CONDITIONAL_PASS` 3 P0/5 P1/4 P2、`@auditor-search` `CONDITIONAL_PASS` 1 P0/3 P1/3 P2）精准清零后二次复核双 **`PASS`**：补齐 55 旧词 `mediaNeed` 与 `W0863` 第 4 条 `signs`（98/98）、`07` 扩至 25 例并修正史实/去匿名化、清零 `pipeline_dependency` 互斥冲突并拆分 6 枚举、对齐 3 篇 arXiv 原文标题并替换 13 词牵强源至 `55` 条跨 `15` 主机 Top 3=`54.55%`（`51×200 + 4×Adobe 403`）、`migrate_f10.py` 改为 `past.json → 10.json → 08 CSV` 原子写盘、机生同步 `02/04/05/06/08` 并披露全量 NMI 矩阵。
- 全套验证：`audit_domain_draft 0/0/0`、`RC=2` 防覆写守卫、`look_atlas 1893/1446/24`、`check_taxonomy_integrity 01–10 PASS`、`ops.py call pass`（`W1855`）、`past.json` `980` 顶层键无 `10_v1_backup`、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过、`lsof -i :4301` 为 0 行且 `.workbench/library.json` 无损还原。
- 下一步触发阶段性横向防衰减审计 #3（F08–F10）；`F11/gemini_brief.md` 已预研就绪（待填起始 ID **`W1894`**）。

## 2026-12-30 — F09 转场效果重构 PASSED
- 从 `6 大类 / 16 小类 / 5 基础轴 / 5 边界 / 41 词条` 升级为 **`8 大类 / 21 小类 / 6 专属正交轴 / 10 条硬边界 / 80 活词条`**（保留全部 41 旧 ID 含受保护 `W0568` + 新增 `W1812–W1850` 共 39 词，首轴 `NMI = 0.2068`，`collisions_6dim = 0`，`avg_new_aliases = 5.1`）。
- 经 Gemini App 外包（`15m10s`，`exit 0`）+ 两轮独立反向审计（`f1a25472` `REJECT` / `9f9a2189` `CONDITIONAL_PASS`）清零全部 P0/P1/P2（`W1812` 正名、重写 4 旧词矛盾 `say/params`、替换/增补 13 条 HTTP 200 权威源至 `45` 条跨 `15` 主机 Top 3=`53.3%`、修 `01` 基线定性与 `07` 史实错配、拆细 `shot_prerequisite`/`tech_pathway`/`visual_anchor`、全量双向 `near` 与重名别名清零、机生同步 `02/04/05/06` 披露全量 NMI 矩阵）。
- 同步更新 `tests/test_look_atlas.py:234-265` 4 处旧 F09 断言；全套验证：`audit_domain_draft 0/0/0`、`look_atlas 1850/1446/24`、`check_taxonomy_integrity 01–09 PASS`、`ops.py call pass`（`W0568`）、`past.json` `925` 顶层键无污染、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 **`31/31`**、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过。
- `F10/gemini_brief.md` 已填入起始 ID **`W1851`**（探测当前 Mac 锁屏，待解锁派发或原地推进）。

## 2026-12-30 — F08 动画艺术与表现形式重构 PASSED
- 从 `6 大类 / 16 小类 / 5 泛轴 / 7 边界 / 50 词条` 升级为 **`7 大类 / 20 小类 / 6 专属正交轴 / 10 条硬边界 / 93 活词条`**（保留全部 50 旧 ID 含受保护 `W1298` + 新增 `W1769–W1811` 共 43 词，首轴 `NMI = 0.1156`，`collisions_6dim = 0`）。
- 经 Gemini App 外包（17 份交付落盘）+ 两轮独立反向审计（`0cc24332` / `884ab904` 均 `CONDITIONAL_PASS`，0 P0）后清零全部 P1/P2（`W1348` `S116` 泄露与泄露扫描面扩面、`pipeline_effort`/`aesthetic_texture` 错标、`W1809` 水墨史实顺序 1961→1963→1988、替换 4 条弱相关源为 7 条实测 HTTP 200 权威源至 `47` 条跨 `15` 主机 Top 3=`44.7%`）；E2E 首跑再抓出 3 处别名漏检（`Lotte Reiniger` / `胶片直绘` / `Jan Svankmajer`）即时补齐重迁，`avg_new_aliases = 5.07`。
- 全套验证：`audit_domain_draft 0/0/0`、`look_atlas 1811/1446/24`、`check_taxonomy_integrity 01–08 PASS`、`ops.py call pass`、`past.json` 884 顶层键无污染、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 `31/31`、`visual_design_gate --live 20/20 (AA 0/2441)`、7 张截图亲眼核验通过。
- 同步在后台派发 F09「转场效果」给健康槽位 `sidebar.conversation.c_f6ee1e57cc22e8cf`（新词自 `W1812` 起），并起草 `F10/gemini_brief.md` 占位。

## 2026-12-30 — 阶段性横向防衰减审计 #2（F05–F07）整改闭环
- 独立只读审计员 `1a9fa367` 出具 [CROSS_AUDIT_02_F05_F07.md](reports/CROSS_AUDIT_02_F05_F07.md)：确认无研究深度衰减（F05 5字段 `415.6` / F06 `388.2` / F07 `373.5`，NMI `0.5637/0.3098/0.3923`，F07 新词来源 Top 3 `40.0%`）。
- 当场清零全部检出问题：`06.json/07.json` 与 `f06/f07_schema.py` 的 `axes.group→dims`；`F03` 9 处 `near.name` 失配与 `W1526/W1551` `mediaNeed` 内部编号泄露；`F06` 51 条新词具体化 `mediaNeed`；`F07:W1764` `震荡越位→振荡越位`；加固 `audit_domain_draft.py` 永久拦截 `axes.group` 漂移。


## 2026-12-30 — F07 动效与运动设计重构 PASSED
- 从 `6 大类 / 16 小类 / 5 泛轴 / 6 边界 / 54 词条` 升级为 **`7 大类 / 20 小类 / 6 专属正交轴 / 10 条硬边界 / 85 活词条`**（保留全部 54 旧 ID 含 `W0731/W0662/W0729` + 新增 `W1738–W1768` 共 31 词，首轴 `NMI = 0.3923`，`collisions_6dim = 0`）。
- 经 Gemini App 外包（`14m05s`）+ 两轮独立反向审计（`539a2393` CONDITIONAL_PASS / `b5fc8470` REJECT）后原地修复全部 P0/P1/P2（`migrate_f07.py` `tools.look_library` + `lib.lock` + 原子写盘 + `past[wid][str(rev)]` + 生成 `08_旧分类迁移映射.csv`、`W1738` 控制点/M3 曲线/Penner `c1`、`01` 基线重写、`W1756` 迁 `E01`、替换弱相关来源并补 6 条 HTTP 200 权威源至 `48` 条跨 `12` 主机 Top 3=`47.9%`、补齐 `prefers-reduced-motion`/`Lottie`/`Dynamic Type`/`View Transitions`/`弹簧阻尼`/`桑基图` 等别名）。
- 全套验证：`audit_domain_draft 0/0/0`、`look_atlas 1768/1446/24`、`check_taxonomy_integrity 01–07 PASS`、`ops.py call pass`、`past.json` 834 键无污染、`pytest 64/64`、`check:visual:static 5/5`、`4301` 实机 `31/31`、`visual_design_gate --live 20/20 (AA 0/2439)`、7 张截图亲眼核验通过。


## 2026-12-30 — F06 三维与空间设计重构 PASSED
- 从 `6 大类 / 12 小类 / 5 泛轴 / 44 词条` 升级为 **`8 大类 / 22 小类 / 6 专属正交轴 / 10 条硬边界 / 95 活词条`**（保留全部 44 旧 ID + 新增 `W1687–W1737` 共 51 词，首轴 `NMI = 0.310`）。
- 升级 `tests/audit_domain_draft.py` 新增 `axis`、`sourceKey`、`params` 中文键、禁用 `knobs`、扩展 `LEAK_RE`（`Vxx-xx/Cxx-xx`）与 `near.id/name` 一致性校验。
- 两轮独立反向审计（`93ebf3fc` / `a77c0124`）判 REJECT 后，因 Mac 临时锁屏由主控原地精准清零全部 P0/P1/P2（重写 Batch 2 21 处 `near.id` 与 ~40 处 `related` 错位、增补 `W1734` NeRF / `W1735` UV / `W1736` 置换 / `W1737` 服装毛发、修正 `W1714` 35.264° 等轴测与 `W1700` 焦散局限、解耦 Nanite、重构 `W1730` 与 F11 划界、拆分视角混拼、替换 404/500/4.27 旧源为 82 条 100% HTTP 2xx/3xx 权威来源跨 17 主机 Top 3=64.6%）。
- 全套验证：`audit_domain_draft 0/0/0`、`look_atlas 1737/1446/24`、`check_taxonomy_integrity 01–06 PASS`、`pytest 64/64`、`ops.py call pass`、`check:visual:static 5/5`、`4301` 实机 `31/31`、`visual_design_gate --live 20/20 (AA 0/2437)`、7 张截图亲眼核验通过。


## 2026-12-29 — F05 色彩与材质设计重构 PASSED（破 6 轴趋同标杆）
- 打破 9 大类 6 轴趋同，升级为 `10 大类 / 26 小类 / 7 专属正交轴（NMI=0.5637）/ 8 条硬边界 / 114 活词条`（保留全部 47 旧 ID 含受保护 `W0897` + 新增 `W1620–W1686` 共 67 词）。
- 经两轮独立审计 + `followup_round1.md` 修复 `W1669` 阿贝数、`W1637` ΔL+WCAG 1.4.11、`W1675` 图形眩晕、`wiki_albers` 404、`boundaries` 零 `Fxx`、补充 PBR/IOR/天目釉/硅胶 PVD/牛仔斜纹/液态玻璃 6 词并补齐双向 `near`。
- 同步完成横向审计 #1 的 F02/F03 存量 P0 回溯清洗（F02 根首页 78→0、去英文括号 28+22、正文泄露清零）。
- 隔离端口 `4301` 实机 `e2e_domain_verify.mjs --field=05` **31/31**、视觉门禁 **20/20 (WCAG AA 0/2441)**、`pytest` **84/84**。

## 2026-12-29 — F04 字体与文字设计重构 PASSED（首个 Gemini App 外包闭环）
- 按 `full-director-spec.md` 外包给本机 Gemini App 生产，经两轮独立反向审计 + `followup_round1.md` 返修（6 P0 + 6 P1 + 9 P2 全部清零）+ **80/80 SRC URL 联网探活全通**后正式入库。
- 从 `6 大类 / 12 小类 / 5 泛轴 / 46 词条` 升级为 `9 大类 / 23 小类 / 6 专属正交轴 / 7 条硬边界 / 100 活词条`（保留全部 46 旧 ID + 新增 `W1566–W1619` 共 54 词）。
- `migrate_f04.py` 增加 `lib.lock(ROOT)` 并发锁与 `v>=2` 防误覆写守卫；核实 `N937` 无字母不强挂 `W1601`。
- 隔离端口 `4301` 实机 `e2e_domain_verify.mjs --field=04` **31/31**、视觉门禁 **20/20 (WCAG AA 0/2441)**、7 张截图亲眼核验通过、`pytest` 76/76、`ops.py` 实测 pass。

## 2026-12-29 — F03 构图与版式设计重构 PASSED + 外包验收流水线建立
- 建立基于 `full-director-spec.md` 与 `gemini-app` MCP 的标准外包任务书模板 `OUTSOURCE_DIRECTOR_BRIEF_TEMPLATE.md`（12 条硬验收红线）与只读硬检脚本 `tests/audit_domain_draft.py`；已向本机 Gemini App 后台派发 F04（`20261229-211512`）。
- F03 从 `6 大类 / 11 小类 / 5 泛轴 / 41 词条` 升级为 `9 大类 / 21 小类 / 6 专属正交轴 / 7 条硬边界 / 91 活词条`（保留全部 41 旧 ID `W0773–W0813` + 新增 `W1516–W1565` 共 50 词）。
- 完成两轮独立 `research` 审计并全量闭环修复 P0/P1/P2（剥离 4 处内部编号泄露、修复日文异体字 `圧` 与 `扣出`、清零根首页 URL、`W1537` 重定义为 Notan 二元块面、`W1549` 迁 `E01`、`W1545` 迁 `D01`、`W0803` 反转 `G02`、精补 10 项高价值分支、新增工程中性枚举并收紧 `16:9` 至 48.4%）。
- 幂等补挂 4 条未入链 `V03` 资产（`N039/N174/S001/E012`，共 5 条关系），实现 `V03` 47 资产 100% 入链。
- 隔离端口 `4301` 实机 `e2e_domain_verify.mjs --field=03` **31/31**、视觉门禁 **20/20 (WCAG AA 0/2441)**、7 张截图亲眼核验通过、`pytest` 76/76、`ops.py` 实测 pass。

## 2026-12-29 — F02 平面设计与视觉传达重构 PASSED
- 从 `7 大类 / 16 小类 / 5 轴 / 54 词条` 升级为 `10 大类 / 30 小类 / 6 专属正交轴 / 142 活词条`（保留全部 54 旧 ID + 新增 `W1428–W1515` 共 88 词）。
- 旧 54 词 `rev` 递增并写入 `past.json` 快照；补挂 10 条既有 `V02/V06/V08` 漏链资产（`N916/N917/N918/N920/N921/N922/N923/N924/S032/S054`）。
- 完成两轮独立 `research` 子代理审计并全部闭环修复（修正 `Mid-Century` 误译、剥离内部 ID、补齐雷达图/日历热力/新艺术运动/无障碍/动态海报/目录版权页、精准化独立域名来源）。
- 同步更新 `tests/test_look_p5_atlas.py` 中 `W1395/W1396` 的新小类断言（`H02`/`J01`）。
- 隔离端口 `4301` 实机 `e2e_domain_verify.mjs --field=02` **31/31**、视觉门禁 **20/20 (WCAG AA 0/2441)**、F01 回归全绿。

## 2026-12-29 — Phase 0 初始化与共享底座修复
- 创建 `docs/taxonomy-loop/` 完整持久化工程目录及基线只读备份 `baseline/`。
- 实时采集并记录 18 域基线数据至 `BASELINE.md`（全库 1,427 词条、1,431 挂链、1,711 资产、`W0001..W1427`）。
- 修复 `tools/look_atlas.py`：`view()` 兼容字符串与数组 `dimValues` 计数；`keep` 增加 `pairs / displayMode / mediaNeed / related / plainDef`；`find()` 扩展英文/场景/维度值检索。
- 修复 `workbench/js/look-browse.js`：快速预览显示中文轴名；分类悬浮面板显示真实大类/小类与小类活词条计数；词条视图支持多字段空格分词 AND 搜索。
- 增强 `workbench/js/look-atlas.js`：`termView()` 渐进展示别名、推荐展示形态、常见组合与可点击关联词条。
- 新增 `docs/taxonomy-loop/tests/check_taxonomy_integrity.py` 全域完整性与历史 ID 兼容校验脚本。
