"""F17 音乐与声音 — v2 分类体系核心 Schema、来源池与词条工厂。"""
from __future__ import annotations

FIELD = "17"
NAME = "音乐与声音"
SAY = (
    "面向视频与影视创作的全链路声音设计、情绪配乐、拟音与环境声景、人声旁白、"
    "音频降噪修复、混音平衡、空间混响与母带沉浸声场交付体系"
)

SAMPLE = {
    "主要用什么": "5–15 秒干湿双轨 A/B 对照试听音频、波形包络与频谱对比，必要时配合响度 LUFS 与真峰值 dBTP 读数",
    "统一题目": "同一段基础对白、动作或画面节奏下，对比未处理/默认版与施加目标声音技法或混音处理后的听感与信息清晰度差异",
    "怎么算证明了": "盲听即可清晰分辨前后差异（包络走势、空间纵深、声源定位、人声可懂度或响度稳定性），且不出现相位抵消、削波失真或虚假听感",
}

AXES: dict[str, dict] = {
    "envelope_profile": {
        "name": "时间包络",
        "ask": "这段声音在时间轴上呈现怎样的起音、保持与衰减形态？",
        "one": True,
        "dims": ["envelope_profile"],
        "values": ["瞬态冲击", "周期脉冲", "渐进演变", "持续铺底", "留白停顿"],
    },
    "diegetic_mode": {
        "name": "叙事声源",
        "ask": "声音在影片世界观中属于画内真实发声、画外叙事还是跨界工程层？",
        "one": True,
        "dims": ["diegetic_mode"],
        "values": ["画内写实", "画外叙事", "跨界声桥", "工程中性"],
    },
    "freq_focus": {
        "name": "频段焦点",
        "ask": "该技法或声音元素主要作用于哪些核心频率区间？",
        "one": False,
        "dims": ["freq_focus"],
        "values": ["超低与低频", "中频人声区", "高频明亮度", "全频段平衡"],
    },
    "sync_relation": {
        "name": "声画耦合",
        "ask": "声音与画面剪辑点、动作帧或节拍网格之间的时间绑定紧密度如何？",
        "one": True,
        "dims": ["sync_relation"],
        "values": ["帧级强同步", "乐句节拍齐", "氛围弱耦合", "全局工程层"],
    },
    "production_stage": {
        "name": "制作环节",
        "ask": "该词条主要发生在声音生产管线的哪一个专业阶段？",
        "one": True,
        "dims": ["production_stage"],
        "values": ["前期收音与备料", "编曲与声设创作", "精剪与修复整理", "混音与母带交付"],
    },
    "delivery_context": {
        "name": "终端语境",
        "ask": "该技法主要适配哪些播放终端、声学空间或内容形态？",
        "one": False,
        "dims": ["delivery_context"],
        "values": ["影院与大屏沉浸", "流媒体与中长视频", "手机竖屏与外放", "耳机与播客交互"],
    },
}

GROUPS: list[dict] = [
    {"id": "A", "name": "情绪配乐与音床", "say": "铺底音床、节拍律动、情绪推升与叙事动机配乐"},
    {"id": "B", "name": "拟音、音效与转场声设", "say": "写实动作拟音、过场冲击静默、界面声标与合成声设"},
    {"id": "C", "name": "环境声景与叙事声源", "say": "环境底声、空间透视、画内外声源转换与声画对位"},
    {"id": "D", "name": "人声旁白与对白演绎", "say": "旁白语态、重音气口、多人接话与后期补录演绎"},
    {"id": "E", "name": "降噪修复与音频清洁", "say": "底噪去混响、削波重建、频谱修补与人声环境剥离"},
    {"id": "F", "name": "混音平衡与空间混响", "say": "动态闪避、动态均衡、平行压缩、中侧处理与卷积/算法混响"},
    {"id": "G", "name": "母带交付与沉浸声场", "say": "单声道相位、唇形同步、真峰值响度母带、分轨交付与全景沉浸声"},
]

SUBS: list[dict] = [
    {"id": "A01", "group": "A", "name": "铺底音床与氛围长音", "say": "不抢对白的极简持续铺底、长音与留白器乐音床"},
    {"id": "A02", "group": "A", "name": "节拍律动与脉冲推进", "say": "建立剪辑步频与推进感的鼓组、切分、脉冲琶音与电子律动"},
    {"id": "A03", "group": "A", "name": "情绪推升与织体配乐", "say": "管弦渐强、悬念低音、主题配乐与副歌落版收束"},
    {"id": "A04", "group": "A", "name": "叙事动机与声画配乐", "say": "主导动机、音画同步点奏与张力休止反向预期"},
    {"id": "B01", "group": "B", "name": "写实动作与材质拟音", "say": "脚步、衣物材质摩擦、道具触碰与机械循环拟音"},
    {"id": "B02", "group": "B", "name": "过场冲击与静默落点", "say": "掠过声、预告渐强、倒放吸入、低频冲击、超低频下潜与留白静默"},
    {"id": "B03", "group": "B", "name": "界面反馈与品牌声标", "say": "界面提示音、打字数据反馈、拟物微交互与品牌声音标识"},
    {"id": "B04", "group": "B", "name": "合成声设与时间异化", "say": "颗粒合成纹理、极端时间拉伸异化与合成科幻脉冲声效"},
    {"id": "C01", "group": "C", "name": "环境底声与多层声景", "say": "房间底噪、外景环境底声、分距多层声景、空间声桥与群体背景杂声"},
    {"id": "C02", "group": "C", "name": "听觉视角与声像透视", "say": "主观听觉视角、远近纵深透视、声像左右定位与阻隔滤波听感"},
    {"id": "C03", "group": "C", "name": "叙事声源与跨界过渡", "say": "画内写实声源、声画跨界过渡、声画对位隐喻与扬声器介质化滤波"},
    {"id": "D01", "group": "D", "name": "旁白风格与麦位语态", "say": "纪实旁白、自然叙述、近麦亲密独白、新闻播报腔与高能主持语气"},
    {"id": "D02", "group": "D", "name": "节奏重音与气口表达", "say": "对比重音、戏剧停顿留白、语速情绪递进与气声弱读收尾"},
    {"id": "D03", "group": "D", "name": "多人对话与后期补录", "say": "双人接话、角色声线区分、双语嵌入、附和叠声、后期补录与近讲塑形"},
    {"id": "E01", "group": "E", "name": "底噪与混响瑕疵修复", "say": "宽带底噪、混响收干、风噪喷麦低切、房间底噪补缝与咔嗒口水音清除"},
    {"id": "E02", "group": "E", "name": "失真重建与人声剥离", "say": "削波重建、交流电哼声消除、频谱局部修补、人声分离与呼吸气口控制"},
    {"id": "F01", "group": "F", "name": "动态控制与频谱避让", "say": "对白闪避、齿音控制、动态压缩限幅、音色匹配、响度校准、动态均衡、平行压缩、瞬态塑形与中侧处理"},
    {"id": "F02", "group": "F", "name": "空间混响与延迟塑形", "say": "卷积脉冲空间匹配、算法混响、预延迟分离、早期反射景深与同步拍击延迟"},
    {"id": "G01", "group": "G", "name": "相位同步与多麦校准", "say": "单声道相位兼容、唇形同步校准、双麦时间对齐与梳状滤波抑制"},
    {"id": "G02", "group": "G", "name": "响度母带与分轨交付", "say": "真峰值限制、响度动态范围控制与多轨分干及国际版交付"},
    {"id": "G03", "group": "G", "name": "沉浸声场与双耳空间", "say": "双耳头相关传递函数渲染、全景声场编码与对象式三维顶置声场"},
]

BOUNDARIES: list[dict] = [
    {
        "相邻领域": "剪辑手法与节奏",
        "怎么判断": "只讲音频本身的设计、对白演绎、混音与响度交付归音乐与声音；剪辑点落位、声画轨道错切与镜头匹配结构归剪辑手法与节奏",
        "归这边的例子": "采集真实教堂脉冲响应做卷积混响匹配，或用侧链动态避让压低背景配乐托起旁白",
        "归那边的例子": "把下一场对话音轨左延提前 1.2 秒进入前镜尾部的 J 切，或踩鼓点硬切镜头",
    },
    {
        "相邻领域": "转场",
        "怎么判断": "只讲独立过场音效的声学频移、包络与低频设计归音乐与声音；把声音与画面运动、闪黑、甩镜绑定的镜头换场技法归转场",
        "归这边的例子": "设计一段音高由高到低滑过左右声像的多普勒掠过声或预告升调推升音",
        "归那边的例子": "用快速甩镜动态模糊配合声音引爆切往新场景的甩镜声画转场",
    },
    {
        "相邻领域": "视频包装与栏目",
        "怎么判断": "只讲品牌声音标识与界面微交互反馈音效的听觉质感归音乐与声音；片头片尾角标、人名条、花字与整套视觉包装系统归视频包装与栏目",
        "归这边的例子": "为软件教程制作清脆克制的机械按键提示音或三音节品牌声音标识",
        "归那边的例子": "为频道设计统一配色的常驻角标、左下人名条与章节隔断卡视觉模板",
    },
    {
        "相邻领域": "选题、脚本与叙事",
        "怎么判断": "只讲配乐主导动机、声源叙事视角与旁白语气演绎归音乐与声音；脱离听觉仍成立的选题策划、脚本大纲与台词撰稿归选题、脚本与叙事",
        "归这边的例子": "用近麦亲密独白搭配戏剧停顿留白与对比重音演绎关键金句",
        "归那边的例子": "在前期脚本中规划先抛悬念再三段反转的故事大纲与口播文案",
    },
    {
        "相邻领域": "动效与运动",
        "怎么判断": "只讲音频波形起音、保持衰减包络与节奏落点归音乐与声音；画面图形弹性曲线、缓动位移与动态排版运动归动效与运动",
        "归这边的例子": "调节瞬态塑形器延长鼓点起音冲击并配合节奏同步拍击延迟",
        "归那边的例子": "给图标入场设计回弹贝塞尔缓动曲线或给文字设置逐字弹性缩放动效",
    },
    {
        "相邻领域": "程序化视频与创意编程",
        "怎么判断": "只讲声音设计、混音处理与听觉工程归音乐与声音；读取实时频谱或音频波形信号驱动粒子、着色器或图形生成的算法归程序化视频与创意编程",
        "归这边的例子": "对录音轨执行傅里叶降噪、人声分离提取与 -14 LUFS 响度达标母带",
        "归那边的例子": "用实时音频 FFT 频段能量驱动环形径向频谱粒子与波动几何图形",
    },
    {
        "相邻领域": "视频类型与整片风格",
        "怎么判断": "只讲可跨题材复用的具体声音技法与工程参数归音乐与声音；决定整片题材定位与节目形态（如播客、伪纪录片、自然纪实）归视频类型与整片风格",
        "归这边的例子": "用房间底噪连续铺底填补对话剪口并校准双麦相位时间对齐",
        "归那边的例子": "将一部短片整体立项定位为观察式自然纪录片或竖屏知识科普栏目",
    },
    {
        "相邻领域": "视觉特效与合成",
        "怎么判断": "只讲合成音效、颗粒纹理与空间声景设计归音乐与声音；爆炸烟火、能量光束与写实粒子模拟等像素级画面特效归视觉特效与合成",
        "归这边的例子": "用颗粒合成与极端时间拉伸叠层制作巨兽低吼与科幻能量嗡鸣",
        "归那边的例子": "在合成软件中为实拍镜头叠加体积爆炸火焰、碎屑粒子与光晕反射",
    },
    {
        "相邻领域": "摄影与镜头语言",
        "怎么判断": "只讲远近声音纵深透视、阻隔滤波与主观听觉视角归音乐与声音；机位景别推拉、焦段景深与摄影机调度归摄影与镜头语言",
        "归这边的例子": "随着画面人物退入走廊，同步拉高早期反射占比并低通衰减高频模拟距离感",
        "归那边的例子": "现场使用长焦压缩空间景深并以缓慢推轨靠近受访者面部特写",
    },
    {
        "相邻领域": "动画艺术与表现形式",
        "怎么判断": "只讲音画同步点奏配乐与夸大拟音的声学设计归音乐与声音；逐帧作画表演、挤压拉伸形变与手绘美术媒介归动画艺术与表现形式",
        "归这边的例子": "用滑音长号与木琴拨弦逐帧点奏角色踮脚潜行和跌落动作",
        "归那边的例子": "以每秒 12 帧拍二手绘赛璐珞风格完成角色夸张挤压弹跳动画",
    },
]

# 40 条已核验非首页权威来源，覆盖 21 个独立主机域名（Wikipedia <= 15%，Top 3 < 35%）
SRC: dict[str, dict] = {
    "fs_stylepara": {
        "title": "Style Parameters in Film Sound - FilmSound.org",
        "url": "https://filmsound.org/bibliography/stylepara.pdf",
        "says": "系统梳理电影声音在空间透视、声源叙事层、节奏与音色质感维度的核心风格参数框架",
    },
    "fs_terms": {
        "title": "Film Sound Terminology Glossary - FilmSound.org",
        "url": "https://filmsound.org/terminology/sound-terms_x.htm",
        "says": "界定画内音、画外音、主观听觉、声桥与拟音等影视声音设计行业通用核心术语",
    },
    "fs_bordwell": {
        "title": "Film Art: Sound and Time (David Bordwell) - FilmSound.org",
        "url": "http://www.filmsound.org/filmart/bordwell3.htm",
        "says": "剖析声音与画面时间轴的同步/异步、忠实度与画内外声源跨界叙事转换机制",
    },
    "fs_scifi": {
        "title": "Sound Effects in Science Fiction and Horror Films - FilmSound.org",
        "url": "http://www.filmsound.org/articles/horrorsound/horrorsound.htm",
        "says": "探讨科幻与恐怖影片中非写实合成音效、超低频压迫与时间异化声景的构建原则",
    },
    "aud_loudness": {
        "title": "Loudness Normalization - Audacity Manual",
        "url": "https://manual.audacityteam.org/man/loudness_normalization.html",
        "says": "说明按感知响度 LUFS 与真峰值目标对视频及播客音轨执行标准化校准的方法",
    },
    "aud_normalize": {
        "title": "Normalize and Peak Level Control - Audacity Manual",
        "url": "https://manual.audacityteam.org/man/normalize.html",
        "says": "详述峰值归一化、直流偏移消除与保留多轨动态平衡的电平控制规范",
    },
    "aud_effects": {
        "title": "Built-in Audio Processing & Restoration Effects - Audacity Manual",
        "url": "https://manual.audacityteam.org/man/effect_menu_built_in.html",
        "says": "涵盖降噪、窄带陷波、去咔嗒、低通/高通滤波、动态压缩与时间拉伸基础处理链",
    },
    "sos_granular": {
        "title": "Granular Synthesis Techniques - Sound On Sound",
        "url": "https://www.soundonsound.com/techniques/granular-synthesis",
        "says": "详解将音频切分为毫秒级微粒并重构密度、音高与包络以创造演化氛围纹理的原理",
    },
    "sos_parallel": {
        "title": "Parallel Compression Explained - Sound On Sound",
        "url": "https://www.soundonsound.com/techniques/parallel-compression",
        "says": "阐释干声动态与重压缩湿声并联混合的原理，兼顾瞬态冲击与整体听觉厚度",
    },
    "sos_conv": {
        "title": "Waves IR1 Convolution Reverb Review - Sound On Sound",
        "url": "https://www.soundonsound.com/reviews/waves-ir1",
        "says": "实测解析脉冲响应（IR）采样与卷积混响如何还原真实物理空间的墙面反射与共振指纹",
    },
    "dol_cadence": {
        "title": "Music Theory Online: Chords and Cadences - Dolmetsch Online",
        "url": "https://www.dolmetsch.com/musictheory22.htm",
        "says": "说明和弦终止式（完全/半/阻隔终止）如何决定配乐乐句的张力悬置与干脆收束落版",
    },
    "dol_form": {
        "title": "A Practical Guide to Musical Composition & Motifs - Dolmetsch Online",
        "url": "https://www.dolmetsch.com/form.pdf",
        "says": "阐述短小乐思动机如何通过变奏、移调与再现支撑全片角色与主题叙事弧线",
    },
    "wp_foley": {
        "title": "Foley (Sound Design) - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Foley_(sound_design)",
        "says": "界定影视后期随画面同步表演录制的脚步、衣物与道具三大写实拟音分类与工艺流程",
    },
    "wp_mickey": {
        "title": "Mickey Mousing - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Mickey_Mousing",
        "says": "阐释配乐逐帧紧扣画面动作落点与物理方向的同步点奏传统及喜剧/动画应用",
    },
    "wp_ambi": {
        "title": "Ambisonics - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Ambisonics",
        "says": "说明球谐函数全向声场编码与解码机制，支持跨扬声器阵列与双耳渲染的三维空间声场",
    },
    "wp_ebur128": {
        "title": "EBU R 128 Loudness Standard - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/EBU_R_128",
        "says": "规范广播与流媒体综合响度（-23 LUFS）、响度范围（LRA）与真峰值（-1 dBTP）测量标准",
    },
    "wp_mos": {
        "title": "MOS (Filmmaking) & Post-Synced Dialogue - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/MOS_(filmmaking)",
        "says": "介绍无同期声拍摄段落及后续通过配音、拟音与 ADR 后期补录重建对白的工业传统",
    },
    "mdn_comp": {
        "title": "DynamicsCompressorNode - MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/DynamicsCompressorNode",
        "says": "精确定义阈值、膝点、压缩比、起音时间与释放时间等动态范围压缩与限幅核心参数",
    },
    "mdn_conv": {
        "title": "ConvolverNode (Linear Convolution Reverb) - MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/ConvolverNode",
        "says": "阐释将输入音频与空间脉冲响应缓冲区执行线性卷积以模拟真实混响环境的计算模型",
    },
    "mdn_biquad": {
        "title": "BiquadFilterNode (EQ, Notch & Low-pass Filters) - MDN Web Docs",
        "url": "https://developer.mozilla.org/en-US/docs/Web/API/BiquadFilterNode",
        "says": "详述低通、高通、带通、窄带陷波与搁架均衡器对隔墙听感、风噪与电流哼声的频谱滤波作用",
    },
    "dpa_prox": {
        "title": "Proximity Effect - InSync",
        "url": "https://www.sweetwater.com/insync/proximity-effect/",
        "says": "说明指向性话筒近距离拾音时低频显著抬升的物理成因，以及对近麦旁白浑厚度与风声的控制策略",
    },
    "dpa_dict": {
        "title": "Proximity Effect: How Mic Distance Affects Your Sound | LANDR Blog",
        "url": "https://blog.landr.com/proximity-effect/",
        "says": "解析话筒拾音距离变化对低频频响曲线与亲密感的影响，并给出高通切频与摆位缓解建议",
    },
    "shure_mic": {
        "title": "Microphone Techniques for Recording - Shure Educational Publications",
        "url": "https://www.shure.com/en-US/docs/education/Microphone-Techniques-for-Recording",
        "says": "系统传授 3:1 摆位准则、指向性选型与双麦拾音减少串麦梳状滤波与相位抵消的实务规范",
    },
    "shure_place": {
        "title": "Three Reasons Why Mic Placement Matters - Shure Insights",
        "url": "https://www.shure.com/en-EU/insights/three-reasons-why-mic-placement-matters",
        "says": "强调改变麦位与角度对室内直达声/反射声比、齿音控制及多段人声音色一致性的决定性作用",
    },
    "izo_vocal": {
        "title": "Vocal Pre-Mix Checklist & Cleanup - iZotope Learn",
        "url": "https://izotope.com/community/blog/vocal-pre-mix-checklist",
        "says": "整理混音前人声清洁标准流程：低切去轰、削口水音、控制呼吸气口、修削波与轻度去齿音",
    },
    "izo_algo": {
        "title": "Algorithmic Reverb: How to Create Space and Depth - iZotope Learn",
        "url": "https://izotope.com/community/blog/algorithmic-reverb",
        "says": "对比算法混响的衰减时间、扩散度与调制参数如何自由塑造非写实的风格化空间尾音",
    },
    "izo_predelay": {
        "title": "Reverb Pre-Delay Explained: Avoid Muddy Mixes - iZotope Learn",
        "url": "https://izotope.com/community/blog/reverb-pre-delay",
        "says": "阐释利用 15–60ms 预延迟拉干声与混响反射的距离，兼顾空间包裹感与对白清晰可懂度",
    },
    "mtm_ms": {
        "title": "Everything You Need to Know About Mid/Side Processing - Mastering The Mix",
        "url": "https://www.masteringthemix.com/blogs/learn/everything-you-need-to-know-about-mid-side-processing",
        "says": "详述将立体声拆分为居中单声道（Mid）与两侧差值（Side）独立调节宽度与单声道兼容性的原理",
    },
    "mtm_mseq": {
        "title": "How to Use Mid/Side EQ to Elevate Your Masters - Mastering The Mix",
        "url": "https://www.masteringthemix.com/blogs/learn/how-to-use-mid-side-eq-to-elevate-your-masters",
        "says": "讲解在背景音乐中削减 Mid 中心人声频段并适度提升 Side 宽度，避免压住居中旁白的实用技巧",
    },
    "fora_loud": {
        "title": "EBU R128 & ITU-R BS.1770 Loudness Normalization Explained - Fora Soft",
        "url": "https://www.forasoft.com/learn/audio-for-video/articles-audio/loudness-normalization-ebu-r128-bs1770-atsc-a85",
        "says": "对比 EBU R128、ITU-R BS.1770 与 ATSC A/85 三套广电与网络视频响度及真峰值合规限值",
    },
    "dvb_loud": {
        "title": "Loudness Measurement: ITU-R BS.1770, EBU R128 and ATSC A/85 - DVBControl",
        "url": "https://www.dvbcontrol.com/guides/loudness-measurement/",
        "says": "详解 K 加权滤波器、短期/综合响度与门限机制如何准确衡量视频音轨的真实主观响度",
    },
    "dolby_space": {
        "title": "Spatial Audio Explained: Room Acoustics and Sound in Space - Dolby",
        "url": "https://www.dolby.com/about/research/publications/dolbys-spatial-audio-research-the-next-era-of-sound/from-stereo-to-space-the-foundations-of-spatial-audio/",
        "says": "阐释早期反射、声场纵深与对象式三维顶置声道如何协同构建影院级沉浸式空间听觉",
    },
    "senn_imm": {
        "title": "Creating Immersive Spatial Audio Environments - Sennheiser Support",
        "url": "https://help.sennheiser.com/hc/en-us/articles/27580513897362-Create-your-own-immersive-environment-with-the-help-of-Dear-Reality-Plugins-and-the-right-recording-method",
        "says": "介绍从多声道/全景麦位采录到双耳 HRTF 耳机渲染与沉浸声场定位的实用工作流要点",
    },
    "ase_walla": {
        "title": "Walla & Background Crowd Sound Effects Guide - A Sound Effect",
        "url": "https://www.asoundeffect.com/sound-library/walla/",
        "says": "说明餐厅、街头与剧场群体背景杂声（Walla）的采集与分层铺底法则，确保真实感而不抢对白",
    },
    "oxf_diegesis": {
        "title": "Diegesis - Wikipedia",
        "url": "https://en.wikipedia.org/wiki/Diegesis",
        "says": "界定叙事学与电影理论中画内故事世界声音（Diegetic）与画外配乐评论声音（Non-diegetic）的划分",
    },
    "berk_score": {
        "title": "Scoring for Film, Television, and Video Games - Berklee Remix",
        "url": "https://remix.berklee.edu/graduate-studies-scoring/",
        "says": "概述影视与游戏配乐创作如何围绕情绪弧线、主题动机与动态互动响应服务画面叙事",
    },
    "pb_adr": {
        "title": "ADR: Automated Dialogue Replacement Tips and Tricks - PremiumBeat",
        "url": "https://www.premiumbeat.com/blog/adr-automated-dialogue-replacement-tips-and-tricks/",
        "says": "拆解棚录后期对白补录（ADR）如何匹配演员气息情绪、口型同步与原场景房间底噪以消除出戏感",
    },
    "abl_warp": {
        "title": "Audio Clips, Tempo, and Time-Stretching Warping - Ableton Manual",
        "url": "https://www.ableton.com/en/manual/audio-clips-tempo-and-warping/",
        "says": "解析不同时间拉伸算法在保留音高前提下对音效与乐句执行极端拉长、压缩与节拍对齐的差异",
    },
    "abl_spat": {
        "title": "Spatial Awareness: Binaural HRTF & Immersive Diffusion - Ableton Blog",
        "url": "https://www.ableton.com/en/blog/spatial-awareness-a-closer-look-at-the-spat-devices-bundle/",
        "says": "讲解头相关传递函数（HRTF）双耳时间差/电平差与扩散反射如何让普通耳机还原 360° 空间感",
    },
    "neu_post": {
        "title": "Film & Television Scoring, Foley and ADR Post-Production Workflow - Neumann Newsroom",
        "url": "https://newsroom.neumann.com/trackdown-brings-scores-for-film-and-television-to-life-with-neumann-studio-equipment",
        "says": "展示专业影视声音后期棚如何统筹交响配乐录制、动作拟音、ADR 补录与多轨分干国际版交付",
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
    """构造完全符合 F17 v2 契约的新增词条字典。"""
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
        "axis": "envelope_profile",
        "dimValues": dv,
        "near": near,
        "related": related,
        "sources": [dict(SRC[k]) for k in source_keys],
        "sourceKey": f"F17-v2/{tid}",
        "rev": 1,
        "createdBatch": "F17-v2",
    }
