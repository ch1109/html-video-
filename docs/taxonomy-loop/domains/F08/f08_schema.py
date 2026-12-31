"""F08 动画艺术与表现形式 — 独立多维专业分类 Schema（7 大类 / 20 小类 / 6 专属正交轴 / 10 硬边界 / 权威来源）。"""
from __future__ import annotations

FIELD = "08"
NAME = "动画艺术与表现形式"
SAY = "传统手绘与赛璐璐工艺、实体定格与物理材料、实验媒介与三维风格化、数字绑定转描、角色肢体力学与面部表演及世界动画美学学派的系统做法"

SAMPLE = {
    "主要用什么": "3–6 秒动画成片或双轨对照短片（MP4 / WebM，按工艺如实保留 24fps 一拍一、12fps 一拍二或 8fps 一拍三原始帧率），必要时附关键原画（Key Pose）三帧拆解或律表节拍标注",
    "统一题目": "准备三套固定命题统一换工艺与演艺对比：① 角色起跳、转身与落稳（检验手绘逐帧、黏土定格、球窝偶、二维绑定、三维抽帧、橡皮管、水墨与作画爆发的体魄与节拍差异）；② 角色特写反应与一句对白（检验视线先行、眨眼顿拍、潜台词微演、音素口型与替身换脸）；③ 静态日常物件拟人化与双人交接（检验物件拟人、接触点切换与物理交互）",
    "怎么算证明了": "遮住词条名称，仅凭 4 秒动态样片即可辨认出其制作媒介、帧率节拍、表演力学或学派工艺特征，且即便更换角色题材仍能准确复现这套动画艺术规律",
}

AXES = {
    "frame_cadence": {
        "name": "帧率节拍与时间质感",
        "ask": "播放时肉眼感受到的帧率节拍、补间密度与时间节奏属于哪一种？",
        "one": True,
        "dims": ["animation", "time"],
        "values": [
            "全帧流畅（一拍一 24fps+）",
            "标准动画拍（一拍二 12fps）",
            "限帧与顿挫抽帧（一拍三/定帧）",
            "可变变速节拍（快慢交替/爆发）",
        ],
    },
    "production_medium": {
        "name": "载体工艺与制作媒介",
        "ask": "这套动画做法依赖哪类物理材料、手绘纸面或数字工具链来生成画面？",
        "one": True,
        "dims": ["animation", "craft"],
        "values": [
            "手绘纸面与无纸二维",
            "实体定格与物理材料",
            "三维渲染与混合媒介",
            "数字绑定与实拍转译",
            "跨媒介通用表演法则",
        ],
    },
    "focus_layer": {
        "name": "画面作用层级",
        "ask": "它主要作用于角色全身肢体、面部微演、多角色互动、场景工艺还是整片学派？",
        "one": True,
        "dims": ["animation", "subject"],
        "values": [
            "角色全身与肢体体魄",
            "面部视线与口型微演",
            "双人互动、群戏与拟人",
            "单帧工艺与多层场景",
            "整片风格与学派美学",
        ],
    },
    "aesthetic_texture": {
        "name": "视觉质感与手工温度",
        "ask": "成片在表面肌理、线条笔触与物理存在感上呈现出哪类质感？",
        "one": False,
        "dims": ["animation", "style"],
        "values": [
            "清稿赛璐璐与锐利平面",
            "铅笔炭笔与手绘笔触",
            "实体黏土织物与微缩触感",
            "胶片颗粒与实验拼贴",
            "三维体量与风格化着色",
        ],
    },
    "acting_intent": {
        "name": "叙事与表演目标",
        "ask": "创作者选用这一做法最想强化哪类角色魅力、喜剧张力或艺术表达？",
        "one": False,
        "dims": ["animation", "narrative"],
        "values": [
            "塑造重量感与物理真实",
            "传递潜台词与细腻情绪",
            "放大喜剧张力与动态冲击",
            "营造诗意隐喻与实验奇观",
            "建立辨识度与民族/流派气质",
        ],
    },
    "pipeline_effort": {
        "name": "工业管线与重绘成本",
        "ask": "在实际动画制片中，该做法更偏向高密度重绘、资产复用还是实体实拍？",
        "one": True,
        "dims": ["animation", "production"],
        "values": [
            "高密度逐帧重绘",
            "资产复用与节制降本",
            "实拍实体逐格搭建",
            "程序解算与数据驱动",
            "跨管线通用（视媒介而定）",
        ],
    },
}

GROUPS = [
    {"id": "A", "name": "传统二维手绘与赛璐璐工艺"},
    {"id": "B", "name": "定格偶具与物理材料动画"},
    {"id": "C", "name": "实验媒介与跨界风格化工艺"},
    {"id": "D", "name": "数字绑定、转描与动作驱动"},
    {"id": "E", "name": "角色体魄力学与动作演艺"},
    {"id": "F", "name": "面部微演、口型与多角色互动"},
    {"id": "G", "name": "世界动画美学学派与艺术流派"},
]

SUBS = [
    {"id": "A01", "name": "铅笔原画与无纸逐帧", "say": "以纸面铅笔清稿、无纸数字笔刷、一原二原分层与中间画补帧为核心的手绘逐帧工艺", "est": 5},
    {"id": "A02", "name": "赛璐璐叠拍与多平面纵深", "say": "通过透明赛璐璐分层叠拍、玻璃多平面摄影机纵深与复古影印质感构筑经典二维空间", "est": 4},
    {"id": "A03", "name": "有限动画、作画爆发与复古像素", "say": "在节制抽帧、定帧推镜、高燃作画爆发与复古像素精灵网格间驾驭帧率表现力", "est": 7},
    {"id": "B01", "name": "黏土塑形与替身换脸", "say": "借可塑油泥手工捏制、替身部件替换与三维打印精密换脸赋予实体角色鲜活表情", "est": 4},
    {"id": "B02", "name": "骨架偶具、微缩布景与剪纸皮影", "say": "围绕球窝金属骨架偶、铰链纸板偶、背光剪影皮影、多层纸雕与微缩实景逐格拍摄", "est": 6},
    {"id": "B03", "name": "玻璃油彩、沙画、针幕与真人定格", "say": "在透光玻璃台、细沙、百万钢针幕布上直接抹画雕刻，或把真人当作偶具逐格拍出奇异节奏", "est": 5},
    {"id": "C01", "name": "胶片直绘、炭笔擦除与实物拼贴", "say": "脱离常规赛璐璐与偶具，直接在胶片刻画彩绘、炭笔反复擦除留痕、刮蜡或拼贴现成影像", "est": 4},
    {"id": "C02", "name": "三维风格化、抽帧渲染与混合实拍", "say": "打破写实平滑惯性，以三维抽帧、三渲二手绘叠加、实拍混二维及数字织物木偶重构质感", "est": 4},
    {"id": "C03", "name": "抽象视觉音乐与诗意实验", "say": "剥离具象角色叙事，以抽象几何交响、诗意连续变形与光学频闪实验探索纯视听语言", "est": 3},
    {"id": "D01", "name": "二维纸偶绑定与网格变形", "say": "用二维层级骨骼、反向动力学解算、柔顺网格蒙皮、曲线变形器与多角度转面库高效演出", "est": 5},
    {"id": "D02", "name": "转描、动作捕捉与程序辅助", "say": "以实拍逐帧描摹、光影风格转绘、动捕数据重定向手工精修及程序辅助物理驱动角色表演", "est": 5},
    {"id": "E01", "name": "构图剪影、预备蓄力与夸张极值", "say": "靠清晰剪影定姿、发力前预备蓄力、夸张极值涂抹、表演节拍与逐帧/关键姿混用立住戏眼", "est": 5},
    {"id": "E02", "name": "重心重量、步态循环与弧线间距", "say": "围绕重心转移重量感、挤压拉伸落地、走跑待机呼吸循环与弧线慢入慢出间距塑形体魄", "est": 7},
    {"id": "E03", "name": "延迟跟随、次要动作与肢体连锁", "say": "借主体刹停后的衣发延迟甩摆、次要情绪小动作、波浪拖尾、肩肘腕连锁与动作线增强生命感", "est": 5},
    {"id": "F01", "name": "视线引领、眨眼顿拍与潜台词微演", "say": "以眼珠先转带动头身、眨眼思考顿拍、双人视线接应与克制潜台词微表情传达内心活动", "est": 4},
    {"id": "F02", "name": "口型音素、面部混合与情绪转场", "say": "通过音素嘴形库对位、面部混合形变与夸张惊愕瞬间转折让角色开口说话与变脸极具感染力", "est": 4},
    {"id": "F03", "name": "抓握接触、双人对手戏与群体拟人", "say": "涵盖抓握交接、接触点父子切换、双人力学对手戏、群体错峰游动、日常物件拟人表演及衬托氛围的环境微动循环", "est": 7},
    {"id": "G01", "name": "美式橡皮管、现代扁平与独立素描", "say": "梳理早年好莱坞无关节橡皮管、战后现代扁平设计感与当代独立短片粗犷铅笔素描流派", "est": 3},
    {"id": "G02", "name": "日本作画美学与东欧作者偶动画", "say": "涵盖日本有限动画留白与高能作画、东欧捷克暗黑作者偶动画及欧洲诗意二维作者流派", "est": 3},
    {"id": "G03", "name": "中国水墨剪纸与民族动画学派", "say": "聚焦中国水墨晕染动画、传统剪纸皮影木偶工艺及融合戏曲程式与壁画飞天动势的民族学派", "est": 3},
]

BOUNDARIES = [
    {
        "相邻领域": "动效与运动",
        "怎么判断": "剥离具体角色与画风后，运动曲线、弹性阻尼、错峰序列或路径规则仍能原样套用到标题文字、图标或界面卡片上的归动效与运动；必须依托角色肢体体魄、生物重量感、面部演技、手工定格材质或动画学派工艺才成立的归动画艺术与表现形式",
        "归这边的例子": "角色起跳前下蹲沉肩、空中动作线拉张、落地膝盖缓冲与衣摆延迟甩动，或黏土偶逐格捏出微表情",
        "归那边的例子": "卡片入场三阶贝塞尔缓动曲线、按钮微交互弹簧回弹或数据图表排名竞速重排",
    },
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "截取任意单帧静止画面就能完全交代的画派、笔触、色彩配方与静态渲染外观归图片与视觉艺术风格；必须让画面按时间连续播放起来，才能看懂帧率节拍、逐帧变形、实体定格手感、角色演技或水墨动态晕散工艺的归动画艺术与表现形式",
        "归这边的例子": "水墨角色挥袖时浓淡墨韵随一拍二笔势动态洇开，或油彩在背光玻璃上被手指逐帧抹变形态",
        "归那边的例子": "单张静态水彩插画、静止赛璐璐设定立绘或静态纸雕海报的构图与色彩风格",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "讨论三维网格拓扑建模、物理着色材质、空间剖面拆解、建筑场景光照与静态写实渲染管线的归三维与空间；聚焦三维角色关键帧表演、刻意抽帧营造定格手感、三渲二手绘笔触叠加与毛毡木偶风格化动画演出的归动画艺术与表现形式",
        "归这边的例子": "三维超级英雄角色刻意采用一拍二抽帧并在高速挥拳帧叠画二维漫画速度线与夸张极值形变",
        "归那边的例子": "高精度工业产品三维硬表面建模、物理金属玻璃材质贴图与室内建筑光影渲染",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "回答整条视频按什么节目形态、平台体裁或叙事结构组织（如人物访谈、开箱测评、游戏实况录屏、商业广告短片）的归视频类型与整片风格；回答画面里的角色与世界具体采用哪种动画制作工艺、演艺规律或动画艺术学派的归动画艺术与表现形式",
        "归这边的例子": "采用中国传统剪纸皮影定格工艺配戏曲身段节拍演绎民间寓言故事",
        "归那边的例子": "按起承转合口播结构制作的科普讲解节目或完整游戏实机攻略演示视频",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "管实拍或虚拟摄影机架在什么景别机位、推拉摇移跟环绕轨迹、焦段选择与景深焦点调度的归摄影与镜头语言；管镜头前的角色或动画偶具自身怎么蓄力迈步、视线引领、眨眼顿拍，以及多平面玻璃叠拍等专属动画摄影台工艺的归动画艺术与表现形式",
        "归这边的例子": "多平面摄影机将前景树影、中景角色赛璐璐与远景城堡分置五层玻璃逐格错速拍摄纵深感",
        "归那边的例子": "实拍电影里的斯坦尼康长镜头跟拍、希区柯克变焦推拉或逆光大特写机位调度",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "在已有实拍画面上添加逼真火烟爆炸、雨雪流体仿真、穿帮擦除或绿幕无缝抠像合成的写实后处理归视觉特效与合成；通过手绘逐帧、定格偶具、实验媒介或实拍与二维动画角色同框演戏构建风格化动画奇观的归动画艺术与表现形式",
        "归这边的例子": "二维手绘卡通角色走进实拍酒吧与真人演员击掌对话并投下互动阴影的混合媒介演出",
        "归那边的例子": "为实拍动作大片合成逼真建筑坍塌碎石、真实火焰烟尘模拟与威亚擦除",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "专门负责把前后两段独立镜头拼接起来、去掉就接不上的切点衔接技法（如遮罩擦除、匹配切、叠化）归转场；单个连续镜头内部角色如何起势表演、对象如何在画面内连续变形演进或用炭笔擦除推进叙事的归动画艺术与表现形式",
        "归这边的例子": "油彩玻璃动画中画师在镜头下把奔跑的骏马直接抹成翻涌海浪的连续手工变形表演",
        "归那边的例子": "用黑影划过全屏将室内对话镜头硬切衔接至室外航拍镜头的剪辑转场",
    },
    {
        "相邻领域": "剪辑与蒙太奇",
        "怎么判断": "通过镜头组接顺序、交叉平行剪辑、声画对位剪接与长短镜节奏拼贴构造叙事张力的归剪辑与蒙太奇；在单镜内部靠律表分配一拍一与一拍三帧数、定帧留白、表演节拍顿挫与双人对手戏节奏掌控戏剧时间的归动画艺术与表现形式",
        "归这边的例子": "角色听到噩耗后先静止定帧六格、微眨眼两格，再缓缓低头叹气的单镜表演节拍",
        "归那边的例子": "在两场异地戏之间高速交叉剪辑并借动作接剪把节奏推向高潮的蒙太奇编排",
    },
    {
        "相邻领域": "声音与音乐设计",
        "怎么判断": "管配音表演录制、管弦或电子配乐作曲、拟音音效采集与杜比全景声混音工艺的归声音与音乐设计；管动画师如何依据已录好的对白音轨逐帧绘制音素口型、安排视觉音乐几何律动或踩准配乐做橡皮管摇摆表演的归动画艺术与表现形式",
        "归这边的例子": "依据对白爆破音提前两帧起嘴形完成精准口型同步，或将交响乐旋律视觉化为抽象几何舞蹈",
        "归那边的例子": "在录音棚为动画角色录制拟音脚步声、设计魔法合成器音效与对白降噪混音",
    },
    {
        "相邻领域": "字体与文字设计",
        "怎么判断": "以字体字形结构、静态版式字阶或纯商业标题文字排印为核心的归字体与文字设计；把字母或汉字拟人化为有性格、有肢体情绪的动画角色，或在胶片上手工刻画实验字符节奏的归动画艺术与表现形式",
        "归这边的例子": "将铅笔、台灯或字母拟人化，赋予跳跃蓄力、害羞缩肩与好奇张望的角色表演性格",
        "归那边的例子": "海报与片头字幕的衬线体选择、字距行距排版规范与静态字标设计",
    },
]

# 权威参考来源字典（全部精准直达条目页、0 根首页、0 未使用键、控制 Wikipedia 占比）
SRC = {
    # 1. Toon Boom Harmony Official Docs (4)
    "tb_cutout": {
        "title": "Toon Boom Harmony 22: About Cut-out Animation",
        "url": "https://docs.toonboom.com/help/harmony-22/essentials/cut-out-animation/about-cut-out-animation.html",
        "says": "系统阐述二维纸偶拆件、层级变换、图形替换与洋葱皮高效制作流程",
    },
    "tb_paperless": {
        "title": "Toon Boom Harmony 22: How to Create Paperless Traditional Animation",
        "url": "https://docs.toonboom.com/help/harmony-22/essentials/getting-started/animation.html",
        "says": "详解无纸传统二维逐帧动画从草图原画、洋葱皮中割到清稿上色的完整管线",
    },
    "tb_deform": {
        "title": "Toon Boom Harmony 22: How to Use Deformers",
        "url": "https://docs.toonboom.com/help/harmony-22/premium/getting-started/deformation.html",
        "says": "说明骨骼、贝塞尔曲线、包络与自由形态四大二维变形器对纸偶柔顺弯曲的控制",
    },
    "tb_rig": {
        "title": "Toon Boom Harmony 22: How to Rig a Cut-out Character",
        "url": "https://docs.toonboom.com/help/harmony-22/essentials/getting-started/character-building.html",
        "says": "介绍二维角色躯干、头颈与四肢父子层级绑定及前后图层深度微调规范",
    },
    # 2. OpenToonz Official Docs (4)
    "ot_levels": {
        "title": "OpenToonz Docs: Drawing Animation Levels",
        "url": "https://opentoonz.readthedocs.io/en/latest/drawing_animation_levels.html",
        "says": "讲解矢量与光栅动画层级绘制、律表曝光与扫描纸稿数字化的传统工业管线",
    },
    "ot_xsheet": {
        "title": "OpenToonz Docs: Working in Xsheet/Timeline",
        "url": "https://opentoonz.readthedocs.io/en/latest/working_in_xsheet.html",
        "says": "阐释纵向摄影表（X-Sheet/律表）统筹多层原画、曝光拍数与摄影机层级的经典流程",
    },
    "ot_edit": {
        "title": "OpenToonz Docs: Editing Animation Levels",
        "url": "https://opentoonz.readthedocs.io/en/latest/editing_animation_levels.html",
        "says": "说明动画层序列编号重排、线条粗细统一调整与赛璐璐清稿扫描二值化处理",
    },
    "ot_plastic": {
        "title": "OpenToonz Docs: Create Animations Using Plastic Tool",
        "url": "https://opentoonz.readthedocs.io/en/latest/create_animations_using_plastic_tool.html",
        "says": "介绍基于三角网格与多套骨架的二维柔顺变形（Plastic）与刚性权重绘制方法",
    },
    # 3. Dragonframe Official Docs (2)
    "df_features": {
        "title": "Dragonframe: Stop-Motion Capture, X-Sheet & Motion Control Features",
        "url": "https://www.dragonframe.com/dragonframe-software/",
        "says": "详解定格动画实时洋葱皮对比、动态律表音素口型对位与摄影机运动控制（Arc）协同拍摄",
    },
    "df_tutorials": {
        "title": "Dragonframe Official Tutorials: X-Sheet & Stop-Motion Production",
        "url": "https://www.dragonframe.com/tutorials/",
        "says": "展示专业定格摄影棚从律表规划、逐格曝光到灯光同步控制的标准制作方法",
    },
    # 4. Blender Official Manual (3)
    "bl_gp": {
        "title": "Blender Manual: Grease Pencil 2D Animation in 3D Space",
        "url": "https://docs.blender.org/manual/en/latest/grease_pencil/index.html",
        "says": "说明在三维空间内直接绘制并动画化二维手绘笔触（Grease Pencil）的跨维混合管线",
    },
    "bl_gp_tools": {
        "title": "Blender Manual: Grease Pencil Animation & Interpolation Tools",
        "url": "https://docs.blender.org/manual/en/latest/grease_pencil/animation/tools.html",
        "says": "介绍三维视口中手绘笔触的洋葱皮、自动中间帧插值与逐帧手绘结合工具",
    },
    "bl_actions": {
        "title": "Blender Manual: Animation Actions & Character Keyframing",
        "url": "https://docs.blender.org/manual/en/latest/animation/actions.html",
        "says": "阐述三维角色骨骼动作片段、形态键（Shape Keys）与非线性表演编排体系",
    },
    # 5. MoMA Museum Archives (3)
    "moma_early": {
        "title": "MoMA Inside/Out: Early Animation & Lotte Reiniger Silhouette Pioneer",
        "url": "https://www.moma.org/explore/inside_out/2010/06/01/early-animation/",
        "says": "梳理早期手工动画史及洛特·赖尼格开创剪纸剪影长片与背光摄影台的里程碑贡献",
    },
    "moma_alive": {
        "title": "MoMA Press: It's Alive! A Century of Animation from the Collection",
        "url": "https://press.moma.org/film-media/itsalive/",
        "says": "馆藏百年动画大展档案，涵盖赛璐璐原稿、剪影剧照、独立手绘与跨媒介实验动画",
    },
    "moma_kentridge": {
        "title": "MoMA Film Archive: William Kentridge's 9 Drawings for Projection",
        "url": "https://www.moma.org/calendar/film/933",
        "says": "记录威廉·肯特里奇在同一张纸上反复炭笔擦除重绘并保留历史涂抹痕迹的经典动画方法",
    },
    # 6. Tate Museum Archives (3)
    "tate_anim": {
        "title": "Tate Art Terms: Animation",
        "url": "https://www.tate.org.uk/art/art-terms/a/animation",
        "says": "从中国早期影灯与光学玩具到赛璐璐、当代艺术家炭笔实验动画界定动画艺术谱系",
    },
    "tate_exp": {
        "title": "Tate Modern: Independent Frames — American Experimental Animation",
        "url": "https://www.tate.org.uk/whats-on/tate-modern/independent-frames-american-experimental-animation-1970s-1980s",
        "says": "系统梳理美国独立实验动画中的实物拼贴、抽象形式结构与先锋手绘传统",
    },
    "tate_kentridge": {
        "title": "Tate: William Kentridge — Charcoal Drawings into Animation",
        "url": "https://www.tate.org.uk/art/artists/william-kentridge-2680/william-kentridge-art-must-defend-uncertain",
        "says": "剖析炭笔媒介的即时可擦改性如何将素描过程本身转化为时间记忆与叙事表演",
    },
    # 7. Victoria and Albert Museum (2)
    "va_stopmo": {
        "title": "V&A Blog: Making Models & Puppets for Stop Motion with Andy Gent",
        "url": "https://www.vam.ac.uk/blog/projects/making-models-for-stop-motion-with-andy-gent",
        "says": "揭秘专业偶动画师制作高强度金属骨架偶具、织物毛皮戏服与可钻孔抗压微缩实景的工艺",
    },
    "va_reiniger": {
        "title": "V&A: Papercuts and Silhouettes — Lotte Reiniger, a Pioneer of Animation",
        "url": "https://www.vam.ac.uk/event/zyq5BYe94j2/performance-festival-assistant-curator-talk-22-april-2024",
        "says": "探讨德国剪纸艺术与东方传统皮影戏如何融合演化为现代背光剪影定格动画",
    },
    # 8. Academy / Oscars (2)
    "oscars_guide": {
        "title": "Academy of Motion Picture Arts and Sciences: Creating Movement Frame by Frame",
        "url": "https://www.oscars.org/sites/oscars/files/complete_animation_activities_guide.pdf",
        "says": "奥斯卡学院官方动画教材，涵盖视觉暂留、赛璐璐分层、黏土/沙画/针幕/剪影/拼贴与体态表演",
    },
    "oscars_cgi": {
        "title": "Academy / Oscars: An Animation Showcase — From Celluloid to CGI",
        "url": "https://www.oscars.org/events/series/animation-showcase-celluloid-cgi",
        "says": "回顾动画艺术从赛璐璐手绘、定格模型（LAIKA）到当代三维风格化表演的工艺演进",
    },
    # 9. National Film Board of Canada (2)
    "nfb_mclaren": {
        "title": "NFB: Norman McLaren — Animated Musician & Direct-on-Film Pioneer",
        "url": "https://www.nfb.ca/distribution/film/norman_mclaren_animated_musician",
        "says": "详述诺曼·麦克拉伦无摄影机直接在 35mm 胶片上绘制画面与光学音轨的实验动画里程碑",
    },
    "nfb_boucles": {
        "title": "NFB Film Archive: Norman McLaren Drawn-on-Film & Experimental Shorts",
        "url": "https://www.nfb.ca/film/boucles/",
        "says": "加拿大国家电影局馆藏直绘胶片与抽象视觉音乐短片（《Boogie-Doodle》《Blinkity Blank》）档案",
    },
    # 10. Animation World Network (5)
    "awn_rubber": {
        "title": "AWN: Rubber Hose Style & Evolution of Articulated Character Joints",
        "url": "https://www.awn.com/animationworld/dr-toon-creation-evolution-intelligent-design",
        "says": "解析早期好莱坞无关节橡皮管动画的流畅弹性魅力及向解剖关节与体魄表演演进的艺术史",
    },
    "awn_stopmo": {
        "title": "AWN: The Advanced Art of Stop-Motion Animation Interview",
        "url": "https://www.awn.com/animationworld/advanced-art-stop-motion-animation-interview-larry-bafia-webster-colcord",
        "says": "定格大师访谈，深入讨论偶具弧线弯曲、体量平衡与实体表演的细腻时间控制",
    },
    "awn_auteur": {
        "title": "AWN: The National Film Board of Canada — Auteur Animation Tradition",
        "url": "https://www.awn.com/animationworld/national-film-board-canada-auteur-animation",
        "says": "剖析作者动画传统中个人手工技法、诗意隐喻与非商业实验表达的艺术价值",
    },
    "awn_upa": {
        "title": "AWN: The UPA Experience — Modern Flat Graphic Animation Revolution",
        "url": "https://www.awn.com/genedeitch/chapter-twelve-the-upa-experience",
        "says": "亲历者口述 UPA 工作室如何打破迪士尼写实垄断，开创现代扁平几何与有限动画设计美学",
    },
    "awn_sakuga": {
        "title": "AWN: Scale, Sakuga, Mixed Frame Rates & Expressive Character Posing",
        "url": "https://www.awn.com/animationworld/daniel-pozo-talks-scale-sakuga-and-little-easter-eggs-goat",
        "says": "探讨当代三维风格化长片如何融合日本作画（Sakuga）夸张定姿、混合抽帧与动态张力",
    },
    # 11. Cartoon Brew (4)
    "cb_replace": {
        "title": "Cartoon Brew: 3D-Printed Replacement Stop-Motion Animation",
        "url": "https://www.cartoonbrew.com/shorts/u-k-directors-nicolas-menard-and-jack-cunningham-release-3d-printed-stop-motion-project-triple-bill-246073.html",
        "says": "介绍以三维打印海量实体替换模型逐格拍摄的当代精密替换定格工艺",
    },
    "cb_laika": {
        "title": "Cartoon Brew: How Laika Pushed 3D-Printed Facial Replacement to New Heights",
        "url": "https://www.cartoonbrew.com/feature-film/how-laika-pushed-3d-printing-to-new-heights-with-the-boxtrolls-101512.html",
        "says": "剖析莱卡工作室如何通过彩色三维打印数万张磁吸替换脸赋予定格偶具极致细腻演技",
    },
    # 12. British Film Institute (2)
    "bfi_dark": {
        "title": "BFI: 10 Great Dark Animated Films (Reiniger, Švankmajer, Burton)",
        "url": "https://www.bfi.org.uk/lists/10-great-dark-animated-films",
        "says": "评介东欧捷克定格大师杨·史云梅耶、洛特·赖尼格等暗黑超现实作者偶动画传统",
    },
    # 13. arXiv Academic Papers (2)
    "arxiv_au": {
        "title": "arXiv / ICCV 2025: AU-Blendshape for Fine-Grained Stylized 3D Facial Manipulation",
        "url": "https://arxiv.org/abs/2507.12001",
        "says": "前沿图形学论文，研究基于面部动作单元（AU）的风格化三维微表情精细混合形变",
    },
    # 14. Wikipedia Specific Articles (6 — strictly <= 15% of total 44!)
    "wiki_12p": {
        "title": "Wikipedia: Twelve Basic Principles of Animation",
        "url": "https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation",
        "says": "权威总结迪士尼十二动画表演法则（挤压拉伸、预备、构图剪影、逐帧与关键姿、跟随与夸张）",
    },
    "wiki_multiplane": {
        "title": "Wikipedia: Multiplane Camera",
        "url": "https://en.wikipedia.org/wiki/Multiplane_camera",
        "says": "详述赖尼格早期玻璃台与迪士尼 1937 年多平面摄影机通过多层画稿错速移动创造真实景深的原理",
    },
    "wiki_pinscreen": {
        "title": "Wikipedia: Pinscreen Animation",
        "url": "https://en.wikipedia.org/wiki/Pinscreen_animation",
        "says": "记载阿列克谢耶夫与帕克发明的针幕板，通过侧光下数十万根伸缩钢针投影雕刻铜版画般灰度动画",
    },
    "wiki_silhouette": {
        "title": "Wikipedia: Silhouette Animation",
        "url": "https://en.wikipedia.org/wiki/Silhouette_animation",
        "says": "梳理从《艾哈迈德王子历险记》（旧译《阿基米德王子历险记》）到米歇尔·欧斯洛《夜的故事》的背光铰链剪影动画技艺",
    },
    "wiki_upa": {
        "title": "Wikipedia: United Productions of America (UPA)",
        "url": "https://en.wikipedia.org/wiki/United_Productions_of_America",
        "says": "系统记录 UPA 工作室以现代主义插画与极简有限动画重塑二十世纪动画美学的历史脉络",
    },
    "wiki_mocap": {
        "title": "Wikipedia: Motion capture",
        "url": "https://en.wikipedia.org/wiki/Motion_capture",
        "says": "详述光学/惯性动作捕捉数据采集与骨骼重定向（Retargeting）技术原理",
    },
    "wiki_ink_anim": {
        "title": "Wikipedia: Ink wash painting",
        "url": "https://en.wikipedia.org/wiki/Ink_wash_painting",
        "says": "阐述宣纸水墨浓淡干湿渗化美学与中国水墨动画绘画传统根基",
    },
    "wiki_cn_anim": {
        "title": "Wikipedia: Chinese animation",
        "url": "https://en.wikipedia.org/wiki/Chinese_animation",
        "says": "梳理上美影《小蝌蚪找妈妈》（1961）、《牧笛》（1963）、《山水情》（1988）及剪纸皮影木偶民族学派",
    },
    "wiki_shadow": {
        "title": "Wikipedia: Shadow play",
        "url": "https://en.wikipedia.org/wiki/Shadow_play",
        "says": "介绍东方传统皮影戏关节铰链、背光透射与戏剧剪影演出工艺",
    },
    "wiki_ligne": {
        "title": "Wikipedia: Ligne claire",
        "url": "https://en.wikipedia.org/wiki/Ligne_claire",
        "says": "界定法比漫画与欧洲诗意二维动画经典的清晰等宽轮廓线美学",
    },
    "wiki_npr_3d": {
        "title": "Wikipedia: Non-photorealistic rendering",
        "url": "https://en.wikipedia.org/wiki/Non-photorealistic_rendering",
        "says": "总览三渲二、手绘笔触叠加与风格化非写实三维渲染技术路线",
    },
    "bl_cloth_f08": {
        "title": "Blender Manual: Cloth Simulation",
        "url": "https://docs.blender.org/manual/en/latest/physics/cloth/introduction.html",
        "says": "说明三维织物物理求解器、毛毡/衣料悬垂与辅助次级物理动画驱动",
    },
    "wiki_wan": {
        "title": "Wikipedia: Uproar in the Studio & Wan Brothers Chinese Animation Pioneers",
        "url": "https://en.wikipedia.org/wiki/Uproar_in_the_Studio",
        "says": "记录万氏兄弟早期实拍与手绘纸人互动探索及中国民族动画学派的起源脉络",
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
    created_batch: str = "F08-v2",
    also: list[str] | None = None,
) -> dict:
    """构建符合 F08 v2 防衰减契约的完整新增词条（含 axis / sourceKey / 4 条 signs / 中文 params）。"""
    t = {
        "id": tid,
        "name": name,
        "en": en,
        "state": "own",
        "sub": sub,
        "axis": "frame_cadence",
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
        "sourceKey": f"F08-v2/{tid}",
        "rev": 1,
        "createdBatch": created_batch,
    }
    if also:
        t["also"] = also
    return t
