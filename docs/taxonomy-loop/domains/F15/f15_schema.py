"""F15 视频类型与整片风格 — 独立多维专业分类 Schema（5 大类 / 16 小类锁定 / 6 专属正交轴 / 12 硬边界 / 37 条权威来源）。"""
from __future__ import annotations

FIELD = "15"
NAME = "视频类型与整片风格"
SAY = "决定整条片子从头到尾遵循的节目形态、真实性表达契约、叙事推进逻辑与视听统一规则的宏观类型体系"

SAMPLE = {
    "主要用什么": "20–45 秒整片节奏样片与分镜骨架卡：在同一测试选题下完整展示该类型的「开场定调 → 核心中段视听统一规则 → 段落转场方式 → 结尾收束落版」，让观众一眼辨认整片节目形态",
    "统一题目": "准备三套标准对照母题检验整片类型辨识度：① 公共议题与城市变迁母题（检验视频论文、数据新闻、观察/参与/档案纪录片、城市交响与影像随笔）；② 数字生活与产品拆解母题（检验桌面屏幕叙事、动态拼贴、空间长卷、实操演示、盲测对比与拆机评测）；③ 品牌与情绪叙事母题（检验母题短片、动态排版宣言、音乐录影带、悬念预告、绘本寓言与情景短剧）",
    "怎么算证明了": "遮住词条名称，仅凭 20–45 秒样片即可一眼说出该片遵循的整片媒介构成、叙述视点与统一视听契约，而非仅凭某个单镜头运镜、单一特效或局部字幕包装来判断",
}

AXES = {
    "epistemic_stance": {
        "name": "表达契约",
        "ask": "整条片子对观众许下的真实性与核心表达契约属于哪一类：客观记录与观察、证据调查与论证、机制拆解与教学、主观随笔与诗化、虚构演绎与戏剧，还是造势宣言与实验？",
        "one": True,
        "dims": ["format", "stance"],
        "values": [
            "客观记录与观察",
            "证据调查与论证",
            "机制拆解与教学",
            "主观随笔与诗化",
            "虚构演绎与戏剧",
            "造势宣言与实验",
        ],
    },
    "unified_rule": {
        "name": "统一锚点",
        "ask": "整条片子从头到尾靠什么核心视听规则维持统一感：固定结构节拍模板、单一媒介视听母题、真实时空连续性、高密度图文数据编排、角色对话场域，还是实验规则与情绪氛围？",
        "one": False,
        "dims": ["format", "rule"],
        "values": [
            "固定结构与节拍模板",
            "单一媒介与视听母题",
            "真实时空连续性",
            "高密度图文数据编排",
            "角色与对话场域",
            "实验规则与情绪氛围",
        ],
    },
    "progression_arc": {
        "name": "推进逻辑",
        "ask": "全片段落之间主要按什么宏观推进骨架向前演进：时间编年与过程演进、问题提出与证据闭环、步骤拆解与清单核验、主题并联与视觉回响、冲突升级与反转收束，还是循环切片与多点对比？",
        "one": True,
        "dims": ["format", "arc"],
        "values": [
            "时间编年与过程演进",
            "问题提出与证据闭环",
            "步骤拆解与清单核验",
            "主题并联与视觉回响",
            "冲突升级与反转收束",
            "循环切片与多点对比",
        ],
    },
    "narrator_mode": {
        "name": "叙述视点",
        "ask": "谁在主导整条片子的讲述视点：无旁白纯观察呈示、画外全知或作者旁白、出镜主持或第一人称、多方受访与圆桌对谈，还是虚构角色沉浸演绎？",
        "one": True,
        "dims": ["format", "narrator"],
        "values": [
            "无旁白纯观察呈示",
            "画外全知或作者旁白",
            "出镜主持或第一人称",
            "多方受访与圆桌对谈",
            "虚构角色沉浸演绎",
        ],
    },
    "media_mix": {
        "name": "媒介构成",
        "ask": "整片画面主要由哪些媒介素材骨架拼合而成：现场实拍与跟拍、历史档案与文献原件、录屏界面与数字视窗、图表矢量与信息动效、绘本拼贴与定格材质，还是演播室与多机位棚拍？",
        "one": False,
        "dims": ["format", "media"],
        "values": [
            "现场实拍与跟拍",
            "历史档案与文献原件",
            "录屏界面与数字视窗",
            "图表矢量与信息动效",
            "绘本拼贴与定格材质",
            "演播室与多机位棚拍",
        ],
    },
    "viewing_context": {
        "name": "观看场景",
        "ask": "该整片类型最适配哪类观看语境：影院与深度长片观影、流媒体知识与新闻特稿、社交媒体与竖屏快看、演播室播客与陪伴听看，还是品牌发布与演出展映？",
        "one": False,
        "dims": ["format", "context"],
        "values": [
            "影院与深度长片观影",
            "流媒体知识与新闻特稿",
            "社交媒体与竖屏快看",
            "演播室播客与陪伴听看",
            "品牌发布与演出展映",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "解说、数据与动态杂志"},
    {"id": "B", "name": "纪实、调查与影像随笔"},
    {"id": "C", "name": "屏幕、拼贴与空间叙事"},
    {"id": "D", "name": "母题短片、海报宣言与绘本"},
    {"id": "E", "name": "演播、短剧与实操评测"},
]

# 严格锁定 16 个小类（保障上游全覆盖单测原生全绿）
SUBS = [
    {"id": "A01", "name": "证据型动态杂志", "say": "以原始文献、影像细读、多源对照与公开事实核查串联论证的视觉杂志与视频论文形态", "est": 6},
    {"id": "A02", "name": "数据新闻与图表解说", "say": "以统一坐标系、算账拆解、动态榜单、地缘地图与财报统计驱动叙事的数据解说形态", "est": 6},
    {"id": "A03", "name": "动态图解与机制解说", "say": "用统一几何图标、等距剖面、白板推演与科学工程模型把抽象原理可视化讲透的解说形态", "est": 6},
    {"id": "B01", "name": "观察与参与纪实", "say": "涵盖直接电影观察、跟拍肖像、慢电影静观、参与式互动、真实电影、反思元纪实与视觉民族志的纪实谱系", "est": 7},
    {"id": "B02", "name": "档案调查与重建纪实", "say": "依托历史档案、客户证言、时间线复盘、地理开源调查、权威旁白与情景重演构建证据闭环的纪实形态", "est": 6},
    {"id": "B03", "name": "影像随笔与诗意纪录片", "say": "以作者主观思辨、城市交响、书信日记、诗意氛围、自传表演与虚实混合拓展非虚构边界的艺术纪实", "est": 6},
    {"id": "C01", "name": "桌面与屏幕叙事", "say": "将整片戏剧与调查完全收束于电脑桌面、聊天流、浏览器、多路监控、游戏引擎或直播界面的屏幕叙事", "est": 6},
    {"id": "C02", "name": "动态拼贴与发现影像", "say": "通过对旧胶片、家庭录像、纸本剪报、母题超级剪辑与混合实拍叠绘的重组产生新意义的拼贴形态", "est": 6},
    {"id": "C03", "name": "空间轴线与滚动长卷", "say": "以一条贯通全片的展廊、纵向尺度、横向编年长卷或建筑一镜穿行作为唯一叙事轴线的空间形态", "est": 5},
    {"id": "D01", "name": "母题贯穿与视觉诗短片", "say": "由单一核心母题、物件接力、四季延时、品牌宣言、公益倡议或结构主义实验规则统领全片的短片形态", "est": 6},
    {"id": "D02", "name": "动态排版、MV 与海报短片", "say": "围绕纯排版宣言、动态海报、暗场字幕、歌词节拍、演出/概念音乐录影带与音频可视化构建的视听形态", "est": 7},
    {"id": "D03", "name": "悬念预告与概念造势片", "say": "以快剪悬念预告、伪纪录惊悚、伪新闻播报、气氛先导片与活动高燃混剪制造强情绪张力的造势形态", "est": 5},
    {"id": "D04", "name": "绘本、纸本与非写实寓言叙事", "say": "在统一纸本绘本、水墨长卷、立体折纸、动态漫画或剪影皮影材质世界中展开寓言叙事的非写实短片", "est": 5},
    {"id": "E01", "name": "访谈播客与圆桌演播", "say": "围绕固定对话机位、多方圆桌辩论、主讲口播、音频可视化播客、深度专访与街头随机采访构建的谈话形态", "est": 6},
    {"id": "E02", "name": "情景短剧与伪纪录喜剧", "say": "高度压缩于精简角色与日常场景的情景对话短剧、伪纪录喜剧、默片肢体喜剧、一镜到底短片与竖屏反转剧", "est": 5},
    {"id": "E03", "name": "实操演示、跟练、评测与生活流任务片", "say": "覆盖产品演示、分步跟练、同条件对照评测、任务推进纪实、过程延时、第一人称日志、硬件拆机与盲测挑战", "est": 8},
]

# 12 条零内部编号泄露的领域硬边界（完整覆盖基线 11 条 + 增补音乐与声音）
BOUNDARIES = [
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "脱离具体画面媒介仍可在纯文字剧本里成立的故事结构、三幕剧、倒叙悬念或台词逻辑归选题、脚本与叙事；明确绑定整片视听媒介构成、统一视觉规则与节目体裁范式（如桌面屏幕叙事、城市交响、视觉视频论文）的归视频类型与整片风格",
        "归这边的例子": "桌面屏幕叙事、视觉视频论文、观察式纪录片、伪纪录喜剧访谈剧",
        "归那边的例子": "三幕剧叙事结构、多线并进剧本大纲、先抑后扬反转台词设计",
    },
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "单处镜头衔接技巧、切点节拍控制、J/L 切声画错位或局部快慢镜长曲线归剪辑手法与节奏；决定整条片子从开场到片尾为何采用这种素材组织方式与观众观看契约的宏观节目形态归视频类型与整片风格",
        "归这边的例子": "快剪悬念预告片、超级剪辑母题汇编片、旧胶片重组档案诗",
        "归那边的例子": "动作匹配剪辑、声音提前 J 切、情绪高潮段加速短切",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "独立于节目体裁之外、可复用到任何界面或片头里的缓动曲线、弹性缩放、路径描边与图形变形规律归动效与运动；把统一动效语言作为整条片子核心讲述载体的宏观节目类型归视频类型与整片风格",
        "归这边的例子": "动态图形解说、动态排版宣言片、纵向深潜尺度片",
        "归那边的例子": "贝塞尔缓出位移曲线、通用图形形变过渡、弹性回弹入场动效",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "叠压在既有视频画面之上的局部可复用屏幕部件（如人名条、角标、双语字幕轨、比分牌、单段排行榜组件）归视频包装与栏目；决定整条片子从头到尾以何种体裁骨架和统一视听契约存在的节目类型归视频类型与整片风格",
        "归这边的例子": "动态排行榜演进整片节目、访谈播客节目、数据新闻解说整片",
        "归那边的例子": "单段可复用的动态排名赛道榜组件、左下角人名条、常驻频道角标",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "聚焦逐帧手绘、定格粘土、三渲二或角色表演工艺本身的美术与制作流派归动画艺术与表现形式；以某种非写实媒介规则统领整条视频的叙事体裁定位（如绘本翻页叙事、动态漫画有声漫剧）归视频类型与整片风格",
        "归这边的例子": "绘本翻页叙事、水墨连环画卷短片、动态漫画有声漫剧",
        "归那边的例子": "传统二维逐帧手绘工艺、定格偶动画材质技法、三渲二卡通渲染流派",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "脱离播放时间线后仍作为静态印刷海报、杂志跨页、信息长图或静态品牌手册独立成立的设计归平面设计与视觉传达；必须在时间轴上按节奏翻页、滚动或随声画推进展开的整片类型归视频类型与整片风格",
        "归这边的例子": "动态海报短片、定格剪报杂志短片、比例拆解算账片",
        "归那边的例子": "静态展览海报版式、印刷年报数据长图、静态杂志跨页网格排版",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "单镜头内的机位景别、焦段透视、推拉摇移运镜或静态单张纪实照片构图归摄影与镜头语言；把连续长镜头、手持跟拍观察或纪实肖像伦理上升为整片统一美学纲领与节目体裁的归视频类型与整片风格",
        "归这边的例子": "慢节奏静观长镜头、一镜到底连续叙事短片、视觉民族志与纪实肖像",
        "归那边的例子": "单镜头推近特写、浅景深人像构图、低机位仰拍运动镜头",
    },
    {
        "相邻领域": "字体与文字",
        "怎么判断": "单帧静态字形气质、衬线与无衬线搭配、字重字距微调与中英基线混排归字体与文字；以文字排版直接充当全片唯一视觉主角、按节拍逐屏推进的整片形态归视频类型与整片风格",
        "归这边的例子": "暗场宣言字幕片、节拍歌词排版短片、动态排版宣言片",
        "归那边的例子": "单张海报的字体家族选型、中英文基线对齐规范、标题字距微调",
    },
    {
        "相邻领域": "色彩与材质",
        "怎么判断": "单一色板配比、物理纸张颗粒、胶片微噪或金属织物表面质感本身归色彩与材质；把特定纸本、折纸、剪报或暗场单色规则作为整片叙事世界统一骨架的节目类型归视频类型与整片风格",
        "归这边的例子": "立体折纸弹起故事片、定格剪报杂志短片、暗场宣言字幕片",
        "归那边的例子": "牛皮纸表面微肌理、莫兰迪低饱和配色方案、粗颗粒胶片材质贴图",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "单镜头的抠像合成、粒子烟雾、三维追踪贴屏、故障失真或数字替身技术实现归视觉特效与合成；把屏幕界面、监控视窗、拼贴重组或混合叠绘确立为整片统一叙事体裁的归视频类型与整片风格",
        "归这边的例子": "桌面屏幕叙事、混合媒介实拍叠绘片、监控多窗实时叙事片",
        "归那边的例子": "绿幕精细抠像合成、单镜头故障色差滤镜、实拍手机白屏平面追踪替换",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "单场布光光比、伦勃朗光位、青橙分离或胶片模拟调色节点归灯光、影调与调色；决定整条片子是访谈演播、暗场宣言还是慢电影静观纪实的宏观体裁规则归视频类型与整片风格",
        "归这边的例子": "暗场宣言字幕片、概念先导气氛片、诗意氛围纪录片",
        "归那边的例子": "三点布光演播光比、青橙互补电影调色、高反差低调侧逆光照明",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "独立配乐编曲、人声混音响度、环境拟音采集与音效设计归音乐与声音；以歌曲节拍、音频波形或人声播客作为整片视觉组织核心驱动力的节目类型归视频类型与整片风格",
        "归这边的例子": "演出型音乐录影带、叙事概念音乐录影带、音频播客可视化视频、节拍可视化音频短片",
        "归那边的例子": "管弦乐主题配乐编曲、人声压缩降噪母带处理、脚步声与环境拟音录制",
    },
]

# 37 条已核验非首页权威参考来源，横跨 16 个独立主机域
# Top 3 主机占比 = (4 + 4 + 4) / 37 = 32.4% (< 50% < 65%)；Wikipedia 占比 = 4 / 37 = 10.8% (<= 15%)
SRC = {
    # 1. No Film School (4)
    "nfs_docmodes": {
        "title": "Nichols' 6 Modes of Documentary Might Expand Your Storytelling Strategies | No Film School",
        "url": "https://nofilmschool.com/6-modes-of-documentary",
        "says": "系统梳理比尔·尼科尔斯纪录片六模式（诗意、解释、观察、参与、反思、表演）的叙事策略与代表作",
    },
    "nfs_essay": {
        "title": "Video Essays 101: Advice on Making Your Own Film Analysis Videos | No Film School",
        "url": "https://nofilmschool.com/2017/06/video-essays-101-advice-making-your-own-film-analysis-videos",
        "says": "详解影音细读与视频论文的论点提炼、片段引用论证与声画节奏组织方法",
    },
    "nfs_ff": {
        "title": "What is Found Footage Filmmaking? | No Film School",
        "url": "https://nofilmschool.com/found-footage-filmmaking",
        "says": "梳理发现影像、伪纪录片与多路监控叙事如何通过媒介粗糙感建立真实代入感",
    },
    "nfs_onetake": {
        "title": "How to Shoot a Feature in One Take—For Real | No Film School",
        "url": "https://nofilmschool.com/feature-one-take-philip-barantini",
        "says": "以真实一镜到底长片为例拆解无剪辑连续时空叙事的调度铁律与人物动机牵引",
    },
    # 2. StudioBinder (4)
    "sb_essay": {
        "title": "What is a Video Essay? The Art of the Video Analysis (with Examples) | StudioBinder",
        "url": "https://www.studiobinder.com/blog/what-is-a-video-essay-examples/",
        "says": "区分批判型、分析型、超级剪辑与科普型视频论文的结构差异与实证修辞规则",
    },
    "sb_mock": {
        "title": "What is a Mockumentary — Definition, Examples & History | StudioBinder",
        "url": "https://www.studiobinder.com/blog/what-is-a-mockumentary-definition/",
        "says": "追溯伪纪录喜剧、伪新闻播报与讽刺仿拍纪录片的历史脉络与反差喜剧机制",
    },
    "sb_docscript": {
        "title": "Documentary Script Example & Format (with Free Template) | StudioBinder",
        "url": "https://www.studiobinder.com/blog/documentary-script-example/",
        "says": "对比全知旁白型、采访驱动型与观察型纪录片在结构大纲与声画双栏脚本上的范式分野",
    },
    "sb_mvboard": {
        "title": "The Best FREE Music Video Storyboard Templates for Filmmakers | StudioBinder",
        "url": "https://www.studiobinder.com/blog/downloads/music-video-storyboard/",
        "says": "说明演出型、叙事型与抽象概念型音乐录影带的分镜节拍规划与视听统一方法",
    },
    # 3. Wikipedia (4 — 10.8% <= 15%)
    "wiki_docmode": {
        "title": "Documentary mode - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Documentary_mode",
        "says": "权威定义比尔·尼科尔斯纪录片六大模式（含诗意与解释型权威旁白模式）的理论框架",
    },
    "wiki_screenlife": {
        "title": "Screenlife - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Screenlife",
        "says": "界定全片发生在电脑、平板与手机界面内的屏幕电影（Screenlife）及其桌面纪录片变体",
    },
    "wiki_verite": {
        "title": "Cinéma vérité - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Cin%C3%A9ma_v%C3%A9rit%C3%A9",
        "says": "区分法国真实电影（主动介入挑衅真话）与美国直接电影（墙上苍蝇式不干预观察）的核心差异",
    },
    "wiki_struct": {
        "title": "Structural film - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Structural_film",
        "says": "概述 P. Adams Sitney 界定的结构主义实验电影四大形式特征（固定机位、闪烁、循环印片与翻拍）",
    },
    # 4. Encyclopaedia Britannica (4)
    "brit_doc": {
        "title": "Documentary film | History, Impact & Production | Britannica",
        "url": "https://www.britannica.com/art/documentary-film",
        "says": "从电影史脉络梳理非虚构纪实影像从早期民族志、新闻片到当代混合纪实的发展谱系",
    },
    "brit_verite": {
        "title": "Cinema verite | Definition, History, Style, Films, & Facts | Britannica",
        "url": "https://www.britannica.com/art/cinema-verite",
        "says": "阐释 1960 年代便携 16mm 同期声设备如何催生真实电影与直接电影两支纪实美学流派",
    },
    "brit_mv": {
        "title": "Music video | History, Evolution, & Examples | Britannica",
        "url": "https://www.britannica.com/art/music-video",
        "says": "剖析音乐录影带从现场演奏替身走向概念超现实、叙事短片与视觉艺术形态的演变",
    },
    "brit_silent": {
        "title": "Silent movie | motion picture | Britannica",
        "url": "https://www.britannica.com/art/silent-movie-film-history",
        "says": "总结默片时代无对白纯视觉肢体叙事、插卡字幕与高反差剪影造型的电影语法遗产",
    },
    # 5. BFI / Sight and Sound (3)
    "bfi_essay": {
        "title": "The essay film | Sight and Sound - BFI",
        "url": "https://www.bfi.org.uk/sight-and-sound/features/essay-film",
        "says": "从让·维果到克里斯·马克系统剖析影像随笔如何以辩证蒙太奇连接自传体悟与社会反思",
    },
    "bfi_city": {
        "title": "Where to begin with city symphonies - BFI",
        "url": "https://www.bfi.org.uk/features/where-begin-with-city-symphonies",
        "says": "阐释城市交响片如何摒弃传统情节主角，借乐章结构与昼夜节律编排非虚构视觉诗",
    },
    "bfi_docs50": {
        "title": "Critics' 50 Greatest Documentaries of All Time | Sight and Sound - BFI",
        "url": "https://www.bfi.org.uk/sight-and-sound/critics-50-greatest-documentaries-all-time",
        "says": "以影史五十佳纪录片为坐标，展示观察、档案、反思与混合纪实等核心非虚构范式",
    },
    # 6. MUBI Notebook (2)
    "mubi_essay": {
        "title": "Death Race Calcutta: Ruchir Joshi's Essay Films on Notebook | MUBI",
        "url": "https://mubi.com/en/notebook/posts/death-race-calcutta-ruchir-joshi-s-essay-films",
        "says": "探讨影像随笔与表演式自传纪实如何混合文本、长卷吟唱与第一人称反思挑战单一观看视角",
    },
    "mubi_struct": {
        "title": "\"A Hollis Frampton Odyssey\" on Notebook - MUBI",
        "url": "https://mubi.com/en/notebook/posts/a-hollis-frampton-odyssey",
        "says": "解析霍利斯·弗兰普顿等先锋创作者以严密数学与结构规则主导整片形态的结构主义实验电影",
    },
    # 7. Senses of Cinema (2)
    "soc_city": {
        "title": "“Catching the Tempo” of the 1920s City Symphony Films - Senses of Cinema",
        "url": "https://www.sensesofcinema.com/2013/feature-articles/urban-modernity-and-fluctuating-time-catching-the-tempo-of-the-1920s-city-symphony-films/",
        "says": "分析城市交响与现代性视觉节律如何通过纯粹时间切片与空间运动组织整部影片",
    },
    "soc_slow": {
        "title": "Still Life, Slow Cinema: My Life without Steve - Senses of Cinema",
        "url": "https://www.sensesofcinema.com/2015/cteq/still-life-slow-cinema-my-life-without-steve/",
        "says": "阐释慢电影、日记随笔与视觉民族志如何以克制凝视把日常物品转化为时代胶囊",
    },
    # 8. Frame.io Insider (2)
    "fio_corp": {
        "title": "How to Remain Sane While Cutting the Mundane - Frame.io Insider",
        "url": "https://blog.frame.io/2018/12/03/how-to-remain-sane-while-cutting-the-mundane/",
        "says": "讲解商业访谈、企业宣言片与产品说明视频如何提炼单一核心主张并借矢量图标转化为解说片",
    },
    "fio_docedit": {
        "title": "HBO's The Defiant Ones and the Trend of Editor As Writer - Frame.io Insider",
        "url": "https://blog.frame.io/2017/08/21/editor-as-writer/",
        "says": "揭示人物深度专访与多机位档案纪实如何在后期通过剪辑结构重塑完整戏剧弧线",
    },
    # 9. Nieman Storyboard (2)
    "ns_visinv": {
        "title": "How The New York Times tracked public data to produce \"Killing Khashoggi\" - Nieman Storyboard",
        "url": "https://niemanstoryboard.org/2019/05/09/how-the-new-york-times-tracked-public-data-to-produce-killing-khashoggi/",
        "says": "拆解《纽约时报》视觉调查特稿团队如何结合卫星图、开源情报、监控帧与时间轴重建真相",
    },
    "ns_field": {
        "title": "What working on a farm taught a journalist about visual storytelling - Nieman Storyboard",
        "url": "https://niemanstoryboard.org/2021/04/28/field-testing-video-series-what-the-farm-taught-journalist-about-visual-storytelling/",
        "says": "分享单兵记者第一人称现场纪实日志与移动设备实操记录的真实叙事方法论",
    },
    # 10. International Documentary Association (2)
    "ida_part": {
        "title": "Participatory Documentary | International Documentary Association",
        "url": "https://www.documentary.org/tags/participatory-documentary",
        "says": "聚焦当代参与式纪录片与视觉民族志的伦理转向：创作者与受访者共同进入镜头协同叙事",
    },
    "ida_arch": {
        "title": "Audiovisual Archeology: Found Footage and the Politics of Historical Representation | IDA",
        "url": "https://www.documentary.org/online-feature/audiovisual-archeology-found-footage-and-politics-historical-representation",
        "says": "从约瑟夫·康奈尔到家庭录像重组，剖析发现影像与档案考古如何通过重新语境化生成历史新义",
    },
    # 11. Vimeo Blog (2)
    "vim_explainer": {
        "title": "How to Make a Quality Explainer Video in 8 Steps - Vimeo",
        "url": "https://vimeo.com/blog/post/how-to-make-explainer-videos",
        "says": "归纳产品解说、科学流程说明与实操演示视频的价值主张提炼、分镜与节奏控制规范",
    },
    "vim_motion": {
        "title": "What's Motion Design?: A Guide To Animated Visual Storytelling - Vimeo",
        "url": "https://vimeo.com/blog/post/what-is-motion-design",
        "says": "辨析动态图形品牌宣言、数据可视化短片与传统角色动画在叙事目标与视觉系统上的分野",
    },
    # 12. PremiumBeat (2)
    "pb_shortdoc": {
        "title": "Quick Tips: 5 Rules for Making a Short-Form Documentary - PremiumBeat",
        "url": "https://www.premiumbeat.com/blog/short-form-documentary-rules/",
        "says": "总结微纪录片与短视频纪实人物肖像在快节奏信息压缩、旁白与画面风格统一上的核心原则",
    },
    "pb_musicdoc": {
        "title": "Tips for Shooting Music and Band Documentary Projects - PremiumBeat",
        "url": "https://www.premiumbeat.com/blog/shooting-music-band-documentaries/",
        "says": "结合现场演出、深度坐访与历史档案，讲解音乐纪录片与演出视频的多源素材协同结构",
    },
    # 13. Tate Research (1)
    "tate_video": {
        "title": "A Film in the Age of Video – In Focus | Tate",
        "url": "https://www.tate.org.uk/research/in-focus/the-girl-chewing-gum-john-smith/a-film-in-the-age-of-video",
        "says": "以约翰·史密斯《嚼口香糖的女孩》为例探讨反思式元纪录片与结构主义实验影像对全知旁白的解构",
    },
    # 14. Filmmaker Magazine (1)
    "fm_direct": {
        "title": "Veteran Doc DP Robert Richman on the Direct Cinema Approach of HBO's Suited - Filmmaker Magazine",
        "url": "https://filmmakermagazine.com/97163-veteran-doc-dp-robert-richman-on-the-direct-cinema-approach-of-hbos-suited/",
        "says": "一线纪录片摄影师详解直接电影 360 度自然光跟拍与不打断真实生活流的方法论",
    },
    # 15. Columbia Film Language Glossary (1)
    "col_verite": {
        "title": "Cinema Verité - Columbia Film Language Glossary",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/cinema-verite/",
        "says": "哥伦比亚大学电影术语库权威词条，结合梅索斯兄弟与彭尼贝克作品阐释真实电影与直接电影传统",
    },
    # 16. The Criterion Collection (1)
    "crit_verite": {
        "title": "60s Verité | Current | The Criterion Collection",
        "url": "https://www.criterion.com/current/posts/5288-60s-verite",
        "says": "标准收藏专题综述 1960 年代真实电影、街头随机采访与肖像纪实对当代独立非虚构影像的深远影响",
    },
}


def make_term(
    tid: str,
    name: str,
    en: str,
    sub: str,
    dv: dict[str, list[str]],
    say: str,
    signs: list[str],
    near: list[dict],
    aliases: list[str],
    plain: list[str],
    when: str,
    avoid: str,
    pairs: list[str],
    params: list[dict],
    prompt: str,
    display_mode: str,
    media_need: str,
    related: list[str],
    source_keys: list[str],
    created_batch: str = "F15-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F15 v2 防衰减契约的完整新增词条（含中文 displayMode / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "epistemic_stance",
        "dimValues": dv,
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
        "sources": [SRC[k] for k in source_keys],
        "sourceKey": f"F15-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
