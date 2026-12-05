# AI Video Studio V2.2

通用 Agent-First 视频创作工作室：**学习优秀作品的风格基因 → 面向新内容独立创作 → 忠实迁移与创造性演进 → 用实际视频验证质量**。质量优先，效率仅优化无效重复。所有已实现能力、适用范围与超越结论须真实验证。

- `AGENTS.md`：全局执行入口；`START_CODEX.md`：启动任务。
- `PRD.md`：完整产品基线；`system/DOCUMENTATION.md`：知识、资产和工程契约。
- `system/standards/style-genome.md`：核心学习、迁移、超越机制；`creative-profiles.md`：不同视频类型、时间轴与工具适配。
- 其余六个专项标准与五个工作流按需读取，`golden-examples/README.md` 定义审美范例。
- HyperFrames、FFmpeg、WhisperX 等是候选工具；没有单一工具、固定口播、固定画幅、固定场景配方或统一创作配额。权限、真实性、版权及明确预算不可越权。未验证的能力如实标记。

V2.2 保留 V2.1 原文件与版本；本目录是新的完整文档基线。合并前核对已有仓库，保护历史资产。详见 CHANGELOG.md。

## 已实测能力（S0，2026-12-05）

只列出经过真实运行验证的能力；细节、耗时和局限见 `system/decisions/ADR-001-s0-validation.md`。**技术通过不等于好看**：S0 样片只是技术冒烟，没有经过审美验收。

| 能力 | 入口 | 实测范围 |
|---|---|---|
| 环境自检 | `tools/studio.py doctor` | 12 项：Node、FFmpeg/ffprobe、Python、HyperFrames、Chrome、HyperFrames 遥测已关、三个对齐引擎、字体 sha256 |
| Token 编译与红线 lint | `tools/compile_tokens.py build\|lint\|zones` | 未批准字体、色板外颜色（hex/rgb/hsl/命名色）、字号越界或不在阶梯上，定位到文件:行 |
| 中文口播对齐 | `tools/align_audio.py --engine funasr` | FunASR fa-zh 强制对齐（停顿边界平均误差 46 ms）+ ASR 内容核对；WhisperX、hf transcribe 作为备选；全部可离线 |
| 时间轴与分镜校验 | `tools/emit_timing.py [--rebase]` | 整数帧左闭右开；镜头缺口/重叠、锚点漂移、字幕按词边界拆分且与脚本逐字一致、尾留上限、工程时长一致、motion 断言生成 |
| 合成检查 | `tools/hf_check.py` | HyperFrames check + 平台安全区升级为阻断 + 字幕带 + 运动断言 + 快照 + 稳态对比度（按帧号补采，绕开 HyperFrames 每次 5 个时刻的上限） |
| 门禁化渲染 | `tools/render.py` | 仅 checked 且检查报告与当前工程指纹一致时渲染；HyperFrames 0.10.15，1080×1920 竖屏，同一工程渲染结果逐字节一致 |
| 成片终检 | `tools/check_output.py` | 规格、帧数、完整解码、响度、真峰值、中段静音、首尾静音（50 ms 精度）、首帧空白、画面静止（排除颗粒）、成片 sha256 |
| 联系表 | `tools/make_contact_sheet.py` | 按镜头采样 + 转场 cue 加密采样，带 SMPTE 时码 |
| 项目状态机 | `tools/project_state.py` | 门禁基于真实产物；倒退须经 revising 并写原因 |
| 索引 | `tools/sync_registry.py` | 重复 ID、失效路径、授权缺失 |
| 违规注入回归 | `scripts/s0_injection.py` | 6 类违规 + 对照组 + 检查后改动，8/8 符合预期 |
| 独立 Reviewer | `tools/review_packet.py` + 干净上下文子代理 | 复核包含覆盖范围、注入反例、运动断言、尾留声明与渲染来源指纹；S0 进行了 4 轮（v004–v007）；只能看静态帧和音频包络，连续运动与听感无法验证 |

尚未实测（不可当作可用）：风格学习 / 参考片逆向、素材检索与生成、配乐与音效、非口播时间驱动、横屏/方屏、多 Scene 长片、`studio.py` 除 doctor 外的子命令。

隐私：所有第三方工具经 `tools/_privacy.py` 关闭遥测；HyperFrames 外传类子命令被拦截。
