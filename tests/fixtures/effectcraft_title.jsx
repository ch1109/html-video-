// EffectCraft 示例素材脚本（tests 与文档用）：中文标题上移 + 淡入，透明背景。
// 约定：tools/effectcraft_render.py 预先定义 AVS_OUT（工程保存路径）；脚本必须用它保存工程，合成名用 Main。
// 字体：仓库 media/fonts 下的 OFL 字体（封装通过 EFFECTCRAFT_FONT_DIRS 提供），不要用系统字体。
var comp = app.project.items.addComp("Main", 640, 360, 1, 1, 30);
var t = comp.layers.addText("动效工具包");
var doc = t.property("Source Text").value;
doc.font = "NotoSansSC-Black";
doc.fontSize = 64;
doc.fillColor = [0.875, 0.212, 0.157]; // tokens 朱红 #DF3628
doc.justification = ParagraphJustification.CENTER_JUSTIFY;
t.property("Source Text").setValue(doc);
var pos = t.property("Transform").property("Position");
pos.setValueAtTime(0, [320, 230]);
pos.setValueAtTime(0.8, [320, 190]);
var op = t.property("Transform").property("Opacity");
op.setValueAtTime(0, 0);
op.setValueAtTime(0.5, 100);
app.project.save(new File(AVS_OUT));
