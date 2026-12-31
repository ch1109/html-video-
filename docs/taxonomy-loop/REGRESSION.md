# 回归验证记录（REGRESSION）

| 日期 | 阶段 | 范围 | 结果 | 关键指标 |
|---|---|---|---|---|
| 2026-12-29 | Phase 0 基线 | 全库静态与门禁 | PASS | `look_atlas`: 1427/1431/24；`look_views`: 393；`look_pages`: 1230；`look_works`: 140；`check:visual:static`: 5/5 (0 违规) |
| 2026-12-29 | F02 验收 | F02 + F01 回归 + 4301 实机 | PASS | `look_atlas`: 1515/1441/24；`pytest`: 76/76；`e2e F02`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-29 | F03 验收 | F03 + F01/F02 回归 + 4301 实机 | PASS | `look_atlas`: 1565/1446/24；`audit_draft`: P0/P1/P2=0；`pytest`: 76/76；`e2e F03`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-29 | F04 验收 | F04 + F01/F02/F03 回归 + 4301 实机 | PASS | `look_atlas`: 1619/1446/24；URL 探活 80/80；`pytest`: 76/76；`e2e F04`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-29 | 横向审计#1清洗 + F05 验收 | F05 + F01–F04 回归 + 4301 实机 | PASS | `look_atlas`: 1686/1446/24；NMI=0.5637；`pytest`: 84/84；`e2e F05`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F06 验收 | F06 + F01–F05 回归 + 4301 实机 | PASS | `look_atlas`: 1737/1446/24；NMI=0.310；URL 82/82；`pytest`: 64/64；`e2e F06`: 31/31；`visual_gate --live`: 20/20 (AA 0/2437) |
| 2026-12-30 | F07 验收 | F07 + F01–F06 回归 + 4301 实机 | PASS | `look_atlas`: 1768/1446/24；NMI=0.3923；Top3=47.9%；`pytest`: 64/64；`e2e F07`: 31/31；`visual_gate --live`: 20/20 (AA 0/2439) |
| 2026-12-30 | F08 验收 | F08 + F01–F07 回归 + 4301 实机 | PASS | `look_atlas`: 1811/1446/24；NMI=0.1156；Top3=44.7%；`pytest`: 64/64；`e2e F08`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F09 验收 | F09 + F01–F08 回归 + 4301 实机 | PASS | `look_atlas`: 1850/1446/24；`NMI=0.2068`；`Top3=53.3%`；`pytest`: 64/64；`e2e F09`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F10 验收 | F10 + F01–F09 回归 + 4301 实机 | PASS | `look_atlas`: 1893/1446/24；`NMI=0.3035`；`Top3=54.55%`；`pytest`: 64/64；`e2e F10`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F11 验收 | F11 + F01–F10 回归 + 4301 实机 | PASS | `look_atlas`: 1934/1446/24；`NMI=0.4666`；`Hosts=18`；`Top3=53.19%`；`pytest`: 64/64；`e2e F11`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F12 验收 | F12 + F01–F11 回归 + 4301 实机 | PASS | `look_atlas`: 1975/1446/24；`NMI=0.1811`；`Top3=43.24%`；`pytest`: 64/64；`e2e F12`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F13 验收 | F13 + F01–F12 回归 + 4301 实机 | PASS | `look_atlas`: 2015/1446/24；`NMI=0.1471`；`Top3=37.50%`；`pytest`: 64/64；`e2e F13`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F14 验收 | F14 + F01–F13 回归 + 4301 实机 | PASS | `look_atlas`: 2057/1446/24；`NMI=0.2500`；`Top3=34.29%`；`pytest`: 64/64；`e2e F14`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F15 验收 | F15 + F01–F14 回归 + 4301 实机 | PASS | `look_atlas`: 2101/1446/24；`NMI=0.3532`；`Top3=32.43%`；`pytest`: 67/67(含p5_t08_zero)；`e2e F15`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F16 验收 | F16 + F01–F15 回归 + 4301 实机 | PASS | `look_atlas`: 2148/1446/24；`NMI=0.4496`；`Hosts=20/Top3=24.39%`；`pytest`: 67/67；`e2e F16`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F17 验收 | F17 + F01–F16 回归 + 4301 实机 | PASS | `look_atlas`: 2184/1446/24；`NMI=0.1302`；`Top3=32.50%`；`pytest`: 67/67；`e2e F17`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | F18 终局验收 | F18 + F01–F17 回归 + 4301 实机 | PASS | `look_atlas`: 2230/1446/24；`NMI=0.183`；`Top3=31.71%`；`新词源=3.04`；`pytest`: 67/67；`e2e F18`: 31/31；`visual_gate --live`: 20/20 (AA 0/2441) |
| 2026-12-30 | 全局最终总验收 | 18 域全域 + 6 大创作任务 + 4301 | PASS | `look_atlas`: 2230/1446/24；`pytest look_*`: 498/498(`HIST-01` PASS)；`static`: 5/5；`visual_gate --live`: 20/20 (AA 0/2441)；`6任务API`: 32/32 HTTP200 (31/32 Top12) |
| 2026-12-30 | 终版精修 v2 复验 | 17/17 净域 + 检索引擎/UI + `F02/04/10/14` + 6 任务 | PASS | `look_atlas`: 2232/1446/24；`past`: 1453；`pytest`: 498/498 + 74/74；`E2E`: `4×31/31`；`visual_gate --live`: 20/20 (AA 0/2441)；`6任务`: **32/32 Top12(100%)**；`F10 overflowX=0` |
