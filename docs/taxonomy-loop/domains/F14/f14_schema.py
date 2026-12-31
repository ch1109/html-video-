"""F14 视频包装与栏目 — 独立多维专业分类 Schema（8 大类 / 20 小类 / 6 专属正交轴 / 10 硬边界 / 35 条权威来源）。"""
from __future__ import annotations

FIELD = "14"
NAME = "视频包装与栏目"
SAY = "覆盖栏目频道识别与片头片尾、人物时空铭牌、多窗演播重构、章节进度导视、字幕花字与弹卡、原文引证与运动跟踪、实时数据比分沙盘及直播商业交互部件的动态视听包装体系"

SAMPLE = {
    "主要用什么": "6–10 秒标准动态包装对比样片：在统一实拍口播/演播/赛事/航拍测试底片上，完整演示该包装部件的「安全区入场 → 清晰停留/数据刷新 → 避让响应 → 干净退场」全生命周期，并短暂叠加红黄安全区参考框示意",
    "统一题目": "准备三套标准母带检验动态包装工业可用性：① 16:9 双人访谈与口播实测底片（检验人物条、双语字幕、花字、引语名牌、章节导航与讲者小窗避让）；② 赛事直播与多路连线演播底片（检验比分牌、罚停计时、实时数据浮层、新闻双窗、弹幕精选与商业锚点）；③ 航拍城市与文档录屏底片（检验原文批注、引线放大、运动跟踪标签、地图路线沙盘与竖屏重构）",
    "怎么算证明了": "遮住词条名称，仅凭 6–10 秒叠压成片即可一眼辨认该部件承担的栏目识别、人地时说明、导航进度、字幕提示、举证追踪或实时数据功能，且在安全区内高对比清晰可读、不遮挡人脸与核心主体",
}

AXES = {
    "lifecycle": {
        "name": "生命周期",
        "ask": "该包装部件在播放时间线上以何种触发与存续节奏运行：常驻锚定、随句同步更新、随事件脉冲触发、随章节阶段切换、绑定画面目标追踪，还是独立全屏接管？",
        "one": True,
        "dims": ["packaging", "lifecycle"],
        "values": [
            "常驻锚定",
            "随句同步更新",
            "随事件脉冲触发",
            "随章节阶段切换",
            "绑定画面目标追踪",
            "独立全屏接管",
        ],
    },
    "screen_zone": {
        "name": "安全区位",
        "ask": "该包装部件遵循广播与新媒体安全边距规范时，通常锚定在下三分之一与底边、顶部与四角、侧边留白、全屏分栏重构，还是画内随主体动态落位？",
        "one": False,
        "dims": ["packaging", "zone"],
        "values": [
            "下三分之一与底边",
            "顶部与四角安全区",
            "画面侧边与留白区",
            "全屏满幅或分栏重构",
            "画内随主体动态落位",
        ],
    },
    "layer_mode": {
        "name": "叠压方式",
        "ask": "该包装部件如何与底层视频画面发生空间关系：轻透明浮层叠压、实色底板高对比叠压、多窗边框重构画幅，还是短暂/完整全屏接管？",
        "one": True,
        "dims": ["packaging", "layer"],
        "values": [
            "轻透明浮层叠压",
            "实色底板高对比叠压",
            "多窗边框重构画幅",
            "短暂或完整全屏接管",
        ],
    },
    "data_binding": {
        "name": "数据绑定",
        "ask": "该包装部件的内容与动态变化主要由什么信号驱动：人工编辑文案模板、语音识别字幕时间轴、章节流程节点、平面/三维运动跟踪、实时接口赛事流，还是直播互动商业信号？",
        "one": False,
        "dims": ["packaging", "binding"],
        "values": [
            "人工编辑文案与模板",
            "语音识别与字幕时间轴",
            "章节标记与流程节点",
            "平面或三维运动跟踪",
            "实时接口与赛事数据流",
            "直播互动与商业信号",
        ],
    },
    "attention_weight": {
        "name": "视觉权重",
        "ask": "在画内信息层级中，该部件对观众注意力的抢夺强度属于低扰常驻退居背景、中度提示辅助理解，还是高优聚焦主视觉接管？",
        "one": True,
        "dims": ["packaging", "weight"],
        "values": [
            "低扰常驻退居背景",
            "中度提示辅助理解",
            "高优聚焦主视觉接管",
        ],
    },
    "broadcast_context": {
        "name": "播出形态",
        "ask": "该包装部件最常活跃于广播电视与新闻纪实、知识科普与口播测评、赛事转播与电竞数据、直播带货与互动演播，还是影视正片与竖屏新媒体？",
        "one": False,
        "dims": ["packaging", "context"],
        "values": [
            "广播电视与新闻纪实",
            "知识科普与口播测评",
            "赛事转播与电竞数据",
            "直播带货与互动演播",
            "影视正片与竖屏新媒体",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "栏目识别、片头片尾与频道导视"},
    {"id": "B", "name": "人物身份、时空铭牌与引语栏"},
    {"id": "C", "name": "多窗演播、连线与屏幕重构"},
    {"id": "D", "name": "章节导航、议程进度与状态提示"},
    {"id": "E", "name": "字幕系统、语气花字与弹卡提示"},
    {"id": "F", "name": "原文引证、引线标注与运动跟踪"},
    {"id": "G", "name": "实时数据浮层、赛事比分与空间沙盘"},
    {"id": "H", "name": "直播互动与商业口播组件"},
]

SUBS = [
    {"id": "A01", "name": "片头、总包与过场识别", "say": "以全屏片头、冷开场落标、过场垫片、频道总包呼号与赞助冠名确立栏目归属与品牌辨识", "est": 5},
    {"id": "A02", "name": "常驻角标、导视与合规提示", "say": "在安全区角落或底边持续驻留台标、新闻滚条、议题顶标、内容分级与版权保护条", "est": 5},
    {"id": "A03", "name": "片尾引导、演职与待机收束", "say": "承接正片收尾的片尾引导、滚动演职员表、下集预告挂片、交互尾屏位与播控待机垫屏", "est": 5},
    {"id": "B01", "name": "人物身份、背书与引语铭牌", "say": "在发言或引用瞬间交代单双人身份、远程嘉宾、机构背书、引语出处与社媒关注账号", "est": 6},
    {"id": "B02", "name": "时空坐标、年代与播出状态标", "say": "精准交代拍摄地点日期、直播状态、等宽时间码、历史纪年锚点与档案资料出处", "est": 5},
    {"id": "C01", "name": "讲者小窗与分栏演示框", "say": "通过讲者画中画小窗、资料并排栏、反应联动框与竖屏上下分栏避免人像与内容遮挡", "est": 4},
    {"id": "C02", "name": "多路连线、演播插窗与画幅重构", "say": "用双窗连线、多人圆桌宫格、演播室肩上大屏与横转竖安全底框重构多源演播空间", "est": 4},
    {"id": "D01", "name": "章节分幕与层级导视", "say": "通过全屏章节卡、悬浮小节条、目录高亮页、面包屑路径与合集编号构建清晰结构感", "est": 5},
    {"id": "D02", "name": "进度轨、计时与回执状态", "say": "以顶部进度条、任务打勾回执、倒计时条、问答回合指示与章节书签实时反馈进程", "est": 5},
    {"id": "E01", "name": "字幕轨道与无障碍规范", "say": "涵盖双语字幕条、逐词高亮口播、听障无障碍声景字幕、发言人分色与弹幕避让安全轨", "est": 5},
    {"id": "E02", "name": "语气花字、结论浮字与词典注脚", "say": "紧贴情绪重音与信息重点弹出综艺语气花字、结论横幅、剪辑师吐槽注脚与术语小词典", "est": 4},
    {"id": "E03", "name": "贴图弹卡、操作提示与互动引导", "say": "在侧边留白适时弹出物件贴图、商品参数卡、按键帽操作贴、站内信息卡与二选一投票卡", "est": 5},
    {"id": "F01", "name": "原文举证、圈注与法规出处", "say": "直接在文件截图与文献原件上划亮举证、手写荧光圈注、边栏校样修订与法规论文出处卡", "est": 4},
    {"id": "F02", "name": "引线注释、局部放大与聚光聚焦", "say": "通过折线引线、高倍放大镜旁窗、双向尺寸标尺、爆炸拆解标签与聚光压暗框精准指物", "est": 5},
    {"id": "F03", "name": "运动跟踪与空间锚点标", "say": "依赖平面或三维运动跟踪将说明标、人物头顶跟标、航拍地标牌与物体锁定框钉在动态目标上", "est": 4},
    {"id": "G01", "name": "实时数据浮层、仪表与行情滚屏", "say": "以等宽动态读数、多面板运营大屏、对比高亮条、指针表盘、金融滚屏与走势折线呈现指标", "est": 6},
    {"id": "G02", "name": "赛事比分、动态榜单与对阵树", "say": "服务体育与电竞转播的比分牌、赛道排名榜、投票对比条、罚停计时牌、对阵卡与晋级树", "est": 6},
    {"id": "G03", "name": "地图路线、气象与地形沙盘", "say": "在弱化杂讯的地理底图上绘制行程路线、跨洲弧线、街区时序演进、台风气象与地形高程剖面", "est": 5},
    {"id": "H01", "name": "直播弹幕、打赏与互动队列", "say": "把直播间观众互动转化为精选上屏卡、打赏目标进度条、观众提问队列与中奖名单滚屏", "est": 4},
    {"id": "H02", "name": "商业口播转化与合规声明条", "say": "承载优惠券限时锚点、商品讲解号挂件、商业植入广告标识与法定合规免责提示条", "est": 4},
]

BOUNDARIES = [
    {
        "相邻领域": "字体与文字",
        "怎么判断": "静止时单看字形气质、字重对比、描边底衬、单点艺术字静态样式、中英基线混排与纯文本断行规则的归字体与文字；文字连同底板、安全区落位、可替换数据槽位、人脸避让规则与进退时机一起承担节目识别、人名介绍、字幕同步、章节导航或数据播报功能的归视频包装与栏目",
        "归这边的例子": "双语字幕条与语气花字（固定底部安全区深色底条同步切换主副对白，或在重音帧弹出并主动避让人脸与主字幕的栏目部件）",
        "归那边的例子": "单帧静态海报里的中英混排字号比例、字体家族选型或单个关键词的静态描边发光样式",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "剥离视频播放时间线后，仍能作为一张静态信息图、数据海报、印刷版面或静态品牌规范手册独立读懂成立的归平面设计与视觉传达；必须随播放进度、镜头切换或实时数据流触发并叠压在视频画面上工作的归视频包装与栏目",
        "归这边的例子": "数据浮层与常驻角标（随指标变化实时更新等宽数值，或跨镜头锁定视频安全区角落的动态部件）",
        "归那边的例子": "印刷年报里的静态百分比人口比例图、静态企业品牌标志组合规范或单页静态信息长图",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "抽离节目身份与播出语境后，换到任何按钮、图标或通用卡片上仍能复用的缓动入场曲线、弹性缩放、纯下划线托底动作与通用数字滚动规律的归动效与运动；绑定明确栏目角色、安全区位置、数据槽位与播控触发时机的节目功能部件归视频包装与栏目",
        "归这边的例子": "受访者首次开口时在左下安全区弹出的人物条，或随比赛进程实时刷新节次与比分的赛事比分牌",
        "归那边的例子": "通用矩形色块的贝塞尔缓出位移曲线、无节目语境的通用数字跳变递增动效",
    },
    {
        "相邻领域": "构图与版式",
        "怎么判断": "管理单张画面或静态视频帧内主体落点、视线引导、留白比例与纯几何分屏/静态画中画比例排布的归构图与版式；专门管理讲者小窗、连线双窗、肩上插窗何时触发、如何配套标题状态条以及随录屏光标主动避让切换停靠角的动态栏目组件归视频包装与栏目",
        "归这边的例子": "录屏光标靠近右下角时自动滑移让位的讲者小窗，或主播与现场连线并配套地点与主题底条的双窗包装",
        "归那边的例子": "静态三分法摄影构图、九宫格静态面积分割或左右等分双人对话的纯空间几何排布",
    },
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "决定前后镜头切在哪一帧、镜长曲线、多线交替频率、删减口播空白气口以及按阅读速度卡定单屏停留秒数与清场切屏时刻的归剪辑手法与节奏；叠压在画面之上承担安全区定位、底条对比度、双语同步、章节导视、举证与数据呈现的图文功能部件归视频包装与栏目",
        "归这边的例子": "固定在顶部逐格填色的进度章节条，或底部安全区带深色底衬同步切换的双语字幕条",
        "归那边的例子": "按每秒字数上限卡定每句字幕停留秒数与清场切屏点，或按鼓点重音精准硬切镜头",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "向画面添加雨雪雾光、做旧故障、纯科幻装饰界面，或用平面跟踪把实拍手机白屏、街边广告牌伪装替换为逼真假画面的像素级合成归视觉特效与合成；面向观众承载文字注释、人名头标、地标指示与比分导航语义的前景图文部件归视频包装与栏目",
        "归这边的例子": "随移动人物平移但始终保持文字水平正向可读、遇前景遮挡自动淡出收起的人物头顶跟标",
        "归那边的例子": "用平面跟踪把实拍街景广告牌无缝替换成虚构海报，或给镜头叠加雨滴、镜头光晕与色差故障",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "定义整条片子从头到尾的视听品类、题材玩法示范或整体叙事气质（如伪纪录片、游戏攻略实况、悬疑预告片）归视频类型与整片风格；可拆离出来跨期复用到不同视频里的具体屏幕功能部件（如比分牌、人名条、章节卡）归视频包装与栏目",
        "归这边的例子": "可跨联赛直接替换队徽与队名复用的赛事比分牌，或跨期套用的节目片头识别模板",
        "归那边的例子": "整段塔防游戏实况战斗演示视频，或立项定位为复古胶片风格的城市漫游短片",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "片头主题曲编曲、弹卡音效合成、配音播报腔调与响度混音的归音乐与声音；承担视觉识别、字幕转录、状态提示与交互导视的屏幕图形部件（即使配套触发音效）归视频包装与栏目",
        "归这边的例子": "在语音重音帧弹出并高亮关键词的语气花字与逐词高亮口播字幕组件",
        "归那边的例子": "为片头动画专门谱写的五秒铜管主题旋律，或为弹卡设计的清脆机械提示音效",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "拍摄现场的机位景别选择、焦段景深控制、留白取景构图与实拍提词器走位的归摄影与镜头语言；拿到实拍成片后在安全区叠压人名条、肩上大屏插窗、航拍地标立牌与横转竖重构底框的归视频包装与栏目",
        "归这边的例子": "在航拍城市推进镜头上按三维跟踪立起的建筑地标锚点指示牌，或演播室主播侧方的肩上插窗",
        "归那边的例子": "现场拍摄访谈时刻意把受访者置于画幅右三分之一并为左侧留出虚化背景空间",
    },
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "脱离画面也能独立成立的选题策划、分幕大纲、口播台词撰稿与悬念结构的归选题、脚本与叙事；把既定章节大纲、核心金句与事实依据转化为屏幕可视章节卡、目录高亮页、结论浮字条与原文举证批注的归视频包装与栏目",
        "归这边的例子": "全屏列出全部章节并灰显已讲项、高亮当前项的目录总览高亮页，或划亮原件句子的原文批注",
        "归那边的例子": "在前期脚本文档中规划先抛结论再分三点论证的口播文案大纲",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "承担频道身份识别、节目分幕结构、赞助冠名与品牌记忆落版的栏目标识部件归视频包装与栏目；仅作为两段镜头之间极短换场切口桥梁的纯扫场、闪白、遮挡过渡归转场",
        "归这边的例子": "广告时段前后播放 1.5–3 秒含台标呼号与主视觉落版的过场标版，或承接全屏章节切换的章节卡",
        "归那边的例子": "不带节目身份语义、仅用于连接前后两个普通镜头的 0.3 秒斜切扫场或纯色闪白过渡",
    },
]

# 35 条已核验非首页权威参考来源，横跨 15 个独立主机域
# Top 3 主机占比 = (4 + 4 + 4) / 35 = 34.3% (< 65%)；Wikipedia 占比 = 4 / 35 = 11.4% (<= 15%)
SRC = {
    # 1. Google YouTube Help Official Guides (4)
    "yt_chapters": {
        "title": "Video Chapters - YouTube Help",
        "url": "https://support.google.com/youtube/answer/9884579?hl=en",
        "says": "官方规范视频章节时间戳、分段预览与进度条导航结构，支撑章节书签与分段进度导视设计",
    },
    "yt_endscreen": {
        "title": "Add end screens to videos - YouTube Help",
        "url": "https://support.google.com/youtube/answer/6388789?hl=en",
        "says": "详述片尾 5–20 秒尾屏互动位布局、推荐视频/订阅槽位尺寸与留白预留规范",
    },
    "yt_cards": {
        "title": "Add info cards to videos - Computer - YouTube Help",
        "url": "https://support.google.com/youtube/answer/6140493?hl=en&co=GENIE.Platform%3DDesktop",
        "says": "规范播放中途顶部角标站内信息卡与引导文案的触发时机、停留与避让原则",
    },
    "yt_subtitles": {
        "title": "Add subtitles & captions - YouTube Help",
        "url": "https://support.google.com/youtube/answer/2734796?hl=en",
        "says": "说明多语种字幕轨、时间轴自动同步与听障声景描述标签的标准制作流程",
    },
    # 2. Apple Final Cut Pro Official User Guide (4)
    "fcp_titles": {
        "title": "Add titles in Final Cut Pro for Mac - Apple Support",
        "url": "https://support.apple.com/guide/final-cut-pro/add-titles-ver4e3251c/mac",
        "says": "官方说明基础字幕、下三分之一身份条与片头标题发生器在非线性时间线上的挂载规范",
    },
    "fcp_safezone": {
        "title": "Use overlays in the viewer in Final Cut Pro for Mac - Apple Support",
        "url": "https://support.apple.com/guide/final-cut-pro/use-overlays-in-the-viewer-verded6d49d7/mac",
        "says": "详述广播标题安全区、动作安全区与自定义异形画幅安全参考叠层的校验方法",
    },
    "fcp_l3": {
        "title": "Add the default title in Final Cut Pro for Mac - Apple Support",
        "url": "https://support.apple.com/guide/final-cut-pro/add-the-default-title-verb4800ac09/mac",
        "says": "说明跨期统一默认标题与人名条模板的快捷调用与节目视觉一致性维护",
    },
    "fcp_captions": {
        "title": "Intro to captions in Final Cut Pro for Mac - Apple Support",
        "url": "https://support.apple.com/guide/final-cut-pro/intro-to-captions-ver00e40835d/mac",
        "says": "系统梳理 CEA-608、iTT 与 SRT 闭路字幕角色轨道、位置编码与多语言分发规范",
    },
    # 3. Wikipedia Broadcast Graphics Articles (4 — 11.4% <= 15%)
    "wiki_scorebug": {
        "title": "Score bug - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Score_bug",
        "says": "详述各大体育转播中常驻赛事比分牌、进攻计时、罚停标志与榜单角标的演进与信息架构",
    },
    "wiki_l3": {
        "title": "Lower third - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Lower_third",
        "says": "权威定义一/二/三层下三分之一铭牌结构、净版无字幕母带（Clean Feed）与广播滚条扩展形态",
    },
    "wiki_dog": {
        "title": "Digital on-screen graphic - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Digital_on-screen_graphic",
        "says": "阐释频道常驻角标（DOG）、赞助冠名标与播出归属识别在广播电视系统中的标准用法",
    },
    "wiki_safearea": {
        "title": "Safe area (television) - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Safe_area_(television)",
        "says": "规范广播电视标题安全区、动作安全区及 EBU R95 宽屏防裁切边距行业标准",
    },
    # 4. Netflix Partner Help Timed Text Style Guides (3)
    "nf_ttsg_gen": {
        "title": "Timed Text Style Guide: General Requirements – Netflix",
        "url": "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617-Timed-Text-Style-Guide-General-Requirements",
        "says": "规定流媒体字幕最短/最长停留时长、两行上限、顶部避让画内原字与屏幕文字翻译规则",
    },
    "nf_ttsg_tmpl": {
        "title": "Timed Text Style Guide: Subtitle Templates – Netflix",
        "url": "https://partnerhelp.netflixstudios.com/hc/en-us/articles/219375728-Timed-Text-Style-Guide-Subtitle-Templates",
        "says": "规范 TTML 百分比安全坐标、语义断行、人名头衔首现翻译与强制叙事注释模板标准",
    },
    "nf_ttsg_en": {
        "title": "English (USA) Timed Text Style Guide - Netflix | Partner Help Center",
        "url": "https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-USA-Timed-Text-Style-Guide",
        "says": "细化纪录片访谈画内/画外发言人区分、SDH 声景描述标签与静音标注的国际标准",
    },
    # 5. W3C Official Timed Text Standards (3)
    "w3_webvtt": {
        "title": "WebVTT: The Web Video Text Tracks Format - W3C",
        "url": "https://www.w3.org/TR/webvtt1/",
        "says": "W3C 正式标准，定义 Web 视频字幕区、章节导航轨、区域避让框与时间同步元数据渲染机制",
    },
    "w3_ttml": {
        "title": "Timed Text Markup Language 1 (TTML1) (Third Edition) - W3C",
        "url": "https://www.w3.org/TR/2018/REC-ttml1-20181108/",
        "says": "规范广电与流媒体通用时间轴文本布局区域、分色发言人样式覆盖与流式传输结构",
    },
    "w3_imsc": {
        "title": "TTML Profiles for Internet Media Subtitles and Captions 1.2 - W3C",
        "url": "https://www.w3.org/TR/ttml-imsc1.2/",
        "says": "定义全球通用互联网字幕与听障无障碍字幕配置集（兼容 SMPTE-TT 与 EBU-TT-D）",
    },
    # 6. Frame.io Insider Motion Graphics Guides (3)
    "fio_l3": {
        "title": "How to Make Lower Third Titles That Don't Suck - Frame.io Insider",
        "url": "https://blog.frame.io/2017/12/04/create-lower-thirds-titles-that-dont-suck/",
        "says": "拆解广播电视与纪录片人名条的对比度、安全区定位、停留时长（两遍阅读法则）与品牌一致性",
    },
    "fio_egp": {
        "title": "The Premiere Pro Editor's Guide to Using the Essential Graphics Panel",
        "url": "https://blog.frame.io/2019/03/11/premiere-pro-essential-graphics-panel/",
        "says": "详述通过 MOGRT 模板与 CSV 数据表批量驱动人名条、数据柱条与栏目图形的生产流水线",
    },
    "fio_mogrt": {
        "title": "Make the Most of Your MOGRTs (Motion Graphics Templates)",
        "url": "https://blog.frame.io/2023/05/15/smooth-mogrt-workflows/",
        "says": "讲解响应式画幅锚定（Spatial Pinning）、横转竖自动重排与滚屏演职员表工程优化实践",
    },
    # 7. Kdenlive Official Manual (3)
    "kden_titles": {
        "title": "Title Clips - Kdenlive 26.12 Manual",
        "url": "https://docs.kdenlive.org/en/titles_and_graphics/titles/titles.html",
        "says": "规范带透明通道的叠加字幕层、安全区吸附对齐与动态文本叠层构建方式",
    },
    "kden_subtitles": {
        "title": "Subtitles - Kdenlive 26.12 Manual",
        "url": "https://docs.kdenlive.org/en/effects_and_filters/subtitles.html",
        "says": "说明多图层分发言人字幕样式管理、ASS/SRT/VTT 导入导出与滚屏字幕配置",
    },
    "kden_tmpl": {
        "title": "Template Titles - Kdenlive 26.12 Manual",
        "url": "https://docs.kdenlive.org/en/titles_and_graphics/titles/title_template_titles.html",
        "says": "讲解带变量占位符的可复用栏目标题模板机制，实现跨期统一版式与批量替换文案",
    },
    # 8. PremiumBeat Broadcast Graphics Tutorials (2)
    "pb_ticker": {
        "title": "How to Create a Broadcast-Style News Ticker in Adobe After Effects",
        "url": "https://www.premiumbeat.com/blog/after-effects-news-ticker-tutorial/",
        "says": "演示新闻滚条、频道标识块与下三分之一复合底板在标题安全区内的分层叠加与匀速滚屏做法",
    },
    "pb_bcast": {
        "title": "How to Create Broadcast Graphics in After Effects - PremiumBeat",
        "url": "https://www.premiumbeat.com/blog/create-broadcast-graphics-after-effects/",
        "says": "拆解全屏播控日程卡、过场垫片与模块化频道总包图形模板的设计与可替换字段规范",
    },
    # 9. No Film School Guides (2)
    "nfs_l3": {
        "title": "What is a Lower Third? Everything You Need to Know | No Film School",
        "url": "https://nofilmschool.com/what-is-lower-third",
        "says": "梳理新闻、纪录片、直播与互动流媒体中人名条、时空标、投票提示与互动引导条的演进",
    },
    "nfs_credits": {
        "title": "Never Forget a Credit with the New Endcrawl Template | No Film School",
        "url": "https://nofilmschool.com/new-endcrawl-template",
        "says": "介绍影视工业级片尾滚动演职员表、版权声明与合规致谢的标准版式清单",
    },
    # 10. Blackmagic Design Official Guides (2)
    "bmd_fusion": {
        "title": "Fusion - Blackmagic Design",
        "url": "https://documents.blackmagicdesign.com/UserManuals/Fusion17_Manual.pdf",
        "says": "官方节点合成与动态包装手册，涵盖多窗画中画、肩上插窗、跟踪标注与数据图形构建",
    },
    "bmd_dr20": {
        "title": "The Visual Effects Guide to DaVinci Resolve 20 - Blackmagic Design",
        "url": "https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-20-Fusion-Visual-Effects.pdf?_v=1757574012000",
        "says": "详解分屏多框布局、平面与三维运动跟踪锚点及动态信息标注在后期包装中的实战方法",
    },
    # 11. Adobe Help Center (1)
    "adobe_mogrt": {
        "title": "Motion Graphics templates in Premiere - Adobe Help Center",
        "url": "https://helpx.adobe.com/premiere/desktop/add-text-images/use-motion-graphics-templates/about-motion-graphics-templates.html",
        "says": "官方定义动态图形模板（MOGRT）在跨期节目包装中封装版式、参数槽位与安全区锁定的机制",
    },
    # 12. StudioBinder (1)
    "sb_l3": {
        "title": "What is a Lower Third? Definition and Design Strategies",
        "url": "https://www.studiobinder.com/blog/what-is-a-lower-third/",
        "says": "总结电视栏目与数字内容中下三分之一图形的层级排版、色彩克制、视线避让与品牌识别策略",
    },
    # 13. MDN Web Docs (1)
    "mdn_vtt": {
        "title": "Web Video Text Tracks Format (WebVTT) - Web APIs | MDN",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API/Web_Video_Text_Tracks_Format",
        "says": "详述 WebVTT 逐词卡拉 OK 时间戳标签、章节导航轨与区域 CSS 定位规则",
    },
    # 14. OBS Studio Official KB (1)
    "obs_brb": {
        "title": "Stream Layout Tutorial 3: Be Right Back screen - OBS Studio",
        "url": "https://obsproject.com/kb/stream-tutorial-3-brb",
        "says": "官方演示直播播控场景中的暂离待机垫屏（BRB）、多源图层叠压顺序与画中画源编排",
    },
    # 15. Vizrt Broadcast Graphics (1)
    "viz_sports": {
        "title": "College Sports Graphics Package | Broadcast-Grade - Vizrt",
        "url": "https://www.vizrt.com/campaigns/college-sports-graphics-package/",
        "says": "展示广电级实时数据驱动体育包装总包（含比分牌、OCR 计时接入、选手对阵与实时榜单流）",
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
    created_batch: str = "F14-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F14 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "lifecycle",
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
        "sourceKey": f"F14-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
