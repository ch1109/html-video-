# S13 打磨阶段 P2：声音达标 — 任务（p2-tasks.md）

> 状态：**草案，待用户确认 Q1–Q5 后实施** ｜ 需求：`p2-requirements.md` ｜ 设计：`p2-design.md`

- [x] **T0 选型实测**（需 Q1 联网授权）
  - [x] 读两个候选的官方 LICENSE 和模型卡，确认授权；与检索不符就停下汇报
  - [x] 写安装脚本并安装；断网沙箱里各合成 TASK-20261208-01 脚本；记录设备（MPS / CPU）、耗时、字错率、字/秒、是否有原生语速参数
  - [x] 写进 `specs/S13-polish/evidence/p2-t0-tts.md`（两个都可用，都保留）；有一个不可用就只留一个
  - [x] 提交：`feat(S13-P2-T0): 本机中文 TTS 候选安装与实测`
- [x] **T1 合成流水线**：先写单测，再写 `tools/tts_local.py` + worker + `project.tts_local` + 上下文包说明
  - [x] 提交（2e0cc90）：`feat(S13-P2-T1): 本机 TTS 按句合成、语速控制、读音词表与回听质检`
- [x] **T2 来源标记与交付说明**：`resolve_project_audio`、审片徽标、DELIVERY.md
  - [x] 提交（与 T3 合并为 3175dce）：`feat(S13-P2-T2): 配音来源区分 AI 合成 / 占位 / 真人`
- [x] **T3 用户配音一步到位**（按 Q4）：`tools/voice_prepare.py`、派生文件指纹、`SCRIPT_MISMATCH`；e2e 补一步
  - [x] 提交（3175dce）：`feat(S13-P2-T3): 用户配音自动响度归一与对齐，原件不改`
- [ ] **T4 盲听**：`tools/listen_test.py`；生成 3–4 个版本的盲听页（已生成：现状占位 / Qwen3 / CosyVoice3）→ **等用户本人打分** → 结果写入证据
  - [x] 提交（4fbd009）：`feat(S13-P2-T4): 盲听页`；打分后另提交 `docs(S13-P2-T4): 盲听结果（用户本人评分）`
- [ ] **T5 收尾**：
  - [x] 写 ADR-016，记录选型和实测数据（用户评分一节待补）；
  - [ ] 按评分决定默认 TTS 引擎（用户本人分数不够时保留 `say` 为默认，并照实写明）；
  - [x] 更新 README、PROJECT.md 和 `decisions.md`；
  - [x] 全量回归（2026-12-10：pytest 全绿、min_regression 10/10、配方校验、注册表同步、e2e 含导入配音）
