"""F06 原有 44 个词条（W1264–W1282、W1299–W1323）向 8 大类 / 22 小类 / 6 专属正交维度的无损升级映射（已全量修复视角混拼、维度错标与双向 near）。"""

LEGACY_UPGRADE = {
    "W1300": {
        "sub": "A01",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "工业曲面与参数算法"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "程序化与模块化复用"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "等距与正交无畸变"
            ],
            "production_stage": [
                "资产建模与扫描重建"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "非破坏性布尔减法切削",
            "边缘小倒角抓高光"
        ],
        "displayMode": "布尔挖槽与倒角收口对照图",
        "related": [
            "W1687",
            "W1688",
            "W1268",
            "W1691"
        ],
        "extra_aliases": [
            "布尔建模",
            "实体切削",
            "Boolean"
        ],
        "extra_plain": [
            "用方块和圆柱互相挖洞切槽快速做出硬核工业凹槽和机甲结构"
        ],
        "extra_near": [
            {
                "id": "W1687",
                "diff": "布尔硬切靠实体并交差快速挖出硬朗切槽；细分曲面硬表面建模靠四边面控制笼与支撑边生成顺滑连续曲率"
            },
            {
                "id": "W1688",
                "diff": "布尔硬切靠多边形实体减法快速切槽易产生碎面；NURBS 工业曲面以数学公式直出绝对圆孔与 G2 车身曲面"
            }
        ]
    },
    "W1264": {
        "sub": "B01",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "微距局部特写"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "少量锐利三角切面",
            "关闭平滑着色保留棱线"
        ],
        "displayMode": "低面数棱面与高模平滑对照图",
        "related": [
            "W1265",
            "W1299",
            "W1698",
            "W1273"
        ],
        "extra_aliases": [
            "Low-Poly",
            "低模风格",
            "多边形切面",
            "低多边形建模"
        ],
        "extra_plain": [
            "用很少的三角形硬切面拼出干净利落、棱角分明的几何立体造型"
        ],
        "extra_near": [
            {
                "id": "W1698",
                "diff": "低多边形强调极简面数与整体几何概括风格；平直着色棱面雕塑聚焦关闭法线插值后在任意面数下刻意保留硬朗宝石切面反光"
            }
        ]
    },
    "W1265": {
        "sub": "B01",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "体素体积与点云重建"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "程序化与模块化复用"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "鸟瞰与沙盘俯视"
            ],
            "production_stage": [
                "资产建模与扫描重建"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "等大规则三维立方格",
            "阶梯像素化边缘"
        ],
        "displayMode": "体素立方网格与微缩场景对照图",
        "related": [
            "W1264",
            "W1696",
            "W1273",
            "W1308"
        ],
        "extra_aliases": [
            "Voxel",
            "体素风",
            "我的世界风立体"
        ],
        "extra_plain": [
            "像乐高和像素方块一样用一模一样的小正方体堆出来的立体造型"
        ],
        "extra_near": [
            {
                "id": "W1696",
                "diff": "体素积木刻意保留粗颗粒立方方块作为复古童趣外显风格；稀疏体积网格雕刻用高密 OpenVDB 体素作中间雕塑媒介以实现无拓扑限制的有机融合"
            }
        ]
    },
    "W1299": {
        "sub": "B01",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "资产建模与扫描重建"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "薄片零厚度折痕楞线",
            "哑光纸面柔和漫反射"
        ],
        "displayMode": "纸艺折面棱线与光照投影图",
        "related": [
            "W1264",
            "W1698",
            "W1266",
            "W1273"
        ],
        "extra_aliases": [
            "折纸三维",
            "纸艺几何",
            "Origami 3D"
        ],
        "extra_plain": [
            "像手工折纸一样由一片片带清晰折痕的薄纸面折出来的轻盈立体造型"
        ],
        "extra_near": [
            {
                "id": "W1698",
                "diff": "折纸棱面建模强调极薄纸片叠折与手工折痕开口；平直着色棱面雕塑多为封闭实心体块并关闭法线平滑"
            }
        ]
    },
    "W1266": {
        "sub": "B02",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "触觉肌理与做旧包浆",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "微距局部特写"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "细微指压凹凸纹理",
            "柔和哑光圆润倒角"
        ],
        "displayMode": "黏土指压肌理特写与整体造型图",
        "related": [
            "W1301",
            "W1267",
            "W1699",
            "W1690"
        ],
        "extra_aliases": [
            "黏土风",
            "定格黏土质感",
            "Claymation Look"
        ],
        "extra_plain": [
            "看着像手工捏出来的橡皮泥小人、表面留着淡淡指纹和圆润软边"
        ],
        "extra_near": [
            {
                "id": "W1699",
                "diff": "黏土手作刻意保留手工指压痕、微歪不对称与哑光软泥温润感；盲盒潮玩圆润比例造型追求工业注塑般光滑无瑕的表面与大头短身商业萌感"
            }
        ]
    },
    "W1267": {
        "sub": "B02",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "物理光影与反射折射"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "气压鼓胀曲面张力",
            "接缝压边微褶皱"
        ],
        "displayMode": "充气鼓胀与热压接缝局部放大图",
        "related": [
            "W1302",
            "W1266",
            "W1699",
            "W1303"
        ],
        "extra_aliases": [
            "充气软体",
            "气球造型",
            "Inflatable 3D"
        ],
        "extra_plain": [
            "像充了气的软气球和羽绒枕头那样鼓鼓囊囊、接缝处带挤压褶子的立体造型"
        ]
    },
    "W1301": {
        "sub": "B02",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "触觉肌理与做旧包浆",
                "物理光影与反射折射"
            ],
            "projection_view": [
                "微距局部特写",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "外翘杂乱短绒纤维",
            "逆光轮廓柔绒光晕"
        ],
        "displayMode": "毛毡短绒轮廓逆光特写图",
        "related": [
            "W1266",
            "W1699",
            "W1733",
            "W1267"
        ],
        "extra_aliases": [
            "毛绒风",
            "毛毡三维",
            "Plush 3D"
        ],
        "extra_plain": [
            "表面长满毛茸茸短绒毛、边缘在逆光下毛绒发亮的治愈系玩偶立体造型"
        ],
        "extra_near": [
            {
                "id": "W1737",
                "diff": "毛绒纤维塑形偏重玩具抱枕与萌宠短密绒毛质感风格；三维数字服装解算与毛发梳理涵盖写实长发簇与服装物理褶皱"
            }
        ]
    },
    "W1302": {
        "sub": "B02",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "物理光影与反射折射"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "三维充气字符鼓胀",
            "热压皱边与铝箔高光带"
        ],
        "displayMode": "三维充气气球字母与热压封边特写",
        "related": [
            "W1267",
            "W1270",
            "W1303",
            "W1728"
        ],
        "extra_aliases": [
            "三维气球字",
            "充气铝箔字母",
            "Balloon 3D Type"
        ],
        "extra_plain": [
            "像生日派对铝箔气球那样鼓起立体的三维金属反光字母造型"
        ]
    },
    "W1268": {
        "sub": "C02",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "物理光影与反射折射",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "微距局部特写"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "微米级倒角抓细高光线",
            "消除尖锐九十度假边"
        ],
        "displayMode": "直角硬边 vs 倒角高光对比放大图",
        "related": [
            "W1687",
            "W1300",
            "W1270",
            "W1725"
        ],
        "extra_aliases": [
            "产品倒角",
            "硬表面倒角",
            "Bevel Highlight"
        ],
        "extra_plain": [
            "给产品棱边切出极细圆润倒角、在灯光下勾出一条高级亮线的工业写实绝招"
        ],
        "extra_near": [
            {
                "id": "W1727",
                "diff": "写实产品倒角聚焦单个零件棱边的几何受光与高光条；色彩材质工艺组合关注整品多部件材质与表面工艺方案对比"
            }
        ]
    },
    "W1269": {
        "sub": "C02",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "物理光影与反射折射"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "微距局部特写"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "内外双层真实壁厚",
            "折射率偏移与焦散暗边"
        ],
        "displayMode": "单薄壳 vs 真实壁厚折射对比图",
        "related": [
            "W1305",
            "W1270",
            "W1700",
            "W1313"
        ],
        "extra_aliases": [
            "透明折射",
            "玻璃树脂渲染",
            "Glass Refraction"
        ],
        "extra_plain": [
            "透明玻璃或树脂模型必须做出真实内外壁厚度，光线穿过才会有高级扭曲折射"
        ]
    },
    "W1270": {
        "sub": "C02",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "物理光影与反射折射"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "微距局部特写"
            ],
            "production_stage": [
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "大面积软箱反射亮带",
            "低粗糙度高金属度"
        ],
        "displayMode": "金属曲面反射亮带与环境贴图对照",
        "related": [
            "W1303",
            "W1268",
            "W1725",
            "W1727"
        ],
        "extra_aliases": [
            "电镀镜面",
            "金属反射",
            "Chrome Reflection"
        ],
        "extra_plain": [
            "用大块干净柔光反光条映在电镀金属曲面上、一眼勾出高级工业造型弧度"
        ]
    },
    "W1303": {
        "sub": "C02",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "工业曲面与参数算法"
            ],
            "visual_strategy": [
                "物理光影与反射折射",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "资产建模与扫描重建",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "宏大史诗与先锋奇观"
            ]
        },
        "pairs": [
            "融球有机流动曲面",
            "高反差液态水银镜像"
        ],
        "displayMode": "液态水银融球曲面高光拉伸图",
        "related": [
            "W1270",
            "W1696",
            "W1267",
            "W1728"
        ],
        "extra_aliases": [
            "液态金属",
            "水银三维",
            "Liquid Chrome"
        ],
        "extra_plain": [
            "像流动的水银和融化铬金属那样圆滑连结、映出扭曲高光的先锋未来感造型"
        ]
    },
    "W1305": {
        "sub": "C02",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "物理光影与反射折射",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "微距局部特写",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "薄边缘逆光内部透红",
            "玉石蜡质柔和散射半径"
        ],
        "displayMode": "关闭与开启次表面散射薄壁透光对比",
        "related": [
            "W1269",
            "W1700",
            "W1266",
            "W1699"
        ],
        "extra_aliases": [
            "次表面散射",
            "SSS",
            "玉石透光感",
            "软糖蜡质透光"
        ],
        "extra_plain": [
            "让耳朵、玉石、蜡烛或软糖模型的薄边在逆光下透出温润内发光的真实体积感"
        ]
    },
    "W1271": {
        "sub": "C03",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "非写实平涂与白模检视"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "二次元与艺术化风格"
            ]
        },
        "pairs": [
            "两至三档硬切明暗色阶",
            "清晰外轮廓黑线描边"
        ],
        "displayMode": "写实渐变 vs 三渲二硬切色阶对比图",
        "related": [
            "W1704",
            "W1272",
            "W1733",
            "W1699"
        ],
        "extra_aliases": [
            "三渲二",
            "Cel Shading",
            "二次元渲染",
            "卡通着色"
        ],
        "extra_plain": [
            "把三维模型渲染得像日漫手绘平涂动画一样只有两三档干脆明暗色块和黑描边"
        ],
        "extra_near": [
            {
                "id": "W1704",
                "diff": "卡通三渲二聚焦离散色阶平涂明暗的整体赛璐璐观感；反面膨胀轮廓与手绘笔触着色深入解决线稿生成算法（Inverted Hull/Freestyle）与网点水彩笔触叠合"
            }
        ]
    },
    "W1272": {
        "sub": "C03",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "非写实平涂与白模检视",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "等距与正交无畸变"
            ],
            "production_stage": [
                "着色渲染与分层输出",
                "概念定型与灰盒原型"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "全场景纯哑光素白覆盖",
            "缝隙接触面柔和遮蔽暗影"
        ],
        "displayMode": "素白白模与成品材质双联对照图",
        "related": [
            "W1702",
            "W1717",
            "W1276",
            "W1314"
        ],
        "extra_aliases": [
            "白模渲染",
            "Clay Render",
            "素模检视"
        ],
        "extra_plain": [
            "剥掉所有花哨贴图颜色、只用纯哑光白石膏和角落暗影检视模型形体和空间关系"
        ],
        "extra_near": [
            {
                "id": "W1702",
                "diff": "白模环境遮蔽是剥离材质贴图只看纯素模形体的展示渲染；屏幕空间与烘焙环境光遮蔽（SSAO/Baked AO）是叠入成品渲染管线的缝隙阴影技术通道"
            },
            {
                "id": "W1717",
                "diff": "白模环境遮蔽是高精模型完成后的去纹理形体审视；灰盒白盒原型是建模最早期用粗略体块测试尺度的草稿空间"
            }
        ]
    },
    "W1304": {
        "sub": "C03",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "程序化与模块化复用",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "微距局部特写",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "着色渲染与分层输出",
                "资产建模与扫描重建"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "数学噪声节点无限分辨率",
            "参数滑块实时调锈蚀磨损"
        ],
        "displayMode": "节点参数渐变驱动表面肌理对照图",
        "related": [
            "W1691",
            "W1697",
            "W1278",
            "W1719"
        ],
        "extra_aliases": [
            "程序材质",
            "节点着色器",
            "Procedural Shader"
        ],
        "extra_plain": [
            "不靠拍照贴图而是用数学噪声节点算出来、放大无限清晰还能随时滑块改磨损的程序材质"
        ],
        "extra_near": [
            {
                "id": "W1691",
                "diff": "程序化节点纹理仅在既有网格表面生成贴图颜色与凹凸；节点化程序几何直接创建与改变三维实体顶点与面片"
            }
        ]
    },
    "W1273": {
        "sub": "D01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "鸟瞰与沙盘俯视"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "平行等距轴线无透视畸变",
            "规整方台微缩底座"
        ],
        "displayMode": "等距正交与普通透视畸变对比图",
        "related": [
            "W1306",
            "W1307",
            "W1308",
            "W1274"
        ],
        "extra_aliases": [
            "等距视角",
            "Isometric",
            "2.5D 微缩"
        ],
        "extra_plain": [
            "没有近大远小变形、像精致微缩玩具沙盘一样一目了然的等距小世界"
        ],
        "extra_near": [
            {
                "id": "W1730",
                "diff": "等距微缩依赖 35.264° 无透视平行投影表现秩序感；微缩比例建筑模型渲染可用常规透视结合实体桌面模型材质凸显手工温度"
            }
        ]
    },
    "W1306": {
        "sub": "D01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "鸟瞰与沙盘俯视",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "完整闭合微缩生态箱",
            "四季植被与小屋灯火"
        ],
        "displayMode": "完整微缩生态箱全景与细节放大图",
        "related": [
            "W1273",
            "W1308",
            "W1730",
            "W1722"
        ],
        "extra_aliases": [
            "微缩整景",
            "生态微缩箱",
            "Diorama Box"
        ],
        "extra_plain": [
            "把小屋、雪坡、树木和暖灯全装进一座精致完整微缩景观箱里的立体造景"
        ],
        "extra_near": [
            {
                "id": "W1730",
                "diff": "微缩生态整景追求写实泥土苔藓与自然微景观；微缩比例建筑模型渲染采用抽象纯净的椴木白卡纸事务所模型语汇"
            }
        ]
    },
    "W1307": {
        "sub": "D01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "剖切透视与装配拆解"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "剖面与内部穿透视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "潮玩手作与童趣微缩"
            ]
        },
        "pairs": [
            "仅留两面垂直背墙",
            "水平旋转 45° 双墙角落开放单间"
        ],
        "displayMode": "双墙角落微缩箱庭全景图",
        "related": [
            "W1273",
            "W1274",
            "W1306",
            "W1316"
        ],
        "extra_aliases": [
            "箱庭小屋",
            "等距房间",
            "Isometric Room"
        ],
        "extra_plain": [
            "去掉前两面墙、斜着看进去装满温馨家具小摆件的等距角落小房间"
        ]
    },
    "W1308": {
        "sub": "D01",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "轮廓体量与拓扑布线"
            ],
            "projection_view": [
                "鸟瞰与沙盘俯视",
                "超现实与非欧几何视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "宏大史诗与先锋奇观"
            ]
        },
        "pairs": [
            "平整地表配锯齿倒锥岩底",
            "虚空漂浮奇幻孤岛"
        ],
        "displayMode": "悬空浮岛地表与倒锥岩底对照图",
        "related": [
            "W1306",
            "W1273",
            "W1713",
            "W1309"
        ],
        "extra_aliases": [
            "浮岛",
            "天空之岛",
            "Floating Island 3D"
        ],
        "extra_plain": [
            "上面建着房子树林、底下拖着尖尖岩块漂在半空中的奇幻微缩浮岛"
        ],
        "extra_near": [
            {
                "id": "W1713",
                "diff": "悬浮浮岛沙盘聚焦单块截断底座的微缩生态；超现实漂浮重力颠倒场域作用于整片建筑群或室内外大空间的方向翻转"
            }
        ]
    },
    "W1274": {
        "sub": "E01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "剖面与内部穿透视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "切开屋顶与单侧外墙",
            "统一坐标摊开多房间动线"
        ],
        "displayMode": "完整建筑外观 vs 轴测剖屋内部对照",
        "related": [
            "W1714",
            "W1309",
            "W1310",
            "W1307"
        ],
        "extra_aliases": [
            "剖屋图",
            "建筑剖面",
            "Cutaway House"
        ],
        "extra_plain": [
            "像切蛋糕一样掀开屋顶或一面外墙，一眼看清屋里每个房间和楼梯动线"
        ],
        "extra_near": [
            {
                "id": "W1714",
                "diff": "轴测剖屋聚焦静态固定剖切的住宅户型与动线展示；实时剖切盒与多层建筑剖视支持沿三维包围盒任意深度交互切割多层大型综合体"
            }
        ]
    },
    "W1309": {
        "sub": "E01",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解",
                "程序化与模块化复用"
            ],
            "projection_view": [
                "剖面与内部穿透视角",
                "等距与正交无畸变"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "等高线阶梯层切薄片",
            "垂直截面露出地下岩层"
        ],
        "displayMode": "三维地质等高线层切剖块图",
        "related": [
            "W1274",
            "W1721",
            "W1308",
            "W1714"
        ],
        "extra_aliases": [
            "地貌切片",
            "地形剖面",
            "Terrain Cutaway"
        ],
        "extra_plain": [
            "把山峰和地下土层切成一块方方正正的剖面模型，侧面清晰标出各层地质结构"
        ],
        "extra_near": [
            {
                "id": "W1721",
                "diff": "层切地貌剖面把大地切成带地下岩层厚度的孤立切片方块；高度场程序地形模拟辽阔连续的地表山川与自然侵蚀地貌"
            }
        ]
    },
    "W1310": {
        "sub": "E01",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "工业曲面与参数算法"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解",
                "物理光影与反射折射"
            ],
            "projection_view": [
                "剖面与内部穿透视角",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "四分之一直角剖切外壳",
            "剖切面高对比色标识壁厚"
        ],
        "displayMode": "机械外壳四分之一剖腔与内芯特写",
        "related": [
            "W1274",
            "W1715",
            "W1275",
            "W1313"
        ],
        "extra_aliases": [
            "四分之一剖视",
            "剖腔图",
            "Cutaway Section"
        ],
        "extra_plain": [
            "把机器外壳利落地切掉四分之一，直接露出里面的齿轮、活塞或电池核心"
        ]
    },
    "W1275": {
        "sub": "E02",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "工业曲面与参数算法"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "沿装配轴等距悬停拉开",
            "保持严格相对嵌套方位"
        ],
        "displayMode": "整机闭合 vs 沿轴线爆炸分解对照",
        "related": [
            "W1311",
            "W1312",
            "W1715",
            "W1310"
        ],
        "extra_aliases": [
            "爆炸视图",
            "Exploded View",
            "产品拆解图"
        ],
        "extra_plain": [
            "把手机、耳机或相机零件顺着螺丝组装方向整齐拉开悬在半空，一眼看懂内部结构"
        ],
        "extra_near": [
            {
                "id": "W1715",
                "diff": "爆炸分解将整机所有壳体与零件沿装配轴彻底分离悬停；悬停分层内部核心透剖保留主体半身参照，仅向上或向外局部掀开关键功能层"
            }
        ]
    },
    "W1311": {
        "sub": "E02",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "工业曲面与参数算法"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解",
                "空间景深与透视错觉"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "宏大史诗与先锋奇观"
            ]
        },
        "pairs": [
            "以核心为圆心三维放射",
            "外圈小件内圈主芯节奏"
        ],
        "displayMode": "核心辐射状三维爆炸拆解图",
        "related": [
            "W1275",
            "W1312",
            "W1728",
            "W1715"
        ],
        "extra_aliases": [
            "放射爆炸图",
            "Radial Explode",
            "球心拆解"
        ],
        "extra_plain": [
            "以核心芯片或表芯为中心，所有零件像烟花定格一样朝四周球形悬停散开"
        ]
    },
    "W1312": {
        "sub": "E02",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "等距与正交无畸变",
                "鸟瞰与沙盘俯视"
            ],
            "production_stage": [
                "结构展示与可视化拆解"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "正俯视网格矩阵陈列",
            "按零件大小与功能分区"
        ],
        "displayMode": "三维拆机零件正俯视矩阵全家福",
        "related": [
            "W1275",
            "W1311",
            "W1726",
            "W1725"
        ],
        "extra_aliases": [
            "拆机全家福",
            "Knolling 3D",
            "零件平铺矩阵"
        ],
        "extra_plain": [
            "把整台设备拆成上百个大小零件，像强迫症一样横平竖直摆成方阵俯拍展示"
        ]
    },
    "W1276": {
        "sub": "E03",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "非写实平涂与白模检视"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "等距与正交无畸变"
            ],
            "production_stage": [
                "结构展示与可视化拆解",
                "资产建模与扫描重建"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "同机位实体叠合细线框",
            "背面隐线压暗防杂乱"
        ],
        "displayMode": "实体叠合拓扑线框检视图",
        "related": [
            "W1314",
            "W1716",
            "W1689",
            "W1272"
        ],
        "extra_aliases": [
            "线框渲染",
            "Wireframe",
            "布线展示"
        ],
        "extra_plain": [
            "在模型表面清晰叠出每一根四边面网格线，展示模型布线有多规整专业"
        ],
        "extra_near": [
            {
                "id": "W1716",
                "diff": "线框透视展示呈现单色细网格线交代形体拓扑走向；网格密度热力与布线检视渲染用伪彩热力色或曲率着色直接诊断面数过密与极点异常"
            },
            {
                "id": "W1689",
                "diff": "线框透视展示是将网格线叠在成品上做视觉结构呈现；动画变形拓扑是面向骨骼绑定与实时性能的底层布线工程规范"
            }
        ]
    },
    "W1313": {
        "sub": "E03",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "着色管线与空间视效"
            ],
            "visual_strategy": [
                "剖切透视与装配拆解",
                "物理光影与反射折射"
            ],
            "projection_view": [
                "剖面与内部穿透视角",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "写实工业与精工质感"
            ]
        },
        "pairs": [
            "外壳菲涅尔半透幽灵壳",
            "内部实心核心高对比高亮"
        ],
        "displayMode": "外壳半透与内部结构 X 光透视图",
        "related": [
            "W1276",
            "W1310",
            "W1269",
            "W1715"
        ],
        "extra_aliases": [
            "X光透视",
            "幽灵壳透视",
            "Ghosting X-Ray"
        ],
        "extra_plain": [
            "把外壳变成半透明幽灵壳，不用拆开就能直接看穿里面的精密零件和走线"
        ],
        "extra_near": [
            {
                "id": "W1715",
                "diff": "半透外壳透视不拆开外壳仅靠透明材质看穿内部；悬停分层透剖通过实体外壳分层揭起露出真实内部细节"
            }
        ]
    },
    "W1314": {
        "sub": "E03",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "多边形与细分网格"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "非写实平涂与白模检视"
            ],
            "projection_view": [
                "多机位与跨镜对照",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "结构展示与可视化拆解",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "中线对半分屏对照",
            "一侧最终成图一侧白模布线"
        ],
        "displayMode": "半成品渲染与半线框白模分屏对照",
        "related": [
            "W1276",
            "W1272",
            "W1716",
            "W1703"
        ],
        "extra_aliases": [
            "半线框对比",
            "Breakdown 分屏",
            "渲染布线对照"
        ],
        "extra_plain": [
            "画面一分为二，左边是逼真渲染成品、右边是裸露的网格线框，最能秀三维制作功底"
        ],
        "extra_near": [
            {
                "id": "W1703",
                "diff": "实体线框双半对照直接面向观众展示建模与渲染对比；多通道分层输出是面向后期精修的底层 EXR 数据通道"
            }
        ]
    },
    "W1277": {
        "sub": "H01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "桌面半喝咖啡与未合笔记本",
            "无台词交代刚发生事件"
        ],
        "displayMode": "空桌 vs 叙事道具布置前后对照",
        "related": [
            "W1315",
            "W1316",
            "W1278",
            "W1281"
        ],
        "extra_aliases": [
            "叙事置景",
            "环境讲故事道具",
            "Storytelling Props"
        ],
        "extra_plain": [
            "不用台词解释，靠桌上凉掉的半杯茶和翻开的日记本让观众秒懂刚才发生了什么"
        ]
    },
    "W1278": {
        "sub": "H01",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "触觉肌理与做旧包浆",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "微距局部特写",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "着色渲染与分层输出"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "高频触摸把手掉漆包浆",
            "墙角积灰符合重力逻辑"
        ],
        "displayMode": "崭新无瑕 vs 真实使用磨损特写对照",
        "related": [
            "W1277",
            "W1320",
            "W1304",
            "W1709"
        ],
        "extra_aliases": [
            "做旧磨损",
            "使用痕迹",
            "Weathering & Patina"
        ],
        "extra_plain": [
            "顺着人手最常摸的地方做出自然掉漆、油润包浆和磕痕，彻底消除假新塑料感"
        ]
    },
    "W1315": {
        "sub": "H01",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "多机位与跨镜对照",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "实拍连戏与场记管控"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "随剧情推进的消耗与残损",
            "同一物件三幕演变对照"
        ],
        "displayMode": "同一核心道具早中晚三阶段演变图",
        "related": [
            "W1277",
            "W1281",
            "W1282",
            "W1323"
        ],
        "extra_aliases": [
            "演变道具",
            "成长线索物",
            "Story Arc Prop"
        ],
        "extra_plain": [
            "让同一件关键道具随着剧情推进从崭新变旧、变残或液面降低，默默记下时间流逝"
        ]
    },
    "W1316": {
        "sub": "H01",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "成组日常杂物呼应人设",
            "杂而不乱的视觉集群"
        ],
        "displayMode": "不同性格主人的同户型房间陈设对照",
        "related": [
            "W1277",
            "W1278",
            "W1317",
            "W1307"
        ],
        "extra_aliases": [
            "环境叙事",
            "生活痕迹置景",
            "Environmental Storytelling"
        ],
        "extra_plain": [
            "用房间里散落的书堆、便利贴、绿植或外卖盒，一眼暴露住在这里的人是什么性格"
        ]
    },
    "W1279": {
        "sub": "H02",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "画面边缘虚化前景小物",
            "拉出纵深不遮挡主体手势"
        ],
        "displayMode": "无前景 vs 边缘前景点缀景深对照",
        "related": [
            "W1318",
            "W1319",
            "W1277",
            "W1706"
        ],
        "extra_aliases": [
            "前景遮挡",
            "前景置景",
            "Foreground Dressing"
        ],
        "extra_plain": [
            "在镜头最前面边角摆一盆植物或半个书架虚化入画，立刻把平扁画面拉出立体纵深"
        ],
        "extra_near": [
            {
                "id": "W1724",
                "diff": "前景陈设是通用实拍或三维场景的前景遮挡布置；虚拟制片数字景棚专指实体前景与实时 LED 背景墙虚实光影融合"
            }
        ]
    },
    "W1317": {
        "sub": "H02",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "空间景深与透视错觉"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "等距与正交无畸变"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "概念定型与灰盒原型"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "借书架地毯划定空间领地",
            "物理动线暗示人物关系"
        ],
        "displayMode": "室内家具分区平面与透视双视图",
        "related": [
            "W1279",
            "W1319",
            "W1717",
            "W1723"
        ],
        "extra_aliases": [
            "空间分区",
            "家具隔断",
            "Architectural Zoning"
        ],
        "extra_plain": [
            "不用砌砖墙，光靠沙发朝向、地毯边界和矮柜就把房间分成清楚的活动区和心理边界"
        ],
        "extra_near": [
            {
                "id": "W1731",
                "diff": "空间功能分区强调影视剧情中人物阵营与关系隔断；建筑渲染定帧服务于建筑设计提案与商业空间交付"
            }
        ]
    },
    "W1318": {
        "sub": "H02",
        "dv": {
            "spatial_scale": [
                "建筑集群与关卡场景"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "门框窗格实体画中画",
            "聚焦深处主体强化窥视感"
        ],
        "displayMode": "门窗实体框景纵深透视图",
        "related": [
            "W1279",
            "W1319",
            "W1706",
            "W1723"
        ],
        "extra_aliases": [
            "门窗框景",
            "实体画中画",
            "Sub-Framing Set"
        ],
        "extra_plain": [
            "透过门洞、窗棂或拱廊去框住深处的主角，天然制造电影级纵深和窥视层次"
        ],
        "extra_near": [
            {
                "id": "W1706",
                "diff": "框架式前景框景是任意现代或年代室内通用的门窗构图置景法；东方庭院借景与框景是包含水院回廊漏窗的完整建筑原型"
            }
        ]
    },
    "W1319": {
        "sub": "H02",
        "dv": {
            "spatial_scale": [
                "建筑集群与关卡场景"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "空间景深与透视错觉",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "宏大史诗与先锋奇观"
            ]
        },
        "pairs": [
            "前中后三层明确景深阶梯",
            "每层安排呼应视觉锚点"
        ],
        "displayMode": "前中后三层布景平面与透视拆解",
        "related": [
            "W1279",
            "W1318",
            "W1317",
            "W1723"
        ],
        "extra_aliases": [
            "三层纵深布景",
            "前中后景置景",
            "Deep-Space Staging"
        ],
        "extra_plain": [
            "把景别严谨排成前景、中景主戏、远景背景三层陈设，画面空间瞬间深邃通透"
        ]
    },
    "W1280": {
        "sub": "H03",
        "dv": {
            "spatial_scale": [
                "单体角色与雕塑体"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "轮廓体量与拓扑布线",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "概念定型与灰盒原型"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "服装廓形一眼定职业身份",
            "垂坠面料呼应角色性格"
        ],
        "displayMode": "不同职业与时代服装轮廓对照图",
        "related": [
            "W1322",
            "W1321",
            "W1320",
            "W1733"
        ],
        "extra_aliases": [
            "服化造型",
            "角色服装设计",
            "Costume Silhouette"
        ],
        "extra_plain": [
            "通过衣服剪裁轮廓、面料挺括或松垮，让角色一出场就自带职业与性格说服力"
        ],
        "extra_near": [
            {
                "id": "W1737",
                "diff": "服装造型侧重角色时代风格、款式配色与身份表达；三维数字服装解算与毛发梳理专注物理悬垂褶皱与引导线发丝工艺"
            }
        ]
    },
    "W1320": {
        "sub": "H03",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "标准透视人眼视角",
                "微距局部特写"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "严考时代工艺与标牌细节",
            "杜绝跨年代穿帮现代物件"
        ],
        "displayMode": "历史年代器物考据细节对照图",
        "related": [
            "W1278",
            "W1280",
            "W1321",
            "W1316"
        ],
        "extra_aliases": [
            "年代道具",
            "历史置景考据",
            "Period Set Accuracy"
        ],
        "extra_plain": [
            "拍八九十年代或古装戏时严格考证开关、家电、器皿样式，绝不混入现代穿帮物"
        ]
    },
    "W1321": {
        "sub": "H03",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "触觉肌理与做旧包浆",
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "标准透视人眼视角"
            ],
            "production_stage": [
                "概念定型与灰盒原型",
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "限制空间核心材质家族数量",
            "墙面家具服装肌理互为呼应"
        ],
        "displayMode": "空间核心材质家族统一情绪板",
        "related": [
            "W1280",
            "W1320",
            "W1727",
            "W1706"
        ],
        "extra_aliases": [
            "布景材质统一",
            "空间质地协调",
            "Material Cohesion"
        ],
        "extra_plain": [
            "让整个房间的木头、布艺、石材和人物衣服属于同一套协调质感，不杂乱出戏"
        ]
    },
    "W1322": {
        "sub": "H03",
        "dv": {
            "spatial_scale": [
                "微距部件与单品"
            ],
            "geometry_basis": [
                "有机雕塑与软体纤维"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "触觉肌理与做旧包浆"
            ],
            "projection_view": [
                "微距局部特写",
                "标准透视人眼视角"
            ],
            "production_stage": [
                "场景搭建与美术置景"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "高辨识随身手部小物",
            "特写镜头强化人物记忆点"
        ],
        "displayMode": "角色贴身标志配饰特写清单",
        "related": [
            "W1280",
            "W1277",
            "W1315",
            "W1733"
        ],
        "extra_aliases": [
            "角色配饰",
            "随身标志物",
            "Signature Hand Prop"
        ],
        "extra_plain": [
            "给角色配一件戴在手腕、胸口或常把玩的标志小物，特写一扫就认出是谁"
        ]
    },
    "W1281": {
        "sub": "H04",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "多机位与跨镜对照"
            ],
            "production_stage": [
                "实拍连戏与场记管控"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "跨镜锁定杯中液面与手位",
            "道具朝向方位零穿帮"
        ],
        "displayMode": "前后两镜同位道具连续性核对图",
        "related": [
            "W1323",
            "W1282",
            "W1315",
            "W1277"
        ],
        "extra_aliases": [
            "连戏管理",
            "防穿帮",
            "Continuity"
        ],
        "extra_plain": [
            "切镜头时盯紧水杯剩多少、眼镜戴没戴、物件摆哪边，绝不出现莫名闪现穿帮"
        ]
    },
    "W1282": {
        "sub": "H04",
        "dv": {
            "spatial_scale": [
                "室内房间与箱庭微缩"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序",
                "空间景深与透视错觉"
            ],
            "projection_view": [
                "多机位与跨镜对照"
            ],
            "production_stage": [
                "场景搭建与美术置景",
                "实拍连戏与场记管控"
            ],
            "aesthetic_tone": [
                "生活纪实与年代叙事"
            ]
        },
        "pairs": [
            "锁死同机位建筑空间骨架",
            "仅替换随年份演变的陈设"
        ],
        "displayMode": "同机位锁定骨架的昔日与今朝对照图",
        "related": [
            "W1281",
            "W1315",
            "W1320",
            "W1709"
        ],
        "extra_aliases": [
            "同景变迁",
            "时空演变对照",
            "Same-Set Time Lapse"
        ],
        "extra_plain": [
            "机位和房子骨架纹丝不动，只换家具陈设和墙面旧化，一眼看尽十年沧桑变迁"
        ]
    },
    "W1323": {
        "sub": "H04",
        "dv": {
            "spatial_scale": [
                "宏大地貌与跨尺度通用"
            ],
            "geometry_basis": [
                "实体置景与建筑构造"
            ],
            "visual_strategy": [
                "线索陈设与连戏秩序"
            ],
            "projection_view": [
                "多机位与跨镜对照"
            ],
            "production_stage": [
                "实拍连戏与场记管控"
            ],
            "aesthetic_tone": [
                "理性中立（工程与检视）"
            ]
        },
        "pairs": [
            "全视角定妆与桌面坐标拍档",
            "跨日复拍精准复原清单"
        ],
        "displayMode": "场记道具坐标与状态核对表样张",
        "related": [
            "W1281",
            "W1282",
            "W1315",
            "W1277"
        ],
        "extra_aliases": [
            "场记单",
            "连戏照片档案",
            "Script Continuity Sheet"
        ],
        "extra_plain": [
            "每场戏结束拍照登记所有道具坐标和消耗状态，隔天复拍一秒还原不穿帮"
        ]
    }
}
