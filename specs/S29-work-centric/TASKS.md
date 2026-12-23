# 任务台账

S29 进度的唯一来源。方案见 [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)，用例见 [ACCEPTANCE.md](ACCEPTANCE.md)。

## 状态

| 状态 | 含义 |
|---|---|
| 待开始 | 前置完成即可做 |
| 进行中 | 有人在做，备注写会话日期 |
| 待验证 | 代码已提交，用例没跑完或等用户看 |
| 已完成 | 用例通过，证据已填 |
| 阻塞 | 备注写原因和解除条件 |
| 暂缓 | 决定先不做，备注写重启条件 |

**更新规则**：开工改“进行中”；提交后改“待验证”并填提交号；用例通过后填证据再改“已完成”。证据写提交号、命令结果或 `evidence/` 下的文件。没有证据不能标已完成。需要用户本人做的，Agent 最多标到待验证。

## 任务

| 编号 | 任务 | 目标 | 建议来源 | 用例 | 前置 | 量级 | 状态 | 证据 / 备注 |
|---|---|---|---|---|---|---|---|---|
| T0-1 | 固化截图与指标基线 | 全部 | R-M2 | AC-0.1 | — | S | 已完成 | 8db5b71，`evidence/baseline/` |
| T0-2 | 修播放时间异常 | G4 | R-P0-05 | AC-0.2 | T0-1 | S | 已完成 | 5c21a99，端到端测试含逐帧前后各 1 帧 |
| T0-3 | 修重复阶段栏 | G4 | R-P0-04 N-05 | AC-0.3 | T0-1 | S | 已完成 | 5c21a99，端到端测试切换 50 次始终 1 条 |
| T0-4 | 修任务卡错位与封面文案 | G1 | R-Q1 R-A02 N-03 | AC-0.4 | T0-1 | S | 已完成 | 5c21a99，`evidence/stage1/tasks-*.jpg` 三种宽度 |
| T0-5 | 修返修用时 | G1 | R-A02 N-04 | AC-0.5 | — | S | 已完成 | 5c21a99，`tests/test_task_progress.py` |
| T0-6 | 连续切换自动测试 | G4 | N-06 | AC-0.3 | T0-2 T0-3 | S | 已完成 | 5c21a99，`tests/e2e_workbench.mjs` 通过 |
| T1-1 | 声音事件抽样听辨 | G2 | R-Q7 R-P1-10 N-02 | AC-1.1 | T0-6 | S | 待验证 | `evidence/audio-calibration.md`。等用户听 `evidence/audio-sample/index.html` 的 16 段 |
| T1-2 | 校准音量规则 | G2 | R-P1-10 N-02 | AC-1.2 | T1-1 | M | 已完成 | c5e970b，注入 4 类各 3 处全检出；真实声轨注入对比见校准记录 |
| T1-3 | 检查分四档并归并 | G2 | R-Q7 R-P1-10 | AC-1.3 | T1-2 | M | 已完成 | c5e970b，`tests/test_qc_explain.py` |
| T1-4 | 看片页按四档呈现 | G2 | R-Q7 R-P1-11 | AC-1.4 | T1-3 | M | 已完成 | c5e970b，端到端测试通过，`evidence/stage1/watch-1440.jpg` |
| T1-5 | 重新检查现有作品 | G2 | N-01 | AC-1.5 | T1-4 | S | 已完成 | 421 → 2 处请你听；成片校验值未变；旧报告在 `evidence/checks-before/` |
| T2-1 | 交回时申报改动区间 | G3 | R-P0-08 | AC-2.1 | T1-4 | M | 已完成 | 99299f6，`tests/test_v3_claim.py`：7 种不合法区间整批不写、旧调用与重试照常 |
| T2-2 | 确认页停在改动处 | G3 | R-Q5 R-A04 | AC-2.2 | T2-1 | M | 已完成 | c955370，端到端测试（先停在申报处、播完区间即停、旧意见不变），`evidence/stage2/confirm-*.jpg` |
| T2-3 | 用版本对比佐证 | G3 | R-P0-08 R-P2-04 | AC-2.3 | T2-2 | S | 已完成 | c955370，`tests/words_check.mjs` 各文案一例；《潮汐来信》第 2、3 版真实对比见 `evidence/stage2/README.md` |
| T2-4 | 显示 Agent 的修改理解 | G3 | R-AI5 | AC-2.4 | T2-1 | S | 已完成 | 99299f6 c955370，`evidence/stage2/plan-1440.jpg` |
| T2-5 | 人工剪辑整链回归 | G3 | R-Q6 R-P0-07 | AC-2.5 | — | S | 已完成 | c955370，`tests/editor_handoff.mjs`（剪辑台端到端测试通过）与 `tests/test_qc_explain.py` |
| T2-6 | 真实模型写入验证 | G3 | R-P0-09 | AC-2.6 | — | S | 已完成 | `evidence/stage2/agent-write-log.json`，在副本上由 Agent 经公开接口写入 |
| T3-1 | 统一状态计算 | G1 | R-P0-02 R-Q2 | AC-3.1 | T2-3 | M | 已完成 | 3e5c1e1，`tests/test_work_state.py`：14 行状态、优先顺序、特殊组合 |
| T3-2 | 最近活动 | G1 | R-P0-03 N-07 | AC-3.2 | T3-1 | S | 已完成 | 3e5c1e1，同上：只读不算，日志损坏或缺失时正常 |
| T3-3 | 各页改读统一状态 | G1 | R-P0-02 R-A02 | AC-3.3 | T3-1 | M | 已完成 | 3e5c1e1，`tests/e2e_work_state.mjs`：8 种状态下四处一致；新旧对照见 `evidence/stage3/README.md` |
| T3-4 | 中断提示与续接话 | G1 | R-Q1 R-P0-03 R-D02 | AC-3.4 | T3-2 T3-3 | S | 已完成 | 3e5c1e1，`tests/test_work_state.py`：45 分钟才提示，轮到用户不提示 |
| T3-5 | 附件中断测试 | G1 | R-P0-10 R-A01 | AC-3.5 | — | S | 已完成 | 4cf5386，`tests/e2e_work_state.mjs`：6 种中断；先复现 4 种重复，修后全过 |
| T4-1 | 作品外壳 | G4 | R-P1-03 R-Q4 R-V02 R-C01 | AC-4.1 | T3-3 | L | 已完成 | 15687e8，`tests/e2e_work_state.mjs` shell：五个模式往返版本与时间不变、三种宽度不溢出、画面区 844 px |
| T4-2 | 导航收到 5 项 | G4 | R-P1-01 R-A05 R-D01 R-D02 | AC-4.2 | T4-1 | M | 已完成 | 15687e8 c56739c，同上：14 个旧地址逐个打开正确 |
| T4-3 | 剪辑台往返定位 | G4 | R-P1-08 R-C03 | AC-4.3 | T4-1 | M | 已完成 | 15687e8，同上：移动过片段后往返误差 ≤1 帧；`tests/test_edit_locate.py` |
| T4-4 | 审片页功能盘点 | G4 | R-P1-04 R-C02 | AC-4.4 | T4-1 | S | 已完成 | c56739c，`evidence/review-inventory.md` |
| T4-5 | 审片功能并入看片 | G4 | R-P1-04 R-C02 | AC-4.4 | T4-4 | L | 已完成 | c56739c，`tests/e2e_work_state.mjs` shell 与 `tests/e2e_workbench.mjs`：专业工具四种画面、四个页签走通 |
| T4-6 | 首页待办优先 | G1 | R-P1-02 R-A01 R-V01 | AC-4.5 | T4-2 | M | 已完成 | dea523c，`tests/e2e_work_state.mjs` pages 与 attach：首屏控件真实数据 11 个（原 35）；`evidence/stage4/home-1440.jpg` |
| T4-7 | 作品卡精简 | G1 | R-A03 R-V01 | AC-4.6 | T4-2 | M | 已完成 | dea523c，`tests/e2e_work_state.mjs` pages：首屏控件真实数据 24 个（原 64），原有操作都在“⋯”里 |
| T4-8 | 画面来源标识 | G1 | R-P0-06 R-Q3 R-E01 R-E04 | AC-4.7 | T4-1 | S | 已完成 | dea523c，`tests/e2e_work_state.mjs` pages、`tests/test_board_images.py`：来源、旧脚本标识、离线审片页时间 |
| T4-9 | 创作方案与小样说明 | G1 | R-P1-05 R-P1-06 R-P2-05 | AC-4.8 | T4-1 | M | 已完成 | dea523c，`tests/test_tasks.py`、`tests/e2e_work_state.mjs` pages：有方案才显示，旧任务单照常 |
| T4-10 | 创作资产合并入口 | G4 | R-P1-12 R-B01 R-B03 | AC-4.2 | T4-2 | S | 已完成 | 15687e8，`tests/e2e_work_state.mjs` shell：资产旧地址都落在同一入口的对应页签 |
| T4-11 | 样式变量收敛 | G4 | R-P1-14 R-V03 | AC-4.9 | T4-6 T4-7 | S | 已完成 | dea523c，`tests/e2e_work_state.mjs` pages：8 处页面对比度 ≥4.5:1，只用键盘提意见并验收 |
| T4-12 | 交付状态说明 | G1 | R-F1 | AC-4.10 | T4-1 | S | 已完成 | 15687e8 dea523c，`tests/e2e_work_state.mjs` shell 与 pages：四种情况文案 |
| T5-1 | 处理 8 部待看作品 | G2 | R-P0-01 R-M3 N-01 | AC-5.1 | T1-5 | M | 待开始 | 用户本人 |
| T5-2 | 一条真实脚本走到验收 | 全部 | R-P0-01 R-M3 R-S02 | AC-5.2 | T4-5 T4-12 | M | 待开始 | 用户本人 |
| T5-3 | 汇总真实指标 | 全部 | R-M1 R-M2 R-D4 | AC-5.3 | T5-2 | S | 待开始 | |

## 暂缓

| 事项 | 建议来源 | 重启条件 |
|---|---|---|
| 创作记忆、意见归纳成偏好 | R-Q8 R-P2-01 R-P2-08 R-D3 | 用户存过偏好，或同类意见出现 3 次以上 |
| 系列与品牌规范 | R-P2-02 | 出现真实的系列作品 |
| 网页直接发起局部编辑 | R-P1-09 | 用户改变 ADR-013 |
| 智能跨画幅重排 | R-P2-07 | 出现同片多平台发布需求 |
| 镜头模板按目的筛选 | R-B02 | 用户反馈找不到模板 |
