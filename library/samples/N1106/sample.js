AVSLook.sample("N1106", {
  duration: 8,
  create: function(env) {
    
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function easeOutCubic(x) { var t = clamp(x, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(x) { var t = clamp(x, 0, 1); return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2; }
function rr(ctx, x, y, w, h, r) {
  var rad = Math.min(r, w/2, h/2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function setupCanvas(root, w, h) {
  root.innerHTML = '';
  var c = document.createElement('canvas');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = w + 'px';
  c.style.height = h + 'px';
  c.style.display = 'block';
  root.appendChild(c);
  var ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  return { c: c, ctx: ctx };
}

    var w = env.w, h = env.h, tall = env.tall;
    var s = setupCanvas(env.root, w, h), ctx = s.ctx;
    var font = '"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
    var rows = [
      ['HEAD', '主创团队'],
      ['总导演', '周明远'],
      ['撰稿与调研', '林若汐 / 许嘉禾'],
      ['摄影指导', '陈柏舟'],
      ['剪辑与包装', '顾予安'],
      ['声音设计', '沈知行'],
      ['HEAD', '素材与鸣谢'],
      ['历史档案支持', '城市影像资料馆'],
      ['数据核验顾问', '赵维民'],
      ['片尾配乐', 'Studio North · 原创编曲'],
      ['特别鸣谢', '全体受访者与测试观众'],
      ['HEAD', '出品发行'],
      ['联合制作', '拾光纪录工作室 · 2026']
    ];
    return {
      seek: function(t) {
        ctx.fillStyle = '#0a0c10';
        ctx.fillRect(0, 0, w, h);
        var fs = tall ? Math.round(w * 0.04) : Math.round(h * 0.04);
        var lineH = fs * 2.15;
        var totalH = rows.length * lineH + h * 0.35;
        var speed = (totalH + h * 0.4) / 8.0;
        var startY = h * 0.92 - t * speed;
        var midX = w * 0.5;
        var gap = tall ? w * 0.05 : w * 0.035;
        for (var i = 0; i < rows.length; i++) {
          var y = startY + i * lineH;
          if (y < -40 || y > h + 40) continue;
          var r = rows[i];
          if (r[0] === 'HEAD') {
            ctx.font = '700 ' + Math.round(fs * 0.85) + 'px ' + font;
            ctx.fillStyle = '#e2b86b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(r[1], midX, y);
            ctx.fillStyle = 'rgba(226,184,107,0.3)';
            ctx.fillRect(midX - 36, y + fs * 0.65, 72, 1.5);
          } else {
            ctx.textBaseline = 'middle';
            ctx.font = '500 ' + Math.round(fs * 0.88) + 'px ' + font;
            ctx.fillStyle = '#8b97a8';
            ctx.textAlign = 'right';
            ctx.fillText(r[0], midX - gap, y);
            ctx.font = '600 ' + fs + 'px ' + font;
            ctx.fillStyle = '#f4f7fb';
            ctx.textAlign = 'left';
            ctx.fillText(r[1], midX + gap, y);
          }
        }
        // Top & bottom soft safe-zone fade masks
        var tg = ctx.createLinearGradient(0, 0, 0, h * 0.16);
        tg.addColorStop(0, '#0a0c10');
        tg.addColorStop(1, 'rgba(10,12,16,0)');
        ctx.fillStyle = tg;
        ctx.fillRect(0, 0, w, h * 0.16);
        var bg = ctx.createLinearGradient(0, h * 0.84, 0, h);
        bg.addColorStop(0, 'rgba(10,12,16,0)');
        bg.addColorStop(1, '#0a0c10');
        ctx.fillStyle = bg;
        ctx.fillRect(0, h * 0.84, w, h * 0.16);
      }
    };
  }
});
