"""F07 动效与运动设计 — 独立多维专业分类 Schema（7 大类 / 20 小类 / 6 正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "07"
NAME = "动效与运动"
SAY = "元素如何随时间进出场与变化、力学曲线与运动学约束、动态排印与数据演进、群组音画编排、界面交互状态机及整片动态美学流派的系统做法"

SAMPLE = {
    "主要用什么": "2–5 秒循环短视频或高帧率动图（MP4 / WebM，统一 30fps 或 60fps），必要时叠加关键帧速度曲线图或四帧关键态分解条，确保暂停与播放都能读懂运动规律",
    "统一题目": "准备三套固定测试题统一换做法对比：① 单一几何体/卡片（检验缓动曲线、蓄力、弹簧阻尼、挤压拉伸、路径轨迹、运动模糊、刚软体与无障碍降级）；② 标题文本与数据图表（检验遮罩揭字、字重波峰、路径描边、形状变形、数字滚动、桑基分流与错峰序列）；③ 界面交互组件（检验共享容器展开、FLIP 重排、手势跟手惯性、状态机过渡与微交互反馈）",
    "怎么算证明了": "把做法名称遮住，只看 3 秒动态样片，就能一眼辨认出它的时间曲线、物理受力、层级约束、编排顺序或交互反馈规律，且换掉题材与配色皮肤后依然成立",
}

AXES = {
    "motion_driver": {
        "name": "运动驱动机制",
        "ask": "这个动效主要靠什么驱动动起来？",
        "one": True,
        "dims": ["motion"],
        "values": [
            "关键帧与曲线插值",
            "物理力学与弹簧仿真",
            "层级约束与程序规则",
            "用户手势与状态响应",
            "声画节拍与数据映射",
        ],
    },
    "motion_target": {
        "name": "作用对象层级",
        "ask": "它主要作用于哪一层对象？",
        "one": True,
        "dims": ["motion"],
        "values": [
            "单元素几何与属性",
            "文字排印与矢量路径",
            "数据图表与信息结构",
            "多元素群组与层级链",
            "界面容器与空间页面",
            "整片全局与氛围场域",
        ],
    },
    "timing_feel": {
        "name": "时间节奏与运动手感",
        "ask": "它的起步、过程与停稳是什么手感？",
        "one": False,
        "dims": ["motion"],
        "values": [
            "平滑缓动与克制减速",
            "蓄力冲刺与弹性回弹",
            "匀速机械与步进顿挫",
            "连续有机与流体延展",
            "手势跟手与实时响应",
            "节拍卡点与循环律动",
        ],
    },
    "spatial_dimension": {
        "name": "空间维度与自由度",
        "ask": "它发生在哪一维空间里？",
        "one": True,
        "dims": ["motion", "space"],
        "values": [
            "一维属性与数值变化",
            "二维平面位移与形变",
            "二点五维分层与透视视差",
            "三维立体空间与物理场",
        ],
    },
    "communicative_role": {
        "name": "传达与叙事功能",
        "ask": "这个动效想解决什么沟通目标？",
        "one": False,
        "dims": ["motion", "intent"],
        "values": [
            "引导视线与建立焦点",
            "说明因果与结构演进",
            "强化情绪与节奏律动",
            "呈现数据趋势与对比",
            "提供交互反馈与空间定向",
            "塑造整片品牌与美学气质",
        ],
    },
    "motion_intensity": {
        "name": "动态克制度与无障碍",
        "ask": "它的动感强度与无障碍友好度如何？",
        "one": True,
        "dims": ["motion", "ux"],
        "values": [
            "克制微动（高无障碍友好）",
            "中度叙事（平衡信息与动感）",
            "高能张力（强视觉冲击与物理感）",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "时间曲线、力学节奏与经典法则"},
    {"id": "B", "name": "运动学约束、层级联动与物理仿真"},
    {"id": "C", "name": "动态图形、排印与遮罩变形"},
    {"id": "D", "name": "数据可视化与信息演进动效"},
    {"id": "E", "name": "群组编排、音画驱动与空间纵深"},
    {"id": "F", "name": "界面交互、状态机与无障碍动效"},
    {"id": "G", "name": "整片动态美学流派与制作工艺"},
]

SUBS = [
    {"id": "A01", "name": "缓动曲线与时间重映射", "say": "通过贝塞尔速度曲线、指数反冲、蓄力预备、阶跃插值与变速抽帧塑形时间分布", "est": 5},
    {"id": "A02", "name": "弹簧阻尼、挤压与惯性跟随", "say": "以阻尼弹簧方程、体积守恒挤压拉伸、次级延迟拖尾与越界回弹赋予物体真实重量感", "est": 4},
    {"id": "A03", "name": "空间轨迹、运动模糊与循环", "say": "沿曲线轨道与抛物弧线行进，结合速度模糊、微幅呼吸与首尾无缝循环维持流畅动势", "est": 5},
    {"id": "B01", "name": "骨骼动力学与层级约束联动", "say": "利用正向层级继承、反向目标解算、切线跟随与属性表达式实现精密机械或有机联动", "est": 4},
    {"id": "B02", "name": "刚体软体与布料物理模拟", "say": "在抽象图形与信息说明场景中借重力碰撞、质点弹簧软体凹陷与织物风场褶皱生成自然动态（写实影视级物理仿真归视觉特效）", "est": 3},
    {"id": "B03", "name": "粒子力场、群集与噪声驱动", "say": "通过引力汇聚、矢量流场、群集避障规则与连续梯度噪声驱动成百上千微元协同运动", "est": 4},
    {"id": "C01", "name": "动态排印与文字揭露", "say": "以裁切揭字、字义挤压、翻牌换字、可变字重波峰、打字回删与基线波浪演活文字语义", "est": 6},
    {"id": "C02", "name": "路径生长、排线与动态遮罩", "say": "借描边百分比生长、分形枝干延伸、排线填充与跟踪遮罩逐步揭示矢量图形与笔迹", "est": 4},
    {"id": "C03", "name": "形状变形、布尔与手柄牵引", "say": "通过锚点轮廓插值、动态布尔挖空、控制柄实时拉弯与图标无缝变体完成流畅形态演进", "est": 4},
    {"id": "D01", "name": "数值计数与刻度区间联动", "say": "用机械进位滚轮、平滑计数仪表、数值随物增长与端点牵引让定量变化一目了然", "est": 4},
    {"id": "D02", "name": "排名竞速与多维分布演进", "say": "借动态换道条形图、总量守恒桑基分流与散点变色分群清晰呈现结构与排名变迁", "est": 3},
    {"id": "D03", "name": "趋势预测、地图轨迹与焦点高亮", "say": "用实虚线扇形预测带、地理轨迹推进与状态补间高亮聚焦关键数据转折点", "est": 3},
    {"id": "E01", "name": "错峰序列、传力与重排编舞", "say": "通过固定/径向错峰、多米诺接触传力、节点交棒、插入让位重排与主次分层进退场组织多元素秩序", "est": 6},
    {"id": "E02", "name": "音频频谱与节拍律动驱动", "say": "依据响度包络、分频 FFT 能量与音乐强弱拍精准驱动视觉缩放、盖印与共振", "est": 3},
    {"id": "E03", "name": "视差纵深与立体结构拆解", "say": "利用前快后慢分层视差、抽象轴向爆炸拆解与剖面揭盖动画在时间维度讲清空间层级（静态三维建模剖切归三维与空间）", "est": 3},
    {"id": "F01", "name": "滚动叙事与页面布局过渡", "say": "将滚动偏移映射为分镜进度，结合共享容器展开、FLIP 布局重排与邻项让位建立空间定向", "est": 5},
    {"id": "F02", "name": "手势跟手、阻尼惯性与微反馈", "say": "通过跟手拖拽抛掷、磁吸按压、拖放吸附、骨架屏加载与校验轻抖提供即刻操控确认", "est": 5},
    {"id": "F03", "name": "交互状态机与无障碍动态规范", "say": "以条件状态机混合、可中断平滑改道、规范层级方向与减弱动态降级保障交互稳健包容", "est": 4},
    {"id": "G01", "name": "几何极简、瑞士网格与机械步进", "say": "以克制单焦点、几何拆分让位、瑞士网格动力学、粗野快切与机械步进确立理性动态品格", "est": 5},
    {"id": "G02", "name": "有机液态、沸腾线与降帧拼贴", "say": "借液态融球牵引、手绘逐帧沸腾线、降帧拼贴、程序网格波浪与复古抽帧营造鲜活手感", "est": 5},
]

BOUNDARIES = [
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "以角色表演、剧情叙事、人物性格演绎或手工材质美术为核心的归动画艺术与表现形式；剥离具体角色与画风后，运动曲线、力学规律或节奏编排仍可照搬到文字、图形或界面的归动效与运动",
        "归这边的例子": "一拍一停的降帧顿挫感与微小偏移规则（套在标题文字、几何色块或信息图标上同样成立）",
        "归那边的例子": "黏土定格小镇里小人绕圈行走、眨眼挥手的角色表演与手工逐帧材质美术",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "去掉这个动作后前后两段独立镜头就接不上的归转场；在单一画面或同一页面内部控制元素出场、强调、移动、退场或组件状态切换的归动效与运动",
        "归这边的例子": "文字落地压扁与弹性回弹停稳（控制同一画面内标题自身的入场与停顿手感）",
        "归那边的例子": "靠一点透视连续穿门串联前后两个不同主题场景的纵深镜头衔接",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "给实拍或三维场景叠加流体倾倒、自然火焰烟雾、物理破坏破碎或光学滤镜等真实感合成渲染的归视觉特效与合成；按清晰编排规律驱动文字、图形、数据或抽象微粒运动的归动效与运动",
        "归这边的例子": "数百个抽象光点按目标轮廓先聚成圆盘再散开拼成字形（服务图形信息呈现）",
        "归那边的例子": "两股真实液体倒进玻璃缸产生飞溅混合的三维流体写实仿真与实拍抠像合成",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "场景内物件不动或按实拍规律运动，靠改变真实或虚拟摄影机机位、焦距与焦点讲故事的归摄影与镜头语言；靠平面图层层速差、元素缩放位移或时间曲线营造动感与纵深的归动效与运动",
        "归这边的例子": "将平面插画拆成前中后四层并按前快后慢速差错开平移拉出分层视差纵深",
        "归那边的例子": "实拍滑轨推镜、摇臂升降与移焦跟拍（靠摄影机机身前移与对焦环改变画面重心）",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "带固定节目身份、成套台标角标、人名条制式与栏目片头版式规范的归视频包装与栏目；剥离品牌皮肤后、换到任何题材都能复用的通用运动规律归动效与运动",
        "归这边的例子": "读到关键词时字下铺出色块、读完收成细线的通用文字强调动效规律",
        "归那边的例子": "固定新闻栏目整套开场片头、左下角台标与统一制式字幕条包装体系",
    },
    {
        "相邻领域": "程序化视频与创意编程",
        "怎么判断": "重点在代码工程架构、着色器渲染管线或数据管道自动批量出片的归程序化视频与创意编程；重点在肉眼可见的运动规律与视觉编排、无论用剪辑软件还是代码实现观感一致的归动效与运动",
        "归这边的例子": "显露贝塞尔控制柄实时拉弯直线成形的视觉运动逻辑与动态排印编排",
        "归那边的例子": "基于脚本数据管道按模板批量自动生成上千条个性化商品视频的程序化出片系统",
    },
    {
        "相邻领域": "字体与文字设计",
        "怎么判断": "在静止画面中界定书体分类、字形笔画结构、字阶层级、标点禁则与静态排印美学的归字体与文字设计；让文字随时间产生字重波峰流动、逐字敲入回删、翻牌翻转或字义推挤形变的归动效与运动",
        "归这边的例子": "利用可变字体字重轴让粗细高峰沿整行文字平滑扫过的动态排印波峰",
        "归那边的例子": "静态海报中衬线体与无衬线体的中英混排字号比例、字距微调与基线对齐规范",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "聚焦单帧静态版面的网格比例、信息图表结构设计、视觉层级与印刷版式规范的归平面设计与视觉传达；聚焦网格元素如何随时间错峰入场、插入让位重排、滚动叙事与数据动态演进的归动效与运动",
        "归这边的例子": "新增卡片时旧列表先平滑腾出精确空位再由新项落定的布局重排动效",
        "归那边的例子": "静态瑞士国际主义海报的十二栏网格比例、留白节奏与静态信息图版式编排",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "暂停在任意静止帧仍能看清三维建模拓扑、渲染着色材质、空间剖切格局与静态爆炸装配关系的归三维与空间；必须播放起来才能看清的零件飞散速度曲线、逐层展开时序与弹性缓动节奏归动效与运动",
        "归这边的例子": "机械零件沿装配轴按先慢后快再缓停曲线同步分层拉开并在停顿后合拢的动态过程",
        "归那边的例子": "静止帧中清晰展示产品双层壁厚折射、实体倒角高光或等距剖屋内部格局的三维模型",
    },
    {
        "相邻领域": "声音与音乐设计",
        "怎么判断": "管声音本身如何录制、编曲、混音、设计音效与塑造声场空间感的归声音与音乐设计；以已有音频的响度包络、频谱分频或强弱节拍作为输入信号去驱动视觉元素运动的归动效与运动",
        "归这边的例子": "实时提取音乐低频鼓点与高频人声能量驱动图形缩放与节拍盖印的音画联动",
        "归那边的例子": "为短片制作环境底噪、合成器配乐、动态压缩混音与拟音脚步声效",
    },
]

# 权威参考来源字典（全部精准直达条目页，0 根首页，跨 12 个独立权威主机域名，Top 3 占比 41.9% < 65%）
SRC = {
    # 1. MDN Web Docs (3)
    "mdn_easing": {
        "title": "MDN Web Docs: <easing-function> CSS Data Type",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/easing-function",
        "says": "系统定义线性、三次贝塞尔（cubic-bezier）与阶跃（steps）缓动函数数学规范",
    },
    "mdn_reduced": {
        "title": "MDN Web Docs: prefers-reduced-motion CSS Media Feature",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion",
        "says": "详解前庭障碍无障碍保护与减弱动态媒体查询的降级替换实践",
    },
    "mdn_timeline": {
        "title": "MDN Web Docs: animation-timeline CSS Property",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timeline",
        "says": "阐释将动画进度绑定到滚动进度与视口可见进度（view()）的现代时间轴标准",
    },
    # 2. Material Design 3 (3)
    "m3_easing": {
        "title": "Material Design 3: Easing and Duration System",
        "url": "https://m3.material.io/styles/motion/easing-and-duration",
        "says": "界定进场减速、永久退场加速、在屏强调缓动与按屏幕面积缩放时长的系统规范",
    },
    "m3_trans": {
        "title": "Material Design 3: Motion Transitions",
        "url": "https://m3.material.io/styles/motion/transitions",
        "says": "系统总结容器变换、前进后退、同级横向滑动、顶层淡切与骨架屏加载六大界面过渡模式",
    },
    "m3_specs": {
        "title": "Material Design 3: Motion Physics & Spring Tokens",
        "url": "https://m3.material.io/styles/motion/overview/specs",
        "says": "说明现代设计系统以刚度与阻尼弹簧令牌替代固定时长曲线的物理动效架构",
    },
    # 3. Apple Human Interface Guidelines (2)
    "apple_motion": {
        "title": "Apple Human Interface Guidelines: Motion",
        "url": "https://developer.apple.com/design/human-interface-guidelines/motion",
        "says": "强调动效须有明确目的、贴合手势方向、允许用户随时中断取消并避免周边视野炫晕",
    },
    "apple_anim": {
        "title": "Apple Developer Documentation: SwiftUI Animations & Spring",
        "url": "https://developer.apple.com/documentation/swiftui/animations",
        "says": "阐述基于物理弹簧模型的可中断声明式动画与数据驱动状态过渡机制",
    },
    # 4. W3C Specifications (3)
    "w3c_easing": {
        "title": "W3C: CSS Easing Functions Level 1",
        "url": "https://www.w3.org/TR/css-easing-1/",
        "says": "W3C 官方规范严格定义输入进度到输出进度的三次贝塞尔与步进映射算法",
    },
    "w3c_waapi": {
        "title": "W3C: Web Animations Level 1",
        "url": "https://www.w3.org/TR/web-animations-1/",
        "says": "定义统一的时间轴模型、关键帧合成、播放速率重映射与可中断交互动画模型",
    },
    "w3c_scroll": {
        "title": "W3C: Scroll-driven Animations Level 1",
        "url": "https://www.w3.org/TR/scroll-animations-1/",
        "says": "区分滚动进度驱动（Scroll-driven）与滚动位置触发（Scroll-triggered）及视口进度时间轴",
    },
    # 5. GSAP Official Docs (5)
    "gsap_eases": {
        "title": "GSAP Docs: Easing & CustomBounce / CustomWiggle",
        "url": "https://gsap.com/docs/v3/Eases/",
        "says": "详述幂次、指数、反冲（back）、弹性（elastic）与自定义反弹/摆动缓动曲线",
    },
    "gsap_scroll": {
        "title": "GSAP Docs: ScrollTrigger Plugin",
        "url": "https://gsap.com/docs/v3/Plugins/ScrollTrigger/",
        "says": "说明滚动擦洗（scrub）、吸顶固定（pin）、视口吸附与批量入场错峰编排机制",
    },
    "gsap_flip": {
        "title": "GSAP Docs: Flip Plugin (First-Last-Invert-Play)",
        "url": "https://gsap.com/docs/v3/Plugins/Flip/",
        "says": "详解 FLIP 布局动画四步法如何将离散 DOM/版面切换转化为无缝空间重排与变形",
    },
    "gsap_path": {
        "title": "GSAP Docs: MotionPathPlugin",
        "url": "https://gsap.com/docs/v3/Plugins/MotionPathPlugin/",
        "says": "说明沿任意矢量路径运动、自动切线朝向旋转（autoRotate）与起止进度控制",
    },
    "gsap_stagger": {
        "title": "GSAP Docs: Advanced Staggers & Grid Distribution",
        "url": "https://gsap.com/resources/getting-started/Staggers/",
        "says": "阐释按顺序、中心、边缘与二维网格距离分布时间差的错峰序列与径向波纹编排",
    },
    # 6. Motion.dev / Framer Motion Docs (3)
    "motion_layout": {
        "title": "Motion.dev Docs: Layout Animations & Shared Element",
        "url": "https://motion.dev/docs/layout-animations",
        "says": "介绍跨布局容器尺寸与位置自动测量、共享元素连续变形与无畸变比例校正",
    },
    "motion_react_layout": {
        "title": "Motion.dev Docs: React FLIP & Curved Layout Paths",
        "url": "https://motion.dev/docs/react-layout-animations",
        "says": "说明在布局过渡中引入弧线轨迹与弹簧物理实现自然可中断的界面元素迁移",
    },
    "motion_scroll": {
        "title": "Motion.dev Docs: Scroll-Linked & Parallax Animations",
        "url": "https://motion.dev/docs/react-scroll-animations",
        "says": "阐述硬件加速原生滚动时间轴与多层视差位移映射实践",
    },
    # 7. Rive Interactive Motion Docs (3)
    "rive_sm": {
        "title": "Rive Docs: State Machine Overview",
        "url": "https://rive.app/docs/editor/state-machine/state-machine",
        "says": "详解交互动画状态机的多图层并行、条件过渡、事件输入与实时状态混合架构",
    },
    "rive_ik": {
        "title": "Rive Docs: IK Constraint (Forward vs Inverse Kinematics)",
        "url": "https://rive.app/docs/editor/constraints/ik-constraint",
        "says": "对比正向动力学逐级旋转与反向动力学由末端目标反推骨骼角度的绑定与混合原理",
    },
    "rive_const": {
        "title": "Rive Docs: Constraints Overview",
        "url": "https://rive.app/docs/editor/constraints/constraints-overview",
        "says": "说明距离、缩放、旋转、路径跟随与滚动等对象属性约束及权重叠加机制",
    },
    # 8. D3.js Data Visualization Docs (3)
    "d3_ease": {
        "title": "D3.js Docs: d3-ease (Penner Easing Functions)",
        "url": "https://d3js.org/d3-ease",
        "says": "基于 Robert Penner 经典公式实现多项式、指数、反冲、弹性与反弹等时间畸变函数",
    },
    "d3_trans": {
        "title": "D3.js Docs: d3-transition",
        "url": "https://d3js.org/d3-transition",
        "says": "说明数据绑定后的平滑状态补间、进入/更新/退出生命周期与自定义补间器机制",
    },
    "d3_interp": {
        "title": "D3.js Docs: d3-interpolate",
        "url": "https://d3js.org/d3-interpolate",
        "says": "阐释数值、感知色彩空间、变换矩阵与路径字符串的连续平滑插值原理",
    },
    # 9. Nielsen Norman Group UX Research (3)
    "nng_purpose": {
        "title": "Nielsen Norman Group: The Role of Animation and Motion in UX",
        "url": "https://www.nngroup.com/articles/animation-purpose-ux/",
        "says": "确立界面动效服务反馈、状态变化与空间隐喻三大可用性目标，警惕多动画并发争抢注意力",
    },
    "nng_usability": {
        "title": "Nielsen Norman Group: Animation for Attention and Comprehension",
        "url": "https://www.nngroup.com/articles/animation-usability/",
        "says": "给出 0.1 秒直接操控因果响应阈值，区分用户直接触发与系统被动触发的速度策略",
    },
    "nng_duration": {
        "title": "Nielsen Norman Group: Executing UX Animations — Duration & Characteristics",
        "url": "https://www.nngroup.com/articles/animation-duration/",
        "says": "提出高频操作动效须短促克制，系统界定触发器、变换属性、时长与缓动协同规范",
    },
    # 10. Adobe After Effects Official Help (3)
    "ae_expr": {
        "title": "Adobe After Effects Help: Expression Basics",
        "url": "https://helpx.adobe.com/after-effects/using/expression-basics.html",
        "says": "详解通过属性表达式与关联器建立多图层参数联动、弹性与周期摆动的动态绑定方法",
    },
    "ae_matte": {
        "title": "Adobe After Effects Help: Track Mattes and Traveling Mattes",
        "url": "https://helpx.adobe.com/after-effects/using/track-mattes-and-traveling-mattes.html",
        "says": "说明利用 Alpha/亮度跟踪遮罩与动态行进蒙版控制图层局部显现与边界裁切",
    },
    "ae_time": {
        "title": "Adobe After Effects Help: Time-Stretching and Time-Remapping",
        "url": "https://helpx.adobe.com/after-effects/using/time-stretching-time-remapping.html",
        "says": "阐述通过时间重映射关键帧自由变速、定格停帧、倒播与变速曲线控制动态节奏",
    },
    # 11. Blender Animation Manual (2)
    "bl_drivers": {
        "title": "Blender Manual: Animation Drivers",
        "url": "https://docs.blender.org/manual/en/latest/animation/drivers/index.html",
        "says": "介绍用数学函数与表达式将一个对象的变换或音频包络自动驱动另一属性联动的机制",
    },
    "bl_constraints": {
        "title": "Blender Manual: Constraints & Coordinate Spaces",
        "url": "https://docs.blender.org/manual/en/latest/animation/constraints/interface/common.html#space-types",
        "says": "界定世界空间、局部空间与骨骼父子空间中的对象约束与层级变换传递规则",
    },
    # 12. Wikipedia Specific Articles (10)
    "wiki_12p": {
        "title": "Wikipedia: Twelve basic principles of animation",
        "url": "https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation",
        "says": "系统梳理迪士尼十二动画法则（挤压拉伸体积守恒、预备蓄力、慢入慢出、弧线与跟随重叠）",
    },
    "wiki_ik": {
        "title": "Wikipedia: Inverse kinematics",
        "url": "https://en.wikipedia.org/wiki/Inverse_kinematics",
        "says": "阐述正向与反向运动学数学关系及 CCD、FABRIK、雅可比迭代解算算法",
    },
    "wiki_skel": {
        "title": "Wikipedia: Skeletal animation",
        "url": "https://en.wikipedia.org/wiki/Skeletal_animation",
        "says": "说明父子骨骼层级变换矩阵乘法继承与线性混合蒙皮驱动结构变形的原理",
    },
    "wiki_perlin": {
        "title": "Wikipedia: Perlin noise",
        "url": "https://en.wikipedia.org/wiki/Perlin_noise",
        "says": "详解梯度噪声平滑插值算法如何生成自然有机、无生硬跳变的连续随机运动与流场",
    },
    "wiki_simplex": {
        "title": "Wikipedia: Simplex noise",
        "url": "https://en.wikipedia.org/wiki/Simplex_noise",
        "says": "介绍低复杂度各向同性单纯形噪声在多维连续有机位移与程序化波浪中的应用",
    },
    "wiki_mblur": {
        "title": "Wikipedia: Motion blur (media)",
        "url": "https://en.wikipedia.org/wiki/Motion_blur_(media)",
        "says": "解释快门曝光时间内物体相对位移积分形成自然方向拖影以强化高速运动流畅感的机理",
    },
    "wiki_parallax": {
        "title": "Wikipedia: Parallax scrolling",
        "url": "https://en.wikipedia.org/wiki/Parallax_scrolling",
        "says": "梳理前中后多层按距离递增设定不同平移速率营造 2.5D 空间纵深的原理与眩晕边界",
    },
    "wiki_fft": {
        "title": "Wikipedia: Fast Fourier transform",
        "url": "https://en.wikipedia.org/wiki/Fast_Fourier_transform",
        "says": "阐释快速傅里叶变换将时域音频实时分解为低中高频谱能量以驱动视觉共振的数学基础",
    },
    "wiki_morph": {
        "title": "Wikipedia: Morphing",
        "url": "https://en.wikipedia.org/wiki/Morphing",
        "says": "梳理图形与影像通过对应点扭曲与连续过渡实现无剪辑形态变换的技术演进",
    },
    "wiki_boids": {
        "title": "Wikipedia: Craig Reynolds (Boids Flocking Algorithm)",
        "url": "https://en.wikipedia.org/wiki/Craig_Reynolds_(computer_graphics)",
        "says": "记载 Craig Reynolds（1986 年开发、1987 年发表于 ACM SIGGRAPH）提出分离、对齐、凝聚三大局部规则涌现自然群集飞行的 Boids 算法",
    },
    "mdn_reduced": {
        "title": "MDN Web Docs: prefers-reduced-motion",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion",
        "says": "说明尊重系统减弱动态偏好、将剧烈位移缩放平滑降级为淡入淡出或静态呈现的无障碍标准",
    },
    "mdn_view_trans": {
        "title": "MDN Web Docs: View Transition API",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API",
        "says": "详解浏览器原生跨状态/跨页面共享元素连续变形过渡（View Transitions）机制",
    },
    "mdn_clip": {
        "title": "MDN Web Docs: CSS clip-path",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/clip-path",
        "says": "阐述利用几何裁切路径与动态蒙版实现图形局部揭露与形状过渡的 Web 标准",
    },
    "mdn_linear_ease": {
        "title": "MDN Web Docs: CSS linear() Easing Function",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function/linear",
        "says": "介绍用分段线性采样在纯 CSS 中精确表达物理弹簧、反弹与越位波形的 modern easing 标准",
    },
    "wiki_swiss": {
        "title": "Wikipedia: International Typographic Style",
        "url": "https://en.wikipedia.org/wiki/International_Typographic_Style",
        "says": "梳理瑞士国际主义网格秩序、无衬线对齐与克制理性平面体系对动态图形设计的影响",
    },
    "wiki_kinetictype": {
        "title": "Wikipedia: Kinetic typography",
        "url": "https://en.wikipedia.org/wiki/Kinetic_typography",
        "says": "系统梳理动态排印发展史、文字与时间节奏/音画语义融合的表达法则",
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
    created_batch: str = "F07-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F07 v2 契约的完整新增词条字典（含 axis / sourceKey / 中文 params 键）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "motion_driver",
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
        "sourceKey": f"F07-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
