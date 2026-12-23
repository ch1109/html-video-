# 看片与中断续改

你可以在首页「等我处理」找到留有草稿的作品，或在「我的作品」点「有草稿」。暂停后点位置或拖动框选，再写意见。点「记下」后，草稿保存在项目里。它可以编辑文字，原来的成片版本、位置、范围和保留要求会随草稿一起保存。其他窗口改过的内容需要刷新核对。

播放时按 M 暂停并记意见。左右键逐帧查看，按住 Shift 每次移动一秒。用 ⌘ + Enter 或 Ctrl + Enter 保存草稿。重新打开同一版本时可点续看按钮。续看位置只保存在当前标签页，播放结束后会清除。写到一半还没点「记下」的文字，也只在当前标签页暂存。

提交后，制作端接手前显示等待。若当前制作对话已经结束，在项目对话里说「接着改」。要交给另一位制作人时，可以在修改中的意见下点「收回重派」。它会放回等待队列。仍在执行的任务要在原会话中停止。对照新版时可逐条确认或退回。系统保留已提交的修改说明与退回要求。

## 制作端

以下示例用虚构的项目编号和意见编号说明。CLI 与 MCP 共用操作名。工作台不自动启动制作进程。

~~~sh
.venv/bin/python tools/ops.py call feedback.resume --json '{"projectId":"BAY"}'
~~~

| 返回项 | 下一步 |
|---|---|
| ready | 用 claimArgs 作为 feedback.claim 参数，接手后查看 references |
| review | 核对原版与最新版，按用户意思决定如何迁移 |
| working | 先确定是否属于本次续做。按 claimId 分组，参考 baseVersion、框选位置、保留要求、上次改动和退回说明 |
| waitingForUser | 已经提交对比，等待用户决定 |

### 恢复剪辑范围与保留项

`feedback.resume` 和成功接手后的 `feedback.claim` 返回 `editing` 与 `preserve`。前者列出当前剪辑修订、帧率、总帧数、只读状态及工作台原始 `aiScope`。没有已保存时间线时返回空值。后者包括已提交且未忽略的保留要求，保留已确认项，过滤草稿和 Agent 自查。接手时只选一条意见也要核对全片保留项。

- 批注卡片和 `references` 的 `editing.interval` 按批注原版的剪辑修订定位。以整数帧表示 `[start, end)`，单点取一帧，区间向外取整，全片取原版总帧数。`current` 对应当前版本与修订，`historical` 需要核对新旧版本。缺少版本映射、快照或有效时间时返回 `unmapped`，保留原始意见。
- `clipIds` 是匹配时间和图层布局框的候选。框选支持旋转、缩放和位移，不判断像素透明度或遮挡。空间框选排除纯音频和隐藏轨。`uncertainIds` 标出需要在播放器核对的动画、几何关键帧或转场片段，`lockedIds` 包括轨道锁和片段锁。
- `scopeOverlap` 仅显示当前批注和有效交接范围的交集。`stale`、`invalid`、`unbound`、只读工程及历史定位均不推算授权。批注与保留框不会改变工作台授权。先用 `edit.get` 核对当前修订和交接范围，按原绑定用 `edit.plan` 预演，禁止把交集替换成新的 `scope`。遇到过期或无法核对的绑定请用户重新指定。

用户要求在线等候时可带 waitSec，单次上限 30 秒。批量回填按同一次接手分组，逐条写明实际改动。这里只填写已改好的条目。原批次其他条目可以继续制作。带同一组参数重新提交，已写入的条目会列入 alreadyFixed。

~~~sh
.venv/bin/python tools/ops.py call feedback.claim --json '{"projectId":"BAY","ids":["FB-001","FB-002"]}'
.venv/bin/python tools/ops.py call feedback.complete --json '{"projectId":"BAY","claimId":"替换为接手时返回的标识","version":"v002","fixes":[{"feedbackId":"FB-001","note":"减少开头水面亮斑。","change":{"startSec":0,"endSec":4,"viewSec":1.5,"kept":"船速和构图"}},{"feedbackId":"FB-002","note":"保留后半段船的运动。"}]}'
~~~

收到冲突提示时重新读取现场。成片须有新的版本和对应文件，摘要与项目导出记录一致。有人收回意见、更新了成片或改了说明时，整批本次写入会停止。保留区域在锁外抽样，抽样后会再校验一次意见和成片。单条旧流程依然能用 feedback.mark。返修结果还需同步关联任务的交付版本。
