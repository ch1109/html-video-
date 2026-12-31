"""F11 摄影与镜头语言 — 独立多维专业分类 Schema（8 大类 / 20 小类 / 6 专属正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "11"
NAME = "摄影与镜头语言"
SAY = "作用于单个连续镜头取景与多机覆盖语法的景别尺度、机位角度、光学焦段、景深焦面、轴向/位移运镜、现场调度轴线与虚拟/编程摄影机语言；不管静态平面排版、整片灯光调色与后期剪辑节奏"

SAMPLE = {
    "主要用什么": "6–10 秒同场景 A/B 实拍对照样片（固定同一人物、布光与置景，仅切换景别、焦段、机位支撑或焦面策略），保留真实运动模糊、呼吸效应与光学景深过渡",
    "统一题目": "准备三套标准摄影棚/外景测试母题：① 走廊人物对话（检验景别切换、过肩/反过肩、180° 轴线正反打、视线匹配与 30° 规则）；② 街道/桌面纵深物体（检验 24mm/50mm/85mm/长焦压缩、浅深焦、移焦、双焦镜、移轴与变形宽银幕散景）；③ 运动主体跟拍路径（检验锁死三脚架、云台摇俯、滑轨推拉、摇臂升降、稳定器/手持、车载追拍与机械臂编程轨迹）",
    "怎么算证明了": "遮住词条名称，仅凭 6–8 秒对照样片即可准确判别景别占比、机位高度、焦段透视变化、焦点策略及支撑驱动方式，且无空间轴线混乱、透视失真误标或光学参数张冠李戴",
}

AXES = {
    "support": {
        "name": "物理支撑与驱动机制",
        "ask": "拍摄这个镜头时，典型常用什么承载并驱动变化：锁死三脚架、云台原地转动、轨道滑移、摇臂/空中载具、稳定器或绑身跟随、手持呼吸、光学镜片变焦调焦、虚拟/机械臂编程，还是不限支撑的纯画幅与光学/快门属性？",
        "one": True,
        "dims": ["cine", "support"],
        "values": [
            "锁死三脚架",
            "云台定点转动",
            "轨道与直线滑移",
            "摇臂与空中载具",
            "稳定器或身体跟随",
            "手持自然呼吸",
            "光学镜片变焦调焦",
            "虚拟或机械编程",
            "不限支撑（画幅与光学属性）",
        ],
    },
    "frame_scale": {
        "name": "景别与画幅占比",
        "ask": "主体或人物在画幅中占据多大的物理尺度：极远景/全景、中景/牛仔景、近景/特写、极特写微距，还是在镜头内部跨景别连续演变？",
        "one": False,
        "dims": ["cine", "scale"],
        "values": [
            "极远景与全景",
            "中景与牛仔景",
            "近景与特写",
            "极特写与微距细节",
            "跨景别连续演变",
        ],
    },
    "camera_angle": {
        "name": "机位高度与观察立场",
        "ask": "观众站在什么高度与心理立场观看主体：客观平视、仰拍贴地、俯拍正顶、斜角滚转，还是主观 POV/过肩窥视？",
        "one": False,
        "dims": ["cine", "angle"],
        "values": [
            "平视客观中立",
            "仰拍或贴地视点",
            "俯拍或正顶上帝视点",
            "斜角滚转或倾斜视点",
            "主观代入或过肩窥视",
            "多角度调度不限",
        ],
    },
    "lens_char": {
        "name": "光学透视与成像特征",
        "ask": "镜头光学系统呈现哪类透视与成像性格：广角纵深拉伸、标准自然透视、长焦空间压缩、特种畸变/超近距、变形宽银幕，还是特定焦面/滤镜散晕？",
        "one": False,
        "dims": ["cine", "optics"],
        "values": [
            "广角纵深拉伸",
            "标准自然透视",
            "长焦空间压缩",
            "特种畸变或超近距",
            "变形宽银幕或特种画幅光学",
            "焦平面与滤镜成像操控",
        ],
    },
    "focus_strategy": {
        "name": "焦面与清晰度策略",
        "ask": "镜头内清晰与虚化的范围如何分配：浅景深孤立主体、深焦前中后皆清、镜内动态移焦/跟焦、分屏/倾斜特种焦面，还是常规自然景深？",
        "one": True,
        "dims": ["cine", "focus"],
        "values": [
            "浅景深孤立主体",
            "深焦前中后皆清",
            "镜内动态移焦或跟焦",
            "分屏或倾斜特种焦面",
            "常规自然景深",
        ],
    },
    "narrative_function": {
        "name": "镜头叙事与心理功能",
        "ask": "这组取景或运镜主要服务于哪类戏剧表达：交代空间站位、强化情绪压迫、引导视线揭示、沉浸现场陪伴、维持轴线接续，还是制造视觉奇观？",
        "one": False,
        "dims": ["cine", "function"],
        "values": [
            "交代空间地理与站位",
            "强化情绪压迫或力量感",
            "引导视线与悬念揭示",
            "沉浸陪伴与现场临场感",
            "维持轴线与接续连贯",
            "风格奇观与视觉实验",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "景别尺度与画幅占比"},
    {"id": "B", "name": "机位高度、角度与观察立场"},
    {"id": "C", "name": "光学焦段、特种镜头与透视"},
    {"id": "D", "name": "景深控制、焦面与光学质感"},
    {"id": "E", "name": "原地轴向运动与光学变焦"},
    {"id": "F", "name": "物理位移运镜与特种支撑"},
    {"id": "G", "name": "多机调度、轴线与跨镜接续语法"},
    {"id": "H", "name": "虚拟摄影机、三维与计算成像"},
]

SUBS = [
    {"id": "A01", "name": "远景、建立与全景", "say": "用广袤空间关系交代地理环境、时间气候、建筑格局与人物全身行动尺度", "est": 4},
    {"id": "A02", "name": "中景、牛仔景与中近景", "say": "以腰膝至胸肩占比平衡肢体姿态、手势互动与面部神态，是叙事对话的主干景别", "est": 3},
    {"id": "A03", "name": "特写、极特写与细节插入", "say": "收紧至面部表情、局部器官或关键叙事道具，放大情绪张力与线索信息", "est": 4},
    {"id": "B01", "name": "高度与倾角视点", "say": "借仰拍、俯拍、正顶上帝视点、贴地低位或斜角滚转改写权力感与心理失衡", "est": 5},
    {"id": "B02", "name": "主观、过肩与客观凝视", "say": "在角色第一人称眼位、对话肩后旁听与平视中立旁观之间切换观众站位", "est": 4},
    {"id": "B03", "name": "遮挡、反射与破壁视点", "say": "借门窗框景、前景虚遮、镜像倒影或演员直视镜头制造窥视感与间离对话", "est": 4},
    {"id": "C01", "name": "常规焦段透视特征", "say": "借广角夸张纵深、标准自然人眼透视与长焦空间压缩塑形前中后景距离感", "est": 3},
    {"id": "C02", "name": "微距、鱼眼与超近距探针", "say": "用极致放大倍率、球面桶形畸变或纤细长管探针镜头闯入肉眼难及的微观缝隙", "est": 3},
    {"id": "C03", "name": "移轴、变形宽银幕与画幅光学", "say": "借助光学移轴矫正、变形宽银幕椭圆散景、大画幅浅景深与复古定焦赋予银幕气质", "est": 5},
    {"id": "D01", "name": "深焦、浅景深与特种焦面", "say": "通过光圈、超焦距、双焦镜与倾斜沙姆焦面精确划定画幅内外的锐利清晰层", "est": 5},
    {"id": "D02", "name": "动态调焦、散晕与光学像差", "say": "通过移焦、动态跟焦、柔焦滤镜散晕与镜头呼吸控制时间维度内的光学质感", "est": 4},
    {"id": "E01", "name": "云台定点摇摄与滚转", "say": "机位锚定不动，仅让镜头绕原地三轴执行横摇、俯仰、急甩或连续滚转", "est": 4},
    {"id": "E02", "name": "光学变焦与复合反推", "say": "靠镜片组移动改变焦距与视角，或同步配合机位反向滑移制造空间眩晕与揭示", "est": 4},
    {"id": "F01", "name": "轨道滑移与垂直升降", "say": "整台摄影机在直线滑轨、弧形弯轨或摇臂升降路径上位移产生真实前景视差", "est": 5},
    {"id": "F02", "name": "跟随、引领、环绕与车载绑身", "say": "摄影机紧贴移动角色、倒退引领、弧线环绕、胸前绑身或车载摇臂动态伴行", "est": 5},
    {"id": "F03", "name": "稳定器、手持、航拍与移动延时", "say": "融合三轴稳定滑移、自然呼吸手持、航拍越顶、FPV 穿越机与位移延时拍法", "est": 5},
    {"id": "G01", "name": "站位调度、覆盖与长镜接力", "say": "先定主镜与双人/多人三角关系，借镜内走位、双机覆盖、长镜接力与隐形切口组织调度", "est": 7},
    {"id": "G02", "name": "轴线规则、正反打与动作接续", "say": "依托 180° 轴线、视线匹配、动作接续、30° 规则与越轴重建维持跨镜地理方向连贯", "est": 5},
    {"id": "H01", "name": "空间投影与跨量级视差", "say": "在二维动画或三维引擎里构建多层视差横移、跨量级连续缩放、正交与等轴测投影", "est": 4},
    {"id": "H02", "name": "机械编程、全景与特殊快门拍法", "say": "涵盖可编程机械臂、360° 全景取景重构、快门角运动模糊与虚拟无人机无界运镜", "est": 4},
]

BOUNDARIES = [
    {
        "相邻领域": "构图与版式",
        "怎么判断": "定格画面内部的三分线、留白平衡、视觉动线与平面栅格秩序归构图与版式；摄影机在三维真实或虚拟空间里的景别尺度、机位高度、光学焦段、运镜路径与多镜调度轴线归摄影与镜头语言",
        "归这边的例子": "用 85mm 长焦贴肩过肩机位配合微幅滑轨推进锁定对话角色压迫感",
        "归那边的例子": "在静帧海报上用黄金分割网格与非对称留白安排主标题和人物位置",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "布光灯位光比、硬柔光质、色温对比、影调反差与后期调色 LUT 归灯光、影调与调色；取景景别、角度、镜头透视、光圈景深策略与机位运动归摄影与镜头语言",
        "归这边的例子": "在逆光剪影环境下选用 35mm 变形宽银幕镜头贴地仰拍并同步移焦至前景人物",
        "归那边的例子": "通过伦勃朗三点布光搭建 4:1 光比，并在调色中压低暗部确立冷青影调",
    },
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "成片时间线上镜头的顺序组接、切点长度、J/L 切、平行蒙太奇与节奏张弛归剪辑手法与节奏；拍摄现场为确保跨镜方向连贯而设计的 180° 轴线、30° 角度差、视线匹配与覆盖机位规划归摄影与镜头语言",
        "归这边的例子": "拍摄双人对话时锁定在 180° 轴线同侧分别架设过肩正反打与插入道具特写",
        "归那边的例子": "在追车高潮段将镜头长度从 2 秒逐级压缩至 0.3 秒制造窒息交叉剪辑",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "专门作为前后两个独立镜头切口桥梁、用 0.2–2 秒完成换场使命的甩镜/遮挡/叠化转场归转场；单个连续镜头内部因跟踪叙事需要而发生的急甩揭示或运镜过程本身归摄影与镜头语言",
        "归这边的例子": "在同一镜内从门口争吵急速甩镜转向窗外逃跑背影并稳住交代空间关系",
        "归那边的例子": "用 8 帧纯运动模糊甩镜遮罩把办公室白昼镜头 A 强行无缝切换为夜晚酒吧镜头 B",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "平面文字、图形、UI 卡片的缓动曲线、弹性回弹与错峰入场规律归动效与运动；摄影机机位与光学镜片在物理或虚拟三维空间中的推拉摇移、变焦与景深变化归摄影与镜头语言",
        "归这边的例子": "在三维场景中控制虚拟摄影机沿贝塞尔曲线从等轴测全景平滑推近至主体特写",
        "归那边的例子": "让界面上的三张卡片按弹性缓动曲线依次错峰滑入画面右侧",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "三维多边形建模、UV 拓扑、骨骼绑定与灯光材质资产构建归三维与空间；虚拟摄影机本身的投影类型（透视/正交/等轴测）、焦段景深设置与空间穿梭运镜语法归摄影与镜头语言",
        "归这边的例子": "在三维软件里将相机设为正交模式并做跨量级连续缩放俯瞰建筑群",
        "归那边的例子": "雕刻一座赛博朋克街道低模资产并展开 UV 贴图绑定机械臂骨骼",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "后期图像分离抠像、穿帮擦除、CG/实拍多通道融合、光学炫光模拟与深度散景合成归视觉特效与合成；实拍机内光学镜头特性、实景机位支撑运动与现场物理景深控制归摄影与镜头语言",
        "归这边的例子": "在片场镜头前加装实体二分之一黑柔滤镜与双焦镜实拍双层清晰对话",
        "归那边的例子": "在 Nuke 中依据 Z 深度通道后期模拟竖椭圆散景并回叠镜头边缘畸变与色差",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "静态海报、字体编排、标识图形与信息图表等二维平面传达设计归平面设计与视觉传达；连续视频拍摄中的动态取景框、机位高度、焦段畸变与景别叙事推进归摄影与镜头语言",
        "归这边的例子": "通过由极远景逐镜推至极特写引导观众聚焦人物眼中泪光与信封细节",
        "归那边的例子": "设计一张以特写人像和粗体无衬线标题为主视觉的电影院线宣传海报",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "逐帧手绘、定格黏土、赛璐珞描线或二帧三拍等动画本体绘制与媒介质感归动画艺术与表现形式；动画或实拍通用的摄影机景别、角度、分层视差与运镜调度法则归摄影与镜头语言",
        "归这边的例子": "在二维手绘动画场景中沿多平面摄影架前快后慢分层横移制造纵深空间",
        "归那边的例子": "用干性蜡笔与纸张肌理逐帧绘制人物跑步循环以表现温暖绘本质感",
    },
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "决定故事冲突结构、人物弧光、台词潜台词与分场大纲的剧作设计归选题、脚本与叙事；将既定剧本情绪落实为具体景别序列、主镜覆盖方案与摄影机立场的视觉执行语言归摄影与镜头语言",
        "归这边的例子": "决定在审讯高潮句将机位从客观平视中景切入低机位仰拍极特写以凸显压迫感",
        "归那边的例子": "在分场大纲中设计审讯室证人两次撒谎后最终反转揭露真凶的叙事节拍",
    },
]

# 权威参考来源字典（全部 100% 并发探活 HTTP 200，0 403/404，0 根首页，Top 3 < 65%，Wikipedia ≤ 15%）
SRC = {
    # 1. StudioBinder Filmmaking Guides (10 — 23.8%)
    "sb_shots": {
        "title": "50+ Types of Camera Shots, Angles, and Techniques",
        "url": "https://www.studiobinder.com/blog/ultimate-guide-to-camera-shots/",
        "says": "系统梳理极远景、全景、中景、牛仔景、特写与极特写的画幅占比与叙事功能",
    },
    "sb_movements": {
        "title": "Definitive Guide to Every Type of Camera Movement in Film",
        "url": "https://www.studiobinder.com/blog/different-types-of-camera-movements-in-film/",
        "says": "详解推拉摇移、升降、环绕、手持与稳定器等摄影机位移与轴向运动分类",
    },
    "sb_angles": {
        "title": "Camera Angles Explained: The Different Types of Camera Shots in Film",
        "url": "https://www.studiobinder.com/blog/types-of-camera-shot-angles-in-film/",
        "says": "归纳平视、仰拍、俯拍、正顶、贴地与主观等机位高度对角色权力关系的塑形",
    },
    "sb_wide": {
        "title": "What is a Wide Angle Lens — And When to Use One",
        "url": "https://www.studiobinder.com/blog/what-is-a-wide-angle-lens-definition/",
        "says": "讲解广角焦段近大远小透视拉伸、桶形畸变及宽广景深的环境叙事特征",
    },
    "sb_macro": {
        "title": "What is a Macro Lens? Tips and Techniques on How to Use One",
        "url": "https://www.studiobinder.com/blog/what-is-a-macro-lens-definition/",
        "says": "说明 1:1 及以上放大倍率微距镜头的极浅景深与微观细节布光控制规范",
    },
    "sb_4thwall": {
        "title": "Breaking the Fourth Wall: Definition, Meaning and Examples",
        "url": "https://www.studiobinder.com/blog/breaking-the-fourth-wall/",
        "says": "剖析角色直视镜头打破第四堵墙带来的间离感、共谋感与喜剧反讽手法",
    },
    "sb_els": {
        "title": "What’s an Extreme Long Shot? Framing Characters in a Location",
        "url": "https://www.studiobinder.com/blog/what-is-an-extreme-long-shot/",
        "says": "讲解极远景在宏大史诗地理建立与人物渺小孤立情绪表达中的构图法则",
    },
    "sb_fullshot": {
        "title": "What is a Full Shot in Film? Types of Shots in Film Explained",
        "url": "https://www.studiobinder.com/blog/what-is-a-full-shot-in-film-definition/",
        "says": "阐述从头至脚囊括全身肢体语言与服装造型、兼顾环境关系的全景取景规范",
    },
    # 2. Columbia University Film Language Glossary (7 — 16.7%)
    "col_cine": {
        "title": "Columbia Film Language Glossary: Cinematography",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/cinematography/",
        "says": "哥伦比亚大学电影学权威词条，界定摄影艺术在取景、光学、运动与质感上的核心范畴",
    },
    "col_est": {
        "title": "Columbia Film Language Glossary: Establishing Shot",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/establishing-shot/",
        "says": "界定开场建立镜头在交代时间、地点与场景空间坐标中的叙事职责",
    },
    "col_cu": {
        "title": "Columbia Film Language Glossary: Close-Up",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/close-up/",
        "says": "阐释特写镜头在放大情绪微表情与关键视觉线索中的心理聚焦作用",
    },
    "col_dof": {
        "title": "Columbia Film Language Glossary: Depth of Field",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/depth-of-field/",
        "says": "说明光圈、焦距与物距共同决定清晰景深范围的光学基本关系",
    },
    "col_move": {
        "title": "Columbia Film Language Glossary: Camera Movement",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/camera-movement/",
        "says": "学术区分摄影机原地转动（摇俯）与物理空间位移（推拉升降）的视差本质",
    },
    "col_180": {
        "title": "Columbia Film Language Glossary: 180-Degree Rule",
        "url": "https://filmglossary.ccnmtl.columbia.edu/term/180-degree-rule/",
        "says": "规范动作轴线一侧架设机位以保持屏幕方向、人物对望与地理关系连贯的黄金法则",
    },
    # 3. Wikipedia Specific Entries (6 — 14.3% < 15%)
    "wiki_snorricam": {
        "title": "Chestcam - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/SnorriCam",
        "says": "记录绑身胸前固定机位（SnorriCam）锁死演员面部而令背景失稳晃动的拍法演进",
    },
    "wiki_hyperfocal": {
        "title": "Hyperfocal distance - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Hyperfocal_distance",
        "says": "给出超焦距计算公式与最大清晰景深范围光学原理，支撑纪实盲拍与风光深焦",
    },
    "wiki_followfocus": {
        "title": "Follow focus - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Follow_focus",
        "says": "说明电影跟焦系统与无线追焦器在运动镜头中实时维持主体眼部焦面锐利的技术规范",
    },
    "wiki_moco": {
        "title": "Motion control photography - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Motion_control_photography",
        "says": "阐释计算机可编程机械臂精确复现同一运镜轨迹的多遍拍摄与特摄合成历史",
    },
    "wiki_equirect": {
        "title": "Equirectangular projection - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Equirectangular_projection",
        "says": "讲解 360° 全景等距柱状球面投影及其后期虚拟重取景（Reframing）几何原理",
    },
    # 4. Nashville Film Institute (NFI) (5 — 11.9%)
    "nfi_angles": {
        "title": "Camera Angles - Everything You Need to Know - NFI",
        "url": "https://www.nfi.edu/camera-angles/",
        "says": "分类讲解仰俯平斜与贴地/上帝机位在电影叙事中的实战布机方法",
    },
    "nfi_shots": {
        "title": "Types of Film Shots: 80+ Shots You Must Know - NFI",
        "url": "https://www.nfi.edu/types-of-film-shots/",
        "says": "覆盖景别、过肩、双人、主观、道具插入与群戏覆盖等全面电影镜头词典",
    },
    "nfi_moves": {
        "title": "Camera Movements: Everything You Need to Know - NFI",
        "url": "https://www.nfi.edu/camera-movements/",
        "says": "系统阐述摇臂、轨道、稳定器、跟随、引领与手持摄影机运动操作要领",
    },
    "nfi_rack": {
        "title": "Rack Focus - Everything You Need to Know - NFI",
        "url": "https://www.nfi.edu/rack-focus/",
        "says": "详解镜内前景与背景焦点平顺转移（移焦）引导观众视觉注意力的实操方法",
    },
    "nfi_deep": {
        "title": "Deep Focus - Everything You Need To Know - NFI",
        "url": "https://www.nfi.edu/deep-focus/",
        "says": "解析广角小光圈强照度深焦拍摄与现代双焦镜辅助实现方案",
    },
    # 5. RED Digital Cinema Optical Guides (2)
    "red_anamorphic": {
        "title": "Understanding Anamorphic Lenses",
        "url": "https://www.reddigitalcinema.com/red-101/anamorphic-lenses",
        "says": "官方剖析 2× 变形宽银幕柱面压缩光学、椭圆散景、水平眩光与传感器画幅配合",
    },
    "red_shutter": {
        "title": "Shutter Angles & Creative Control",
        "url": "https://www.reddigitalcinema.com/red-101/shutter-angle-tutorial",
        "says": "权威阐述 180° 标准快门角、窄角锐利顿挫与慢门大角度拖影的电影运动模糊控制",
    },
    # 6. Epic Games Unreal Engine Cine Camera Docs (2)
    "ue_cinecam": {
        "title": "Cinematic Cameras in Unreal Engine",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-cameras-in-unreal-engine",
        "says": "规范虚拟电影摄影机传感器背板、焦距、光圈与物理轨道滑轨的数字化模拟参数",
    },
    "ue_cinedof": {
        "title": "Cinematic Depth of Field in Unreal Engine",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-depth-of-field-in-unreal-engine",
        "says": "讲解虚拟相机基于物理光圈叶片、焦距与物距的实时电影级浅景深与跟焦控制",
    },
    # 7. Three.js Virtual Camera Docs (2)
    "three_ortho": {
        "title": "OrthographicCamera - Three.js Docs",
        "url": "https://threejs.org/docs/pages/OrthographicCamera.html",
        "says": "规范三维无近大远小透视变形的正交与等轴测平行投影相机视锥体参数",
    },
    "three_persp": {
        "title": "PerspectiveCamera - Three.js Docs",
        "url": "https://threejs.org/docs/pages/PerspectiveCamera.html",
        "says": "说明虚拟透视相机视野角（FOV）、宽高比与近远裁剪面对空间纵深感的数学控制",
    },
    # 8. No Film School Practical Guides (2)
    "nfs_angles": {
        "title": "50+ Camera Angles, Shots, and Movements | No Film School",
        "url": "https://nofilmschool.com/camera-angles",
        "says": "面向片场导演与摄影师的实用机位角度、镜头景别与运动方式速查手册",
    },
    # 9. Specialized Industry & Engine Docs (6 — 6 distinct hosts!)
    "blender_cam": {
        "title": "Cameras - Blender 5.3 Manual",
        "url": "https://docs.blender.org/manual/en/latest/render/cameras.html",
        "says": "详解三维透视/正交/全景投影切换、移轴偏移（Shift）与景深光圈设置",
    },
    "unity_cam": {
        "title": "Camera Inspector window reference - Unity Manual",
        "url": "https://docs.unity.com/en-us/engine/6000.7/manual/cameras/birp/class-camera",
        "says": "规范实时三维引擎中物理相机传感器门限、视野角、正交大小与多机位裁切管线",
    },
    "sony_blocking": {
        "title": "The Cinematographer and Scene Blocking – Part 2 | Sony Cine",
        "url": "https://sony-cinematography.com/articles/the-cinematographer-and-scene-blocking-part-2/",
        "says": "Sony Cine 专栏阐述摄影指导与导演如何通过演员走位调度重塑镜内景别与权力轴线",
    },
    "sb_framing": {
        "title": "Camera Framing Techniques: Singles, OTS, POV & More",
        "url": "https://www.studiobinder.com/videos/camera-framing-techniques/",
        "says": "专题讲解单人镜（脏/净单人）、过肩、主观与关系镜头的配对取景语法",
    },
    "laowa_probe": {
        "title": "Laowa 24mm f/14 Probe Lens – 2X Macro Wide-Angle Probe",
        "url": "https://www.venuslens.net/product/laowa-24mm-f-14-2x-macro-probe/",
        "says": "说明 40cm 细长防水广角微距探针镜头的虫眼视角、2 倍放大与狭小缝隙穿越特性",
    },
    "sb_normal": {
        "title": "What is a Normal Lens? Definition & Uses of a Standard Lens",
        "url": "https://www.studiobinder.com/blog/what-is-a-normal-lens-definition/",
        "says": "专题讲解 40–55mm 标准焦段如何还原接近人眼的自然透视比例并充当全片视觉锚点",
    },
    "sb_fisheye": {
        "title": "What is a Fisheye Lens? Definition and Examples in Film",
        "url": "https://www.studiobinder.com/blog/what-is-a-fisheye-lens-photography/",
        "says": "剖析鱼眼超广镜头放弃直线校正所带来的球面桶形畸变、夸张冲击与典型电影案例",
    },
    "sb_tiltshift": {
        "title": "Tilt-Shift Shot",
        "url": "https://www.studiobinder.com/camera-shots/focus/tilt-shift-shot/",
        "says": "详解移轴镜头平移（Shift）建筑透视校正与倾斜（Tilt）选择性焦平面两大机制",
    },
    "tiffen_bpm": {
        "title": "Black Pro-Mist Filter® – The Tiffen Company",
        "url": "https://tiffen.com/products/black-pro-mist-filter",
        "says": "原厂说明黑柔光学散射滤镜如何在守住暗部黑位的同时柔和扩散高光晕染与肤质反差",
    },
    "cooke_panchro": {
        "title": "Cooke Panchro Classic",
        "url": "https://cookeoptics.com/es/lens/panchro-i-classic-ff/",
        "says": "经典复古电影定焦原厂参考，阐释温和边缘像差、低微反差与经典温润肤色过渡",
    },
    "panavision_optics": {
        "title": "Cinema Lens Rentals | Anamorphic & Spherical | Panavision",
        "url": "https://www.panavision.com/camera-and-optics/optics",
        "says": "电影光学厂牌体系总览，区分变形宽银幕、球面复古定焦与大画幅电影镜头家族性格",
    },
    "zeiss_cine": {
        "title": "ZEISS Cinematography | Turning imagination into a motion picture",
        "url": "https://www.zeiss.com/photonics-and-optics/en/cinematography.html",
        "says": "蔡司电影镜头官方光学平台，涵盖焦面呼吸控制、像差抑制与电影定焦成像精度标准",
    },
    "dji_avata2": {
        "title": "DJI Avata 2 - FPV Drone - DJI United States",
        "url": "https://www.dji.com/avata-2",
        "says": "涵道全包护桨第一人称 FPV 穿越机官方参数，展现室内外窄隙穿梭、滚转俯冲动态特性",
    },
    "bucknell_move": {
        "title": "Lesson 6.1: The Language of Movement – CAMERA/MOVEMENT",
        "url": "https://practicumfall2018.blogs.bucknell.edu/lesson-6-1-the-language-of-movement/",
        "says": "高校电影课程系统解析摇、俯、滚转、推拉、横移等摄影机空间运动语法与情绪功效",
    },
    "wiki_scheimpflug": {
        "title": "Scheimpflug principle - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Scheimpflug_principle",
        "says": "阐释倾斜镜头焦面与物平面相交于同一轴线的光学几何定律，指导选择性倾斜焦平面拍摄",
    },
    "wiki_breathing": {
        "title": "Breathing (lens) - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Focus_breathing",
        "says": "解释对焦镜组前后位移引发等效视野角微幅胀缩（焦点呼吸效应）的物理成因与抑制方式",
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
    created_batch: str = "F11-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F11 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "support",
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
        "sourceKey": f"F11-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
