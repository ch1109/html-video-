#!/usr/bin/env node
/**
 * 创作灵感库单领域实机用户旅程与检索用例自动化验收脚本（隔离端口 4301 专用）。
 *
 * 用法：
 *   node docs/taxonomy-loop/tests/e2e_domain_verify.mjs --field=02 --base=http://127.0.0.1:4301
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../../../tools/export_html_video.mjs";

const arg = (k, d = "") => (process.argv.find((x) => x.startsWith(`--${k}=`)) || "").slice(k.length + 3) || d;
const field = arg("field", "02").padStart(2, "0");
const base = arg("base", "http://127.0.0.1:4301");
if (/:4173/.test(base) || /:4199/.test(base)) {
  throw new Error("严禁触碰 4173 或 4199，请使用隔离端口 4301");
}

const outDir = path.resolve(`docs/taxonomy-loop/evidence/F${field}`);
fs.mkdirSync(outDir, { recursive: true });

// 各领域检索验收用例（每域 >=15 条，覆盖正向、英文、俗称、感觉、反向/边界、多维交叉）
const FIELD_CASES = {
  "02": {
    expectGroupsMin: 10,
    expectSubsMin: 30,
    expectLiveMin: 130,
    queries: [
      { id: "Q01", kind: "专业名", q: "瑞士网格", expectAny: ["瑞士网格"] },
      { id: "Q02", kind: "专业名", q: "客观物海报", expectAny: ["客观物海报"] },
      { id: "Q03", kind: "专业名", q: "波兰隐喻海报", expectAny: ["波兰隐喻海报学派"] },
      { id: "Q04", kind: "英文名", q: "Plakatstil", expectAny: ["客观物海报"] },
      { id: "Q05", kind: "英文名", q: "Slopegraph", expectAny: ["坡度图"] },
      { id: "Q06", kind: "英文名", q: "Scrollytelling", expectAny: ["交互滚动叙事版式"] },
      { id: "Q07", kind: "英文名", q: "Bento Grid", expectAny: ["Bento 便当格模块化看板"] },
      { id: "Q08", kind: "英文名", q: "ISOTYPE", expectAny: ["ISOTYPE 图像统计语言"] },
      { id: "Q09", kind: "俗称大白话", q: "宜家说明书", expectAny: ["无字装配图解说明书"] },
      { id: "Q10", kind: "俗称大白话", q: "小票", expectAny: ["热敏小票与点阵清单"] },
      { id: "Q11", kind: "俗称大白话", q: "蒙德里安", expectAny: ["风格派平面版式"] },
      { id: "Q12", kind: "俗称大白话", q: "企鹅", expectAny: ["三段式丛书封面网格"] },
      { id: "Q13", kind: "感觉描述", q: "药房极简", expectAny: ["药妆与实验室极简包装"] },
      { id: "Q14", kind: "感觉描述", q: "两极分化", expectAny: ["小提琴图"] },
      { id: "Q15", kind: "多词分词", q: "品牌 反白", expectAny: ["深浅底色与反白适配规范"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1488", expectAny: ["动态可变品牌识别"] },
      { id: "Q18", kind: "旧词条ID", q: "W1395", expectAny: ["复古票据版式"] },
    ],
    sampleTermId: "W1482",
    sampleDimButton: "专业分支",
  },
  "03": {
    expectGroupsMin: 9,
    expectSubsMin: 21,
    expectLiveMin: 85,
    queries: [
      { id: "Q01", kind: "俗称别名", q: "井字格", expectAny: ["三分构图"] },
      { id: "Q02", kind: "专业别名", q: "黄金螺旋", expectAny: ["螺旋路径构图"] },
      { id: "Q03", kind: "英文名", q: "Planimetric", expectAny: ["平实正面绝对对称"] },
      { id: "Q04", kind: "专业名", q: "Notan", expectAny: ["Notan 二元黑白灰块面构图"] },
      { id: "Q05", kind: "英文名", q: "Short-Siding", expectAny: ["短边留空与视线压迫"] },
      { id: "Q06", kind: "东方术语", q: "三远法", expectAny: ["三远法（高远/深远/平远）"] },
      { id: "Q07", kind: "东方术语", q: "日本「间」", expectAny: ["日本「间」（Ma）空间留白"] },
      { id: "Q08", kind: "平台俗称", q: "抖音遮挡", expectAny: ["短视频竖屏 UI 避让安全区"] },
      { id: "Q09", kind: "英文名", q: "Knolling", expectAny: ["直角平铺整理"] },
      { id: "Q10", kind: "英文名", q: "Van de Graaf", expectAny: ["Van de Graaf 古典页面构造"] },
      { id: "Q11", kind: "规格参数", q: "2.39:1", expectAny: ["2.39:1 宽银幕构图"] },
      { id: "Q12", kind: "导演联想", q: "王家卫", expectAny: ["脏前景遮挡"] },
      { id: "Q13", kind: "数字版式", q: "瀑布流", expectAny: ["瀑布流砌体网格"] },
      { id: "Q14", kind: "俗称大白话", q: "字压人", expectAny: ["图文跨边界重叠"] },
      { id: "Q15", kind: "专业技法", q: "眼神引导", expectAny: ["眼神凝视牵引"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1554", expectAny: ["短视频竖屏 UI 避让安全区"] },
      { id: "Q18", kind: "旧词条ID", q: "W0774", expectAny: ["三分构图"] },
    ],
    sampleTermId: "W1554",
    sampleDimButton: "作用层级",
  },
  "04": {
    expectGroupsMin: 9,
    expectSubsMin: 23,
    expectLiveMin: 95,
    queries: [
      { id: "Q01", kind: "基础字族", q: "旧体衬线", expectAny: ["旧体衬线体"] },
      { id: "Q02", kind: "中文书体", q: "老宋体", expectAny: ["老宋与康熙字典体"] },
      { id: "Q03", kind: "经典西文", q: "Helvetica", expectAny: ["新怪诞无衬线体"] },
      { id: "Q04", kind: "微排印", q: "字偶距", expectAny: ["字偶距光学微调"] },
      { id: "Q05", kind: "CLReq规范", q: "悬挂标点", expectAny: ["标点悬挂与行边光学对齐"] },
      { id: "Q06", kind: "OpenType", q: "c2sc", expectAny: ["真小型大写字母"] },
      { id: "Q07", kind: "字幕红线", q: "9 CPS", expectAny: ["字幕阅读速度与安全字数规范"] },
      { id: "Q08", kind: "竖排规则", q: "竖排", expectAny: ["古籍竖排书口与现代直排章法"] },
      { id: "Q09", kind: "打字机体", q: "打字机", expectAny: ["机械打字机等宽衬线体"] },
      { id: "Q10", kind: "屏显机制", q: "Ink Trap", expectAny: ["墨阱字体与屏显防断笔补偿"] },
      { id: "Q11", kind: "创意字形", q: "膨体", expectAny: ["膨体气泡轮廓字"] },
      { id: "Q12", kind: "创意字形", q: "液态", expectAny: ["液态流体扭曲字"] },
      { id: "Q13", kind: "彩字排印", q: "Emoji", expectAny: ["彩色Emoji与图标字体排印"] },
      { id: "Q14", kind: "可变字体", q: "slnt", expectAny: ["灰度等级、倾斜与斜体可变轴"] },
      { id: "Q15", kind: "无障碍", q: "阅读障碍", expectAny: ["无障碍与阅读障碍友好字体"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1597", expectAny: ["标点悬挂与行边光学对齐"] },
      { id: "Q18", kind: "旧词条ID", q: "W1048", expectAny: ["宋体明体"] },
    ],
    sampleTermId: "W1609",
    sampleDimButton: "排印功能层",
  },
  "05": {
    expectGroupsMin: 10,
    expectSubsMin: 26,
    expectLiveMin: 110,
    queries: [
      { id: "Q01", kind: "色空间", q: "OKLCH", expectAny: ["感知均匀色空间"] },
      { id: "Q02", kind: "色空间别名", q: "HSL", expectAny: ["感知均匀色空间"] },
      { id: "Q03", kind: "配色理论", q: "60-30-10", expectAny: ["色彩面积六三一法则"] },
      { id: "Q04", kind: "流行色调", q: "莫兰迪", expectAny: ["莫兰迪"] },
      { id: "Q05", kind: "流行色调", q: "多巴胺", expectAny: ["波普", "分块撞色"] },
      { id: "Q06", kind: "无障碍", q: "1.4.11", expectAny: ["无障碍明度对比度红线"] },
      { id: "Q07", kind: "色盲友好", q: "Okabe-Ito", expectAny: ["色觉障碍友好与冈部伊藤色盘"] },
      { id: "Q08", kind: "东方色谱", q: "日本和色", expectAny: ["日本和色与袭色目体系"] },
      { id: "Q09", kind: "陶瓷釉色", q: "天目", expectAny: ["东方黑釉天目与兔毫釉"] },
      { id: "Q10", kind: "织物面料", q: "牛仔", expectAny: ["牛仔斜纹织面"] },
      { id: "Q11", kind: "光学折射", q: "阿贝数", expectAny: ["棱镜色散与光学焦散斑"] },
      { id: "Q12", kind: "PBR基准", q: "菲涅尔", expectAny: ["常用介质折射率与菲涅尔反射"] },
      { id: "Q13", kind: "现代界面材质", q: "液态玻璃", expectAny: ["双层液态玻璃质感"] },
      { id: "Q14", kind: "工业材质", q: "硅胶", expectAny: ["亲肤软触硅胶与 PVD 真空镀膜"] },
      { id: "Q15", kind: "几何图案", q: "千鸟格", expectAny: ["千鸟格"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1682", expectAny: ["常用介质折射率与菲涅尔反射"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0897", expectAny: ["阳极氧化磨砂金属"] },
    ],
    sampleTermId: "W1682",
    sampleDimButton: "色质载体层",
  },
  "06": {
    expectGroupsMin: 8,
    expectSubsMin: 22,
    expectLiveMin: 90,
    queries: [
      { id: "Q01", kind: "建模技术", q: "Sub-D", expectAny: ["细分曲面硬表面建模"] },
      { id: "Q02", kind: "工业曲面", q: "NURBS", expectAny: ["工业级精确曲面建模"] },
      { id: "Q03", kind: "辐射场", q: "3DGS", expectAny: ["三维高斯泼溅实时辐射场"] },
      { id: "Q04", kind: "神经重建", q: "NeRF", expectAny: ["神经辐射场隐式重建"] },
      { id: "Q05", kind: "贴图管线", q: "UV 展开", expectAny: ["UV 展开与纹素密度规范"] },
      { id: "Q06", kind: "真实凹凸", q: "置换贴图", expectAny: ["置换贴图与微细分曲面"] },
      { id: "Q07", kind: "角色工艺", q: "布料解算", expectAny: ["三维数字服装解算与毛发梳理"] },
      { id: "Q08", kind: "实时光照", q: "Lumen", expectAny: ["实时动态全局光照与反射管线"] },
      { id: "Q09", kind: "虚拟几何", q: "Nanite", expectAny: ["视距分层与虚拟微多边形几何"] },
      { id: "Q10", kind: "产品视觉", q: "CMF", expectAny: ["色彩材质工艺组合可视化"] },
      { id: "Q11", kind: "建筑原型", q: "粗野主义", expectAny: ["粗野主义清水混凝土巨构"] },
      { id: "Q12", kind: "超现实空间", q: "非欧空间", expectAny: ["错视阶梯与不可能非欧空间"] },
      { id: "Q13", kind: "俗称别名", q: "Greebles", expectAny: ["部件拼装与表面机械细节密铺"] },
      { id: "Q14", kind: "建筑模型", q: "椴木建筑模型", expectAny: ["微缩比例建筑模型渲染"] },
      { id: "Q15", kind: "俗称别名", q: "低多边形建模", expectAny: ["低多边形"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1734", expectAny: ["神经辐射场隐式重建"] },
      { id: "Q18", kind: "旧词条ID", q: "W1273", expectAny: ["等距微缩"] },
    ],
    sampleTermId: "W1695",
    sampleDimButton: "空间尺度层级",
  },
  "07": {
    expectGroupsMin: 7,
    expectSubsMin: 20,
    expectLiveMin: 80,
    queries: [
      { id: "Q01", kind: "时间曲线", q: "Penner Easing", expectAny: ["指数反冲与三阶贝塞尔曲线"] },
      { id: "Q02", kind: "时间重映射", q: "Speed Ramp", expectAny: ["时间重映射与变速抽帧"] },
      { id: "Q03", kind: "运动模糊", q: "Smear Frame", expectAny: ["速度感运动模糊与残影拖尾"] },
      { id: "Q04", kind: "运动学", q: "IK 解算", expectAny: ["反向动力学末端目标解算"] },
      { id: "Q05", kind: "群集算法", q: "Boids", expectAny: ["群集算法与自主避障编队"] },
      { id: "Q06", kind: "动态排印", q: "Dynamic Type", expectAny: ["逐词基线弹升与字符波浪"] },
      { id: "Q07", kind: "遮罩揭露", q: "跟踪遮罩", expectAny: ["跟踪遮罩与动态蒙版揭露"] },
      { id: "Q08", kind: "数据动效", q: "桑基图", expectAny: ["桑基守恒分流"] },
      { id: "Q09", kind: "声音驱动", q: "FFT", expectAny: ["频谱分频驱动与共振可视化"] },
      { id: "Q10", kind: "布局重排", q: "View Transitions", expectAny: ["翻转布局动画与元素无缝重排"] },
      { id: "Q11", kind: "交互生态", q: "Lottie", expectAny: ["交互状态机与条件过渡混合"] },
      { id: "Q12", kind: "无障碍", q: "prefers-reduced-motion", expectAny: ["无障碍减弱动态与前庭保护降级"] },
      { id: "Q13", kind: "物理阻尼", q: "弹簧阻尼", expectAny: ["越位弹簧停稳", "可中断动画与中途平滑改道"] },
      { id: "Q14", kind: "动态美学", q: "瑞士动态网格", expectAny: ["瑞士网格动力学与秩序排版运动"] },
      { id: "Q15", kind: "复古工艺", q: "新粗野", expectAny: ["粗野快切动能与高反差撞击排印"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "保护旧词ID", q: "W0662", expectAny: ["错峰序列编排"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0729", expectAny: ["逐字打字与回删"] },
    ],
    sampleTermId: "W1762",
    sampleDimButton: "运动驱动机制",
  },
  "08": {
    expectGroupsMin: 7,
    expectSubsMin: 20,
    expectLiveMin: 90,
    queries: [
      { id: "Q01", kind: "日本作画", q: "Sakuga", expectAny: ["日本作画爆发与全帧高燃卡段"] },
      { id: "Q02", kind: "经典流派", q: "橡皮管", expectAny: ["经典好莱坞橡皮管弹性动画学派"] },
      { id: "Q03", kind: "现代流派", q: "UPA", expectAny: ["现代扁平几何与设计感动画学派"] },
      { id: "Q04", kind: "实验媒介", q: "Pinscreen", expectAny: ["针幕投影光影雕刻定格"] },
      { id: "Q05", kind: "剪影皮影", q: "Reiniger", expectAny: ["剪影动画与背光皮影透射演出"] },
      { id: "Q06", kind: "中国学派", q: "水墨动画", expectAny: ["中国水墨晕染动画学派"] },
      { id: "Q07", kind: "数字手绘", q: "Grease Pencil", expectAny: ["非写实三渲二叠加手绘逐帧笔触"] },
      { id: "Q08", kind: "传统工艺", q: "多平面摄影机", expectAny: ["多平面摄影机玻璃分层纵深"] },
      { id: "Q09", kind: "定格俗称", q: "黏土动画", expectAny: ["黏土定格动画"] },
      { id: "Q10", kind: "绑定俗称", q: "纸偶绑定", expectAny: ["二维骨骼绑定动画"] },
      { id: "Q11", kind: "实拍转译", q: "Rotoscope", expectAny: ["转描动画"] },
      { id: "Q12", kind: "口型表演", q: "Viseme", expectAny: ["音素嘴形库映射"] },
      { id: "Q13", kind: "循环步态", q: "Walk Cycle", expectAny: ["步行循环"] },
      { id: "Q14", kind: "胶片实验", q: "胶片直绘", expectAny: ["胶片直接刻画与无相机彩绘动画"] },
      { id: "Q15", kind: "东欧学派", q: "Svankmajer", expectAny: ["东欧与欧洲作者定格偶动画学派"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1809", expectAny: ["中国水墨晕染动画学派"] },
      { id: "Q18", kind: "保护旧词ID", q: "W1298", expectAny: ["物件拟人表演"] },
    ],
    sampleTermId: "W1809",
    sampleDimButton: "帧率节拍与时间质感",
  },
  "09": {
    expectGroupsMin: 8,
    expectSubsMin: 21,
    expectLiveMin: 80,
    queries: [
      { id: "Q01", kind: "保护大白话", q: "两个画面慢慢融在一起", expectAny: ["交叉叠化"] },
      { id: "Q02", kind: "日常俗称", q: "翻页", expectAny: ["卷页翻折"] },
      { id: "Q03", kind: "故障检索", q: "故障转场", expectAny: ["信号故障换场"] },
      { id: "Q04", kind: "光流修复", q: "光流转场", expectAny: ["光流无缝跳剪修复转场"] },
      { id: "Q05", kind: "光学曝光", q: "闪白", expectAny: ["过曝冲白换场"] },
      { id: "Q06", kind: "声画先导", q: "J-Cut", expectAny: ["声音先入画的声画错位转场"] },
      { id: "Q07", kind: "声画延续", q: "L-Cut", expectAny: ["声音延续出画的声画错位转场"] },
      { id: "Q08", kind: "运镜英文", q: "Whip Pan", expectAny: ["甩镜衔接"] },
      { id: "Q09", kind: "数据熔融", q: "Datamoshing", expectAny: ["帧间数据熔融转场"] },
      { id: "Q10", kind: "匹配切", q: "Match Cut", expectAny: ["同形视觉接续"] },
      { id: "Q11", kind: "有机遮罩", q: "水墨", expectAny: ["水墨晕染与烟雾有机遮罩"] },
      { id: "Q12", kind: "神经渲染", q: "3DGS", expectAny: ["神经渲染视角连续穿越转场"] },
      { id: "Q13", kind: "交互规范", q: "View Transition", expectAny: ["界面视图快照共享元素过渡"] },
      { id: "Q14", kind: "凝固环绕", q: "Bullet Time", expectAny: ["凝固环绕与子弹时间切景"] },
      { id: "Q15", kind: "底噪缝合", q: "Room Tone", expectAny: ["环境底噪与声场无缝缝合"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1850", expectAny: ["神经渲染视角连续穿越转场"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0568", expectAny: ["交叉叠化"] },
    ],
    sampleTermId: "W1850",
    sampleDimButton: "叙事功能与切口显隐",
  },
  "10": {
    expectGroupsMin: 8,
    expectSubsMin: 23,
    expectLiveMin: 95,
    queries: [
      { id: "Q01", kind: "工业遮罩", q: "Cryptomatte", expectAny: ["加密对象遮罩分层提取"] },
      { id: "Q02", kind: "深度合成", q: "Deep Compositing", expectAny: ["深度像素无损空间合成"] },
      { id: "Q03", kind: "色彩管线", q: "ACEScg", expectAny: ["线性宽色域色彩管理合成"] },
      { id: "Q04", kind: "虚拟制片", q: "ICVFX", expectAny: ["发光幕墙机内虚拟制片合成"] },
      { id: "Q05", kind: "光学融合", q: "Light Wrap", expectAny: ["边缘光包裹与背光溢散融合", "溢色消除与边缘融合"] },
      { id: "Q06", kind: "抠像去溢", q: "Despill", expectAny: ["溢色消除与边缘融合"] },
      { id: "Q07", kind: "分层渲染", q: "AOV", expectAny: ["多通道分层渲染重建合成"] },
      { id: "Q08", kind: "日常俗称", q: "绿幕抠像", expectAny: ["色键抠像"] },
      { id: "Q09", kind: "修复俗称", q: "擦威亚", expectAny: ["穿帮物件移除"] },
      { id: "Q10", kind: "场景替换", q: "换天", expectAny: ["天空替换合成"] },
      { id: "Q11", kind: "故障英文", q: "Datamoshing", expectAny: ["数据融化拖帧"] },
      { id: "Q12", kind: "烟火术语", q: "Pyro", expectAny: ["烟雾与火焰合成"] },
      { id: "Q13", kind: "流体术语", q: "FLIP", expectAny: ["流体飞溅与液体泼洒"] },
      { id: "Q14", kind: "布料解算", q: "Vellum", expectAny: ["织物布料与毛发动力学解算"] },
      { id: "Q15", kind: "神经渲染", q: "3DGS", expectAny: ["三维高斯溅射实拍场景融合"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1866", expectAny: ["深度像素无损空间合成"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0863", expectAny: ["色键抠像"] },
    ],
    sampleTermId: "W1866",
    sampleDimButton: "合成叙事意图",
  },
  "11": {
    expectGroupsMin: 8,
    expectSubsMin: 20,
    expectLiveMin: 85,
    queries: [
      { id: "Q01", kind: "日常俗称", q: "鸟瞰", expectAny: ["正顶俯拍"] },
      { id: "Q02", kind: "机位俗称", q: "定机位", expectAny: ["建立远景"] },
      { id: "Q03", kind: "旧词简称", q: "移焦", expectAny: ["移焦（焦点转移）"] },
      { id: "Q04", kind: "英文术语", q: "Rack Focus", expectAny: ["移焦（焦点转移）"] },
      { id: "Q05", kind: "变形光学", q: "Anamorphic", expectAny: ["变形宽银幕光学取景"] },
      { id: "Q06", kind: "标头焦段", q: "50mm", expectAny: ["标准焦段自然透视"] },
      { id: "Q07", kind: "畸变镜头", q: "鱼眼", expectAny: ["鱼眼超广畸变"] },
      { id: "Q08", kind: "建筑移轴", q: "建筑竖线拉直", expectAny: ["建筑垂直移轴校正"] },
      { id: "Q09", kind: "滤镜俗称", q: "黑柔滤镜", expectAny: ["柔焦滤镜光学散晕"] },
      { id: "Q10", kind: "光学像差", q: "Focus Breathing", expectAny: ["镜头呼吸与光学像差控制"] },
      { id: "Q11", kind: "穿越机", q: "FPV", expectAny: ["第一人称穿越机航拍"] },
      { id: "Q12", kind: "平行投影", q: "等轴测", expectAny: ["等轴测固定视角摄影"] },
      { id: "Q13", kind: "快门参数", q: "180度快门法则", expectAny: ["机内快门角运动模糊控制"] },
      { id: "Q14", kind: "画幅规格", q: "大画幅", expectAny: ["大画幅传感器浅景深成像"] },
      { id: "Q15", kind: "运镜英文", q: "Whip Pan", expectAny: ["甩镜"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1910", expectAny: ["变形宽银幕光学取景"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0677", expectAny: ["移焦（焦点转移）"] },
    ],
    sampleTermId: "W1910",
    sampleDimButton: "物理支撑与驱动",
  },
  "12": {
    expectGroupsMin: 8,
    expectSubsMin: 19,
    expectLiveMin: 88,
    queries: [
      { id: "Q01", kind: "经典布光", q: "伦勃朗光", expectAny: ["伦勃朗光"] },
      { id: "Q02", kind: "英文布光", q: "Rembrandt", expectAny: ["伦勃朗光"] },
      { id: "Q03", kind: "人像布光", q: "蝴蝶光", expectAny: ["蝴蝶光"] },
      { id: "Q04", kind: "基础布光", q: "三点布光", expectAny: ["三点布光"] },
      { id: "Q05", kind: "控光英文", q: "Negative Fill", expectAny: ["负补光"] },
      { id: "Q06", kind: "明暗英文", q: "Chiaroscuro", expectAny: ["低调明暗对照"] },
      { id: "Q07", kind: "胶片调色", q: "Bleach Bypass", expectAny: ["漂白褪色调色"] },
      { id: "Q08", kind: "硬锚点名", q: "色彩脚本", expectAny: ["色彩脚本"] },
      { id: "Q09", kind: "色彩英文", q: "Color Script", expectAny: ["色彩脚本"] },
      { id: "Q10", kind: "色彩管理", q: "ACES", expectAny: ["电影学院标准色彩管理管线"] },
      { id: "Q11", kind: "片场交接", q: "CDL", expectAny: ["片场色彩决策表与监看管理"] },
      { id: "Q12", kind: "定量仪表", q: "示波器", expectAny: ["示波器波形与矢量图定量校色"] },
      { id: "Q13", kind: "自然时段", q: "黄金时刻", expectAny: ["黄金时刻低斜暖光"] },
      { id: "Q14", kind: "冷暖混光", q: "蓝调时刻", expectAny: ["蓝调冷暖混光"] },
      { id: "Q15", kind: "双色影调", q: "双色调", expectAny: ["双色调与单色分阶影调"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1952", expectAny: ["电影学院标准色彩管理管线"] },
      { id: "Q18", kind: "保护硬锚点ID", q: "W1397", expectAny: ["色彩脚本"] },
    ],
    sampleTermId: "W1952",
    sampleDimButton: "明暗影调重心",
  },
  "13": {
    expectGroupsMin: 7,
    expectSubsMin: 17,
    expectLiveMin: 88,
    queries: [
      { id: "Q01", kind: "声画先导", q: "声音提前", expectAny: ["J 切"] },
      { id: "Q02", kind: "无空格别名", q: "J切", expectAny: ["J 切"] },
      { id: "Q03", kind: "声画延留", q: "L切", expectAny: ["L 切"] },
      { id: "Q04", kind: "蒙太奇理论", q: "理性蒙太奇", expectAny: ["理性辩证思想蒙太奇"] },
      { id: "Q05", kind: "英文蒙太奇", q: "Intellectual Montage", expectAny: ["理性辩证思想蒙太奇"] },
      { id: "Q06", kind: "双线剪辑", q: "平行剪辑", expectAny: ["平行对照剪辑"] },
      { id: "Q07", kind: "交叉英文", q: "Cross-Cutting", expectAny: ["交叉剪辑"] },
      { id: "Q08", kind: "档案承接", q: "档案影像拼贴", expectAny: ["档案影像拼贴剪辑"] },
      { id: "Q09", kind: "英文拼贴", q: "Found Footage", expectAny: ["档案影像拼贴剪辑"] },
      { id: "Q10", kind: "风格跳剪", q: "Jump Cut", expectAny: ["跳切"] },
      { id: "Q11", kind: "变速俗称", q: "曲线变速", expectAny: ["速度重映射"] },
      { id: "Q12", kind: "预告片节奏", q: "好莱坞预告片三幕节奏", expectAny: ["预告片三段递增节奏剪辑"] },
      { id: "Q13", kind: "动作剪点", q: "动作接剪", expectAny: ["动作接剪"] },
      { id: "Q14", kind: "同形匹配", q: "形状匹配", expectAny: ["形状匹配剪辑"] },
      { id: "Q15", kind: "反应镜头", q: "Reaction Shot", expectAny: ["反应镜头"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W1991", expectAny: ["档案影像拼贴剪辑"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0758", expectAny: ["J 切"] },
    ],
    sampleTermId: "W1991",
    sampleDimButton: "默奇剪辑第一",
  },
  "14": {
    expectGroupsMin: 8,
    expectSubsMin: 20,
    expectLiveMin: 94,
    queries: [
      { id: "Q01", kind: "模板简称", q: "MOGRT", expectAny: ["频道总包台标呼号"] },
      { id: "Q02", kind: "安全规范", q: "安全框", expectAny: ["弹幕避让与安全区字幕轨"] },
      { id: "Q03", kind: "英文人名条", q: "Lower Third", expectAny: ["人物条"] },
      { id: "Q04", kind: "英文角标", q: "Channel Bug", expectAny: ["角标常驻"] },
      { id: "Q05", kind: "保护锚点名", q: "倒计时", expectAny: ["倒计时与时长条"] },
      { id: "Q06", kind: "保护锚点名", q: "章节卡", expectAny: ["章节卡"] },
      { id: "Q07", kind: "过场标版", q: "Broadcast Bumper", expectAny: ["过场标版"] },
      { id: "Q08", kind: "动态榜单", q: "Bar Chart Race", expectAny: ["动态排名赛道榜"] },
      { id: "Q09", kind: "竖屏包装", q: "竖屏双屏框", expectAny: ["竖屏上下分栏包装框"] },
      { id: "Q10", kind: "横转竖", q: "横屏转竖屏模板", expectAny: ["横转竖安全区重构底框"] },
      { id: "Q11", kind: "气象包装", q: "台风路径沙盘", expectAny: ["气象图例与台风路径沙盘"] },
      { id: "Q12", kind: "跟踪标注", q: "目标追踪框", expectAny: ["物体轮廓锁定追踪框"] },
      { id: "Q13", kind: "直播角标", q: "LIVE 红点角标", expectAny: ["直播状态角标"] },
      { id: "Q14", kind: "工业标注", q: "爆炸图引线标", expectAny: ["拆解爆炸引线标签"] },
      { id: "Q15", kind: "顶部进度", q: "顶部进度条", expectAny: ["进度章节条"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W2016", expectAny: ["频道总包台标呼号"] },
      { id: "Q18", kind: "保护旧词ID", q: "W1127", expectAny: ["倒计时与时长条"] },
    ],
    sampleTermId: "W2016",
    sampleDimButton: "生命周期",
  },
  "15": {
    expectGroupsMin: 5,
    expectSubsMin: 16,
    expectLiveMin: 94,
    queries: [
      { id: "Q01", kind: "伪纪录英文", q: "Mockumentary", expectAny: ["伪纪录喜剧访谈剧"] },
      { id: "Q02", kind: "视频论文", q: "Video Essay", expectAny: ["视觉视频论文"] },
      { id: "Q03", kind: "桌面电影", q: "Screenlife", expectAny: ["桌面屏幕叙事"] },
      { id: "Q04", kind: "引擎叙事", q: "Machinima", expectAny: ["游戏引擎实拍叙事片"] },
      { id: "Q05", kind: "诗意蒙太奇", q: "城市交响曲", expectAny: ["诗意蒙太奇城市交响"] },
      { id: "Q06", kind: "纪录片模式", q: "Direct Cinema", expectAny: ["观察式纪录片"] },
      { id: "Q07", kind: "跨库承接", q: "纪实摄影", expectAny: ["视觉民族志与纪实肖像"] },
      { id: "Q08", kind: "保护锚点名", q: "四季循环", expectAny: ["四季循环延时纪实"] },
      { id: "Q09", kind: "竖屏短剧", q: "竖屏微短剧", expectAny: ["竖屏微短剧反转剧"] },
      { id: "Q10", kind: "日常日志", q: "Vlog", expectAny: ["第一人称日常纪实日志", "任务推进纪实"] },
      { id: "Q11", kind: "一镜叙事", q: "一镜到底剧情片", expectAny: ["一镜到底连续叙事短片"] },
      { id: "Q12", kind: "拆机评测", q: "硬核拆机评测", expectAny: ["硬件拆机与结构评测片"] },
      { id: "Q13", kind: "音频短片", q: "音频可视化短片", expectAny: ["节拍可视化音频短片"] },
      { id: "Q14", kind: "对比评测", q: "控制变量实测", expectAny: ["同条件对比评测"] },
      { id: "Q15", kind: "慢电影", q: "Slow Cinema", expectAny: ["慢节奏静观长镜头"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W2070", expectAny: ["视觉民族志与纪实肖像"] },
      { id: "Q18", kind: "保护旧词ID", q: "W1207", expectAny: ["四季循环延时纪实"] },
    ],
    sampleTermId: "W2070",
    sampleDimButton: "表达契约",
  },
  "16": {
    expectGroupsMin: 7,
    expectSubsMin: 19,
    expectLiveMin: 82,
    queries: [
      { id: "Q01", kind: "上位概念", q: "生成艺术", expectAny: ["网格参数化图案"] },
      { id: "Q02", kind: "上位概念", q: "算法艺术", expectAny: ["沃罗诺伊晶胞划分"] },
      { id: "Q03", kind: "保护承接", q: "数据艺术", expectAny: ["沉浸数据雕塑与数据艺术"] },
      { id: "Q04", kind: "算法英文", q: "WFC", expectAny: ["波函数坍缩约束拼图"] },
      { id: "Q05", kind: "晶格英文", q: "Voronoi", expectAny: ["沃罗诺伊晶胞划分"] },
      { id: "Q06", kind: "噪声别名", q: "柏林噪声", expectAny: ["平滑噪声场"] },
      { id: "Q07", kind: "分形噪声", q: "fBm", expectAny: ["分形布朗多频噪声"] },
      { id: "Q08", kind: "流场英文", q: "Flow Field", expectAny: ["流场丝线"] },
      { id: "Q09", kind: "离散规则", q: "元胞自动机", expectAny: ["元胞自动机"] },
      { id: "Q10", kind: "化学图灵", q: "反应扩散", expectAny: ["反应扩散有机纹"] },
      { id: "Q11", kind: "群体算法", q: "Boids", expectAny: ["群集仿生游动"] },
      { id: "Q12", kind: "着色器", q: "SDF", expectAny: ["光线步进距离场造型"] },
      { id: "Q13", kind: "帧缓存", q: "视频反馈", expectAny: ["视觉反馈迭代"] },
      { id: "Q14", kind: "光学虹彩", q: "薄膜光学干涉", expectAny: ["薄膜光学干涉彩虹场"] },
      { id: "Q15", kind: "时空切片", q: "狭缝扫描", expectAny: ["实时视频狭缝扫描场"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W2142", expectAny: ["沉浸数据雕塑与数据艺术"] },
      { id: "Q18", kind: "保护旧词ID", q: "W1360", expectAny: ["平滑噪声场"] },
    ],
    sampleTermId: "W2142",
    sampleDimButton: "视觉涌现",
  },
  "17": {
    expectGroupsMin: 7,
    expectSubsMin: 21,
    expectLiveMin: 98,
    queries: [
      { id: "Q01", kind: "保护锚点词", q: "相位", expectAny: ["单声道相位兼容"] },
      { id: "Q02", kind: "单声道兼容", q: "单声道兼容", expectAny: ["单声道相位兼容"] },
      { id: "Q03", kind: "混响技术", q: "卷积混响", expectAny: ["卷积脉冲响应真实空间匹配"] },
      { id: "Q04", kind: "蓄势音效", q: "蓄势上冲", expectAny: ["音高渐强预告声"] },
      { id: "Q05", kind: "号角重击", q: "Braam", expectAny: ["低频冲击落点"] },
      { id: "Q06", kind: "静默抽离", q: "静音抽离", expectAny: ["留白静默"] },
      { id: "Q07", kind: "英文拟音", q: "Foley", expectAny: ["动作拟音", "脚步落地拟音"] },
      { id: "Q08", kind: "掠过音效", q: "Whoosh", expectAny: ["多普勒掠过声"] },
      { id: "Q09", kind: "超低频", q: "Sub Drop", expectAny: ["超低频下潜落点"] },
      { id: "Q10", kind: "对白补录", q: "ADR", expectAny: ["后期对白补录与环境融合"] },
      { id: "Q11", kind: "话筒声学", q: "近讲效应", expectAny: ["近讲效应与麦距低频塑形"] },
      { id: "Q12", kind: "响度标准", q: "LUFS", expectAny: ["综合响度达标校准"] },
      { id: "Q13", kind: "空间音频", q: "HRTF", expectAny: ["双耳音频与头相关传递函数"] },
      { id: "Q14", kind: "动态范围", q: "LRA", expectAny: ["动态范围控制与响度起伏"] },
      { id: "Q15", kind: "配乐动机", q: "主导动机", expectAny: ["角色与主题主导动机"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W2173", expectAny: ["卷积脉冲响应真实空间匹配"] },
      { id: "Q18", kind: "保护旧词ID", q: "W1186", expectAny: ["单声道相位兼容"] },
    ],
    sampleTermId: "W2173",
    sampleDimButton: "时间包络",
  },
  "18": {
    expectGroupsMin: 7,
    expectSubsMin: 20,
    expectLiveMin: 88,
    queries: [
      { id: "Q01", kind: "开场高频词", q: "黄金三秒", expectAny: ["现场直入开场"] },
      { id: "Q02", kind: "编剧工具词", q: "节拍表", expectAny: ["三幕剧结构"] },
      { id: "Q03", kind: "经典英文", q: "Save the Cat", expectAny: ["三幕剧结构"] },
      { id: "Q04", kind: "神话原型", q: "Hero's Journey", expectAny: ["英雄之旅神话骨架"] },
      { id: "Q05", kind: "收尾CTA", q: "唯一CTA指令", expectAny: ["单一行动指令收尾"] },
      { id: "Q06", kind: "世界观承接", q: "太空歌剧", expectAny: ["太空歌剧"] },
      { id: "Q07", kind: "世界观承接", q: "硬科幻", expectAny: ["硬科幻"] },
      { id: "Q08", kind: "世界观承接", q: "反乌托邦", expectAny: ["反乌托邦"] },
      { id: "Q09", kind: "世界观承接", q: "乌托邦", expectAny: ["乌托邦"] },
      { id: "Q10", kind: "世界观承接", q: "高幻想", expectAny: ["高幻想"] },
      { id: "Q11", kind: "保护简称", q: "倒金字塔", expectAny: ["倒金字塔（先给结论）"] },
      { id: "Q12", kind: "保护简称", q: "先猜后翻", expectAny: ["先猜后翻（反例纠偏）"] },
      { id: "Q13", kind: "特稿结构", q: "Nut Graf", expectAny: ["核段提纲与导语过渡"] },
      { id: "Q14", kind: "分集钩子", q: "Cliffhanger", expectAny: ["悬崖断章与跨集钩子"] },
      { id: "Q15", kind: "信息缺口", q: "Curiosity Gap", expectAny: ["悬念留白与延迟揭秘钩子"] },
      { id: "Q16", kind: "边界反向", q: "绝对不存在的火星词xyz999", expectEmpty: true },
      { id: "Q17", kind: "新词条ID", q: "W2222", expectAny: ["硬科幻"] },
      { id: "Q18", kind: "保护旧词ID", q: "W0584", expectAny: ["同条件对比评测"] },
    ],
    sampleTermId: "W2222",
    sampleDimButton: "认知回报",
  },
};

const cfg = FIELD_CASES[field];
if (!cfg) throw new Error(`暂未配置 F${field} 实机用例`);

const results = [];
const assert = (name, pass, detail = "") => {
  results.push({ name, pass, detail });
  console.log(`${pass ? "[PASS]" : "[FAIL]"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: findChromeExecutable(),
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu"],
});

const errors = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  await page.evaluateOnNewDocument(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied.push(t); } } });
  });

  // J01: 直接浏览 FXX 作品墙
  await page.goto(`${base}/#looks?field=${field}`, { waitUntil: "networkidle2" });
  await page.waitForSelector(".lk-field-nav", { timeout: 15000 });
  await wait(1200);
  const worksCount = await page.$$eval(".lk-results .lk-card", (els) => els.length);
  assert(`J01 直接浏览 F${field} 作品墙`, worksCount >= 10, `可见卡片 ${worksCount}`);

  // 检查分类按钮反映真实大类/小类数（无 F01 硬编码）
  const catBtnText = await page.$eval('[data-pop="cat"]', (el) => el.textContent.trim()).catch(() => "");
  assert(`J01b 分类按钮真实统计`, catBtnText.includes(`${cfg.expectGroupsMin}/${cfg.expectSubsMin}`), `显示: ${catBtnText}`);
  await page.screenshot({ path: path.join(outDir, `01-f${field}-works-1440.png`) });

  // 打开第一个维度悬浮面板，确认真实计数（兼容 4 字短轴药丸与完整轴名）
  const dimTrigger = await page.evaluateHandle((label) => {
    const btns = [...document.querySelectorAll('.lk-filter-bar [data-pop^="dim:"]')];
    return (
      btns.find(
        (b) =>
          b.textContent.includes(label) ||
          (b.dataset.axisName || "").includes(label) ||
          (b.getAttribute("title") || "").includes(label),
      ) || btns[0] || null
    );
  }, cfg.sampleDimButton);
  if (dimTrigger) {
    await dimTrigger.asElement()?.click();
    await wait(500);
    const popText = await page.$eval("[data-pop-portal]", (el) => el.innerText).catch(() => "");
    assert(`J06a 维度悬浮面板真实显示(${cfg.sampleDimButton})`, popText.length > 10 && !popText.includes("无可用取值"), popText.replace(/\n/g, " | ").slice(0, 120));
    await page.screenshot({ path: path.join(outDir, `02-f${field}-dim-popover-1440.png`) });
    await page.keyboard.press("Escape");
    await wait(250);
  }

  // 打开分类悬浮面板，确认全部大类/小类与计数
  await page.$eval('[data-pop="cat"]', (el) => el.click());
  await wait(450);
  const catInfo = await page.$eval("[data-pop-portal]", (el) => ({
    head: el.querySelector(".lk-pop-head strong")?.textContent?.trim() || "",
    groups: el.querySelectorAll(".lk-pop-catgroup").length,
    subs: el.querySelectorAll(".lk-pop-catsub").length,
    hasCounts: el.querySelectorAll(".lk-pop-catsub small").length,
  }));
  assert(`J06b 分类悬浮面板真实规模`, catInfo.groups >= cfg.expectGroupsMin && catInfo.subs >= cfg.expectSubsMin && catInfo.hasCounts === catInfo.subs, JSON.stringify(catInfo));
  await page.screenshot({ path: path.join(outDir, `03-f${field}-cat-popover-1440.png`) });
  await page.keyboard.press("Escape");
  await wait(200);

  // 打开快速预览验证中文轴名（绝不裸露 dim1）
  const firstPreview = await page.$(".lk-card [data-preview]");
  if (firstPreview) {
    await firstPreview.evaluate((el) => el.click());
    await wait(600);
    const qpText = await page.$eval(".lk-qp", (el) => el.innerText).catch(() => "");
    assert(`J08a 快速预览无裸键名 dim1..dim5`, !/\bdim[1-5]\b/.test(qpText), qpText.slice(0, 80).replace(/\n/g, " "));
    await page.screenshot({ path: path.join(outDir, `04-f${field}-quick-preview-1440.png`) });
    await page.keyboard.press("Escape");
    await wait(250);
  }

  // 切换到「词条」视图
  await page.$eval('[data-fview="terms"]', (el) => el.click());
  await wait(1000);
  const activeCountText = await page.$eval(".lk-active-count", (el) => el.textContent.trim()).catch(() => "");
  const allTermNodes = await page.$$eval("[data-term]", (els) => els.length);
  await page.screenshot({ path: path.join(outDir, `05-f${field}-terms-1440.png`) });
  assert(`J02 词条视图完整加载`, allTermNodes >= 20, `可见词条按钮 ${allTermNodes}，计数 ${activeCountText}`);

  // 跑 18 条真实检索用例（在词条视图内测试精准命中与反向智能放宽）
  const searchInput = await page.$("#lk-q");
  for (const tc of cfg.queries) {
    await searchInput.evaluate((el, val) => {
      el.value = val;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, tc.q);
    await wait(850);
    const bodySnap = await page.evaluate(() => ({
      titles: [...document.querySelectorAll(".lk-results [data-term]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()),
      hasRelax: Boolean(document.querySelector(".lk-none")),
    }));
    if (tc.expectEmpty) {
      assert(`${tc.id}[${tc.kind}] "${tc.q}"`, bodySnap.titles.length === 0 && bodySnap.hasRelax, `空结果友好提示=${bodySnap.hasRelax}`);
    } else {
      const hit = tc.expectAny.some((kw) => bodySnap.titles.some((t) => t.includes(kw)));
      assert(`${tc.id}[${tc.kind}] "${tc.q}"`, hit, hit ? `命中 ${bodySnap.titles.length} 项（首项: ${bodySnap.titles[0]?.slice(0, 26)}）` : `未命中 ${tc.expectAny.join("/")}，实际: ${bodySnap.titles.slice(0, 3).join(" | ")}`);
    }
  }

  // 清空搜索条件验证 J11
  await page.$eval('[data-a="noq"]', (el) => el.click());
  await wait(500);
  const resetCount = await page.$$eval("[data-term]", (els) => els.length);
  assert(`J11 清除搜索恢复词条列表`, resetCount >= 20, `恢复 ${resetCount} 项`);

  // J08: 打开新增核心词条详情页（检验新字段：别名/推荐展示/常见组合/关联词条/提示词复制）
  await page.goto(`${base}/#looks?term=${cfg.sampleTermId}`, { waitUntil: "networkidle2" });
  await page.waitForSelector(".at-page", { timeout: 10000 }).catch(() => {});
  await wait(500);
  const termPageText = await page.$eval(".at-page", (el) => el.innerText).catch(() => "");
  assert(`J08 词条详情页(${cfg.sampleTermId})完整渲染`, termPageText.includes("推荐展示") && termPageText.includes("关联词条") && termPageText.includes("别名"), termPageText.slice(0, 100).replace(/\n/g, " "));
  await page.screenshot({ path: path.join(outDir, `06-f${field}-term-detail-${cfg.sampleTermId}-1440.png`) });

  // J10: 复制提示词
  const copyBtn = await page.$('[data-a="copyprompt"]');
  if (copyBtn) {
    await copyBtn.click();
    await wait(250);
    const copiedLen = await page.evaluate(() => (window.__copied.at(-1) || "").length);
    assert(`J10 一键复制提示词`, copiedLen > 20, `复制长度 ${copiedLen}`);
  } else {
    assert(`J10 一键复制提示词`, false, "未找到复制提示词按钮");
  }

  // J07: 点击关联词条跳转验证
  const relBtn = await page.$(".at-extra .lk-tabs [data-term]");
  if (relBtn) {
    const targetName = await relBtn.evaluate((el) => el.textContent.trim());
    await relBtn.click();
    await page.waitForFunction(
      (kw) => (document.querySelector(".at-page h1")?.textContent || "").includes(kw),
      { timeout: 10000 },
      targetName.slice(0, 4),
    ).catch(() => {});
    const newH1 = await page.$eval(".at-page h1", (el) => el.textContent.trim()).catch(() => "");
    assert(`J07 关联词条可点击跳转`, Boolean(newH1 && newH1.includes(targetName.slice(0, 4))), `目标 ${targetName} -> 实际 ${newH1}`);
  }

  // J09: 收藏与返回检查（仅测试第一个作品卡，结束后立即取消还原）
  await page.goto(`${base}/#looks?field=${field}`, { waitUntil: "networkidle2" });
  await wait(900);
  const favBtn = await page.$('.lk-card [data-fav]');
  if (favBtn) {
    const targetId = await favBtn.evaluate((el) => el.dataset.fav);
    await favBtn.evaluate((el) => el.click());
    await wait(500);
    const afterFav = await favBtn.evaluate((el) => el.getAttribute("aria-pressed"));
    // 立即还原收藏状态避免污染
    if (afterFav === "true") {
      await favBtn.evaluate((el) => el.click());
      await wait(400);
    }
    assert(`J09 收藏切换与还原(${targetId})`, afterFav === "true", `收藏状态=${afterFav}`);
  }

  // F01 回归检查
  await page.goto("about:blank");
  await page.goto(`${base}/#looks?field=01`, { waitUntil: "networkidle2" });
  await page.waitForFunction(
    () =>
      !document.body.innerText.includes("正在打开") &&
      (document.querySelector('[data-pop="cat"]')?.textContent || "").trim().length > 0 &&
      document.querySelectorAll(".lk-results .lk-card").length > 0,
    { timeout: 10000 },
  ).catch(() => {});
  await wait(400);
  const f01Cat = await page.$eval('[data-pop="cat"]', (el) => el.textContent.trim()).catch(() => "");
  const f01Cards = await page.$$eval(".lk-results .lk-card", (els) => els.length);
  await page.screenshot({ path: path.join(outDir, `07-f01-regression-1440.png`) });
  assert(`REG F01 回归验证`, f01Cat.includes("12/41") && f01Cards >= 20, `分类=${f01Cat}, 卡片=${f01Cards}`);

  assert(`ZERO 零控制台/网络错误`, errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\n汇总：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) process.exitCode = 1;
