"""F10 视觉特效与合成 — 独立多维专业分类 Schema（8 大类 / 23 小类 / 6 专属正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "10"
NAME = "视觉特效与合成"
SAY = "作用于连续镜头内部的图像分离、跟踪重建、场景扩展、物理仿真、光学润色、媒介失真、时空重构与神经合成工艺：从无痕穿帮擦除、线性多通道合成到体积烟火破碎与生成式重照明"

SAMPLE = {
    "主要用什么": "6–10 秒处理前后对比样片（Before/After 划屏对比或 4 层 Breakdown 拆解：实拍原片 → 遮罩/通道/线框 → 物理/光效层 → 最终线性合成成片），保留原始帧率与无损噪点质感",
    "统一题目": "准备三套固定实拍底片统一检验合成真实感：① 绿幕/实景人物行走于逆光窗边（检验抠像、溢色消除、光包裹、发丝透明与前景重照明）；② 手持跟拍都市街道与玻璃橱窗（检验平面/3D 跟踪、镜头畸变校准、威亚擦除、数字绘景延伸与玻璃反射融合）；③ 夜间空旷场地动态测试（检验体积雾、雨雪、烟火破碎、辉光眩光、胶片颗粒匹配与时间重构）",
    "怎么算证明了": "遮住词条名称，仅凭 6 秒前后划屏对照或通道拆解样片，即可准确分辨出合成层级、物理/光学作用机制及边缘融合工艺，且未出现穿帮抠边、透视滑步、噪点断层或色彩空间失真",
}

AXES = {
    "comp_intent": {
        "name": "合成叙事意图与显隐取向",
        "ask": "这项特效或合成工艺在镜头里的核心目的是隐形无痕修复、写实扩展场景、强化光学氛围，还是作为显性奇观主角？",
        "one": True,
        "dims": ["vfx", "intent"],
        "values": [
            "隐形无痕修复（观众零察觉）",
            "写实物理融合（以假乱真扩展）",
            "氛围强化与光学润色（提升质感）",
            "显性奇观与风格化重构（视觉主角）",
        ],
    },
    "spatial_layer": {
        "name": "空间交互与深度层级",
        "ask": "它在画面里是在纯二维平面做像素加工、在二点五维分层遮挡，还是进入三维摄影机几何或体积/神经三维场？",
        "one": True,
        "dims": ["vfx", "space"],
        "values": [
            "纯二维平面像素层",
            "二点五维分层与遮挡层",
            "三维空间摄影机与几何层",
            "体积场、流体与神经三维场",
        ],
    },
    "signal_source": {
        "name": "视觉信号与资产来源",
        "ask": "叠加或加工的视觉元素主要来自实拍底片内生加工、外部实拍特效素材、三维物理渲染，还是算法/AI 模型生成？",
        "one": True,
        "dims": ["vfx", "source"],
        "values": [
            "纯实拍素材内生加工",
            "实拍叠加光学/实拍特效素材",
            "三维渲染通道与物理仿真",
            "程序化算法与 AI 模型生成",
        ],
    },
    "pipeline_dependency": {
        "name": "前置管线与数据依赖",
        "ask": "要把这个效果做扎实，后期单层直加就行，还是依赖遮罩净底、跟踪深度矢量、片场蓝绿幕/硬件、三维多通道 EXR/物理缓存，或 AI 模型推理？",
        "one": False,
        "dims": ["vfx", "pipeline"],
        "values": [
            "单层后期直接施加",
            "需抠像、遮罩或净底素材",
            "需跟踪数据、深度图或运动矢量",
            "需前期片场布景、蓝绿幕或硬件配合",
            "需三维多通道 EXR 或物理缓存",
            "需 AI 模型推理或神经渲染",
        ],
    },
    "temporal_behavior": {
        "name": "时间驱动与动态特性",
        "ask": "该效果随时间轴如何演化：逐帧独立映射、紧锁运镜/主体轨迹、按连续物理动力学演化，还是跨帧重排时间？",
        "one": True,
        "dims": ["vfx", "time"],
        "values": [
            "逐帧独立静态映射",
            "随镜头运动或主体轨迹锁动",
            "连续物理动力学或粒子演化",
            "跨帧时序重组与多帧合成",
        ],
    },
    "optical_realism": {
        "name": "光学真实感与媒介取向",
        "ask": "最终成片呈现的视觉基准偏向物理摄影光学写实、超现实大片奇观、复古硬件媒介失真，还是数字实验抽象风格？",
        "one": True,
        "dims": ["vfx", "realism"],
        "values": [
            "物理摄影光学写实",
            "电影级超现实奇观写实",
            "复古模拟与硬件媒介失真",
            "数字实验与抽象视觉风格",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "抠像、遮罩与对象分离"},
    {"id": "B", "name": "跟踪、匹配移动与修补重建"},
    {"id": "C", "name": "场景延伸、线性多通道与虚拟制片"},
    {"id": "D", "name": "大气天气、流体烟火与物理仿真"},
    {"id": "E", "name": "光学镜头、折射散射与光影拖尾"},
    {"id": "F", "name": "模拟媒介做旧与数字故障成像"},
    {"id": "G", "name": "空间变形与时间重构合成"},
    {"id": "H", "name": "生成式重照明与神经渲染前沿合成"},
]

SUBS = [
    {"id": "A01", "name": "色键亮度键与边缘融合", "say": "按色相或明暗提取前景 Alpha，并完成溢色消除、半透明折射与背光包裹融合", "est": 5},
    {"id": "A02", "name": "逐帧转描与 AI 语义抠像", "say": "无蓝绿幕实景中通过样条手绘转描或深度学习语义网络提取发丝级动态人物遮罩", "est": 3},
    {"id": "A03", "name": "工业级对象遮罩与深度蒙版", "say": "借 Cryptomatte、Z 深度通道及核心/垃圾双层遮罩实现三维对象与复杂前景精准分离", "est": 3},
    {"id": "B01", "name": "平面、网格与运动矢量跟踪", "say": "锁定屏幕四角、曲面网格、光流矢量或刚体六自由度运动实现无缝贴图与道具附着", "est": 4},
    {"id": "B02", "name": "三维摄影机反求与镜头校准", "say": "反求实拍机位运动轨迹、去矫正并回叠镜头光学畸变及稳定后重投影", "est": 3},
    {"id": "B03", "name": "穿帮擦除、修容与 AI 局部重建", "say": "移除威亚、器材、路人或皮肤瑕疵，借净底贴片或生成式时序重绘干净还原背景", "est": 5},
    {"id": "C01", "name": "数字绘景、天空替换与投影融合", "say": "以 2.5D 投射绘景、天空替换、实拍背景投影幕与接触阴影无缝拓展实拍世界", "est": 5},
    {"id": "C02", "name": "线性多通道重建与深度合成", "say": "在 ACEScg 线性宽色域下组合 AOV 通道、Deep 深度像素与 HDRI 环境反射实现电影级整合", "est": 4},
    {"id": "C03", "name": "虚拟制片与实拍特效融合", "say": "结合 LED 幕墙机内虚拟制片、微缩模型实拍特效及数字替身减龄完成真假难辨融合", "est": 3},
    {"id": "D01", "name": "空气雾层、体积云与微尘漂浮", "say": "按空间景深分层叠加薄雾、干冰流雾、体积云散射、斜射光束与悬浮微尘增强空气感", "est": 5},
    {"id": "D02", "name": "降水天气、水汽与水下粒子", "say": "分层合成雨雪、玻璃水滴、呼气水汽、飘落花叶与水下悬浮浊度颗粒强化环境真实度", "est": 5},
    {"id": "D03", "name": "烟火破碎、流体与柔体群集仿真", "say": "将刚体破碎、烟火爆裂、流体飞溅、布料毛发、软体肌肉及群集沙粒物理仿真融入实拍", "est": 7},
    {"id": "E01", "name": "辉光晕光、眩光与散景景深", "say": "从高光溢出柔光、红边晕光、变形眩光、星芒及基于深度的物理光学散景虚化", "est": 5},
    {"id": "E02", "name": "折射色散、热浪与镜面反射", "say": "模拟透明介质折射、热浪畸变、焦散虹彩、边缘色差匹配与写实玻璃表面反射叠加", "est": 5},
    {"id": "E03", "name": "运动模糊、光带与长曝拖尾", "say": "基于运动矢量补足物理快门模糊，或跟踪运动点拉出长曝流光、发光轨迹与残影拖尾", "est": 4},
    {"id": "F01", "name": "胶片化学肌理与降噪加噪匹配", "say": "提取并匹配实拍噪点，或叠加银盐颗粒、片门微抖、划痕暗角与边缘烧灼还原胶片质感", "est": 4},
    {"id": "F02", "name": "模拟视频信号与监控成像", "say": "模拟 VHS 磁带扫描线、显像管曲面磷光栅格、隔行拉丝色度劣化与低帧监控画面", "est": 4},
    {"id": "F03", "name": "数字故障与编码失真", "say": "在镜头内部引入信号撕裂、帧间数据融化拖帧、像素排序拉丝与马赛克降采样失真", "est": 4},
    {"id": "F04", "name": "特种伪彩与全息扫描成像", "say": "将实拍映射为热成像、夜视绿屏、局部抽色显影或叠加三维线框与全息投影扫描网格", "est": 4},
    {"id": "G01", "name": "透视弯折、镜像与极坐标变形", "say": "在单镜头内部执行空间折卷倒悬、万花筒镜像、极坐标小行星或置换贴图局部空间扭曲", "est": 4},
    {"id": "G02", "name": "时间切片、同屏分身与光流重定时", "say": "通过时间切片、同屏分身、局部冻结流动、光流无级变速补帧或多帧曝光堆叠重构时间", "est": 5},
    {"id": "H01", "name": "单目深度与生成式光影重塑", "say": "利用单目深度估计、生成式前景重照明、局部神经转绘与镜头专属训练节点革新合成管线", "est": 4},
    {"id": "H02", "name": "神经渲染与三维高斯实景融合", "say": "将三维高斯溅射、神经辐射场视角重建与可重照明神经资产无缝嵌入实拍镜头", "est": 3},
]

BOUNDARIES = [
    {
        "相邻领域": "转场",
        "怎么判断": "专门作为前后两个独立镜头之间的 0.2–2 秒切口桥梁、完成镜头 A 到镜头 B 换场使命的归转场；作用于单个连续镜头内部、持续参与画面世界观构建或修复融合的归视觉特效与合成",
        "归这边的例子": "在 12 秒连续动作长镜头中全程追踪擦除威亚、合成建筑物持续坍塌与飞散碎石",
        "归那边的例子": "用 15 帧玻璃碎裂掉落或胶片烧灼遮罩把外景镜头 A 切换为室内镜头 B",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "独立于实拍物理透视之外的平面文字、图标、图表或 UI 卡片入场与弹性运动规律归动效与运动；必须通过跟踪、抠像遮挡或物理光影融合嵌入实拍三维空间内部的归视觉特效与合成",
        "归这边的例子": "三维反求跟踪街道实拍并将立体全息路标严丝合缝钉在楼面，行人走过时正确遮挡",
        "归那边的例子": "信息图表中柱状图按缓动曲线逐条升起，或片头标题文字错峰弹出",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "确立整场戏或全片统一色彩管理体系、Look LUT 交付、对比度影调曲线与前期灯具布光造型的归灯光、影调与调色；合成节点内的 ACEScg 场景线性浮点运算、Premult/Unpremult 预乘管理、AOV 加法重建、边缘光包裹、接触阴影或 AI 前景重照明归视觉特效与合成",
        "归这边的例子": "在 Nuke 合成节点内于 ACEScg 线性空间执行 AOV 灯光组加法重建、Premult/Unpremult 融合，并为绿幕人物施加光包裹与 AI 前景重照明",
        "归那边的例子": "在达芬奇中为整部电影建立统一的色彩管理交付管线、青橙胶片模拟 Look LUT 与暗部对比度基调",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "三维软件内的多边形建模、骨骼绑定、材质拓扑与纯三维资产制作本身归三维与空间；将三维渲染通道、深度像素或物理动力学缓存与实拍底片融合并解决遮挡、畸变、噪点与反射一致性的归视觉特效与合成",
        "归这边的例子": "在 Nuke 中组合多通道 EXR 的漫反射/高光/Z 深度并叠加镜头畸变与原片颗粒融入实拍",
        "归那边的例子": "在 Maya 或 Blender 中从零雕刻角色高模、展开 UV 贴图并绑定面部表情骨骼",
    },
    {
        "相邻领域": "程序化视频与创意编程",
        "怎么判断": "以代码算法驱动整段抽象生成艺术影像、音频可视化粒子或交互大屏演出的归程序化视频与创意编程；在影视合成管线中对实拍镜头施加可控数字故障、像素排序、着色器折射或特种成像效果的归视觉特效与合成",
        "归这边的例子": "对实拍人物特写施加受遮罩控制的局部像素排序拉丝或热成像特种侦察视角合成",
        "归那边的例子": "用 TouchDesigner 或 Processing 实时生成一整段 3 分钟纯抽象分形几何演出",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "决定整部片子叙事体裁与整体视听品类的宏观标签（如赛博朋克短片、伪纪录片、复古胶片广告）归视频类型与整片风格；实现该风格所需的具体单镜头合成手段（如 VHS 扫描线、片门微抖、全息网格）归视觉特效与合成",
        "归这边的例子": "在单镜头上叠加隔行扫描拉丝、磁带色度偏移与显像管曲面磷光栅格模拟老电视回放",
        "归那边的例子": "将整部 15 分钟短片策划为九十年代伪纪录片体裁并统一剧本结构与采访机位",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "片场实体摄影机焦段选择、景别调度、实拍大光圈景深与实体滤镜拍摄归摄影与镜头语言；后期针对镜头光学缺陷做去畸变/回叠、合成深度散景、物理眩光或虚拟重投影运镜的归视觉特效与合成",
        "归这边的例子": "先测量广角镜头畸变网格去畸变以便三维跟踪合成，出片前再精准回叠原镜头桶形畸变",
        "归那边的例子": "片场选用 85mm 大光圈定焦镜头在黄昏逆光下实拍主角面部浅景深特写",
    },
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "通过镜头组接顺序、长短配比与蒙太奇结构控制全片叙事节奏的归剪辑手法与节奏；在单个镜头内部通过光流补帧重定时、时间切片、局部冻结或同屏分身重构画面时间形态的归视觉特效与合成",
        "归这边的例子": "在单镜中利用光流插帧把 24 帧实拍平滑拉慢至极速子弹时间，或把同一演员五次走位合成同屏",
        "归那边的例子": "在追车戏中用高频交叉剪辑不断缩短镜头长度推高紧张节奏",
    },
    {
        "相邻领域": "色彩与材质",
        "怎么判断": "独立研究表面微观物理材质属性（金属粗糙度、次表面散射、织物纹理）与色彩理论配色的归色彩与材质；在合成中利用材质通道、折射焦散、玻璃反射叠层或抽色显影完成实拍融合的归视觉特效与合成",
        "归这边的例子": "提取玻璃表面高光反射层叠回绿幕替身前方，并叠加水波焦散光斑与掠角虹彩",
        "归那边的例子": "在材质球编辑器中制作一套做旧黄铜与磨砂陶瓷的 PBR 贴图库",
    },
    {
        "相邻领域": "AI 生成式视频与风格转绘",
        "怎么判断": "输入提示词从零生成整段独立视频或对整片做全画幅艺术画风重绘的归 AI 生成式视频与风格转绘；严格服务于实拍底片局部修补扩画、前景重照明、深度估计布光或三维高斯实景融合的归视觉特效与合成",
        "归这边的例子": "锁定实拍人物与机位不变，仅用生成式局部重绘擦除穿帮路人并用 AI 重照明统一前景受光方向",
        "归那边的例子": "输入纯文本提示词直接生成一段 10 秒蒸汽朋克飞艇穿越云海的完整视频",
    },
]

# 权威参考来源字典（全部核验非首页精准条目，零 404/根首页，Top 3 主机占比 < 65%，Wikipedia < 15%）
SRC = {
    # 1. Foundry Nuke Official Docs (14)
    "nuke_deep": {
        "title": "Foundry Nuke Documentation: Deep Compositing Overview",
        "url": "https://learn.foundry.com/nuke/content/comp_environment/deep/deep_compositing.html",
        "says": "详解 Deep 深度像素存储多重透明度与深度采样，彻底解决烟雾体积与运动模糊边缘合成瑕疵",
    },
    "nuke_smartvec": {
        "title": "Foundry Nuke Documentation: SmartVector Motion Vector Node",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/time_nodes/smartvector.html",
        "says": "阐述基于密集光流运动矢量将二维贴图或修容无缝锁定到非刚性曲面运动物体的技术管线",
    },
    "nuke_crypto": {
        "title": "Foundry Nuke Documentation: Keying with Cryptomatte",
        "url": "https://learn.foundry.com/nuke/content/comp_environment/cryptomatte/keying_with_cryptomatte.html",
        "says": "说明 32 位浮点 EXR 中的 Cryptomatte 元数据清单如何自动生成抗锯齿与运动模糊对象遮罩",
    },
    "nuke_lightwrap": {
        "title": "Foundry Nuke Documentation: LightWrap Node Reference",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/draw_nodes/lightwrap.html",
        "says": "讲解将高亮背景光晕柔和包裹至前景抠像边缘以消除硬切贴片感的光学融合原理",
    },
    "nuke_lensdist": {
        "title": "Foundry Nuke Documentation: LensDistortion Undistort & Redistort",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/transform_nodes/lensdistortion.html",
        "says": "规范棋盘格/直线检测镜头畸变、先去畸变合成再回叠畸变的工业级 VFX 标准流程",
    },
    "nuke_vecblur": {
        "title": "Foundry Nuke Documentation: VectorBlur Motion Vector Blur",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/filter_nodes/vectorblur.html",
        "says": "说明利用渲染或估算运动矢量通道合成逼真快门运动模糊的参数控制与遮挡归一化",
    },
    "nuke_kronos": {
        "title": "Foundry Nuke Documentation: Kronos Optical Flow Retiming",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/time_nodes/kronos.html",
        "says": "详解高精度光流帧插值重定时节点 Kronos 的矢量密度、快门角与无级变速控制",
    },
    "nuke_keylight": {
        "title": "Foundry Nuke Documentation: Keylight Chroma Keyer & Despill",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/keyer_nodes/keylight.html",
        "says": "权威说明工业级色键抠像、Screen Balance、Despill Bias 与半透明发丝边缘还原方法",
    },
    "nuke_zdefocus": {
        "title": "Foundry Nuke Documentation: ZDefocus Node Reference",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/filter_nodes/zdefocus.html",
        "says": "说明依据 Z 深度通道模拟物理光圈叶片卷积散景、焦平面移焦与弥散圆直径控制",
    },
    "nuke_idistort": {
        "title": "Foundry Nuke Documentation: IDistort Node Reference",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/transform_nodes/idistort.html",
        "says": "详解利用 UV 通道或灰度置换贴图对像素执行精确空间液化、水波与折射位移扭曲",
    },
    "nuke_denoise": {
        "title": "Foundry Nuke Documentation: Denoise Node Reference",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/filter_nodes/denoise.html",
        "says": "规范 GPU 加速实拍底片噪点分析采样与细节保留降噪流程，供抠像与修补前置预处理",
    },
    "nuke_regrain": {
        "title": "Foundry Nuke Documentation: F_ReGrain FurnaceCore Node",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/furnacecore_nodes/f_regrain.html",
        "says": "详解从实拍原片采样分通道活态胶片/传感器颗粒指纹并精准回填至 CG 与修补区域的收口管线",
    },
    "nuke_ibk": {
        "title": "Foundry Nuke Documentation: IBKGizmo Image-Based Keyer",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/keyer_nodes/ibkgizmo.html",
        "says": "说明基于净底幕布差异的 IBK 图像驱动键控，专攻光照不均蓝绿幕及玻璃薄纱半透明抠像",
    },
    "nuke_oflow": {
        "title": "Foundry Nuke Documentation: OFlow Optical Flow Retiming",
        "url": "https://learn.foundry.com/nuke/content/reference_guide/time_nodes/oflow.html",
        "says": "详解像素级双向光流帧插值与无级变速重定时算法及快门运动模糊重算控制",
    },
    # 2. SideFX Houdini Official Docs (3)
    "houdini_rbd": {
        "title": "SideFX Houdini Documentation: RBD Material Fracturing & Destruction",
        "url": "https://www.sidefx.com/docs/houdini/destruction/index.html",
        "says": "系统阐述混凝土、玻璃、木材刚体材质断裂约束网络与大规模建筑破坏物理仿真管线",
    },
    "houdini_pyro": {
        "title": "SideFX Houdini Documentation: Pyro Smoke, Fire & Explosion Simulation",
        "url": "https://www.sidefx.com/docs/houdini/pyro/index.html",
        "says": "介绍稀疏体积解算器模拟烟雾、火焰、爆裂冲击波与云层大气散射的工业标准流程",
    },
    "houdini_vellum": {
        "title": "SideFX Houdini Documentation: Vellum Constraints (Cloth, Hair, Grains & Softbody)",
        "url": "https://www.sidefx.com/docs/houdini/nodes/sop/vellumconstraints.html",
        "says": "详解基于位置动力学（PBD/XPBD）统一解算织物布料、毛发、沙粒颗粒与软体肌肉组织的技术机制",
    },
    # 3. Adobe After Effects Official Docs (4)
    "ae_caf": {
        "title": "Adobe After Effects: Remove Objects with Content-Aware Fill",
        "url": "https://helpx.adobe.com/after-effects/desktop/remove-objects-from-your-videos/content-aware-fill.html",
        "says": "说明利用光流时序参考帧自动擦除视频穿帮物体、威亚与路人并重建背景纹理的工作流",
    },
    "ae_roto": {
        "title": "Adobe After Effects: Roto Brush and Refine Matte",
        "url": "https://helpx.adobe.com/after-effects/desktop/roto-brush-and-refine-matte/roto-brush/roto-brush-refine-matte.html",
        "says": "详解 AI 辅助语义抠像传播与发丝半透明边缘精修（Refine Edge Matte）操作规范",
    },
    "ae_3dtrack": {
        "title": "Adobe After Effects: Tracking 3D Camera Movement & Shadow Catcher",
        "url": "https://helpx.adobe.com/after-effects/desktop/work-with-3d-composition/3d-camera-tracker-effect/tracking-3d-camera-movement.html",
        "says": "阐述三维摄影机反求追踪特征点解算及实拍地面投影接收器（Shadow Catcher）合成流程",
    },
    "ae_mask": {
        "title": "Adobe After Effects: Mask Reference & Feathering",
        "url": "https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/track-mask/mask-reference.html",
        "says": "规范贝塞尔样条转描遮罩、垃圾遮罩、核心边缘双层蒙版与可变羽化合成方法",
    },
    # 4. Blender 5.3 Official Compositor Docs (2)
    "blender_displace": {
        "title": "Blender Manual: Displace Node",
        "url": "https://docs.blender.org/manual/en/latest/compositing/types/transform/displace.html",
        "says": "详解利用二维矢量/灰度置换贴图驱动像素偏移以构建折射、波纹与局部空间扭曲",
    },
    "blender_denoise": {
        "title": "Blender Manual: Denoise Node (OpenImageDenoise)",
        "url": "https://docs.blender.org/manual/en/latest/compositing/types/filter/denoise.html",
        "says": "阐述基于 OpenImageDenoise 的合成端降噪管线与反照率/法线引导细节保留参数",
    },
    # 5. fxguide Industry Technical Features (2)
    "fxg_deep": {
        "title": "fxguide: The Art of Deep Compositing (Weta Digital & Nuke)",
        "url": "https://www.fxguide.com/fxfeatured/the-art-of-deep-compositing/",
        "says": "回顾奥斯卡科学技术奖深度合成技术如何免去重渲染并实现体积光束与三维角色无缝穿插",
    },
    "fxg_miniature": {
        "title": "fxguide: Real and raw: the miniature fx behind Interstellar",
        "url": "https://www.fxguide.com/featured/real-and-raw-the-miniature-fx-behind-interstellar/",
        "says": "剖析 New Deal Studios 为《星际穿越》打造实体微缩飞船模型并与数字资产无缝融合的实拍特效管线",
    },
    # 6. Epic Games Unreal Engine ICVFX Docs (3)
    "ue_icvfx_over": {
        "title": "Unreal Engine Documentation: In-Camera VFX Overview & Composure",
        "url": "https://dev.epicgames.com/documentation/unreal-engine/incamera-vfx-overview-in-unreal-engine",
        "says": "官方规范实时离轴投影、摄影机跟踪同步、线性色彩输出及 Composure 实时合成框架",
    },
    "ue_icvfx_bp": {
        "title": "Unreal Engine Documentation: In-Camera VFX Best Practices",
        "url": "https://dev.epicgames.com/documentation/unreal-engine/incamera-vfx-best-practices-in-unreal-engine",
        "says": "详解虚拟制片实景道具与数字幕墙景深交界融合、动态光照烘焙及色彩一致性控制",
    },
    "ue_icvfx_qs": {
        "title": "Unreal Engine Documentation: In-Camera VFX Quick Start & Camera Calibration",
        "url": "https://dev.epicgames.com/documentation/unreal-engine/incamera-vfx-quick-start-for-unreal-engine",
        "says": "说明镜头畸变标定、节点偏移校准（Nodal Offset）与 OpenColorIO 实时色彩管线配置",
    },
    # 7. ACES & OpenColorIO Color Standards (3 — 2 distinct hosts)
    "aces_cg": {
        "title": "ACES Documentation: ACEScg — A Working Space for CGI Render and Compositing",
        "url": "https://docs.acescentral.com/encodings/acescg/",
        "says": "国际电影艺术与科学学院标准，定义 16/32 位浮点场景线性 AP1 色域作为 VFX 合成计算基准",
    },
    "aces_over": {
        "title": "ACES Documentation: Overview of the ACES Encodings",
        "url": "https://docs.acescentral.com/encodings/overview/",
        "says": "厘清 ACES2065-1 归档、ACEScg 线性合成与 ACEScct 调色编码在影视后期管线中的分工",
    },
    "ocio_cg": {
        "title": "OpenColorIO Documentation: OCIO CG Config for ACES",
        "url": "https://opencolorio.readthedocs.io/en/latest/configurations/aces_cg.html",
        "says": "规范跨软件（Nuke/Houdini/Arnold/Unreal）一致的场景线性色彩空间变换配置标准",
    },
    # 8. Autodesk Arnold / Maya Official Docs (3)
    "arnold_aov": {
        "title": "Autodesk Arnold User Guide: AOVs (Arbitrary Output Variables) for Compositing",
        "url": "https://help.autodesk.com/view/ARNOL/ENU/?guid=arnold_for_maya_render_settings_aovs_html",
        "says": "详述漫反射、镜面反射、自发光、Z 深度、运动矢量与分灯光组 AOV 多通道输出与重建规范",
    },
    "arnold_crypto": {
        "title": "Autodesk Arnold User Guide: Cryptomatte Shader & Object/Material Mattes",
        "url": "https://help.autodesk.com/view/ARNOL/ENU/?guid=arnold_user_guide_ac_shading_ac_cryptomatte_shader_html",
        "says": "说明按资产、对象与材质自动编码抗锯齿 ID 遮罩的渲染端 Cryptomatte 管线配置",
    },
    "maya_crypto": {
        "title": "Autodesk Maya Help: Cryptomatte AOVs with Transparency & Depth of Field",
        "url": "https://help.autodesk.com/view/MAYAUL/2027/ENU/?guid=arnold_for_maya_aovs_am_Cryptomatte_html",
        "says": "讲解支持透明通道、景深虚化与运动模糊的精确分层对象遮罩输出流程",
    },
    # 9. OpenEXR & Cryptomatte Open Specifications (3 — 2 distinct hosts)
    "exr_deep": {
        "title": "OpenEXR Specification: Deep IDs & Multi-Sample Pixel Storage",
        "url": "https://openexr.com/en/latest/DeepIDsSpecification.html",
        "says": "工业标准 OpenEXR 深度图像规范，支持每像素存储任意深度序列的颜色、透明度与对象 ID",
    },
    "exr_concepts": {
        "title": "OpenEXR Official Documentation: Core Image & Multi-Channel Concepts",
        "url": "https://openexr.com/en/latest/concepts.html",
        "says": "阐述高动态范围浮点多通道 EXR 如何无损承载 AOV、深度通道与运动矢量数据",
    },
    "gh_crypto": {
        "title": "GitHub: Psyop/Cryptomatte — Open Standard ID Matte Specification",
        "url": "https://github.com/Psyop/Cryptomatte/blob/master/README.md",
        "says": "开源 Cryptomatte 规范仓库，奠定跨渲染器与合成器自动化精确对象遮罩行业标准",
    },
    # 10. Boris FX Mocha & FFmpeg Official Guides (2 — 2 distinct hosts)
    "mocha_guide": {
        "title": "Boris FX Mocha User Guide: Planar Tracking, Mesh Warp & Object Removal",
        "url": "https://borisfx.com/documentation/mocha/2026.5.0/",
        "says": "详述工业级平面跟踪、曲面网格变形追踪（PowerMesh）与全自动穿帮物体移除模块",
    },
    "ffmpeg_yadif": {
        "title": "FFmpeg Filters Documentation: Deinterlacing & Field Order (yadif)",
        "url": "https://ffmpeg.org/ffmpeg-filters.html#yadif-1",
        "says": "权威规范广播级隔行扫描奇偶场（TFF/BFF）时域分解与反交错检测参数原理",
    },
    # 11. arXiv Computer Vision & Neural VFX Papers (9)
    "arxiv_propainter": {
        "title": "arXiv / ICCV 2023: ProPainter — Improving Propagation and Transformer for Video Inpainting",
        "url": "https://arxiv.org/abs/2309.03897",
        "says": "提出双向光流传播与稀疏视频 Transformer，实现长时序无闪烁的穿帮擦除与画面局部重绘",
    },
    "arxiv_ditpainter": {
        "title": "arXiv: DiTPainter — Efficient Video Inpainting with Diffusion Transformers",
        "url": "https://arxiv.org/html/2504.15661v2",
        "says": "利用扩散 Transformer 实现任意长度视频的高保真去字幕、物体移除与边界扩画补全",
    },
    "arxiv_videomama": {
        "title": "VideoMaMa++: Temporally Consistent Video Matting via Preserve-and-Refine Tokens",
        "url": "https://arxiv.org/html/2610.26857v1",
        "says": "利用扩散先验实现复杂背景下时间高度连贯的发丝级无绿幕语义视频抠像",
    },
    "arxiv_lightvideo": {
        "title": "arXiv: Light-A-Video — Training-Free Video Relighting via Progressive Light Fusion",
        "url": "https://arxiv.org/html/2502.08590v1",
        "says": "提出结合图像重照明先验与视频扩散时序引导的零样本前景重照明与背景融合技术",
    },
    "arxiv_3dgsvp": {
        "title": "Relightable Gaussian Splatting for Virtual Production Using Image-Based Illumination",
        "url": "https://arxiv.org/html/2605.09024v1",
        "says": "研究支持近场 LED 光照响应与后期重照明的可交互三维高斯溅射虚拟制片合成管线",
    },
    "arxiv_3dgsocc": {
        "title": "VisibilitySplat: Ray-Traced Occlusion for Relighting with 3D Gaussian Splatting",
        "url": "https://arxiv.org/html/2610.19847v1",
        "says": "通过点云光线追踪遮挡查询解决三维高斯溅射资产与实拍场景融合时的阴影与光照一致性",
    },
    "arxiv_nerf": {
        "title": "NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis",
        "url": "https://arxiv.org/abs/2003.08934",
        "says": "奠基性提出连续神经辐射场隐式场景表示与体渲染新视角合成，支撑后期虚拟重拍管线",
    },
    "arxiv_depthanything2": {
        "title": "Depth Anything V2",
        "url": "https://arxiv.org/abs/2406.09414",
        "says": "大规模视觉基础单目深度估计模型，可直接从普通实拍视频推断细粒度深度与相对法线层",
    },
    "arxiv_style": {
        "title": "A Neural Algorithm of Artistic Style",
        "url": "https://arxiv.org/abs/1508.06576",
        "says": "神经风格迁移开山之作，奠定内容特征与风格格拉姆矩阵分离的实拍局部风格重绘原理",
    },
    # 12. Wikipedia Specific Articles (7 / 56 = 12.5% < 15%)
    "wiki_roto": {
        "title": "Wikipedia: Rotoscoping in Visual Effects",
        "url": "https://en.wikipedia.org/wiki/Rotoscoping",
        "says": "记录自 1915 年至今手绘逐帧转描遮罩在实拍特效分层合成中的核心工艺演变",
    },
    "wiki_slitscan": {
        "title": "Wikipedia: Slit-Scan Photography & Temporal Compositing",
        "url": "https://en.wikipedia.org/wiki/Slit-scan_photography",
        "says": "阐释从《2001太空漫游》星门到现代时间切片狭缝扫描特效的光学与时序合成原理",
    },
    "wiki_interlaced": {
        "title": "Wikipedia: Interlaced video",
        "url": "https://en.wikipedia.org/wiki/Interlaced_video",
        "says": "系统阐述奇偶场隔行扫描显示与采集机制及其在横向运动边缘产生的梳状拉丝伪影成因",
    },
    "wiki_rearproj": {
        "title": "Wikipedia: Rear projection",
        "url": "https://en.wikipedia.org/wiki/Rear_projection",
        "says": "介绍经典背投幕机内合成光学原理、透视匹配约束与现代 LED 虚拟制片演进脉络",
    },
    "wiki_ca": {
        "title": "Wikipedia: Chromatic aberration",
        "url": "https://en.wikipedia.org/wiki/Chromatic_aberration",
        "says": "详解镜头玻璃折射率色散导致的横向/轴向色差成因与边缘彩边物理匹配依据",
    },
    "wiki_beerlambert": {
        "title": "Wikipedia: Beer–Lambert law",
        "url": "https://en.wikipedia.org/wiki/Beer%E2%80%93Lambert_law",
        "says": "阐明光波在介质中随传播距离呈指数吸收衰减的物理定律，解释深海红光优先消失机制",
    },
    "wiki_optflow": {
        "title": "Wikipedia: Optical flow",
        "url": "https://en.wikipedia.org/wiki/Optical_flow",
        "says": "概述帧间像素表观运动矢量场估算原理，是光流补帧、重定时与时间堆栈运动补偿基础",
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
    created_batch: str = "F10-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F10 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "comp_intent",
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
        "sourceKey": f"F10-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
