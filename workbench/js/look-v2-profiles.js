/**
 * 新版「方案 A 详情页」六类代表试点配置与通用兜底适配器（PRD 07 & 09.1）。
 * 说明：全部为前端增量配置，不改写 library/ 存量数据；所有媒体 URL 均指向已核验的真实本地资源。
 */

export const PILOT_V2_IDS = new Set(["S056", "S218", "S180", "S211", "S233", "N008"]);

export const PILOT_NAV = [
  { id: "S056", label: "S056 空间" },
  { id: "S218", label: "S218 图片" },
  { id: "S180", label: "S180 文字" },
  { id: "S211", label: "S211 转场" },
  { id: "S233", label: "S233 视频" },
  { id: "N008", label: "N008 声音" },
];

export const DIM_LABELS = {
  layout: "空间布局",
  material: "表面材质",
  color: "配色关系",
  camera: "镜头视角",
  motion: "动作节奏",
  rhythm: "停顿分布",
  lighting: "光影氛围",
  type: "字体层级",
  transition: "转场衔接",
  sound: "声画关系",
  line: "线条笔触",
};

const MEDIA_KIND_LABELS = {
  space_3d: "3D 与空间",
  image_style: "图片风格",
  motion_text: "动态文字",
  transition: "转场效果",
  full_video: "整片视频风格",
  sound_design: "声音设计",
  tech_tool: "实现技术",
  text_craft: "结构与叙事手法",
  generic: "风格参考",
};

export function mediaKindLabel(kind) {
  return MEDIA_KIND_LABELS[kind] || "风格参考";
}

/** 六类真实试点增强配置（增量覆盖，不修改库内源 JSON） */
const PILOT_PROFILES = {
  S056: {
    id: "S056",
    name: "等距微缩",
    enName: "Isometric Miniature",
    mediaKind: "space_3d",
    category: "3D 与空间",
    definition:
      "用固定的斜俯视角，把场景做成一座小沙盘。近处和远处的物件保持一致的比例，观众能一眼看清各部分的位置与联系。",
    coreTraits: [
      { label: "看空间", text: "同方向的平行边保持平行，远端不明显缩小。" },
      { label: "看造型", text: "保留能辨认物体的轮廓，简化零碎细节。" },
      { label: "看层次", text: "用可见顶面、侧面和接触阴影区分前后与高低。" },
    ],
    fitTasks: ["讲清一间店怎么运转", "展示一座工厂如何分工", "呈现多个地点如何连接"],
    fitLimit: "不适合需要真人出镜表演，或频繁在步骤间来回跳转的叙事。",
    whyItWorks:
      "等距画法取消了近大远小的透视变形，画面里每个区域的视觉权重相对平等，观众不用跟着镜头大幅转动就能同时读懂空间布局与前后关系。",
    howToMake: [
      "固定 30° 等距正交投影，确保水平平行边斜率严格一致。",
      "每个几何块只展现顶面、左面、右面三个可见面，并用同一颜色的三档明度区分受光。",
      "物体底部贴紧柔和接触阴影，帮助眼睛判断高低与贴合关系。",
      "若做动态，保持视角方向不旋转；按内容需要选择逐步搭建、局部亮起或跟随平移。",
    ],
    commonPitfalls: [
      "远处的物件画得更小，破坏了等距一致比例。",
      "三个面明度几乎一致，立体层次消失。",
      "动态镜头随意旋转，斜线网格不再对齐。",
      "表面贴上过度繁杂的写实纹理或炫光，削弱沙盘辨识度。",
    ],
    generalPromptZh:
      "用等距微缩风格表现【主题】。采用等距正交投影，固定斜俯视方向，让相同大小的物体在远近位置保持一致比例。将场景归纳为清晰的微缩模型，保留辨识主体所需的轮廓。通过顶面、侧面明暗和接触阴影分隔层次，突出【主要信息】。根据主题决定物体、材质、配色与空间布局。",
    generalMotionZh:
      "让动作引导观众看清【关键关系】。根据内容选择局部联动、逐步组装或平移跟随。保持投影方向、物件比例和空间关系稳定，给重点信息留出读完的时间。",
    generalPromptEn:
      "Present [SUBJECT] in an Isometric Miniature style. Use a true isometric orthographic projection with a fixed elevated oblique angle so identically sized objects keep consistent proportions. Simplify into a clean miniature diorama keeping recognizable silhouettes, separated by lit top faces, shaded sides, and soft contact shadows to highlight [KEY_INFO].",
    // 4 个题材、色系、动静反差最大的独立精选案例
    cases: [
      {
        id: "parcel",
        styleId: "S056",
        title: "包裹经过四站",
        shortTitle: "包裹四站",
        topicTag: "流程串联",
        mediaType: "live_video",
        duration: 11,
        durationLabel: "11 秒",
        availableAspects: ["16:9", "9:16"],
        videoUrl: "/files/library/samples/S056/loop.webm",
        posterUrl: "/files/library/samples/S056/poster.jpg",
        stageUrl: "/looks/stage/S056.html",
        sourceLabel: "实时可调样片",
        rightsPolicy: "editable_template",
        storyNote: "用一件红色包裹沿传送带走过四座台座，每站搭好积木后盖章推进，最后拉远展示全貌。",
        highlights: "单物体引导视线跨越节点 · 可直接换文案",
        segments: [
          { id: "s1", start: 0.0, end: 2.09, label: "首站搭成盖章" },
          { id: "s2", start: 2.09, end: 8.47, label: "沿带逐站推进" },
          { id: "s3", start: 8.47, end: 9.57, label: "镜头拉远看全貌" },
          { id: "s4", start: 9.57, end: 11.0, label: "落版出现标题" },
        ],
        traits: [
          { dim: "layout", label: "四站斜线排布", value: "四块等大台座沿斜线等距排开，前站突出，后站预留连接方向", scope: "线性 3–5 步流程" },
          { dim: "camera", label: "跟随平移后拉远", value: "固定斜俯视角不旋转，跟随主体平推到终点后一次拉远展示全局", scope: "动态视频" },
          { dim: "motion", label: "逐块落下组装", value: "模型构件自上而下依次落位，间隔利落、不弹跳", scope: "动态视频" },
          { dim: "rhythm", label: "搭完停留读字", value: "每站搭建完成后停留 1 秒以上，结尾全景停稳供阅读标题", scope: "动态视频" },
          { dim: "color", label: "暖米灰底＋四色阶调", value: "暖米灰底配合高辨识度点缀色，每个块体按顶亮、左中、右暗三档区分明度", scope: "通用" },
        ],
      },
      {
        id: "boutique",
        styleId: "S056",
        title: "微缩服装店",
        shortTitle: "服装店",
        topicTag: "空间分区",
        mediaType: "image",
        durationLabel: "静帧示意",
        availableAspects: ["16:9"],
        imageUrl: "/assets/prototypes/s056/assets/case-boutique.png",
        posterUrl: "/assets/prototypes/s056/assets/case-boutique.png",
        sourceLabel: "自制测试图 · AI 示意",
        rightsPolicy: "reference_only",
        storyNote: "无屋顶剖面把服装店拆成陈列区、试衣区与收银台三大块，无需人物即可读懂动线。",
        highlights: "无人物空间分区 · 深蓝主色区隔",
        segments: [],
        traits: [
          { dim: "layout", label: "开放式三区分区", value: "无屋顶剖面盒体内并列陈列、试衣与收银三区，靠地面区块一眼分清功能", scope: "门店与空间讲解" },
          { dim: "color", label: "暖灰底＋深蓝分区", value: "奶白与浅木作为空间底色，以克制的深蓝色标记核心功能区和视觉焦点", scope: "通用" },
          { dim: "material", label: "纸板质感", value: "哑光纸板，薄层边缘露出厚度，层间有柔和接触阴影", scope: "可单独迁移到任意视角" },
        ],
      },
      {
        id: "station",
        styleId: "S056",
        title: "山脚小车站",
        shortTitle: "山脚车站",
        topicTag: "自然地形",
        mediaType: "image",
        durationLabel: "静帧示例",
        availableAspects: ["16:9"],
        imageUrl: "/files/library/media/S056/example-9bddebcc.webp",
        posterUrl: "/files/library/media/S056/example-9bddebcc.webp",
        sourceLabel: "库内 AI 示例",
        rightsPolicy: "reference_only",
        storyNote: "把大片橄榄绿阶梯山坡与红顶候车亭、铁轨组合在一起，呈现自然地形与几何建筑共存的户外表达。",
        highlights: "阶梯山坡 · 铁轨与建筑共存",
        segments: [],
        traits: [
          { dim: "layout", label: "阶梯高低错落", value: "以方块台阶堆积出山坡背景，与前景水平铁轨形成清晰的前后高低层次", scope: "地理与故事场景" },
          { dim: "color", label: "橄榄绿＋暖红焦点", value: "灰白、橄榄绿与木色铺开环境底色，用暖红顶棚锁定核心建筑位置", scope: "通用" },
          { dim: "material", label: "积木块三面明度", value: "哑光纸板与积木块相结合，顶面亮、左右两面明度拉开的阶调非常鲜明", scope: "通用" },
        ],
      },
      {
        id: "datacenter",
        styleId: "S056",
        title: "微缩数据中心",
        shortTitle: "数据中心",
        topicTag: "科技信息流",
        mediaType: "image",
        durationLabel: "静帧示意",
        availableAspects: ["16:9"],
        imageUrl: "/assets/prototypes/s056/assets/case-datacenter.png",
        posterUrl: "/assets/prototypes/s056/assets/case-datacenter.png",
        sourceLabel: "自制测试图 · AI 示意",
        rightsPolicy: "reference_only",
        storyNote: "展示等距微缩如何脱离暖系零售场景，靠冷调机柜阵列与地板发光线路清楚交代抽象的数据流向。",
        highlights: "机柜网格 · 青黄数据流向",
        segments: [],
        traits: [
          { dim: "layout", label: "对称阵列＋线路引导", value: "整齐排列的功能单元围绕中心通道展开，用地板细线连接起终点形成直观流向", scope: "技术架构与系统原理" },
          { dim: "color", label: "冷调灰白＋青黄信号", value: "以深蓝灰与雾白稳住底色，用少量青蓝与暖黄线条点亮关键路径和状态", scope: "科技与企业科普" },
        ],
      },
    ],
    // 独立受控单变量变体组（不占主画廊名额）
    variants: [
      {
        id: "cafe-paper",
        styleId: "S056",
        title: "咖啡馆 · 纸板日光版",
        shortTitle: "咖啡·日光",
        variantLabel: "纸板日光",
        mediaType: "image",
        imageUrl: "/assets/prototypes/s056/assets/case-cafe-paper.png",
        posterUrl: "/assets/prototypes/s056/assets/case-cafe-paper.png",
        sourceLabel: "单变量变体组 · AI 示意",
        traits: [{ dim: "material", label: "纸板质感", value: "哑光纸板，薄层边缘露出厚度，层间有柔和接触阴影", scope: "可单独迁移到任意视角" }],
      },
      {
        id: "cafe-night",
        styleId: "S056",
        title: "咖啡馆 · 夜间暖灯版",
        shortTitle: "咖啡·夜间",
        variantLabel: "夜间暖灯",
        mediaType: "image",
        imageUrl: "/assets/prototypes/s056/assets/case-cafe-night.png",
        posterUrl: "/assets/prototypes/s056/assets/case-cafe-night.png",
        sourceLabel: "像素对齐变体 · AI 衍生",
        traits: [{ dim: "lighting", label: "夜间暖灯氛围", value: "深暮蓝灰环境光压低对比，门窗与吧台透出柔和暖琥珀光晕", scope: "可叠加到任意建筑场景" }],
      },
      {
        id: "cafe-brandblue",
        styleId: "S056",
        title: "咖啡馆 · 品牌深蓝版",
        shortTitle: "咖啡·深蓝",
        variantLabel: "品牌深蓝",
        mediaType: "image",
        imageUrl: "/assets/prototypes/s056/assets/case-cafe-brandblue.png",
        posterUrl: "/assets/prototypes/s056/assets/case-cafe-brandblue.png",
        sourceLabel: "像素对齐变体 · AI 衍生",
        traits: [{ dim: "color", label: "品牌深蓝强调色", value: "暖米白与浅木底色不变，仅以沉稳深蓝 #1D3E6B 作为唯一强调色", scope: "商业与科技品牌" }],
      },
    ],
    nearStyles: [
      { id: "sim-S150", styleId: "S150", styleName: "移轴微缩城市", title: "S150 · 小镇火车站", shortTitle: "S150 移轴", mediaType: "image", imageUrl: "/files/library/media/S150/example-a7b9dbf6.webp", posterUrl: "/files/library/media/S150/example-a7b9dbf6.webp", sourceLabel: "库内相近风格 · 综合对照", diffSummary: "带明显近大远小透视与浅景深虚化，像实拍微缩模型" },
      { id: "sim-S057", styleId: "S057", styleName: "黏土 3D", title: "S057 · 黏土小车站", shortTitle: "S057 黏土", mediaType: "image", imageUrl: "/files/library/media/S057/example-609f84eb.webp", posterUrl: "/files/library/media/S057/example-609f84eb.webp", sourceLabel: "库内相近风格 · 综合对照", diffSummary: "圆润手工黏土质感＋平视透视构图，材质可叠加到等距" },
      { id: "sim-S208", styleId: "S208", styleName: "轴测剖屋", title: "S208 · 剖屋小车站", shortTitle: "S208 剖屋", mediaType: "image", imageUrl: "/files/library/media/S208/example-39093a4d.webp", posterUrl: "/files/library/media/S208/example-39093a4d.webp", sourceLabel: "库内相近风格 · 综合对照", diffSummary: "打开外墙展现上下多层室内分工，适合建筑结构拆解" },
      { id: "sim-S156", styleId: "S156", styleName: "温馨等距房间", title: "S156 · 夜景小车站", shortTitle: "S156 夜景", mediaType: "image", imageUrl: "/files/library/media/S156/example-8c16f918.webp", posterUrl: "/files/library/media/S156/example-8c16f918.webp", sourceLabel: "库内相近风格 · 综合对照", diffSummary: "深色夜景背景＋暖光吊灯＋高密度室内陈设" },
    ],
    comparisons: [
      {
        id: "cross-topic", title: "换个题材看", subtitle: "同风格跨题材", tag: "综合对照",
        defaultA: "parcel", defaultB: "boutique", aligned: false,
        fixedNote: "共享核心规律：30° 等距正交投影、一致比例、简化轮廓与接触阴影",
        commonPoint: "都让人一眼看清各功能区的相对位置，无需真人出镜。",
        diffPoints: ["A 靠单一移动物体（包裹）串联步骤顺序，适合线性流程。", "B 靠开放式三区空间分区直接表达动线，适合门店介绍。"],
        candidatesB: ["boutique", "station", "datacenter"],
      },
      {
        id: "single-var", title: "看哪里不一样", subtitle: "同主体单变量", tag: "独立变体组 · 光影与色板",
        defaultA: "cafe-paper", defaultB: "cafe-night", aligned: true,
        fixedNote: "单变量变体组独立展示（不占主画廊名额）｜固定条件：同一咖啡馆几何、等距机位与哑光纸板；唯一主变量：光影氛围 / 主色板",
        commonPoint: "构图、机位、建筑结构与纸板肌理完全一致，拖动滑杆可直接对比差异。",
        diffPoints: ["B（夜间暖灯）仅改变环境光色与窗灯，适合温馨值守氛围。", "可切 C（品牌深蓝），验证仅替换主强调色对品牌感的改变。"],
        candidatesB: ["cafe-night", "cafe-brandblue"],
      },
      {
        id: "near-style", title: "和相近风格比", subtitle: "同题材 · 独立风格 ID", tag: "综合对照（构图不同）",
        defaultA: "station", defaultB: "sim-S150", aligned: false,
        fixedNote: "A 来自 S056 等距微缩（山脚小车站）；B 来自独立风格 ID 的真实库内「小车站」作品",
        commonPoint: "都围绕「小车站」呈现微缩或简化世界的空间魅力。",
        diffPoints: ["S056 严格正交平行且全局清晰，优先服务信息理解。", "右侧独立风格引入透视、景深或不同材质语言。"],
        candidatesB: ["sim-S150", "sim-S057", "sim-S208", "sim-S156"],
      },
    ],
  },

  S218: {
    id: "S218",
    name: "铅笔工程簿",
    enName: "Pencil Engineering Notebook",
    mediaKind: "image_style",
    category: "图片风格",
    definition:
      "以工程方格纸为底，用克制的靛蓝手绘线条勾勒结构轮廓并配以稀疏斜线阴影，让物体构造与印刷体标注清晰分层。",
    coreTraits: [
      { label: "看笔触", text: "先画清晰结构轮廓，再用稀疏平行斜线交代明暗转折。" },
      { label: "看分层", text: "手绘图形与规整印刷体标注严格区分，互不抢戏。" },
      { label: "看材质", text: "浅米工程方格纸底带来克制、可信的手稿研究感。" },
    ],
    fitTasks: ["产品结构拆解图", "商业原理与构造科普", "工艺步骤静帧配图"],
    fitLimit: "不适合需要浓烈色彩情绪或高饱和度照片级质感的场景。",
    whyItWorks: "单色靛蓝线条去掉了色彩噪声，观众的注意力自然落在几何结构、零件关系和文字标注上。",
    howToMake: [
      "准备浅米/浅灰细网格工程纸底图，保持线条低对比度不干扰主体。",
      "主体轮廓用均匀偏细的靛蓝铅笔笔触绘制，重要结构线略加重。",
      "阴影采用单一方向的稀疏平行排线（hatching），严禁大面积涂黑。",
      "尺寸线与说明文字改用清晰无衬线印刷体，确保远看仍可读。",
    ],
    commonPitfalls: ["手写字潦草导致标注难以辨认。", "斜线阴影太密把主体糊成一团。", "网格底太深喧宾夺主。"],
    generalPromptZh:
      "用铅笔工程簿风格描绘【主题】。浅米色细方格纸底，以克制的靛蓝手绘线条勾勒清晰结构轮廓，用稀疏单向斜线排线表现转折与阴影。图形保持手绘质感，引出线与标注预留规整印刷体空间，突出【关键构造】。",
    generalMotionZh: "",
    generalPromptEn:
      "Illustrate [SUBJECT] in a Pencil Engineering Notebook style on pale cream grid paper. Use restrained indigo hand-drawn contour lines with sparse unidirectional hatching for shading, keeping clean separation between sketched structure and crisp printed callouts highlighting [KEY_STRUCTURE].",
    cases: [
      {
        id: "s218-station",
        styleId: "S218",
        title: "山脚小车站（工程手稿）",
        shortTitle: "小车站",
        topicTag: "建筑场景",
        mediaType: "image",
        durationLabel: "高清静帧",
        availableAspects: ["16:9"],
        imageUrl: "/files/library/media/S218/example-717707a8.webp",
        posterUrl: "/files/library/media/S218/example-717707a8.webp",
        sourceLabel: "库内 AI 示例",
        rightsPolicy: "reference_only",
        storyNote: "展示工程手绘线稿如何表达较大尺度的建筑与铁轨结构。",
        highlights: "方格纸底 · 建筑结构线稿",
        segments: [],
        traits: [
          { dim: "line", label: "靛蓝铅笔轮廓线", value: "单色靛蓝手绘线条，转角略带铅笔微颤感，用稀疏平行斜线交代阴面", scope: "静态/插画通用" },
          { dim: "material", label: "方格工程纸底", value: "温润浅米色细网格纸张，保留克制的纸纹与极淡格线", scope: "静态/版式背景" },
        ],
      },
      {
        id: "s218-grinder",
        styleId: "S218",
        title: "手摇咖啡磨拆解图",
        shortTitle: "咖啡磨拆解",
        topicTag: "结构拆解",
        mediaType: "image",
        durationLabel: "高清静帧",
        availableAspects: ["16:9"],
        imageUrl: "/files/library/media/S218/example-22cce821.webp",
        posterUrl: "/files/library/media/S218/example-22cce821.webp",
        sourceLabel: "库内 AI 示例",
        rightsPolicy: "reference_only",
        storyNote: "单件产品的爆炸拆解视角，直观呈现内部齿轮、磨芯与装配顺序。",
        highlights: "爆炸拆解 · 零件装配关系",
        segments: [],
        traits: [
          { dim: "layout", label: "零件分层爆炸排布", value: "沿垂直轴线拉开核心部件间距，用简洁虚线连接暗示装配顺序", scope: "产品拆解与科普" },
          { dim: "color", label: "单色靛蓝克制色板", value: "主体仅使用深浅两档靛蓝配米白底，减少视觉干扰突出结构", scope: "通用" },
        ],
      },
    ],
    variants: [],
    nearStyles: [
      { id: "cmp-S056", styleId: "S056", styleName: "等距微缩", title: "S056 · 山脚小车站", shortTitle: "S056 等距", mediaType: "image", imageUrl: "/files/library/media/S056/example-9bddebcc.webp", posterUrl: "/files/library/media/S056/example-9bddebcc.webp", sourceLabel: "库内画法对照", diffSummary: "彩色哑光纸板沙盘，块体三面明度更直观" },
      { id: "cmp-S060", styleId: "S060", styleName: "纸艺立体书", title: "S060 · 立体书小车站", shortTitle: "S060 立体书", mediaType: "image", imageUrl: "/files/library/media/S060/example-839a27c7.webp", posterUrl: "/files/library/media/S060/example-839a27c7.webp", sourceLabel: "库内画法对照", diffSummary: "书页翻开弹出的水彩纸雕层次感" },
      { id: "cmp-S057", styleId: "S057", styleName: "黏土 3D", title: "S057 · 黏土小车站", shortTitle: "S057 黏土", mediaType: "image", imageUrl: "/files/library/media/S057/example-609f84eb.webp", posterUrl: "/files/library/media/S057/example-609f84eb.webp", sourceLabel: "库内画法对照", diffSummary: "温润圆润的手工黏土体积感" },
      { id: "cmp-S055", styleId: "S055", styleName: "低多边形", title: "S055 · 低多边形小车站", shortTitle: "S055 低多边形", mediaType: "image", imageUrl: "/files/library/media/S055/example-8354d68f.webp", posterUrl: "/files/library/media/S055/example-8354d68f.webp", sourceLabel: "库内画法对照", diffSummary: "硬朗三角棱面与低角度透视全景" },
    ],
    comparisons: [
      {
        id: "img-style-cmp", title: "同主体换画法", subtitle: "山脚小车站 · 跨风格", tag: "综合对照（构图不同）",
        defaultA: "s218-station", defaultB: "cmp-S056", aligned: false,
        fixedNote: "固定题材「山脚小车站」，切换不同图片画法，重点对比线条、色彩、材质与信息密度",
        commonPoint: "都能在无真人照片的前提下清楚表达建筑与铁轨的空间关系。",
        diffPoints: ["S218 用单色手绘线条与方格纸凸显「研究手稿」理性感。", "右侧风格加入色块、立体体积或纸雕层次，更偏氛围与故事感。"],
        candidatesB: ["cmp-S056", "cmp-S060", "cmp-S057", "cmp-S055"],
      },
    ],
  },

  S180: {
    id: "S180",
    name: "动词剧场",
    enName: "Verb Theater",
    mediaKind: "motion_text",
    category: "动态文字",
    definition:
      "让每句话里的核心动词占满画幅，并直接按字面含义做出物理运动——拆就裂开、拉就拽近、推就顶走。",
    coreTraits: [
      { label: "看动作", text: "每镜由句中动词决定运动方式，不套用千篇一律的淡入淡出。" },
      { label: "看层级", text: "动词作为画面最大视觉锚点，其余说明字退居清晰辅位。" },
      { label: "看克制", text: "同屏色彩不超过三种，靠高对比底色切换制造章节节奏。" },
    ],
    fitTasks: ["商业观点开场金句", "方法论拆解短片", "口播重音强调字幕"],
    fitLimit: "不适合大段抒情散文或没有明确动作词的抽象概念。",
    whyItWorks: "文字同时承担「语义」和「动作」两层信息，观众几乎不需要费力阅读就能瞬间记住核心动作。",
    howToMake: ["每句话只提炼 1 个核心动词作为主角字。", "让排版容器或字形按动词物理含义运动（裂开、推挤、压缩、拉近）。", "句与句之间用高对比色底快切，结尾并排回看强化记忆。"],
    commonPitfalls: ["一句话里塞入太长文案导致重点动词被淹没。", "动作与词义无关（比如写“稳住”却不停晃动）。"],
    generalPromptZh:
      "制作动态文字动画表达【核心观点】。将每句拆出的核心动词放大为画幅视觉主角，并让文字严格按词义做出物理运动（如拆→裂开、推→顶走、稳→定格）。同屏不超过三种高对比配色，句间利落切底，结尾并排回顾重点。",
    generalMotionZh: "每个动词完成动作后留足 0.8–1.2 秒静止阅读期，确保短标题、长中文和中英混排都不被意外截断。",
    generalPromptEn:
      "Create a Verb Theater kinetic typography sequence for [MESSAGE]. Make the core verb of each line fill the frame and physically perform its literal meaning (split, pull, push, lock). Keep at most three high-contrast colours per screen and end with a clean recap.",
    // 文字试排专属配置（PRD T13）
    textLab: {
      stageUrl: "/looks/stage/S180.html",
      paramKey: "beat1",
      maxRecommended: 8,
      presets: [
        { id: "short", label: "短标题", values: { beat1: "先拆开问题", beat2: "再拉近客户", beat3: "推掉旧流程", beat4: "把时间挤出来", close: "方案都是动词" } },
        { id: "long", label: "长中文标题（溢出检测）", values: { beat1: "先把最容易返工的审批卡点一层层拆开给客户看清楚", beat2: "再把关键证据链完整拉近放到同一屏核验", beat3: "果断推掉重复填表的多余旧流程", beat4: "把团队每天真正创造价值的时间挤出来", close: "长文案应先拆行精简再上屏" } },
        { id: "mixed", label: "中英混排", values: { beat1: "拆开AI流程", beat2: "拉近Team协作", beat3: "推翻旧SOP", beat4: "挤出2x效率", close: "Action Beats" } },
      ],
    },
    cases: [
      {
        id: "s180-main",
        styleId: "S180",
        title: "动词剧场（10s 可改文案）",
        shortTitle: "动词剧场",
        topicTag: "动态文字",
        mediaType: "live_video",
        duration: 10,
        durationLabel: "10 秒",
        availableAspects: ["16:9", "9:16"],
        videoUrl: "/files/library/samples/S180/loop.webm",
        posterUrl: "/files/library/samples/S180/poster.jpg",
        stageUrl: "/looks/stage/S180.html",
        sourceLabel: "实时可调样片",
        rightsPolicy: "editable_template",
        storyNote: "演示四句商业方法论如何通过动词字面动作 + 换底色形成强烈记忆点。",
        highlights: "支持短标题 / 长中文 / 中英混排试排",
        segments: [
          { id: "v1", start: 0.0, end: 1.9, label: "首句动词破题" },
          { id: "v2", start: 1.9, end: 7.6, label: "换底连切动作" },
          { id: "v3", start: 7.6, end: 8.4, label: "并排回看标红" },
          { id: "v4", start: 8.4, end: 10.0, label: "结论顶入定格" },
        ],
        traits: [
          { dim: "type", label: "特大动词主体层级", value: "核心动词放大占满画幅主体，其余修饰词缩至副层级并保持清晰可读", scope: "标题与口播强调" },
          { dim: "motion", label: "词义驱动物理动作", value: "动作与动词语义直接绑定，避免无意义的统一淡入淡出", scope: "动态文字" },
          { dim: "rhythm", label: "三色快切＋回看收尾", value: "每句切换高对比色底，结尾并排汇总所有动词强化记忆", scope: "动态文字" },
        ],
      },
      {
        id: "s222-alt",
        styleId: "S222",
        title: "铅字重力场（8s 同类对比）",
        shortTitle: "铅字重力场",
        topicTag: "独立风格 S222",
        mediaType: "live_video",
        duration: 8,
        durationLabel: "8 秒",
        availableAspects: ["16:9", "9:16"],
        videoUrl: "/files/library/samples/S222/loop.webm",
        posterUrl: "/files/library/samples/S222/poster.jpg",
        stageUrl: "/looks/stage/S222.html",
        sourceLabel: "库内同类动态文字 · S222",
        rightsPolicy: "editable_template",
        storyNote: "黑色字块带重力砸落在基线上，歪倒碰撞后转正归位，适合表达「分量感」与严肃观点。",
        highlights: "重力碰撞 · 基线归位",
        segments: [
          { id: "g1", start: 0.0, end: 2.4, label: "首行砸落碰撞" },
          { id: "g2", start: 2.4, end: 3.6, label: "上行堆叠落位" },
          { id: "g3", start: 3.6, end: 4.6, label: "字块转正归位" },
          { id: "g4", start: 4.6, end: 8.0, label: "稳稳停读" },
        ],
        traits: [
          { dim: "motion", label: "重力坠落与转正归位", value: "字块像铅字一样受重力下落碰撞，最后利落对齐回基线停读", scope: "标题开场" },
        ],
      },
    ],
    variants: [],
    nearStyles: [],
    comparisons: [
      {
        id: "text-cmp", title: "同一句话换演绎方式", subtitle: "S180（10s）vs S222（8s）", tag: "独立时长 · 不强行变速",
        defaultA: "s180-main", defaultB: "s222-alt", aligned: false,
        fixedNote: "两条动态文字视频时长不同（10s vs 8s），默认分别以原速播放，不强行变速或伪造同步",
        commonPoint: "都把汉字本身当成画面主角，无需额外配图即可支撑高完播开场。",
        diffPoints: ["S180 强调「动词语义 × 换底快切」，轻快犀利。", "S222 强调「重力碰撞 × 归位停读」，更有印刷分量感。"],
        candidatesB: ["s222-alt"],
      },
    ],
  },

  S211: {
    id: "S211",
    name: "液态印相",
    enName: "Liquid Contact Transition",
    mediaKind: "transition",
    category: "转场效果",
    definition:
      "一道带折射高光的透明水膜平滑扫过画面，膜外的前后镜头保持稳定不变形，流经之处自然完成场景切换。",
    coreTraits: [
      { label: "看衔接", text: "前后两张画面始终通过连续水膜过渡，不生硬黑切。" },
      { label: "看边界", text: "折射扭曲严格限制在水膜内部，膜外主体清晰不歪。" },
      { label: "看质感", text: "水膜前缘带微弱厚度高光，推开底图形成触感衔接。" },
    ],
    fitTasks: ["昼夜或状态前后对比", "两组摄影作品无缝转场", "品牌视觉章节切换"],
    fitLimit: "不适合极快节奏卡点混剪（每镜不足 1 秒时水膜来不及看清）。",
    whyItWorks: "利用物理流体边界把「替换画面」变成「揭开新一层」，观众眼睛会自然跟随高光边缘完成空间过渡。",
    howToMake: ["固定前镜头静止区间（建议 1–1.5s）。", "设置水膜从一侧平滑推进（建议 1.8–2.4s），仅对膜内像素施加折射位移。", "后镜头到来后立刻恢复静止无畸变。"],
    commonPitfalls: ["扭曲强度过高导致人物或文字整屏糊掉。", "推进速度过快退化成普通擦除。"],
    generalPromptZh:
      "为【前镜头】与【后镜头】制作液态印相转场。一道带轻微折射高光的透明水膜平滑扫过画面，仅在水膜内部产生局部折射推移，膜外两镜头均保持清晰不变形。推进结束后后镜头稳定停住。",
    generalMotionZh: "建议过渡时长占 2 秒左右，推进方向顺应画面视线流向。",
    generalPromptEn:
      "Create a Liquid Contact transition between [SHOT_A] and [SHOT_B]. Sweep a translucent refractive film smoothly across the frame; confine distortion strictly inside the film edge with subtle specular thickness while both outside regions remain crisp.",
    // 转场区间精调专属配置（PRD T14）
    transitionLab: {
      stageUrl: "/looks/stage/S211.html",
      beforeSeg: { start: 0.0, end: 1.3, label: "前镜头静止" },
      transSeg: { start: 1.3, end: 3.7, label: "过渡区间 · 水膜扫过" },
      afterSeg: { start: 3.7, end: 5.3, label: "后镜头静止" },
      directions: [
        { value: "right", label: "从左向右扫" },
        { value: "left", label: "从右向左扫" },
      ],
      powers: [
        { value: 0.6, label: "轻柔 0.6" },
        { value: 1.0, label: "标准 1.0" },
        { value: 1.5, label: "明显 1.5" },
      ],
    },
    cases: [
      {
        id: "s211-main",
        styleId: "S211",
        title: "液态印相（8s 往返演示）",
        shortTitle: "液态印相",
        topicTag: "材质转场",
        mediaType: "live_video",
        duration: 8,
        durationLabel: "8 秒",
        availableAspects: ["16:9", "9:16", "1:1"],
        videoUrl: "/files/library/samples/S211/loop.webm",
        posterUrl: "/files/library/samples/S211/poster.jpg",
        stageUrl: "/looks/stage/S211.html",
        sourceLabel: "实时可调样片",
        rightsPolicy: "editable_template",
        storyNote: "演示水膜从左到右把清晨画面替换为傍晚，再平滑换回的完整周期。",
        highlights: "支持单独循环过渡区间 · 方向与扭曲试调",
        segments: [
          { id: "tr1", start: 0.0, end: 1.3, label: "前镜静止" },
          { id: "tr2", start: 1.3, end: 3.7, label: "过渡 · 水膜扫过" },
          { id: "tr3", start: 3.7, end: 5.3, label: "后镜静止" },
        ],
        traits: [
          { dim: "transition", label: "折射水膜边界衔接", value: "仅在推进膜带内做折射位移，膜外保持清晰，前缘带微弱高光厚度", scope: "转场切点" },
          { dim: "rhythm", label: "静→扫→静三段结构", value: "前镜停稳、匀速扫过、后镜定格，给足前后内容对比时间", scope: "转场节奏" },
        ],
      },
      {
        id: "e014-alt",
        styleId: "E014",
        title: "共享边界变形（4s 同类对比）",
        shortTitle: "共享边界变形",
        topicTag: "独立转场 E014",
        mediaType: "live_video",
        duration: 4,
        durationLabel: "4 秒",
        availableAspects: ["16:9", "9:16", "1:1"],
        videoUrl: "/files/library/samples/E014/loop.webm",
        posterUrl: "/files/library/samples/E014/poster.jpg",
        stageUrl: "/looks/stage/E014.html",
        sourceLabel: "库内同类转场 · E014",
        rightsPolicy: "editable_template",
        storyNote: "同一个白框从小卡片连续长大为大页面，标题位置可追踪，适合界面与文档展开。",
        highlights: "容器连续变形 · 标题锚点保持",
        segments: [
          { id: "e1", start: 0.0, end: 1.2, label: "小卡静止" },
          { id: "e2", start: 1.2, end: 2.1, label: "过渡 · 外壳长大" },
          { id: "e3", start: 2.1, end: 4.0, label: "大页停读" },
        ],
        traits: [
          { dim: "transition", label: "共享容器连续变形", value: "旧内容先退、外壳连续缩放、标题持续可追踪，最后新内容淡入", scope: "UI 与卡片展开" },
        ],
      },
    ],
    variants: [],
    nearStyles: [],
    comparisons: [
      {
        id: "trans-cmp", title: "换一种转场方案", subtitle: "S211（8s）vs E014（4s）", tag: "独立时长 · 看切点逻辑",
        defaultA: "s211-main", defaultB: "e014-alt", aligned: false,
        fixedNote: "对比两类典型转场：前者适合任意两幅画面质感过渡，后者适合存在共享元素（标题/白框）的连续展开",
        commonPoint: "都在切点处提供明确的视觉引导，避免生硬跳帧。",
        diffPoints: ["S211 用外部水膜介质替换画面，对前后构图无强制要求。", "E014 要求前后存在可追踪的同一容器或标题，更适合 UI/信息页。"],
        candidatesB: ["e014-alt"],
      },
    ],
  },

  S233: {
    id: "S233",
    name: "纵向深井",
    enName: "Vertical Shaft Narrative",
    mediaKind: "full_video",
    category: "整片视频风格",
    definition:
      "以一根纵向贯穿的管道作为视觉主轴，镜头随流程逐层向下推进，每层分流扣减并同步更新顶部读数，直到底部定格结果。",
    coreTraits: [
      { label: "看主轴", text: "一根连续纵管贯穿全片，观众始终知道自己处在第几层。" },
      { label: "看读数", text: "顶部读数位置固定不变，场景向上滑行并同步扣减。" },
      { label: "看比例", text: "每层分走一股后，管道宽度真实收窄，数量变化直观可见。" },
    ],
    fitTasks: ["成本与预算去向拆解", "转化漏斗与损耗科普", "一笔钱花到哪了短片"],
    fitLimit: "不适合没有先后损耗关系或需要横向对比多个平行对象的主题。",
    whyItWorks: "把枯燥的减法报表转化为「跟着液体下潜」的连续空间叙事，观众更容易看懂每一笔去向的比例分量。",
    howToMake: ["开场先在顶部亮出起始总量。", "逐层按真实比例侧向分流，管道宽度与顶部数字同步扣减。", "到底部放缓停稳，留足 2–3 秒展示最终剩余值。"],
    commonPitfalls: ["管道宽窄变化与数字扣减不成比例。", "下潜速度太快导致层名来不及读完。"],
    generalPromptZh:
      "用纵向深井整片风格讲述【主题的总量与分流去向】。画面中央设一根纵向贯穿的主管，顶部固定当前读数。镜头随内容逐层向下推进，每层向侧方分出一股并同步扣减数字与主管宽度，最后落底定格展示剩余结论。",
    generalMotionZh: "开场亮相 1 秒，中段逐层减速停靠供读数，结尾全景/结果停稳至少 2 秒。",
    generalPromptEn:
      "Produce a Vertical Shaft full-video narrative showing how [TOTAL_VALUE] flows and narrows through layers. Keep a fixed top readout while the scene scrolls upward along a central pipe that splits side branches proportionally at each layer before settling on the final remainder.",
    cases: [
      {
        id: "s233-main",
        styleId: "S233",
        title: "纵向深井（11s 账单去向）",
        shortTitle: "纵向深井",
        topicTag: "纵向空间叙事",
        mediaType: "live_video",
        duration: 11,
        durationLabel: "11 秒",
        availableAspects: ["16:9", "9:16"],
        videoUrl: "/files/library/samples/S233/loop.webm",
        posterUrl: "/files/library/samples/S233/poster.jpg",
        stageUrl: "/looks/stage/S233.html",
        sourceLabel: "实时可调样片",
        rightsPolicy: "editable_template",
        storyNote: "演示 1000 元账单逐层分流扣减到最后剩余的完整 11 秒竖向短片。",
        highlights: "纵向主轴 · 比例收窄 · 读数固定",
        segments: [
          { id: "sh1", start: 0.0, end: 1.1, label: "顶部总数亮相" },
          { id: "sh2", start: 1.1, end: 7.5, label: "逐层分流扣减" },
          { id: "sh3", start: 7.5, end: 11.0, label: "落底定格结论" },
        ],
        traits: [
          { dim: "layout", label: "单一纵向主轴贯穿", value: "中心管道贯穿全片，信息沿上下轴线依次展开，极适合竖屏观看", scope: "整片结构" },
          { dim: "camera", label: "读数固定、世界向上滑", value: "顶部关键数值锁定视线锚点，背景层稳定上移形成下潜体感", scope: "整片运镜" },
          { dim: "rhythm", label: "减速停靠＋落底长留", value: "经过每个分流节点短暂停稳，底部留足时间消化结果", scope: "整片节奏" },
        ],
      },
      {
        id: "s230-alt",
        styleId: "S230",
        title: "横向时间长桌（13s 空间叙事）",
        shortTitle: "横向长桌",
        topicTag: "独立风格 S230",
        mediaType: "live_video",
        duration: 13,
        durationLabel: "13 秒",
        availableAspects: ["16:9", "9:16"],
        videoUrl: "/files/library/samples/S230/loop.webm",
        posterUrl: "/files/library/samples/S230/poster.jpg",
        stageUrl: "/looks/stage/S230.html",
        sourceLabel: "库内整片对照 · S230",
        rightsPolicy: "editable_template",
        storyNote: "镜头沿连续长桌横向平移，每站摆一件实物和一句话，用一条墨线串联时间发展。",
        highlights: "横向平移 · 实物陈列 · 时间线",
        segments: [
          { id: "t1", start: 0.0, end: 2.0, label: "纵向切入横移" },
          { id: "t2", start: 2.0, end: 11.0, label: "逐站停靠讲述" },
          { id: "t3", start: 11.0, end: 13.0, label: "终站停稳收束" },
        ],
        traits: [
          { dim: "camera", label: "连续桌面横向平移", value: "用一条水平墨线与桌沿串联各个时间站点，不硬切镜头", scope: "时间线叙事" },
        ],
      },
    ],
    variants: [],
    nearStyles: [],
    comparisons: [
      {
        id: "full-vid-cmp", title: "比较整片空间方向", subtitle: "S233（11s）vs S230（13s）", tag: "独立短片 · 不强行变速",
        defaultA: "s233-main", defaultB: "s230-alt", aligned: false,
        fixedNote: "两条整片时长不同（11 秒 vs 13 秒），默认各自独立原速播放，不强行变速、不伪造逐帧同步；可选「同时从头开始」",
        commonPoint: "都采用「单轴连续运镜」把多节点信息串成一个完整世界。",
        diffPoints: ["S233 纵向深井擅长表达「总量递减 / 漏斗去向」，天然适配竖屏。", "S230 横向时间长桌擅长表达「时间演变 / 事件串联」，更适合横屏。"],
        candidatesB: ["s230-alt"],
      },
    ],
  },

  N008: {
    id: "N008",
    name: "克制的钢琴铺底",
    enName: "Restrained Piano Bed",
    mediaKind: "sound_design",
    category: "配乐与声音设计",
    definition:
      "以稀疏的钢琴单音搭配极轻的弦乐长音铺底，全程不加鼓点，刻意留出中频人声通道，适合知识科普与沉稳旁白。",
    coreTraits: [
      { label: "看配器", text: "每小节仅落 2–3 个钢琴单音，克制留白不炫技。" },
      { label: "看频段", text: "底层垫极轻弦乐长音，中频留给旁白人声不打架。" },
      { label: "看节奏", text: "全程没有鼓点和强打击乐，情绪平稳耐听。" },
    ],
    fitTasks: ["商业科普与深度解读", "企业品牌纪录片", "需要长时间人声口播的画外音"],
    fitLimit: "不适合强调强烈卡点剪辑、极限运动或热烈促销的快节奏内容。",
    whyItWorks: "克制的音符密度避免抢走观众对文案的理解力，同时用低频温暖长音托住情绪连贯性。",
    howToMake: ["配乐音量压在人声下方约 -18dB 至 -22dB。", "剪辑时尽量把转场或关键结论对齐到钢琴单音落点。", "结尾留出 2 秒自然余音衰减，不要突然斩断。"],
    commonPitfalls: ["旋律过于复杂或音量太大盖过旁白。", "鼓点进入过早破坏沉稳基调。"],
    generalPromptZh:
      "为【主题】配合克制的钢琴铺底配乐：稀疏柔和的原声钢琴单音（每小节 2–3 音），底层极轻暖弦乐长音托底，全程无鼓点、无人声，让出中频频率给旁白讲解，结尾自然余音淡出。",
    generalMotionZh: "",
    generalPromptEn:
      "Underscore [SUBJECT] with a restrained piano bed: sparse soft acoustic piano notes (2–3 per bar) over a very gentle sustained string pad, zero drums or vocals, leaving the mid-range clear for narration with a smooth natural tail fade.",
    // 声音同画面无缝切轨配置（PRD T15）
    soundLab: {
      videoOptions: [
        { id: "v-table", label: "搭配《横向时间长桌》静音画面", url: "/files/library/samples/S230/loop.webm", poster: "/files/library/samples/S230/poster.jpg" },
        { id: "v-iso", label: "搭配《等距微缩》静音画面", url: "/files/library/samples/S056/loop.webm", poster: "/files/library/samples/S056/poster.jpg" },
      ],
      tracks: [
        { id: "N008", title: "克制的钢琴铺底", url: "/files/library/media/N008/audio-385dc540.m4a", duration: 30.33, normGain: 0.92, note: "稀疏钢琴 + 轻弦乐，零鼓点让位旁白" },
        { id: "N153", title: "轻快木吉他", url: "/files/library/media/N153/audio-a84ef8ac.m4a", duration: 32.04, normGain: 0.78, note: "大调分解拨弦，更明亮有步进感" },
        { id: "N155", title: "悬疑低音", url: "/files/library/media/N155/audio-5ab54c1a.m4a", duration: 44.04, normGain: 0.65, note: "持续低音长鸣 + 两次敲击，制造张力" },
        { id: "N165", title: "清晨街道（环境声）", url: "/files/library/media/N165/audio-4761f858.m4a", duration: 12.02, normGain: 0.85, note: "近处鸟鸣 + 远处车流，真实空间感" },
      ],
    },
    cases: [
      {
        id: "n008-audio",
        styleId: "N008",
        title: "克制的钢琴铺底（30.3s）",
        shortTitle: "钢琴铺底",
        topicTag: "主音轨",
        mediaType: "audio",
        duration: 30.33,
        durationLabel: "30.3 秒",
        audioUrl: "/files/library/media/N008/audio-385dc540.m4a",
        posterUrl: "/files/library/samples/S230/poster.jpg",
        sourceLabel: "库内真实音轨",
        rightsPolicy: "reference_only",
        storyNote: "沉稳留白，适合科普与旁白长段讲述。",
        highlights: "零鼓点 · 稀疏单音 · 留白中频",
        segments: [],
        traits: [
          { dim: "sound", label: "稀疏单音留白", value: "每小节 2–3 个柔和钢琴单音配合极轻弦乐长音，全程无鼓点，中频让位旁白", scope: "科普与口播铺底" },
        ],
      },
      {
        id: "n153-audio",
        styleId: "N153",
        title: "轻快木吉他（32.0s）",
        shortTitle: "轻快吉他",
        topicTag: "明亮对比",
        mediaType: "audio",
        duration: 32.04,
        audioUrl: "/files/library/media/N153/audio-a84ef8ac.m4a",
        posterUrl: "/files/library/samples/S230/poster.jpg",
        sourceLabel: "库内真实音轨 · N153",
        rightsPolicy: "reference_only",
        storyNote: "单把尼龙弦吉他大调分解拨弦，轻快温暖。",
        highlights: "大调明亮 · 生活感强",
        segments: [],
        traits: [{ dim: "sound", label: "木吉他分解拨弦", value: "单把原声吉他明亮大调拨弦，无鼓无人声，传递轻松亲近感", scope: "日常/故事向" }],
      },
      {
        id: "n155-audio",
        styleId: "N155",
        title: "悬疑低音（44.0s）",
        shortTitle: "悬疑低音",
        topicTag: "张力对比",
        mediaType: "audio",
        duration: 44.04,
        audioUrl: "/files/library/media/N155/audio-5ab54c1a.m4a",
        posterUrl: "/files/library/samples/S230/poster.jpg",
        sourceLabel: "库内真实音轨 · N155",
        rightsPolicy: "reference_only",
        storyNote: "低沉持续长音配合两次涨落与敲击，适合悬念开场。",
        highlights: "低频铺陈 · 悬念拉满",
        segments: [],
        traits: [{ dim: "sound", label: "低频长音张力", value: "持续低沉长音缓缓上推，点缀极少敲击，制造问题悬念", scope: "悬念/揭秘" }],
      },
      {
        id: "n165-audio",
        styleId: "N165",
        title: "清晨街道（12.0s 环境声）",
        shortTitle: "清晨街道",
        topicTag: "拟音环境",
        mediaType: "audio",
        duration: 12.02,
        audioUrl: "/files/library/media/N165/audio-4761f858.m4a",
        posterUrl: "/files/library/samples/S230/poster.jpg",
        sourceLabel: "库内真实音轨 · N165",
        rightsPolicy: "reference_only",
        storyNote: "近处鸟鸣与远处连续车流，适合直接铺出真实清晨空间。",
        highlights: "真实环境 · 空间层次",
        segments: [],
        traits: [{ dim: "sound", label: "真实自然环境底噪", value: "近景鸟叫与远景车流形成前中后声场纵深，无台词干扰", scope: "环境铺底" }],
      },
    ],
    variants: [],
    nearStyles: [],
    comparisons: [],
  },
};

/** 从目录数据中解析某条目的真实视觉封面（样本 > 处理后效果图/封面 > 自有动态示意） */
function resolveItemVisual(catalogData, item) {
  if (!item || !item.id) return null;
  const smp = catalogData?.samples?.[item.id];
  if (smp?.poster || smp?.loop) {
    return {
      poster: smp.poster || "",
      video: smp.loop || "",
      mediaType: smp.loop ? "video" : "image",
      isSample: true,
    };
  }
  const c = item.cover || {};
  if (c.pair?.[1]) {
    return { poster: c.pair[1], video: "", mediaType: "image", isSample: false };
  }
  if (c.type === "image" && c.url) {
    return { poster: c.url, video: "", mediaType: "image", isSample: false };
  }
  if (c.type === "video" && (c.poster || c.url)) {
    return { poster: c.poster || "", video: c.url || "", mediaType: "video", isSample: false };
  }
  const sk = catalogData?.sketches?.[item.id];
  if (sk && (!sk.from || sk.from === item.id) && (sk.poster || sk.loop)) {
    return {
      poster: sk.poster || "",
      video: sk.loop || "",
      mediaType: sk.loop ? "video" : "image",
      isSample: false,
    };
  }
  return null;
}

/** 从目录中严格按专业库 lib（优先 similar + 同 sub）挑选最多 4 个真正相关的相近风格；宁缺毋滥，绝不按粗粒度 kind 凑数 */
function buildAutoNearStyles(detailData, catalogData, selfId, existingIds = new Set()) {
  const items = catalogData?.items || [];
  if (!items.length) return [];

  const byId = new Map(items.map((it) => [it.id, it]));
  const libNames = new Map((catalogData?.taxonomy?.libs || []).map((l) => [l.code, l.name]));
  const similarIds = new Set((detailData.related?.similar || []).map((x) => x.id));
  const selfItem = byId.get(selfId);
  const selfLib = detailData.place?.lib || selfItem?.lib || "";
  const selfSub = detailData.place?.sub || selfItem?.sub || "";
  const selfAlso = new Set([...(detailData.place?.also || []), ...(selfItem?.also || [])]);
  const selfCat = detailData.asset?.category || selfItem?.category || "";
  const selfTokens = new Set([
    ...(selfItem?.facets?.moods || []),
    ...(selfItem?.facets?.contents || []),
    ...(selfItem?.tags || []),
  ]);
  const seen = new Set([selfId, ...existingIds]);

  const toNearCard = (it, vis, sourceLabel) => ({
    id: `rel-${it.id}`,
    styleId: it.id,
    styleName: it.name || it.id,
    title: `${it.id} · ${it.name || it.id}`,
    shortTitle: `${it.id} ${(it.name || "").slice(0, 5)}`,
    mediaType: vis.mediaType,
    imageUrl: vis.poster || "",
    videoUrl: vis.video || "",
    posterUrl: vis.poster || "",
    sourceLabel,
    diffSummary: (it.line || it.visual || it.summary || "可并排对比核心规律与表达差异").slice(0, 36),
    traits: [],
  });

  const scoreTokens = (it) => {
    if (!selfTokens.size) return 0;
    let hits = 0;
    [...(it.facets?.moods || []), ...(it.facets?.contents || []), ...(it.tags || [])].forEach((tk) => {
      if (selfTokens.has(tk)) hits += 1;
    });
    return hits * 8;
  };

  // 情况 A：有专业库归属 lib（覆盖 style / effect / craft）
  if (selfLib) {
    const libLabel = libNames.get(selfLib) || selfLib;
    const sameLib = [];
    for (const it of items) {
      if (seen.has(it.id) || it.lib !== selfLib) continue;
      const vis = resolveItemVisual(catalogData, it);
      if (!vis || (!vis.poster && !vis.video)) continue;
      let score = 50;
      if (similarIds.has(it.id)) score += 100;
      if (selfSub && it.sub === selfSub) score += 80;
      if (selfCat && it.category && it.category === selfCat) score += 10;
      score += scoreTokens(it);
      if (vis.isSample) score += 4;
      const label = selfSub && it.sub === selfSub
        ? `同库同类 · ${libLabel}/${selfSub}`
        : `同库参考 · ${libLabel}`;
      sameLib.push({ it, vis, score, label });
    }
    if (sameLib.length) {
      sameLib.sort((a, b) => b.score - a.score || a.it.id.localeCompare(b.it.id));
      return sameLib.slice(0, 4).map((x) => toNearCard(x.it, x.vis, x.label));
    }

    // 极少数同库无视觉条目时，仅允许明确声明了双向/关联库关系的条目（绝不跨库乱拉）
    const crossLinked = [];
    for (const it of items) {
      if (seen.has(it.id) || !it.lib) continue;
      const linked = (selfAlso.has(it.lib) && similarIds.has(it.id)) || (it.also || []).includes(selfLib);
      if (!linked) continue;
      const vis = resolveItemVisual(catalogData, it);
      if (!vis || (!vis.poster && !vis.video)) continue;
      let score = similarIds.has(it.id) ? 100 : 40;
      if (selfAlso.has(it.lib)) score += 20;
      score += scoreTokens(it);
      if (vis.isSample) score += 4;
      const targetLibLabel = libNames.get(it.lib) || it.lib;
      crossLinked.push({ it, vis, score, label: `关联库参考 · ${targetLibLabel}` });
    }
    crossLinked.sort((a, b) => b.score - a.score || a.it.id.localeCompare(b.it.id));
    return crossLinked.slice(0, 4).map((x) => toNearCard(x.it, x.vis, x.label));
  }

  // 情况 B：无 lib（70 条 tech 实现技术），严格限定同为 tech 且在 similar 或同 category
  const techMatches = [];
  for (const it of items) {
    if (seen.has(it.id) || it.kind !== "tech") continue;
    const isSim = similarIds.has(it.id);
    const sameCat = Boolean(selfCat && it.category === selfCat);
    if (!isSim && !sameCat) continue;
    const vis = resolveItemVisual(catalogData, it);
    if (!vis || (!vis.poster && !vis.video)) continue;
    const score = (isSim ? 100 : 0) + (sameCat ? 50 : 0) + (vis.isSample ? 4 : 0);
    techMatches.push({ it, vis, score, label: isSim ? "相近技术 · 综合对照" : `同类技术 · ${selfCat}` });
  }
  techMatches.sort((a, b) => b.score - a.score || a.it.id.localeCompare(b.it.id));
  return techMatches.slice(0, 4).map((x) => toNearCard(x.it, x.vis, x.label));
}

/** 规范化适合用途文案（支持 string / object / array） */
function extractFitTasks(a, spec) {
  if (typeof a.use === "string" && a.use.trim()) return a.use.split(/[、,，;；/]/).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  if (typeof spec.fit?.types === "string" && spec.fit.types.trim()) return spec.fit.types.split(/[、,，;；/]/).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  if (Array.isArray(spec.fit?.types)) return spec.fit.types.slice(0, 4);
  return ["商业科普与短片表达"];
}

/** 通用全库适配器：把 653 条任意资产（L1 精选 + L2 自动标准 + L3 纯文字）统一装配为 S056 方案 A Profile */
export function buildProfile(detailData, catalogData = null) {
  const a = detailData.asset || {};
  const id = a.id;

  // L1 精选样板：直接复用人工精选配置，并自动补齐缺失的相近风格与对照入口
  if (PILOT_PROFILES[id]) {
    const base = { ...PILOT_PROFILES[id] };
    const existingNear = base.nearStyles || [];
    if (!existingNear.length && base.mediaKind !== "sound_design") {
      const existingCaseIds = new Set((base.cases || []).map((c) => c.styleId).filter(Boolean));
      const autoNear = buildAutoNearStyles(detailData, catalogData, id, existingCaseIds);
      if (autoNear.length) {
        base.nearStyles = autoNear;
        const firstCase = base.cases?.[0];
        if (firstCase && !(base.comparisons || []).some((c) => c.id === "auto-near-cmp")) {
          base.comparisons = [
            ...(base.comparisons || []),
            {
              id: "auto-near-cmp",
              title: "和相近风格比",
              subtitle: "独立风格 ID",
              tag: "综合对照（构图不同）",
              defaultA: firstCase.id,
              defaultB: autoNear[0].id,
              aligned: false,
              fixedNote: `A 来自 ${id} ${base.name}；B 来自库内独立风格 ID（构图不同，仅并排对照）`,
              commonPoint: "同属相近表达方向，适合在方案定稿前做横向边界比较。",
              diffPoints: ["保留 A 的核心组织方式与特征规律。", "对比 B 的画面语言、节奏或材质差异，按需二选一或局部叠加。"],
              candidatesB: autoNear.map((x) => x.id),
            },
          ];
        }
      }
    }
    return base;
  }

  const spec = a.spec || {};
  const smp = detailData.sample;
  const files = (detailData.files || []).filter((f) => !f.missing);
  const demos = detailData.demos || [];
  const sk = detailData.sketch;
  const libCode = detailData.place?.lib || "";
  const libObj = (catalogData?.taxonomy?.libs || []).find((x) => x.code === libCode);
  const catLabel = libObj?.name || (a.kind === "tech" ? "实现技术" : a.kind === "effect" ? "单项动效" : a.kind === "craft" ? "创作手法" : a.category || "风格参考");

  // 提取可局部借用的 dims 列表
  const traitList = Object.entries(spec.dims || {})
    .slice(0, 6)
    .map(([k, v]) => ({ dim: k, label: DIM_LABELS[k] || k, value: String(v), scope: "可单独迁移" }));

  const cases = [];
  let mediaKind = "generic";
  let soundLab = null;
  let textLab = null;

  // 1) 技术条目（70 条 tech）：优先用前 4 条真实 demos
  if (a.kind === "tech" && demos.length) {
    mediaKind = "tech_tool";
    demos.slice(0, 4).forEach((dm, idx) => {
      if (!dm.loop && !dm.poster) return;
      cases.push({
        id: dm.id || `${id}-d${idx}`,
        styleId: id,
        title: dm.name || `示例 ${idx + 1}`,
        shortTitle: (dm.name || `示例${idx + 1}`).slice(0, 7),
        topicTag: "技术示例",
        mediaType: dm.loop ? "video" : "image",
        duration: null,
        durationLabel: dm.loop ? "真实录制" : "静帧示例",
        videoUrl: dm.loop || "",
        imageUrl: dm.poster || "",
        posterUrl: dm.poster || "",
        sourceLabel: dm.basis === "simulated" ? "模拟画面（非真实输出）" : dm.package ? `工具：${dm.package}` : "真实示例录制",
        rightsPolicy: "reference_only",
        storyNote: dm.text || a.role || "",
        highlights: dm.license ? `授权：${dm.license}` : (dm.text || "").slice(0, 28),
        demoId: dm.id,
        demoPrompt: dm.prompt || "",
        segments: [],
        traits: traitList.slice(0, 3),
      });
    });
  } else {
    // 2) 检查 before/after 对照图
    const beforeImg = files.find((f) => f.role === "before" && f.type === "image");
    const afterImg = files.find((f) => f.role === "after" && f.type === "image");
    if (beforeImg && afterImg) {
      mediaKind = "image_style";
      cases.push({
        id: `${id}-ba`,
        styleId: id,
        title: `${a.name}（前后对照）`,
        shortTitle: "前后对照",
        topicTag: "前后滑杆",
        mediaType: "before_after",
        durationLabel: "像素对齐对照",
        beforeUrl: beforeImg.url,
        afterUrl: afterImg.url,
        beforeLabel: beforeImg.subject || "处理前",
        afterLabel: afterImg.subject || "处理后",
        imageUrl: afterImg.url,
        posterUrl: afterImg.url,
        sourceLabel: afterImg.sourceName || "库内真实对照",
        rightsPolicy: "reference_only",
        storyNote: afterImg.alt || spec.oneLine || a.summary || "",
        highlights: "拖动滑杆直观比较处理前后",
        segments: [],
        traits: traitList.slice(0, 4),
      });
    }

    // 3) 检查 A/B 前后双镜头
    const shotA = files.find((f) => f.role === "a" && f.type === "video");
    const shotB = files.find((f) => f.role === "b" && f.type === "video");
    if (shotA && shotB) {
      mediaKind = "transition";
      cases.push({
        id: `${id}-ab`,
        styleId: id,
        title: `${a.name}（前后镜头）`,
        shortTitle: "前后镜头",
        topicTag: "切点连播",
        mediaType: "ab_video",
        durationLabel: "双镜头接力",
        shotAUrl: shotA.url,
        shotAPoster: shotA.poster || "",
        shotALabel: shotA.subject || "前一个镜头",
        shotBUrl: shotB.url,
        shotBPoster: shotB.poster || "",
        shotBLabel: shotB.subject || "后一个镜头",
        posterUrl: shotA.poster || shotB.poster || "",
        sourceLabel: shotA.sourceName || "库内镜头示例",
        rightsPolicy: "reference_only",
        storyNote: spec.oneLine || a.summary || "",
        highlights: "支持连着播放，观察切点衔接",
        segments: [],
        traits: traitList.slice(0, 4),
      });
    }

    // 4) 检查实时可调样片 sample
    if (smp?.loop) {
      mediaKind = libCode === "M03" ? "transition" : libCode === "V04" || libCode === "M02" ? "motion_text" : libCode === "V01" || libCode === "V02" ? "space_3d" : "full_video";
      const dur = smp.duration || 8;
      cases.push({
        id: `${id}-sample`,
        styleId: id,
        title: `${a.name}（实时样片）`,
        shortTitle: (a.name || "样片").slice(0, 7),
        topicTag: "代表作",
        mediaType: "live_video",
        duration: dur,
        durationLabel: `${dur} 秒`,
        availableAspects: smp.aspects || ["16:9"],
        videoUrl: smp.loop,
        posterUrl: smp.poster,
        stageUrl: `/looks/stage/${id}.html`,
        sourceLabel: "实时可调样片",
        rightsPolicy: "editable_template",
        storyNote: spec.oneLine || a.visual || a.action || a.summary || "",
        highlights: "支持参数化实时沙箱试演",
        segments: (spec.phases || []).slice(0, 4).map((p, i) => ({
          id: `ph-${i}`,
          start: Number(((p.from || 0) * dur).toFixed(1)),
          end: Number(((p.to || 1) * dur).toFixed(1)),
          label: (p.action || `阶段 ${i + 1}`).replace(/[。；].*$/, "").slice(0, 10),
        })),
        traits: traitList.slice(0, 5),
      });
      // 若包含可改文本参数且属于动态文字/标题类，自动挂载中文试排
      const firstTextParam = (smp.params || []).find((p) => p.type === "text" && p.default);
      if (firstTextParam && (libCode === "V04" || libCode === "M02" || libCode === "M01")) {
        const maxLen = firstTextParam.max || 12;
        textLab = {
          stageUrl: `/looks/stage/${id}.html`,
          paramKey: firstTextParam.key,
          maxRecommended: maxLen,
          presets: [
            { id: "short", label: "默认短句", values: { [firstTextParam.key]: String(firstTextParam.default) } },
            { id: "long", label: "长中文（溢出检测）", values: { [firstTextParam.key]: "这是一段用于测试换行与溢出安全提醒的较长中文标题" } },
            { id: "mixed", label: "中英混排", values: { [firstTextParam.key]: "AI 提效 2x".slice(0, maxLen) } },
          ],
        };
      }
    }

    // 5) 音频条目（自动组同库音轨切轨）
    const audioFiles = files.filter((f) => f.type === "audio");
    if (audioFiles.length) {
      mediaKind = "sound_design";
      const mainAudio = audioFiles[0];
      const tracks = [{
        id,
        title: a.name,
        url: mainAudio.url,
        duration: Number(mainAudio.seconds || 20),
        normGain: 0.88,
        note: (spec.oneLine || a.summary || "当前主音轨").slice(0, 26),
      }];
      // 自动从目录里找同库其他真实音轨（同 lib 优先，最多补 3 首）
      (catalogData?.items || [])
        .filter((it) => it.id !== id && it.cover?.type === "audio" && it.cover?.url)
        .sort((x, y) => Number(Boolean(libCode) && y.lib === libCode) - Number(Boolean(libCode) && x.lib === libCode) || x.id.localeCompare(y.id))
        .slice(0, 3)
        .forEach((it) => {
          tracks.push({
            id: it.id,
            title: it.name,
            url: it.cover.url,
            duration: Number(it.cover.seconds || 20),
            normGain: 0.82,
            note: (it.line || "库内真实音轨").slice(0, 26),
          });
        });
      soundLab = {
        videoOptions: [
          { id: "v-table", label: "搭配《横向时间长桌》静音画面", url: "/files/library/samples/S230/loop.webm", poster: "/files/library/samples/S230/poster.jpg" },
          { id: "v-iso", label: "搭配《等距微缩》静音画面", url: "/files/library/samples/S056/loop.webm", poster: "/files/library/samples/S056/poster.jpg" },
        ],
        tracks,
      };
      tracks.forEach((tr) => {
        cases.push({
          id: `${tr.id}-aud`,
          styleId: tr.id,
          title: `${tr.title}（${tr.duration.toFixed(1)}s）`,
          shortTitle: tr.title.slice(0, 7),
          topicTag: tr.id === id ? "主音轨" : "对照音轨",
          mediaType: "audio",
          duration: tr.duration,
          durationLabel: `${tr.duration.toFixed(1)} 秒`,
          audioUrl: tr.url,
          posterUrl: "/files/library/samples/S230/poster.jpg",
          sourceLabel: tr.id === id ? "库内真实音轨" : `库内音轨 · ${tr.id}`,
          rightsPolicy: "reference_only",
          storyNote: tr.note,
          highlights: tr.note,
          segments: [],
          traits: traitList.slice(0, 2),
        });
      });
    } else {
      // 6) 常规真实示例图/视频（剔除已归组的 before/after/a/b）
      const used = new Set([beforeImg?.url, afterImg?.url, shotA?.url, shotB?.url].filter(Boolean));
      files
        .filter((f) => !used.has(f.url) && (f.type === "image" || f.type === "video"))
        .slice(0, Math.max(0, 4 - cases.length))
        .forEach((f, idx) => {
          if (mediaKind === "generic" && f.type === "image") mediaKind = "image_style";
          if (mediaKind === "generic" && f.type === "video") mediaKind = "full_video";
          cases.push({
            id: `${id}-f${idx}`,
            styleId: id,
            title: f.subject || `${a.name} 示例 ${idx + 1}`,
            shortTitle: (f.subject || `示例${idx + 1}`).slice(0, 8),
            topicTag: f.type === "video" ? "视频示例" : "静帧示例",
            mediaType: f.type === "video" ? "video" : "image",
            duration: f.seconds || null,
            durationLabel: f.seconds ? `${Number(f.seconds).toFixed(1)} 秒` : "高清静帧",
            availableAspects: ["16:9"],
            imageUrl: f.url,
            videoUrl: f.type === "video" ? f.url : "",
            posterUrl: f.type === "image" ? f.url : f.poster || "",
            sourceLabel: f.sourceName || "库内真实示例",
            rightsPolicy: "reference_only",
            storyNote: f.alt || spec.oneLine || a.visual || a.summary || "",
            highlights: (f.alt || f.sourceName || "库内真实素材").slice(0, 30),
            segments: [],
            traits: traitList.slice(0, 4),
          });
        });

      // 7) 若仍不足 4 个且有真实动态示意 sketch，补充 1 条标明「动态示意」
      if (cases.length < 4 && sk?.loop && !cases.some((c) => c.videoUrl === sk.loop)) {
        if (mediaKind === "generic") mediaKind = "full_video";
        cases.push({
          id: `${id}-sketch`,
          styleId: id,
          title: `${a.name}（动态示意）`,
          shortTitle: "动态示意",
          topicTag: "动态示意",
          mediaType: "video",
          duration: null,
          durationLabel: "实时示意",
          videoUrl: sk.loop,
          posterUrl: sk.poster || "",
          sourceLabel: sk.simplified ? "简化动态示意" : "库内动态示意",
          rightsPolicy: "reference_only",
          storyNote: spec.oneLine || a.visual || a.action || a.summary || "",
          highlights: sk.simplified ? "简化示意（非实拍或最终渲染）" : "动态效果示意",
          segments: [],
          traits: traitList.slice(0, 4),
        });
      }
    }
  }

  // 8) 若全无媒体，标记为纯文字手法结构板（绝不放假播放器）
  if (!cases.length) {
    mediaKind = "text_craft";
  }

  const nearStyles = mediaKind === "sound_design" ? [] : buildAutoNearStyles(detailData, catalogData, id);
  const comparisons = [];
  if (cases.length >= 2 && mediaKind !== "sound_design") {
    comparisons.push({
      id: "intra-cmp",
      title: "换个案例看",
      subtitle: "同条目不同示例",
      tag: "综合对照",
      defaultA: cases[0].id,
      defaultB: cases[1].id,
      aligned: false,
      fixedNote: `均属于「${a.name}」，观察同一规则在不同题材或媒介下的表现`,
      commonPoint: (spec.core || [])[0] || `共享「${a.name}」核心视觉或叙事规律。`,
      diffPoints: ["保留相同的风格识别点。", "比较不同题材或媒介形态的适用度。"],
      candidatesB: cases.slice(1).map((c) => c.id),
    });
  }
  if (cases.length >= 1 && nearStyles.length > 0 && mediaKind !== "sound_design") {
    comparisons.push({
      id: "auto-near-cmp",
      title: "和相近风格比",
      subtitle: "独立风格 ID",
      tag: "综合对照（构图不同）",
      defaultA: cases[0].id,
      defaultB: nearStyles[0].id,
      aligned: false,
      fixedNote: `A 来自 ${id}「${a.name}」；B 来自库内独立风格 ID（构图不同，仅并排对照）`,
      commonPoint: "处于相近审美或表达方向，适合在选定方案前做横向边界比较。",
      diffPoints: [`A（${a.name}）：${(spec.core || [])[0] || a.visual || a.summary || "当前主体风格"}`, "B：对照不同风格语言或媒介表现，按需选用或局部叠加。"],
      candidatesB: nearStyles.map((x) => x.id),
    });
  }

  const rawDef = spec.oneLine || a.visual || a.action || a.role || a.summary || "暂无定义";
  const coreTraits = (spec.core || []).slice(0, 3).map((x, i) => ({
    label: ["看核心", "看层次", "看规律"][i] || `特征 ${i + 1}`,
    text: String(x),
  }));
  const ruleSummary = (spec.core || []).slice(0, 3).join("；") || rawDef;
  const dimLines = Object.entries(spec.dims || {}).slice(0, 4).map(([k, v]) => `${DIM_LABELS[k] || k}：${v}`).join("；");

  return {
    id,
    name: a.name || id,
    enName: spec.en?.name || "",
    mediaKind,
    category: catLabel,
    definition: rawDef,
    coreTraits: coreTraits.length ? coreTraits : [{ label: "核心", text: rawDef }],
    fitTasks: extractFitTasks(a, spec),
    fitLimit: (spec.unfit || [])[0] || "",
    whyItWorks: spec.principle || spec.why || spec.tech?.principle || spec.plain || "通过清晰的视觉语言与结构层次降低观众理解成本。",
    howToMake: a.kind === "tech" ? (spec.tech?.when || []).slice(0, 4) : (spec.build || []).slice(0, 5),
    commonPitfalls: a.kind === "tech" ? (spec.tech?.pitfalls || []).map((p) => `${p.wrong} → ${p.fix}`).slice(0, 4) : (spec.mistakes || []).slice(0, 4),
    techParams: a.kind === "tech" ? (spec.tech?.params || []) : [],
    hasSample: Boolean(smp),
    generalPromptZh: a.kind === "tech"
      ? `用 ${a.name} 为【主题】实现一段可控动画。原则：${spec.tech?.principle || a.role || rawDef}。提供 window.seekTo(秒) 并保持同一时间输出确定一致。`
      : `用「${a.name}」风格表现【主题】。核心规则：${ruleSummary}。${dimLines ? `参考维度：${dimLines}。` : ""}请根据新主题自行决定主体、文案、材质与配色，不要套用任何旧示例剧情。`,
    generalMotionZh: "",
    generalPromptEn: `Apply the "${spec.en?.name || a.name}" style/technique to [SUBJECT]. Adapt subject, copy, and palette freely to the new brief.`,
    soundLab,
    textLab,
    cases,
    variants: [],
    nearStyles,
    comparisons,
    textStructure: mediaKind === "text_craft" ? {
      plain: spec.plain || rawDef,
      steps: (spec.phases || []).map((p) => p.action).filter(Boolean).slice(0, 4),
      detail: Object.entries(spec.detail || {}).slice(0, 4),
    } : null,
  };
}

export function findProfileCase(profile, caseId) {
  return (
    (profile.cases || []).find((c) => c.id === caseId) ||
    (profile.variants || []).find((c) => c.id === caseId) ||
    (profile.nearStyles || []).find((c) => c.id === caseId) ||
    null
  );
}
