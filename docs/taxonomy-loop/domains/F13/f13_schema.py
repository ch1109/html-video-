"""F13 剪辑手法与节奏 — 独立多维专业分类 Schema（7 大类 / 19 小类 / 6 专属正交轴 / 10 硬边界 / 32 条权威来源）。"""
from __future__ import annotations

FIELD = "13"
NAME = "剪辑手法与节奏"
SAY = "覆盖连续性剪辑与视线追踪、声画错切与节拍对位、跨场匹配与多线分屏、蒙太奇理论与档案影像拼贴、非线性时间塑形、镜长呼吸曲线及口播短视频剪辑范式的全链路剪辑艺术"

SAMPLE = {
    "主要用什么": "6–10 秒同源素材对比样片：展示「常规平切原态 → 目标剪辑手法成片」前后对照，并在画面底部同步叠加简洁时间线轨道示意（标出画面切点、音频错切偏移、速度曲线或镜长秒数变化）",
    "统一题目": "准备三套固定评测母带统一检验剪辑工艺：① 双人室内对话多机位素材（检验动作接剪、视线匹配、反应镜头、J/L 切、对白抢切与三十度角法则）；② 城市运动与多场景空镜包（检验图形/动作/声音匹配硬切、交叉剪辑、速度重映射、爱森斯坦蒙太奇与镜长加速曲线）；③ 口播科普与档案混剪素材（检验口播去冗、思考留顿、B-Roll 铺底、字幕阅读停留、三秒钩子与档案影像拼贴）",
    "怎么算证明了": "遮住词条名称，仅凭 6–10 秒成片与时间线切点对照即可明确辨认切点触发逻辑、声画先后关系、时间改造方向或镜长呼吸曲线，且剪口干净无穿帮跳帧与音频爆音",
}

AXES = {
    "murch_priority": {
        "name": "默奇剪辑第一优先级",
        "ask": "依照沃尔特·默奇剪辑六法则，这一剪辑手法在这一刀切点上最优先守住情绪共鸣、故事推进、节奏体感、视线平面连贯，还是三维时空连贯？",
        "one": True,
        "dims": ["editing", "priority"],
        "values": [
            "情绪共鸣优先",
            "故事推进优先",
            "节奏体感优先",
            "视线追踪与平面连贯",
            "三维空间与时间连贯",
        ],
    },
    "cut_layer": {
        "name": "剪辑作用层级",
        "ask": "这项手法主要作用于单刀切点修整、双镜逻辑连接、声画轨道错位对位、段落蒙太奇编排，还是整片宏观呼吸与信息节奏？",
        "one": True,
        "dims": ["editing", "layer"],
        "values": [
            "单刀切点与帧级修整",
            "双镜连接与逻辑对应",
            "声画轨道错位与对位",
            "段落编排与蒙太奇结构",
            "整片呼吸与信息节奏",
        ],
    },
    "time_relation": {
        "name": "时间改造方式",
        "ask": "相对真实物理时间，这一剪辑手法呈现的是等时连续推进、时间压缩省略、时间延展重复、非线性跳跃倒错，还是多线同期并行？",
        "one": True,
        "dims": ["editing", "time"],
        "values": [
            "等时连续推进",
            "时间压缩与省略",
            "时间延展与重复暂停",
            "非线性跳跃与倒错",
            "多线同期并行",
        ],
    },
    "av_sync": {
        "name": "声画同步与先后机制",
        "ask": "切点处声音与画面是同帧硬切、声先画后或画先声后错切、由音乐节拍或静音驱动，还是纯画面主控弱依赖原声？",
        "one": True,
        "dims": ["editing", "av"],
        "values": [
            "声画同帧硬切",
            "声先画后或画先声后",
            "声音节拍或静音驱动切点",
            "纯画面主控或弱依赖原声",
        ],
    },
    "tempo_shape": {
        "name": "节奏起伏轮廓",
        "ask": "这项手法在观感上营造的是平稳隐形流动、急促高频加速、长镜留白停顿、张弛交替波浪，还是刻意断裂突兀跳变？",
        "one": False,
        "dims": ["editing", "tempo"],
        "values": [
            "平稳连贯隐形流动",
            "急促高频加速冲击",
            "长镜留白舒缓停顿",
            "张弛交替波浪蓄力",
            "刻意断裂突兀跳变",
        ],
    },
    "format_context": {
        "name": "常见成片场景",
        "ask": "这项剪辑工艺最常服务于剧情叙事长片、纪录访谈、口播科普讲解、商业广告与预告片，还是实验影像与档案拼贴？",
        "one": False,
        "dims": ["editing", "context"],
        "values": [
            "剧情叙事与电影长片",
            "纪录片与深度访谈",
            "口播科普与信息讲解",
            "商业广告、MV 与预告片",
            "实验影像与档案拼贴",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "连续性剪辑与视线覆盖"},
    {"id": "B", "name": "声画错切与节拍对位"},
    {"id": "C", "name": "匹配硬切、多线并行与分屏"},
    {"id": "D", "name": "蒙太奇理论与异质拼贴"},
    {"id": "E", "name": "时间塑形、跳切与非线性改写"},
    {"id": "F", "name": "镜长曲线与呼吸节奏"},
    {"id": "G", "name": "口播、信息阅读与当代短视频范式"},
]

SUBS = [
    {"id": "A01", "name": "动作、视线与空间轴线接续", "say": "依托动作动能、目光朝向、运动方向、三十度角与多机位正反打维持无痕时空连贯", "est": 6},
    {"id": "A02", "name": "景别推进、反应与插切覆盖", "say": "借助建立镜头、反应镜头、插入镜头、离题插切与放大跳景别灵活掌控叙事焦点与藏剪口", "est": 6},
    {"id": "A03", "name": "视线轨迹引导与无痕剪口修整", "say": "通过跨镜视线落点追踪、晚进早出以及滚滑移帧级修剪把切点磨至观众察觉不到", "est": 3},
    {"id": "B01", "name": "声画先后错切与对话交织", "say": "利用 J 切、L 切、声音桥接、对白抢切、叠话交织、底噪铺底与剪口微淡化让声画流畅咬合", "est": 7},
    {"id": "B02", "name": "音乐节拍、语音重音与静音断层", "say": "围绕鼓点踩拍、语音重音、动作前置起势、错拍延迟、声画双节奏与静音断层构建强烈听觉体感", "est": 7},
    {"id": "C01", "name": "图形、动作与声音跨场匹配", "say": "凭几何形状、连续动作、声音质感、色彩明暗或核心意象以单帧硬切跨越不同时空", "est": 5},
    {"id": "C02", "name": "多线交叉、平行对照与分屏同步", "say": "在两条以上时空线索间交替往返、阶梯提速，或以多格分屏与画中画实现同期联动对比", "est": 6},
    {"id": "D01", "name": "辩证碰撞、情绪投射与隐喻蒙太奇", "say": "借库里肖夫效应、对比并置、隐喻联想、理性辩证与调性泛音让镜头相加碰撞出第三层含义", "est": 5},
    {"id": "D02", "name": "爱森斯坦度量节奏与异质拼贴", "say": "运用度量固定帧长、档案影像拼贴、异质媒介混剪、快闪潜意识碎片与音画对位碰撞释放强风格张力", "est": 5},
    {"id": "E01", "name": "跳切、时间省略与隐形接缝", "say": "打破连续性制造急促跳切，或以定机位跨时、动作中途省略、隐形遮挡与形态流变精准压缩时间", "est": 6},
    {"id": "E02", "name": "变速重映射、重复与倒放回环", "say": "通过速度曲线重映射、重叠重复、定格暂停、抽帧延时及倒放无缝循环主动改写物理运动时间", "est": 5},
    {"id": "E03", "name": "闪回闪前与非线性时空锚点", "say": "借助听觉视觉锚点精准切入闪回记忆、闪前预兆与多时间线嵌套结构，在非线性叙事中保持清晰可读", "est": 3},
    {"id": "F01", "name": "加速递增、等长快切与冲击频闪", "say": "以等长节拍、递进加速、三快一停、动量硬切、倒计时收束与高频闪切拉满视觉压迫与高潮势能", "est": 6},
    {"id": "F02", "name": "长镜留白、静拍骤停与整片张弛", "say": "通过长镜留白、情感延迟切出、喜剧停顿包袱、静拍骤停、快慢交替与宏观镜长弧线掌管呼吸起伏", "est": 7},
    {"id": "G01", "name": "口播精剪、文本剪辑与补画铺底", "say": "融合去冗剪气口、思考留顿、呼吸感跳剪、B-Roll 补画铺底与文本转录精剪打造高密度人声节奏", "est": 5},
    {"id": "G02", "name": "字幕停留、信息清场与知识密度节奏", "say": "依据人类阅读速率、一屏一拍清场、语义分组切屏与视觉刷新重置切点保障信息高效吸收", "est": 4},
    {"id": "G03", "name": "短视频钩子、预告片与商业结构剪辑", "say": "运用冷开场三秒钩子、预告片三段递增、黑屏断奏与纪录片声音先导剪辑迅速抓住并锁定观众注意力", "est": 4},
]

BOUNDARIES = [
    {
        "相邻领域": "转场",
        "怎么判断": "看得见两段画面在交换过程里叠加、移动、模糊、擦除或遮挡过渡动画的归转场；靠精确切点单帧硬切过去，或靠错开声画、控镜长与变速成立的归剪辑手法与节奏",
        "归这边的例子": "动作接剪（抬手动作挥到最快那一帧直接硬切到另一机位接完动作）",
        "归那边的例子": "甩镜衔接（两段画面靠高速横甩运动模糊带掩盖切口完成换场）",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "单镜头内部怎么拍、焦段景深怎么选以及现场多机位守轴线布机的归摄影与镜头语言；拿到素材后决定切在哪一帧、留多长、怎么拼顺序的归剪辑手法与节奏",
        "归这边的例子": "已拍好正反打素材，把画面切点从句尾提前半秒切到听话人的反应镜头",
        "归那边的例子": "拍摄现场让对话双方守在 180 度轴线同一侧布机位，保证左右视线对得上",
    },
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "把文字稿遮住画面仍能成立的段落顺序、倒叙骨架、多视角大纲或先结论后拆解归选题、脚本与叙事；必须靠切点帧、镜头长短、声画错切、变速或删气口才成立的归剪辑手法与节奏",
        "归这边的例子": "两条线素材都已排定，将每次来回交叉切镜的时长从三秒逐轮压短到半秒",
        "归那边的例子": "在剧本大纲阶段设计开场先亮成品结论、再倒叙展开制作起因的叙事骨架",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "同一画面或同一页面内部控制多个文字、卡片、图形按错峰间隔入场或逐件撤离的归动效与运动；控制不同镜头片段之间的切点、时长与时间线变速的归剪辑手法与节奏",
        "归这边的例子": "十个一秒实拍镜头严格等长硬切并按鼓点落拍串联一整天过程",
        "归那边的例子": "同一屏内五张并列信息卡片按固定短间隔依次缓动升起入场",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "配乐选曲、音效制作、降噪混音与改变旁白语气读法的归音乐与声音；把现成声音轨相对画面切点提前、延后、踩拍对齐、静音断层或剪除空白气口的归剪辑手法与节奏",
        "归这边的例子": "画面切点保持不动，把下一场环境音轨提前一点五秒拖入前镜尾部做成 J 切",
        "归那边的例子": "把同一句旁白从平稳说明改录成压低嗓音、重读关键词的慢速读法",
    },
    {
        "相邻领域": "构图与版式",
        "怎么判断": "单张画面里主体放哪、留白比例与图文对齐排版的归构图与版式；把前后不同镜头或同期多格按时间点切开、接续与同步触发的归剪辑手法与节奏",
        "归这边的例子": "九个独立窗格各演各的，到同一秒齐刷刷停手抬头建立同期联动",
        "归那边的例子": "静态海报采用三分法把人物放在右侧竖线、左侧留出三分之二空白放标题",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "频道角标、人名条、信息卡片模板与栏目片头片尾视觉规范归视频包装与栏目；控制这些画面何时切入、停留几秒供阅读清场以及如何与口播重音踩点的归剪辑手法与节奏",
        "归这边的例子": "按每屏字数严格控制标题卡片停留 2.4 秒并在语义停顿处干脆切屏清场",
        "归那边的例子": "为科技评测频道设计一套统一蓝白配色的下三分之一人名条与评分卡片模板",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "定义整部作品品类定位与整体体裁（如伪纪录片、电影预告片、口播知识栏目）归视频类型与整片风格；实现该体裁的具体切点组织、三段加速曲线、冷开场钩子与档案拼贴剪法归剪辑手法与节奏",
        "归这边的例子": "在预告片剪辑中采用静拍建立、鼓点递增快切与黑屏断奏三段式节奏曲线",
        "归那边的例子": "将一部短片整体立项定位为手持伪纪录片恐怖悬疑品类",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "通过抠像、擦除、三维跟踪、粒子仿真或生成式重绘改写单帧像素内容的归视觉特效与合成；利用既有实拍与异质素材的切点错位、光流藏跳切、遮挡接缝与分屏节奏编排的归剪辑手法与节奏",
        "归这边的例子": "在人物贴近镜头遮满画面的瞬间做单帧无痕硬切，将两段独立拍摄接成伪一镜到底",
        "归那边的例子": "在合成软件中对绿幕抠出的人物进行背景替换、威亚擦除与爆炸烟火叠加",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "逐帧手绘、定格偶动画、拍二抽帧作画风格等美术制作媒介归动画艺术与表现形式；针对已拍好或已渲染好的素材在时间线上抽帧快放、倒放回环或拼贴异质档案片段的归剪辑手法与节奏",
        "归这边的例子": "将实拍素材按间隔抽帧快放并与历史老新闻片、手绘纸片混剪出强节奏拼贴",
        "归那边的例子": "以每秒 12 帧拍二节奏手绘二维水彩角色动画",
    },
]

# 32 条已核验非首页权威参考来源，横跨 12 个独立主机域
# Top 3 主机占比 = (4 + 4 + 4) / 32 = 37.5% (< 65%)；Wikipedia 占比 = 3 / 32 = 9.4% (<= 15%)
SRC = {
    # 1. Apple Final Cut Pro Official User Guide (4)
    "fcp_split": {
        "title": "Final Cut Pro User Guide: Create Split Edits (J-Cuts & L-Cuts)",
        "url": "https://support.apple.com/guide/final-cut-pro/create-split-edits-ver1632d82c/mac",
        "says": "官方详述在时间线上展开音频轨道、错开声画切点制作 J 切与 L 切及平滑音频淡入淡出的标准流程",
    },
    "fcp_beat": {
        "title": "Final Cut Pro User Guide: Edit to the Beat & Beat Detection Grid",
        "url": "https://support.apple.com/guide/final-cut-pro/edit-to-the-beat-ver65b55a2b7/mac",
        "says": "说明如何依托乐段、小节与节拍网格精准踩拍剪辑并按乐段结构无痕删剪配乐时长",
    },
    "fcp_retime": {
        "title": "Final Cut Pro User Guide: Intro to Retiming Clips, Speed Ramps & Freeze Frames",
        "url": "https://support.apple.com/guide/final-cut-pro/intro-to-retiming-clips-ver15f86b6a/mac",
        "says": "规范变速重映射、定格暂停、倒放回环与保音调变速在现代非线性剪辑中的操作原理",
    },
    "fcp_multicam": {
        "title": "Final Cut Pro User Guide: Multicam Editing Workflow & Angle Switching",
        "url": "https://support.apple.com/guide/final-cut-pro/multicam-editing-workflow-ver10e087fd/mac",
        "says": "详解多机位时间码与波形同步、独立切换画面与音频机位以维持多机对话连贯的工业工作流",
    },
    # 2. StudioBinder Film Editing Guides (4)
    "sb_cuts": {
        "title": "StudioBinder: What is a Film Cut — Editing Cuts and Transitions Explained",
        "url": "https://www.studiobinder.com/blog/what-is-a-film-cut-definition/",
        "says": "系统拆解硬切、J/L 切、景别推进、跳切、匹配切与离题插切的叙事功能与切点法则",
    },
    "sb_editing": {
        "title": "StudioBinder: What is Film Editing — Principles & Techniques Explained",
        "url": "https://www.studiobinder.com/blog/what-is-film-editing-definition/",
        "says": "梳理从库里肖夫实验、交叉剪辑到连续性剪辑与时间操控的核心电影剪辑语言体系",
    },
    "sb_soviet": {
        "title": "StudioBinder: Soviet Montage Theory — Metric, Rhythmic, Tonal, Overtonal & Intellectual",
        "url": "https://www.studiobinder.com/blog/soviet-montage-theory/",
        "says": "权威解析爱森斯坦五种蒙太奇方法（度量、节奏、调性、泛音、理性）及其情绪与辩证碰撞机制",
    },
    "sb_broll": {
        "title": "StudioBinder: What is B-Roll — A-Roll vs B-Roll Footage in Editing",
        "url": "https://www.studiobinder.com/blog/what-is-b-roll/",
        "says": "阐释 A-Roll 主访谈与 B-Roll 辅助空镜如何配合铺底覆盖、藏匿跳切并提升纪录片与口播叙事密度",
    },
    # 3. Frame.io Insider Editing Guides (4)
    "fio_nocov": {
        "title": "Turn Boring into Brilliant: Tips for Editing with Little to No Coverage",
        "url": "https://blog.frame.io/2018/07/23/tips-for-no-coverage/",
        "says": "实战演示单机位放大跳景别藏剪口、借音效引导视线、档案空镜穿插与黑屏断奏挽救匮乏机位素材",
    },
    "fio_tbe": {
        "title": "How Premiere Pro’s Text-Based Editing Transforms Filmmaking",
        "url": "https://blog.frame.io/2023/10/16/premiere-pro-text-based-editing/",
        "says": "拆解以转录文本先搭声音骨架（Radio Edit）、精简冗余口播再叠 B-Roll 与节奏微调的现代纪录片流程",
    },
    "fio_tricks": {
        "title": "7 Simple, Yet Powerful, Video Editing Tricks for Every Editor",
        "url": "https://blog.frame.io/2022/10/03/7-simple-video-editing-tricks/",
        "says": "结合预告片剪辑师经验剖析跨镜视线落点追踪（Eye-Trace）与高效轨道修剪的核心实战技巧",
    },
    "fio_master": {
        "title": "Editing Insights and Analysis of Six Masterpieces",
        "url": "https://blog.frame.io/2018/03/12/studying-6-editing-masterpieces/",
        "says": "通过六部经典电影剪辑拆解揭示动作动量切点、速度感知与场景宏观节奏弧线的把控规律",
    },
    # 4. No Film School Editing Guides (4)
    "nfs_murch": {
        "title": "No Film School: Walter Murch's Rule of Six & Editing with Eye-Trace in Mind",
        "url": "https://nofilmschool.com/2018/08/editing-eye-trace-mind-rule-six-incorrect",
        "says": "深度解读沃尔特·默奇剪辑六法则（情绪51%/故事23%/节奏10%/视线追踪7%/平面5%/空间4%）与现代快剪适配",
    },
    "nfs_cont": {
        "title": "No Film School: What is Continuity Editing & Invisible Cutting",
        "url": "https://nofilmschool.com/continuity-editing",
        "says": "系统阐述无痕连续性剪辑、建立镜头锚定空间、视线轴线维护与心理连贯机制",
    },
    "nfs_cuts": {
        "title": "No Film School: Eight Essential Cuts Every Video Editor Needs to Know",
        "url": "https://nofilmschool.com/essential-cuts-every-video-editor-needs-know",
        "says": "精讲硬切、J/L 错切、离题插切、匹配硬切与动作接剪在叙事与节奏上的关键差异",
    },
    "nfs_montage": {
        "title": "No Film School: What Is a Montage in Film and Television",
        "url": "https://nofilmschool.com/what-is-a-montage",
        "says": "结合现代案例解析库里肖夫效应、辩证蒙太奇、节奏蒙太奇、泛音蒙太奇与档案拼贴组合逻辑",
    },
    # 5. PremiumBeat Editing Theory & Pacing (3)
    "pb_pace": {
        "title": "PremiumBeat: Film Pacing — 5 Secrets to Keep Your Projects from Getting Stale",
        "url": "https://www.premiumbeat.com/blog/5-film-pacing-secrets/",
        "says": "剖析宏观段落节奏起伏、动量衔接与全片平均镜长弧线如何决定观众投入度",
    },
    "pb_flash": {
        "title": "PremiumBeat: The Flashback Sequence Effects & Audio Cue Tool Kit",
        "url": "https://www.premiumbeat.com/blog/how-to-edit-flashback-sequences/",
        "says": "详述闪回与记忆段落如何借助听觉引导、声音混响锚点与非线性时空提示自然切入与回归",
    },
    "pb_time": {
        "title": "PremiumBeat: Editing Theory — How to Manipulate the Passage of Time",
        "url": "https://www.premiumbeat.com/blog/editing-theory-manipulate-passage-time/",
        "says": "演示利用插切与中途省略压缩现实动作时间或刻意延展拉伸心理悬念时间的经典剪辑原理",
    },
    # 6. Boris FX Art of the Cut Interviews & Guides (3)
    "bfx_jump": {
        "title": "Boris FX: Making Jump Cuts Intentional, 30-Degree Rule & Hiding Cuts",
        "url": "https://borisfx.com/blog/how-boris-fx-helps-make-jump-cuts/",
        "says": "详述三十度角避跳法则、风格化跳切心理表达以及 B-Roll、跳景别与光流形态平滑隐藏剪口的方法",
    },
    "bfx_murch": {
        "title": "Boris FX Art of the Cut: Walter Murch, ACE on Montage & Rhythm",
        "url": "https://borisfx.com/blog/aotc/walter-murch-ace-suddenly-something-clicked/",
        "says": "奥斯卡剪辑大师沃尔特·默奇深度访谈，探讨剪辑节奏突变点、眨眼节拍与情绪延迟切出",
    },
    "bfx_cross": {
        "title": "Boris FX Art of the Cut: Oscar-Winning Editor Tom Cross on Pacing & Musical Cutting",
        "url": "https://borisfx.com/blog/aotc/tom-cross-on-editing-damien-chazelles-babylon/",
        "says": "奥斯卡最佳剪辑奖得主汤姆·克罗斯亲述重复剪辑递进提速、音画编织与风格化跳切的节奏控制",
    },
    # 7. Wikipedia Specific Film Editing Articles (3 — only 9.4%)
    "wiki_soviet": {
        "title": "Wikipedia: Soviet Montage Theory (Dialectical Synthesis & Kuleshov)",
        "url": "https://en.wikipedia.org/wiki/Soviet_montage_theory",
        "says": "系统梳理苏联蒙太奇学派正反合辩证碰撞、普多夫金累加建构与爱森斯坦冲突剪辑理论渊源",
    },
    "wiki_30deg": {
        "title": "Wikipedia: 30-Degree Rule in Film Editing",
        "url": "https://en.wikipedia.org/wiki/30-degree_rule",
        "says": "规范同主体相邻镜头至少改变三十度机位夹角以避免无意跳切感的基本剪辑几何准则",
    },
    "wiki_cross": {
        "title": "Wikipedia: Cross-Cutting & Multi-Timeline Parallel Editing",
        "url": "https://en.wikipedia.org/wiki/Cross-cutting",
        "says": "阐释跨空间与跨时代多线交叉剪辑如何通过情绪呼应与收束提速建立强烈叙事张力",
    },
    # 8. Blackmagic Design Official DaVinci Resolve Editing Guides (2)
    "bmd_edit": {
        "title": "Blackmagic Design: The Editor's Guide to DaVinci Resolve 20",
        "url": "https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-20-Editors-Guide.pdf?_v=1757574010000",
        "says": "官方剪辑认证教材，涵盖三点剪辑、滚滑移修剪、转录文本精剪、多机位与多体裁节奏把控",
    },
    "bmd_beg": {
        "title": "Blackmagic Design: The Beginner's Guide to DaVinci Resolve 20",
        "url": "https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-20-Beginners-Guide.pdf?_v=1757574010000",
        "says": "详解上下文敏感修剪、时间线速度重映射、音频微淡化与多轨音画对位标准剪辑操作",
    },
    # 9. British Film Institute (BFI) Essays (2)
    "bfi_found": {
        "title": "BFI: Re:found Footage — The Art of Archival & Found Footage Collage",
        "url": "https://www.bfi.org.uk/features/re-found-footage",
        "says": "权威评述历史档案影像拼贴与拾得影像剪辑如何通过再剪辑赋予旧胶片全新的历史反思与节奏诗意",
    },
    "bfi_murch": {
        "title": "BFI Sight & Sound: Walter Murch on Documentary Assembly & Editorial Structure",
        "url": "https://www.bfi.org.uk/sight-and-sound/news/from-creation-self-destruction-walter-murch-sheffield-docfest-2013",
        "says": "探讨纪录片素材梳理、无解说声音先导叙事与剪辑结构自我重构的深层创作方法论",
    },
    # 10. Kdenlive Official Manual (1)
    "kden_edit": {
        "title": "Kdenlive Manual: Timeline Cutting, Ripple Trim, Speed & Multitrack Editing",
        "url": "https://docs.kdenlive.org/en/cutting_and_assembling/editing.html",
        "says": "规范非线性时间线波纹删除、独立音画轨拆分修剪、保音调变速与多轨剪辑操作逻辑",
    },
    # 11. Nashville Film Institute (1)
    "nfi_cross": {
        "title": "NFI: Cross-Cutting — Building Suspense, Parallelism & Pace",
        "url": "https://www.nfi.edu/cross-cutting/",
        "says": "拆解交叉剪辑在悬疑营造、结构对照与临近高潮阶梯加速中的节奏设计技巧",
    },
    # 12. Backstage Magazine Guide (1)
    "bs_types": {
        "title": "Backstage: Types of Video Editing & Rhythmic Montage Storytelling",
        "url": "https://www.backstage.com/magazine/article/types-of-video-editing-75728/",
        "says": "概述连续性剪辑、蒙太奇、平行剪辑、冷开场钩子与商业预告片剪辑的核心功能划分",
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
    created_batch: str = "F13-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F13 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "murch_priority",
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
        "sourceKey": f"F13-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
