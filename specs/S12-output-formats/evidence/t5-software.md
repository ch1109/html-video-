# T5 实际软件实测记录（2026-12-09）

> **执行人：Claude（Agent），不是用户本人。** 按 Q2，本应由 Claude 用 computer-use 在 Final Cut Pro 和 Safari 里实际操作并截图。但本次会话 computer-use 不可用，所以改用不需要操控屏幕的方式，尽量覆盖同样的风险；覆盖不到的部分明确标为「待用户」。

## 结论一览

| 项 | 执行人 | 方式 | 结果 |
|---|---|---|---|
| T5.1 Final Cut Pro：透明、边缘、颜色 | Claude | Apple AVFoundation 解码母版（与 FCP 同一解码栈），合成到白底和黑底后与 ffmpeg 比较 | **发现并修复颜色问题**；修复后 v002 通过 |
| T5.1 Final Cut Pro：导入后叠在彩色画面上看 | **待用户** | 需要在 FCP 界面里操作 | 未做 |
| T5.2 Premiere Pro 2024 | **待用户** | 已安装，但没有 computer-use 无法操作 | 未做 |
| T5.3 Chrome 双击打开作品包 | Claude | puppeteer 驱动 Chrome，1280×800 窗口，file:// 打开，真实点击、按键、拖动 | 通过 |
| T5.3 Safari | **待用户** | safaridriver 报「须在 Safari 设置 › 开发者里开启『允许远程自动化』」；这是用户的设置，Claude 没有改 | 未做 |

## T5.1 Apple 解码栈验证（替代 FCP 界面实测）

脚本：`t5-avf_alpha.swift`，用法 `swift t5-avf_alpha.swift <母版> <输出目录> 2.5,7.5`。脚本读取视频轨的格式描述，用 `AVAssetImageGenerator` 按精确时刻解码，再用 CoreGraphics 合成到白底和黑底上。

### v001（修复前）

- 格式：`ap4h`（ProRes 4444），`Depth 32`（带 alpha），解码后 `alphaInfo = 3`（kCGImageAlphaLast，非预乘 straight alpha）。说明 Apple 正确识别了透明通道和 straight alpha。
- 边缘：白底和黑底 2 倍放大（`t5-apple-decode-edges-v001.png`）都没有暗边或白边。Apple 与 ffmpeg 合成结果的 SSIM 在 0.995–0.999 之间。
- **问题**：人名条主干朱红的设计值是 `#DF3628`，ffmpeg 解出 `#DE3628`，Apple 解出 **`#F14F2A`**，明显偏橙。原因是母版没有任何颜色标记（primaries/transfer/matrix 都是 unknown），且 RGB→YUV 用的是 ffmpeg 默认的 BT.601 矩阵，Apple 按另一套矩阵解读。
- 记为 Agent 自查批注 FB-001（must），按批注流程修订。

### 修复方案实验（同一张源帧，比较 Apple 解出的主干像素）

| 编码方式 | 颜色标记 | Apple | ffmpeg（默认） |
|---|---|---|---|
| 原样（BT.601 矩阵，无标记） | 无 | `#F14F2A` | `#DE3628` |
| BT.709 矩阵，输出端 `-color_*` 参数 | 没写进文件（prores_ks 忽略） | `#E33E2D` | `#CF2328` |
| BT.709 矩阵 + `setparams` 709/709/709 | bt709 / bt709 / bt709 | `#E33E2D` | `#CF2328` |
| **BT.709 矩阵 + `setparams` 709/sRGB/709** | bt709 / iec61966-2-1 / bt709 | **`#DF3628`** | `#CF2328` |

- 选最后一种：截图本来就是 sRGB 像素，写 sRGB 传递标记最准确，剪辑软件会按标记做色彩管理。
- 另一个坑：ffmpeg 解码时**不会自动采用标记里的矩阵**（上表最右一列）。所以 `alpha.decode_rgba()` 按视频自身的 `color_space` 显式指定 `in_color_matrix`，派生审片版、三底联系表、作品包验证抽帧都改用它。显式指定后，ffmpeg 解出 `#DF3628`。

### 各引擎现状

| 引擎 | 修复后母版标记 | Apple 解出的朱红 |
|---|---|---|
| html-director | bt709 / iec61966-2-1 / bt709 | `#DF3628`（精确） |
| hyperframes 0.10.15 | bt709 / bt709 / bt709（引擎自带，不改） | 约 `#E33E2D`（传递函数按 bt709 解读，有轻微偏差） |
| remotion 4.0.549（加 `--color-space=bt709`） | bt709 / bt709 / bt709 | `#E33F2E`（同上）；不加这个参数时没有标记，偏差更大 |

Remotion 是用 scratchpad 里的最小透明合成验证的（朱红实心块 + rgba(10,20,40,.55) 衬底），alpha 完好：Apple 返回 `alphaInfo 3`，ffmpeg 读出衬底 alpha 141。

### v002（修复后）

- 母版和审片版都是 bt709 / iec61966-2-1 / bt709。
- Apple 解码：母版主干 `#DF3628`（与设计值一致）；审片版 MP4 `#E13629`（4:2:0 色度抽样落在 6px 细条边缘，误差正常）。
- 三底联系表 `checks/alpha-sheet-v002.png`：与 v001 一致，边缘干净。
- 作品包 v002 verify 通过：与源工程 SSIM 0.9997，与 MP4 0.9993（v001 为 0.999，按标记解码后更一致）。
- FB-001 已标 `fixed`（v002），**待用户确认**。

### 仍需用户在 FCP 里看的内容

把 `projects/PROJECT-S12-ALPHA-SAMPLE/exports/v002.mov` 拖到任意彩色素材上方的轨道上，看三点：透明区域是否露出下层、人名条衬板边缘有没有黑边、朱红是否和审片页一致。Premiere 同样检查。

## T5.3 Chrome 交互实测

脚本：`t5-chrome_ui.mjs`。它用 puppeteer 驱动本机 Chrome（`--autoplay-policy=no-user-gesture-required`，否则无界面环境不能出声），在 1280×800 窗口里用 file:// 打开作品包。

| 作品包 | 点击中央播放 1.5 秒后 | 空格暂停后按 → | 拖动进度条到 75% | 脚本错误 | 外部请求 |
|---|---|---|---|---|---|
| `P-TASK-20261208-01/exports/v002.html`（竖版，有声） | 画面 1.43 秒；音频未暂停，`currentTime` 1.43 秒（与画面一致） | +1.000 秒 | 画面 19.60 / 26 秒，音频同步 19.60 秒 | 0 | 0 |
| `PROJECT-S12-ALPHA-SAMPLE/exports/v002.html`（透明，无声） | 1.51 秒 | +1.000 秒 | 7.54 / 10 秒 | 0 | 0 |

截图：`t5-chrome-task-v002-playing.png`（竖版在横屏窗口里等比缩放、左右黑边，字幕与字体正确，控件可见）、`t5-chrome-alpha-v002-dragged.png`（透明作品铺预览底色，人名条完整）。

局限：这是自动化驱动，不是人眼看连续播放；声音只确认了音频元素在播放、时钟正确，没有确认扬声器实际发声。
