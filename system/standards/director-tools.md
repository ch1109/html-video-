# 专项工具索引

## 按需使用的制作工具（只读与当前镜头、声音或交付有关的段落）

- 成片自查和接手修订时可用只读操作 `project.review_map` 汇总最新导出、任务、已交出的意见、工程匹配情况和待复核项。`frameBatches` 可逐组传给 `project.frames`。工程不匹配时回到原版核对，镜头分界前后要连续播放。交付须用已登记的最新成片，核对导出记录、实际文件和终检报告。详见 `specs/S17-review/README.md`。

- 换配音前先对齐原录音，用 `project.voice_book` 查同句偏移。用 `project.evidence` 查当前脚本和素材，`project.cite` 只写真实依据。返修后用 `project.version_diff` 对照画面、声音和台词，无法核验的部分单独注明。详见 `specs/S18-creator/README.md`。

- 开工可带项目编号读取 `studio.preferences`，仅参考用户主动启用且适用的偏好，以本次要求为准。用 `project.animatic` 查分镜节奏，`project.export_animatic` 导出预演，`project.reframe` 生成画幅副本。预演和副本不作为正式交付。详见 `specs/S19-direction/README.md`。

- 美术指导先查 `project.animatic` 的 `art` 与各镜 `direction`，核对用户选稿是否仍适用。按需用 `project.art_frames` 比较同一帧不同方向，按题材独立制作。成片用 `project.visual_review` 定位回看段落，结合 `project.frames` 和连续播放判断。抽样不能替代审美判断。详见 `specs/S20-art/README.md`。

- 审片时查看 `project.visual_review` 的 `cuts`，核对实际版本。用当前 `project.animatic` 返回的 `revision` 和美术方向调用 `project.repair_preview` 试修预演副本。先保护已编排动作点，再看片判断，硬切可以保留。不替用户保存选稿。详见 `specs/S21-continuity/README.md`。

- 试拍具象道具时查各镜 `studio` 的依据与原文。用 `project.art_frames` 和 `project.export_animatic` 的 `route=cinema` 生成副本，保留用户选择，逐镜检查数字、文字遮挡和进出画。详见 `specs/S22-cinema/README.md`。

- 原创布景可按镜头编写 studio.scenes，先试拍副本再用 metrics.sceneAudit 定位实际画面，回看动作是否符合台词。详见 `specs/S23-scenes/README.md`。

- 调镜前查当前 studio.settings。用 lens 单帧试拍或 studio.lenses 逐镜试调，再用 metrics.sceneAudit.art 回看重音帧。构图和纹理指标供诊断，须核对画面内容。详见 `specs/S24-lens/README.md`。

- 比较多套三维预演时，用 project.animatic 的当前 revision 调用 project.director_trials。核对组合稿、回看提示与 JSON 选镜理由。试拍不替代用户选稿和正式验收。详见 `specs/S25-director-trials/README.md`。

- 全片美术试拍先查 project.animatic 的 art.studio.advice 与用户设置，结合原文复核。用 project.art_frames 的 world 或 project.export_animatic 的 studio.world 试拍副本。详见 specs/S26-worlds/README.md。

- 先查 art.studio.spacePlan 的原文依据与已有空间选择。用 project.art_frames 的 space 或 project.export_animatic 的 studio.spaces 试拍。注意环境与主体的遮挡及转场速度，详见 specs/S27-spaces/README.md。

- 试拍追光与接触阴影时核对焦点路径、纸面读数和金属反射。用 sceneAudit.art 的 focusLuma、outsideLuma 与 whitePercent 辅助定位，详见 specs/S28-light/README.md。


