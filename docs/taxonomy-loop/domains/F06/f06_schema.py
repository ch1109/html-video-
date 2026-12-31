"""F06 三维与空间设计 — 独立多维专业分类 Schema（8 大类 / 22 小类 / 6 正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "06"
NAME = "三维与空间"
SAY = "三维数字建模与拓扑、几何触觉造型、渲染与着色管线、建筑空间与微缩原型、剖切拆解、模块化场景搭建、产品可视化及片场叙事陈设的系统做法"

SAMPLE = {
    "主要用什么": "静态高清多角度或对照图（双联或三联 PNG）为主；剖屋、爆炸分解与线框透视可附矢量/灰阶轴线示意图；跨镜连戏与同景异时必须采用同机位锁定空间骨架的前后对照图",
    "统一题目": "准备三套固定题目统一换做法对比：① 工业单品/小静物（检验细分硬表面、NURBS、低多边形、体素、黏土软体、倒角、折射镜面、三渲二、白模、爆炸分解、线框与棚拍）；② 房间/建筑与微缩场景（检验等距微缩、轴测剖屋、建筑原型、模块化拼接、灰盒原型、叙事道具与同景异时）；③ 角色/有机雕塑体（检验数字雕刻、重拓扑、次表面散射、毛绒与剪影定型）",
    "怎么算证明了": "把做法名称遮住，只看同一产品、角色或空间的对照图，就能一眼认出该做法的几何轮廓、拓扑布线、渲染光照积分、空间剖切方式或陈设演变线索，且换成其他题材依然成立",
}

AXES = {
    "spatial_scale": {
        "name": "空间尺度层级",
        "ask": "这个做法主要作用于哪一类尺度？",
        "one": True,
        "dims": ["3d", "space"],
        "values": [
            "微距部件与单品",
            "单体角色与雕塑体",
            "室内房间与箱庭微缩",
            "建筑集群与关卡场景",
            "宏大地貌与跨尺度通用",
        ],
    },
    "geometry_basis": {
        "name": "形体构建基底",
        "ask": "底层是用什么构建三维形态的？",
        "one": True,
        "dims": ["3d"],
        "values": [
            "多边形与细分网格",
            "工业曲面与参数算法",
            "体素体积与点云重建",
            "有机雕塑与软体纤维",
            "实体置景与建筑构造",
            "着色管线与空间视效",
        ],
    },
    "visual_strategy": {
        "name": "核心视觉机制",
        "ask": "遮住名字后主要靠什么辨认它？",
        "one": False,
        "dims": ["3d"],
        "values": [
            "轮廓体量与拓扑布线",
            "物理光影与反射折射",
            "非写实平涂与白模检视",
            "剖切透视与装配拆解",
            "程序化与模块化复用",
            "触觉肌理与做旧包浆",
            "空间景深与透视错觉",
            "线索陈设与连戏秩序",
        ],
    },
    "projection_view": {
        "name": "投影与观察视角",
        "ask": "它通常从什么投影或机位看最清晰？",
        "one": False,
        "dims": ["3d", "space"],
        "values": [
            "标准透视人眼视角",
            "等距与正交无畸变",
            "剖面与内部穿透视角",
            "鸟瞰与沙盘俯视",
            "微距局部特写",
            "超现实与非欧几何视角",
            "多机位与跨镜对照",
        ],
    },
    "production_stage": {
        "name": "制作管线阶段",
        "ask": "它通常发生在三维制作的哪一环？",
        "one": False,
        "dims": ["3d"],
        "values": [
            "概念定型与灰盒原型",
            "资产建模与扫描重建",
            "场景搭建与美术置景",
            "着色渲染与分层输出",
            "结构展示与可视化拆解",
            "实拍连戏与场记管控",
        ],
    },
    "aesthetic_tone": {
        "name": "空间与造型气质",
        "ask": "它整体传达什么审美或工程气质？",
        "one": True,
        "dims": ["3d", "mood"],
        "values": [
            "写实工业与精工质感",
            "潮玩手作与童趣微缩",
            "二次元与艺术化风格",
            "宏大史诗与先锋奇观",
            "生活纪实与年代叙事",
            "理性中立（工程与检视）",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "数字建模、拓扑与扫描重建"},
    {"id": "B", "name": "三维几何风格与触觉造型"},
    {"id": "C", "name": "渲染管线、全局光照与着色输出"},
    {"id": "D", "name": "微缩景观、建筑空间与超现实原型"},
    {"id": "E", "name": "空间剖切、结构拆解与线框透视"},
    {"id": "F", "name": "模块化场景搭建与游戏关卡原型"},
    {"id": "G", "name": "产品工业可视化与商业空间呈现"},
    {"id": "H", "name": "场景陈设叙事、人物造型与跨镜连戏"},
]

SUBS = [
    {"id": "A01", "name": "多边形细分、曲面与贴图管线", "say": "以四边面细分曲面、NURBS 数学曲面、布尔硬切、动画重拓扑、UV 纹素密度、法线烘焙与置换细分构建可控精度的三维资产", "est": 7},
    {"id": "A02", "name": "数字雕刻、体积与程序化表皮", "say": "借动态拓扑雕塑、OpenVDB 稀疏体积、节点程序几何、参数化建筑表皮与机械细节密铺高效生成复杂形体", "est": 5},
    {"id": "A03", "name": "实景扫描与辐射场重建", "say": "通过摄影测量、激光雷达、三维高斯泼溅（3DGS）与神经辐射场（NeRF）将真实世界高保真转入数字管线", "est": 3},
    {"id": "B01", "name": "几何切面、体素与纸艺折面", "say": "用少量清晰棱面、规则立方体网格或薄片折痕构建高度风格化的简洁几何形体", "est": 4},
    {"id": "B02", "name": "手作软体、充气膨体与角色造型", "say": "保留指压痕、气压鼓胀、短绒纤维、潮玩比例、角色剪影或服装毛发解算，赋予三维形体触觉与识别度", "est": 7},
    {"id": "C01", "name": "物理路径追踪与实时全局光照", "say": "借助无偏路径追踪、实时动态全局光照、环境光遮蔽与多通道分层渲染还原真实光能传递", "est": 4},
    {"id": "C02", "name": "实体倒角、折射反射与次表面散射", "say": "依托实体倒角曲率、双层壁厚折射、镜面反射条与模型次表面透光呈现逼真工业与有机质感", "est": 5},
    {"id": "C03", "name": "程序纹理管线与非写实着色", "say": "利用节点程序化着色、卡通离散色阶三渲二、白模遮蔽检视与反面轮廓描边输出多元视觉语言", "est": 4},
    {"id": "D01", "name": "等距微缩、箱庭与浮岛沙盘", "say": "采用统一平行轴线或有限切片底座，浓缩呈现房间、生态雪景或悬空浮岛微缩世界", "est": 4},
    {"id": "D02", "name": "经典建筑空间与光影原型", "say": "构建粗野主义清水混凝土、东方庭院借景、极简光井画廊、赛博巨构与废土残垣等辨识度空间原型", "est": 5},
    {"id": "D03", "name": "错觉空间、无限镜屋与非欧几何", "say": "借多重反射镜屋、不可能阶梯、阈限无尽廊道与重力颠倒场域打破常规物理空间体验", "est": 4},
    {"id": "E01", "name": "建筑剖屋与地貌层切剖面", "say": "切开屋顶、外墙、机械腔体或地质薄片，沿统一空间坐标摊开内部格局与层次关系", "est": 4},
    {"id": "E02", "name": "爆炸分解与零件矩阵展开", "say": "将组合体零件沿装配轴线、球心放射或阶梯矩阵等距拉开，清晰说明嵌套装配逻辑", "est": 4},
    {"id": "E03", "name": "线框叠层与半透外壳透视", "say": "在同一机位叠合实体与拓扑网格线、幽灵半透壳体或网格密度检视图，直击内部与布线结构", "est": 4},
    {"id": "F01", "name": "灰盒原型与模块化套件拼接", "say": "先用灰盒体块验证尺度动线，再以网格对齐模块化套件、通用饰条与分层细节高效拼装大场景", "est": 4},
    {"id": "F02", "name": "地形生态散布与环境引导路线", "say": "结合高度场侵蚀地形、程序植被生态散布、地标视觉锚点与虚拟制片景棚构建可信宏大世界", "est": 4},
    {"id": "G01", "name": "无影棚拍与商业单品视觉呈现", "say": "借无影弯弧棚、工业正交三视图、多材质工艺组合展示与零重力静物台凸显商业产品精工感", "est": 4},
    {"id": "G02", "name": "空间尺度参照与微缩视觉模拟", "say": "通过人因比例锚点、移轴景深微缩模拟、建筑全景漫游定帧与立体展陈装置传达真实空间体量", "est": 4},
    {"id": "H01", "name": "叙事道具与生活磨损包浆", "say": "借物件摆放状态、成长递进线索、环境生活痕迹与真实使用磨损无声讲述人物故事", "est": 4},
    {"id": "H02", "name": "前景框景、分区与纵深置景", "say": "利用前景陈设、建筑门窗框景、家具功能分区与前中后三层置景拉开空间层次与关系边界", "est": 4},
    {"id": "H03", "name": "年代考据、角色造型与质地呼应", "say": "凭服装轮廓面料、有据年代器物、随身标志小物与空间材质家族统一建立可信时代与身份", "est": 4},
    {"id": "H04", "name": "跨镜连续性与同景异时演变", "say": "通过逐镜消耗量与手位连戏、场记复原档案或锁死建筑骨架换陈设实现严谨时空叙事", "est": 3},
]

BOUNDARIES = [
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "只评一张静止成品图的整体画风标签与美学流派观感（如盲盒画风、赛博插画风）或单幅静态技术插画的二维绘制风格归图片与视觉艺术风格；管三维模型如何建模拓扑、装配轴层级分离、物理渲染着色管线与空间剖屋拆解规则的归三维与空间",
        "归这边的例子": "三维爆炸分解与卡通三渲二渲染管线（在三维空间内沿装配轴等距拉开实体零件，或通过离散色阶与反面轮廓线着色输出）",
        "归那边的例子": "把一张静止成品图归入潮玩盲盒画风标签，或单论静态二维技术插画的平涂绘画风格特征",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "去掉三维建模与多视角空间旋转后，侧重二维平面信息图解的版面编排、编号引线与图文阅读层级归平面设计与视觉传达；核心在三维实体装配轴线空间分离、真实壁厚几何剖切、正交或透视建模与着色管线的归三维与空间",
        "归这边的例子": "三维爆炸分解与轴测剖屋（构建真实内外双层墙体厚度、可多角度审视的三维实体剖切与装配模型）",
        "归那边的例子": "二维平面信息图解里的结构剖解海报或纵横剖面示意图（以版面引线标注与平面图文层级说明为主）",
    },
    {
        "相邻领域": "字体与文字",
        "怎么判断": "保持二维平面字形轮廓、笔画共用、字重基线、平面气泡轮廓或二维长投影排印规范的归字体与文字；给字母做真实三维建模鼓胀、热压封口褶皱、环境光反射与物理软体气球材质渲染的归三维与空间",
        "归这边的例子": "气球字母膨体与软体充气造型（依托三维实体气压鼓胀、热压皱边与金属环境反光渲染成立）",
        "归那边的例子": "二维膨体气泡轮廓字、平面轮廓字与中英混排（仅靠平面矢量描边与字号比例在静帧版面辨认字形）",
    },
    {
        "相邻领域": "色彩与材质",
        "怎么判断": "跨实拍、平面与三维通用的配色关系、情绪色彩母题与单一材质表面光学物理基准（如拉丝金属、磨砂纸面、折射率常数定义）归色彩与材质；必须依附三维几何倒角、双层壁厚折射实体、三维着色器节点管线、法线烘焙、整品多材质工艺组合渲染或空间布景结构的归三维与空间",
        "归这边的例子": "透明树脂折射实体、次表面透光模型表现与色彩材质工艺组合可视化（依托三维几何厚度与着色渲染管线成立）",
        "归那边的例子": "拉丝金属单一表面触感规律、哑光纸张物理肌理定义或平面背景的低饱和暖灰配色方案",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "对已有实拍或底图后期施加光学折射滤镜、抠像合成，或进行流体、烟火、爆炸、破碎、粒子等动力学物理仿真的归视觉特效与合成；从零构建三维实体几何、静态拓扑线框展示、空间剖切渲染与片场实体陈设的归三维与空间",
        "归这边的例子": "透明树脂实体壁厚折射、线框透视拓扑展示与工业废土静态场景搭建",
        "归那边的例子": "在实拍视频上后期叠合棱镜滤镜、发光扫描线动态扫出线框特效，或刚体破碎爆炸与烟火流体模拟",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "实体相机或三维软件内虚拟摄影机摆在何高度、焦段景深运镜轨迹（含实拍移轴镜头焦平面虚化）以及推拉摇移环绕调度归摄影与镜头语言；被拍物体本身的三维构造、建筑缩尺模型渲染、正交剖切拆解，以及镜头前的片场实体陈设、叙事道具、服装年代与跨镜连续性管理归三维与空间",
        "归这边的例子": "轴测剖屋、微缩比例建筑模型渲染、叙事道具布置与跨镜连续性管理（切开建筑露房间格局、按真实沙盘缩尺构建三维模型，或严守连戏）",
        "归那边的例子": "虚拟或实拍摄影机沿弧线轨道环绕主体做三百六十度运镜、摇臂升降、拉焦调度或实拍移轴镜头的光学焦平面倾斜虚化",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "暂停在任意静止帧仍能看清三维形体结构、剖面层次、装配关系与渲染材质特征的归三维与空间；必须播放起来才能看清的零件飞散速度曲线、逐排升起顺序与弹性缓动节奏归动效与运动",
        "归这边的例子": "低多边形几何体与爆炸分解静止帧（截取任意一帧即可清晰读懂棱面形体或零件装配嵌套关系）",
        "归那边的例子": "方块从后往前逐排弹跳升起拼成小岛的入场缓动曲线与零件飞散加速度节奏",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "三维角色的静态形体剪影、毛绒黏土雕塑质感与卡通三渲二着色管线归三维与空间；逐帧定格制作工艺、角色挤压拉伸表演原则与动作情绪节奏归动画艺术与表现形式",
        "归这边的例子": "卡通三渲二着色、黏土手作造型与角色三维形体剪影定型（聚焦静态构造与渲染输出形态）",
        "归那边的例子": "黏土角色落地压扁、腾空拉长并伴随眨眼挥手的逐帧定格表演节奏与动作演绎",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "设计主辅光方位、光质软硬、明暗光比与后期整体调色曲线归灯光、影调与调色；搭建整套三维建筑与环境空间布景、采用全局光照路径追踪/实时光照积分引擎，或剥离纹理凭环境遮蔽检视形体转折的归三维与空间",
        "归这边的例子": "无偏路径追踪全局光照、白模环境遮蔽检视与微缩生态整景搭建",
        "归那边的例子": "在已有房间内调整主辅光冷暖光比，或在后期给实拍画面套用青橙调色曲线",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "围绕节目播放时间线叠加在视频流上的栏目识别角标、动态行程路线与时间轴数据包装归视频包装与栏目；独立于节目播报角色的三维地形层切剖面模型、建筑剖屋与实体空间展陈搭建归三维与空间",
        "归这边的例子": "层切地貌剖面、轴测剖屋与立体展陈导视空间搭建（独立三维实体空间模型呈现）",
        "归那边的例子": "随视频年份时钟推进逐步点亮新地块与轨交路网的栏目数据包装界面",
    },
]

# 权威参考来源字典（全部精准直达条目页、实测 HTTP 200、0 根首页、0 失效 404/500、跨 17 个独立主机域名 / 82 条来源，Top 3 = 64.6% < 65%）
SRC = {
    # 1. Blender Official Manual (11)
    "bl_subd": {
        "title": "Blender Manual: Subdivision Surface Modifier",
        "url": "https://docs.blender.org/manual/en/latest/modeling/modifiers/generate/subdivision_surface.html",
        "says": "详解 Catmull-Clark 细分曲面修改器的网格平滑与支撑边控制机制",
    },
    "bl_retopo": {
        "title": "Blender Manual: Retopology",
        "url": "https://docs.blender.org/manual/en/latest/modeling/meshes/retopology.html",
        "says": "说明将高模雕刻网格重建为轻量化四边面动画拓扑网的官方流程",
    },
    "bl_mod": {
        "title": "Blender Manual: Modifiers Introduction",
        "url": "https://docs.blender.org/manual/en/latest/modeling/modifiers/index.html",
        "says": "介绍非破坏性修改器栈（倒角、布尔、阵列、实体化）的建模流程",
    },
    "bl_sculpt": {
        "title": "Blender Manual: Sculpting",
        "url": "https://docs.blender.org/manual/en/latest/sculpt_paint/sculpting/index.html",
        "says": "阐述数字雕刻笔刷、动态拓扑（Dyntopo）与高密网格塑形流程",
    },
    "bl_geonodes": {
        "title": "Blender Manual: Geometry Nodes Instances",
        "url": "https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/instances.html",
        "says": "说明节点化程序几何生成与高效率实例散布原理",
    },
    "bl_capture": {
        "title": "Blender Manual: Capture Attribute Node",
        "url": "https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/attribute/capture_attribute.html",
        "says": "阐明程序化节点几何中属性传递与驱动参数化结构的方法",
    },
    "bl_uv": {
        "title": "Blender Manual: UV Editing",
        "url": "https://docs.blender.org/manual/en/latest/modeling/meshes/uv/index.html",
        "says": "详解三维网格 UV 接缝切开、展开投影与纹素比例控制",
    },
    "bl_bake": {
        "title": "Blender Manual: Cycles Render Baking",
        "url": "https://docs.blender.org/manual/en/latest/render/cycles/baking.html",
        "says": "说明高模到低模的法线、环境遮蔽、置换与材质贴图烘焙管线",
    },
    "bl_shade_flat": {
        "title": "Blender Manual: Shade Flat & Smooth",
        "url": "https://docs.blender.org/manual/en/latest/scene_layout/object/editing/shading.html",
        "says": "界定平直着色（每面恒定法线）与平滑着色法线插值的几何光学差异",
    },
    "bl_freestyle": {
        "title": "Blender Manual: Freestyle NPR Line Rendering",
        "url": "https://docs.blender.org/manual/en/latest/render/freestyle/introduction.html",
        "says": "介绍非真实感三维轮廓线、折痕线与手绘风格墨线渲染引擎",
    },
    "bl_passes": {
        "title": "Blender Manual: View Layer Render Passes",
        "url": "https://docs.blender.org/manual/en/latest/render/layers/passes.html",
        "says": "详述 Beauty、深度、法线、漫反射、高光与 Cryptomatte 多通道输出",
    },
    "bl_cycles": {
        "title": "Blender Manual: Cycles GPU Rendering",
        "url": "https://docs.blender.org/manual/en/latest/render/cycles/gpu_rendering.html",
        "says": "介绍物理路径追踪引擎 Cycles 的光线追踪计算与渲染管线",
    },
    "bl_principled": {
        "title": "Blender Manual: Principled BSDF",
        "url": "https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html",
        "says": "详述物理着色器中的金属度、粗糙度、透射与次表面散射管线参数",
    },
    "bl_cloth": {
        "title": "Blender Manual: Cloth Simulation",
        "url": "https://docs.blender.org/manual/en/latest/physics/cloth/introduction.html",
        "says": "阐述三维布料物理求解器、褶皱碰撞与静态悬垂解算方法",
    },
    # 2. Unreal Engine 5 Documentation (6)
    "ue_nanite": {
        "title": "Unreal Engine Docs: Nanite Virtualized Geometry",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-in-unreal-engine",
        "says": "介绍虚幻引擎微多边形虚拟几何体 Nanite 的像素级细节与自动 LOD 管线",
    },
    "ue_lumen": {
        "title": "Unreal Engine Docs: Lumen Global Illumination and Reflections",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-global-illumination-and-reflections-in-unreal-engine",
        "says": "详述实时动态全局光照与多次反弹反射系统 Lumen 的工作原理",
    },
    "ue_ao": {
        "title": "Unreal Engine Docs: Ambient Occlusion",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/ambient-occlusion-in-unreal-engine",
        "says": "阐述 UE5 实时管线中环境光遮蔽在接触面与角落强化体量感的作用",
    },
    "ue_rt": {
        "title": "Unreal Engine Docs: Hardware Ray Tracing",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-ray-tracing-in-unreal-engine",
        "says": "说明 UE5 硬件光线追踪全局光照、反射与环境遮蔽加速结构",
    },
    "ue_lod": {
        "title": "Unreal Engine Docs: Creating and Using LODs",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine",
        "says": "介绍多细节层次（LOD）随视距切换减面模型以优化实时帧率的方法",
    },
    "ue_blockout": {
        "title": "Unreal Engine Docs: Level Designer Quick Start",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/level-designer-quick-start-in-unreal-engine",
        "says": "说明关卡原型灰盒搭建、基础体块尺寸验证与动线测试流程",
    },
    "ue_icvfx": {
        "title": "Unreal Engine Docs: In-Camera VFX (ICVFX)",
        "url": "https://dev.epicgames.com/documentation/en-us/unreal-engine/in-camera-vfx-in-unreal-engine",
        "says": "详解虚拟制片 LED 景棚实时视锥渲染与机内实拍虚实光影融合技术",
    },
    # 3. SideFX Houdini Docs (5)
    "h_bool": {
        "title": "SideFX Houdini Docs: Boolean 2.0 SOP",
        "url": "https://www.sidefx.com/docs/houdini/nodes/sop/boolean.html",
        "says": "阐述实体布尔并交差与程序化切削在硬表面与结构剖切中的工程规范",
    },
    "h_vdb": {
        "title": "SideFX Houdini Docs: VDB Geometry Node",
        "url": "https://www.sidefx.com/docs/houdini/nodes/sop/vdb.html",
        "says": "解释稀疏体积体素（OpenVDB / Signed Distance Field）的无缝融合与雕刻机理",
    },
    "h_geom": {
        "title": "SideFX Houdini Docs: Geometry & Procedural Modeling",
        "url": "https://www.sidefx.com/docs/houdini/model/index.html",
        "says": "介绍程序化节点建模、实例复制与非破坏性生成体系",
    },
    "h_height": {
        "title": "SideFX Houdini Docs: Height Fields",
        "url": "https://www.sidefx.com/docs/houdini/model/heightfields.html",
        "says": "阐述 2.5D 高度场地形建模、水力/热力侵蚀模拟与坡度遮罩输出",
    },
    "h_cloth": {
        "title": "SideFX Houdini Docs: Vellum Simulation",
        "url": "https://www.sidefx.com/docs/houdini/vellum/index.html",
        "says": "介绍基于位置的布料、软体与毛发纤维耦合解算管线",
    },
    # 4. PBR Book 4th Ed (3，统一无 www. 主机名)
    "pbr_pt": {
        "title": "PBR Book (4th Ed.): Path Tracing",
        "url": "https://pbr-book.org/4ed/Light_Transport_I_Surface_Reflection/Path_Tracing",
        "says": "系统推导 Kajiya (1986) 渲染方程与蒙特卡洛路径追踪算法",
    },
    "pbr_refl": {
        "title": "PBR Book (4th Ed.): Reflection Models",
        "url": "https://pbr-book.org/4ed/Reflection_Models",
        "says": "界定漫反射、光泽高光、镜面与各向异性 BSDF 表面反射模型",
    },
    "pbr_vol": {
        "title": "PBR Book (4th Ed.): The Equation of Transfer",
        "url": "https://pbr-book.org/4ed/Light_Transport_II_Volume_Rendering/The_Equation_of_Transfer",
        "says": "阐释光线在半透与体介质内部的散射与传输积分方程",
    },
    # 5. LearnOpenGL (3)
    "gl_ssao": {
        "title": "LearnOpenGL: SSAO (Screen-Space Ambient Occlusion)",
        "url": "https://learnopengl.com/Advanced-Lighting/SSAO",
        "says": "详解实时渲染利用深度与法线缓冲计算屏幕空间环境遮蔽的原理",
    },
    "gl_normal": {
        "title": "LearnOpenGL: Normal Mapping",
        "url": "https://learnopengl.com/Advanced-Lighting/Normal-Mapping",
        "says": "阐明 TBN 切线空间矩阵将法线贴图转化为逐像素表面起伏光影的机制",
    },
    "gl_depth": {
        "title": "LearnOpenGL: Depth Testing & Z-Buffer",
        "url": "https://learnopengl.com/Advanced-OpenGL/Depth-testing",
        "says": "介绍深度缓冲（Z-Buffer）在渲染通道、景深与空间前后遮挡中的核心作用",
    },
    # 6. Maxon ZBrush Help (2)
    "zb_dyna": {
        "title": "Maxon ZBrush Help: DynaMesh",
        "url": "https://help.maxon.net/zbr/en-us/Content/html/user-guide/3d-modeling/modeling-basics/creating-meshes/dynamesh/dynamesh.html",
        "says": "说明数字雕刻中不受拓扑约束实时均匀重分布网格的 DynaMesh 机制",
    },
    "zb_zremesh": {
        "title": "Maxon ZBrush Help: ZRemesher",
        "url": "https://help.maxon.net/zbr/en-us/Content/html/user-guide/3d-modeling/topology/zremesher/zremesher.html",
        "says": "介绍从高面数雕刻或 CAD 模型自动生成规整四边面流向的自动重拓扑流程",
    },
    # 7. Rhino NURBS / OpenEXR / Cryptomatte / AliceVision (4)
    "rhino_nurbs": {
        "title": "Rhino 3D: What are NURBS?",
        "url": "https://www.rhino3d.com/features/nurbs/",
        "says": "官方阐述非均匀有理 B 样条数学曲线曲面在工业设计与 A 级曲面中的精确特性",
    },
    "openexr_tech": {
        "title": "OpenEXR Technical Introduction",
        "url": "https://openexr.com/en/latest/TechnicalIntroduction.html",
        "says": "阐明影视级多通道 16/32 位浮点 EXR 渲染分层（AOV）存储标准",
    },
    "psyop_crypto": {
        "title": "Cryptomatte Specification & Reference (Psyop)",
        "url": "https://github.com/Psyop/Cryptomatte",
        "says": "定义基于名称哈希与抗锯齿覆盖率的影视级自动 ID 遮罩通道标准",
    },
    "alicevision_home": {
        "title": "Meshroom Manual: Photogrammetry Pipeline Documentation",
        "url": "https://meshroom-manual.readthedocs.io/en/latest/",
        "says": "阐述开源摄影测量三维重建（SfM、稠密点云、网格化与纹理映射）文档与管线",
    },
    "mathworld_penrose": {
        "title": "Wolfram MathWorld: Penrose Stairway",
        "url": "https://mathworld.wolfram.com/PenroseStairway.html",
        "says": "从几何与投影视角严格界定彭罗斯阶梯不可能循环结构的数学模型",
    },
    "tate_surreal": {
        "title": "Tate Art Terms: Surrealism",
        "url": "https://www.tate.org.uk/art/art-terms/s/surrealism",
        "says": "定义超现实主义打破物理重力与常规逻辑的梦境空间重构艺术脉络",
    },
    "tate_brut": {
        "title": "Tate Art Terms: Brutalism",
        "url": "https://www.tate.org.uk/art/art-terms/b/brutalism",
        "says": "界定粗野主义裸露清水混凝土块体、粗犷尺度与几何体量美学",
    },
    "tate_min": {
        "title": "Tate Art Terms: Minimalism",
        "url": "https://www.tate.org.uk/art/art-terms/m/minimalism",
        "says": "阐释极简主义去除冗余装饰、聚焦纯净几何与空间光影的美学原则",
    },
    "disney_pbr": {
        "title": "Walt Disney Animation Studios: Physically Based Shading at Disney",
        "url": "https://disneyanimation.com/publications/physically-based-shading-at-disney/",
        "says": "奠定当代影视与游戏工业界通用 Principled/Metallic-Roughness PBR 材质标准",
    },
    "h_subd": {
        "title": "SideFX Houdini Docs: Subdivide SOP",
        "url": "https://www.sidefx.com/docs/houdini/nodes/sop/subdivide.html",
        "says": "详解程序化 Catmull-Clark 细分曲面算法与折痕权重控制",
    },
    "archdaily_exhibit": {
        "title": "ArchDaily: Exhibition Design Tag",
        "url": "https://www.archdaily.com/tag/exhibition-design",
        "says": "汇集全球博物馆特展、快闪展陈与立体导视空间搭建案例",
    },
    # 8. Inria / arXiv (3)
    "inria_3dgs": {
        "title": "Inria GraphDeco: 3D Gaussian Splatting Project Page",
        "url": "https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/",
        "says": "Kerbl 等人（SIGGRAPH 2023）提出各向异性三维高斯泼溅实现高质量实时辐射场渲染",
    },
    "arxiv_3dgs": {
        "title": "Kerbl et al. (2023): 3D Gaussian Splatting for Real-Time Radiance Field Rendering",
        "url": "https://arxiv.org/pdf/2308.04079",
        "says": "原始论文详述从 SfM 稀疏点云优化三维高斯椭球协方差与球谐函数实现实时新视角合成",
    },
    "arxiv_nerf": {
        "title": "Mildenhall et al. (2020): NeRF — Representing Scenes as Neural Radiance Fields",
        "url": "https://arxiv.org/abs/2003.08934",
        "says": "ECCV 2020 原始论文详述用 5D 神经隐式多层感知机与体渲染合成连续新视角",
    },
    # 9. ArchDaily (2)
    "ad_axon": {
        "title": "ArchDaily: Residential Axonometric Drawings",
        "url": "https://www.archdaily.com/912575/50-best-residential-axonometric-drawings",
        "says": "展示建筑轴测剖切与多层空间动线表达的经典建筑可视化案例",
    },
    "ad_explode": {
        "title": "ArchDaily: Exploded Axonometric Architecture",
        "url": "https://www.archdaily.com/778977/three-courtyard-house-extrastudio/567230dee58ece6db5000106-three-courtyard-house-extrastudio-exploded-axonometric",
        "says": "示范将建筑屋顶、墙体与庭院结构沿垂直轴线分层展开的建筑爆炸轴测表达",
    },
    # 10. Wikipedia Specific Articles (19，已移除可被非 Wiki 替代的冗余条目，Top 3 < 65%)
    "wiki_subd": {
        "title": "Wikipedia: Subdivision surface",
        "url": "https://en.wikipedia.org/wiki/Subdivision_surface",
        "says": "综述递归细分曲面理论及其在三维建模与动画拓扑中的应用",
    },
    "wiki_catmull": {
        "title": "Wikipedia: Catmull–Clark subdivision surface",
        "url": "https://en.wikipedia.org/wiki/Catmull%E2%80%93Clark_subdivision_surface",
        "says": "记载 Catmull 与 Clark（1978）提出的任意拓扑递归细分曲面算法与半锐折痕扩展",
    },
    "wiki_nurbs": {
        "title": "Wikipedia: Non-uniform rational B-spline (NURBS)",
        "url": "https://en.wikipedia.org/wiki/Non-uniform_rational_B-spline",
        "says": "阐述 CAD 与工业设计精确表达圆弧与自由曲面的非均匀有理 B 样条数学模型",
    },
    "wiki_uv": {
        "title": "Wikipedia: UV mapping",
        "url": "https://en.wikipedia.org/wiki/UV_mapping",
        "says": "解释将二维纹理坐标映射到三维多边形网格表面并控制拉伸与接缝的数学原理",
    },
    "wiki_disp": {
        "title": "Wikipedia: Displacement mapping",
        "url": "https://en.wikipedia.org/wiki/Displacement_mapping",
        "says": "对比法线凹凸贴图，阐明置换贴图真实沿法线偏移几何顶点改变轮廓剪影的原理",
    },
    "wiki_kitbash": {
        "title": "Wikipedia: Kitbashing",
        "url": "https://en.wikipedia.org/wiki/Kitbashing",
        "says": "介绍组合拆解现有模型部件快速构建复杂硬表面与科幻载具的拼装工艺",
    },
    "wiki_greeble": {
        "title": "Wikipedia: Greeble",
        "url": "https://en.wikipedia.org/wiki/Greeble",
        "says": "解释在大型科幻舰船与巨构表面密铺微小机械凹凸件以建立惊人尺度感的手法",
    },
    "wiki_cel": {
        "title": "Wikipedia: Cel shading",
        "url": "https://en.wikipedia.org/wiki/Cel_shading",
        "says": "说明离散色阶明暗量化、反面膨胀黑边（Inverted Hull）与边缘检测描边原理",
    },
    "wiki_npr": {
        "title": "Wikipedia: Non-photorealistic rendering",
        "url": "https://en.wikipedia.org/wiki/Non-photorealistic_rendering",
        "says": "总览超越照片写实的艺术化三维着色渲染技术（素描、水墨、卡通与技术插画）",
    },
    "wiki_pt": {
        "title": "Wikipedia: Path tracing",
        "url": "https://en.wikipedia.org/wiki/Path_tracing",
        "says": "综述蒙特卡洛路径追踪、双向路径追踪、光子映射与降噪渲染管线",
    },
    "wiki_ao": {
        "title": "Wikipedia: Ambient occlusion",
        "url": "https://en.wikipedia.org/wiki/Ambient_occlusion",
        "says": "阐述环境光遮蔽计算的几何半球采样原理与接触暗影应用",
    },
    "wiki_cyc": {
        "title": "Wikipedia: Cyclorama (theater)",
        "url": "https://en.wikipedia.org/wiki/Cyclorama_(theater)",
        "says": "介绍商业棚拍与虚拟制片中消除地平线硬折角的无影弯弧背景墙技术",
    },
    "wiki_photogram": {
        "title": "Wikipedia: Photogrammetry",
        "url": "https://en.wikipedia.org/wiki/Photogrammetry",
        "says": "阐释利用多角度实拍照片通过运动恢复结构（SfM）重建精确三维几何的方法",
    },
    "wiki_nerf": {
        "title": "Wikipedia: Neural radiance field",
        "url": "https://en.wikipedia.org/wiki/Neural_radiance_field",
        "says": "综述神经辐射场（NeRF）隐式体渲染重建三维场景的原理、演进与局限",
    },
    "wiki_sculpt": {
        "title": "Wikipedia: Digital sculpting",
        "url": "https://en.wikipedia.org/wiki/Digital_sculpting",
        "says": "概述模拟真实黏土推拉捏压、支持数百万多边形雕刻的数字塑形技术",
    },
    "wiki_param": {
        "title": "Wikipedia: Parametric design",
        "url": "https://en.wikipedia.org/wiki/Parametric_design",
        "says": "说明以算法规则与可变参数关系驱动复杂曲面建筑表皮的设计范式",
    },
    "wiki_infmirror": {
        "title": "Wikipedia: Infinity mirror",
        "url": "https://en.wikipedia.org/wiki/Infinity_mirror",
        "says": "解释利用平行镜面与半透镜多次反射制造视觉无尽纵深空间的原理",
    },
    "wiki_mega": {
        "title": "Wikipedia: Megastructure",
        "url": "https://en.wikipedia.org/wiki/Megastructure",
        "says": "定义将整座城市功能集成于巨型人工垂直架构中的科幻与先锋建筑原型",
    },
    "wiki_penrose": {
        "title": "Wikipedia: Penrose stairs",
        "url": "https://en.wikipedia.org/wiki/Penrose_stairs",
        "says": "解析利用正交/特定透视视点制造首尾无限循环的经典非欧错视阶梯空间",
    },
    "wiki_brut": {
        "title": "Wikipedia: Brutalist architecture",
        "url": "https://en.wikipedia.org/wiki/Brutalist_architecture",
        "says": "系统阐述粗野主义建筑裸露清水混凝土巨块、几何体量与历史谱系",
    },
    "wiki_garden": {
        "title": "Wikipedia: Chinese garden",
        "url": "https://en.wikipedia.org/wiki/Chinese_garden",
        "says": "梳理东方古典园林借景、框景、水院回廊与步移景异的空间营造法式",
    },
    "wiki_min": {
        "title": "Wikipedia: Minimalism",
        "url": "https://en.wikipedia.org/wiki/Minimalism",
        "says": "界定极简主义艺术与白盒空间去除冗余装饰、聚焦纯几何与光影的美学原则",
    },
    "wiki_ruin": {
        "title": "Wikipedia: Ruins",
        "url": "https://en.wikipedia.org/wiki/Ruins",
        "says": "探讨建筑废墟、结构衰败残垣与自然植被侵蚀反噬的空间视觉特征",
    },
    "wiki_liminal": {
        "title": "Wikipedia: Liminal space",
        "url": "https://en.wikipedia.org/wiki/Liminal_space",
        "says": "界定空无一人的过渡廊道、重复空间与抽离时间停滞感的阈限空间美学",
    },
    "wiki_surreal": {
        "title": "Wikipedia: Surrealism",
        "url": "https://en.wikipedia.org/wiki/Surrealism",
        "says": "阐述超现实主义打破物理重力与常规逻辑的梦境空间重构艺术脉络",
    },
    "wiki_lod": {
        "title": "Wikipedia: Level of detail (computer graphics)",
        "url": "https://en.wikipedia.org/wiki/Level_of_detail_(computer_graphics)",
        "says": "详解实时图形管线中按摄影机距离动态切换多级网格复杂度的原理",
    },
    "wiki_height": {
        "title": "Wikipedia: Heightmap",
        "url": "https://en.wikipedia.org/wiki/Heightmap",
        "says": "阐明二维灰度高度场 z=f(x,y) 地形表达及其无法直接表示悬崖内凹（Overhangs）的局限",
    },
    "wiki_ortho": {
        "title": "Wikipedia: Orthographic projection",
        "url": "https://en.wikipedia.org/wiki/Orthographic_projection",
        "says": "定义工程与工业设计中消除透视畸变的平行正交多视图投影规范",
    },
    "wiki_wayfind": {
        "title": "Wikipedia: Wayfinding",
        "url": "https://en.wikipedia.org/wiki/Wayfinding",
        "says": "系统阐述建筑与环境空间中利用地标锚点、视线走廊与导视元素引导动线的原则",
    },
    "wiki_archviz": {
        "title": "Wikipedia: Architectural illustration",
        "url": "https://en.wikipedia.org/wiki/Architectural_illustration",
        "says": "总览建筑表现定帧、室内漫游可视化与两点透视摄影级表达手法",
    },
    "wiki_exhibit": {
        "title": "Wikipedia: Exhibit design",
        "url": "https://en.wikipedia.org/wiki/Exhibit_design",
        "says": "梳理博物馆特展、展陈构筑物、互动装置与立体导视空间的综合设计方法",
    },
    "wiki_archmodel": {
        "title": "Wikipedia: Architectural model",
        "url": "https://en.wikipedia.org/wiki/Architectural_model",
        "says": "界定建筑提案中按固定比例缩尺制作木模、亚克力与石膏建筑微缩模型的工艺",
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
    knobs: list[dict],
    prompt: str,
    display_mode: str,
    example_note: str,
    related: list[str],
    source_keys: list[str],
    created_batch: str,
    also: list[str] | None = None,
) -> dict:
    """构建符合 F06 v2 契约的完整新增词条字典（必含 axis 与中文键 params）。"""
    # 统一将 knobs（兼容中文/英文键）规范为 look_atlas 白名单导出的 params
    norm_params: list[dict] = []
    for k in knobs:
        if "名称" in k:
            norm_params.append({"名称": k["名称"], "范围": k["范围"], "调了会怎样": k["调了会怎样"]})
        else:
            norm_params.append({"名称": k["name"], "范围": k["range"], "调了会怎样": k["effect"]})
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "axis": "spatial_scale",
        "state": "own",
        "sub": sub,
        "dimValues": dv,
        "say": say,
        "signs": signs,
        "near": near,
        "aliases": aliases,
        "plain": plain,
        "when": when,
        "avoid": avoid,
        "pairs": pairs,
        "params": norm_params,
        "prompt": prompt,
        "displayMode": display_mode,
        "related": related,
        "sources": [SRC[k] for k in source_keys],
        "sourceKey": f"F06-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
