# 第三方 skill 自动审计（生成物，勿手改）

由 `scripts/vendor_skills.py sync` 对**全部收录文件**做正则扫描生成：外部域名（已剔除文档类域名）、安装和下载命令、云端服务、密钥变量、遥测字样。扫描只说明「文件里出现过」，不等于会执行；本仓库对这些步骤的处置写在 `sources.json` 的 `disabled` 与各路由 skill 的硬约束中。人工部分：Claude 通读了各仓库入口 SKILL.md，参考文件未逐行通读。

## anidoodle

- 来源：https://github.com/alexgreensh/anidoodle @ `4ae27d2c281f`；许可：Apache-2.0；收录 674 个文件
- 路由：`avs-style-library`；处置：npx playwright-core、云端配音、远程字体不适用；engine 自带渲染改走本平台引擎
- 云端服务：`gemini`×8、`openai`×8、`elevenlabs`×5、`generativelanguage`×2
- 密钥变量：`FIGMA_TOKEN`×3、`ELEVENLABS_API_KEY`×2、`GEMINI_API_KEY`×2、`GOOGLE_API_KEY`×2、`OPENAI_API_KEY`×2
- 安装命令：`npm install`×15、`npx`×7、`pip install`×4、`npm i`×3、`brew install`×2
- 下载命令：`curl`×7
- 外部域名：`www.openair.hosted.york.ac.uk`×3、`api.figma.com`×2、`commons.wikimedia.org`×2、`generativelanguage.googleapis.com`×2、`openfontlicense.org`×2、`127.0.0.1.evil.example.com`×1、`ai.google.dev`×1、`api.elevenlabs.io`×1、`api.openai.com`×1、`evil.example.com`×1、`fonts.googleapis.com`×1、`huggingface.co`×1、`invalid.example`×1

## blender-skills

- 来源：https://github.com/EL4CTEO/blender-skills @ `9e2c3aa216ba`；许可：MIT；收录 121 个文件
- 路由：`avs-3d`；处置：只做本地 Blender 命令行渲染；资产下载（Poly Haven 等）不执行
- 云端服务：`gemini`×1
- 安装命令：`pip install`×2、`npx`×1
- 下载命令：`curl`×2
- 外部域名：`api.star-history.com`×1、`contrib.rocks`×1、`download.blender.org`×1、`el4cteo.github.io`×1、`gltf-viewer.donmccurdy.com`×1、`star-history.com`×1、`trendshift.io`×1、`www.npmjs.com`×1

## cinetic

- 来源：https://github.com/Leonxlnx/cinetic @ `95252313ff82`；许可：MIT；收录 370 个文件
- 路由：`avs-style-library`；处置：kit/scripts 中下载素材（mixkit、coverr、isorepublic）与品牌 logo 的脚本不执行；npx 改走 studio.py
- 云端服务：`openai`×7、`replicate`×4、`gemini`×3、`kling`×2、`anthropic.com`×1、`bytedance`×1
- 密钥变量：`PEXELS_API_KEY`×1、`PIXABAY_API_KEY`×1
- 安装命令：`npm install`×3、`npx`×3、`pip install`×1
- 下载命令：`curl`×4
- 外部域名：`mixkit.co`×6、`simpleicons.org`×4、`cdn.jsdelivr.net`×3、`commons.wikimedia.org`×3、`pixabay.com`×3、`svgl.app`×3、`about.meta.com`×2、`assets.mixkit.co`×2、`atlassian.design`×2、`huggingface.co`×2、`images.stripeassets.com`×2、`incompetech.com`×2、`kenney.nl`×2、`lucide.dev`×2、`static.linear.app`×2 …

## claude-animated-shorts

- 来源：https://github.com/mromidev/claude-animated-shorts @ `e3b817b6afc6`；许可：MIT；收录 40 个文件
- 路由：`avs-style-library`；处置：npx remotion/tsc 改走 studio.py；templates/audio 为本地合成，可在项目内运行
- 安装命令：`npx`×1
- 外部域名：`www.remotion.dev`×1

## claude-animation-skills

- 来源：https://github.com/artemnovitckii/claude-animation-skills @ `53f914f7c694`；许可：MIT；收录 65 个文件
- 路由：`avs-style-library`；处置：ElevenLabs 配音脚本不收录；kit/setup.sh 与 install.sh（装依赖、下字体）不收录；build.py 的无头 Chrome 渲染改走 html-director
- 云端服务：`kling`×3、`elevenlabs`×2、`heygen`×1
- 密钥变量：`ELEVENLABS_API_KEY`×2
- 安装命令：`brew install`×1、`npx`×1
- 外部域名：`gsap.com`×1、`novitckii.com`×1、`playwright.dev`×1、`threejs.org`×1

## hallmark

- 来源：https://github.com/Nutlope/hallmark @ `04977e15f3df`；许可：MIT；收录 139 个文件
- 路由：`avs-motion-craft`；处置：Google Fonts、fontshare、wikimedia 远程资源不适用；sloplint 可在本地对 HTML 运行（node，无网络）
- 云端服务：`kling`×1
- 密钥变量：`TOGETHER_API_KEY`×6
- 遥测：`telemetry`×4
- 安装命令：`npm i`×2、`npx`×2、`npm install`×1
- 外部域名：`fonts.googleapis.com`×53、`api.fontshare.com`×9、`upload.wikimedia.org`×7、`commons.wikimedia.org`×5、`fonts.gstatic.com`×4、`api.together.xyz`×1、`cdn.jsdelivr.net`×1、`cdn.simpleicons.org`×1、`cdn.tailwindcss.com`×1、`www.usehallmark.com`×1

## huashu-art-motion

- 来源：https://github.com/alchaincyf/huashu-art-motion @ `c1ec25f0f632`；许可：MIT；收录 365 个文件
- 路由：`avs-style-library`；处置：语音复刻、豆包 TTS、AI 生帧为可选云端能力，不适用；版本检查（联网）不执行；engine 渲染改走本平台引擎
- 云端服务：`volcengine`×9、`openai`×6、`bytedance`×2、`doubao`×1、`replicate`×1
- 密钥变量：`VOLC_SPEECH_TOKEN`×1
- 安装命令：`npx`×4、`pip install`×1
- 外部域名：`www.youtube.com`×9、`bookai.top`×5、`docs.astral.sh`×5、`space.bilibili.com`×5、`www.huasheng.ai`×5、`www.metmuseum.org`×5、`www.nationalgallery.org.uk`×5、`www.xiaohongshu.com`×5、`x.com`×5、`www.uffizi.it`×3、`arxiv.org`×2、`openspeech.bytedance.com`×2、`www.bilibili.com`×2、`www.motionscript.com`×2、`www.nationalgalleries.org`×2 …

## impeccable

- 来源：https://github.com/pbakaus/impeccable @ `d94baf8aebc4`；许可：Apache-2.0；收录 61 个文件
- 路由：`avs-motion-craft`；处置：只收录 Claude 版 skill 文本；impeccable CLI、浏览器扩展、在线服务不收录、不调用
- 云端服务：`gemini`×2、`replicate`×2
- 遥测：`telemetry`×2
- 安装命令：`npx`×5
- 外部域名：`impeccable.style`×2、`chromewebstore.google.com`×1、`cursor.com`×1、`geminicli.com`×1、`marketplace.visualstudio.com`×1、`mozilla.org`×1、`namespace.so`×1、`www.paulbakaus.com`×1、`x.com`×1

## jinchenma-ai-video-editing

- 来源：https://github.com/jinchenma94/jinchenma-ai-video-editing @ `aa0c34fab32c`；许可：MIT；收录 29 个文件
- 路由：`avs-talking-head`；处置：飞书审稿不适用，用本地 Markdown；pip 安装依赖不执行
- 云端服务：`feishu`×2
- 遥测：`telemetry`×1
- 安装命令：`npx`×2、`uvx`×2

## mg-styles-15

- 来源：https://github.com/Vincentwei1021/mg-styles-15 @ `3d7fcf76ecfb`；许可：MIT；收录 149 个文件
- 路由：`avs-style-library`；处置：renderAt(t) 页面改写为 html-director；04-3d-render 的 Blender 脚本经 avs-3d；raw.githubusercontent 链接仅指向样例，不拉取
- 遥测：`telemetry`×1
- 安装命令：`brew install`×2、`npm install`×2、`pip install`×2
- 下载命令：`curl`×6
- 外部域名：`ko-fi.com`×2、`nodejs.org`×2、`storage.ko-fi.com`×2、`vincentwei1021.github.io`×2、`x.com`×2

## motion-design-skill

- 来源：https://github.com/LottieFiles/motion-design-skill @ `d77a9fc8cb37`；许可：MIT；收录 20 个文件
- 路由：`avs-motion-craft`；处置：export-and-render.md 中的导出工具不适用
- 安装命令：`npx`×1
- 外部域名：`creator.mcp.lottiefiles.com`×2、`docs.lottiefiles.com`×2、`lottie.host`×1、`skills.sh`×1

## motionmaxxing

- 来源：https://github.com/Tejashmakwana/motionmaxxing @ `8c8ec0f2a6f6`；许可：Apache-2.0；收录 54 个文件
- 路由：`avs-motion-craft`；处置：ElevenLabs 配音不适用；runtime 中 three 副本不收录，改用平台锁定的 three；scripts 中 voice.py / imagegen.py / providers.sh / fetch_logo.mjs / brand.mjs（云端配音、生图、抓取品牌）不执行；look.py、lint.mjs 为本地审片脚本，可对本平台渲染结果运行
- 云端服务：`elevenlabs`×7、`openai`×2、`runway`×1
- 密钥变量：`ELEVENLABS_API_KEY`×4、`ELEVEN_API_KEY`×1、`XI_API_KEY`×1
- 安装命令：`npx`×1、`pip install`×1
- 下载命令：`curl`×1
- 外部域名：`gsap.com`×2、`opentype.js.org`×2、`threejs.org`×2、`api.elevenlabs.io`×1、`api.svgl.app`×1、`cdn.jsdelivr.net`×1、`finalmotion.video`×1、`rsms.me`×1、`site.com`×1、`x.com`×1

## reanimate

- 来源：https://github.com/NiazMorshed2007/reanimate @ `3f7a55a2986a`；许可：MIT；收录 20 个文件
- 路由：`avs-reanimate`；处置：参考源只用本地文件（references/REF-xxx），不抓取在线 URL；npx 录制工具改用本平台 preview/workbench_frames
- 云端服务：`replicate`×1
- 安装命令：`bunx`×1、`npx`×1
- 下载命令：`curl`×1
- 外部域名：`bun.sh`×3、`agentskills.io`×1、`code.claude.com`×1、`reanimate.niazmorshed.dev`×1、`skills.sh`×1

## rnskill

- 来源：https://github.com/Pluviobyte/rnskill @ `83d1783b892b`；许可：CC-BY-NC-4.0（novel-distill 等子目录保留各自许可）；收录 169 个文件
- 路由：`avs-talking-head`；处置：仅限非商用（CC BY-NC 4.0）；平台账号、云端模型、发布相关步骤不适用；其余 dbs-* 等与视频无关的子 skill 不收录
- 云端服务：`volcengine`×25、`bytedance`×5、`doubao`×5、`openai`×5、`heygen`×4、`kling`×3、`minimax`×2
- 密钥变量：`VOLCENGINE_API_KEY`×12、`OPENAI_API_KEY`×2、`ASCII_TOKEN`×1、`JEV_API_KEY`×1、`TYPESAFE_API_KEY`×1
- 安装命令：`npx`×5、`brew install`×4、`pip install`×3
- 下载命令：`curl`×6
- 外部域名：`console.volcengine.com`×7、`openspeech.bytedance.com`×4、`x.com`×3、`cdn.jsdelivr.net`×2、`cloud.browser-use.com`×2、`fonts.googleapis.com`×2、`www.manim.community`×2、`www.volcengine.com`×2、`api.star-history.com`×1、`browser-use.com`×1、`buldrr.com`×1、`cdn.tailwindcss.com`×1、`fonts.gstatic.com`×1、`fsf.org`×1、`hyperframes.heygen.com`×1 …

## rossark-motion-skill

- 来源：https://github.com/rossark0/rossark-motion-skill @ `9b20964e32f0`；许可：MIT；收录 11 个文件
- 路由：`avs-motion-craft`；处置：SwiftUI / React Native 模板只作原理参考；动效改写到本平台引擎
- 云端服务：`kling`×1
- 安装命令：`npx`×1
- 外部域名：`benji.org`×1

## sakuga-vfx

- 来源：https://github.com/finktheartist/sakuga-vfx @ `58e1fae697fd`；许可：MIT；收录 15 个文件
- 路由：`avs-motion-craft`；处置：组件原为 UI 交互（点击触发），用于视频须改为时间驱动；vercel 在线演示不访问
- 安装命令：`npx`×2
- 外部域名：`sakuga-vfx.vercel.app`×3

## sweety-handdraw-video

- 来源：https://github.com/threerocks/sweety-handdraw-video @ `0d0187c93db8`；许可：MIT；收录 172 个文件
- 路由：`avs-style-library`；处置：VoiceStudio/火山引擎配音、Gemini 生图、jsdelivr CDN 不适用；dependencies（第三方 skill 副本）不收录；汉字笔顺数据（.xz，二进制）未收录，需要时另行评估
- 云端服务：`gemini`×8、`volcengine`×5、`bytedance`×1、`doubao`×1、`generativelanguage`×1、`kling`×1、`openai`×1
- 密钥变量：`GEMINI_API_KEY`×4、`VOLC_TTS_API_KEY`×4
- 安装命令：`brew install`×2、`pip install`×2、`npx`×1
- 下载命令：`curl`×2
- 外部域名：`cdn.jsdelivr.net`×4、`ai.google.dev`×1、`brew.sh`×1、`cdn.example.test`×1、`fastly.jsdelivr.net`×1、`generativelanguage.googleapis.com`×1、`gitee.com`×1、`gitee.example.test`×1、`huggingface.co`×1、`openspeech.bytedance.com`×1、`release.example.test`×1、`voxcpm.readthedocs.io`×1、`www.bilibili.com`×1、`www.naturalearthdata.com`×1、`www.volcengine.com`×1 …

## unslop

- 来源：https://github.com/heydamir/unslop @ `8091f22aaf30`；许可：CC-BY-4.0；收录 15 个文件
- 路由：`avs-motion-craft`；处置：Google Fonts、tailwind CDN 不适用；生图工具不调用
- 云端服务：`openai`×2、`replicate`×2、`gemini`×1
- 安装命令：`npm install`×3、`npx`×3、`brew install`×1
- 外部域名：`x.com`×9、`heydamir.design`×3

## video-shotcraft

- 来源：https://github.com/Vincentwei1021/video-shotcraft @ `4f563b92a0fa`；许可：Apache-2.0；收录 301 个文件
- 路由：`avs-style-library`；处置：npx remotion 改走 studio.py；网页实拍抓取只允许本地页面；发布上传（publish-upload-post）不适用；音效只用项目本地素材；assets/scripts/sfx-source.py（在线找音效）不执行
- 云端服务：`gemini`×1、`openai`×1
- 密钥变量：`UPLOAD_POST_API_KEY`×2
- 安装命令：`npx`×10、`npm install`×5、`npm i`×3、`pip install`×2、`uvx`×1
- 外部域名：`freesound.org`×4、`vincentwei1021.github.io`×3、`assets.mixkit.co`×2、`www.douyin.com`×2、`x.com`×2、`xhslink.cn`×2、`animejs.com`×1、`api.star-history.com`×1、`apinebula.ai`×1、`atomgit.com`×1、`aws.amazon.com`×1、`cdn.freesound.org`×1、`docs.astral.sh`×1、`ko-fi.com`×1、`mixkit.co`×1 …
