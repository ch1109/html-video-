"""F09 转场效果 — 独立多维专业分类 Schema（8 大类 / 21 小类 / 6 专属正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "09"
NAME = "转场"
SAY = "连接前后两个镜头或场景的视觉、听觉与算法过渡机制：覆盖光学曝光交叠、遮罩与有机揭露、运镜动势穿越、匹配与叙事连续性、画幅位移与三维解构、数字模拟信号故障、声音先导节拍驱动及光流着色器与 AI 生成式转场"

SAMPLE = {
    "主要用什么": "4–6 秒双镜头过渡样片（MP4 / WebM，镜头 A 2 秒 → 转场切口 → 镜头 B 2 秒，保留原始帧率与完整双轨声音），必要时附前后切口三帧拆解或音轨时间线示意",
    "统一题目": "准备三套固定双镜头素材统一测试换场机制：① 日景街道人物行走接室内咖啡馆（检验光学叠化、前景擦除、甩镜、整页推挤、故障与声音先导的时空切换能力）；② 特写圆盘/车轮接满月/表盘（检验同形匹配、同色匹配、光流变形与 AI 潜空间插值）；③ 同一人物同机位昼夜或四季切换（检验跨时空同机位渐变、跳剪修复与深度视差位移）",
    "怎么算证明了": "遮住词条名称，仅凭 4 秒双镜头过渡样片即可准确分辨出前后镜头的连接机制、视觉或听觉锚点及情绪节拍，且将转场抽掉后前后两镜的衔接气质会发生本质变化",
}

AXES = {
    "narrative_function": {
        "name": "叙事功能与切口显隐",
        "ask": "这个转场最核心的叙事目的是藏住切口、柔和推进时空、制造节奏冲击，还是做显性风格隐喻？",
        "one": True,
        "dims": ["transition", "narrative"],
        "values": [
            "无缝隐形连贯（藏住切口）",
            "平滑时空推进（柔和过渡）",
            "强烈节拍与情绪冲击（制造张力）",
            "视觉奇观与隐喻联想（显性表达）",
        ],
    },
    "shot_prerequisite": {
        "name": "前后素材与拍摄前提",
        "ask": "要做出这个转场，后期任意两段素材就能直加，还是必须依赖前期拍摄走位、构图匹配、双轨音频或深度/模型管线？",
        "one": True,
        "dims": ["transition", "production"],
        "values": [
            "任意双镜头后期直加",
            "需前后镜头构图或光色呼应",
            "需前期实拍运镜或遮挡配合",
            "需双轨音频或节拍同步对齐",
            "需深度数据或着色器/模型管线",
        ],
    },
    "transition_pace": {
        "name": "切口时长与节拍速度",
        "ask": "前后镜头的交接在时间轴上通常持续几帧到几秒，呈现怎样的速度感？",
        "one": True,
        "dims": ["transition", "time"],
        "values": [
            "瞬时切口（1–6 帧极速）",
            "紧凑利落（7–18 帧半秒内）",
            "中速舒缓（19–48 帧 1–2 秒）",
            "绵长浸润（48 帧以上跨段）",
        ],
    },
    "visual_anchor": {
        "name": "核心视觉与听觉锚点",
        "ask": "观众的注意力在切口瞬间是被什么元素牵引过去完成换场的？",
        "one": False,
        "dims": ["transition", "visual"],
        "values": [
            "全画幅明暗与色彩融合",
            "几何边缘与遮罩轮廓",
            "主体形态与运镜动势",
            "物理纸面与三维空间结构",
            "模拟做旧与信号故障肌理",
            "听觉声波与情绪节拍",
        ],
    },
    "tech_pathway": {
        "name": "工程实现技术路径",
        "ask": "在剪辑、合成与后期制作中，该转场主要依托哪类工具链落地？",
        "one": True,
        "dims": ["transition", "craft"],
        "values": [
            "剪辑台原生光学与混合",
            "遮罩抠像与二维合成",
            "实拍机内与镜头运动",
            "三维空间与物理模拟",
            "模拟做旧与信号干扰",
            "音轨错位与声画剪辑",
            "光流、着色器与 AI 生成",
        ],
    },
    "continuity_logic": {
        "name": "时空关系与剪辑逻辑",
        "ask": "它帮前后两个镜头建立了怎样的空间、时间或情绪逻辑关系？",
        "one": False,
        "dims": ["transition", "logic"],
        "values": [
            "保持空间与动作连续",
            "压缩时间或跨越时空",
            "制造对比反差与叙事转折",
            "建立隐喻呼应与风格统一",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "光学交叠与曝光过渡"},
    {"id": "B", "name": "遮罩边界与有机材质揭露"},
    {"id": "C", "name": "运镜动势与空间穿越"},
    {"id": "D", "name": "匹配剪接与叙事连续性转场"},
    {"id": "E", "name": "画幅位移、纸艺翻折与三维解构"},
    {"id": "F", "name": "数字媒介与模拟信号故障"},
    {"id": "G", "name": "声音先导与听觉节拍驱动转场"},
    {"id": "H", "name": "程序化着色器与 AI 生成式转场"},
]

SUBS = [
    {"id": "A01", "name": "透明叠化与光学混合", "say": "前后画面按透明渐变、明暗非对称光学曲线或像素相加短暂重叠融合", "est": 4},
    {"id": "A02", "name": "纯色缓冲与曝光冲白", "say": "借全黑、全白、纯色空屏或瞬间过曝冲白在前后场间切出呼吸与章节断句", "est": 4},
    {"id": "A03", "name": "漏光烧灼与失焦散景", "say": "以胶片漏光、焦化烧灼、镜头眩光、失焦光斑或方向模糊柔和掩盖切口", "est": 6},
    {"id": "B01", "name": "实体遮挡与隐形擦除", "say": "借镜头前掠过的实景人物、门框、道具或追踪遮罩无痕隐藏剪辑切口", "est": 3},
    {"id": "B02", "name": "几何划像与条带切割", "say": "用直线、双开门、时钟扇形或百叶条带等规整几何边界划开替换新镜", "est": 4},
    {"id": "B03", "name": "孔洞开窗与有机遮罩", "say": "靠光圈孔洞、字腔徽标、灰度亮度图、水墨烟雾、水波折射或笔刷涂抹揭露新画面", "est": 6},
    {"id": "C01", "name": "甩镜动势与旋转衔接", "say": "对齐前后镜高速横甩、旋转模糊峰值或速度斜坡动势方向一气呵成切入新场景", "est": 3},
    {"id": "C02", "name": "纵深穿越与极速穿洞", "say": "朝画心或实体门洞、孔隙猛冲缩放或无人机俯冲穿入另一空间", "est": 3},
    {"id": "C03", "name": "环绕翻转与凝固切景", "say": "通过 360 度环绕借位、镜头倒置翻转或时间凝固环绕完成戏剧化换景", "est": 3},
    {"id": "D01", "name": "图形色彩与构图匹配", "say": "借前后镜同位置相似轮廓、同色块光影或视线构图锚点瞬间建立视觉隐喻连接", "est": 3},
    {"id": "D02", "name": "动作接续与时空无缝变形", "say": "在动作发力瞬间接续、同机位跨时空渐变、机内实景偷换或平滑形态变形过渡", "est": 4},
    {"id": "D03", "name": "共享容器与画中画穿梭", "say": "保留同一边框、取景器、屏幕或镜面介质作为通道拉远展开进入新场景", "est": 3},
    {"id": "E01", "name": "整幅推挤与视差滑动", "say": "前后两幅保持清晰沿同向整页推挤、覆盖滑入、展墙平移或多层视差错速滑动", "est": 4},
    {"id": "E02", "name": "纸艺翻折与拼贴撕裂", "say": "把画幅视作实体纸张卷角翻页、手工撕裂揭幕、折纸对折或揉成纸团换场", "est": 3},
    {"id": "E03", "name": "三维翻面与碎裂解构", "say": "画幅作三维立方体或卡牌翻转、网格分格逐换、玻璃碎裂或颗粒沙尘消散重构", "est": 5},
    {"id": "F01", "name": "数据损坏与压缩错位", "say": "借信号故障撕裂、像素马赛克重组或移除关键帧触发帧间数据熔融（Datamoshing）换场", "est": 3},
    {"id": "F02", "name": "模拟干扰与抽帧拖影", "say": "以显像管开关机、VHS 磁带失步雪花、RGB 色差脉冲或抽帧快门拖影掩盖切口", "est": 4},
    {"id": "G01", "name": "声画错位与听觉桥接", "say": "通过声音先入画（J-Cut）、声音延续出画（L-Cut）、同音异物匹配或环境底噪无缝缝合切口", "est": 4},
    {"id": "G02", "name": "强音冲击与节拍断层", "say": "借强音推升遮蔽、鼓点卡点硬切、骤然静音断层（Smash Cut）或对白语义接龙驱动换场", "est": 4},
    {"id": "H01", "name": "光流修复、深度与着色器", "say": "利用光流帧插值消除跳剪、深度图视差位移、GLSL 数学着色器或浏览器视图快照 API 完成过渡", "est": 4},
    {"id": "H02", "name": "AI 潜空间与神经视角过渡", "say": "借扩散模型首尾帧潜空间插值、语义提示引导重绘或神经辐射场连续机位穿梭连接两镜", "est": 3},
]

BOUNDARIES = [
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "决定整场戏或全片用什么叙事结构组接多个镜头（如平行交叉剪辑、库里肖夫蒙太奇、高密度情绪快剪序列、零帧硬切与有意跳剪基准）归剪辑手法与节奏；专门处理镜头 A 尾帧到镜头 B 首帧这一具体切口连接机制（去掉它两镜交接方式就彻底改变）的归转场。相对基线细化边界：动作顺势接续转场（动作接剪）作为单切口动作势能桥梁归转场，作为整场连续性剪辑语法与节奏排布归剪辑手法与节奏",
        "归这边的例子": "用声画错位 J-Cut 先放进下一场火车轰鸣声再切画面，或借同形匹配把抛向空中的骨头切作太空站",
        "归那边的例子": "在两场异地营救之间反复平行交叉剪辑并在 2 分钟内逐步缩短镜头时长推高紧张感，或常规零帧硬切与有意跳剪",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "作用于单个连续镜头内部、服务于场景世界观建设的特效或后期合成（如整镜绿幕抠像换背景、持续火焰爆炸、威亚擦除）归视觉特效与合成；专门作为前后两个独立镜头切口桥梁、在 0.2–2 秒交接窗口完成换场使命的归转场",
        "归这边的例子": "用一段 18 帧水墨晕染遮罩或玻璃碎裂掉落把镜头 A 揭露切换为镜头 B",
        "归那边的例子": "在一个 10 秒动作长镜头内持续合成建筑坍塌碎石、真实火烟与绿幕天空替换",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "不负责更换前后整幅视频镜头、而是让画面内部独立文字、图标、数据图表或 UI 卡片入场、回弹、错峰排列的运动规律归动效与运动；负责把旧镜头整幅画框替换为新镜头（包括共享元素视图过渡）的归转场",
        "归这边的例子": "保留同一卡片边框将旧页面整幅无缝展开切换为新场景详情页，或整页推挤替换前后视频",
        "归那边的例子": "信息图表中柱状图按弹性曲线逐条升起，或标题文字按波浪错峰渐显",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "包含节目 Logo 动画片头、角标、下三分之一人名条、花字边框与全套品牌视觉识别系统的栏目包装资产归视频包装与栏目；剥离品牌 Logo 信息后本身仍作为通用镜头衔接机制运作（如字腔开窗、纯色色板刷屏）的归转场",
        "归这边的例子": "以粗体字腔或徽标轮廓从中心放大撑满画框，将上一镜头无缝切入下一镜头",
        "归那边的例子": "新闻栏目固定的开场片头包装、左下角常驻台标与嘉宾身份字幕条模板",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "在单一连续镜头内部表达空间关系、人物心理与视觉构图的运镜与景别调度（如斯坦尼康跟拍、低角度仰拍、大光圈虚化人像）归摄影与镜头语言；专门把甩镜模糊峰值、前景掠过、失焦散景或穿洞运镜用来隐藏切口拼接两段独立镜头的归转场",
        "归这边的例子": "镜头 A 尾端高速右甩至动态模糊峰值，精准对接镜头 B 开头同向高速右甩合焦完成无缝换景",
        "归那边的例子": "在单场对话戏中缓慢推镜至主角面部特写，或用摇镜头从窗户摇向室内书桌",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "在一个连续动画镜头内部依托角色演技、手绘帧率节拍、定格偶具或水墨/剪纸学派演绎故事的归动画艺术与表现形式；专门在两个独立剪辑片段之间充当过渡切口（如手绘笔刷遮罩揭露、连续形态变形切场）的归转场",
        "归这边的例子": "用 12 帧手绘粉笔笔刷横扫遮罩把实拍外景无缝切换至室内采访镜头",
        "归那边的例子": "整部油彩玻璃或中国水墨动画短片里角色连续变形、呼吸留白与肢体表演",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "独立讨论配乐作曲编曲、拟音采集录制、人声降噪修音与全景声混音工艺的归音乐与声音；专门用声音先导（J-Cut）、声音延续（L-Cut）、同音异物桥接、推升冲击音或骤然静音断层来驱动画面切口衔接的归转场（环境底噪与声场无缝缝合仅在抹平两镜切口声场断层时归转场，独立房间底噪录制与降噪归音乐与声音）",
        "归这边的例子": "将镜头 A 人物尖叫的高频声无缝衔接为镜头 B 驶出隧道的火车汽笛完成跨场切换",
        "归那边的例子": "在录音棚为影片录制管弦乐配乐、设计科幻武器合成器音效与对白均衡压缩",
    },
    {
        "相邻领域": "程序化视频与创意编程",
        "怎么判断": "以代码算法驱动整段生成艺术影像、音频可视化粒子或数据驱动视频渲染管线的归程序化视频与创意编程；专门实现两个纹理/视频流在进度 0 到 1 之间混合切换的着色器规范（GL Transitions）与视图过渡 API 归转场",
        "归这边的例子": "编写 GLSL 片段着色器按噪声溶解或径向扭曲函数将 `from` 视频流平滑过渡至 `to` 视频流",
        "归那边的例子": "用 Processing 或 TouchDesigner 实时生成一整段 3 分钟交互式流体分形视觉演出",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "确立整场戏或全片画面影调、色彩配方、胶片模拟 LUT 与肤色还原的归灯光、影调与调色；借前后镜头同色块匹配、胶片漏光烧灼或过曝色阶波动在切口处完成换场的归转场",
        "归这边的例子": "借一帧暖橙色胶片漏光与烧灼焦边瞬间铺满切口，将两段回忆片段自然黏合",
        "归那边的例子": "为整部悬疑电影统一设计青橙冷峻胶片影调与暗部层次曲线",
    },
    {
        "相邻领域": "AI 生成与连续性旁路库",
        "怎么判断": "用文生视频、图生视频或全片风格化重绘生成独立内容镜头的归 AI 生成与连续性旁路库；严格以已有镜头 A 尾帧和镜头 B 首帧为双端锚点、生成中间 0.5–2 秒潜空间插值或语义桥接过渡段的归转场",
        "归这边的例子": "锁定实拍镜头 A 末帧与镜头 B 首帧，用扩散模型潜空间插值生成 1 秒流畅跨场景无缝变形桥段",
        "归那边的例子": "输入纯文本提示词从零生成一段 8 秒赛博朋克雨夜航拍完整视频片段",
    },
]

# 权威参考来源字典（全部精准非首页条目；具体数量、主机域与 Top 3 占比由 migrate_f09.py 动态统计输出）
SRC = {
    # 1. Adobe Help Center (5 — 已校正至官方规范路径)
    "adobe_pr_list": {
        "title": "Adobe Premiere: List of Effects and Video Transitions",
        "url": "https://helpx.adobe.com/premiere/desktop/add-video-effects/list-of-effects-and-transitions.html",
        "says": "官方完整列举 Premiere 叠化（含 Film Dissolve 与 Non-Additive Dissolve）、划像、缩放、光圈、三维运动与音频过渡标准分类",
    },
    "adobe_pr_morph": {
        "title": "Adobe Premiere: Morph Cut Overview",
        "url": "https://helpx.adobe.com/premiere/desktop/add-video-effects/apply-video-transitions/morph-cut-overview.html",
        "says": "详解结合面部追踪与光流插帧消除访谈跳剪痕的 Morph Cut 无缝过渡原理",
    },
    "adobe_ae_trans": {
        "title": "Adobe After Effects: Transition Effects",
        "url": "https://helpx.adobe.com/after-effects/using/transition-effects.html",
        "says": "详述三维卡牌翻转、梯度亮度遮罩、百叶与块溶解等合成级转场参数控制",
    },
    "adobe_ae_distort": {
        "title": "Adobe After Effects: Apply Distort Effects",
        "url": "https://helpx.adobe.com/after-effects/using/distort-effects.html",
        "says": "说明置换贴图、液化与网格扭曲如何驱动水波折射、色差位移与形态变形转场",
    },
    "adobe_ae_3dchan": {
        "title": "Adobe After Effects: 3D Channel Effects",
        "url": "https://helpx.adobe.com/after-effects/using/3d-channel-effects.html",
        "says": "阐述 Z 深度通道如何作为亮度遮罩、雾化与景深控制层实现深度视差位移过渡",
    },
    # 2. Apple Final Cut Pro Support Docs (3)
    "apple_fcp_add": {
        "title": "Apple Final Cut Pro Guide: Add Video Transitions and Fades",
        "url": "https://support.apple.com/guide/final-cut-pro/add-transitions-and-fades-ver761c7432/mac",
        "says": "说明标准叠化、淡入淡出与附带音频交叉淡化的非编时间线过渡规范",
    },
    "apple_fcp_flow": {
        "title": "Apple Final Cut Pro Guide: Merge Jump Cuts with the Flow Transition",
        "url": "https://support.apple.com/guide/final-cut-pro/merge-jump-cuts-with-the-flow-transition-ver46d0179ac/mac",
        "says": "讲解利用光流分析在 6 帧窗口内平滑缝合访谈与同机位跳剪的 Flow Transition 机制",
    },
    "apple_fcp_adj": {
        "title": "Apple Final Cut Pro Guide: Adjust Transition Duration & Media Handles",
        "url": "https://support.apple.com/guide/final-cut-pro/adjust-transitions-in-the-timeline-vercf3c662c/mac",
        "says": "阐述过渡余量帧（Media Handles）、中心对齐与滚切微调对转场节奏的决定性影响",
    },
    # 3. StudioBinder Film Editing Guides (3)
    "sb_types": {
        "title": "StudioBinder: Types of Editing Transitions in Film — The Ultimate Guide",
        "url": "https://www.studiobinder.com/blog/types-of-editing-transitions-in-film/",
        "says": "系统梳理电影剪辑中的硬切、叠化、淡黑、失焦、隐形擦除、甩镜、划像与 J/L 切全谱系",
    },
    "sb_scene": {
        "title": "StudioBinder: Scene Transitions Explained — 9 Essential Editing Transitions",
        "url": "https://www.studiobinder.com/videos/scene-transitions-explained/",
        "says": "剖析匹配切、冲击切（Smash Cut）、甩镜与 J/L-Cut 在叙事节奏与情绪反差中的实战用法",
    },
    "sb_match": {
        "title": "StudioBinder: Match Cuts & Creative Transitions with Film Examples",
        "url": "https://www.studiobinder.com/blog/match-cuts-creative-transitions-examples/",
        "says": "分类解析图形匹配、动作顺势匹配与声音桥接匹配（如《39 级台阶》尖叫接火车汽笛）",
    },
    # 4. No Film School Guides (4)
    "nfs_1917": {
        "title": "No Film School: How '1917' Pulled Off the Illusion of a One-Take War Epic",
        "url": "https://nofilmschool.com/1917-one-take-movie-trick",
        "says": "拆解《1917》如何结合前景遮挡、暗部偷换、追踪遮罩与动作同步把 30 个镜头无缝缝为伪一镜到底",
    },
    "nfs_glossary": {
        "title": "No Film School: The Film and TV Editor Glossary (Cuts, Room Tone & Transitions)",
        "url": "https://nofilmschool.com/editor-glossary",
        "says": "定义动作接剪、冲击切、声画错位及用环境底噪（Room Tone）无缝缝合对白切口的行业标准",
    },
    "nfs_script": {
        "title": "No Film School: Defining the Most Popular Screenplay Transitions",
        "url": "https://nofilmschool.com/screenplay-transitions",
        "says": "讲解剧本阶段即确立的 DISSOLVE、MATCH CUT、FLASH CUT 与 SMASH CUT 叙事功能差异",
    },
    "nfs_jl": {
        "title": "No Film School: Editing 101 — What Are J and L Cuts",
        "url": "https://nofilmschool.com/2017/10/editing-101-what-are-j-and-l-cuts-and-why-should-you-be-using-them",
        "says": "详解声音先入画（J-Cut）与声音延续出画（L-Cut）的时间线形态与自然引流逻辑",
    },
    # 5. Frame.io Insider / Art of the Cut (2 — 已恢复原文精确标题与真实内容摘要)
    "frame_purple": {
        "title": "Frame.io Insider: The Rough Cut — Editor Jon Poll on Reimagining 'The Color Purple'",
        "url": "https://blog.frame.io/2024/01/04/the-rough-cut-editor-jon-poll-the-color-purple/",
        "says": "剪辑师 Jon Poll 访谈，剖析歌舞电影中的节奏调度、多机位动势剪接与叙事过渡把控",
    },
    "frame_wanda": {
        "title": "Frame.io Insider: Art of the Cut — The Editors of Marvel's 'WandaVision' Take a Different Route",
        "url": "https://blog.frame.io/2021/07/08/art-of-the-cut-wandavision/",
        "says": "解析《旺达幻视》如何结合机内隐形偷换、复古画幅切换与跨年代电视美学完成场景转换",
    },
    # 6. MasterClass Film Editing Guide (1)
    "mc_editing": {
        "title": "MasterClass: What Is Editing in Film? Techniques, Match Cuts & Audio Bridges",
        "url": "https://www.masterclass.com/articles/guide-to-film-and-video-editing",
        "says": "以经典影片剪辑语法为例，阐释连续性剪辑、动作遮蔽、叠化与声画转场法则",
    },
    # 7–9. Web View Transitions (精简为 3 家独立权威主机各 1 篇核心规范)
    "w3c_vt1": {
        "title": "W3C Specification: CSS View Transitions Module Level 1",
        "url": "https://www.w3.org/TR/css-view-transitions-1/",
        "says": "规范单页文档前后视图快照捕获与共享元素（view-transition-name）平滑过渡生命周期",
    },
    "mdn_vt": {
        "title": "MDN Web Docs: View Transition API Overview",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API",
        "says": "详述 `::view-transition-old/new` 伪元素双快照混合与共享容器无缝变形机制",
    },
    "chrome_vt": {
        "title": "Chrome for Developers: Smooth Transitions with the View Transition API",
        "url": "https://developer.chrome.com/docs/web-platform/view-transitions",
        "says": "图解缩略图无缝展开为详情大图、列表重排与跨页堆栈推入转场工程实践",
    },
    # 10. GitHub GL Transitions Open Spec (2)
    "gh_glt": {
        "title": "GitHub: gl-transitions/gl-transitions — Open GLSL Transition Specification",
        "url": "https://github.com/gl-transitions/gl-transitions",
        "says": "开源 GPU 着色器转场标准，定义基于 progress(0→1) 与额外 luma/displacement 纹理的跨平台数学转场",
    },
    "gh_glt_swift": {
        "title": "GitHub: gl-transitions-swift — Metal & AVFoundation Shader Transitions",
        "url": "https://github.com/gl-transitions/gl-transitions-swift",
        "says": "说明着色器转场如何编译至 Metal/WGSL/SkSL 并在视频合成管线实时执行位移与三维翻转",
    },
    # 11. FFmpeg Wiki & Filter Docs (2 — 2 distinct hosts: trac.ffmpeg.org & ffmpeg.org)
    "ffmpeg_xfade": {
        "title": "FFmpeg Wiki: Xfade Video Transition Filter Catalog",
        "url": "https://trac.ffmpeg.org/wiki/Xfade",
        "says": "梳理自动化视频管线中 50+ 程序化划像、溶解、径向、像素化与位移转场算子",
    },
    "ffmpeg_filters": {
        "title": "FFmpeg Official Documentation: Video & Audio Filtergraph Reference",
        "url": "https://ffmpeg.org/ffmpeg-filters.html",
        "says": "官方底层滤镜文档，涵盖 xfade、tblend 帧混叠、acrossfade 音频交叉淡化与着色器表达式",
    },
    # 12. arXiv Computer Vision, Neural Rendering & Video Diffusion Papers (8 — 原文精确标题)
    "arxiv_flowtr": {
        "title": "arXiv: Video Frame Interpolation with Flow Transformer",
        "url": "https://arxiv.org/html/2307.16144v1",
        "says": "提出结合光流场与 Transformer 全局注意力的视频帧间平滑插值架构",
    },
    "arxiv_ldmvfi": {
        "title": "arXiv / AAAI 2024: LDMVFI — Video Frame Interpolation with Latent Diffusion Models",
        "url": "https://arxiv.org/abs/2303.09508",
        "says": "利用潜在扩散模型在紧凑潜空间对前后视频帧进行高质量语义感知过渡插值",
    },
    "arxiv_mivid": {
        "title": "arXiv: MiVID — Multi-Strategic Self-Supervision for Video Frame Interpolation using Diffusion Model",
        "url": "https://arxiv.org/html/2511.06019v1",
        "says": "分析传统光流在遮挡与大动作下的局限，以多策略自监督扩散模型实现鲁棒帧插值",
    },
    "arxiv_ldfvfi": {
        "title": "arXiv: Towards Holistic Modeling for Video Frame Interpolation with Auto-regressive Diffusion Transformers",
        "url": "https://arxiv.org/html/2601.14959v2",
        "says": "通过自回归扩散 Transformer 进行视频帧插值整体建模以提升大运动与遮挡一致性",
    },
    "arxiv_vtg": {
        "title": "arXiv: VTG — Versatile Transition Generation with Image-to-Video Diffusion",
        "url": "https://arxiv.org/abs/2508.01698",
        "says": "直接面向首尾双关键帧加文本提示的可控视频转场生成框架，支持物体变形、概念融合与场景切换",
    },
    "arxiv_vidim": {
        "title": "arXiv: VIDIM — Video Interpolation with Diffusion Models",
        "url": "https://arxiv.org/abs/2404.01203",
        "says": "面向大位移非线性动作的级联扩散视频插值，以双端边界帧为条件生成平滑语义过渡片段",
    },
    "arxiv_3dgs": {
        "title": "arXiv / SIGGRAPH 2023: 3D Gaussian Splatting for Real-Time Radiance Field Rendering",
        "url": "https://arxiv.org/abs/2308.04079",
        "says": "三维高斯泼溅（3DGS）实时辐射场重建经典论文，支撑实景重建空间内的自由机位穿越转场",
    },
    "arxiv_nerf": {
        "title": "arXiv / ECCV 2020: NeRF — Representing Scenes as Neural Radiance Fields for View Synthesis",
        "url": "https://arxiv.org/abs/2003.08934",
        "says": "神经辐射场（NeRF）新视角合成奠基论文，从稀疏实拍视图生成连续三维穿越过渡路径",
    },
    "inria_3dgs": {
        "title": "Inria GraphDeco: 3D Gaussian Splatting for Real-Time Radiance Field Rendering",
        "url": "https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/",
        "says": "3DGS 官方项目页，提供实时辐射场渲染演示与多视角连续机位穿越效果",
    },
    "wiki_diffusion": {
        "title": "Wikipedia: Diffusion Model",
        "url": "https://en.wikipedia.org/wiki/Diffusion_model",
        "says": "阐释潜在扩散模型去噪生成与条件引导插值（文本/双关键帧）的数学原理",
    },
    # 13. Wikipedia Specific Articles (10 — 全部实测 HTTP 200 精准对题)
    "wiki_trans": {
        "title": "Wikipedia: Film Transition",
        "url": "https://en.wikipedia.org/wiki/Film_transition",
        "says": "权威界定电影转场作为镜头衔接语法的历史演变，涵盖叠化、淡黑、划像、匹配切与声画桥接",
    },
    "wiki_jcut": {
        "title": "Wikipedia: J Cut & Split Edit",
        "url": "https://en.wikipedia.org/wiki/J_cut",
        "says": "记录自早期有声电影沿用至今的声音先行（Pre-Lap）错位剪接语法与时间线结构",
    },
    "wiki_glitch": {
        "title": "Wikipedia: Glitch Art & Datamoshing",
        "url": "https://en.wikipedia.org/wiki/Glitch_art",
        "says": "解析通过篡改数字编码文件与移除视频关键帧制造像素熔融（Datamoshing）的实验美学",
    },
    "wiki_compress": {
        "title": "Wikipedia: Compression Artifact & Motion-Compensated Macroblocks",
        "url": "https://en.wikipedia.org/wiki/Compression_artifact",
        "says": "阐述视频运动补偿宏块（P-Frame）矢量错位与 I/P 帧操作成为数据熔融转场的底层压缩原理",
    },
    "wiki_bullettime": {
        "title": "Wikipedia: Bullet Time",
        "url": "https://en.wikipedia.org/wiki/Bullet_time",
        "says": "界定时间凝固环绕多机位阵列与光流时间切片拍摄及切景原理",
    },
    "wiki_chromatic": {
        "title": "Wikipedia: Chromatic Aberration",
        "url": "https://en.wikipedia.org/wiki/Chromatic_aberration",
        "says": "阐述透镜折射色散与 RGB 通道分离的光学成像原理，支撑散景呼吸色散与色差脉冲转场",
    },
    "wiki_origami": {
        "title": "Wikipedia: Origami",
        "url": "https://en.wikipedia.org/wiki/Origami",
        "says": "解释刚性折痕几何折叠原理，为折纸对折翻面画幅转场提供实体物理参照",
    },
    "wiki_sound_design": {
        "title": "Wikipedia: Sound Design",
        "url": "https://en.wikipedia.org/wiki/Sound_design",
        "says": "界定影视声音设计中音效推升（Riser）、空气呼啸（Whoosh）、冲击音与氛围铺垫工程体系",
    },
    "wiki_fpv": {
        "title": "Wikipedia: First-Person View (Radio Control)",
        "url": "https://en.wikipedia.org/wiki/First-person_view_(radio_control)",
        "says": "说明第一人称视角穿越机（FPV Cinewhoop）高速穿隙与近距机动拍摄硬件及视点特征",
    },
    "wiki_crossfade": {
        "title": "Wikipedia: Crossfade (Audio Engineering)",
        "url": "https://en.wikipedia.org/wiki/Crossfade_(audio_engineering)",
        "says": "阐释音频工程等功率交叉淡化（Equal-Power Crossfade）曲线如何避免声场切口音量凹陷",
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
    created_batch: str = "F09-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F09 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "narrative_function",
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
        "sourceKey": f"F09-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
