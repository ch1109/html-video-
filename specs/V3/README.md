# AI Video Studio V3.0 本地候选版

[直接看片](../../quality/v3/index.html) · [找回草稿与继续返修](comfort.md) · [七阶段核验](../../quality/v3/STATUS.md) · [配音复听](../../quality/v3/listen.md)

在工程根目录执行 .venv/bin/python tools/workbench.py --open，选择「我的作品」看成片。想比较本次六条作品的初稿和改稿，也可以完整解压 [离线看片包](../../quality/v3/AVS-V3-screening.zip)，打开其中的 index.html。离线包供播放，工作台负责保存意见和验收。

## 从想法到试拍

可以直接在当前项目对话里描述用途、画幅、已有素材、想表达的变化以及需要保留的内容。也可以在工作台建单，将制作指令交给正在工作的会话。工作台独立运行时不会启动 AI。

制作端先选能说明创意的一段。无声作品可直接按动作、事件或画面安排节拍。自包含 HTML 只需项目本身用到的风格文件。历史项目中已有的风格说明和令牌文件仍参与检查。普通渲染、透明母版、完整性终检和用户验收各走原有流程。

以下命令从仓库根目录运行。试拍以帧为单位，示例取第 294 至 413 帧。输出保存在项目的 previews/takes，同样参数会更新试拍文件。

~~~sh
.venv/bin/python tools/brief.py --focus sketch --query '无人海湾的晨光'
.venv/bin/python tools/quick_take.py --project projects/P-TASK-20261216-01 --start 294 --frames 120
.venv/bin/python tools/brief.py --focus revise --project P-TASK-20261216-01
~~~

需要完整参考目录时使用 --focus full。试拍可用 --silent 只看画面，用 --width 960 缩小输出。依赖连续播放状态的场景必须回看整片。局部试拍从指定时间直接定位，无法还原先前所有绘制状态。透明工程用现有母版和三底检查判断透明效果。

本机素材可从项目、收件箱或素材库读取。下面的命令把自有成片在第 3 秒缩成预览图。另可把 thumbnail 换成 rgba 或 voice。相同来源重复准备时核验衍生文件，准备记录保留来源路径和填写的说明。使用素材时仍需单独核对授权。

~~~sh
.venv/bin/python tools/prepare_local.py projects/P-TASK-20261216-01 projects/P-TASK-20261216-01/exports/v002.mp4 thumbnail --second 3 --width 960 --attribution '原创样片'
~~~

## 提交和确认修改

1. 在看片页暂停。点一下定位，拖动可框选。选择一刻、区间或全片。勾选保留范围时，把要保持的细节写清楚。先保存草稿，写完一起提交。
2. 「等待接手」表示制作端还没有领取这条意见。「AI 修改中」表示已接手。当前制作会话能按项目等待。会话结束后，在这个项目对话里说「接着改」即可恢复。如果同时有几部片要改，请带上片名。
3. 制作端核对原片版本、区域、台词与退回说明，完成导出后回填新版和具体改动。在工作台打开「看改动」，对照两版，可切换声音、确认或退回。验收和正式交付由你决定。

制作端只读查询示例与主动接手示例分别如下。第二条会实际改变该项目符合条件的意见状态，只在确实要接手时执行。

~~~sh
.venv/bin/python tools/ops.py call feedback.inbox --json '{"projectId":"P-TASK-20261216-01"}'
.venv/bin/python tools/ops.py call feedback.claim --json '{"projectId":"P-TASK-20261216-01","waitSec":30}'
~~~

单次等待最长 30 秒，在线会话按约定续等。可用 ids 数组限定意见。claimed 中的意见已在修改中。review 中的旧版或来源不清的意见需要先核对。退回时核对上次修复版本。重新导出后使用 feedback.mark 标为 fixed，带新版本号和修改说明，再用 task.deliver 更新未验收的任务。旧交付记录保留。重新交付同一版本会被拒绝。

保留区域按画面相对坐标比对，单点取一帧，区间或全片取五个时间点，缩小到 96×54 检查平均色差。主体移动、局部小改和两版时长差异仍需并排观看。已确认案例只在原项目或用户指定的同风格范围提供参考。明确保存的偏好可以改写、暂停、删除。用户本次要求优先。

## 局部渲染、容量和恢复

用 [独立镜头示例](../../projects/P-TASK-20261216-03/output_video.html) 和 [合成基准](../../scripts/v3/bench.py) 查看声明方式。开发时用 tools.shot_cache.timeline 生成 JSON 标记，镜头的 frames 逐项匹配 plan/storyboard.json，画面只使用本镜参数、索引、时间和共享常量。每次定位自行完成该帧绘制。依赖其他镜头状态、外部资源、随机时钟或异步历史时请省去标记。检测规则只能排除常见情形，不能证明任意脚本都彼此独立。

缓存覆盖共享代码、交付参数、运行环境和画面素材。换混音时复用画面，重新混入当前声音。改变共享代码、关键依赖或开始帧会扩大重算范围。保留的无损片段可以在中断后复用。缺失或摘要损坏会重算。普通页面、串行工程、透明母版和指定其他输出格式沿用原渲染器。设置环境变量 AVS_SHOT_CACHE=0 可跳过镜头缓存，重新请求渲染。发生输入变化时先重做项目检查。

镜头缓存位于项目内的 .render-cache/shots-v1，容量可能超过成片许多倍。以下三条命令分别清点、预演保留 1024 MiB、手动执行。保留量设为 0 可以清空已验证的片段。镜头生成中会拒绝清理。只处理摘要匹配的片段和相应记录，先处理较早生成的片段。跳过损坏、链接、来源不明的文件。清理后首次渲染需要重建片段。

~~~sh
.venv/bin/python tools/render_cache.py --project projects/P-TASK-20261216-03
.venv/bin/python tools/render_cache.py --project projects/P-TASK-20261216-03 --keep-mib 1024
.venv/bin/python tools/render_cache.py --project projects/P-TASK-20261216-03 --keep-mib 1024 --apply
~~~

导出异常先看项目 checks 目录里的日志和最新成功版本。保留原项目和历史 exports，优先在副本中核对后重算。旧记录有五个文件缺少先前摘要，只能确认可读取。旧导演工程如含运行时钟，重导出可能产生细节差异。所有测试均在这台 Mac 的本地环境完成。
