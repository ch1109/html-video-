# 人机协同剪辑台

从「我的作品」「制作进度」「分镜」或「看片」进入剪辑台。重启时在仓库目录执行 `.venv/bin/python tools/workbench.py --port 4187 --open`。浏览器入口为 `/assets/editor/index.html?project=项目编号`。工作台按需从仓库锁定的依赖构建 React 页面。安装依赖用 `npm ci`，类型检查用 `node_modules/.bin/tsc -p workbench/editor`。

**快捷键**　点顶栏的键盘图标查看当前按键。输入框、下拉框、可编辑文本和弹窗内保留原有按键行为。输入法组字期间暂停剪辑命令。Delete 和 Backspace 只删除当前片段，保留空隙。按住方向键可连续逐帧定位。Windows 和 Linux 用 Ctrl 代替 ⌘。

**接手剪辑**　拖动标尺定位，空格播放或暂停，左右键逐帧，I 和 O 设置循环区间的首末帧，Esc 清除循环和选中状态。S 在播放头分割，Delete 删除，⌘Z 撤销，⇧⌘Z 重做。片段两端可以裁剪。打开「时间与关联」给多个片段填写同一关联组，开启关联后一起移动。属性右侧菱形在播放头添加或移除关键帧。属性输入停顿约 650 毫秒、离开输入框或结束拖动时提交。顶部显示「待保存」「保存中」或「已自动保存」。导出会等待属性保存成功，使用最新提交的修订生成新版本。胶片按钮试渲染循环区间或全片。

**时间线标记**　定位播放头，点缩放按钮旁的书签图标，输入名称后按回车。同一帧再次保存会重命名。点标尺上的金色书签或列表中的名称可跳转，点列表中的垃圾桶删除。标记固定在绝对帧号，剪短后超出片长的标记留在列表中，恢复片长后可以再次跳转。标记按工程保存在当前浏览器，刷新保留，清除站点数据会丢失。标记不写入成片、工程历史或交付备份。

**复制与粘贴**　单选或多选片段后点「复制」，移动播放头再点「粘贴」。也可用 ⌘C / ⌘V 或 Ctrl+C / Ctrl+V。片段暂存在当前剪辑页，刷新后清空，不读写系统剪贴板。输入框保留文本快捷键。「紧接复制」按钮直接在所选片段最晚的结束位置添加一组副本。

每次粘贴把最早的片段对齐播放头，保留原轨道、相对帧距、素材引用、关键帧、效果和音量区间。副本获得独立片段 ID 和新的关联组，不联动原件。仅当转场前后两个片段一起复制时才保留转场。粘贴不会推开原有片段，同轨可能重叠。任一目标轨道锁定时整批停止。一次撤销移除本次全部副本。

**波纹删除**　单选一个片段，点「波纹删除」。默认仅勾选当前轨道。按需勾选其他轨道，核对影响数量后点「确认删除」。系统只删除选中的一个片段，移除依赖它的相邻转场。勾选轨道上从删除区间末端开始的后续片段统一前移被删时长，保留原有间隙和素材入点。未勾选轨道即使有关联片段也保持原位。若其他片段与删除区间重叠或涉及锁定，需先处理冲突或排除该轨。按 Esc 取消，提交后一次撤销即可恢复整批。普通删除和 Delete 键仍保留空隙。

**逐帧对齐**　先用标尺定位，再用左右键微调播放头。开启「吸附」时，拖动片段的首尾或裁剪边缘会对齐播放头、其他片段的起止帧或第 0 帧。系统先按整帧计算，再吸附到距离小于 6 像素的最近目标。关闭「吸附」可保留相邻一帧的偏移。时间线过密时先放大。拖动期间播放头停在原位，单击当前帧之外的片段仍跳到片头。

**批量移动**　Shift 点击片段可增减选择。从轨道空白处拖框，按住 Shift 拖框可追加选择。拖动选中的未锁定片段时，各片段留在原轨道，按相同帧数平移，最早只能到第 0 帧。开启关联时会带上同组片段。锁定片段和锁定轨道上的片段留在原位。一次撤销还原整批移动。多选支持时间线移动和复制，属性、裁剪、分割和删除仍作用于单个片段。

**恢复编辑**　同一浏览器按项目记住播放头、选中片段、循环区间、面板尺寸、折叠状态和时间线缩放。竖屏项目默认留出更多预览空间，「放大预览」收起时间线，「恢复布局」展开时间线。选中画面或音频后点属性中的「替换素材」，可从左侧预览并替换。拖动片段时工具栏显示起止时间和帧数。

**保护输入**　当前标签页把尚未提交的属性暂存在会话存储，刷新后恢复。修订冲突时会保留工程内容和草稿，可修改、复制草稿，选用工程内容或明确提交自己的版本。冲突弹窗在前台继续读取最新工程。其他窗口锁定片段或轨道后，弹窗同步修订号并禁用提交，保留在本窗口修改过的草稿。已锁定或已删除的片段不可直接覆盖。关闭标签页前请处理待解决的冲突。

**交给 AI**　「AI 编辑」优先选用 I 和 O 标记的循环区间，也可切换到选中片段或当前帧。界面显示首末帧，复制的指令使用左闭右开区间。例如第 361 到 417 帧共 57 帧，指令为 `[361, 418)`。填写要求后复制给 Codex 或 Claude Code。需求文本在本地按项目保留，可点「清空」删除。Agent 在仓库中操作工程。工作台在前台约每 1.35 秒检查修订号，输入或拖动期间延后同步。青绿色区间标明最近一次 AI 变动，点它或在历史记录中对比前后效果。已验收作品请从剪辑台点「复制后编辑」。

## 工程和操作

`projects/<id>/edit/timeline.json` 保存轨道、片段、修订号和历史索引。每次写操作在项目锁内核对修订、锁定、帧范围和素材路径，先写入 `edit/history/` 的快照和操作，最后原子替换工程。时间线内区间含起始帧，不含结束帧。`offset` 是素材入点。`x`、`y` 是相对画布中心的像素偏移，`scale`、`opacity`、`volume` 用比例。关键帧以片段内局部帧递增排列，播放器按原有缓动曲线插值。切分与裁剪仅平移控制点的局部帧坐标。负帧或超过可见时长的控制点仍参与求值。界面只显示可见点。

CLI 通过 `tools/ops.py` 调用，MCP 将点号换成下划线，例如 `edit_apply`。工作台以 POST 调用 `/api/projects/<id>/edit/<action>`，来源按接口记为人工或 AI。仅工作台支持解锁。浏览器接口按本机单用户信任，未提供多用户身份鉴别。Agent 通过 MCP 或 CLI 调用，勿改写 JSON 或伪装成人工操作。

```sh
.venv/bin/python tools/ops.py call edit.open --json '{"projectId":"PROJECT-X"}'
.venv/bin/python tools/ops.py call edit.inspect --json '{"projectId":"PROJECT-X","frame":0}'
.venv/bin/python tools/ops.py call edit.apply --json '{"projectId":"PROJECT-X","revision":0,"note":"添加开场标题","operations":[{"op":"add","clip":{"id":"intro","track":"title","kind":"text","start":0,"duration":90,"text":"开场","keyframes":{"y":[{"frame":0,"value":80},{"frame":15,"value":0}]}}}]}'
.venv/bin/python tools/ops.py call edit.selection --json '{"projectId":"PROJECT-X","revision":1,"start":10,"end":45}'
.venv/bin/python tools/ops.py call edit.preview --json '{"projectId":"PROJECT-X","revision":1,"start":0,"end":60}'
.venv/bin/python tools/ops.py call edit.render --json '{"projectId":"PROJECT-X","revision":1}'
```

### 提交前预演

`edit.plan` 使用与 `edit.apply` 相同的参数。先读取 `edit.get`，有绑定时原样带回 `revision` 和 `scope`。工作台调用预演也按 AI 权限检查。修订过期、锁定冲突或越界时返回对应错误，不写时间线、撤销记录或交接文件。

```sh
.venv/bin/python tools/ops.py call edit.plan --json '{"projectId":"PROJECT-X","revision":1,"operations":[{"op":"trim","id":"intro","end":75}]}'
```

- `ids` 和 `[start, end)` 对应提交历史的直接变更，`affectedClips` 另计轨道联动与相邻转场。`durationAfter` 是预计总帧数。
- `highImpact` 按删除、波纹删除、轨道变化、时间或轨道移动、换源、静音开关、转场变化及相邻转场列出相关 ID。清单只提示结构性影响，仍需核对内容和声音。
- 预演不占用修订。新增或拆分时指定 `clip.id` 或 `newId` 可使两次生成的编号一致。提交前再次检查范围，按相同参数调用 `edit.apply`。若需回退，核对后续修改和授权后再用 `edit.restore` 指向 `rollbackRevision`，避免覆盖其他人的编辑。

示例中的编号和修订号按实际返回值填写。`edit.get` 可带 `since` 或 `target`。`edit.apply` 中每批 `operations` 是一次撤销单位。遇到 `EDIT_CONFLICT` 先读最新工程并核对 `details.ids`，不能自动覆盖。遇到 `EDIT_LOCKED` 保留锁定内容。`edit.history` 查询历史，`edit.undo` 和 `edit.redo` 需要当前 `revision`，`edit.restore` 另带目标 `target`。`edit.clone` 接受 `newProjectId`。MCP 长任务用 `job.get` 查询，CLI 等待完成。

`edit.selection` 只读查询时间线整数帧 `[start, end)`。可传 `revision`，修订不符返回 `EDIT_CONFLICT`。返回工程修订、帧率、总帧数、全部轨道和当前 `aiScope`。查询不会绑定或扩大授权范围。

- `clips` 返回与选区相交的完整片段，包括字幕文字和音轨参数。`overlap` 标出实际交集。`keyframes` 和 `gainRanges` 保留片段局部坐标，`selectedKeys` 只列片段内且落在选区的关键帧，使用时间线绝对帧。
- `effectiveLocked` 合并片段锁与轨道锁。`effectiveMuted` 反映轨道隐藏、轨道静音或片段静音开关，不检测声音信号。
- `transitions` 列出关联片段的入场和出场转场。`previous` 和 `id` 分别指向前后片段。任一端锁定即标记锁定。`overlaps` 区分选区内转场和仅相邻的转场。

| 操作 | 参数 |
| --- | --- |
| add | `clip` 包括 `track`、`kind`、`start`、`duration` 和内容，`id` 可省略 |
| move | `id`、`start` 和可选的 `track` |
| trim | `id`、`start` 或 `end`，左裁同时移动素材入点 |
| split | `id`、`frame` 和可选的 `newId` |
| update | `id` 和 `patch`，替换素材时同时设置 `kind`、`src`、`offset` 和可用时长 |
| delete | `id` |
| rippleDelete | `id` 指定一个片段，`tracks` 为含其所在轨道的非重复轨道 ID 数组。例如 `{"op":"rippleDelete","id":"intro","tracks":["title","caption"]}`。锁定、重叠或越权时拒绝整批。 |
| rangeGain | 音视频片段 `id`、时间线整数帧 `start` 和 `end`、原音量倍率 `gain`（0 到 1），可选 `rampFrames`（0 到 3 的整数，默认 0） |
| track | 轨道 `id`、`patch` 中的 `hidden`、`muted` 或排序 `index`，排序序号位于操作顶层 |

八条轨道为 `title caption motion overlay video voice music sfx`。上方轨道覆盖下方轨道。片段支持 `video image audio text shape canvas pending`。通过 `edit.assets` 查本项目和共享库路径，`edit.upload` 从 `inbox/` 或项目目录导入。新分镜占位 `pending` 需要替换或删除后方可完整导出。`edit.media` 支持 `info wave strip proxy`。高分辨率 MP4 可自动使用本地代理，正式合成读取原件。生成素材可放在项目的 `edit/generated/` 下。导出检查记录位于 `edit/checks/`，成片、审片快照、字幕和质检沿用版本流程。验收由用户决定。

### 剪辑台素材登记

在「素材 → 导入」选择文件。多选时整批共用来源、用途和许可，授权不同请分批。`edit.upload` 保留 `projectId` 和 `path`，可附 `source`、`purpose`、`license`。来源和用途各限 500 字。许可默认 `unknown`，可先做草案。仅在已有有效凭证且填写来源、用途后选择 `commercial-ok`。`restricted` 另需与项目及用途匹配的 `commercialApproval`，上传不生成批准记录。`reference-only` 和 `forbidden` 不能用于送审或交付。

原件写入 `edit/imports/`，项目登记表 `assets/assets.json` 保存文件摘要、原名及登记信息。素材卡和 `edit.assets` 显示待核对项。单文件重新导入时可勾选「仅补齐」补录相同内容的待确认登记，保留时间线引用。不能覆盖已填信息或已确定的许可。相同内容与登记复用原件，不同内容分别保存。旧版未登记导入项只提示缺项，不自动补写。商用组装和正式商用交付重新核对导入原件 SHA-256。


## 已支持的工程范围

旧项目首次打开时按当时分镜和成片建立工程。之后使用 `edit.apply` 更新片段。当旧制作流程生成新版且工程仍引用旧导出时，点「来源有新版」可保留旧来源或更新同一来源的视频和音频片段。锁定片段不允许替换。多来源和独立动画需逐段核对。换源后请核对入点、可用时长和音画同步。具备 `AVS independent canvas v1` 和 `seekTo` 的独立 HTML 动画使用沙箱画布，文字字段位于 `params`。现有 Remotion 模板可在重排前通过「分离场景和字幕」或 `edit.separate` 生成无字幕画面并单列 `TIMING.captions`。这需要完整的模板源码和本地资源。复杂动效仍需修改源组件后重新生成。其他视频包括 Blender 成片可以切分、移动、重新配音或叠加，已烧录字幕和混合音轨无法自动拆开。透明视频的实时播放取决于浏览器解码能力。素材和源文件独立存放，历史恢复只还原引用及参数，保留旧版素材才能回看原效果。

## 效果库与双镜头转场

在「转场」中选择效果。默认作用于选中镜头开头的剪辑点，若没有前镜头则使用其末尾的剪辑点。未选中片段时使用离播放头最近的画面轨剪辑点。两段画面须在同一轨道首尾相接，均未锁定。点击时间线上青绿色的标记可返回过渡中间帧，在属性中调整帧数或移除效果。转场占用后镜头的前 N 帧，默认定格前镜头最后一帧，也可选择「重叠尾段」复用前镜头最后 N 帧。原声与项目时长保持不变。移动片段使剪辑点断开前先移除转场。

「动效」提供入场、出场、循环、组合和组件。「特效」会改变选中画面，支持强度关键帧。「文字」和图形组件插入到播放头。卡片悬停显示示意动画，星标收藏保存在当前浏览器。缓动曲线作用于整个片段的数值关键帧和进出场，可调贝塞尔控制点或弹簧阻尼和刚度。数据图表用逗号分隔 0 到 100 的数值。Lottie 提供内置加载与确认动画，3D 组件使用 CSS 透视变换。

点击「动效 → 保存组合」会将动画和效果参数存为共享预设。应用预设后，工程持有独立参数。AI 可通过 `edit.effects` 获取内置名称和共享组合，用 `edit.publish` 新增组合，例如 `{"projectId":"PROJECT-X","name":"夜色浮光","patch":{"enter":"rise","loopMotion":"float","fx":"spark"}}`。写入 `media/edit-presets/` 的是声明式效果参数。预设不含任意脚本、原始媒体、锁定或工程内片段引用。

给前后相接的 A、B 加入动态推移，在 `edit.apply` 的 operations 中提交 `{"op":"update","id":"B","patch":{"previous":"A","transition":"left","transitionMode":"motion","transitionFrames":18,"ease":"smooth"}}`。移除时给 B 提交 `{"transition":"none"}`。效果标识清单见 `workbench/editor/motion.json`。

## 区间音量

选中音频或带声音的视频，用 I、O 标出区间。在「属性 → 区间音量」选择静音、25%、50%、75% 或恢复。面板显示选区与当前片段重叠的实际帧范围。点已有记录可定位，点「恢复此段」清除该条倍率。锁定片段或轨道不能修改。

勾选「短渐变」后再点倍率，选区内两端各用最多 3 帧从相邻倍率线性过渡，中间至少保留 1 帧目标倍率。选区不足 3 帧时直接切换。渐变静音的边缘仍有声音，需要整段无声时关闭渐变再点静音。取消勾选后重新点倍率可去掉渐变。「恢复」直接清除所选范围的倍率。开关默认关闭，不回写旧工程。CLI 和 MCP 在 `rangeGain` 操作中传 `rampFrames` 指定每端过渡帧数，省略或传 0 保持直接切换。

播放器将原音量关键帧、淡入淡出和区间倍率相乘。重复设置会覆盖重叠部分，不叠乘。选区以外保留原值。恢复倍率不会解除整轨静音。切分时左右两段分别继承对应区间，裁剪会移除裁掉的范围。静音或音量跳变的边界请用耳机复听。

下面的操作只改变 `music` 片段第 60 至 89 帧的声音。`operations` 使用时间线帧，且必须落在对应片段内。按实际交接填入修订号和 `scope`。一个选区跨越多个音频片段时，分别计算交集，再用一批操作提交。

```json
{"revision":6,"scope":{"start":60,"end":90},"operations":[{"op":"rangeGain","id":"music","start":60,"end":90,"gain":0.5}]}
```

## 单次交接

「已交接」显示实际生效的修订和范围。「待交接」随选区变化，只有再次复制指令才会替换已交接范围。展开「片段跨出选区」可核对片段名称和起止帧。提交一次或人工改动修订后，面板显示「上次交接已失效」。

多个窗口共用同一个范围。工作台在 `get` 增量查询中同步 `aiScope`。写入或解除范围时，工作台把上次读到的 `aiScope` 作为 `expectedScope` 传回。其他窗口已换范围时，服务端返回 `409 EDIT_SCOPE_CHANGED` 和当前范围，保留新设置。更新工作台后请刷新旧标签页。

点「复制修改指令」后，工作台把修订和帧范围写入 `edit/ai-scope.json`。即使系统拒绝写剪贴板，范围也已生效，可从弹窗复制。`edit.get` 返回的 `aiScope` 包含 `revision` 和 `scope`。Agent 必须在同一批 `edit.apply` 中原样传回两项。

- 例如 `[361,418)` 允许修改第 361 到 417 帧。系统检查修改前后的完整片段和受影响的相邻转场。单独使用 `rangeGain` 可以在跨界片段内只调选区音量。其他跨界修改请先由人工分段或扩大范围。局部范围不能更改整轨。
- 越界时整批返回 `EDIT_OUT_OF_SCOPE`。修订变化后旧范围不再接受提交。继续交接请重新复制，取消限制请点「解除 AI 范围限制」。没有绑定的旧工程仍支持原有调用。

## 导出、复核和交付

`project.json` 可配置 `editPolicy.forbiddenFonts` 字体列表和 `editPolicy.protectedAreas` 矩形列表。每个矩形依次给出左上角横坐标、纵坐标、宽、高，均用画幅比例。导出前抽查原生文字首、中、末及可见关键帧。命中禁用字体、出界或遮挡保护区会阻止导出。`edit/checks/<修订>.json` 记录抽样结果。请人工检查独立画布和完整动画过程。

每次剪辑导出在 `exports/vNNN.manifest.json` 保存时间线、分镜、当次剪辑检查与素材授权盘点、成片和审片时间线摘要、渲染源文件与依赖清单摘要。请另行保留源素材和运行环境。系统跳过中断残留的版本号。旧版无法核对环境时，请复制项目再导出，不补写历史证据。

独立评审在 `review/vNNN.independent.json` 写入 `version`、匹配成片的 `videoSha256`、`reviewer`、`conclusion` 和 `status`。仅 `pass` 可用。没有可用独立评审时，用户实际看片并勾选人工复核后才能批准。新导出绑定复核记录，旧批准记录保留原有兼容逻辑。

正式商用默认开启。交付时重查 `media/catalog.json`、项目 `assets/assets.json` 和对应素材元数据。逐项登记 `commercial-ok`，或为 `restricted` 登记含 `approvedBy`、`projectId` 和 `purpose` 的 `commercialApproval`。项目编号、用途必须与项目一致。缺失、冲突或仅在分镜内声明商用许可均无法通过正式商用检查。技术检查无法证明授权材料本身真实有效。

商用组装与素材就绪检查使用同一套授权规则。审批人、项目编号、用途必须为非空白字符串。编号、路径或缩略图的登记冲突会同时阻止关联引用。剪辑送审导出和草案可保留未登记或用途不匹配的素材，剪辑报告用 `pendingCommercialRefs` 列出，交付清单用 `licenseCheck.pending` 列出并设置 `passed=false`。冲突、禁止、仅供参考及明确标为未核实的素材仍会阻止送审导出和打包。正式商用交付重新读取登记表，不沿用送审时的结论。


### 剪辑版本的本地备份和恢复

审片页「交付包」可勾选「另存本地剪辑备份」。默认关闭。命令行 `tools/studio.py deliver` 和 `tools/deliver.py` 接受 `--full-backup`，`project.deliver` 接受 `fullBackup: true`。仅支持带版本清单的剪辑台导出。先核对该版素材和渲染环境，再把引用原件、`fontSrc` 字体、时间线、分镜、相关登记和必要画布保存在 `.workbench/backups/项目编号/交付版本/`。交付 ZIP 不额外加入这份备份。原件和字体可能限制转交，备份只在本机使用。备份与工作区在同一块盘，不能防止整盘损坏。

从交付目录 `delivery-manifest.json` 的 `localBackup` 读取 `path`、`manifestSha256`、`external`。在仓库根目录运行以下命令，替换对应值。选择已有父目录下尚不存在的目标目录。

```sh
.venv/bin/python -m tools.export_manifest --restore '<path>' --target '/新位置/恢复工作区' --sha256 '<manifestSha256>'
```

命令逐文件验证摘要并重新计算剪辑指纹，成功后输出新项目目录。使用本仓库 `tools/workbench.py --root '/新位置/恢复工作区'` 打开副本。副本沿用原项目编号与修订号，从未审批状态开始，不继承历史撤销栈、发布记录或操作授权。恢复需要匹配的渲染代码、依赖锁和已安装的运行环境。系统字体、隐式字体回退和 HTML 内部依赖需另行核对，备份不含系统安装包。旧版缺少环境记录时请先在副本重导出。


### 剪辑导出中断后的恢复

从剪辑台重新导出。编码中断且没有发布文件时可复用空闲编号。登记或终检中断后保留已落盘的版本文件，重试从下一个空闲编号开始。重试会重新编码，不支持按中断帧续算。

新剪辑版本用 `versionedOutputCheck` 标记。终检和联系表完成后，系统原子写入 `checks/output.json`，送审和批准时同时核对 `metrics.exportVersion` 与视频 SHA-256。即使两版成片字节相同，旧报告也不能代替新版终检。单独运行 `check_output.py` 不能补完中断的导出。仅检查 MP4 时保留透明母版综合报告。旧版未标记的记录沿用原规则。
