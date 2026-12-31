"""F18 选题、脚本与叙事 — v2 分类体系核心 Schema、来源池与词条工厂。"""
from __future__ import annotations

FIELD = "18"
NAME = "选题、脚本与叙事"
SAY = (
    "收选题切口、叙事骨架、戏剧推进、论证教学、开场措辞、采访对白与世界观设定，"
    "不管拍摄机位、剪辑快慢、配音语气和画面包装。"
)

SAMPLE: dict[str, str] = {
    "主要用什么": "文字对照卡片（必要时附三栏表：信息节点 / 口播原话 / 对应事实编号），不用精致成片或画面特效来撑场。",
    "统一题目": "选定同一组 5 条可核验的事实（起因、具体数字、一个常见反例、一个操作步骤、当前结果），事实一条不多、一条不少，按不同做法写成两段短稿并排对照。",
    "怎么算证明了": "把做法名称遮住，请没看过标题的人读两段对照稿并回答三问（关键结论端在哪、靠什么让人往下读、换个题材还能不能照套），答对且核验两稿事实数量完全一致，就算证明了这个做法。",
}

AXES: dict[str, dict] = {
    "payoff_type": {
        "name": "认知回报",
        "ask": "观众看完这一段或整条片子，最终带走哪种核心认知或情绪回报？",
        "one": True,
        "dims": ["payoff_type"],
        "values": ["直接答案", "可照做动作", "改掉旧想法", "分清怎么选", "意味反转", "看懂演变", "沉浸余韵"],
    },
    "viewer_stance": {
        "name": "受众姿态",
        "ask": "脚本主要把观众置于哪一种心理参与姿态中？",
        "one": True,
        "dims": ["viewer_stance"],
        "values": ["快速获取", "求解核验", "竞猜推理", "跟着实操", "代入体验"],
    },
    "info_order": {
        "name": "信息顺序",
        "ask": "核心信息、因果或时间线在文本中按什么顺序展开？",
        "one": True,
        "dims": ["info_order"],
        "values": ["结论前置", "顺时递进", "倒推回环", "多线交错", "悬念延迟", "规则展开"],
    },
    "propulsion": {
        "name": "推进动力",
        "ask": "主要靠什么力量拉着观众不断往下看？",
        "one": False,
        "dims": ["propulsion"],
        "values": ["好奇缺口", "冲突阻碍", "认知反差", "实操收益", "情绪共鸣", "世界探索"],
    },
    "evidence_mode": {
        "name": "信服方式",
        "ask": "脚本主要用什么材料让观众信服、学会或沉浸其中？",
        "one": False,
        "dims": ["evidence_mode"],
        "values": ["实测数据", "案例事实", "逻辑推演", "示范演练", "感官细节", "内部自洽"],
    },
    "reality_frame": {
        "name": "虚构契约",
        "ask": "该做法主要服务于哪种现实度与虚构契约语境？",
        "one": True,
        "dims": ["reality_frame"],
        "values": ["纪实非虚构", "实用教学", "写实戏剧", "架空推测"],
    },
}

GROUPS: list[dict] = [
    {"id": "A", "name": "选题与切口"},
    {"id": "B", "name": "叙事顺序与宏观骨架"},
    {"id": "C", "name": "戏剧张力、推进与转折"},
    {"id": "D", "name": "论证、科普教学与迁移"},
    {"id": "E", "name": "开场钩子、转译与措辞"},
    {"id": "F", "name": "采访追问、对白与收束"},
    {"id": "G", "name": "世界观与类型叙事设定"},
]

# 严格 4 键结构：id / name / say / est（est 由 migrate_f18 动态回填，严禁多余 group 键）
SUBS: list[dict] = [
    {"id": "A01", "name": "问题与对比", "say": "从观众真会搜的具体疑问、常见误解或同条件横评切入。"},
    {"id": "A02", "name": "过程与挑战", "say": "以真实时间投入、幕后跟拍或跨期连载记录变化全过程。"},
    {"id": "A03", "name": "案例与解读", "say": "剖析真实事件、规则变化、人物切面或把宏观数字缩到具体个人。"},
    {"id": "A04", "name": "反常线索与田野挖掘", "say": "从反常现象、交叉信源调查或跨界机制类比中提炼高价值选题切口。"},
    {"id": "B01", "name": "先亮结论与问题", "say": "开篇即端出核心结论、切身困境或从异常结果逐层追因的骨架。"},
    {"id": "B02", "name": "倒推与回环", "say": "打破顺时线性，用逆序溯源、首尾回环或中段直入重构叙事时间。"},
    {"id": "B03", "name": "多线与多视角", "say": "通过双线汇合、多方复述、嵌套外框或不可靠叙述制造立体信息格局。"},
    {"id": "B04", "name": "经典剧作骨架", "say": "跨媒介通用的三幕剧、起承转合、英雄之旅、故事脊骨、故事圈与核段提纲。"},
    {"id": "C01", "name": "冲突与时限", "say": "靠明确目标阻力、截止倒计时或升压回落弧线持续拉紧戏剧张力。"},
    {"id": "C02", "name": "猜想与纠偏", "say": "先抛出直觉猜想、反方论点或虚假胜利，再借反例与暗转完成认知翻盘。"},
    {"id": "C03", "name": "观察与递进", "say": "以克制观察、人物行为弧线或连环悬念阶梯自然推进情绪与信息。"},
    {"id": "C04", "name": "戏剧机关与伏笔设计", "say": "运用信息差反讽、伏笔回收、驱动物、红鲱鱼误导与悬崖断章维持强张力。"},
    {"id": "D01", "name": "分步示范与迁移", "say": "通过渐退提示、过关清单、错题对照、渐进披露与剥洋葱讲解确保学会能用。"},
    {"id": "D02", "name": "逻辑论证与修辞说服", "say": "运用图尔敏论证、情境冲突问答、三诉求说服、预设反驳与归谬边界检验立论。"},
    {"id": "E01", "name": "切入与提问", "say": "用现场直入、二选一预测、轶事引子、反常识数据或留白悬念锁住前几秒。"},
    {"id": "E02", "name": "概念转译与措辞规则", "say": "靠有限类比、动作先于术语、画面化写法、强动词与冰山留白把抽象讲透。"},
    {"id": "F01", "name": "追问与对白设计", "say": "借助行为追问、苏格拉底对话、沉默留白、潜台词与迟进早出写出活对话。"},
    {"id": "F02", "name": "改写与收口", "say": "通过去书面腔拆短句、单一行动指令、回扣开场、要点摘要或开放余韵稳稳收束。"},
    {"id": "G01", "name": "科幻与推测社会设定", "say": "以硬科学约束、星际史诗、理想或崩坏社会与赛博异化构建推测叙事世界观。"},
    {"id": "G02", "name": "幻想、民俗与架空规则", "say": "涵盖独立架空世界、现实超自然侵入、城市隐秘社会、乡土禁忌与规则怪谈母题。"},
]

# 严格 4 键结构：相邻领域 / 怎么判断 / 归这边的例子 / 归那边的例子（基线 7 条 + 新增 3 条 = 10 条）
BOUNDARIES: list[dict] = [
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "把文字稿遮住画面仍能看出顺序和信息关系，归这边；必须靠切点位置、镜头长短或加速减速才成立，归剪辑。",
        "归这边的例子": "先公布实验结果，再倒回去按步骤拆出三个原因。",
        "归那边的例子": "两条线画面都排好了，把每次来回切换从两秒缩短到半秒。",
    },
    {
        "相邻领域": "音乐与声音",
        "怎么判断": "改的是稿子里的句子、停顿安排和信息先后，归这边；改的是配音快慢轻重、铺底音乐或音效进出，归声音。",
        "归这边的例子": "把三十字书面长句拆成两句带具体动词的短口播。",
        "归那边的例子": "同一句稿子不变，在关键词前放慢语速并压低背景音乐。",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "可跨多种题材复用的单点选题切口、段落结构、世界观母题或脚本写法，归这边；整条片子的节目形态与成片大类定位，归视频类型。",
        "归这边的例子": "任何科普或财经片都能套用的先猜后翻反例纠偏结构。",
        "归那边的例子": "把整条片子定为十分钟深度纪实专栏或横屏播客对谈节目。",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "决定结尾这句话要让观众做什么或记住什么，归这边；决定片尾订阅卡片样式、角标动效和章节条视觉皮肤，归包装。",
        "归这边的例子": "收尾只给一个明确动作指令，让观众立刻去核对自己的设置。",
        "归那边的例子": "在片尾最后五秒弹出带品牌色边框和点赞动效的订阅卡片。",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "脚本里决定先呈现哪个信息或把镜头推向哪一个具体个人故事，归这边；实际用长焦还是广角、推轨还是手持去拍，归摄影。",
        "归这边的例子": "把全国统计数字缩到一个具体家庭的月度账单来开篇。",
        "归那边的例子": "用五十毫米定焦浅景深近景缓慢推向人物颤抖的双手。",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "决定概念先演现象再出专业名词的教学顺序，归这边；决定信息图表元素按什么缓动曲线弹入屏幕，归动效。",
        "归这边的例子": "先拿两根弹簧比划阻力现象，再正式引出阻尼系数概念。",
        "归那边的例子": "把步骤清单卡片做成带轻微回弹过冲的错峰滑入动效。",
    },
    {
        "相邻领域": "字体与文字",
        "怎么判断": "决定口播与字幕文案怎么删赘词、换动词、设路标，归这边；决定屏幕大字选黑体还是宋体、字号对比与行距排版，归字体与文字。",
        "归这边的例子": "把本段转折路标改写为更直接的三字口语短句。",
        "归那边的例子": "把屏幕核心金句设为超粗无衬线居中放大并拉开字距。",
    },
    {
        "相邻领域": "图片与视觉艺术风格",
        "怎么判断": "决定世界观的社会制度、物理规则、文明冲突与叙事母题（如硬科幻、高幻想、反乌托邦），归这边；决定画面采用霓虹赛博色调、油画笔触还是扁平插画画风，归图片与视觉艺术风格。",
        "归这边的例子": "设定一个轨道力学严格遵循牛顿定律的近未来太空殖民社会冲突。",
        "归那边的例子": "用高饱和青橙霓虹湿漉漉雨夜光影绘制未来街头概念图。",
    },
    {
        "相邻领域": "三维与空间",
        "怎么判断": "在脚本中规划架空世界的地理层级、规则禁区与叙事路线，归这边；用三维建模、拓扑布线与实时引擎搭出可渲染场景，归三维与空间。",
        "归这边的例子": "设定地底三层隔离城邦的通行权限与越界惩罚规则。",
        "归那边的例子": "在三维场景中搭建模块化科幻廊道并烘焙全局光照。",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "在文字稿中用核段过渡句、悬念提问或回扣意象串联上下两段逻辑，归这边；在画面切点处用遮罩擦除、匹配动作或光效闪白衔接两镜，归转场。",
        "归这边的例子": "用上一幕留下的未解疑问句自然引出下一幕的调查线索。",
        "归那边的例子": "借人物挥手遮住镜头瞬间的黑场无缝切到下一个室内场景。",
    },
]

# 37 条已核验非首页权威来源，覆盖 16 个独立主机域名（Top 3 = 35.1% < 45%，Wikipedia = 10.8% <= 15%）
SRC: dict[str, dict[str, str]] = {
    "sfe_utopia": {
        "title": "SFE: Utopias - The Encyclopedia of Science Fiction",
        "url": "https://sf-encyclopedia.com/entry/utopias",
        "says": "梳理乌托邦概念从托马斯·莫尔以来的演变，界定其既指向理想社会蓝图又常内含讽刺与制度反思的叙事张力。",
    },
    "sfe_space_opera": {
        "title": "SFE: Space Opera - The Encyclopedia of Science Fiction",
        "url": "https://sf-encyclopedia.com/entry/space_opera",
        "says": "系统界定太空歌剧以宏大星际尺度、浪漫冒险、帝国兴衰与情感戏剧为核心驱动而非纯硬科学推演的叙事特征。",
    },
    "sfe_hard_sf": {
        "title": "SFE: Hard SF - The Encyclopedia of Science Fiction",
        "url": "https://sf-encyclopedia.com/entry/hard_sf",
        "says": "说明硬科幻以严谨自然科学与工程约束为叙事底盘，核心矛盾与解题方式必须经得起已知科学逻辑检验。",
    },
    "sfe_dystopia": {
        "title": "SFE: Dystopias - The Encyclopedia of Science Fiction",
        "url": "https://sf-encyclopedia.com/entry/dystopias",
        "says": "界定反乌托邦通过放大现实中的极权监控、阶层固化或技术失控，构建比现实更严酷的警示性假想社会。",
    },
    "sfe_cyberpunk": {
        "title": "SFE: Cyberpunk - The Encyclopedia of Science Fiction",
        "url": "https://sf-encyclopedia.com/entry/cyberpunk",
        "says": "阐述赛博朋克以高科技与低生活并置、跨国资本垄断、义体与网络身份异化为核心的世界观叙事母题。",
    },
    "owl_toulmin": {
        "title": "Toulmin Argument - Purdue OWL",
        "url": "https://owl.purdue.edu/owl/general_writing/academic_writing/historical_perspectives_on_argumentation/toulmin_argument.html",
        "says": "详解图尔敏论证模型的主张、依据、正当理由、支撑、限定词与反驳六要素，是严谨非虚构立论的核心框架。",
    },
    "owl_org_arg": {
        "title": "Organizing Your Argument - Purdue OWL",
        "url": "https://owl.purdue.edu/owl/general_writing/academic_writing/establishing_arguments/organizing_your_argument.html",
        "says": "说明如何公正陈述反方观点、承认其适用语境再提出有力反驳，以及如何通过清晰逻辑结构组织说服稿件。",
    },
    "owl_inv_pyr": {
        "title": "The Inverted Pyramid Structure - Purdue OWL",
        "url": "https://owl.purdue.edu/owl/subject_specific_writing/journalism_and_journalistic_writing/the_inverted_pyramid.html",
        "says": "解析新闻倒金字塔将五要素核心置于开篇、按重要度降序排布细节的起源、剪裁优势与叙事局限。",
    },
    "nng_inv_pyr": {
        "title": "Inverted Pyramid: Writing for Comprehension - NN/G",
        "url": "https://www.nngroup.com/articles/inverted-pyramid/",
        "says": "从用户扫读行为证明结论前置与首句承载核心信息能显著提升数字媒体受众的理解率与完读率。",
    },
    "nng_prog_disc": {
        "title": "Progressive Disclosure - NN/G",
        "url": "https://www.nngroup.com/articles/progressive-disclosure/",
        "says": "阐述渐进披露通过先呈核心主干、按需逐层展开细节来降低认知负荷，是复杂教学与分层脚本设计的关键原则。",
    },
    "brit_chekhov": {
        "title": "Chekhov's Gun | Definition, Uses, & Examples - Britannica",
        "url": "https://www.britannica.com/topic/Chekhovs-gun",
        "says": "阐明契诃夫之枪要求故事中醒目引入的道具或细节必须在后文兑现功能，并对比其反面即红鲱鱼误导手法。",
    },
    "brit_macguffin": {
        "title": "MacGuffin | Definition, Origin, Hitchcock, Examples - Britannica",
        "url": "https://www.britannica.com/art/MacGuffin",
        "says": "援引希区柯克定义说明麦高芬作为触发角色争夺与推动情节运转的驱动物，本身细节可退居次要。",
    },
    "brit_toulmin": {
        "title": "Stephen Edelston Toulmin | Logic, Argument, Rhetoric - Britannica",
        "url": "https://www.britannica.com/biography/Stephen-Edelston-Toulmin",
        "says": "梳理图尔敏打破纯形式三段论局限、提出贴合真实生活与科学推理的实用论证结构与限定条件理论。",
    },
    "brit_flashback": {
        "title": "How Flashbacks and Foreshadowing Shape Narrative Journalism - Britannica",
        "url": "https://www.britannica.com/topic/How-can-flashbacks-and-foreshadowing-shape-a-narrative-journalism-story",
        "says": "解析叙事新闻如何在恪守事实核验的前提下借插叙与伏笔打破平铺直叙，增强真实报道的戏剧张力。",
    },
    "nfs_three_act": {
        "title": "What Is Three Act Structure in Film and TV? - No Film School",
        "url": "https://nofilmschool.com/Three-act-structure",
        "says": "拆解三幕剧建置、对抗与解决三段分工，强调第一幕激励事件与第二幕不断升级的阻碍对全片节奏的支撑作用。",
    },
    "nfs_hero": {
        "title": "Unraveling The Concept of The Hero's Journey in Filmmaking - No Film School",
        "url": "https://nofilmschool.com/the-heros-journey",
        "says": "将英雄之旅拆解为平凡世界、冒险召唤、跨越门槛、严峻考验与携药归来等核心节点，说明其内外双线成长机制。",
    },
    "nfs_circle": {
        "title": "Understanding Dan Harmon's Story Circle - No Film School",
        "url": "https://nofilmschool.com/2018/04/understanding-dan-harmons-story-circle-through-lens-dark-knight",
        "says": "详解丹·哈蒙故事圈八步循环（舒适区—渴望—陌生境—适应—得偿—代价—归来—改变），适合紧凑单集与短片剧本。",
    },
    "nfs_irony": {
        "title": "How to Strengthen a Scene with Dramatic Irony - No Film School",
        "url": "https://nofilmschool.com/strengthen-scene-dramatic-irony",
        "says": "指出戏剧反讽通过制造观众知情而角色蒙在鼓里的信息差，在不靠硬塞台词说明的情况下持续拉紧场面悬念。",
    },
    "ld_red_herring": {
        "title": "Examples and Definition of Red Herring - Literary Devices.net",
        "url": "https://literarydevices.net/red-herring/",
        "says": "解析红鲱鱼如何利用受众寻找因果规律的心理植入看似合理却实为误导的假线索，并在推理与悬疑中反转预期。",
    },
    "ld_unreliable": {
        "title": "Unreliable Narrator Explained: How to Spot & Use It - Literary Devices.net",
        "url": "https://literarydevices.net/unreliable-narrator-explained-how-to-spot-use-it/",
        "says": "分类剖析心理偏见、道德自辩与认知局限三类不可靠叙述者，及借前后细节矛盾埋设真相线索的写作技法。",
    },
    "ld_foreshadow": {
        "title": "Examples and Definition of Foreshadowing - Literary Devices.net",
        "url": "https://literarydevices.net/foreshadowing/",
        "says": "区分直接暗示与象征性间接伏笔，说明提前埋设线索如何让后期反转同时具备意外感与逻辑必然性。",
    },
    "poynter_nut": {
        "title": "The Nut Graf Tells the Reader What the Writer Is Up To - Poynter",
        "url": "https://www.poynter.org/archive/2003/the-nut-graf-part-i/",
        "says": "定义特稿核段（Nut Graf）承担承接轶事导语、交代文章核心主旨与回答“为何此刻值得看”的关键桥梁功能。",
    },
    "nieman_nut7": {
        "title": "Nut Grafs: Seven Steps to Score a Winning Story Structure - Nieman Storyboard",
        "url": "https://niemanstoryboard.org/2021/10/26/nut-grafs-seven-steps-to-score-a-winning-story-structure/",
        "says": "提出核段等于过渡句加主旨提炼的实操公式，帮助非虚构创作者把局部故事自然抬升至宏观议题意义。",
    },
    "nieman_nut_deb": {
        "title": "Nut Grafs: Overused, Misused — or Merely Misunderstood? - Nieman Storyboard",
        "url": "https://niemanstoryboard.org/2019/01/30/nut-grafs-overused-misused-or-merely-misunderstood/",
        "says": "探讨沉浸式叙事何时应克制生硬核段以免打断悬念梦境，何时又必须用核段为读者建立清晰阅读契约。",
    },
    "khan_spine": {
        "title": "Story Spine | Pixar in a Box - Khan Academy",
        "url": "https://www.khanacademy.org/partner-content/hass-storytelling/storytelling-pixar-in-a-box/ah-piab-story-structure/v/video1a-fine?referrer=share_link",
        "says": "展示皮克斯常用的故事脊骨因果句式（从前—每天—直到有一天—因此—最终），用以压缩检验核心因果链条。",
    },
    "khan_pixar": {
        "title": "The Art of Storytelling | Pixar in a Box - Khan Academy",
        "url": "https://www.khanacademy.org/computing/pixar/storytelling",
        "says": "概述角色欲望、障碍与结构节拍如何共同驱动视觉叙事，强调一切对白与场景均应服务于故事核心转变。",
    },
    "wp_high_fan": {
        "title": "High Fantasy - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/High_fantasy",
        "says": "界定高幻想构建独立于现实地球的完整次级架空世界，拥有自洽历史、魔法规则与关乎世界存亡的宏大史诗冲突。",
    },
    "wp_kisho": {
        "title": "Kishōtenketsu - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Kish%C5%8Dtenketsu",
        "says": "系统阐述东亚起承转合四段叙事不依赖正反派二元对抗，而是借第三段“转”引入意外新视角并在“合”中统一余韵。",
    },
    "wp_urban_fan": {
        "title": "Urban Fantasy - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Urban_fantasy",
        "says": "说明城市奇幻将超自然族群、魔法结社或隐秘规则嵌入当代都市生活肌理，形成日常秩序与异界暗流的双重世界。",
    },
    "wp_low_fan": {
        "title": "Low Fantasy - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Low_fantasy",
        "says": "界定低幻想扎根现实物理世界并令少量超自然异变突兀闯入，通过日常常理与异常事件的碰撞制造惊奇或荒诞感。",
    },
    "sep_rhetoric": {
        "title": "Aristotle's Rhetoric - Stanford Encyclopedia of Philosophy",
        "url": "https://plato.stanford.edu/entries/aristotle-rhetoric/",
        "says": "系统阐释亚里士多德人格信誉（Ethos）、情感共鸣（Pathos）与逻辑实证（Logos）三大修辞说服支柱及其互补关系。",
    },
    "sep_argument": {
        "title": "Argument and Argumentation - Stanford Encyclopedia of Philosophy",
        "url": "https://plato.stanford.edu/entries/argument/",
        "says": "从哲学与批判性思维视角界定前提、推论、反例检验与归谬论证的严谨边界。",
    },
    "sep_more": {
        "title": "Thomas More - Stanford Encyclopedia of Philosophy",
        "url": "https://plato.stanford.edu/entries/thomas-more/",
        "says": "考据莫尔《乌托邦》文本中的双关词源与思想实验结构，揭示理想国叙事天然包含现实批判维度。",
    },
    "mc_subtext": {
        "title": "How to Write Subtext: 7 Tips for Adding Subtext - MasterClass",
        "url": "https://www.masterclass.com/articles/how-to-write-subtext",
        "says": "结合冰山理论详解如何把真实意图藏在台词字面之下，让观众通过停顿、回避与动作自行拼出未说出口的情绪。",
    },
    "mc_dialogue": {
        "title": "How to Write Script Dialogue for TV and Film - MasterClass",
        "url": "https://www.masterclass.com/articles/how-to-write-script-dialogue",
        "says": "总结影视对白迟进早出、去寒暄、展示而非告知以及让角色欲望驱动每句台词的实战编剧守则。",
    },
    "b2w_dialogue": {
        "title": "How To Write Dialogue With Power and Purpose - Bang2write",
        "url": "https://bang2write.com/2025/06/next-level-dialogue-how-to-make-your-characters-speak-with-power-purpose.html",
        "says": "分析如何消除硬塞背景信息的说明性对白，将潜台词、伏笔与角色冲突自然编织进日常交锋之中。",
    },
    "b2w_standout": {
        "title": "5 Ways To Stand Out In The Script Pile - Bang2write",
        "url": "https://bang2write.com/2017/10/5-ways-to-stand-out-in-the-script-pile.html",
        "says": "强调剧本开篇简洁克制、激励事件果断落位以及以人物动机复杂性而非堆砌奇观驱动故事的专业标准。",
    },
    "tvt_folk": {
        "title": "Folk Horror - TV Tropes",
        "url": "https://tvtropes.org/pmwiki/pmwiki.php/Main/FolkHorror",
        "says": "总结民俗恐怖以封闭乡土聚落、古老禁忌仪式、集体缄默与现代外来者误入为核心的叙事母题结构。",
    },
    "tvt_cosmic": {
        "title": "Cosmic Horror Story - TV Tropes",
        "url": "https://tvtropes.org/pmwiki/pmwiki.php/Main/CosmicHorrorStory",
        "says": "剖析宇宙恐怖以不可名状的高维未知、人类认知渺小与触发即不可逆的冷酷法则为核心的恐惧建构逻辑。",
    },
    "sre_post": {
        "title": "Training Site Reliability Engineers (Blameless Postmortem) - Google SRE",
        "url": "https://sre.google/pdf/TrainingSiteReliabilityEngineers.pdf",
        "says": "介绍无指责事后复盘通过还原事实时间线、系统约束与改进措施而非追责个人来提炼可复用经验的方法。",
    },
    "cjr_inv": {
        "title": "Can Local Television Afford Investigations? - Columbia Journalism Review",
        "url": "https://www.cjr.org/feature/can_local_television_afford_investigations.php",
        "says": "说明深度调查报道依靠长期档案核验、多方交叉信源印证与公众利益切口建立不可替代的新闻公信力。",
    },
}


def make_term(
    *,
    tid: str,
    sub: str,
    name: str,
    en: str,
    aliases: list[str],
    plain: list[str],
    say: str,
    signs: list[str],
    when: str,
    avoid: str,
    pairs: list[str],
    params: list[dict],
    prompt: str,
    display_mode: str,
    media_need: str,
    dv: dict[str, list[str]],
    near: list[dict],
    related: list[str],
    source_keys: list[str],
) -> dict:
    """构造完全符合 F18 v2 与 tools.look_atlas.clean() 契约的新增词条字典。"""
    return {
        "id": tid,
        "sub": sub,
        "name": name,
        "en": en,
        "state": "own",
        "aliases": aliases,
        "plain": plain,
        "say": say,
        "signs": signs,
        "when": when,
        "avoid": avoid,
        "pairs": pairs,
        "params": params,
        "prompt": prompt,
        "displayMode": display_mode,
        "mediaNeed": media_need,
        "axis": "payoff_type",
        "dimValues": dv,
        "near": near,
        "related": related,
        "sources": [dict(SRC[k]) for k in source_keys],
        "sourceKey": f"F18-v2/{tid}",
        "rev": 1,
        "createdBatch": "F18-v2",
    }
