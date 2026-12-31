"""F07 原有 54 个词条（W0653–W0668、W0716–W0753）向 7 大类 / 20 小类 / 6 专属正交维度的无损升级映射（已修复错标与检索盲区）。"""

LEGACY_UPGRADE = {
    "W0653": {
        "sub": "A01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "先加速后柔和减速停稳",
            "消除生硬匀速折角"
        ],
        "displayMode": "匀速直线 vs 缓入缓出速度曲线对照动图",
        "related": [
            "W1738",
            "W0716",
            "W0717",
            "W0718"
        ],
        "extra_aliases": [
            "慢入慢出",
            "缓动曲线",
            "Ease In-Out"
        ],
        "extra_plain": [
            "让物体起步和停下来都有自然加减速，不生硬僵直地匀速移动"
        ],
        "extra_near": [
            {
                "id": "W1738",
                "name": "指数反冲与三阶贝塞尔曲线",
                "diff": "缓入缓出是通用对称平缓加减速基准；指数反冲与三阶贝塞尔进一步用陡峭速度峰值与越界回拉塑造凌厉干脆的动感性格"
            }
        ]
    },
    "W0716": {
        "sub": "A01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "主动作前短促反向回撤",
            "顺势加速冲向目标"
        ],
        "displayMode": "无预备直出 vs 反向蓄力冲出对照",
        "related": [
            "W0653",
            "W0654",
            "W1738",
            "W0717"
        ],
        "extra_aliases": [
            "预备动作",
            "反向蓄力",
            "Anticipation Curve"
        ],
        "extra_plain": [
            "冲出去之前先往反方向微微回撤攒劲，让动作更有爆发力和预告感"
        ],
        "extra_near": [
            {
                "id": "W1738",
                "name": "指数反冲与三阶贝塞尔曲线",
                "diff": "反向蓄力预备是独立可辨识的起跳前反向回撤动作设计；指数反冲曲线是借贝塞尔或多项式数学公式把轻微回撤直接编码进缓动函数"
            }
        ]
    },
    "W0718": {
        "sub": "A01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫"
            ],
            "spatial_dimension": [
                "一维属性与数值变化"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "去补间定格跳变",
            "机械节拍顿挫感"
        ],
        "displayMode": "平滑插值 vs 阶跃定格关键帧对比",
        "related": [
            "W1739",
            "W0747",
            "W0666",
            "W0653"
        ],
        "extra_aliases": [
            "步进关键帧",
            "定格插值",
            "Hold Keyframe",
            "Steps Easing"
        ],
        "extra_plain": [
            "去掉中间平滑过渡，让画面一格一格干脆跳到下一拍的机械或定格感"
        ],
        "extra_near": [
            {
                "id": "W1739",
                "name": "时间重映射与变速抽帧",
                "diff": "阶跃顿挫插值针对单个属性关键帧取消补间实现离散跳变；时间重映射与变速抽帧对整段复合动画的播放时间轴做快慢变速、倒播与全局抽帧"
            }
        ]
    },
    "W0654": {
        "sub": "A02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "高速拉长触底压扁",
            "体积守恒弹性回弹"
        ],
        "displayMode": "刚性落地 vs 挤压拉伸回弹对照",
        "related": [
            "W0717",
            "W0716",
            "W0724",
            "W1741"
        ],
        "extra_aliases": [
            "挤压与拉伸",
            "Q弹落地",
            "Squash & Stretch"
        ],
        "extra_plain": [
            "物体下落拉长、砸地压扁再弹起停稳，既保持体积不变又充满活力弹性"
        ],
        "extra_near": [
            {
                "id": "W1741",
                "name": "体积守恒动态微幅呼吸",
                "diff": "挤压拉伸回弹用于高速撞击与剧烈起跳的大幅度瞬间形变；体积守恒微幅呼吸用于待机静止状态下克制柔和的周期性微胀微缩"
            }
        ]
    },
    "W0717": {
        "sub": "A02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹",
                "手势跟手与实时响应"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "刚度阻尼实时解算",
            "微幅过冲柔和停稳"
        ],
        "displayMode": "固定时长缓动 vs 物理弹簧停稳对照",
        "related": [
            "W1764",
            "W0654",
            "W0720",
            "W1759"
        ],
        "extra_aliases": [
            "弹簧物理动效",
            "过冲回稳",
            "Spring ODE",
            "Damped Spring",
            "弹簧阻尼",
            "阻尼回弹",
            "欠阻尼",
            "临界阻尼",
            "过阻尼"
        ],
        "extra_plain": [
            "靠真实弹簧刚度和阻尼算出自然减速与微弱回弹，随时打断都能丝滑转向"
        ],
        "extra_near": [
            {
                "id": "W1764",
                "name": "可中断动画与中途平滑改道",
                "diff": "越位弹簧停稳聚焦单次运动由刚度与阻尼决定的物理落位曲线；可中断动画聚焦用户在动画半途反向操作时如何继承瞬时速度无缝折返"
            }
        ]
    },
    "W0719": {
        "sub": "A02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "主体先停末端甩摆",
            "层级逐节延迟跟随"
        ],
        "displayMode": "同步僵硬启停 vs 层级延迟甩尾对照",
        "related": [
            "W1742",
            "W1745",
            "W0654",
            "W0662"
        ],
        "extra_aliases": [
            "跟随与重叠",
            "惯性甩尾",
            "Follow Through",
            "弹性跟随"
        ],
        "extra_plain": [
            "主体已经刹停，挂在上面的吊牌、尾巴或子部件靠惯性多晃两下再慢慢稳住"
        ],
        "extra_near": [
            {
                "id": "W1742",
                "name": "正向动力学层级继承",
                "diff": "惯性延迟拖尾强调父级刹停后次级部件按时间差顺势甩摆的物理手感；正向动力学层级继承侧重父子骨骼变换矩阵的严格几何从属传递"
            }
        ]
    },
    "W0720": {
        "sub": "A02",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "手势跟手与实时响应",
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "越界阻尼阻力递增",
            "松手柔和回弹归位"
        ],
        "displayMode": "硬碰撞截断 vs 越界橡皮筋回弹对照",
        "related": [
            "W1759",
            "W0717",
            "W0752",
            "W1760"
        ],
        "extra_aliases": [
            "橡皮筋越界",
            "阻尼拉扯",
            "Rubber-Band Overscroll",
            "Rubber Band",
            "橡皮筋回弹"
        ],
        "extra_plain": [
            "页面划到顶或底还能像拉橡皮筋一样越拉越费劲，松手立刻温和弹回原位"
        ],
        "extra_near": [
            {
                "id": "W1759",
                "name": "手势跟手拖拽与速度惯性抛掷",
                "diff": "弹性拉扯粘连专指抵达边界后的非线性阻尼拉伸与回弹；手势跟手拖拽与速度抛掷涵盖自由区域内的跟手位移及离手后的初速度惯性滑行"
            }
        ]
    },
    "W0655": {
        "sub": "A03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "沿预设矢量曲线行进",
            "中心严格贴合轨道"
        ],
        "displayMode": "直线硬折 vs 曲线路径轨道行进图",
        "related": [
            "W1744",
            "W0721",
            "W0658",
            "W1752"
        ],
        "extra_aliases": [
            "轨道运动",
            "曲线路径移动",
            "Path Animation"
        ],
        "extra_plain": [
            "让图形或图标沿着画好的弯曲线条或闭合轨道稳稳滑行"
        ],
        "extra_near": [
            {
                "id": "W1744",
                "name": "路径切线朝向与约束跟随",
                "diff": "路径运动侧重物体中心点沿曲线轨迹行进的基础位移；路径切线朝向与约束跟随进一步约束车头/箭头始终对准曲线切线法向并联动多对象沿路径排布"
            }
        ]
    },
    "W0721": {
        "sub": "A03",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "横纵两轴分离缓动",
            "自然先升后降抛物弧"
        ],
        "displayMode": "死板对角直线 vs 分轴弧线抛物轨迹",
        "related": [
            "W0655",
            "W0654",
            "W1740",
            "W1757"
        ],
        "extra_aliases": [
            "弧线运动",
            "分轴抛物线",
            "Arc Motion"
        ],
        "extra_plain": [
            "把横竖移动拆开配不同曲线，让物体像扔出的小球一样划出优美自然的抛物弧线"
        ]
    },
    "W0722": {
        "sub": "A03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "首尾位置速度完全对齐",
            "多子周期整除无断点"
        ],
        "displayMode": "首尾无缝循环周期对齐示意图",
        "related": [
            "W1741",
            "W1767",
            "W0742",
            "W0655"
        ],
        "extra_aliases": [
            "无缝循环",
            "Perfect Loop",
            "无限循环动效"
        ],
        "extra_plain": [
            "最后一帧和第一帧位置速度严丝合缝，无限循环播放完全看不出重头开始的顿挫"
        ]
    },
    "W0656": {
        "sub": "B02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "重力下落互相撞击",
            "摩擦滚停与按需归位"
        ],
        "displayMode": "刚体多物件掉落撞击与滚停动图",
        "related": [
            "W0724",
            "W0739",
            "W0654",
            "W0723"
        ],
        "extra_aliases": [
            "刚体动力学",
            "重力碰撞",
            "Rigid Body Physics"
        ],
        "extra_plain": [
            "让一堆坚硬物体受重力掉下来互相磕碰、滚落再自然停稳的真实物理动效"
        ]
    },
    "W0724": {
        "sub": "B02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "质点弹簧局部凹陷",
            "碰撞后波纹果冻微颤"
        ],
        "displayMode": "软体果冻撞击凹陷与回弹颤动图",
        "related": [
            "W0656",
            "W0725",
            "W0654",
            "W0748"
        ],
        "extra_aliases": [
            "软体动力学",
            "果冻抖动",
            "Soft-Body Dynamics"
        ],
        "extra_plain": [
            "让物体像果冻或硅胶一样一撞就凹下去，表面还会泛起一圈圈Q弹微颤"
        ]
    },
    "W0725": {
        "sub": "B02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "锚点固定风场吹拂",
            "连续褶皱高光波浪传递"
        ],
        "displayMode": "薄片织物风动褶皱起伏动图",
        "related": [
            "W0724",
            "W1747",
            "W0743",
            "W0748"
        ],
        "extra_aliases": [
            "布料解算",
            "织物飘动",
            "Cloth Dynamics",
            "布料模拟"
        ],
        "extra_plain": [
            "钉住丝绸或旗帜一角让风吹过，看连续褶皱和反光顺着风向柔顺起伏传递"
        ]
    },
    "W0723": {
        "sub": "B03",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "连续有机与流体延展",
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "海量微粒按轮廓汇聚",
            "受风场从一侧渐次吹散"
        ],
        "displayMode": "粒子聚合标志与风散消解动图",
        "related": [
            "W1746",
            "W0743",
            "W1747",
            "W0737"
        ],
        "extra_aliases": [
            "粒子聚散",
            "微粒汇聚成形",
            "Particle Morph"
        ],
        "extra_plain": [
            "成百上千个光点或小颗粒先聚成图形文字，再被一阵风吹散的震撼动效"
        ],
        "extra_near": [
            {
                "id": "W1746",
                "name": "群集算法与自主避障编队",
                "diff": "粒子聚散成形按外部力场或目标轮廓坐标统一牵引粒子；群集算法让每个个体依据分离、对齐、凝聚局部规则自主涌现鸟群鱼群编队"
            }
        ]
    },
    "W0743": {
        "sub": "B03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "连续二维方向噪声场",
            "数百细线点元顺流游走"
        ],
        "displayMode": "矢量流场方向网格与粒子轨迹动图",
        "related": [
            "W1747",
            "W1746",
            "W0723",
            "W1767"
        ],
        "extra_aliases": [
            "流场动画",
            "Curl Noise 流线",
            "Flow Field"
        ],
        "extra_plain": [
            "在画面底层铺一张看不见的风向水流场，牵着几百条细线成群结队丝滑游走"
        ],
        "extra_near": [
            {
                "id": "W1747",
                "name": "柏林噪声与有机漂移驱动",
                "diff": "矢量流场驱动用二维方向向量场牵引大量轨迹线条顺流漫游；柏林噪声有机漂移侧重用连续标量梯度噪声给单个或多个图层叠加自然微幅漂浮与呼吸扰动"
            }
        ]
    },
    "W0657": {
        "sub": "C01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "隐藏直线裁切边界",
            "文字沿基线干净滑出"
        ],
        "displayMode": "隐形遮罩边界与文字滑出对照",
        "related": [
            "W1749",
            "W1748",
            "W0729",
            "W0746"
        ],
        "extra_aliases": [
            "裁切揭字",
            "基线滑出文字",
            "Mask Reveal Type"
        ],
        "extra_plain": [
            "用隐形裁切框挡住文字，让标题像从基线底下利落滑出来一样干干净净亮相"
        ],
        "extra_near": [
            {
                "id": "W1749",
                "name": "跟踪遮罩与动态蒙版揭露",
                "diff": "遮罩揭字专指文字沿直线裁切边界干净滑入的排印出场做法；跟踪遮罩与动态蒙版揭露覆盖以任意移动图形、实拍轮廓或亮度层作为蒙版揭示视频与图形的通用合成动效"
            }
        ]
    },
    "W0726": {
        "sub": "C01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "行内词组相互推挤让宽",
            "用字形拉伸演活词义"
        ],
        "displayMode": "相邻词汇推挤拉伸动态排印图",
        "related": [
            "W0728",
            "W1748",
            "W1765",
            "W1766"
        ],
        "extra_aliases": [
            "动态字义排版",
            "文字推挤形变",
            "Kinetic Squeeze"
        ],
        "extra_plain": [
            "让同一行里的词互相挤来挤去、拉宽压扁，直接用文字动作演活这句话的意思"
        ]
    },
    "W0727": {
        "sub": "C01",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "呈现数据趋势与对比"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "水平中缝独立字格",
            "上半片绕中轴翻落换字"
        ],
        "displayMode": "机场机械翻牌换字翻转过程图",
        "related": [
            "W0660",
            "W0747",
            "W0729",
            "W1751"
        ],
        "extra_aliases": [
            "机场翻牌字",
            "翻页字板",
            "Split-Flap Display"
        ],
        "extra_plain": [
            "像老机场和车站大屏那样，每个字母卡片绕中间横轴啪嗒啪嗒翻落换字"
        ]
    },
    "W0728": {
        "sub": "C01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "连续有机与流体延展",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "一维属性与数值变化"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "驱动可变字体字重轴",
            "粗细波峰沿整行平滑扫过"
        ],
        "displayMode": "可变字体字重轴波浪扫过动图",
        "related": [
            "W0726",
            "W1748",
            "W1765",
            "W0662"
        ],
        "extra_aliases": [
            "可变字体动效",
            "字重波浪",
            "Variable Font Motion"
        ],
        "extra_plain": [
            "调动可变字体的粗细轴，让加粗高亮像海浪一样顺着一行字柔滑滚过去"
        ]
    },
    "W0729": {
        "sub": "C01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫"
            ],
            "spatial_dimension": [
                "一维属性与数值变化"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "闪烁竖线光标逐字敲入",
            "句中停顿局部退格改写"
        ],
        "displayMode": "打字机逐字输入与退格改写动图",
        "related": [
            "W0657",
            "W0727",
            "W1748",
            "W0718"
        ],
        "extra_aliases": [
            "打字机动效",
            "光标退格输入",
            "Typewriter Edit"
        ],
        "extra_plain": [
            "带着闪动的光标一个字一个字敲出来，还会停顿删掉几个字改写成新说法"
        ]
    },
    "W0658": {
        "sub": "C02",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "矢量描边起止百分比推进",
            "轮廓笔迹现场手绘而出"
        ],
        "displayMode": "矢量修剪路径描边生长动图",
        "related": [
            "W0730",
            "W0731",
            "W1752",
            "W0655"
        ],
        "extra_aliases": [
            "修剪路径",
            "线条生长",
            "Trim Paths"
        ],
        "extra_plain": [
            "让线条、手写签名或路线轮廓顺着笔画一笔一划现场长出来"
        ]
    },
    "W0730": {
        "sub": "C02",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "单一基点伸出主干",
            "节点一分为多逐级细分"
        ],
        "displayMode": "主干分叉枝干生长演进图",
        "related": [
            "W0658",
            "W0731",
            "W0736",
            "W1767"
        ],
        "extra_aliases": [
            "枝干生长",
            "树状分形动效",
            "Fractal Branch Growth",
            "生长动画"
        ],
        "extra_plain": [
            "像树枝或血管一样从一根主线长出去，到节点不断分叉延伸开成一片网络"
        ]
    },
    "W0731": {
        "sub": "C02",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "先勾外框轮廓",
            "平行或交错排线依次扫填"
        ],
        "displayMode": "外框勾勒接排线扫面填充动图",
        "related": [
            "W0658",
            "W0730",
            "W0749",
            "W1768"
        ],
        "extra_aliases": [
            "排线填充",
            "斜线扫面",
            "Cross-Hatch Fill"
        ],
        "extra_plain": [
            "先画出图形外框，再让一排排平行或交叉细线刷刷扫过去把里面填满"
        ]
    },
    "W0659": {
        "sub": "C03",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "对齐前后矢量锚点",
            "无切换连续插值变形"
        ],
        "displayMode": "矢量轮廓点对点平滑变形动图",
        "related": [
            "W1750",
            "W0732",
            "W0733",
            "W0748"
        ],
        "extra_aliases": [
            "图形变形",
            "矢量形变",
            "Path Morph",
            "形状变形"
        ],
        "extra_plain": [
            "不靠淡入淡出切换，直接让一个图形的边线丝滑扭动变成另一个图形"
        ],
        "extra_near": [
            {
                "id": "W1750",
                "name": "多路径无缝轮廓插值与图标变形",
                "diff": "形状轮廓变形侧重单条闭合矢量轮廓的点对点形态演化；多路径无缝轮廓插值与图标变形解决含多条笔画、孔洞或锚点数不等的复合图标（如汉堡变叉号、播放变暂停）防打结变形"
            }
        ]
    },
    "W0732": {
        "sub": "C03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "动态交并差实时运算",
            "切出锐利流动负空间"
        ],
        "displayMode": "动态布尔交并差负空间挖空图",
        "related": [
            "W0659",
            "W1749",
            "W0665",
            "W1765"
        ],
        "extra_aliases": [
            "布尔动画",
            "动态挖空",
            "Boolean Motion"
        ],
        "extra_plain": [
            "让隐藏或移动的几何图形实时在底图上做交集减法，切出利落变化的负空间图案"
        ]
    },
    "W0733": {
        "sub": "C03",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "显露锚点与切线手柄",
            "实时拉弯直线后收起辅助线"
        ],
        "displayMode": "钢笔锚点手柄实时牵引弯曲动图",
        "related": [
            "W0659",
            "W0658",
            "W1750",
            "W0665"
        ],
        "extra_aliases": [
            "钢笔手柄动效",
            "切线拉弯动画",
            "Bezier Control Motion"
        ],
        "extra_plain": [
            "把矢量锚点和切线手柄露出来，现场拉弯直线成形后再优雅藏起辅助线"
        ]
    },
    "W0660": {
        "sub": "D01",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫",
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "一维属性与数值变化"
            ],
            "communicative_role": [
                "呈现数据趋势与对比"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "按数位拆垂直滚带",
            "低位过九联动高位进位"
        ],
        "displayMode": "里程表滚轮逐位进位动图",
        "related": [
            "W1751",
            "W0734",
            "W0727",
            "W0747"
        ],
        "extra_aliases": [
            "里程表数字",
            "数字滚轮",
            "Slot-Machine Counter"
        ],
        "extra_plain": [
            "像老式汽车里程表一样，每位数字竖着滚动，个位过九带动十位跟着进一"
        ],
        "extra_near": [
            {
                "id": "W1751",
                "name": "平滑数字滚动计数与进度仪表",
                "diff": "机械进位滚轮强调按数位垂直滚带的实体机械里程表质感；平滑数字滚动计数与进度仪表侧重数值按缓动曲线连续递增并联动圆环或进度条实时映射"
            }
        ]
    },
    "W0734": {
        "sub": "D01",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "呈现数据趋势与对比",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "跳动数字紧贴图形顶端",
            "尺寸与数值严丝合缝同步"
        ],
        "displayMode": "柱条长高与顶端数值同步递增动图",
        "related": [
            "W1751",
            "W0660",
            "W0735",
            "W0661"
        ],
        "extra_aliases": [
            "数值绑定增长",
            "标签随柱攀升",
            "Bound Counter"
        ],
        "extra_plain": [
            "柱状图一边往上长，顶上的数字标签一边紧跟着往上滑并同步跳到最终数值"
        ]
    },
    "W0735": {
        "sub": "D01",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "一维属性与数值变化"
            ],
            "communicative_role": [
                "呈现数据趋势与对比",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "旧值起点锚定不动",
            "新值端点滑出后亮差额"
        ],
        "displayMode": "哑铃图旧值锚定与新值端点牵引动图",
        "related": [
            "W0734",
            "W1753",
            "W0660",
            "W1751"
        ],
        "extra_aliases": [
            "哑铃差值动效",
            "区间拉伸对比",
            "Dumbbell Range Pull"
        ],
        "extra_plain": [
            "钉住旧数据起点不动，让新数据圆点拉着连线滑向新刻度，停稳后再亮出涨跌幅"
        ]
    },
    "W0661": {
        "sub": "D02",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "呈现数据趋势与对比",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "长度伸缩与名次平滑换道",
            "锁定专属颜色与徽标身份"
        ],
        "displayMode": "多年度排名反超换道竞速条形图",
        "related": [
            "W0734",
            "W1753",
            "W0737",
            "W0741"
        ],
        "extra_aliases": [
            "动态榜单",
            "竞速条形图",
            "Racing Bar Chart",
            "动态条形图"
        ],
        "extra_plain": [
            "随年份推进各条榜单实时伸缩，谁数值反超就丝滑上下换道冲到前面"
        ]
    },
    "W0736": {
        "sub": "D02",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "呈现数据趋势与对比"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "总量色带按占比分裂汇合",
            "各支宽度之和全程守恒"
        ],
        "displayMode": "桑基能量分流与汇合守恒动图",
        "related": [
            "W0737",
            "W0730",
            "W1753",
            "W0740"
        ],
        "extra_aliases": [
            "桑基流动图",
            "能量分流动画",
            "Sankey Animation",
            "桑基图"
        ],
        "extra_plain": [
            "代表总量的宽色带一路往前流，遇到节点按比例分成几股且总宽度始终守恒"
        ]
    },
    "W0737": {
        "sub": "D02",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "呈现数据趋势与对比",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "先原位变色标记身份",
            "沿弧线飞赴新分区总数守恒"
        ],
        "displayMode": "散点矩阵变色与跨区聚合重组动图",
        "related": [
            "W0736",
            "W0661",
            "W1753",
            "W0723"
        ],
        "extra_aliases": [
            "点阵分组动效",
            "散点迁徙重组",
            "Beeswarm Regroup"
        ],
        "extra_plain": [
            "每个圆点代表一个人或样本，先原位变色打标，再飞去不同阵营重新排队且总数不变"
        ]
    },
    "W0738": {
        "sub": "D03",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "呈现数据趋势与对比",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "实线画到今日时间锚点",
            "未来切换虚线张开扇形预测带"
        ],
        "displayMode": "历史实线接未来虚线置信区间展开图",
        "related": [
            "W1753",
            "W1752",
            "W0658",
            "W0735"
        ],
        "extra_aliases": [
            "预测区间动效",
            "置信带展开",
            "Fan Chart Animation"
        ],
        "extra_plain": [
            "历史曲线用实线画到今天，往后变成虚线并同步张开越来越宽的上下预测区间"
        ]
    },
    "W0662": {
        "sub": "E01",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "同类元素共用动作模板",
            "按固定微差沿阅读序启动"
        ],
        "displayMode": "齐步硬出 vs 错峰序列波浪入场对照",
        "related": [
            "W1754",
            "W1756",
            "W0741",
            "W0719"
        ],
        "extra_aliases": [
            "错峰入场",
            "延迟序列",
            "Stagger Delay"
        ],
        "extra_plain": [
            "一排卡片或列表项不齐刷刷同时蹦出来，而是差着几十毫秒一个接一个丝滑登场"
        ],
        "extra_near": [
            {
                "id": "W1754",
                "name": "网格径向波纹错峰展开",
                "diff": "错峰序列编排按线性索引顺序依次递增启动延迟；网格径向波纹错峰按二维行列几何距离从中心、点击点或对角线向外呈波纹扩散"
            }
        ]
    },
    "W0739": {
        "sub": "E01",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "单起点受撞触发连锁",
            "动能接触碰撞逐站传递"
        ],
        "displayMode": "多米诺连锁碰撞触发全链路动图",
        "related": [
            "W0740",
            "W0656",
            "W0662",
            "W0747"
        ],
        "extra_aliases": [
            "连锁反应",
            "多米诺传力",
            "Rube Goldberg Motion"
        ],
        "extra_plain": [
            "推倒第一块后，力气靠实打实的接触碰撞一站接一站传过去引爆最后结果"
        ]
    },
    "W0740": {
        "sub": "E01",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "数据图表与信息结构"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "匀速机械与步进顿挫"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "上一站完工传出游标连线",
            "抵达后精准点亮下一节点"
        ],
        "displayMode": "流程图节点接力点亮与导流动图",
        "related": [
            "W0739",
            "W0736",
            "W0658",
            "W1756"
        ],
        "extra_aliases": [
            "流程交棒",
            "节点导流动效",
            "Pipeline Handoff"
        ],
        "extra_plain": [
            "流程图上一步完成后，光点沿着连线跑去点亮下一步，因果交接清清楚楚"
        ]
    },
    "W0741": {
        "sub": "E01",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "旧条目先平滑腾出空位",
            "新项随后顺势落位对齐"
        ],
        "displayMode": "列表插入元素让位与重排动图",
        "related": [
            "W1757",
            "W0662",
            "W0751",
            "W0752"
        ],
        "extra_aliases": [
            "让位重排",
            "列表插入动画",
            "Reflow Insert"
        ],
        "extra_plain": [
            "往列表或卡片墙塞进新内容时，原有项目先礼貌挪出空位，新项目再稳稳落进去"
        ],
        "extra_near": [
            {
                "id": "W1757",
                "name": "翻转布局动画与元素无缝重排",
                "diff": "插入让位重排聚焦单轴列表增删时相邻项腾位；翻转布局动画（FLIP）是跨网格、多列切换与容器重排通用的高性能几何插值工程方法"
            }
        ]
    },
    "W0663": {
        "sub": "E02",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "节拍卡点与循环律动",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "读取音频音量包络",
            "实时映射缩放位移密度"
        ],
        "displayMode": "音量包络实时驱动图形呼吸动图",
        "related": [
            "W1755",
            "W0742",
            "W1745",
            "W0722"
        ],
        "extra_aliases": [
            "音画联动",
            "响度驱动动效",
            "Audio Envelope Motion",
            "Audio Reactive",
            "音频响应动效"
        ],
        "extra_plain": [
            "声音一大图形就跟着膨胀跳动，声音一轻就收回来，实时踩着音量包络呼吸"
        ],
        "extra_near": [
            {
                "id": "W1755",
                "name": "频谱分频驱动与共振可视化",
                "diff": "音频响度驱动侧重单一总音量包络控制整体缩放或明暗；频谱分频驱动通过快速傅里叶变换（FFT）拆分低音鼓、中频人声与高频镲片分别驱动独立视觉通道"
            }
        ]
    },
    "W0742": {
        "sub": "E02",
        "dv": {
            "motion_driver": [
                "声画节拍与数据映射"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "节拍卡点与循环律动",
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "强化情绪与节奏律动",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "高能张力（强视觉冲击与物理感）"
            ]
        },
        "pairs": [
            "强拍主元素干脆盖印",
            "弱拍小装饰呼应律动"
        ],
        "displayMode": "音乐小节强弱拍分层卡点动图",
        "related": [
            "W1755",
            "W1756",
            "W0663",
            "W1766"
        ],
        "extra_aliases": [
            "卡点盖印",
            "强弱拍动效",
            "Beat Sync Motion"
        ],
        "extra_plain": [
            "踩准音乐重拍把大标题干脆砸进画面，轻拍补上小符号呼应，节奏感拉满"
        ]
    },
    "W0664": {
        "sub": "E03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "手势跟手与实时响应"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "拆前景中景远景多层",
            "前快后慢速差错开平移"
        ],
        "displayMode": "三层平面插画速差视差纵深动图",
        "related": [
            "W0667",
            "W1758",
            "W1762",
            "W0744"
        ],
        "extra_aliases": [
            "分层视差",
            "2.5D 视差移动",
            "Parallax Layers",
            "滚动视差",
            "Parallax"
        ],
        "extra_plain": [
            "把平面图拆成前中后好几层，往前走时近景划得快、远山动得慢，瞬间拉出立体空间"
        ]
    },
    "W0744": {
        "sub": "E03",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "沿主装配轴同步拉开",
            "停顿展示后再原路合拢"
        ],
        "displayMode": "三维产品沿轴爆炸拆解与合拢动图",
        "related": [
            "W0745",
            "W0664",
            "W0662",
            "W0746"
        ],
        "extra_aliases": [
            "爆炸拆解动画",
            "产品分层拉开",
            "Exploded Motion"
        ],
        "extra_plain": [
            "让紧密组装的机器零件沿着螺丝轴线整齐拉开悬停展示内部，再丝滑合回整机"
        ]
    },
    "W0745": {
        "sub": "E03",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "三维立体空间与物理场"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "滑开侧壁或揭起顶盖",
            "内部核心原位不动露出"
        ],
        "displayMode": "外壳滑动剖切揭示内腔动态图",
        "related": [
            "W0744",
            "W1749",
            "W0664",
            "W0746"
        ],
        "extra_aliases": [
            "动态剖切",
            "揭盖透视动画",
            "Cutaway Motion"
        ],
        "extra_plain": [
            "把外壳像拉滑门或掀盖子一样移开，里面零件纹丝不动地直接亮出来看个明白"
        ]
    },
    "W0667": {
        "sub": "F01",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "手势跟手与实时响应",
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "滚动距离直接映射进度",
            "停滚即停回滚原路倒播"
        ],
        "displayMode": "滚轮进度条与画面分镜双向联动图",
        "related": [
            "W1758",
            "W0664",
            "W0750",
            "W1762"
        ],
        "extra_aliases": [
            "滚动擦洗叙事",
            "Scrollytelling",
            "Scroll-Linked Motion"
        ],
        "extra_plain": [
            "手指往下滑页面就像拖动视频进度条，滑到哪画面演到哪，往回滑还能原路倒放"
        ],
        "extra_near": [
            {
                "id": "W1758",
                "name": "视口进度触发与吸顶固定叙事",
                "diff": "滚动驱动叙事强调滚动偏移量与动画进度的连续擦洗映射；视口进度触发与吸顶固定叙事进一步包含元素进入视口一次性触发及舞台吸顶（Pin）分幕切换"
            }
        ]
    },
    "W0750": {
        "sub": "F01",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "平滑缓动与克制减速",
                "手势跟手与实时响应"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "卡片位置圆角封面连续展开",
            "返回时原路缩回来源处"
        ],
        "displayMode": "列表卡片无缝展开为详情页对照",
        "related": [
            "W1757",
            "W1763",
            "W0667",
            "W1764"
        ],
        "extra_aliases": [
            "共享元素转场",
            "容器变换",
            "Hero Transition",
            "Container Transform"
        ],
        "extra_plain": [
            "点开一张小卡片时，它直接原地放大变形铺成详情页，关闭时又精准缩回原位"
        ],
        "extra_near": [
            {
                "id": "W1757",
                "name": "翻转布局动画与元素无缝重排",
                "diff": "共享容器展开导航聚焦点击卡片进入下一级详情页的父子层级变形；翻转布局动画（FLIP）聚焦同页面内筛选、排序或切换网格列数时多元素同步无缝重排"
            }
        ]
    },
    "W0751": {
        "sub": "F01",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "多元素群组与层级链"
            ],
            "timing_feel": [
                "手势跟手与实时响应"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向",
                "引导视线与建立焦点"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "光标临近中心平滑放大",
            "两侧邻居按距让出弧线"
        ],
        "displayMode": "程序坞悬停波峰放大与邻项让位图",
        "related": [
            "W1760",
            "W0741",
            "W1757",
            "W0750"
        ],
        "extra_aliases": [
            "Dock 放大",
            "悬停波浪让位",
            "Fish-Eye Hover"
        ],
        "extra_plain": [
            "鼠标滑过一排图标时，指到的那个平滑变大，左右邻居顺势轻轻让开形成波浪弧线"
        ]
    },
    "W0668": {
        "sub": "F02",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "等大灰块预占真实版面",
            "轻扫微光后原地无跳变填入"
        ],
        "displayMode": "空白转圈 vs 骨架屏扫光加载对照",
        "related": [
            "W0753",
            "W1762",
            "W1761",
            "W0741"
        ],
        "extra_aliases": [
            "骨架屏加载",
            "Shimmer Placeholder",
            "占位扫光"
        ],
        "extra_plain": [
            "内容还没刷出来前先用灰块摆好排版并轻轻扫过微光，加载好后原地替换不闪屏"
        ]
    },
    "W0752": {
        "sub": "F02",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "界面容器与空间页面"
            ],
            "timing_feel": [
                "手势跟手与实时响应",
                "蓄力冲刺与弹性回弹"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "拖起抬升投影",
            "靠近有效槽位亮虚框微吸附"
        ],
        "displayMode": "拖放抬升、落点预示与吸附落定图",
        "related": [
            "W1759",
            "W0741",
            "W0720",
            "W1760"
        ],
        "extra_aliases": [
            "拖拽吸附",
            "落点预览",
            "Drag & Drop Snap"
        ],
        "extra_plain": [
            "拖起卡片立刻浮起带阴影，靠近目标格子亮出虚框微微吸住，松手稳稳落槽"
        ]
    },
    "W0753": {
        "sub": "F02",
        "dv": {
            "motion_driver": [
                "用户手势与状态响应"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "蓄力冲刺与弹性回弹",
                "手势跟手与实时响应"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "提供交互反馈与空间定向"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "报错原位短促横向轻抖",
            "按钮就地变形切换对勾重试"
        ],
        "displayMode": "密码错误轻抖与提交态对勾变形图",
        "related": [
            "W1760",
            "W1761",
            "W1750",
            "W0668"
        ],
        "extra_aliases": [
            "报错抖动",
            "状态微反馈",
            "Validation Shake"
        ],
        "extra_plain": [
            "输错密码输入框原地短促摇头提醒，或者提交按钮就地变成加载圈再变成对勾"
        ]
    },
    "W0665": {
        "sub": "G01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "说明因果与结构演进",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "点线面基础几何拆分组合",
            "统一克制利落时间曲线"
        ],
        "displayMode": "点线面几何动态图形片头样片",
        "related": [
            "W1765",
            "W0746",
            "W0732",
            "W0659"
        ],
        "extra_aliases": [
            "MG 几何动效",
            "极简几何动态",
            "Geometric Motion"
        ],
        "extra_plain": [
            "全片只用干净的点线面和圆方块拆分组合、互相让位，利落讲清概念和因果"
        ],
        "extra_near": [
            {
                "id": "W1765",
                "name": "瑞士网格动力学与秩序排版运动",
                "diff": "几何动态图形泛指以点线面基础形体演化讲故事的通用视觉风格；瑞士网格动力学严格受多栏不对称网格线与国际主义排印秩序约束"
            }
        ]
    },
    "W0746": {
        "sub": "G01",
        "dv": {
            "motion_driver": [
                "关键帧与曲线插值"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "平滑缓动与克制减速"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "引导视线与建立焦点",
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "少动慢停单焦点法则",
            "同一时刻只突出一个主角"
        ],
        "displayMode": "科技旗舰新品发布会克制动效对照",
        "related": [
            "W0665",
            "W1765",
            "W1763",
            "W0657"
        ],
        "extra_aliases": [
            "科技发布会动效",
            "克制单焦点动效",
            "Apple-Style Motion"
        ],
        "extra_plain": [
            "全片极其克制高级，同一秒只动一个主角并留出超长柔和减速停顿，绝不花哨"
        ]
    },
    "W0747": {
        "sub": "G01",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "单元素几何与属性"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "说明因果与结构演进"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "统一节拍匀速走完固定行程",
            "干脆锁死停拍后精准传力"
        ],
        "displayMode": "精密机械齿轮步进锁位联动动图",
        "related": [
            "W0718",
            "W0727",
            "W0660",
            "W0739"
        ],
        "extra_aliases": [
            "精密步进动效",
            "钟表机械感",
            "Precision Stepping"
        ],
        "extra_plain": [
            "像瑞士机械表机芯一样走完一格咔哒锁死停稳，再把动作精准交接给下一个零件"
        ]
    },
    "W0666": {
        "sub": "G02",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "匀速机械与步进顿挫",
                "节拍卡点与循环律动"
            ],
            "spatial_dimension": [
                "二点五维分层与透视视差"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "主动压低刷新帧率至 8–12fps",
            "叠加微幅手工位移旋转偏差"
        ],
        "displayMode": "60fps 丝滑 vs 12fps 降帧拼贴顿挫对照",
        "related": [
            "W1768",
            "W0749",
            "W0718",
            "W1739"
        ],
        "extra_aliases": [
            "定格拼贴动效",
            "降帧拼贴",
            "Cutout Collage Motion"
        ],
        "extra_plain": [
            "故意把帧率压低并带点手工摆拍微偏，让剪纸照片和图形透出复古定格拼贴趣味"
        ],
        "extra_near": [
            {
                "id": "W1768",
                "name": "复古逐拍抽帧与手工肌理混合动效",
                "diff": "降帧定格拼贴偏重纸片剪切素材在低帧率下的位移摆拍感；复古逐拍抽帧与手工肌理混合动效涵盖一拍二/一拍三混合帧率、胶片颗粒与铅笔涂抹多媒介混合工艺"
            }
        ]
    },
    "W0748": {
        "sub": "G02",
        "dv": {
            "motion_driver": [
                "物理力学与弹簧仿真"
            ],
            "motion_target": [
                "整片全局与氛围场域"
            ],
            "timing_feel": [
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质",
                "强化情绪与节奏律动"
            ],
            "motion_intensity": [
                "中度叙事（平衡信息与动感）"
            ]
        },
        "pairs": [
            "色块靠近拉出黏滞液桥融合",
            "分离瞬间弹性拉丝回弹"
        ],
        "displayMode": "液态融球靠近融合与拉丝分离动图",
        "related": [
            "W0659",
            "W0724",
            "W1767",
            "W0725"
        ],
        "extra_aliases": [
            "融球动效",
            "液态粘连",
            "Gooey Metaball",
            "流体融球"
        ],
        "extra_plain": [
            "圆润的色块凑近时像水银和熔岩灯一样黏连融成一体，分开时还会拉丝弹回"
        ]
    },
    "W0749": {
        "sub": "G02",
        "dv": {
            "motion_driver": [
                "层级约束与程序规则"
            ],
            "motion_target": [
                "文字排印与矢量路径"
            ],
            "timing_feel": [
                "节拍卡点与循环律动",
                "连续有机与流体延展"
            ],
            "spatial_dimension": [
                "二维平面位移与形变"
            ],
            "communicative_role": [
                "塑造整片品牌与美学气质"
            ],
            "motion_intensity": [
                "克制微动（高无障碍友好）"
            ]
        },
        "pairs": [
            "三至五张手绘重描轮廓循环",
            "静止图形保持鲜活笔触微颤"
        ],
        "displayMode": "静止矢量线 vs 沸腾线手绘微颤对照",
        "related": [
            "W0666",
            "W1768",
            "W0731",
            "W1747"
        ],
        "extra_aliases": [
            "沸腾线",
            "手绘抖动轮廓",
            "Boiling Line",
            "Squigglevision"
        ],
        "extra_plain": [
            "用三四张略微不同的手绘重描轮廓低帧循环，让不动的线条和手写字也像活过来一样微微颤动"
        ]
    }
}
