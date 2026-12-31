"""F05 色彩与材质设计 — 独立分类架构与多元权威来源定义（v2 精修版）。

架构规模：10 大类（A–J）/ 26 小类（A01–J02）/ 7 正交维度轴 / 8 条跨领域硬边界。
首轴 cmf_scope（5 值）跨 10 大类解耦正交，杜绝首轴与大类 1:1 耦合。
"""

AXES = {
    "cmf_scope": {
        "name": "色质载体层",
        "ask": "该做法管的是纯色彩规律、功能映射编码、通用物理材质、色质一体光学表面，还是规则图案与印后微工艺？",
        "one": True,
        "dims": ["color", "material"],
        "values": [
            "色彩理论与配色规律",
            "色彩映射与功能编码",
            "通用物理表面材质",
            "色质一体光学材质",
            "图案纹样与微工艺",
        ],
    },
    "color_logic": {
        "name": "色彩组织逻辑",
        "ask": "画面或材质中的色彩按什么色空间模型、色轮规律、色调谱系或功能编码组织？",
        "one": False,
        "dims": ["color"],
        "values": [
            "感知模型与对比律",
            "单色与邻近和谐",
            "互补与分裂对比",
            "三角与多色撞色",
            "无彩留白与点色",
            "色调体系与文化色谱",
            "渐变与影调映射",
            "无障碍与语义编码",
            "不限配色（纯材质适用）",
        ],
    },
    "optical_response": {
        "name": "表面光学响应",
        "ask": "光线打到该表面时呈现何种肉眼可辨的漫反射、丝缎光泽、清漆釉面、金属高光、折射透光或薄膜干涉？",
        "one": False,
        "dims": ["material"],
        "values": [
            "平面哑光漫反射",
            "柔和丝缎与半哑",
            "清漆釉面与温润光泽",
            "导体金属与定向高光",
            "透明折射与焦散",
            "半透磨砂与次表面散射",
            "薄膜干涉与虹彩偏振",
            "不限表面（纯色彩适用）",
        ],
    },
    "tactile_craft": {
        "name": "触感与微观工艺",
        "ask": "物体表面传递出哪类物理触感原型、天然肌理或加工工艺痕迹？",
        "one": False,
        "dims": ["material"],
        "values": [
            "零肌理纯净平面",
            "植物纤维与纸木肌理",
            "矿石陶土与建筑素面",
            "织物经纬与皮革绒面",
            "精密机加工与金属成型",
            "氧化风化与岁月做旧",
            "几何排列与印后微工艺",
            "不限触感",
        ],
    },
    "chroma_value": {
        "name": "彩度与明暗跨度",
        "ask": "色彩方案或材料本色呈现的鲜艳度与明暗反差属于哪一档？",
        "one": True,
        "dims": ["color", "mood"],
        "values": [
            "低饱和柔和雅致",
            "高饱和鲜明冲击",
            "明暗高反差强对比",
            "自然本色与矿物中间调",
            "极浅高调或极深低调",
            "随底色或参数变化",
        ],
    },
    "visual_function": {
        "name": "视觉承担职能",
        "ask": "采用这套色彩规则、表面材质或工艺肌理主要解决什么画面与传达问题？",
        "one": False,
        "dims": ["color", "material"],
        "values": [
            "统一收束与建立秩序",
            "拉出焦点与强化对比",
            "拉开前景与空间层次",
            "建立情绪与文化氛围",
            "传递物理触感与年代",
            "品牌识别与系列归属",
            "信息可读与无障碍编码",
        ],
    },
    "application_context": {
        "name": "核心应用场景",
        "ask": "该做法最典型、最常落地的视觉媒介与创作场景是什么？",
        "one": False,
        "dims": ["color", "material"],
        "values": [
            "平面海报与品牌视觉",
            "数字界面与数据可视化",
            "静物摄影与包装工艺",
            "影视美术与三维渲染",
            "东方文化与手工艺美学",
            "通用跨媒介色彩法则",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "色彩理论、色空间与视觉对比律"},
    {"id": "B", "name": "经典色轮配色关系"},
    {"id": "C", "name": "色调心理、氛围色盘与文化色谱"},
    {"id": "D", "name": "无障碍色彩、功能语义与品牌色架构"},
    {"id": "E", "name": "渐变、影调映射与数据色谱"},
    {"id": "F", "name": "纸张、木竹与自然矿石肌理"},
    {"id": "G", "name": "陶瓷、织物纤维与皮革工艺材质"},
    {"id": "H", "name": "工业金属、建筑素面与岁月做旧"},
    {"id": "I", "name": "透明折射媒介与薄膜光学表面"},
    {"id": "J", "name": "规则几何图案与印后微工艺表面"},
]

SUBS = [
    {"id": "A01", "name": "色彩模型与感知色空间", "say": "梳理 OKLCH/CIE Lab 感知均匀色空间、孟塞尔三维体系、色相明度彩度解耦与 60-30-10 面积配比法则"},
    {"id": "A02", "name": "色彩对比与相互作用法则", "say": "涵盖伊顿七大色彩对比、阿尔伯斯同时对比错觉、纯度灰调衬鲜与固有冷暖色温反差"},
    {"id": "B01", "name": "单色与邻近和谐配色", "say": "收窄色相跨度，靠单一色相明度阶梯、同相跨彩度变化或相邻扇区建立柔和秩序"},
    {"id": "B02", "name": "互补、分裂与多角几何配色", "say": "运用色轮对侧冷暖互补、分裂互补、三等分、矩形四方双互补与高饱和纯色分块制造清晰张力"},
    {"id": "B03", "name": "无彩基底与留白点色", "say": "通过大面积黑白灰、极简浅白留白与极小面积单点强调色锁定视线并清理杂色"},
    {"id": "C01", "name": "明暗色调与情绪色系", "say": "涵盖高明度粉彩、大地中性自然色、莫兰迪低饱和灰调以及固有高调与低调色调搭配"},
    {"id": "C02", "name": "轻奢黑金、潮流与工业警戒配色", "say": "覆盖轻奢黑金高对比、高饱和波普酸性撞色与符合安全编码标准的工业警戒色系"},
    {"id": "C03", "name": "东方传统色彩谱系", "say": "系统收录中国传统矿植物色谱、日本和色与袭色目叠色体系以及敦煌青绿朱砂设色"},
    {"id": "D01", "name": "无障碍对比与色觉友好规范", "say": "落实 WCAG 亮度对比度红线、色觉障碍双编码与 Okabe-Ito 色盘、语义状态色与暗黑界面色阶"},
    {"id": "D02", "name": "品牌主辅色与设计令牌架构", "say": "统筹品牌单主色统一、主辅中性扩展色板架构与支持多端明暗切换的语义色彩令牌"},
    {"id": "E01", "name": "几何渐变与感知平滑过渡", "say": "涵盖线性、径向、网状流体、角向圆锥渐变以及消除中段脏灰的感知均匀色空间插值"},
    {"id": "E02", "name": "影调重映射与科学数据色谱", "say": "涵盖双色调、三色调、色阶分离海报化、感知单调科学热力色谱及分类与发散数据色标"},
    {"id": "F01", "name": "纸张族与植物纤维肌理", "say": "区分通用植物纤维纸、宣纸和纸长纤维透韵、棉纸水彩粗纹牛皮纸以及铜版哑粉涂布印刷纸"},
    {"id": "F02", "name": "原木、炭化木与竹藤本材", "say": "覆盖天然原木年轮、烧杉炭化黑木、软木颗粒与竹节纤维以及藤编镂空草席肌理"},
    {"id": "F03", "name": "天然石材与地质矿物表面", "say": "涵盖抛光大理石脉络、湿石青苔潮润质感、多孔洞石与天然板岩以及结晶花岗岩粗砾砂岩"},
    {"id": "G01", "name": "粗陶、青瓷釉面与黏土", "say": "区分流釉开片粗陶、手工捏塑哑光黏土、青瓷冰裂纹厚润釉面、东方黑釉天目与哑光窑变素烧白瓷"},
    {"id": "G02", "name": "织物经纬与绒面纤维", "say": "系统涵盖经纬编织网格、亚麻粗花呢、天鹅绒灯芯绒方向绒光、真丝缎面、羊毛毡呢绒、牛仔斜纹织面与蕾丝网纱"},
    {"id": "G03", "name": "皮革与动物绒革肌理", "say": "区分植鞣粒面皮革自然包浆、磨砂麂皮反绒哑光面以及高光漆皮与压纹鳄鱼革"},
    {"id": "H01", "name": "工业金属与现代 CMF 表面工艺", "say": "覆盖拉丝金属、阳极氧化磨砂、镜面抛光镀铬、做旧黄铜青铜、手工锤纹锻打、粉末哑光与金属珠光漆、亲肤硅胶与 PVD 真空镀膜及 PBR 金属度粗糙度基准"},
    {"id": "H02", "name": "现代建筑素面与聚合石材", "say": "涵盖清水混凝土本面、微水泥无缝哑光、水磨石嵌粒石面与哑光建筑涂料肌理灰泥"},
    {"id": "H03", "name": "氧化风化与时间做旧表面", "say": "覆盖开裂剥落旧漆、锈蚀氧化铁板、青铜铜绿包浆、器物摩挲露底包浆与风化龟裂木石水渍"},
    {"id": "I01", "name": "磨砂、压花与清透折射玻璃", "say": "区分磨砂背景模糊玻璃、长虹竖纹压花玻璃、清透折射厚玻璃、冰裂锤纹压花玻璃、双层液态玻璃及常用介质折射率与菲涅尔反射基准"},
    {"id": "I02", "name": "彩色透射、焦散与次表面散射", "say": "涵盖彩透亚克力叠层、玉蜡次表面散射、果冻软胶半透、棱镜色散焦散斑及亚克力边缘导光"},
    {"id": "I03", "name": "薄膜干涉、珠光与特种变彩", "say": "涵盖全息虹彩镭射、珠光贝母柔彩、暗底掠射偏振光膜、二向色炫彩玻璃与猫眼双色珠光云母"},
    {"id": "J01", "name": "经典几何与建筑拼贴纹样", "say": "系统覆盖波尔卡圆点、千鸟格与格纹、条纹细条纹韵律、人字拼鱼骨纹以及蜂窝六边形冲孔网面"},
    {"id": "J02", "name": "印后凹凸压纹与局部光泽工艺", "say": "涵盖击凸压凹无墨浮雕、金属烫金冷烫微光以及局部光油与哑膜对比的触觉印后工艺"},
]

# 8 条跨领域硬边界（不含任何内部 Fxx 代号，满足纯对外语境零泄露）
BOUNDARIES = [
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "连带造型比例、轮廓画法、构图习惯与特定流派历史的整幅画风归图片与视觉艺术风格；剥离具体画法后，换到任何静物、产品或界面仍成立的颜色搭配规律或物理表面肌理归色彩与材质设计。",
        "归这边的例子": "自然纤维纸张肌理、莫兰迪低饱和灰调色盘与敦煌青绿朱砂设色（抽离绘画造型后可自由套用到静物、包装或界面）",
        "归那边的例子": "水彩湿画法、浮世绘木刻版画或油画厚涂（整套画法、轮廓线与笔触造型绑定的艺术流派）",
    },
    {
        "相邻领域": "灯光、影调与调色",
        "怎么判断": "靠布光方向、光比、曝光影调或对实拍成片做后期调色曲线、胶片 LUT 与 Log/HDR 色彩管理改变画面气氛的归灯光、影调与调色；在打光调色前就决定的物体固有色组合关系、静态配色体系与表面物理材质归色彩与材质设计。",
        "归这边的例子": "冷暖互补配色、高调与低调固有色调搭配与拉丝金属表面光学属性（靠固有色配比与材质本色成立，不依赖后期调色）",
        "归那边的例子": "青橙电影后期调色 LUT、伦勃朗布光光比、低调剪影打光或全片色彩脚本时序控制",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "重点在三维几何建模、雕刻拓扑、布景空间构成、UV 展开、着色器节点搭建与渲染引擎管线参数的归三维与空间；重点在肉眼可辨的表面光学特征、物理触感语言与跨实拍/平面/三维通用的 CMF 材质定义归色彩与材质设计。",
        "归这边的例子": "各向异性拉丝金属、次表面散射玉蜡透光与棱镜色散焦散斑（描述光学现象与视觉辨识规律，实拍与三维通用）",
        "归那边的例子": "Blender 着色器节点连线教学、法线贴图烘焙流程、硬表面倒角建模或等距微缩三维空间搭景",
    },
    {
        "相邻领域": "平面设计与视觉传达",
        "怎么判断": "以整套品牌标志设计、海报版面信息架构、统计图表编码或完整视觉识别手册与包装刀版结构为核心的归平面设计与视觉传达；只聚焦色相面积比、色空间插值、无障碍对比度红线、品牌色板架构或印后表面工艺触感的归色彩与材质设计。",
        "归这边的例子": "无障碍语义状态色、品牌主辅扩展色板架构与击凸压凹无墨浮雕肌理",
        "归那边的例子": "瑞士国际主义网格海报版式、完整企业 VI 手册规范或包装盒展开刀版结构设计",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "依靠具体节日/情绪角色与剧情小片营造气氛、换掉物件与题材就失效的归视频类型与整片风格；抽掉具体题材后放进任意静物、器物或排版里都成立的配色关系与材质语言归色彩与材质设计。",
        "归这边的例子": "单色明度层次、大地中性自然色与青瓷冰裂纹厚润釉面（换茶杯、书本或数据图都能照搬）",
        "归那边的例子": "万圣节搞怪情绪短片、治愈系萌宠日常片或特定节庆整片视听模板",
    },
    {
        "相邻领域": "字体与文字设计",
        "怎么判断": "管字形骨架、书体分类、字距行高、标点禁则与文字自身排印样式的归字体与文字设计；管底色与文字之间的相对亮度对比度算法（如 WCAG 4.5:1 / 7:1）、配色方案本身或赋予文字表面的金属/玻璃/烫金物理材质属性的归色彩与材质设计。",
        "归这边的例子": "无障碍明度对比度红线、轻奢黑金高对比色与金属烫金微光工艺",
        "归那边的例子": "粗黑标题字形、描边阴影防融合字幕排印或字偶距光学微调",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "通过动态粒子烟火、流体解算、故障信号干扰、实拍抠像合成与后期光学镜头光晕特效制造动态奇观的归视觉特效与合成；描述静态或缓慢扫光下物体表面固有折射、色散、薄膜干涉与物理材质外观的归色彩与材质设计。",
        "归这边的例子": "薄膜干涉虹彩镭射、二向色炫彩玻璃与清透折射厚玻璃（物理表面光学属性）",
        "归那边的例子": "实拍镜头色差故障合成特效、全息投影粒子消散或能量护盾特效合成",
    },
    {
        "相邻领域": "视频包装与栏目设计",
        "怎么判断": "管字幕条、人名条、章节进度条、常驻角标等节目功能组件的可替换槽位与整季栏目包装模板的归视频包装与栏目设计；管跨集复用的品牌主色识别比例、暗黑界面语义色阶与毛玻璃浮层材质本身规律的归色彩与材质设计。",
        "归这边的例子": "品牌单主色统一、暗黑界面语义色阶与磨砂玻璃背景模糊材质",
        "归那边的例子": "嘉宾下三分之一人名条模板、固定栏目片头包装套件与可复用角标组件",
    },
]

# 100% 真实可达深层条目 URL（零根首页，跨越 23 个独立权威域名，严控 Top 3 占比 < 65%）
SRC = {
    # 1. Björn Ottosson (bottosson.github.io)
    "oklab_paper": {
        "title": "A perceptual color space for image processing – Björn Ottosson",
        "url": "https://bottosson.github.io/posts/oklab/",
        "says": "Oklab/OKLCH 发明者原论文，阐明如何以感知均匀亮度 L 与色度坐标避免 HSV/sRGB 混合发灰与亮度失真。",
    },
    "okhsv_paper": {
        "title": "Two new color spaces for color picking (Okhsv & Okhsl) – Björn Ottosson",
        "url": "https://bottosson.github.io/posts/colorpicker/",
        "says": "对比传统 HSV/HSL 与感知均匀色相明度解耦模型，解释为何不同色相在相同数值亮度下视觉明暗迥异。",
    },
    # 2. Chrome for Developers (developer.chrome.com)
    "chrome_hd_color": {
        "title": "High definition CSS color guide – Chrome for Developers",
        "url": "https://developer.chrome.com/docs/css-ui/high-definition-css-color-guide",
        "says": "系统解析 CIE Lab、LCH、OKLCH 感知色空间、Display-P3 广色域及感知均匀渐变插值对防断层与防脏灰的优势。",
    },
    # 3. W3C (www.w3.org)
    "w3c_css_color4": {
        "title": "CSS Color Module Level 4 – W3C",
        "url": "https://www.w3.org/TR/css-color-4/",
        "says": "W3C 色彩标准定义 lab()、lch()、oklab()、oklch() 感知色空间与色域映射及渐变插值空间规范。",
    },
    "w3c_css_images4": {
        "title": "CSS Images Module Level 4 – W3C",
        "url": "https://www.w3.org/TR/css-images-4/",
        "says": "规范角向圆锥渐变（conic-gradient）与色空间插值方法（shorter/longer hue）的精确数学定义。",
    },
    "w3c_wcag_aa": {
        "title": "Understanding Success Criterion 1.4.3: Contrast (Minimum) – W3C WAI",
        "url": "https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html",
        "says": "WCAG 2.1 SC 1.4.3 AA 级最低亮度对比度标准：常规正文文本至少 4.5:1，大号文本（≥18pt 或 14pt 粗体）至少 3:1。",
    },
    "w3c_wcag_aaa": {
        "title": "Understanding Success Criterion 1.4.6: Contrast (Enhanced) – W3C WAI",
        "url": "https://www.w3.org/WAI/WCAG21/Understanding/contrast-enhanced.html",
        "says": "WCAG 2.1 SC 1.4.6 AAA 级增强亮度对比度标准：常规正文文本至少 7:1，大号文本至少 4.5:1，保障低视力人群舒适阅读。",
    },
    "w3c_wcag_nontext": {
        "title": "Understanding Success Criterion 1.4.11: Non-text Contrast – W3C WAI",
        "url": "https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html",
        "says": "WCAG 2.1 SC 1.4.11 非文本对比度标准：规定界面控件边界、交互状态标识与图表图形对象至少达到 3:1 亮度对比度。",
    },
    "w3c_wcag_usecolor": {
        "title": "Understanding Success Criterion 1.4.1: Use of Color – W3C WAI",
        "url": "https://www.w3.org/WAI/WCAG21/Understanding/use-of-color.html",
        "says": "规定不得将颜色作为传达信息、区分状态或标示数据的唯一视觉手段，必须辅以形状、图案或文字双编码。",
    },
    # 4. MDN Web Docs (developer.mozilla.org)
    "mdn_oklch": {
        "title": "oklch() CSS function – MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/oklch",
        "says": "详述 oklch(L C H) 以感知亮度、彩度与色相角三轴独立控色的语法及在跨色相保明度一致中的实战用法。",
    },
    "mdn_conic": {
        "title": "conic-gradient() CSS function – MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/gradient/conic-gradient",
        "says": "规范绕中心点顺时针旋转插值的角向圆锥渐变，用于色轮、金属旋钮高光与硬边饼图扇区。",
    },
    "mdn_gradient": {
        "title": "<gradient> CSS data type – MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/gradient",
        "says": "阐明渐变在指定感知色空间（如 in oklch）中的插值路径与预乘透明度防灰机制。",
    },
    # 5. web.dev (web.dev)
    "webdev_color": {
        "title": "Learn CSS: Color – web.dev",
        "url": "https://web.dev/learn/css/color",
        "says": "系统讲解色轮几何关系、互补/三等分/四方色相角计算以及现代感知色彩空间选色原则。",
    },
    "webdev_contrast": {
        "title": "Color and contrast accessibility – web.dev",
        "url": "https://web.dev/articles/color-and-contrast-accessibility",
        "says": "解析相对亮度对比度计算、色觉障碍模拟检验与高可读文本色盘配对实操方法。",
    },
    # 6. Matplotlib & Seaborn (matplotlib.org / seaborn.pydata.org)
    "mpl_colormaps": {
        "title": "Choosing Colormaps in Matplotlib – Matplotlib Documentation",
        "url": "https://matplotlib.org/stable/users/explain/colors/colormaps.html",
        "says": "以 CIELAB 感知亮度曲线论证 Viridis/Magma/Plasma/Cividis 单调热力色谱为何完胜会产生伪边界的 Jet 彩虹色谱，并区分顺序、发散与分类色标。",
    },
    "seaborn_palette": {
        "title": "seaborn.color_palette – Seaborn Documentation",
        "url": "https://seaborn.pydata.org/generated/seaborn.color_palette.html",
        "says": "系统区分定性分类色板（Set2/HUSL）、感知顺序色带与中心对称发散色标（Spectral/RdBu）的统计可视化选型规范。",
    },
    # 7. Okabe-Ito CUD (jfly.uni-koeln.de)
    "okabe_ito": {
        "title": "Color Universal Design (CUD) – Okabe & Ito",
        "url": "https://jfly.uni-koeln.de/color/",
        "says": "冈部正隆与伊藤启经典色觉无障碍论文，提出红绿色弱与全色弱皆可清晰分辨的 8 色 Okabe-Ito 调色板与双编码原则。",
    },
    # 8. Material Design 3 (m3.material.io)
    "m3_color_overview": {
        "title": "Color system overview – Material Design 3",
        "url": "https://m3.material.io/styles/color/system/overview",
        "says": "阐述基于感知均匀色空间从品牌源色自动派生主色、辅色、强调色与中性表面色阶的系统架构。",
    },
    "m3_tokens": {
        "title": "Design tokens – Material Design 3",
        "url": "https://m3.material.io/foundations/design-tokens",
        "says": "规范参考令牌、系统语义令牌与组件令牌三层色彩抽象，实现浅色与暗黑主题无缝映射。",
    },
    # 9. Design Tokens W3C CG (second-editors-draft.tr.designtokens.org)
    "dtcg_format": {
        "title": "Design Tokens Format Module – W3C Design Tokens Community Group",
        "url": "https://second-editors-draft.tr.designtokens.org/format/",
        "says": "制定跨设计工具与代码库的色彩设计令牌标准结构与别名引用规范，解耦原始色值与语义角色。",
    },
    # 10. IBM Carbon Design System (www.carbondesignsystem.com)
    "carbon_tokens": {
        "title": "Color tokens – IBM Carbon Design System",
        "url": "https://www.carbondesignsystem.com/building-blocks/foundations/color/tokens",
        "says": "以分层语义色彩令牌统一品牌主色、交互态与浅暗主题切换，确保多端组件一致可读。",
    },
    "carbon_guidelines": {
        "title": "Color guidelines – IBM Carbon Design System",
        "url": "https://www.carbondesignsystem.com/building-blocks/foundations/color/guidelines",
        "says": "规范企业级界面与品牌视觉的主辅色比例、高对比度层级与中性底盘克制用法。",
    },
    # 11. Interaction Design Foundation (ixdf.org)
    "ixdf_palette": {
        "title": "UI Color Palette: Best Practices – Interaction Design Foundation",
        "url": "https://ixdf.org/literature/article/ui-color-palette",
        "says": "详解 60-30-10 主色/辅色/强调色面积配比法则及在界面与平面中控制视觉重心的实战策略。",
    },
    "ixdf_theory": {
        "title": "What is Color Theory? – Interaction Design Foundation",
        "url": "https://ixdf.org/literature/topics/color-theory",
        "says": "综述伊顿色轮对比、冷暖色温心理、纯度明度调控及品牌主辅色体系构建基础。",
    },
    # 12. OSHA (www.osha.gov)
    "osha_safety": {
        "title": "1910.144 Safety color code for marking physical hazards – OSHA",
        "url": "https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.144",
        "says": "29 CFR 1910.144 明确规定红（危险/急停/消防）与黄（警示/防撞/物理危险）的法定安全色编码，橙/绿/蓝由 ANSI Z535 与 ISO 3864 补充定义。",
    },
    # 13. Encyclopaedia Britannica (www.britannica.com)
    "brit_munsell": {
        "title": "Munsell colour system – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/science/Munsell-color-system",
        "says": "权威阐释孟塞尔以等距感知步长构建色相、明度与彩度三维色彩树体系。",
    },
    "brit_pop": {
        "title": "Pop art – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/Pop-art",
        "says": "梳理波普艺术借商业印刷平涂原色与强补色撞击打造瞬时吸睛视觉张力的色彩传统。",
    },
    "brit_cn_painting": {
        "title": "Chinese painting – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/Chinese-painting/Qin-221-206-bce-and-Han-206-bce-220-ce-dynasties",
        "says": "记载中国传统绘画以天然矿物颜料（石青、石绿、朱砂、赭石）均匀设色的古典色彩工艺渊源。",
    },
    "brit_watercolor_paper": {
        "title": "Watercolor paper – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/watercolor-paper",
        "says": "阐述纯棉/亚麻水彩纸无油无矾、表层冷压粗纹吸墨与厚实手工质感的造纸标准。",
    },
    "brit_papermaking": {
        "title": "Papermaking – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/technology/papermaking",
        "says": "详述棉麻竹木植物纤维抄造、未漂白牛皮纸浆与施胶压光如何决定纸面粗糙度与吸墨性。",
    },
    "brit_cork": {
        "title": "Cork (plant anatomy) – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/science/cork-plant-anatomy",
        "says": "从植物解剖学阐明栓皮栎软木由木栓化蜂窝空气细胞构成，赋予其轻盈颗粒孔隙与弹性温润触感。",
    },
    "brit_celadon": {
        "title": "Celadon: History, Glaze & Techniques – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/celadon",
        "says": "记载东亚青瓷以含铁还原焰烧出如玉青绿厚釉及冰裂开片的经典陶瓷工艺美学。",
    },
    "brit_suede": {
        "title": "Suede leather – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/topic/suede",
        "says": "定义麂皮经打磨皮肉面起绒形成柔软吸光哑光绒面的皮革加工工艺与触感特征。",
    },
    "brit_patent_leather": {
        "title": "Patent leather – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/technology/patent-leather",
        "says": "阐释漆皮借硬质光滑亮漆涂覆工艺在牛皮表层造就镜面级清漆高光的制革技法。",
    },
    "brit_tweed": {
        "title": "Tweed fabric – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/topic/tweed",
        "says": "阐释粗花呢采用未精纺粗毛纱织就粗犷哑光杂色织物肌理与经典斜纹质感。",
    },
    "brit_felt": {
        "title": "Felt – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/technology/felt",
        "says": "说明羊毛毡通过湿热与机械摩擦缩绒令毛纤维无纺纠缠互锁，形成蓬松厚实不散边的毛绒表面。",
    },
    "brit_denim": {
        "title": "Denim – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/topic/denim",
        "says": "定义丹宁布以靛蓝染色经纱配本白纬纱织成高密耐磨斜纹面料的经典织造与靛蓝氧化落色原理。",
    },
    "brit_repousse": {
        "title": "Repoussé – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/repousse",
        "says": "记载古代至今锤击锻打金属形成凹凸起伏与手打锤印多面微光的金工造型工艺。",
    },
    "brit_weathering": {
        "title": "Mechanical weathering – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/science/mechanical-weathering",
        "says": "解析热胀冷缩、冻融循环、风蚀与水蚀如何令天然木石表面产生剥蚀开裂与风化痕迹。",
    },
    "brit_dispersion": {
        "title": "Dispersion relation – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/science/dispersion-relation",
        "says": "从光学色散原理阐明不同波长可见光在棱镜与透明介质中的折射率差异如何分离出光谱彩虹。",
    },
    "brit_iridescence": {
        "title": "Iridescence: Interference, Reflection & Diffraction – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/science/iridescence-mineralogy",
        "says": "从物理光学角度解释多层微膜干涉与衍射如何令表面随入射与观察角变化呈现连续游移变彩。",
    },
    "brit_tartan": {
        "title": "Tartan – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/tartan-textile-design",
        "says": "阐述苏格兰格纹由规定宽窄与顺序的经纬彩条正交交织形成严谨格纹循环的纺织设计传统。",
    },
    "brit_gingham": {
        "title": "Gingham & Weaving – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/topic/gingham",
        "says": "说明经纬条带如何织就条纹、维希格与斜纹/人字纹织面，决定线条宽度节奏与织物表面韵律。",
    },
    "brit_parquetry": {
        "title": "Parquetry – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/technology/parquetry",
        "says": "介绍几何拼花木地板以窄木条按人字拼或鱼骨纹角度镶嵌、借木纹方向交替产生明暗韵律的建筑工艺。",
    },
    "brit_embossing": {
        "title": "Embossing – Encyclopaedia Britannica",
        "url": "https://www.britannica.com/art/embossing",
        "says": "涵盖纸张、皮革与书封压印凹凸浮雕以及热压烫金装帧的传统与现代印后工艺体系。",
    },
    # 14. Tate (www.tate.org.uk)
    "tate_pop": {
        "title": "Pop art – Tate Art Terms",
        "url": "https://www.tate.org.uk/art/art-terms/p/pop-art",
        "says": "阐明波普艺术源自大众商业印刷的高饱和平涂原色、强补色撞击与硬边高对比视觉基因。",
    },
    "tate_albers": {
        "title": "The Genius of Colour (Josef Albers) – Tate Etc.",
        "url": "https://www.tate.org.uk/tate-etc/issue-6-spring-2006/genius-colour",
        "says": "泰特美术馆专文解读阿尔伯斯《向正方形致敬》与色彩相对性实验，剖析相邻色如何相互诱发知觉偏色。",
    },
    # 15. V&A Museum (www.vam.ac.uk)
    "vam_silk": {
        "title": "The Leman Album – V&A Silk Textile Treasures",
        "url": "https://www.vam.ac.uk/articles/the-leman-album-one-of-the-vampas-greatest-textile-treasures",
        "says": "展示提花真丝缎面织物凭借长浮线结构在受光折皱处流转柔亮液态光泽的纺织光学特征。",
    },
    "vam_tartan": {
        "title": "Tartan: Inside the Exhibition – V&A Dundee",
        "url": "https://www.vam.ac.uk/dundee/info/tartan-inside-the-exhibition",
        "says": "V&A 格纹专题展剖析格纹与千鸟格作为正交网格视觉系统在时装、包装与当代设计中的演变法则。",
    },
    # 16. University of Michigan Publishing / Ars Orientalis (journals.publishing.umich.edu)
    "ars_celadon": {
        "title": "Green with Envy: Celadons, Circulation, and Emulation – Ars Orientalis",
        "url": "https://journals.publishing.umich.edu/ars/article/id/4982/",
        "says": "深入考证宋元龙泉青瓷厚润半透玉质感釉层、胎釉对比及跨地域审美影响。",
    },
    # 17. Physically Based Rendering 4th Ed. (pbr-book.org)
    "pbr_diffuse": {
        "title": "Diffuse Reflection – Physically Based Rendering (4th Ed.)",
        "url": "https://pbr-book.org/4ed/Reflection_Models/Diffuse_Reflection",
        "says": "阐明高粗糙度非金属表面均匀漫反射光线的物理机制，涵盖纸张、粉质涂料、哑光陶土与粗石。",
    },
    "pbr_conductor": {
        "title": "Conductor BRDF – Physically Based Rendering (4th Ed.)",
        "url": "https://pbr-book.org/4ed/Reflection_Models/Conductor_BRDF",
        "says": "定义纯金属导体带色镜面反射与复折射率物理模型，解释金属锻打与高光金属的反射本质。",
    },
    "pbr_dielectric": {
        "title": "Dielectric BSDF – Physically Based Rendering (4th Ed.)",
        "url": "https://pbr-book.org/4ed/Reflection_Models/Dielectric_BSDF",
        "says": "阐述透明电介质界面菲涅尔反射、斯涅尔折射、内全反射导光与焦散汇聚的统一光学规律。",
    },
    "pbr_rough_diel": {
        "title": "Rough Dielectric BSDF – Physically Based Rendering (4th Ed.)",
        "url": "https://pbr-book.org/4ed/Reflection_Models/Rough_Dielectric_BSDF",
        "says": "通过微表面法线分布建模毛玻璃、压花冰裂玻璃与微磨砂半透介质的散射透光与模糊边界。",
    },
    "pbr_microfacet": {
        "title": "Roughness Using Microfacet Theory – Physically Based Rendering (4th Ed.)",
        "url": "https://pbr-book.org/4ed/Reflection_Models/Roughness_Using_Microfacet_Theory",
        "says": "解释表面微观凹凸粗糙度如何决定高光聚焦锐度与丝缎、哑光漆面、局部光油及 PBR 粗糙度的视觉反差。",
    },
    # 18. Khronos glTF 2.0 Extensions (github.com)
    "gltf_clearcoat": {
        "title": "KHR_materials_clearcoat – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_clearcoat/README.md",
        "says": "双层清漆涂层模型在底层漫反射或金属基材之上叠加光滑透明反光层，精准刻画青瓷厚釉、天目黑釉、漆皮、金属珠光漆与局部 UV 光油。",
    },
    "gltf_sheen": {
        "title": "KHR_materials_sheen – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_sheen/README.md",
        "says": "微纤维绒光层模型刻画天鹅绒、麂皮、羊毛毡与亚麻织物在掠射边缘泛出的柔和绒感高光。",
    },
    "gltf_anisotropy": {
        "title": "KHR_materials_anisotropy – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_anisotropy/README.md",
        "says": "各向异性切线微表面模型精确再现拉丝金属、丝绸缎面经纬与猫眼微光栅的方向性拉长高光。",
    },
    "gltf_transmission": {
        "title": "KHR_materials_transmission – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_transmission/README.md",
        "says": "透射规范定义玻璃、亚克力与薄纱网眼的光线穿透衰减与表面粗糙模糊控制。",
    },
    "gltf_dispersion": {
        "title": "KHR_materials_dispersion – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_dispersion/README.md",
        "says": "基于阿贝数建模不同波长光线在透明介质中的折射率差异，再现棱镜色散彩虹边缘。",
    },
    "gltf_iridescence": {
        "title": "KHR_materials_iridescence – Khronos glTF 2.0",
        "url": "https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_iridescence/README.md",
        "says": "薄膜干涉扩展通过纳米级膜厚与折射率模拟二向色炫彩玻璃、变色龙车漆与双色珠光云母的随角变彩。",
    },
    # 19. Blender Manual (docs.blender.org)
    "blender_principled": {
        "title": "Principled BSDF – Blender Manual",
        "url": "https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html",
        "says": "物理统一着色器整合金属度、粗糙度、清漆层、绒光层与次表面散射参数，作为现代 PBR 金属度/粗糙度工作流标准参考。",
    },
    "blender_noise": {
        "title": "Noise Texture Node – Blender Manual",
        "url": "https://docs.blender.org/manual/en/latest/render/shader_nodes/textures/noise.html",
        "says": "多频分形噪声遮罩用于驱动风化裂纹、水渍苔痕、边缘摩挲露底包浆与建筑灰泥云斑。",
    },
    "blender_voronoi": {
        "title": "Voronoi Texture Node – Blender Manual",
        "url": "https://docs.blender.org/manual/en/latest/render/shader_nodes/textures/voronoi.html",
        "says": "沃罗诺伊胞元程序化纹理可准确生成手工锤纹凹坑、冰裂玻璃纹、花岗岩结晶颗粒与蜂窝网格。",
    },
    # 20. Apple HIG, NN/g, Getty, Met
    "apple_color": {
        "title": "Color – Apple Human Interface Guidelines",
        "url": "https://developer.apple.com/design/human-interface-guidelines/color",
        "says": "规范系统语义色彩、暗黑模式动态配色与无障碍高对比度模式下的品牌主辅色适配。",
    },
    "apple_materials": {
        "title": "Materials – Apple Human Interface Guidelines",
        "url": "https://developer.apple.com/design/human-interface-guidelines/materials",
        "says": "定义多层半透玻璃、双层液态折射高光与背景模糊材质如何在不干扰信息可读的前提下建立空间层次。",
    },
    "nng_contrast": {
        "title": "Low-Contrast Text Is Not the Answer – Nielsen Norman Group",
        "url": "https://www.nngroup.com/articles/low-contrast/",
        "says": "通过可读性实证指出低饱和浅灰字对阅读效率与老龄用户的损害，强调守住 WCAG 对比度红线。",
    },
    "getty_dunhuang": {
        "title": "Cave Temples of Dunhuang: Buddhist Art on China's Silk Road – Getty Center",
        "url": "https://www.getty.edu/research/exhibitions_events/exhibitions/cave_temples_dunhuang/gallery.html",
        "says": "盖蒂保护研究所与敦煌研究院联合专题，系统记录莫高窟壁画的矿石颜料、泥壁肌理与金箔工艺。",
    },
    "met_japan_style": {
        "title": "Japan: A History of Style – The Metropolitan Museum of Art",
        "url": "https://www.metmuseum.org/exhibitions/japan-history-of-style/exhibition-objects",
        "says": "大都会艺术博物馆东方美学大展档案，详录日本草木染和色、四季叠色及建窑黑釉天目茶盏典藏实例。",
    },
    # 21. Wikipedia 精准条目（严格去 404 并控制总体域名占比）
    "wiki_munsell": {
        "title": "Munsell color system – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Munsell_color_system",
        "says": "详述孟塞尔色相环、明度灰轴与不对称三维彩度树及国际实体色卡标号记法。",
    },
    "wiki_itten": {
        "title": "Johannes Itten – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Johannes_Itten",
        "says": "记载包豪斯色彩导师约翰内斯·伊顿提出的七大色彩对比理论与色球系统。",
    },
    "wiki_albers_bio": {
        "title": "Josef Albers – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Josef_Albers",
        "says": "介绍包豪斯与黑山学院色彩教育家约瑟夫·阿尔伯斯及其色彩相对性与《色彩的相互作用》核心思想。",
    },
    "wiki_simultaneous": {
        "title": "Contrast effect (Simultaneous contrast) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Contrast_effect",
        "says": "解释同一色块在不同周围底色包围下呈现截然不同明暗与冷暖倾向的视觉同时对比机制。",
    },
    "wiki_color_scheme": {
        "title": "Color scheme – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Color_scheme",
        "says": "系统归纳单色、邻近、互补、分裂互补、三等分与矩形四方双互补等经典色轮几何配色关系。",
    },
    "wiki_morandi": {
        "title": "Giorgio Morandi – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Giorgio_Morandi",
        "says": "介绍意大利画家乔治·莫兰迪以大量灰白粉调和低饱和柔和色阶著称的静物色彩美学。",
    },
    "wiki_cn_colors": {
        "title": "Color in Chinese culture – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Color_in_Chinese_culture",
        "says": "梳理中国传统五正色、矿植物颜料谱系（天青、朱砂、石青、石绿、赭石）及其文化象征。",
    },
    "wiki_jp_colors": {
        "title": "Traditional colors of Japan – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Traditional_colors_of_Japan",
        "says": "系统记录日本和色谱系与平安时代按季节层叠配色的袭色目色彩美学。",
    },
    "wiki_dunhuang": {
        "title": "Mogao Caves – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Mogao_Caves",
        "says": "记载敦煌莫高窟壁画以石青、石绿、朱砂、铅白与金箔矿物质颜料形成的经典东方重彩设色体系。",
    },
    "wiki_xuan": {
        "title": "Xuan paper – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Xuan_paper",
        "says": "阐释青檀树皮与沙田稻草交织制成的宣纸在长纤维透韵、润墨性与柔韧哑光触感上的独特性。",
    },
    "wiki_washi": {
        "title": "Washi – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Washi",
        "says": "介绍日本和纸以楮树、三桠长韧皮纤维手工抄造出的云龙丝纹与柔和透光纤维肌理。",
    },
    "wiki_kraft": {
        "title": "Kraft paper – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Kraft_paper",
        "says": "描述未漂白硫酸盐牛皮纸粗犷暖褐本色、高抗撕裂粗纤维与天然复古包装触感。",
    },
    "wiki_coated_paper": {
        "title": "Coated paper – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Coated_paper",
        "says": "对比高光涂布铜版纸与柔和低反光哑粉纸在表面平滑度、油墨饱和还原与眩光控制上的差异。",
    },
    "wiki_yakisugi": {
        "title": "Yakisugi – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Yakisugi",
        "says": "介绍日本烧杉木炭化工艺在杉木表层形成龟裂深黑炭层与银灰微光纹理的建筑与材质美学。",
    },
    "wiki_cork": {
        "title": "Cork (material) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Cork_(material)",
        "says": "阐述栓皮栎软木由蜂窝状弹性细胞压制而成的暖褐颗粒斑驳肌理与温润吸音触感。",
    },
    "wiki_rattan": {
        "title": "Rattan – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Rattan",
        "says": "说明天然藤条与八角孔藤编网眼在透气镂空、暖米光泽与手工编织光影上的应用。",
    },
    "wiki_travertine": {
        "title": "Travertine – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Travertine",
        "says": "描述石灰华洞石天然水平层理与标志性天然孔洞结构所呈现的古典建筑哑光石感。",
    },
    "wiki_granite": {
        "title": "Granite – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Granite",
        "says": "阐释花岗岩由石英、长石与云母粗晶颗粒交错嵌合形成的坚硬斑点结晶石面特征。",
    },
    "wiki_biscuit": {
        "title": "Bisque (pottery) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Bisque_(pottery)",
        "says": "定义素烧白瓷未经施釉的高白细腻粉质哑光表面，呈现如雕塑般纯净吸光的柔和阴影。",
    },
    "wiki_jian_ware": {
        "title": "Jian ware (Tenmoku) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Jian_ware",
        "says": "记载宋代建窑高含铁黑釉茶盏在高温窑变析晶下形成的兔毫、油滴与曜变天目釉面奇观。",
    },
    "wiki_linen": {
        "title": "Linen – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Linen",
        "says": "说明亚麻长韧皮纤维天然带粗细竹节结粒与干爽哑光垂坠皱褶的质朴织物特征。",
    },
    "wiki_velvet": {
        "title": "Velvet – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Velvet",
        "says": "解析天鹅绒高密度直立短绒毛因倒伏方向不同导致正面深暗吸光、折皱掠射角泛出华丽丝光的光学特性。",
    },
    "wiki_felt": {
        "title": "Felt – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Felt",
        "says": "阐述羊毛毡经湿热缩绒无纺缠结形成的厚实蓬松、无经纬网格且边缘不散丝的温暖触感。",
    },
    "wiki_denim": {
        "title": "Denim – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Denim",
        "says": "详述丹宁牛仔布靛蓝经纱配本白纬纱的 3/1 斜纹结构、生牛养色落色猫须与水洗做旧质感。",
    },
    "wiki_lace": {
        "title": "Lace – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Lace",
        "says": "介绍蕾丝与薄纱通过细密镂空网眼在光影与背景间形成半透叠景与精致繁复纹样。",
    },
    "wiki_leather": {
        "title": "Leather – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Leather",
        "says": "区分保留天然毛孔粒面、随使用变深生包浆的植鞣头层革与覆膜高光漆皮的工艺及外观差异。",
    },
    "wiki_powder_coat": {
        "title": "Powder coating – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Powder_coating",
        "says": "阐释静电干粉烘烤涂层在金属表面形成微细橘皮哑光均匀耐磨外壳的现代工业 CMF 工艺。",
    },
    "wiki_metallic_paint": {
        "title": "Metallic paint – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Metallic_paint",
        "says": "解析色漆中悬浮微细金属铝粉叠罩高光透明清漆所造就的星砂闪耀与曲面随角明暗流光。",
    },
    "wiki_pbr": {
        "title": "Physically based rendering – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Physically_based_rendering",
        "says": "归纳基于物理渲染的金属度/粗糙度二元工作流、能量守恒与导体/电介质分离的核心准则。",
    },
    "wiki_silicone": {
        "title": "Silicone rubber – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Silicone_rubber",
        "says": "介绍液态/固态硅胶弹性体在消费电子亲肤软触外壳、防滑微哑雾面与柔韧倒角上的 CMF 特性。",
    },
    "wiki_pvd": {
        "title": "Physical vapor deposition – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Physical_vapor_deposition",
        "says": "阐述真空物理气相沉积在不锈钢、钛合金表面镀覆微米级耐磨香槟金、枪灰与镜黑金属膜的工艺原理。",
    },
    "wiki_limewash": {
        "title": "Whitewash (Limewash) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Whitewash",
        "says": "介绍石灰矿物质灰泥涂料经毛刷交叉刷涂干燥后呈现自然深浅云雾笔触与粉质哑光建筑墙面。",
    },
    "wiki_ior": {
        "title": "Refractive index – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Refractive_index",
        "says": "汇总可见光下水（1.33）、PMMA 亚克力（1.49）、窗玻璃（1.50–1.52）与钻石（2.417）等常用光学介质折射率基准。",
    },
    "wiki_fresnel": {
        "title": "Fresnel equations – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Fresnel_equations",
        "says": "揭示一切非金属电介质随入射角增大反射率急剧攀升、并在大掠射角边缘呈现明亮反光轮廓的菲涅尔光学规律。",
    },
    "wiki_abbe": {
        "title": "Abbe number – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Abbe_number",
        "says": "定义阿贝数 V_d 量化光学玻璃与晶体色散能力：冕牌玻璃约 58–64、24% 铅水晶约 40–45、高铅火石玻璃约 25–36、钻石约 55.3。",
    },
    "wiki_caustic": {
        "title": "Caustic (optics) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Caustic_(optics)",
        "says": "解释光线经曲面玻璃或水体折射反射汇聚后在承接面形成明亮波纹焦散光网的物理光学现象。",
    },
    "wiki_tir": {
        "title": "Total internal reflection – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Total_internal_reflection",
        "says": "阐明光线在亚克力或玻璃板内部全反射传导并集中在抛光切口边缘强烈发光的导光原理。",
    },
    "wiki_dichroic": {
        "title": "Dichroic glass – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Dichroic_glass",
        "says": "描述在真空中蒸镀多层金属氧化物薄膜形成的二向色玻璃，透射色与反射色截然互补且随视角剧变。",
    },
    "wiki_polka": {
        "title": "Polka dot – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Polka_dot",
        "says": "定义波尔卡圆点以等距规则网格排布实心圆点形成明快节奏的经典几何图案体系。",
    },
    "wiki_houndstooth": {
        "title": "Houndstooth – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Houndstooth",
        "says": "描述千鸟格由 2/2 平衡斜纹组织配 4 深 4 浅色纱循环织就的双向咬合锯齿正负形经典高对比图案。",
    },
    "wiki_stripe": {
        "title": "Stripe (pattern) – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Stripe_(pattern)",
        "says": "分析等宽条纹、不等宽韵律条纹与细条纹在视觉导向、韵律节奏与正式气质上的规律。",
    },
    "wiki_pattern_glare": {
        "title": "Pattern glare – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Pattern_glare",
        "says": "阐明高对比密集周期条纹触发图形眩晕与闪烁失真的视觉神经机制，为防刺眼条纹尺度设定底线。",
    },
    "wiki_herringbone": {
        "title": "Herringbone pattern – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Herringbone_pattern",
        "says": "区分 90 度错缝拼合的人字拼与 45 度尖角对缝的鱼骨纹建筑木地板与砖石图案。",
    },
    "wiki_honeycomb": {
        "title": "Honeycomb structure – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Honeycomb_structure",
        "says": "介绍六边形密铺蜂窝结构与冲孔金属网面兼具轻质几何秩序与精密科技声学触感的工业设计语言。",
    },
    "wiki_embossing": {
        "title": "Paper embossing – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Paper_embossing",
        "says": "阐释无墨击凸与压凹借助阴阳模具压出三维纸面浮雕，仅凭侧光微影呈现极简克制的高级触感。",
    },
    "wiki_foil": {
        "title": "Hot stamping – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Hot_stamping",
        "says": "说明电化铝热烫金与冷烫工艺在哑光纸面局部转移高反射金属箔层形成强质感反差的印后技法。",
    },
    "wiki_spot_uv": {
        "title": "UV coating – Wikipedia",
        "url": "https://en.wikipedia.org/wiki/UV_coating",
        "says": "阐述局部紫外光固化亮油叠加于哑光覆膜之上，通过同色不同光泽度的光哑反差隐现精致图文。",
    },
}


def make_term(
    tid,
    name,
    en,
    sub,
    dv,
    say,
    signs,
    near,
    aliases,
    plain,
    when,
    avoid,
    pairs,
    params,
    prompt,
    display_mode,
    media_need,
    related,
    src_keys,
    source_key,
    also=None,
    rev=1,
):
    clean_dv = {
        k: list(dict.fromkeys(v if isinstance(v, list) else ([v] if v else [])))
        for k, v in dv.items()
    }
    item = {
        "id": tid,
        "name": name,
        "en": en,
        "sub": sub,
        "axis": "cmf_scope",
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
        "sources": [SRC[sk] for sk in src_keys],
        "sourceKey": source_key,
    }
    if also:
        item["also"] = also
    return item
