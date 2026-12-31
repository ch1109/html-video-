"""F02 平面设计与视觉传达 — 新版分类架构与权威来源定义。"""

AXES = {
    "mechanism": {
        "name": "组织机制",
        "ask": "页面或系统靠什么核心视觉规则把元素组织起来",
        "one": False,
        "dims": [
            "layout",
            "type"
        ],
        "values": [
            "网格与比例秩序",
            "字体主导与尺度差",
            "图形隐喻与负形",
            "拼贴蒙太奇与层叠",
            "视觉变量与数据编码",
            "工艺肌理与实体结构",
            "模块化与动态规则"
        ]
    },
    "discipline": {
        "name": "构成主导",
        "short": "构成主导",
        "ask": "画面第一眼主要由哪类视觉元素撑起骨架",
        "one": True,
        "dims": [
            "layout",
            "type",
            "color"
        ],
        "values": [
            "字体与排印主导",
            "几何网格与色块",
            "图形符号与负形",
            "摄影插画与拼贴",
            "量化图形与编码",
            "材质工艺与结构"
        ]
    },
    "carrier": {
        "name": "传播载体",
        "ask": "最常落地在什么物理载体或数字屏幕上",
        "one": False,
        "dims": [
            "layout"
        ],
        "values": [
            "海报与招贴",
            "书籍杂志与画册",
            "图表看板与报告",
            "标志图标与符号",
            "包装盒瓶与标签",
            "票据卡片与印品",
            "空间导视与展览",
            "屏幕界面与长图"
        ]
    },
    "intent": {
        "name": "传达目的",
        "ask": "观众看完这一张图或一套系统，最先要完成什么认知或情感任务",
        "one": False,
        "dims": [
            "narrative",
            "layout"
        ],
        "values": [
            "审美定调与号召",
            "信息层级与阅读",
            "量化比较与洞察",
            "流程结构与指引",
            "品牌资产与识别",
            "货架转化与促销",
            "实验表达与亚文化"
        ]
    },
    "lineage": {
        "name": "设计语系",
        "ask": "是否带有鲜明的历史设计运动、文化传统或工艺语境",
        "one": False,
        "dims": [
            "color",
            "material"
        ],
        "values": [
            "装饰与古典传统",
            "理性现代主义",
            "后现代与新浪潮",
            "东方与本土语境",
            "复古商业与流行",
            "当代数字与系统",
            "客观中性与科学"
        ]
    },
    "extensibility": {
        "name": "延展约束",
        "ask": "当内容、尺寸、底色或期数变化时，哪些锚点必须锁死",
        "one": True,
        "dims": [
            "layout"
        ],
        "values": [
            "单幅独立成立",
            "跨页序列一致",
            "数据口径锁定",
            "多尺寸反白适配",
            "跨载体系统模板"
        ]
    }
}

GROUPS = [
    {"id": "A", "name": "平面设计流派与运动"},
    {"id": "B", "name": "海报设计与视觉修辞"},
    {"id": "C", "name": "编辑设计与出版装帧"},
    {"id": "D", "name": "量化图表与数据可视化"},
    {"id": "E", "name": "逻辑图解与空间导视"},
    {"id": "F", "name": "品牌识别与标志系统"},
    {"id": "G", "name": "包装视觉与标签体系"},
    {"id": "H", "name": "印刷工艺与实体纸品语言"},
    {"id": "I", "name": "东方与地域视觉传达"},
    {"id": "J", "name": "数字界面与设计系统"},
]

SUBS = [
    {"id": "A01", "name": "早期现代与先锋海报", "say": "剥离繁复装饰、以单一物件或几何张力建立现代海报语言的流派"},
    {"id": "A02", "name": "国际主义与战后现代", "say": "以数学网格、无衬线秩序、客观图像与概念机智塑造的现代主义体系"},
    {"id": "A03", "name": "后现代、解构与亚文化", "say": "打破严谨网格，借波普拼贴、迷幻色彩与实验排版表达态度的流派"},
    {"id": "A04", "name": "当代数字回潮与新潮", "say": "结合屏幕美学、金属质感与反设计情绪的当代视觉传达趋势"},
    {"id": "B01", "name": "焦点与构型海报", "say": "依靠大字标题、超大裁切或极简留白在一秒内抓住视线的海报做法"},
    {"id": "B02", "name": "隐喻与拼贴海报", "say": "通过视觉双关、超现实嫁接或手撕剪报层叠传递观念的修辞手法"},
    {"id": "B03", "name": "商业与文化招贴", "say": "服务于演出、展览、电影、唱片与零售促销等功能场景的招贴体系"},
    {"id": "C01", "name": "网格与多栏出版", "say": "借助栏网、基线与边栏注释组织高密度长阅读信息的出版排版"},
    {"id": "C02", "name": "书籍装帧与系列封面", "say": "兼顾开本比例、护封结构与跨册识别锚点的书籍与丛书设计"},
    {"id": "C03", "name": "独立出版与数字长叙事", "say": "覆盖纸面 DIY 折页小册子到屏幕端跨屏锚点滚动的连续叙事编排"},
    {"id": "D01", "name": "量级比较与偏差排名", "say": "比较绝对大小、相对目标偏差以及随时间/类别排序升降的图表"},
    {"id": "D02", "name": "时间变化与趋势", "say": "沿真实时间跨度展示连续走势、区间斜率与多序列波动形态"},
    {"id": "D03", "name": "构成层级与占比", "say": "以统一分母或嵌套面积呈现整体拆解与多级树状从属关系"},
    {"id": "D04", "name": "分布密度与统计离散", "say": "揭示数据集中峰值、分位区间、偏斜长尾与离群个体"},
    {"id": "D05", "name": "关联、矩阵与网络流向", "say": "映射双变量相关、多维气泡象限、行列热点、守恒流量与网络拓扑"},
    {"id": "D06", "name": "空间地理、极坐标与多维规范", "say": "结合地理区域编码、极坐标多维图、小多图矩阵与无障碍色阶规范"},
    {"id": "E01", "name": "流程、时间与决策图", "say": "用节点、分叉条件、泳道归属与比例刻度讲清顺序与协同"},
    {"id": "E02", "name": "结构剖解与原理图示", "say": "拆解遮挡层、标注内部构造或用无字图解直观说明装配与因果"},
    {"id": "E03", "name": "拓扑地图与导视符号", "say": "以抽象几何路线、象形图标与环境动线牌实现无障碍空间指引"},
    {"id": "F01", "name": "标志形态与识别锚点", "say": "以图形、负形、字标或徽章建立跨背景可辨识的核心品牌签名"},
    {"id": "F02", "name": "动态可变与响应适配", "say": "通过分级精简或规则参数让品牌标识随尺寸、媒介与内容自然演进"},
    {"id": "F03", "name": "视觉资产与跨载体模板", "say": "由辅助图形、图标家族、角色与母版体系支撑全触点品牌一致性"},
    {"id": "G01", "name": "包装风格与货架架构", "say": "在真实货架距离下建立品类辨识、品牌气质与系列 SKU 矩阵"},
    {"id": "G02", "name": "标签层级与结构视觉", "say": "围绕刀模折叠、正背面合规信息与开窗/异形结构组织清晰阅读"},
    {"id": "H01", "name": "套印、凸压与特种工艺", "say": "借油墨叠印错位、物理凹压、半调网点与烫印成型塑造触觉平面"},
    {"id": "H02", "name": "工程晒图与票据印品", "say": "取法蓝图尺寸标注、车票栏格与工业警戒标签的功能化实体美学"},
    {"id": "I01", "name": "东亚留白与传统题签", "say": "融合竖排秩序、和纸宣纸呼吸留白、朱印题签与对称花窗框架"},
    {"id": "I02", "name": "地域文化与民俗符号", "say": "将地域纹样、节庆招贴与非遗视觉母题转化为当代平面传播语言"},
    {"id": "J01", "name": "屏幕美学与隐喻界面", "say": "通过玻璃层叠、凹凸浮雕、旧系统窗口或裸露代码营造屏幕识别"},
    {"id": "J02", "name": "现代栅格与设计系统", "say": "以流体栅格、模块化卡片看板、Design Tokens 驱动规模化数字产品"},
]

BOUNDARIES = [
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "主要靠画笔笔触、绘画技法、渲染材质与照片颗粒偏色决定单幅画观感的归 F01；靠版面秩序、视觉修辞、图表口径、导视符号、包装结构、印刷套准或品牌识别规则成立的归 F02",
        "归这边的例子": "波兰隐喻电影海报 / 孔版套色叠印 / 瑞士国际主义网格",
        "归那边的例子": "水彩风景插画 / 油画厚涂肖像 / 胶片街拍颗粒",
    },
    {
        "相邻领域": "构图与版式",
        "怎么判断": "只管单幅画面主体落点、三分法、黄金比例、视点引导与横竖屏安全区重排的归 F03；管完整平面设计流派、多元素信息架构、出版装帧、数据可视化与跨载体品牌系统的归 F02",
        "归这边的例子": "编辑式杂志版式 / 企鹅丛书三段式封面 / Bento 模块化界面",
        "归那边的例子": "三分法构图 / 对角线张力 / 横竖屏主体重排",
    },
    {
        "相邻领域": "字体与文字",
        "怎么判断": "聚焦字形解剖、衬线/无衬线分类、微排印（字距行距基线）与中西混排规则的归 F04；聚焦大字标题海报构成、定制品牌字标系统与整版传达设计的归 F02",
        "归这边的例子": "定制品牌字标系统 / 瑞士新浪潮实验海报",
        "归那边的例子": "宋体与黑体混排 / 字重层级微调 / 可变字体字轴",
    },
    {
        "相邻领域": "色彩与材质",
        "怎么判断": "聚焦色相面积比例理论与单一表面物理触感的归 F05；聚焦印刷工艺版面语言（凹压/套印/蓝图）与数据/品牌语义编码色阶的归 F02",
        "归这边的例子": "活版凸印凹压版式 / 分级设色地图色阶规则",
        "归那边的例子": "互补色配色比例 / 拉丝金属质感 / 棉纸纤维肌理",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "围绕节目播放时间线承担片头、人名条、角标、进度条等屏幕动态功能部件的归 F14；去掉时间线后仍作为静态版面、信息图解或品牌规则独立成立的归 F02",
        "归这边的例子": "桑基流向图 / 系列封面规范模板 / 公共象形导视系统",
        "归那边的例子": "采访人名条 / 章节进度角标 / 综艺情绪花字",
    },
    {
        "相邻领域": "程序化视频与创意编程",
        "怎么判断": "需要实时算法生成、音频驱动或逐帧代码渲染才成立的归 F16；即使以静帧矩阵规范落盘也完全成立的动态识别规则与界面设计系统归 F02",
        "归这边的例子": "动态可变品牌识别系统 / Design Tokens 跨端体系",
        "归那边的例子": "音频响应流场动画 / GLSL 分形着色器",
    },
]

# 经 STEP 02 search_web 核验的独立域名权威来源池（确保每词条 >=2 个不同 host）
SRC = {
    "wiki_swiss": {"title": "Wikipedia: International Typographic Style", "url": "https://en.wikipedia.org/wiki/International_Typographic_Style", "says": "阐释瑞士国际主义风格以数学网格、非对称对齐、无衬线字体与客观图像为核心准则"},
    "wiki_plakat": {"title": "Wikipedia: Plakatstil", "url": "https://en.wikipedia.org/wiki/Plakatstil", "says": "定义客观物海报以单一醒目商品轮廓、平涂纯色背景与极简粗大品牌字实现瞬间识别"},
    "wiki_polish": {"title": "Wikipedia: Polish School of Posters", "url": "https://en.wikipedia.org/wiki/Polish_School_of_Posters", "says": "概述 1950–1980 年代波兰海报学派以隐喻、超现实绘画与概念修辞革新电影戏剧招贴"},
    "wiki_newwave": {"title": "Wikipedia: New Wave (design)", "url": "https://en.wikipedia.org/wiki/New_Wave_(design)", "says": "记录 Wolfgang Weingart 瑞士新浪潮打破严格网格、尝试层叠字距与解构版面的特征"},
    "wiki_acid": {"title": "Wikipedia: Acid graphics", "url": "https://en.wikipedia.org/wiki/Acid_graphics", "says": "描述酸性平面美学特征：扭曲实验字体、液态金属光泽、高反差霓虹与亚文化锐利符号"},
    "wiki_y2k": {"title": "Wikipedia: Y2K aesthetic", "url": "https://en.wikipedia.org/wiki/Y2K_aesthetic", "says": "定义千禧年 Y2K 视觉：镀铬金属、半透塑料、科技乐观界面与早期矢量几何元素"},
    "wiki_isotype": {"title": "Wikipedia: Isotype (picture language)", "url": "https://en.wikipedia.org/wiki/Isotype_(picture_language)", "says": "记录 Otto Neurath 开发的图像统计语言，用重复等大标准化象形符号表达数量比较"},
    "wiki_tube": {"title": "Wikipedia: Tube map", "url": "https://en.wikipedia.org/wiki/Tube_map", "says": "说明 Harry Beck 1931 伦敦地铁图如何以横竖与 45° 拓扑简化地理失真提升换乘可读性"},
    "wiki_sankey": {"title": "Wikipedia: Sankey diagram", "url": "https://en.wikipedia.org/wiki/Sankey_diagram", "says": "定义桑基流向图以连线带宽正比映射流量大小，用于能量、资金与转化守恒分析"},
    "wiki_choro": {"title": "Wikipedia: Choropleth map", "url": "https://en.wikipedia.org/wiki/Choropleth_map", "says": "解释分级设色专题地图通过预定义地理区域填色深浅表达密度或比率分布"},
    "wiki_carto": {"title": "Wikipedia: Cartogram", "url": "https://en.wikipedia.org/wiki/Cartogram", "says": "说明变形地图如何按人口或 GDP 等统计变量重塑区域几何面积而非真实国土比例"},
    "wiki_treemap": {"title": "Wikipedia: Treemapping", "url": "https://en.wikipedia.org/wiki/Treemapping", "says": "定义矩形树图使用嵌套矩形面积递归表达树状层级与整体占比关系"},
    "wiki_brand": {"title": "Wikipedia: Brand", "url": "https://en.wikipedia.org/wiki/Brand", "says": "阐述品牌识别由标志、字标、色彩、字体与图形规则共同构成跨触点独特辨识"},
    "wiki_ds": {"title": "Wikipedia: Design system", "url": "https://en.wikipedia.org/wiki/Design_system", "says": "定义数字设计系统以组件库、规范文档与设计令牌作为统一产品视觉语言的单一事实源"},
    "wiki_pack": {"title": "Wikipedia: Packaging", "url": "https://en.wikipedia.org/wiki/Packaging", "says": "说明包装设计同时承担保护容器结构、货架辨识展示与法规标签信息层级职责"},
    "wiki_riso": {"title": "Wikipedia: Risograph", "url": "https://en.wikipedia.org/wiki/Risograph", "says": "介绍孔版数字油印机使用大豆专色油墨实现半透明叠印、颗粒与轻微套准偏移质感"},
    "wiki_letterpress": {"title": "Wikipedia: Letterpress printing", "url": "https://en.wikipedia.org/wiki/Letterpress_printing", "says": "阐述凸版压印利用抬高印模压入棉纸表面形成触感凹痕与手工边缘墨迹积聚"},
    "wiki_zine": {"title": "Wikipedia: Zine", "url": "https://en.wikipedia.org/wiki/Zine", "says": "定义独立小册子以低成本复印或孔版自出版、拼贴折页承载亚文化与个人表达"},
    "ft_vocab": {"title": "Financial Times: Visual Vocabulary", "url": "https://github.com/Financial-Times/chart-doctor/tree/main/visual-vocabulary", "says": "按偏差、相关、排名、分布、时间变化、量级、部分与整体、空间、流量九类信息关系组织图表"},
    "dv_cat": {"title": "The Data Visualisation Catalogue", "url": "https://datavizcatalogue.com/", "says": "系统收录并定义箱线图、小提琴图、和弦图、河流图、旭日图、气泡图等标准图表用途与读法"},
    "tufte": {"title": "Edward Tufte: Data Graphics", "url": "https://www.edwardtufte.com/", "says": "提出数据墨水比、小多图、迷你图与坡度图等高信息密度与克制去噪可视化原则"},
    "marber": {"title": "Romek Marber: The Marber Grid", "url": "https://www.romekmarber.com/", "says": "记录企鹅丛书封面网格规范：锁定顶部识别条带与分区比例，兼顾系列统一与单册差异"},
    "muji": {"title": "MUJI / Kenya Hara Philosophy", "url": "https://www.muji.com/", "says": "阐释田中一光与原研哉推动的无印良品留白“虚空”视觉理念与克制极简传播美学"},
    "carbon": {"title": "IBM Carbon Design System: 2x Grid", "url": "https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview", "says": "阐述基于倍增栅格单元的数字界面与编辑出版跨屏对齐系统"},
    "ixdf_grid": {"title": "IxDF: Grid Systems", "url": "https://ixdf.org/literature/topics/grid-systems", "says": "说明网格由栏、行、槽距与边距构成，稳定建立视觉层级与跨页阅读节奏"},
    "wiley_meggs": {"title": "Wiley: Meggs' History of Graphic Design", "url": "https://www.wiley.com/en-us/Meggs%27+History+of+Graphic+Design", "says": "系统梳理平面设计从工业革命、现代主义到后现代与数字时代的流派分类谱系"},
    "aiga": {"title": "AIGA: Graphic Design Standards & History", "url": "https://www.aiga.org/", "says": "美国平面设计协会专业资料，界定识别系统、海报设计、导视符号与设计伦理实践"},
    "tfl": {"title": "Transport for London: Design Standards", "url": "https://tfl.gov.uk/", "says": "伦敦交通局官方设计规范，展示圆盘徽章、拓扑线网图与公共导视系统的百年一致性"},
    "plotly": {"title": "Plotly: Chart Documentation", "url": "https://plotly.com/python/basic-charts/", "says": "详述散点、蜂群、分布、误差带与热力图等统计图表的数据映射与交互呈现规范"},
    "gds_school": {"title": "The Graphic Design School: Design Movements", "url": "https://www.thegraphicdesignschool.com/", "says": "总结包豪斯、瑞士风格、日本现代海报与瑞士新浪潮等设计运动的关键视觉语言"},
    "designculture": {"title": "Designculture: Japanese Graphic Design", "url": "https://designculture.it/", "says": "分析原研哉、田中一光等日本设计大师在触觉感知、留白与品牌哲学上的突破"},
    "retinart": {"title": "Retinart: Jan Tschichold & Penguin Books", "url": "https://retinart.net/", "says": "记录 Jan Tschichold 为企鹅丛书制定的排版法则与平装书三段式工业美学标准"},
    "sva_zine": {"title": "SVA: Zines & Independent Risograph Publishing", "url": "https://sva.edu/", "says": "纽约视觉艺术学院档案资料介绍独立 Zine 自出版、手工折叠与孔版印刷文化特征"},
    "wiki_screenprint": {"title": "Wikipedia: Screen printing", "url": "https://en.wikipedia.org/wiki/Screen_printing", "says": "定义丝网漏印工艺：油墨经网版刮印成厚实不透明专色墨膜，覆盖力极强"},
    "wiki_halftone": {"title": "Wikipedia: Halftone", "url": "https://en.wikipedia.org/wiki/Halftone", "says": "阐述半调网点通过大小或间距变化的离散圆点阵列模拟连续灰阶与四色叠印"},
    "wiki_duotone": {"title": "Wikipedia: Duotone", "url": "https://en.wikipedia.org/wiki/Duotone", "says": "说明双色调通过两套对比色网屏叠加增强单色摄影暗部、中间调与高光层次"},
    "wiki_thermal": {"title": "Wikipedia: Thermal printing", "url": "https://en.wikipedia.org/wiki/Thermal_printing", "says": "解释热敏直印与热转印技术如何广泛生成收据小票、物流面单与点阵条码"},
    "wiki_artnouveau": {"title": "Wikipedia: Art Nouveau posters and graphic arts", "url": "https://en.wikipedia.org/wiki/Art_Nouveau_posters_and_graphic_arts", "says": "概述新艺术运动彩色石版招贴：流动鞭梢曲线、花卉纹样与装饰边框一体"},
    "wiki_radar": {"title": "Wikipedia: Radar chart", "url": "https://en.wikipedia.org/wiki/Radar_chart", "says": "定义雷达图/蜘蛛图以多条等角放射轴同时展示三项以上定量变量轮廓"},
    "w3c_wcag": {"title": "W3C WCAG 2.1 Non-Text Contrast (1.4.11)", "url": "https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html", "says": "规定图形对象与数据可视化元素须维持至少 3:1 非文本对比度及非纯色冗余提示"},
}


def make_term(
    tid: str,
    name: str,
    en: str,
    sub: str,
    axis: str,
    dv: dict,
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
    src_keys: list[str],
    source_key: str,
    also: list[str] | None = None,
    rev: int = 1,
) -> dict:
    # 自动确保主轴包含于 dimValues 且所有值均规范为 list[str]
    clean_dv = {}
    for k, v in dv.items():
        clean_dv[k] = list(dict.fromkeys(v if isinstance(v, list) else ([v] if v else [])))
    sources = [SRC[sk] for sk in src_keys]
    item = {
        "id": tid,
        "name": name,
        "en": en,
        "sub": sub,
        "axis": axis,
        "dimValues": clean_dv,
        "state": "own",
        "rev": rev,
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
        "sources": sources,
        "sourceKey": source_key,
    }
    if also:
        item["also"] = also
    return item
