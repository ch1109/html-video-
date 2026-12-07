/* 自动生成：tools/compile_tokens.py ← tokens.json（STYLE-002@1.0.0）。禁止手改，修改 tokens.json 后重新编译。 */
import { loadFont } from "@remotion/fonts";
import { continueRender, delayRender, staticFile } from "remotion";

export const FONT_FILES = [
  {
    "family": "Noto Sans SC",
    "file": "NotoSansSC-Regular.otf",
    "weight": "400"
  },
  {
    "family": "Noto Sans SC",
    "file": "NotoSansSC-Black.otf",
    "weight": "900"
  }
] as const;

// 字体只从本项目 public/fonts 加载（禁止 @remotion/google-fonts 等联网字体）；全部就绪后才开始截帧
const handle = delayRender("加载 tokens 字体");
Promise.all(FONT_FILES.map((f) => loadFont({ family: f.family, url: staticFile(`fonts/${f.file}`), weight: f.weight })))
  .then(() => continueRender(handle))
  .catch((err) => { throw err; });
