// S8 样例：MG 字幕条——朱红色块从左擦入，黄铜细线随后，主标题与副标题错峰上移淡入，透明背景。
// 约定：tools/effectcraft_render.py 预先定义 AVS_OUT；合成名 Main；字体用仓库 media/fonts 下的 OFL 字体。
var W = 1280, H = 720, DUR = 3, FPS = 30;
var comp = app.project.items.addComp("Main", W, H, 1, DUR, FPS);

function rgb(hex) { return [parseInt(hex.substr(0, 2), 16) / 255, parseInt(hex.substr(2, 2), 16) / 255, parseInt(hex.substr(4, 2), 16) / 255]; }
function keys(prop, times, values) { for (var i = 0; i < times.length; i++) prop.setValueAtTime(times[i], values[i]); }

// 色块：锚点放左边缘，横向缩放 0→100 实现擦入
var bar = comp.layers.addSolid(rgb("DF3628"), "Bar", 560, 132, 1);
var bt = bar.property("Transform");
bt.property("Anchor Point").setValue([0, 66]);
bt.property("Position").setValue([120, 520]);
keys(bt.property("Scale"), [0.1, 0.6], [[0, 100], [100, 100]]);

// 黄铜细线：晚 0.25 秒擦入
var line = comp.layers.addSolid(rgb("C8A86B"), "Line", 460, 6, 1);
var lt = line.property("Transform");
lt.property("Anchor Point").setValue([0, 3]);
lt.property("Position").setValue([120, 600]);
keys(lt.property("Scale"), [0.35, 0.85], [[0, 100], [100, 100]]);

function label(text, font, size, color, x, y, t0) {
    var l = comp.layers.addText(text);
    var doc = l.property("Source Text").value;
    doc.font = font;
    doc.fontSize = size;
    doc.fillColor = rgb(color);
    doc.justification = ParagraphJustification.LEFT_JUSTIFY;
    l.property("Source Text").setValue(doc);
    var tr = l.property("Transform");
    keys(tr.property("Position"), [t0, t0 + 0.5], [[x, y + 24], [x, y]]);
    keys(tr.property("Opacity"), [t0, t0 + 0.35], [0, 100]);
    return l;
}
label("动效工具包 · 样例", "NotoSansSC-Black", 58, "EFE9DC", 150, 548, 0.45);
label("EffectCraft 脚本合成  断网渲染", "NotoSansSC-Regular", 34, "EFE9DC", 150, 652, 0.7);

app.project.save(new File(AVS_OUT));
