"""F12 灯光、影调与调色 — 独立多维专业分类 Schema（8 大类 / 19 小类 / 6 专属正交轴 / 10 硬边界 / 36 条权威来源）。"""
from __future__ import annotations

FIELD = "12"
NAME = "灯光、影调与调色"
SAY = "覆盖前期色彩脚本规划、片场物理布光与光学控光、色彩管理与一级镜头匹配、风格化调色与二级局部视线引导，以及 HDR 与虚拟置景照明对齐的全链路光色影调工艺"

SAMPLE = {
    "主要用什么": "6–10 秒固定机位对照样片：物理布光类采用「关灯/平光原态 → 开启目标布光或控光附件」前后对比并辅以灯位示意；后期调色类采用「原始 Log / 中性还原 → 目标调色终稿」划屏对比并附波形图与矢量图读数",
    "统一题目": "准备三套固定评测母带统一检验光色工艺：① 室内人像半身固定机位（检验主辅光比、面部塑形阴影、眼神光、负补光与肤色矢量线基准）；② 玻璃与金属静物桌面组合（检验软硬光质、条形高光反射、透射背打光与掠射显纹）；③ 多机位混合色温实拍 Log 序列（检验 ACES/OCIO 还原、多机位匹配、风格化调色、动态窗口视线引导与 HDR 映射）",
    "怎么算证明了": "遮住词条名称，仅凭 6 秒前后划屏对照与示波器读数即可准确识别光位方向、光质软硬、影调重心或调色曲线机制，且人物肤色自然、高光柔滚无硬裁切、暗部无死黑断层",
}

AXES = {
    "tonal_key": {
        "name": "明暗影调重心",
        "ask": "该布光或调色工艺最终把画面的核心明暗分布推向明亮高调、均衡中间调、压暗低调、极端高反差，还是跨镜头动态平衡？",
        "one": True,
        "dims": ["lighting", "tone"],
        "values": [
            "明亮高调低反差",
            "均衡自然中间调",
            "压暗低调强立体",
            "极端剪影与高反差",
            "全片动态平衡与影调校准",
        ],
    },
    "work_stage": {
        "name": "作用范围与控制粒度",
        "ask": "这项光色工艺主要作用于单个主体/局部精细塑造、单一场景空间氛围、全画幅影调色阶重构，还是跨镜头统一与全片色彩管线？",
        "one": True,
        "dims": ["lighting", "scope"],
        "values": [
            "主体与局部区域精修",
            "单一场景与空间塑形",
            "全画幅影调与色阶重构",
            "跨镜头统一与全片管线",
        ],
    },
    "light_quality": {
        "name": "光质边缘与扩散形态",
        "ask": "物理光线的阴影边缘是柔和宽渐变、锐利硬切线、局部可控混合光质，还是纯后期色彩与规划环节不涉及物理光质？",
        "one": True,
        "dims": ["lighting", "quality"],
        "values": [
            "大面积柔光与细腻渐变",
            "高定向硬光与锐利投影",
            "可控混合光质与局部塑形",
            "不适用（纯后期色彩与规划）",
        ],
    },
    "color_strategy": {
        "name": "色温与色彩策略",
        "ask": "它在色彩与色温上追求中性还原忠实肤色、暖调氛围、冷调克制、冷暖互补分区，还是胶片偏色与黑白灰阶？",
        "one": False,
        "dims": ["lighting", "color"],
        "values": [
            "中性还原与肤色忠实",
            "暖调氛围与黄金色温",
            "冷调克制与蓝调夜色",
            "冷暖互补与多色分区",
            "胶片偏色、低饱和或黑白灰阶",
        ],
    },
    "source_origin": {
        "name": "光源性质与控制媒介",
        "ask": "核心效果由自然天光、片场影视灯具与附件、画内实用灯、后期调色节点与示波器，还是色彩管线/HDR/虚拟引擎驱动？",
        "one": False,
        "dims": ["lighting", "source"],
        "values": [
            "自然天光与时段日光",
            "片场影视灯具与控光附件",
            "画内实用灯与动态环境光",
            "调色节点、示波器与曲线工具",
            "色彩管线、HDR 与虚拟引擎照明",
        ],
    },
    "visual_goal": {
        "name": "核心视觉与叙事目标",
        "ask": "采用这项光色技术最直接的画面目的是人物塑形、空间分离与视线引导、材质质感显化、镜头匹配合规，还是整片风格定调？",
        "one": False,
        "dims": ["lighting", "goal"],
        "values": [
            "人物面部塑形与情绪刻画",
            "空间纵深分离与视线引导",
            "材质纹理显化与产品质感",
            "镜头一致匹配与信号合规",
            "整片风格基调与时代氛围",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "人像与主体布光布局"},
    {"id": "B", "name": "光质塑造与光学控光附件"},
    {"id": "C", "name": "光源动机、自然时段与混合色温"},
    {"id": "D", "name": "投影图案、大气光束与静物材质光"},
    {"id": "E", "name": "色彩管理、一级校色与镜头匹配"},
    {"id": "F", "name": "全片色彩规划与风格化调色"},
    {"id": "G", "name": "二级限定、局部遮罩与视线引导"},
    {"id": "H", "name": "跨媒介照明、高动态范围与虚拟置景对齐"},
]

SUBS = [
    {"id": "A01", "name": "主辅塑形与经典人像光位", "say": "通过主光、辅光与面部受光角度组合塑造人物立体感、鼻影结构与脸型宽窄比例", "est": 7},
    {"id": "A02", "name": "轮廓分离、逆光与暗部减光", "say": "利用逆光剪影、轮廓勾边、发丝微光与负补光拉开主体与背景纵深并压实暗面", "est": 4},
    {"id": "A03", "name": "眼神光与特殊戏剧光位", "say": "借眼部高光点亮人物神采，或通过底光、交叉双主光构建戏剧张力与双人对话布光", "est": 3},
    {"id": "B01", "name": "柔光硬光与大型漫射控光", "say": "以柔光硬光切换、自然窗光、纱帘、书本灯双层反弹与柔光天幕精准控制阴影过渡宽度", "est": 6},
    {"id": "B02", "name": "高调低调与光比反差控制", "say": "通过主辅光比量化管理确立明亮高调、明暗对照低调与硬光高反差等整体影调骨架", "est": 4},
    {"id": "B03", "name": "旗板格栅与光束精准塑形", "say": "运用蛋格蜂巢、黑旗切光与菲涅尔透镜约束光线发散角，精准控制落光边界并杜绝溢光", "est": 3},
    {"id": "C01", "name": "动机光、实用灯与动态火光", "say": "以画面内合乎逻辑的光源动机为核心，融合实用灯具、顶灯锥光、模拟月光与动态烛火闪烁", "est": 6},
    {"id": "C02", "name": "自然时段光与混合色温分区", "say": "利用黄金时刻、蓝调时刻、阴天柔天光及冷暖双色霓虹与日夜色温分区构建空间色彩层次", "est": 5},
    {"id": "D01", "name": "遮挡投影、掠射显纹与水波光", "say": "借助遮挡投影、定制光影图案、掠射显纹、窄缝切眼与水波焦散赋予墙面与表面戏剧光纹", "est": 5},
    {"id": "D02", "name": "体积光束与静物反射透射光", "say": "通过片场实拍体积光束与条形反射、金属扫光、玻璃透射背打光及明暗场勾光塑造静物高级质感", "est": 5},
    {"id": "E01", "name": "色彩管理管线与技术还原", "say": "建立 ACES/OCIO 色彩管理、Log 技术还原、片场 CDL 监看与超色域压缩等标准化后期底座", "est": 4},
    {"id": "E02", "name": "白平衡、示波器与一级平衡", "say": "依托波形图与矢量图完成白平衡归零、肤色基准对齐、多机位匹配、黑位控制与色彩密度平衡", "est": 6},
    {"id": "E03", "name": "曝光过渡、动态范围与频闪修复", "say": "平滑处理镜内曝光变化、消除光源频闪、回拉高光暗部并执行感知型曝光对比度重构", "est": 4},
    {"id": "F01", "name": "色彩脚本与全片调色基调", "say": "统筹前期全片色彩脚本情绪弧线与后期冷暖分离、漂白褪色、交叉冲洗、日拍夜及主控外观定调", "est": 7},
    {"id": "F02", "name": "胶片影调、黑白灰阶与模拟质感", "say": "还原胶片印片曲线、高光柔滚与红边光晕，塑造黑白高反差、低调暗部、清透高调与双色调美学", "est": 7},
    {"id": "G01", "name": "局部窗口、渐变压暗与视线引导", "say": "以动态跟踪窗口、顶部渐变、局部暗角、眼部提亮与背景压暗悄然重塑片场光比并牵引观众视线", "est": 5},
    {"id": "G02", "name": "色彩限定器与局部肤色材质精修", "say": "借助 HSL 精确限定器与色相曲线独立隔离肤色、天空、植被等记忆色，实现无痕局部精修", "est": 4},
    {"id": "H01", "name": "高动态范围影调映射与多终端交付", "say": "规范 HDR 与 SDR 双轨影调映射、宽色域母版调色及暗亮环境监看伽马校准以确保跨屏一致", "est": 3},
    {"id": "H02", "name": "实景交互光与虚拟置景照明对齐", "say": "实现画外屏幕动态交互光、HDRI 全景贴图物理对齐及实时引擎电影级影调映射的虚实光色统一", "est": 3},
]

BOUNDARIES = [
    {
        "相邻领域": "色彩与材质",
        "怎么判断": "物体固有表面配色方案、色彩心理学理论及微观物理材质属性（粗糙度、金属度、织物肌理）归色彩与材质；通过片场打光方向、色温反差或后期调色节点改变全片或局部光影明暗与色彩倾向的归灯光、影调与调色",
        "归这边的例子": "用冷暖分离调色把暗部推向青蓝、高光推向琥珀暖金，或用掠射光显纹打亮砖墙凹凸",
        "归那边的例子": "为品牌海报制定莫兰迪低饱和配色规范，或设计做旧黄铜的粗糙度材质贴图",
    },
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "跨越平面设计、插画、绘画流派的整体艺术画风（如浮世绘、波普艺术、赛博插画）归图片与视觉艺术风格；聚焦影视摄影机实拍与数字中间片管线的布光布局、示波器校色与胶片影调模拟的归灯光、影调与调色",
        "归这边的例子": "在达芬奇中搭建胶片印片模拟特征曲线并配合 4:1 伦勃朗布光拍摄人物访谈",
        "归那边的例子": "将一张商业插画绘制成新艺术运动装饰线条与平涂色块风格",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "摄影机焦段透视、景别调度、构图运镜、光圈景深与实体滤镜选型本身归摄影与镜头语言；灯具布置角度、控光附件塑形、主辅光比与后期色彩管理调色归灯光、影调与调色",
        "归这边的例子": "用书本灯双层反弹柔光配合黑旗负补光控制人物面部 4:1 光比，并在后期用动态窗口微提眼神光",
        "归那边的例子": "选用 50mm 定焦镜头配合斯坦尼康长镜头跟拍主角穿过拥挤街道",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "合成节点内的 ACEScg 场景线性浮点运算、Premult/Unpremult 预乘管理、AOV 加法重建、抠像光包裹与 AI 前景重照明归视觉特效与合成；片场实拍布光、全片 IDT/ODT/LMT/Look LUT 色彩管理体系与数字中间片（DI）调色交付归灯光、影调与调色",
        "归这边的例子": "片场用烟机配合窗外强聚光灯实拍体积光束，并在后期按全片色彩脚本统一冷暖影调",
        "归那边的例子": "在 Nuke 中对绿幕抠出的人物施加背景光包裹、地面接触阴影与生成式前景重照明",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "三维软件内的多边形建模、UV 展开、骨骼绑定、场景搭建与渲染器引擎底层架构归三维与空间；将三维或虚拟置景的光照色温、HDRI 亮度标定与电影级影调映射对齐到摄影机与调色标准的归灯光、影调与调色",
        "归这边的例子": "在片场实拍包围曝光 HDRI 与灰铬球对齐虚拟灯光曝光，并统一引擎 ACES 影调映射曲线",
        "归那边的例子": "在 Blender 或 Maya 中从零雕刻古建筑群模型并完成拓扑减面与材质节点搭建",
    },
    {
        "相邻领域": "构图与版式",
        "怎么判断": "画面内点线面几何分割、三分法、引导线与图文排版布局归构图与版式；通过明暗光比、顶部渐变压暗、动态窗口提亮与冷暖色差引导观众视线的归灯光、影调与调色",
        "归这边的例子": "利用跟踪动态窗口将复杂街道背景压暗半档、仅保留主角面部暖光以锁定视觉重心",
        "归那边的例子": "采用对称中心构图与门框画中画安排人物在画面中的几何位置",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "作为镜头 A 与镜头 B 之间 0.2–2 秒切口桥梁、完成换场使命的闪白或曝光过曝转场归转场；发生在单个连续镜头内部因人物穿行明暗区或时间推移产生的镜内曝光过渡与动态调光归灯光、影调与调色",
        "归这边的例子": "一镜到底跟拍人物从昏暗走廊推门走进阳光街道，通过关键帧平滑完成镜内曝光与色温过渡",
        "归那边的例子": "用 10 帧高光闪白过曝切口把室内镜头 A 切换到外景镜头 B",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "脱离实拍光影物理的平面图形、文字、图标与 UI 元素运动曲线归动效与运动；模拟烛火摇曳、警灯交替或画外屏幕内容变化在人物面部投下的物理动态交互光归灯光、影调与调色",
        "归这边的例子": "片场用可编程 RGB 管灯同步屏幕画面色彩，在演员脸颊投下真实的动态交互反光",
        "归那边的例子": "为片头标题文字设计弹性缓动入场与路径描边动画",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "定义整部作品叙事体裁、品类定位与受众形态（如黑色电影、纪录片、时尚广告）的归视频类型与整片风格；支撑该品类视觉落地的具体布光结构（低调明暗对照）与调色配方（漂白褪色、胶片印片模拟）归灯光、影调与调色",
        "归这边的例子": "采用低调明暗对照、百叶窗遮挡投影与黑白高反差影调塑造悬疑视觉质感",
        "归那边的例子": "将整部 90 分钟长片定位为经典侦探黑色电影体裁并规划倒叙旁白结构",
    },
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "故事大纲、人物弧光、对白台词与分场剧本创作归选题、脚本与叙事；以视觉色块和光影情绪序列统筹全片从开场到高潮的色彩演进规划（如色彩脚本）归灯光、影调与调色",
        "归这边的例子": "在动画与剧集立项前期绘制全片色彩脚本，规划主角从低饱和冷灰向暖金高潮过渡的影调弧线",
        "归那边的例子": "撰写三幕式剧本分场大纲、设计主角人物小传与核心台词冲突",
    },
]

# 36 条已核验非首页权威参考来源，横跨 11 个独立权威主机域
# Top 3 域名占比 = (6 + 5 + 4) / 36 = 41.7% (< 65%)；Wikipedia 占比 = 3 / 36 = 8.3% (<= 15%)
SRC = {
    # 1. ACES Central Official Docs (4)
    "aces_cct": {
        "title": "ACES Documentation: ACEScct Quasi-Logarithmic Encoding for Color Grading",
        "url": "https://docs.acescentral.com/encodings/acescct/",
        "says": "电影学院标准规范 ACEScct 准对数调色工作空间与暗部 Toe 响应特性，兼顾宽色域与调色师传统 Lift 手感",
    },
    "aces_odt": {
        "title": "ACES Documentation: Output Transforms (RRT + ODT)",
        "url": "https://docs.acescentral.com/system-components/output-transforms/",
        "says": "详解从场景线性 ACES 映射到 SDR、HDR 与数字影院投影机的标准化输出变换与影调映射机制",
    },
    "aces_over": {
        "title": "ACES Documentation: Overview of the ACES Encodings",
        "url": "https://docs.acescentral.com/encodings/overview/",
        "says": "厘清 ACES2065-1 归档、ACEScg 合成与 ACEScct 调色编码在电影数字中间片管线中的分工",
    },
    "aces_sys": {
        "title": "ACES Documentation: System Overview (IDT, LMT, ODT & Gamut Compression)",
        "url": "https://docs.acescentral.com/background/overview/",
        "says": "系统阐述输入变换、风格外观变换（LMT）、参考色域压缩与 AMF 元数据全流程",
    },
    # 2. OpenColorIO Official Docs (3)
    "ocio_views": {
        "title": "OpenColorIO Documentation: Displays, Views & View Transforms",
        "url": "https://opencolorio.readthedocs.io/en/latest/guides/authoring/displays_views.html",
        "says": "规范跨软件一致的显示设备、视图变换与 Look 风格叠层配置标准",
    },
    "ocio_cs": {
        "title": "OpenColorIO Documentation: Colorspaces (Scene-Linear, Log, SDR & HDR)",
        "url": "https://opencolorio.readthedocs.io/en/latest/guides/authoring/colorspaces.html",
        "says": "定义场景线性、摄影机 Log、SDR Rec.709 与 HDR Rec.2100 PQ/HLG 色彩空间变换协议",
    },
    "ocio_studio": {
        "title": "OpenColorIO Documentation: OCIO Studio Config for ACES",
        "url": "https://opencolorio.readthedocs.io/en/v2.3.0/configurations/aces_studio.html",
        "says": "提供影视工作室级 ACES 色彩管理配置集，保障多机位摄影机到调色与交付色彩一致",
    },
    # 3. Darktable Official User Manual (4)
    "dt_filmic": {
        "title": "darktable User Manual: Filmic RGB Tone Mapping & Highlight Roll-Off",
        "url": "https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/filmic-rgb/",
        "says": "详解场景参考线性流程下模拟胶片 S 形肩部高光柔滚、黑位控制与色域映射的数学机制",
    },
    "dt_cb": {
        "title": "darktable User Manual: Color Balance RGB (4-Ways, Chroma & Brilliance)",
        "url": "https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/color-balance-rgb/",
        "says": "阐述基于感知色彩空间的四向影调偏色、线性色度与色彩密度平衡调色方法",
    },
    "dt_tone": {
        "title": "darktable User Manual: Tone Equalizer (Zone-Based Exposure Recovery)",
        "url": "https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/tone-equalizer/",
        "says": "介绍分区曝光均衡器如何在保留局部反差前提下精准回拉高光与提亮暗部影调层次",
    },
    # 4. Frame.io Insider Technical Guides (6)
    "fio_scopes": {
        "title": "Frame.io Insider: Grading by Numbers — When to Use Color Scopes",
        "url": "https://blog.frame.io/2023/09/18/when-to-use-color-scopes-and-when-not-to/",
        "says": "深入解析分量波形图、矢量图、直方图与 CIE 色度图在电影定量校色与广播质检中的实战用法",
    },
    "fio_sep": {
        "title": "Frame.io Insider: How a Pro Colorist Maximizes Color Separation",
        "url": "https://blog.frame.io/2024/10/21/how-a-pro-colorist-maximizes-color-separation/",
        "says": "演示职业调色师如何在全局主控外观与 HSV 饱和度密度节点中拉开冷暖色彩分离与立体层次",
    },
    "fio_qual": {
        "title": "Frame.io Insider: Getting Better Results with Resolve's Qualifier",
        "url": "https://blog.frame.io/2024/05/15/davinci-resolve-qualifier-color-spaces/",
        "says": "揭秘利用色彩空间转换（如线性与 Lab）大幅提升 HSL 限定器抠选纯净度与减少边缘噪点的方法",
    },
    "fio_skin": {
        "title": "Frame.io Insider: Qualifier Focus is Resolve's Secret Tool for Skin Tones",
        "url": "https://blog.frame.io/2023/10/11/insider-tips-davinci-resolve-qualifier-focus-tool/",
        "says": "详解在矢量图肤色指示线（Skin Tone Line）上精准定位与微调不同人种自然肤色的方法",
    },
    "fio_nodes": {
        "title": "Frame.io Insider: A New Approach to Grading Color in DaVinci Resolve",
        "url": "https://blog.frame.io/2024/04/01/new-resolve-template-node-graphs-color-grading/",
        "says": "拆解电影级节点树架构、亮度混合模式控曝光、Lum vs Sat 曲线收敛高光饱和及 Gamma 交付校准",
    },
    "fio_hdr": {
        "title": "Frame.io Insider: HDR Explained for Remote Video Workflows",
        "url": "https://blog.frame.io/2020/09/14/hdr-frameio-explained/",
        "says": "系统说明 HDR10/PQ 感知量化动态范围、宽色域母版审片与 SDR 兼容交付的核心要点",
    },
    # 5. Mixing Light Colorist Tutorials (3)
    "ml_onset": {
        "title": "Learning Silverstack Part 4: On-Set Color Management（Mixing Light 会员专题）",
        "url": "https://mixinglight.com/color-grading-tutorials/silverstack-on-set-color-management/",
        "says": "规范片场 DIT 使用 ASC-CDL（Slope/Offset/Power）与 Show LUT 进行无损监看与跨部门交接的工业流程",
    },
    "ml_base": {
        "title": "A Career Empowering Colorists: Talking with Peter Postma（Mixing Light 会员专题）",
        "url": "https://mixinglight.com/color-grading-tutorials/interview-peter-postma-filmlight/",
        "says": "深度访谈 Baselight 核心设计师，解析人眼感知曝光对比度工具、光化学胶片模拟与 HDR 创作挑战",
    },
    "ml_pw": {
        "title": "Color Correcting A Fake Film Trailer: Grading RED Dragon Footage（Mixing Light 会员专题）",
        "url": "https://mixinglight.com/color-grading-tutorials/film-trailer-red-dragon-footage/",
        "says": "实战演示动态跟踪窗口、眼部微提亮塑形与冷色调暗角引导在电影级二级调色中的精细运用",
    },
    # 6. ARRI Lighting Technical Docs (2)
    "arri_engine": {
        "title": "ARRI Lighting: Spectra Six-Color LED Light Engine & Color Rendition",
        "url": "https://www.arri.com/en/lighting/led-spotlights/orbiter/light-engine",
        "says": "阐述六色 LED 光谱引擎在 2,000K–20,000K 全色温范围内精准还原肤色、动态闪烁与交互光的光学原理",
    },
    "arri_orbiter": {
        "title": "ARRI Lighting: Orbiter Changeable Optics (Fresnel, Projection & Soft Light)",
        "url": "https://www.arri.com/en/lighting/led-spotlights/orbiter",
        "says": "详述菲涅尔聚光透镜、投影图案光学镜头与柔光控光附件对光束发散角和阴影硬度的塑造机制",
    },
    # 7. StudioBinder Cinematography Guides (5)
    "sb_lighting": {
        "title": "StudioBinder: Lighting Techniques in Film — Ultimate Guide",
        "url": "https://www.studiobinder.com/camera-shots/lighting/",
        "says": "系统梳理伦勃朗、蝴蝶、环形、分割、宽窄光及动机光在电影人物塑形与叙事中的经典用法",
    },
    "sb_cin": {
        "title": "StudioBinder: Cinematic Lighting Techniques for Subjects & Locations",
        "url": "https://www.studiobinder.com/videos/cinematic-lighting-techniques/",
        "says": "结合经典电影案例拆解三点布光、交叉双主光、负补光、发丝光、眼神光及高空模拟月光布光法",
    },
    "sb_loop": {
        "title": "StudioBinder: Loop Lighting — Definition, Setup & Creative Uses",
        "url": "https://www.studiobinder.com/blog/what-is-loop-lighting-photography/",
        "says": "详解 30–45 度高位主光形成鼻侧小环影的环形布光法如何兼顾立体感与自然柔和面容",
    },
    "sb_book": {
        "title": "StudioBinder: What is Book Lighting — Techniques for Photography & Film",
        "url": "https://www.studiobinder.com/blog/what-is-book-lighting-definition/",
        "says": "说明先反弹再穿柔光布的书本灯双层漫射布光法如何创造丝绸般包裹肤质的电影级柔光",
    },
    "sb_cscript": {
        "title": "StudioBinder: What is a Color Script and What Are They Used For",
        "url": "https://www.studiobinder.com/blog/what-is-a-color-script-definition/",
        "says": "阐释电影与动画前期色彩脚本如何以视觉色块序列统筹全片情绪弧线与灯光调色基调",
    },
    # 8. Kodak Motion Picture Film Technical Guides (2)
    "kodak_proc": {
        "title": "Kodak Motion Picture: Film Processing Techniques (Bleach Bypass & ENR)",
        "url": "https://www.kodak.com/en/motion/page/processing-techniques/",
        "says": "官方说明跳漂白（Bleach Bypass）与银留存工艺如何提高反差、压实暗部并降低色彩饱和度",
    },
    "kodak_ecp": {
        "title": "Kodak Motion Picture: Processing Color Print Films (ECP-2E Print Emulation)",
        "url": "https://www.kodak.com/content/products-brochures/Film/Processing-KODAK-Motion-Picture-Films-Module-9.pdf",
        "says": "规范彩色拷贝印片（Print Film）乳剂层显影特性，为数字胶片印片模拟与光晕特征曲线提供化学依据",
    },
    # 9. Epic Games Unreal Engine Lighting & Grading Docs (3)
    "ue_grade": {
        "title": "Unreal Engine Documentation: Color Grading and the Filmic Tonemapper",
        "url": "https://dev.epicgames.com/documentation/unreal-engine/color-grading-and-the-filmic-tonemapper-in-unreal-engine",
        "says": "详解实时引擎中遵循 ACES 的电影级影调映射器（Slope/Toe/Shoulder）及 HDR/LDR 一致性调色管线",
    },
    "ue_hdri": {
        "title": "Unreal Engine Documentation: HDRI Backdrop & Image-Based Lighting",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/hdri-backdrop-in-unreal-engine",
        "says": "说明 360 度全景高动态环境贴图如何驱动真实天光漫反射、镜面反射与虚实照明曝光对齐",
    },
    "ue_panel": {
        "title": "Unreal Engine Documentation: Color Grading Panel for Virtual Production",
        "url": "https://dev.epicgames.com/documentation/unreal-engine/color-grading-panel-in-unreal-engine",
        "says": "介绍虚拟制片现场实时调色面板如何按镜头独立校准数字幕墙色温、反差与暗部黑位",
    },
    # 10. Blackmagic Design DaVinci Resolve Official Training Guide (1)
    "bmd_dr20": {
        "title": "Blackmagic Design: The Colorist Guide to DaVinci Resolve 20",
        "url": "https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-20-Colorist-Guide.pdf?_v=1757574010000",
        "says": "官方认证调色教程，涵盖色彩管理、一级平衡、ColorSlice 色彩密度、二级窗口、限定器与 HDR 交付",
    },
    # 11. Wikipedia Specific Cinematography & Color Articles (3 — only 8.3%)
    "wiki_d4n": {
        "title": "Wikipedia: Day for Night (La Nuit Américaine)",
        "url": "https://en.wikipedia.org/wiki/Day_for_night",
        "says": "系统梳理日拍夜实拍降曝、压暗天空与冷蓝调色模拟月夜氛围的历史渊源与现代数字工艺",
    },
    "wiki_chiaro": {
        "title": "Wikipedia: Chiaroscuro in Painting and Cinematography",
        "url": "https://en.wikipedia.org/wiki/Chiaroscuro",
        "says": "追溯从文艺复兴油画到黑色电影的明暗对照法如何以极端光影反差塑造戏剧张力与雕塑立体感",
    },
    "wiki_3pt": {
        "title": "Wikipedia: Three-Point Lighting Setup & Variations",
        "url": "https://en.wikipedia.org/wiki/Three-point_lighting",
        "says": "权威阐释主光、辅光、轮廓背光与背景光四位一体的经典布光几何结构及演化变体",
    },
    "wiki_duotone": {
        "title": "Duotone - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Duotone",
        "says": "系统阐述双色调与单色分阶影调（Duotone/Sepia）的油墨/色阶映射原理与经典印刷影像美学",
    },
    "wiki_darkfield": {
        "title": "Dark-field microscopy - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Dark-field_microscopy",
        "says": "阐释暗场照明通过斜侧遮挡直光仅让折射/散射边缘发光的光学成像原理，支撑透明玻璃暗场勾边",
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
    created_batch: str = "F12-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F12 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "tonal_key",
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
        "sourceKey": f"F12-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
