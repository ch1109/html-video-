---
name: avs-talking-head
description: AI Video Studio 的中文口播剪辑路由：用户提供真人口播原片，需要按逐字稿粗剪（去重录、去口误、去停顿）、加字幕、加包装动效时使用。汇总 jinchenma-ai-video-editing、rnskill 视频类子集（third_party/skills，原样收录；rnskill 为 CC BY-NC，仅限非商用）。
---

# 中文口播剪辑（路由）

**先读 `third_party/skills/RULES.md`。** 口播剪辑不是本平台主线（平台主线是动效片、MG 和 HTML 视频），这里保留方法，供用户有真人口播素材时使用。

| 任务 | 读（路径相对 `third_party/skills/`） |
|---|---|
| 按审定逐字稿剪口播：剪重录、剪口误，按时间码改粗剪 | `jinchenma-ai-video-editing/SKILL.md` → `references/editing-rules.md`、`references/editing.md` |
| 字幕规范 | `jinchenma-ai-video-editing/references/captions.md`；`rnskill/skills/skill-captions/` |
| 口播包装（暗黑科技风组件、音效） | `jinchenma-ai-video-editing/styles/dark-tech/STYLE.md`、`components.md`、`render-rules.md` |
| 口播精剪流程、节奏 | `rnskill/skills/ai-jian-koubo/SKILL.md`、`rnskill/skills/chengfeng-videocut-skills/` |
| 视频制作导演流程 | `rnskill/skills/ra-video-production-director/SKILL.md` |
| 拼贴动效包装 | `rnskill/skills/editorial-collage-motion/SKILL.md` |

## 本平台落地
- **转写**：用平台已接入的 FunASR / WhisperX（经 `_privacy` 离线运行），不用云端 ASR。
- **审稿**：用本地 Markdown，不用飞书。
- **剪辑与包装**：
  - 剪辑决策写进项目分镜；
  - 包装动效在 hyperframes 或 html-director 中实现；
  - vendor 的 `scripts/talking_head.py` 等脚本只作逻辑参考，不直接运行。
- **许可**：rnskill 为 **CC BY-NC 4.0**，用于商业项目前须告知用户。

## 素材处理：抠像与超分（S8-J4c，本机离线）
- **抠像**：真人口播要做「人在前、动效在后」，或者产品图要去背景时使用。
  - 命令：`.venv/bin/python tools/matte.py --project projects/<PID> --input <项目内图片或视频> --name <名> [--model human|general] [--alpha-matting]`。
  - 模型：`human` 是 u2net_human_seg，用于人像；`general` 是 isnet-general-use，用于一般物体。
  - 输出：视频逐帧处理后编码为 ProRes 4444 带透明。
  - 速度：CPU 约 1 帧/秒（640 宽），长片先用剪辑点裁出需要的段落再抠。
- **超分**：素材分辨率不够时使用。
  - 命令：`.venv/bin/python tools/upscale.py --project projects/<PID> --input <...> --name <名> [--model photo|anime|animevideo] [--scale 2|3|4]`。
  - 模型：`photo` 用于实拍，固定 4 倍，浅色底会略微偏暖；`anime` 用于插画和扁平图形，固定 4 倍；`animevideo` 用于动画视频，可选 2、3、4 倍。
  - 透明 PNG 处理后保留 alpha；视频输出 H.264 并保留原音轨。
- **授权**：两者的产物授权都继承源素材的 `assets.json` 授权。源素材未登记时标为 `unverified`，商用成片会拦截。
- **权限**：工作台 Agent 没有这两个命令的权限。写在 notes 里，由用户执行。
