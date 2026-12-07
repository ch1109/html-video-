# vendor/ 来源与许可

- 来源：https://github.com/remotion-dev/remotion ，标签 `v4.0.549`（提交 `1c7ec4ee90fcb6e65f798e6cee46a10abf9d1f5c`），目录 `packages/skills/skills/`
  （与仓库根 package.json 锁定的 remotion@4.0.549 同版本；独立仓库 remotion-dev/skills 跟随最新版，未采用）。
- 许可：Remotion License（`vendor/LICENSE-remotion.md`，取自同一提交的仓库根 LICENSE.md）。本项目按 Free License 使用
  （用户确认属于个人 / ≤3 人组织，2026-12-07），依据记于 ADR-010。
- 收录方式：原样复制、未修改；只收录已通读且与本仓库已安装能力相符的文件。本仓库的覆盖规则写在上级 `SKILL.md`。
- 收录日期：2026-12-07（Claude 通读并筛选）。

| 文件 | sha256 |
|---|---|
| remotion-markup/SKILL.md | 355b10fb04a273ea18581dfaa7c54a01f9dc7d677d6f58b0fd36b37d7c304f26 |
| remotion-markup/multi-scene-video.md | 9d4abe6b0c22e86f378871b34539ed15f4f16d3d8814fafefbc672bd8d3ce3cf |
| remotion-markup/sequencing.md | 59f2349b125314188506cca8ea8d1386db0fa5031594569577bf1b4a555696c8 |
| remotion-markup/timing-props.md | cfdbf4c4732f06bf49cf3569c3c9d5c2d841f2235e7ac7e8eea40d6a2b1dd7b2 |
| remotion-markup/timing.md | 48047e758b96aea519916479ede62b832bf51f982924978e091c37f569ab4bac |
| remotion-interactivity/SKILL.md | c3f586d89ea451d7d2f30350701c441405ab05866067e41268b1a5291b541d56 |
| remotion-interactivity/timeline-structure.md | e75a122d41f51f2f049a3c4c69653f3fd4bbd3e5540ffc117e16291ed1d30dfa |
| LICENSE-remotion.md | 53e92b6560f26f9d913a8ac97e4861e013c99ee9164fa0b11c25d8a02672fc09 |

## 未收录及原因

| skill | 原因 |
|---|---|
| remotion-best-practices | 路由内容要求 Agent 直接运行 `npx remotion studio/render`，与「一律经 studio.py」冲突；由本 skill 的路由替代 |
| remotion-create / render / studio / upgrade | 指示直接运行 npx / 升级依赖，与白名单与版本锁冲突 |
| remotion-elements / maps / docs | 需联网安装组件、拉取地图瓦片或在线检索文档 |
| remotion-license / saas | 与本仓库用途无关（账号、结账、SaaS 部署） |
| remotion-captions / multimedia | 依赖未安装的 @remotion/captions、mediabunny；字幕已由 emit_timing 生成 |
| markup 其余子文件（effects、transitions、text-highlights、google-fonts、local-fonts 等） | 依赖未安装的包，或与本仓库 tokens 字体机制冲突 |
