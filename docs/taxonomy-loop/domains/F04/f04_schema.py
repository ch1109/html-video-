"""F04 字体与文字设计 — 独立分类架构与精准权威来源定义（v2 精修版）。"""

AXES = {
    "typo_role": {
        "name": "画面层级职责",
        "short": "层级职责",
        "ask": "这条字体或排印做法在画面信息层级里最常承担哪类阅读职责",
        "one": True,
        "dims": [
            "typography"
        ],
        "values": [
            "主标与封面视觉",
            "副标引文与导读",
            "正文长读与段落",
            "数据表格与代码",
            "影视字幕与屏显",
            "批注印章与符号"
        ]
    },
    "script_skeleton": {
        "name": "字形骨架与语系",
        "ask": "该做法依托哪种核心笔画骨架或语系传统，或属于跨字族通用规范",
        "one": True,
        "dims": [
            "typography"
        ],
        "values": [
            "中文传统印刷与书体",
            "西文衬线与古典骨架",
            "无衬线现代骨架",
            "手写书法与自然笔迹",
            "等宽机打与像素网格",
            "装饰解构与实验造型",
            "跨字族通用规范"
        ],
        "short": "字形语系"
    },
    "visual_mechanism": {
        "name": "核心视觉机制",
        "ask": "它主要靠哪些静态排印或造型机制建立识别度、秩序或反差",
        "one": False,
        "dims": [
            "typography"
        ],
        "values": [
            "笔画粗细与衬脚特征",
            "字重字号与比例阶差",
            "字族与语种骨架反差",
            "字距行距与网格对齐",
            "颜色底衬与外框描边",
            "镂空负形与局部变异",
            "可变字体连续轴",
            "OpenType替换与彩字特性",
            "手绘圈划与旁注指向"
        ],
        "short": "视觉机制"
    },
    "layout_flow": {
        "name": "排布与流向结构",
        "ask": "字符、词句与段落如何沿方向、网格或路径组织成平面形态",
        "one": False,
        "dims": [
            "typography",
            "layout"
        ],
        "values": [
            "单行居中展示",
            "多行正文与段落流",
            "主副层级对位",
            "中西双语混排",
            "竖排直书纵列",
            "等宽表格与代码网格",
            "路径异形与空间穿插",
            "旁置附注与夹注",
            "语义断行字幕流"
        ],
        "short": "排布流向"
    },
    "reading_env": {
        "name": "读屏与媒介条件",
        "ask": "该做法最典型、最能守住清晰度或表现力的观看媒介与场景条件",
        "one": False,
        "dims": [
            "typography"
        ],
        "values": [
            "大字号展示与封面",
            "手机小屏高可读",
            "复杂实拍底图防融",
            "长文沉浸与出版排印",
            "动态数值与代码精准",
            "静音跟读与无障碍",
            "双语对照与多端响应"
        ],
        "short": "读屏媒介"
    },
    "expressive_tone": {
        "name": "排印气质基调",
        "ask": "该字形或排印手法在静止帧里传递的主导情绪与审美倾向",
        "one": True,
        "dims": [
            "typography",
            "mood"
        ],
        "values": [
            "庄重典雅与书卷人文",
            "现代理性与极简客观",
            "醒目冲击与潮流张力",
            "温和亲和与手绘日常",
            "复古怀旧与手工实验",
            "功能中立（规范与参数）"
        ],
        "short": "排印气质"
    }
}

GROUPS = [
    {"id": "A", "name": "西文字体与拉丁书体分类"},
    {"id": "B", "name": "中文印刷字体与东方书体"},
    {"id": "C", "name": "字形解剖、微排印与段落控制"},
    {"id": "D", "name": "视觉层级、字阶比例与跨语混排"},
    {"id": "E", "name": "重点强调、底衬与手写批注"},
    {"id": "F", "name": "创意展示字形与实验排印"},
    {"id": "G", "name": "东亚竖排、数字与代码专项排印"},
    {"id": "H", "name": "影视字幕排印与无障碍规范"},
    {"id": "I", "name": "可变字体与现代屏幕无障碍排印"},
]

SUBS = [
    {"id": "A01", "name": "古典与现代西文衬线体", "say": "按 VOX-ATypI 与 Bringhurst 谱系区分旧体、过渡、现代高反差、广告粗衬线与机械打字机等宽衬线五类拉丁衬线骨架"},
    {"id": "A02", "name": "现代西文无衬线体系", "say": "区分人文笔意、新怪诞中性、纯几何构造与超宽展幅四类无衬线拉丁字族"},
    {"id": "A03", "name": "西文手写花体、哥特与铭文体", "say": "涵盖铜版连笔花体、中世纪哥特断裂体与古典罗马石刻雕凿铭文字形"},
    {"id": "B01", "name": "宋体、仿宋与传统印刷体", "say": "梳理通用宋体明体、清雅仿宋、康熙老宋雕版韵味与现代高可读新闻正文宋"},
    {"id": "B02", "name": "中文黑体、圆体与标题无衬线", "say": "涵盖特粗黑标题、亲和圆体、极细留白黑、原生窄体压缩与人文黑体家族"},
    {"id": "B03", "name": "传统书法与碑刻书体", "say": "纯净收录正楷、行草、方笔魏碑、蚕头燕尾隶书与古朴篆书五类东方传统书法与金石碑刻书体"},
    {"id": "C01", "name": "字形结构与布白微调", "say": "把控中宫收放、视觉重心、字面率、墨阱防晕补偿、字偶距光学微调以及字距行高节奏"},
    {"id": "C02", "name": "段落行长、基线网格与孤寡行", "say": "围绕最佳阅读行长、基线网格垂直韵律、孤寡行控制与齐行河流防范建立段落秩序"},
    {"id": "C03", "name": "高级排印特性与 OpenType 细节", "say": "运用首字下沉、真小型大写、旧式比例数字、标准连字与替代字形提升出版级精致度"},
    {"id": "D01", "name": "字阶比例、标题搭配与宽距主标", "say": "借模块化音阶、宋黑反差、同族多字重、宽字距全大写副标、电影感宽字距主标与等宽元数据标签构建层级"},
    {"id": "D02", "name": "中西文混排与双语对位", "say": "解决行内中西视觉字高与基线补偿、双语大小层级、真斜体引述及中日韩多语种混排"},
    {"id": "D03", "name": "中文标点规范与断行禁则", "say": "落实 CLReq 避头尾禁则、连续标点挤压、行边标点悬挂与东亚着重号专名线"},
    {"id": "E01", "name": "关键词强调与底衬防融", "say": "通过克制单点花字、荧光笔色带、胶囊色块标签与外描边软影在复杂底图上锁定重点"},
    {"id": "E02", "name": "手写圈注、下划线与旁注体系", "say": "以手绘圈线、荧光波浪下划线、反差吐槽旁注与涂鸦笔刷标语营造自然手写层次"},
    {"id": "F01", "name": "空心轮廓、蒙版与负形嵌字", "say": "保留外描边透底、超粗笔画图纹蒙版、实空双层穿插与反白负形切割字形"},
    {"id": "F02", "name": "结构重构、招牌美术与形态变异", "say": "涵盖共笔字、图形替笔、断桥漏字、复古像素、综艺民间招牌体、二维膨体轮廓、液态流体扭曲、错位切片与二维长影字"},
    {"id": "F03", "name": "沿路径排印与实验版面大字", "say": "以环形弧线路径排字、超大出血无衬线大字排印与异质字族破格混排突破常规线性排布"},
    {"id": "G01", "name": "竖排直书与传统题签注音", "say": "规范自右向左竖排题签、纵中横短数字、旁注 Ruby 夹注与古籍书口现代直排章法"},
    {"id": "G02", "name": "数字、代码与彩色图标专项排印", "say": "锁定表格等宽防抖数字、语法高亮代码、上下标分数、差异行号、编程连字易辨字形及彩色 Emoji 与图标字体"},
    {"id": "H01", "name": "字幕断行、双语与节奏规范", "say": "落实语义断行、双语层级、卡拉OK逐词同步高亮与 Netflix/BBC 阅读速度安全字数红线"},
    {"id": "H02", "name": "字幕防融底衬与无障碍标注", "say": "统筹半透明暗底条、避让换位与声源标注及隐藏式无障碍字幕（CC/SDH）音效与高对比规范"},
    {"id": "I01", "name": "可变字体连续设计轴", "say": "利用 wght/wdth/opsz/GRAD/slnt/ital 等连续与切换设计轴实现无级粗细、字宽、光学尺寸与灰度微调"},
    {"id": "I02", "name": "流体响应与无障碍友好排印", "say": "涵盖跨屏流体响应字号、低分小屏微调清晰渲染及阅读障碍与低视力无障碍友好字体"},
]

# 完整继承并完善基线 7 条硬边界（与 06_分类边界与关联关系.md 严格一致）
BOUNDARIES = [
    {
        "相邻领域": "动效与运动设计（F07）",
        "怎么判断": "把视频暂停在任意一帧，单靠看字形、粗细、配色、排布和断行就能说清的做法归字体与文字设计（F04）；必须播放起来看文字如何滑入、弹出、逐笔写出、弹性缩放或路径位移的归动效与运动设计（F07）",
        "归这边的例子": "粗黑标题与电影感宽字距片头主标（暂停在任意一帧仍能准确判断字族、字距、内白与层级）",
        "归那边的例子": "标题错层揭开、逐字弹跳入场或路径跟随运动轨迹",
    },
    {
        "相邻领域": "视频包装与栏目设计（F14）",
        "怎么判断": "管文字本身静止时的字形骨架、描边、底衬、单点花字样式与语义断行规范的归字体与文字设计（F04）；管字幕条、人名条、吐槽花字栏、章节进度条与常驻角标承担的节目身份功能、可替换字段槽位与全片统一包装模板的归视频包装与栏目设计（F14）",
        "归这边的例子": "双语字幕层级、半透明暗底条与关键词单点强调（管字号比例、对比度与克制强调规则）",
        "归那边的例子": "嘉宾身份下三分之一人名条、固定栏目角标与可复用包装花字栏组件",
    },
    {
        "相邻领域": "平面设计与视觉传达（F02）",
        "怎么判断": "聚焦单组文字、字形分类、衬线气质、微排印参数、中西基线混排、数字代码与字幕自身排印的归字体与文字设计（F04）；统筹整版海报信息架构、设计流派运动、统计图表编码、多栏出版系统或完整品牌 VI 字标规范的归平面设计与视觉传达（F02）",
        "归这边的例子": "中英基线与视觉字号补偿、超大出血无衬线标题张力与模块化字阶比例",
        "归那边的例子": "完整瑞士国际主义海报体系、多栏数据信息图与品牌视觉识别手册",
    },
    {
        "相邻领域": "构图与版式设计（F03）",
        "怎么判断": "管字形选择、字重字号配比、行距字距、标点挤压与文字自身断行规则的归字体与文字设计（F04）；管整块文字放在画面哪块安全区、如何绕开主体轮廓或避让手机 App 互动 UI 浮层的归构图与版式设计（F03）",
        "归这边的例子": "表格等宽数字排印、最佳阅读行长与字幕语义断行规则",
        "归那边的例子": "短视频竖屏 UI 避让安全区、图文跨边界穿插与画面标题留位区",
    },
    {
        "相邻领域": "剪辑手法与节奏（F13）",
        "怎么判断": "规定字幕折几行、在哪里按语义不拆词断行、单行安全字数与主副行静态视觉层级的归字体与文字设计（F04）；规定时间轴上剪掉气口停顿、每句字幕在镜头切换点前后如何对齐切屏节拍的归剪辑手法与节奏（F13）",
        "归这边的例子": "语义断行字幕与字幕阅读速度 CPS 静态字数上限规范",
        "归那边的例子": "字幕卡点切屏、气口跳剪与一屏一拍时间轴节奏剪辑",
    },
    {
        "相邻领域": "色彩与材质设计（F05）",
        "怎么判断": "决定配色体系组合本身或给表面赋予金属、玻璃、纸张、霓虹发光材质渲染属性的归色彩与材质设计（F05）；决定字形轮廓、字重层级、中英基线与复杂背景上文字可读对比度底线（如 WCAG AA）的归字体与文字设计（F04）",
        "归这边的例子": "描边阴影防融合字、半透明暗底条字幕与轮廓透底字（以可读对比与笔画辨识为核心）",
        "归那边的例子": "黑金轻奢配色方案、拉丝金属表面材质或磨砂玻璃物理质感定义",
    },
    {
        "相邻领域": "三维与空间设计（F06）",
        "怎么判断": "保持二维平面字形轮廓、笔画共用、平面等轴挤出或二维长投影造型的归字体与文字设计（F04）；给字母做真实三维建模鼓胀、物理充气褶皱、环境光反射与 PBR 材质渲染的归三维与空间设计（F06）",
        "归这边的例子": "二维膨体气泡轮廓字、液态流体扭曲字与平面等轴透视长投影字（仅限平面矢量造型与轮廓夸张）",
        "归那边的例子": "带物理气压鼓胀、热压封口皱边与金属环境反光的三维充气气球字母渲染",
    },
]

# 100% 精准直达条目 URL（0 根首页，全部经检索或基线核验）
SRC = {
    # Wikipedia 精准条目
    "wiki_vox": {"title": "Vox-ATypI classification - Wikipedia", "url": "https://en.wikipedia.org/wiki/Vox-ATypI_classification", "says": "系统定义 Vox-ATypI 国际西文字体分类标准，区分旧体、过渡、现代、粗衬线、无衬线、手写与断裂体"},
    "wiki_serif": {"title": "Serif - Wikipedia", "url": "https://en.wikipedia.org/wiki/Serif", "says": "详述旧体衬线（Old-Style）、过渡衬线（Transitional）、现代衬线（Didone）与粗衬线（Slab）的笔画轴线与衬脚特征"},
    "wiki_slab": {"title": "Slab serif - Wikipedia", "url": "https://en.wikipedia.org/wiki/Slab_serif", "says": "介绍粗衬线/埃及体以厚重等宽矩形衬脚著称的 19 世纪广告展示字形渊源与现代变体"},
    "wiki_courier": {"title": "Courier (typeface) - Wikipedia", "url": "https://en.wikipedia.org/wiki/Courier_(typeface)", "says": "记载 1955 年 IBM 委托 Howard Kettler 设计的等宽打字机粗衬线体 Courier 及其剧本、终端与代码变体"},
    "wiki_mono": {"title": "Monospaced font - Wikipedia", "url": "https://en.wikipedia.org/wiki/Monospaced_font", "says": "定义等宽字体全部字符占相同水平进距的排印机制，涵盖机械打字机、终端代码、表格纵列与防混淆字符设计"},
    "wiki_sans": {"title": "Sans-serif - Wikipedia", "url": "https://en.wikipedia.org/wiki/Sans-serif", "says": "划分人文、怪诞、新怪诞（如 Helvetica）与几何无衬线四大支系及其视觉辨识差异"},
    "wiki_blackletter": {"title": "Blackletter - Wikipedia", "url": "https://en.wikipedia.org/wiki/Blackletter", "says": "记载哥特黑体/断裂体（Fraktur/Textura）的尖锐折角笔画与中世纪抄本及现代潮流装饰用法"},
    "wiki_roman_caps": {"title": "Roman square capitals - Wikipedia", "url": "https://en.wikipedia.org/wiki/Roman_square_capitals", "says": "阐述古罗马图拉真柱碑刻大写铭文的比例秩序、宽窄韵律与石刻三角形衬脚起源"},
    "wiki_ming": {"title": "Ming (typefaces) - Wikipedia", "url": "https://en.wikipedia.org/wiki/Ming_(typefaces)", "says": "梳理明体/宋体自明代雕版老宋至现代新闻宋体在横竖对比、中宫与衬脚上的演变"},
    "wiki_cjk_sans": {"title": "East Asian sans-serif typeface - Wikipedia", "url": "https://en.wikipedia.org/wiki/East_Asian_sans-serif_typeface", "says": "阐述东亚黑体的人文喇叭口与现代几何平切演进及思源黑体等泛东亚字族架构"},
    "wiki_han_unif": {"title": "Han unification - Wikipedia", "url": "https://en.wikipedia.org/wiki/Han_unification", "says": "详解 Unicode 汉字统一编码下大陆简体、台湾繁体、香港繁体与日韩同码异形字符的地区字形差异"},
    "wiki_clerical": {"title": "Clerical script - Wikipedia", "url": "https://en.wikipedia.org/wiki/Clerical_script", "says": "定义隶书扁方字势、波磔起伏与蚕头燕尾起收笔的经典汉字书体形态"},
    "wiki_seal": {"title": "Seal script - Wikipedia", "url": "https://en.wikipedia.org/wiki/Seal_script", "says": "阐释大篆与小篆匀称圆转、修长对称的线条特征及其在印章与文化纹饰标题中的应用"},
    "wiki_regular": {"title": "Regular script - Wikipedia", "url": "https://en.wikipedia.org/wiki/Regular_script", "says": "梳理楷书与北朝魏碑石刻在汉字书写演进与方笔结构定型中的历史地位"},
    "wiki_ink_trap": {"title": "Ink trap - Wikipedia", "url": "https://en.wikipedia.org/wiki/Ink_trap", "says": "阐释墨阱与光阱（如 Bell Centennial 与 CBS News 36）在笔画尖锐交角挖除缺口以抵消印刷洇墨与屏幕光晕的原理"},
    "wiki_kerning": {"title": "Kerning - Wikipedia", "url": "https://en.wikipedia.org/wiki/Kerning", "says": "定义字偶距为针对特定相邻字符对的局部光学间距微调，以消除视觉空洞"},
    "wiki_leading": {"title": "Leading - Wikipedia", "url": "https://en.wikipedia.org/wiki/Leading", "says": "说明行高/行距决定相邻基线垂直间距，直接影响多行文本的扫读流畅度与版面灰度"},
    "wiki_anatomy": {"title": "Typeface anatomy - Wikipedia", "url": "https://en.wikipedia.org/wiki/Typeface_anatomy", "says": "系统界定字怀、升部、降部、基线、x高度及标题大写与装饰首字等字形解剖术语"},
    "wiki_widows": {"title": "Widows and orphans - Wikipedia", "url": "https://en.wikipedia.org/wiki/Widows_and_orphans", "says": "区分段尾孤行与段首寡行在栏页切换处造成的视觉断裂及标准规避策略"},
    "wiki_river": {"title": "River (typography) - Wikipedia", "url": "https://en.wikipedia.org/wiki/River_(typography)", "says": "阐明两端对齐段落中因单词间距过度拉伸而形成的纵向空白河流缺陷及其修复方法"},
    "wiki_text_figs": {"title": "Text figures - Wikipedia", "url": "https://en.wikipedia.org/wiki/Text_figures", "says": "对比旧式升降数字（Oldstyle Figures）与齐线数字在长文阅读灰度融合上的本质差异"},
    "wiki_ligature": {"title": "Ligature (typography) - Wikipedia", "url": "https://en.wikipedia.org/wiki/Ligature_(typography)", "says": "阐述标准功能连字、装饰连字与现代编程等宽连字在避免笔画碰撞及增强符号识别上的作用"},
    "wiki_hanging": {"title": "Hanging punctuation - Wikipedia", "url": "https://en.wikipedia.org/wiki/Hanging_punctuation", "says": "定义标点悬挂将引号、句号微移出版心边缘外，令文本块视觉边缘呈现光学笔直对齐"},
    "wiki_emphasis": {"title": "Emphasis mark - Wikipedia", "url": "https://en.wikipedia.org/wiki/Emphasis_mark", "says": "介绍东亚排印传统中以字符下方或右侧圆点（着重号）及专名线标注语义重点的做法"},
    "wiki_swiss": {"title": "International Typographic Style - Wikipedia", "url": "https://en.wikipedia.org/wiki/International_Typographic_Style", "says": "总结瑞士国际主义排印在超大无衬线尺度反差、非对称左对齐网格与负空间控制上的核心方法"},
    "wiki_vertical": {"title": "Vertical and horizontal writing in East Asian scripts - Wikipedia", "url": "https://en.wikipedia.org/wiki/Vertical_and_horizontal_writing_in_East_Asian_scripts", "says": "综述东亚传统古籍竖排书口版心与现代屏幕直排的流向、分栏及标点转置规范"},
    "wiki_closed_cap": {"title": "Closed captioning - Wikipedia", "url": "https://en.wikipedia.org/wiki/Closed_captioning", "says": "定义隐藏式字幕与 SDH 听障无障碍字幕规范，涵盖音效提示、音乐符号与说话人标识"},
    "wiki_film_title": {"title": "Film title design - Wikipedia", "url": "https://en.wikipedia.org/wiki/Film_title_design", "says": "介绍电影片头标题排印的字族选择、极宽字距留白与银幕静谧尺度美学"},
    "wiki_all_caps": {"title": "All caps - Wikipedia", "url": "https://en.wikipedia.org/wiki/All_caps", "says": "论证全大写标题须拉宽字距（Tracking）以恢复辨识呼吸，同时解释长正文禁用全大写的原因"},
    "wiki_hinting": {"title": "Font hinting - Wikipedia", "url": "https://en.wikipedia.org/wiki/Font_hinting", "says": "解释字体微调（Hinting）与亚像素渲染如何把矢量轮廓对齐屏幕像素格以保障小字清晰"},
    "wiki_dyslexia": {"title": "OpenDyslexic - Wikipedia", "url": "https://en.wikipedia.org/wiki/OpenDyslexic", "says": "介绍面向阅读障碍人群的加重底部字形、放大开怀与字符防镜像混淆设计理念"},
    "wiki_atkinson": {"title": "Atkinson Hyperlegible - Wikipedia", "url": "https://en.wikipedia.org/wiki/Atkinson_Hyperlegible", "says": "详述美国盲人协会开发的低视力高辨识字体如何通过非镜像差异锚点区分 I/l/1、0/O 与 b/d/p/q"},
    "wiki_emoji_impl": {"title": "Implementation of emojis - Wikipedia", "url": "https://en.wikipedia.org/wiki/Implementation_of_emojis", "says": "系统比较 OpenType 四大彩色字体表（COLR/CPAL、OpenType-SVG、CBDT/CBLC、sbix）的矢量与位图渲染机制"},
    "wiki_display": {"title": "Display typeface - Wikipedia", "url": "https://en.wikipedia.org/wiki/Display_typeface", "says": "定义展示标题字体专用于大字号吸睛场景，支持强烈造型变异、立体透视与非常规轮廓"},
    "wiki_neg_space": {"title": "Negative space - Wikipedia", "url": "https://en.wikipedia.org/wiki/Negative_space", "says": "阐释负空间切割与反白嵌字如何利用底色空隙共同构成字符笔画与双关图形"},
    "wiki_varfont": {"title": "Variable font - Wikipedia", "url": "https://en.wikipedia.org/wiki/Variable_font", "says": "说明 OpenType 可变字体通过连续插值轴（含 wght/wdth/opsz/slnt/ital/GRAD）精细调节字形外观"},
    "wiki_letterspace": {"title": "Letter spacing - Wikipedia", "url": "https://en.wikipedia.org/wiki/Letter_spacing", "says": "定义字距调节（Tracking）通过统一放宽字符间距强化大写片头呼吸感与小字辨识度"},
    "wot_class": {"title": "Words of Type: Classification", "url": "https://wiki.wordsoftype.com/en/entry/classification", "says": "结合 Vox-ATypI 2021 修订脉络阐明跨语系现代字体分类框架"},
    # W3C & Unicode 规范
    "w3c_clreq": {"title": "W3C: Requirements for Chinese Text Layout (CLReq)", "url": "https://www.w3.org/TR/clreq/", "says": "W3C 中文排版需求核心标准，涵盖字族分类、中西混排间距、避头尾、标点挤压、着重号与竖排标点章法"},
    "uax50": {"title": "Unicode UAX #50: Unicode Vertical Text Layout", "url": "https://www.unicode.org/reports/tr50/", "says": "Unicode 竖排字符方向国际标准，精确规定东亚直排中哪些符号保持直立、调用竖排专用字形或顺时针旋转 90 度"},
    "w3c_fonts4": {"title": "W3C: CSS Fonts Module Level 4", "url": "https://www.w3.org/TR/css-fonts-4/", "says": "定义现代 Web 字体族、字宽、OpenType 特性标签、彩色字体与可变字体连续轴渲染规范"},
    "w3c_text3": {"title": "W3C: CSS Text Module Level 3", "url": "https://www.w3.org/TR/css-text-3/", "says": "规范断行规则、对齐、标点悬挂（hanging-punctuation）及多语种文本排版行为"},
    "w3c_text_decor": {"title": "W3C: CSS Text Decoration Module Level 3", "url": "https://www.w3.org/TR/css-text-decor-3/", "says": "规范东亚着重号（text-emphasis）、下划线避让与专名线等文本装饰属性"},
    "w3c_wcag": {"title": "W3C: Web Content Accessibility Guidelines (WCAG) 2.1", "url": "https://www.w3.org/TR/WCAG21/", "says": "规定屏幕文字明度对比度（4.5:1 AA / 7:1 AAA）、SC 1.4.12 文本间距四项底线与无障碍字幕可读要求"},
    "w3c_writing": {"title": "W3C: CSS Writing Modes Level 3", "url": "https://www.w3.org/TR/css-writing-modes-3/", "says": "定义东亚直排（vertical-rl）、字符方向与行内横排的屏幕标准"},
    # Google Fonts Knowledge 精准条目
    "gf_serif": {"title": "Google Fonts Knowledge: Serif", "url": "https://fonts.google.com/knowledge/glossary/serif", "says": "阐释衬线体的笔画末端装饰结构及其在出版与展示标题中的历史演进"},
    "gf_slab": {"title": "Google Fonts Knowledge: Slab serif, Egyptian, or Clarendon", "url": "https://fonts.google.com/knowledge/glossary/slab_serif_egyptian_clarendon", "says": "定义粗衬线/埃及体拥有与主干相近厚度的块状衬脚及低笔画反差特征"},
    "gf_ink_trap": {"title": "Google Fonts Knowledge: Ink trap", "url": "https://fonts.google.com/knowledge/glossary/ink_trap", "says": "定义墨阱是在笔画交汇锐角处刻意挖除负空间，以防小字号油墨洇染或低分屏幕发糊的字形设计技法"},
    "gf_kerning": {"title": "Google Fonts Knowledge: Kerning & kerning pairs", "url": "https://fonts.google.com/knowledge/glossary/kerning_kerning_pairs", "says": "区分字库内嵌字偶距表与设计师针对大标题手工光学字偶距微调的适用边界"},
    "gf_grade": {"title": "Google Fonts Knowledge: Grade axis (GRAD)", "url": "https://fonts.google.com/knowledge/glossary/grade_axis", "says": "阐明可变字体灰度轴（GRAD）可在不改变字符宽度的前提下微调笔画视觉粗细与暗模式补偿"},
    "gf_slant": {"title": "Google Fonts Knowledge: Slant axis (slnt)", "url": "https://fonts.google.com/knowledge/glossary/slant_axis", "says": "定义可变字体倾斜轴（slnt）通过连续负角度参数平滑调节机械倾斜（Oblique）倾角"},
    "gf_italic_axis": {"title": "Google Fonts Knowledge: Italic axis (ital)", "url": "https://fonts.google.com/knowledge/glossary/italic_axis", "says": "定义可变字体真斜体轴（ital）通过 0/1 开关切换为独立草书骨架字形，区别于连续倾角 slnt"},
    "gf_counter": {"title": "Google Fonts Knowledge: Counter", "url": "https://fonts.google.com/knowledge/glossary/counter", "says": "说明字符内白空间与中宫开合对不同字号及屏幕清晰度的决定性影响"},
    "gf_ligature": {"title": "Google Fonts Knowledge: Ligature", "url": "https://fonts.google.com/knowledge/glossary/ligature", "says": "解释连字将相邻字符合为单一优雅字形，涵盖标准连字、可选花饰与等宽代码连字"},
    "gf_script": {"title": "Google Fonts Knowledge: Script", "url": "https://fonts.google.com/knowledge/glossary/script", "says": "界定正式连笔花体与随性笔刷手写字在书写动势与视觉装饰上的边界"},
    "gf_calligraphy": {"title": "Google Fonts Knowledge: Calligraphy", "url": "https://fonts.google.com/knowledge/glossary/calligraphy", "says": "说明平头笔与毛笔书写工具的角度提按如何塑造传统书体与花体特征"},
    "gf_pairing": {"title": "Google Fonts Knowledge: Pairing Typefaces", "url": "https://fonts.google.com/knowledge/choosing_type/pairing_typefaces", "says": "总结建立视觉层级与字族搭配时利用骨架反差与共享比例的原则"},
    # Butterick's Practical Typography 精准条目
    "pt_measure": {"title": "Butterick's Practical Typography: Line length", "url": "https://practicaltypography.com/line-length.html", "says": "论证每行 45–90 字符（Bringhurst 经典区间 45–75 字符）是兼顾扫读效率与换行定位的黄金行长"},
    "pt_widows": {"title": "Butterick's Practical Typography: Widow and orphan control", "url": "https://practicaltypography.com/widow-and-orphan-control.html", "says": "解析段尾孤行与段首寡行的成因及通过微调行距、不换行空格或改词的实操修复方案"},
    "pt_smallcaps": {"title": "Butterick's Practical Typography: Small caps", "url": "https://practicaltypography.com/small-caps.html", "says": "对比原生真小型大写与软件机械缩小的伪小型大写在灰度与笔画粗细上的巨大差距"},
    "pt_figures": {"title": "Butterick's Practical Typography: Alternate figures", "url": "https://practicaltypography.com/alternate-figures.html", "says": "详述旧式比例数字适合正文阅读、等宽齐线数字适合数据表格的分工原则"},
    "pt_letterspace": {"title": "Butterick's Practical Typography: Letterspacing", "url": "https://practicaltypography.com/letterspacing.html", "says": "阐明全大写与大号片头标题须拉宽字距提升呼吸感，同时严禁拉宽长段小写正文字距"},
    "pt_mixing": {"title": "Butterick's Practical Typography: Mixing fonts", "url": "https://practicaltypography.com/mixing-fonts.html", "says": "强调多字体混排时须校准视觉字高与视觉字重，避免名义字号相同却大小失衡"},
    "pt_headings": {"title": "Butterick's Practical Typography: Headings", "url": "https://practicaltypography.com/headings.html", "says": "提出通过克制的模块化字号阶梯、字重反差与段前留白建立清晰阅读层级"},
    "pt_mono": {"title": "Butterick's Practical Typography: Monospaced fonts", "url": "https://practicaltypography.com/monospaced-fonts.html", "says": "解析等宽字体在代码阅读、字符防混淆及纵列对齐中的独特优势与使用边界"},
    # MDN 精准条目
    "mdn_clamp": {"title": "MDN Web Docs: clamp()", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/clamp", "says": "规范 CSS clamp(min, preferred, max) 流体响应字号函数，实现跨视口平滑缩放与上下限兜底"},
    "mdn_varfont": {"title": "MDN Web Docs: Variable Fonts Guide", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Fonts/Variable_fonts", "says": "详解 wght、wdth、opsz、slnt、ital 及自定义 GRAD 轴的 CSS 精确调控机制"},
    "mdn_ligatures": {"title": "MDN Web Docs: font-variant-ligatures", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-variant-ligatures", "says": "说明如何分别开启或关闭常见连字、可选装饰连字与上下文替代字形"},
    "mdn_caps": {"title": "MDN Web Docs: font-variant-caps", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-variant-caps", "says": "精确区分 small-caps（仅小写转小大写 smcp）与 all-small-caps（大写与小写全转小大写 c2sc+smcp）"},
    "mdn_bg_clip": {"title": "MDN Web Docs: background-clip", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/background-clip", "says": "规范 background-clip: text 将图像或渐变纹理裁切填充至粗体字形轮廓内部的技术机制"},
    "mdn_lang_override": {"title": "MDN Web Docs: font-language-override", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-language-override", "says": "规范按 OpenType 语种标签强制调用特定地区字形（如中日韩地区变体）的标准属性"},
    "mdn_palette": {"title": "MDN Web Docs: font-palette", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-palette", "says": "规范 COLR/CPAL 彩色矢量字体与彩色 Emoji 的多色调色板切换与主题适配机制"},
    "mdn_textpath": {"title": "MDN Web Docs: SVG <textPath> Element", "url": "https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/textPath", "says": "规范沿任意贝塞尔曲线、圆环或波浪矢量路径排布文字的精确几何定位方法"},
    "mdn_initial": {"title": "MDN Web Docs: initial-letter", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/initial-letter", "says": "定义首字下沉跨越行数与基线对齐规则，避免传统浮动导致的多行错位"},
    "mdn_hanging": {"title": "MDN Web Docs: hanging-punctuation", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/hanging-punctuation", "says": "规定行首引号与行尾标点悬挂出排印框边缘的光学对齐 CSS 标准"},
    "mdn_stretch": {"title": "MDN Web Docs: font-stretch", "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-stretch", "says": "规范超窄（condensed）至超宽（expanded）原生字宽族档位，反对机械拉扁变形"},
    # 行业权威指南（Netflix / BBC / NN/g）
    "netflix_ttsg": {"title": "Netflix Partner Help: Timed Text Style Guide (General Requirements)", "url": "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617-Timed-Text-Style-Guide-General-Requirements", "says": "制定全球影视流媒体字幕通用规范（双行上限、最短 5/6 秒与最长 7 秒停留时长及 SDH 听障标注要求）"},
    "netflix_zh_ttsg": {"title": "Netflix Partner Help: Chinese (Simplified) Timed Text Style Guide", "url": "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215986007-Chinese-Simplified-Timed-Text-Style-Guide", "says": "制定 Netflix 简体中文（PRC）专项字幕标准：单行 ≤16 字、成人 ≤9 CPS、少儿 ≤7 CPS 及中文标点与数字规范"},
    "bbc_sub": {"title": "BBC Accessibility: Subtitle Guidelines", "url": "https://www.bbc.co.uk/accessibility/forproducts/guides/subtitles/", "says": "确立 BBC 广播级英文字幕标准：阅读速率 160–180 WPM（约 16–18 CPS）、传统横屏 ≤37 字符/行、语义断行与音效提示"},
    "nng_legibility": {"title": "NN/g: Legibility, Readability, and Comprehension", "url": "https://www.nngroup.com/articles/legibility-readability-comprehension/", "says": "区分字符辨识度、段落易读性与理解度三层指标，论证开放字怀与清晰字形对屏幕阅读的关键价值"},
}


def make_term(
    tid,
    name,
    en,
    sub,
    dv,
    say,
    signs,
    near,
    aliases,
    plain,
    when,
    avoid,
    pairs,
    params,
    prompt,
    display_mode,
    media_need,
    related,
    src_keys,
    source_key,
    also=None,
    rev=1,
):
    clean_dv = {
        k: list(dict.fromkeys(v if isinstance(v, list) else ([v] if v else [])))
        for k, v in dv.items()
    }
    item = {
        "id": tid,
        "name": name,
        "en": en,
        "sub": sub,
        "axis": "typo_role",
        "dimValues": clean_dv,
        "state": "own",
        "rev": rev,
        "say": say,
        "signs": signs,
        "near": near,
        "aliases": aliases,
        "plain": plain,
        "when": when,
        "avoid": avoid,
        "pairs": pairs,
        "params": params,
        "prompt": prompt,
        "displayMode": display_mode,
        "mediaNeed": media_need,
        "related": related,
        "sources": [SRC[sk] for sk in src_keys],
        "sourceKey": source_key,
    }
    if also:
        item["also"] = also
    return item
