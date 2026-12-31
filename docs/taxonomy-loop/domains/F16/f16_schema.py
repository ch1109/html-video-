"""F16 程序化视频与创意编程 — 独立多维专业分类 Schema（7 大类 / 19 小类 / 6 专属正交轴 / 10 硬边界 / 41 条权威来源）。"""
from __future__ import annotations

FIELD = "16"
NAME = "程序化视频与创意编程"
SAY = "靠数学算法、程序化噪声、粒子与物理模拟、逐像素着色反馈及实时音频数据驱动，从零生成动态秩序画面的创意编程体系"

SAMPLE = {
    "主要用什么": "12–20 秒无实拍底图的代码实时生成样片＋双种子/双参数对照卡：同一算法下展示不同随机种子、核心参数（频率/粒子数/迭代步数）调节前后的动态演化差异",
    "统一题目": "准备三套标准生成测试母题检验算法可辨识度：① 几何与场演化母题（检验铺砌、细分、噪声、流场、元胞、反应扩散与黏菌网络）；② 粒子与物理交互母题（检验塑形、飘散、群集、吸引子、刚体堆叠、流体与距离场着色）；③ 音画与数据驱动母题（检验频段映射、示波、李萨如相位、体感光流、数据雕塑与数学演绎）",
    "怎么算证明了": "遮住词条名称，仅凭 12–20 秒实时演化样片与参数变化即可一眼辨认底层的生成机制、视觉涌现规律与驱动信号，而不依赖任何特定编程语言或软件界面特征",
}

AXES = {
    "visual_emergence": {
        "name": "视觉涌现",
        "ask": "观众在屏幕上直接看到的核心动态视觉秩序属于哪一类：几何秩序与离散铺砌、连续流动与有机纹理、离散群体与物理堆叠、光影曲面与像素变形、波形频谱与数据符号，还是递归自相似与轨迹闭环？",
        "one": True,
        "dims": ["procedural", "emergence"],
        "values": [
            "几何秩序与离散铺砌",
            "连续流动与有机纹理",
            "离散群体与物理堆叠",
            "光影曲面与像素变形",
            "波形频谱与数据符号",
            "递归自相似与轨迹闭环",
        ],
    },
    "algo_family": {
        "name": "算法家族",
        "ask": "底层数学或计算模型主要归属哪些算法家族：几何铺砌与空间划分、噪声场与微分方程、粒子群体与动力学、距离场与逐像素着色、频谱信号与视觉感知，还是数据映射与数学变换？",
        "one": False,
        "dims": ["procedural", "algorithm"],
        "values": [
            "几何铺砌与空间划分",
            "噪声场与微分方程",
            "粒子群体与动力学",
            "距离场与逐像素着色",
            "频谱信号与视觉感知",
            "数据映射与数学变换",
        ],
    },
    "gen_mechanism": {
        "name": "生成机制",
        "ask": "画面随帧推进的核心生成与演化机制是什么：确定性函数与几何构造、离散邻域规则迭代、连续场采样与平流、粒子受力与物理求解、逐像素并行与帧反馈，还是外部信号与数据绑定？",
        "one": True,
        "dims": ["procedural", "mechanism"],
        "values": [
            "确定性函数与几何构造",
            "离散邻域规则迭代",
            "连续场采样与平流",
            "粒子受力与物理求解",
            "逐像素并行与帧反馈",
            "外部信号与数据绑定",
        ],
    },
    "render_paradigm": {
        "name": "渲染载体",
        "ask": "成片画面主要依托哪类图形渲染管线落地：二维矢量与曲线路径、二维粒子与像素画布、逐像素片元着色管线、三维网格与实例化、光线步进与体积场，还是数据模板与无头渲染？",
        "one": True,
        "dims": ["procedural", "render"],
        "values": [
            "二维矢量与曲线路径",
            "二维粒子与像素画布",
            "逐像素片元着色管线",
            "三维网格与实例化",
            "光线步进与体积场",
            "数据模板与无头渲染",
        ],
    },
    "input_driver": {
        "name": "驱动信号",
        "ask": "决定画面实时变化的关键驱动输入有哪些：确定性数学参数、伪随机种子与噪声、实时时间累积演化、音频频段与节拍、物理受力与边界约束，还是实时数据与体感输入？",
        "one": False,
        "dims": ["procedural", "driver"],
        "values": [
            "确定性数学参数",
            "伪随机种子与噪声",
            "实时时间累积演化",
            "音频频段与节拍",
            "物理受力与边界约束",
            "实时数据与体感输入",
        ],
    },
    "output_use": {
        "name": "成片用途",
        "ask": "该程序化视觉最常用于哪类实际视频与交互场景：动态底纹与循环背景、音画同步与现场演出、科学数学与机制科普、交互装置与大屏展陈，还是数据出片与动效包装？",
        "one": False,
        "dims": ["procedural", "use"],
        "values": [
            "动态底纹与循环背景",
            "音画同步与现场演出",
            "科学数学与机制科普",
            "交互装置与大屏展陈",
            "数据出片与动效包装",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "程序化几何、细分与空间铺砌"},
    {"id": "B", "name": "噪声场、流场与有机演化"},
    {"id": "C", "name": "粒子系统、群体涌现与吸引子"},
    {"id": "D", "name": "物理力学、流体与弹性计算"},
    {"id": "E", "name": "逐像素着色、距离场与视觉反馈"},
    {"id": "F", "name": "音频、传感器与实时交互映射"},
    {"id": "G", "name": "数据驱动、数学演绎与参数出片"},
]

SUBS = [
    {"id": "A01", "name": "周期网格与空间铺砌", "say": "以规则网格、Truchet 瓦片、波函数坍缩约束与非周期准晶镶嵌构建可无缝循环的程序化几何图案", "est": 5},
    {"id": "A02", "name": "晶胞划分与几何细分", "say": "以沃罗诺伊晶胞、德劳内三角剖分、递归树细分、差分生长与空间填充曲线雕刻有机或拓扑几何结构", "est": 5},
    {"id": "A03", "name": "参数方程与自相似分形", "say": "以极坐标超公式、复平面分形缩放、迭代函数系统与傅里叶本轮嵌套描绘无限精致的数学形态", "est": 4},
    {"id": "B01", "name": "梯度噪声与标量等值场", "say": "以平滑梯度噪声、多倍频分形布朗运动、细胞晶格噪声与等高线切面生成自然起伏的标量场纹理", "est": 4},
    {"id": "B02", "name": "向量流场与无散度涡旋", "say": "以角度流场、无散度旋度场、势能偶极矢量场与泊松盘蓝噪声驱动永不枯竭的丝线与空间采样秩序", "est": 4},
    {"id": "B03", "name": "离散元胞与生物涌现纹", "say": "以元胞自动机、Gray-Scott 反应扩散、黏菌觅食网络与扩散限制凝聚呈现从极简规则涌现的生命肌理", "est": 4},
    {"id": "C01", "name": "塑形重组与飘散发射粒子", "say": "以万级点粒子完成目标轮廓汇聚塑形、风场剥离消散、浮力气泡升腾与图像像素点云化重组", "est": 4},
    {"id": "C02", "name": "堆积、路径与力场粒子", "say": "以离散落沙堆积、样条曲线牵引、弹簧阻尼拖尾与多体引力轨道控制粒子群的宏观轨迹秩序", "est": 4},
    {"id": "C03", "name": "仿生群体与混沌吸引子", "say": "以群集仿生 Boids、奇异吸引子混沌相图、自主避障智能体与进化遗传迭代涌现复杂群体行为", "est": 4},
    {"id": "D01", "name": "刚体碰撞与约束机构模拟", "say": "以刚体堆叠碰撞、重力分拣轨道、弹簧质点弹性网、多摆链条与动态断裂破碎实时求解机械力学", "est": 5},
    {"id": "D02", "name": "流体混合、软体与波动场", "say": "以双色流体混合、软体挤压、织物风吹、二维网格烟雾平流与熔球等势面模拟连续介质形变", "est": 5},
    {"id": "E01", "name": "交互着色器与干涉波场", "say": "在片元着色器中并行计算交互波场、多源水面涟漪干涉、薄膜光学彩虹与折射焦散光斑", "est": 4},
    {"id": "E02", "name": "距离场光线步进与域扭曲", "say": "以隐式有符号距离场光线步进、无限空间重复、布尔平滑融合、体积密度步进与域扭曲生成超现实光影", "est": 5},
    {"id": "E03", "name": "递归帧反馈与量化抖动", "say": "通过双缓冲 Ping-Pong 帧反馈迭代、声控伪彩热场、有序半调网点与误差扩散抖动重塑实时像素美学", "est": 4},
    {"id": "F01", "name": "频谱分层与节拍触发映射", "say": "实时解析低中高频段、瞬态包络与强弱拍事件，驱动分层图形、事件盖印、粒子山脊与时域示波", "est": 5},
    {"id": "F02", "name": "环形声纹、轨道与相位图", "say": "以环形径向频谱、节奏音符轨道、滚动声谱瀑布与立体声李萨如相位图将听觉结构可视化", "est": 4},
    {"id": "F03", "name": "摄像头光流与体感交互映射", "say": "借助稠密光流、剪影粒子化、手势骨架追踪与实时狭缝扫描让真实人体运动实时驱动生成画面", "est": 4},
    {"id": "G01", "name": "数据艺术与参数化出片", "say": "将结构化数据、实时气象地理流与可变字轴绑定至代码模板，实现沉浸数据艺术雕塑与批量参数化出片", "est": 5},
    {"id": "G02", "name": "数学演绎与拓扑网络演化", "say": "以代码渐进演绎数学公式、向量场微积分、线性空间网格变换、力导向拓扑网络与经典算法排序寻路过程", "est": 5},
]

# 10 条零内部编号泄露的领域硬边界（完整继承基线 7 条 + 新增 3 条）
BOUNDARIES = [
    {
        "相邻领域": "动效与运动",
        "怎么判断": "依靠时间轴手工关键帧、缓动曲线与设计意图编排单次界面或图形运动规律归动效与运动；依靠数学公式、噪声场、局部迭代规则或实时外部信号自动涌现动态画面，且换个种子就能产出不同结果的归程序化视频与创意编程",
        "归这边的例子": "流场丝线、群集仿生游动、反应扩散有机纹、音频频段分层映射",
        "归那边的例子": "手工关键帧弹性入场、贝塞尔缓动卡片翻转、路径描边转场",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "叠加在已有实拍镜头之上、服务于写实镜头修补、抠像合成、爆破模拟或滤镜风格化后期处理的归视觉特效与合成；无需实拍底图即可由数学算法、着色器或粒子规则从零独立生成完整视觉秩序的归程序化视频与创意编程",
        "归这边的例子": "交互着色器波场、多源交叠水面涟漪、视觉反馈迭代、浮力气泡发射破裂",
        "归那边的例子": "实拍水面反射贴屏合成、绿幕精细抠像、实拍街景叠加后期水波扭曲滤镜",
    },
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "脱离实时计算规则后仅以静态绘画流派、材质笔触或平面构图审美定义的画面风格归图片与视觉艺术风格；核心价值在于时间轴上的算法规则演化、程序化参数可控性与实时交互涌现的归程序化视频与创意编程",
        "归这边的例子": "沃罗诺伊晶胞划分、波函数坍缩约束拼图、沉浸数据雕塑与数据艺术",
        "归那边的例子": "欧普艺术静态版画、赛博朋克静态插画风格、包豪斯平面海报美学",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "侧重手工三维建模拓扑、写实物理材质贴图、场景布光渲染与镜头漫游的归三维与空间；侧重以隐式距离场函数、算法细分、物理力学求解或粒子规则程序化生成与实时驱动形态演化的归程序化视频与创意编程",
        "归这边的例子": "光线步进距离场造型、重力分拣轨道模拟、弹簧质点弹性网、熔球等势面融合成形",
        "归那边的例子": "写实工业机械三维建模、影视级写实材质贴图与物理天光渲染",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "声音信号本身的作曲编曲、合成器音色调制、混音响度与拟音采集归音乐与声音；把音频频谱、节拍瞬态、立体声相位或波形数据实时映射为可见动态图形与视觉演化的归程序化视频与创意编程",
        "归这边的例子": "频段分层映射、环形径向频谱、立体声李萨如相位图、实时音频时域示波",
        "归那边的例子": "电子合成器音色设计、多轨混音均衡与母带压缩处理",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "服务于栏目固定视觉识别、叠加在内容之上的可复用字幕条、角标、转场包装与静态排版模板归视频包装与栏目；由底层代码逻辑、实时数据流、物理引擎或算法迭代驱动画面本体生成的归程序化视频与创意编程",
        "归这边的例子": "参数化数据驱动出片、实时数据绑定动态图表、强弱拍事件盖印",
        "归那边的例子": "固定栏目左下角人名条、频道常驻台标、常规综艺花字标题模板",
    },
    {
        "相邻领域": "字体与文字",
        "怎么判断": "字形本身的骨架设计、衬线笔形美感、字重对比与静态排版规范归字体与文字；用三角函数波、噪声场或实时声音包络程序化连续驱动可变字体字轴或像素点云字形的归程序化视频与创意编程",
        "归这边的例子": "函数与声控可变字轴、图像像素采样点云化",
        "归那边的例子": "中英文衬线字体家族选型、静态海报标题字距微调",
    },
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "对已拍素材进行镜头组接、镜长分布控制、声画错位与蒙太奇节奏编排归剪辑手法与节奏；在单帧连续演化内部由音频瞬态、算法迭代步数或物理碰撞节奏驱动画面律动的归程序化视频与创意编程",
        "归这边的例子": "强弱拍事件盖印、瞬态包络冲击波响应、节奏音符轨道",
        "归那边的例子": "卡点多镜头快剪、动作匹配剪辑、声音提前 J 切",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "决定整条片子为何种节目体裁、真实性表达契约与宏观叙事结构的归视频类型与整片风格；提供底层算法原理、程序化生成机制与实时交互视觉引擎的归程序化视频与创意编程",
        "归这边的例子": "数学公式渐进视觉演绎、力导向关系拓扑网络、沉浸数据雕塑与数据艺术",
        "归那边的例子": "宏观统计趋势年鉴片、节拍可视化音频短片、结构主义实验电影",
    },
    {
        "相邻领域": "构图与版式",
        "怎么判断": "基于人眼视觉平衡、三分法、留白比例与静态网格编排单帧画面的归构图与版式；通过泊松盘采样、沃罗诺伊划分、递归细分或力导向排斥算法自动计算空间布局的归程序化视频与创意编程",
        "归这边的例子": "泊松盘蓝噪声采样排布、沃罗诺伊晶胞划分、德劳内三角剖分网格",
        "归那边的例子": "黄金分割人像构图、杂志双栏静态网格版式设计",
    },
]

# 41 条经实时搜索核验的非首页权威参考来源，横跨 20 个独立主机域
# Top 3 主机域占比 = (4 + 3 + 3) / 41 = 24.4% (< 50%)；Wikipedia 占比 = 4 / 41 = 9.8% (<= 15%)
SRC = {
    # 1. en.wikipedia.org (4 — 9.8% <= 15%)
    "wiki_del": {
        "title": "Delaunay triangulation - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Delaunay_triangulation",
        "says": "定义德劳内三角剖分的空外接圆准则、边翻转算法及其作为沃罗诺伊图对偶结构的空间几何特性",
    },
    "wiki_err": {
        "title": "Error diffusion - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Error_diffusion",
        "says": "阐释误差扩散抖动算法如何将像素量化误差按核权重传递至相邻未处理像素，实现低色深高保真边缘细节",
    },
    "wiki_fb": {
        "title": "Video feedback - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Video_feedback",
        "says": "梳理光学与数字视频反馈回路（自指递归延迟）产生涡旋、分形模态与无限自繁殖纹样的历史与原理",
    },
    "wiki_liss": {
        "title": "Lissajous curve - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Lissajous_curve",
        "says": "阐释正交双轴简谐振动频率比与相位差在示波器平面上绘制闭合/游走李萨如相位图形的数学机制",
    },
    # 2. www.redblobgames.com (3)
    "rbg_noise": {
        "title": "Noise Functions and Map Generation - Red Blob Games",
        "url": "https://www.redblobgames.com/articles/noise/introduction.html",
        "says": "系统拆解梯度噪声、多倍频叠加、频率谱（白/粉/红/蓝噪声）及其在程序化地形与视觉纹理生成中的用法",
    },
    "rbg_voronoi": {
        "title": "Voronoi maps tutorial - Red Blob Games",
        "url": "https://www.redblobgames.com/x/2022-voronoi-maps-tutorial/",
        "says": "结合蓝噪声采样与德劳内对偶结构讲解沃罗诺伊多边形划分、边界扰动与地理生态程序化生成流程",
    },
    "rbg_points": {
        "title": "2D Point Sets - Red Blob Games",
        "url": "https://www.redblobgames.com/x/1830-jittered-grid/",
        "says": "对比抖动网格、六边形采样、蓝噪声点集与劳埃德松弛（Lloyd Relaxation）在均匀有机点排布中的差异",
    },
    # 3. paulbourke.net (3)
    "pb_frac": {
        "title": "An Introduction to Fractals - Paul Bourke",
        "url": "https://paulbourke.net/fractals/fracintro/",
        "says": "介绍曼德博复平面分形、扩散限制凝聚（DLA）、L-System 递归重写与迭代函数系统（IFS）的数学构造",
    },
    "pb_sprott": {
        "title": "Polynomial attractors - Paul Bourke",
        "url": "https://paulbourke.net/fractals/sprott/",
        "says": "基于 Sprott 二维二次映射与直方图着色技术系统展示奇异吸引子混沌相图的自动搜索与高密度渲染",
    },
    "pb_cg": {
        "title": "Fractals and Computer Graphics - Paul Bourke",
        "url": "https://paulbourke.net/papers/interface/",
        "says": "详解复杂动力学混沌系统、Peter de Jong 吸引子、DLA 枝晶与 IFS 拼贴定理在计算机图形艺术中的应用",
    },
    # 4. www.generativeart.io (3)
    "ga_physarum": {
        "title": "Physarum — An Interactive Slime-Mould Art Study | generativeart.io",
        "url": "https://www.generativeart.io/algorithms/physarum/",
        "says": "以 Jeff Jones 黏菌输运网络模型为核心，演示局部感知、转向与化学轨迹扩散如何自发涌现脉络网络",
    },
    "ga_flow": {
        "title": "Flow Field — An Interactive Generative Art Study | generativeart.io",
        "url": "https://www.generativeart.io/algorithms/flow-field/",
        "says": "展示粒子沿不可见向量流场连续推进并留下轨迹丝线的生成机制与场形变参数直觉",
    },
    "ga_diffgrow": {
        "title": "Differential Growth — An Interactive Generative Art Study",
        "url": "https://www.generativeart.io/algorithms/differential-growth/",
        "says": "解析差分生长算法如何通过节点排斥、边长分裂与弹簧约束让闭合轮廓自然褶皱并生长出珊瑚般有机形态",
    },
    # 5. mathworld.wolfram.com (3)
    "mw_ca": {
        "title": "Cellular Automaton -- from Wolfram MathWorld",
        "url": "https://mathworld.wolfram.com/CellularAutomaton.html",
        "says": "严谨定义一维初等与二维网格元胞自动机的有限状态集、邻域规则编码与离散时间步涌现行为",
    },
    "mw_super": {
        "title": "Superellipse -- from Wolfram MathWorld",
        "url": "https://mathworld.wolfram.com/Superellipse.html",
        "says": "阐述拉梅超椭圆及 Johan Gielis 极坐标超公式（Superformula）如何用少量参数统一生成自然花瓣与有机轮廓",
    },
    "mw_liss": {
        "title": "Lissajous Curve -- from Wolfram MathWorld",
        "url": "https://mathworld.wolfram.com/LissajousCurve.html",
        "says": "给出李萨如曲线的参数方程、有理频率比闭合条件及切比雪夫多项式代数性质",
    },
    # 6. www.3blue1brown.com (3)
    "b3_fseries": {
        "title": "But what is a Fourier series? From heat flow to... - 3Blue1Brown",
        "url": "https://www.3blue1brown.com/lessons/fourier-series/",
        "says": "以复平面旋转箭头（本轮嵌套）直观揭示傅里叶级数如何将任意闭合二维图形分解为同心匀速旋转向量之和",
    },
    "b3_ftrans": {
        "title": "But what is the Fourier Transform? A visual in... - 3Blue1Brown",
        "url": "https://www.3blue1brown.com/lessons/fourier-transforms/",
        "says": "通过绕圆心质心缠绕可视化直觉解释傅里叶变换如何从混合时域声波中拆解出各纯频段能量强度",
    },
    "b3_vec": {
        "title": "Vectors - 3Blue1Brown",
        "url": "https://www.3blue1brown.com/lessons/vectors/",
        "says": "以动态坐标网格线性变换视角阐释向量加法、缩放与空间基底变形的几何可视化演绎方法",
    },
    # 7. arxiv.org (3)
    "arx_gs": {
        "title": "Stable localized moving patterns in the 2-D Gray-Scott model - arXiv",
        "url": "https://arxiv.org/html/1501.01990v1",
        "says": "分析二维 Gray-Scott 反应扩散偏微分方程在进料率 F 与消亡率 k 参数空间内涌现自复制斑点、条纹与图灵纹样的规律",
    },
    "arx_rd": {
        "title": "Differentiable Programming of Reaction-Diffusion Patterns - arXiv",
        "url": "https://arxiv.org/html/2107.06862v1",
        "says": "将反应扩散离散为各向同性拉普拉斯卷积核与逐元胞更新规则，揭示其与神经/离散元胞自动机的数学统一性",
    },
    "arx_warp": {
        "title": "Vertex Shader Domain Warping with Automatic Differentiation - arXiv",
        "url": "https://arxiv.org/html/2405.07124v1",
        "says": "探讨三维空间与着色器域扭曲（Domain Warping）在有符号距离场与程序化流动纹理生成中的微分几何原理",
    },
    # 8. thebookofshaders.com (2)
    "tbs_fbm": {
        "title": "Fractal Brownian Motion - The Book of Shaders",
        "url": "https://thebookofshaders.com/13/",
        "says": "以 GLSL 片元着色器代码详解分形布朗运动（fBm）八度倍频叠加、增益衰减与嵌套域扭曲云纹生成",
    },
    "tbs_proc": {
        "title": "Procedural Textures - The Book of Shaders: Gallery",
        "url": "https://thebookofshaders.com/examples/?chapter=proceduralTexture",
        "says": "汇总基于随机函数、梯度噪声、细胞晶格（Cellular Noise）与 fBm 构建的实时程序化着色器纹理范例",
    },
    # 9. natureofcode.com (2)
    "noc_agents": {
        "title": "Chapter 5: Autonomous Agents - Nature of Code",
        "url": "https://natureofcode.com/autonomous-agents/",
        "says": "依据 Craig Reynolds 转向力模型详述自主智能体的目标追踪、抵达减速、流场跟随、避障与群集涌现原理",
    },
    "noc_examples": {
        "title": "Examples - Nature of Code",
        "url": "https://natureofcode.com/examples/",
        "says": "涵盖随机游走、力学、谐振波动、粒子系统、物理引擎约束、元胞自动机、分形递归与进化计算的完整案例谱系",
    },
    # 10. www.boristhebrave.com (2)
    "btb_wfc": {
        "title": "Wave Function Collapse tips and tricks - BorisTheBrave.Com",
        "url": "https://www.boristhebrave.com/2020/02/08/wave-function-collapse-tips-and-tricks/",
        "says": "系统解析波函数坍缩（WFC）基于局部邻接约束与最小熵启发式选择自动拼接无缝瓦片与结构图案的工程技巧",
    },
    "btb_ms": {
        "title": "Model Synthesis and Modifying in Blocks - BorisTheBrave.Com",
        "url": "https://www.boristhebrave.com/2021/10/26/model-synthesis-and-modifying-in-blocks/",
        "says": "对比模型综合与波函数坍缩在回溯求解、分块约束与大规模无缝程序化拼图生成中的核心权衡",
    },
    # 11. www.tylerxhobbs.com (2)
    "th_flow": {
        "title": "Flow Fields | Tyler Hobbs",
        "url": "https://www.tylerxhobbs.com/words/flow-fields",
        "says": "生成艺术家 Tyler Hobbs 详解角度网格分辨率、步长、曲线间距控制与非平滑量化角度对流场构图美学的影响",
    },
    "th_essays": {
        "title": "Words - Essays - Tyler Hobbs",
        "url": "https://www.tylerxhobbs.com/words/categories/essays",
        "says": "系统探讨长周期生成艺术、随机数种子管理、概率分布控制与三角形细分在算法视觉构图中的设计哲学",
    },
    # 12. jamie-wong.com (2)
    "jw_sdf": {
        "title": "Ray Marching and Signed Distance Functions - Jamie Wong",
        "url": "https://jamie-wong.com/2016/07/15/ray-marching-signed-distance-functions/",
        "says": "透彻讲解球体追踪（Sphere Tracing）、隐式有符号距离场（SDF）、梯度法线光照与构造实体几何（CSG）布尔运算",
    },
    "jw_meta": {
        "title": "Metaballs and Marching Squares - Jamie Wong",
        "url": "https://jamie-wong.com/2014/08/19/metaballs-and-marching-squares/",
        "says": "演示多圆势能叠加构成的有机熔球（Metaballs）与行进方块（Marching Squares）等值线提取原理",
    },
    # 13. developer.mozilla.org (2)
    "mdn_audio": {
        "title": "Web Audio API - MDN Web Docs - Mozilla",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API",
        "says": "详述实时音频图、AnalyserNode 时域波形与 FFT 频域分析节点及其在实时音画可视化中的标准信号管线",
    },
    "mdn_canvas": {
        "title": "Finale - Web APIs - MDN Web Docs - Mozilla",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Finale",
        "says": "梳理二维像素缓冲操作、矢量路径动画、SVG 与 WebGL 管线在实时浏览器创意图形生成中的协同分工",
    },
    # 14. www.karlsims.com (1)
    "ks_rd": {
        "title": "Reaction-Diffusion Tutorial - Karl Sims",
        "url": "https://www.karlsims.com/rd.html",
        "says": "经典交互教程，清晰推导双化学物质反应扩散方程与 3×3 拉普拉斯扩散权重如何生成斑马纹、珊瑚与迷宫",
    },
    # 15. www.cs.ubc.ca (1)
    "ubc_curl": {
        "title": "Curl-Noise for Procedural Fluid Flow - UBC Computer Science",
        "url": "https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf",
        "says": "Robert Bridson SIGGRAPH 经典论文，提出对势场噪声取旋度（Curl）以极低开销构造严格无散度流体涡旋速度场",
    },
    # 16. observablehq.com (1)
    "obs_force": {
        "title": "Force-directed graph component | D3 - Observable Notebooks",
        "url": "https://observablehq.com/@d3/force-directed-graph-component",
        "says": "展示基于电荷排斥力、弹簧边拉力与中心向心力迭代求解的关系拓扑网络实时演化与交互拖拽机制",
    },
    # 17. www.tate.org.uk (1)
    "tate_gen": {
        "title": "Generative art - Tate",
        "url": "https://www.tate.org.uk/art/art-terms/g/generative-art",
        "says": "泰特美术馆权威艺术词条，界定以预设自主规则系统与受控随机性创作的生成艺术历史渊源与核心概念",
    },
    # 18. www.moma.org (1)
    "moma_gen": {
        "title": "Generative art | MoMA",
        "url": "https://www.moma.org/collection/terms/generative-art",
        "says": "纽约现代艺术博物馆权威界定，结合当代自主模拟与大型数据雕塑展陈阐释代码生成艺术与数据艺术的融合",
    },
    # 19. www.vam.ac.uk (1)
    "va_molnar": {
        "title": "Degrees of Disruption: Vera Molnar and Generative Art - London - V&A",
        "url": "https://www.vam.ac.uk/exhibitions/degrees-of-disruption-vera-molnar-and-generative-art",
        "says": "维多利亚与阿尔伯特博物馆专题展，追溯 Vera Molnár 与 Casey Reas 以系统秩序与受控扰动开启算法艺术先河",
    },
    # 20. www.scratchapixel.com (1)
    "sp_vol": {
        "title": "Volume Rendering of a 3D Density Field - Scratchapixel",
        "url": "https://www.scratchapixel.com/lessons/3d-basic-rendering/volume-rendering-for-developers/volume-rendering-3D-density-field.html",
        "says": "解析三维程序化噪声密度场沿视线光线步进积分与散射衰减渲染体积云雾与非均匀介质的图形学原理",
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
    created_batch: str = "F16-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F16 v2 防衰减契约的完整新增词条（含中文 displayMode / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "visual_emergence",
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
        "sourceKey": f"F16-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
