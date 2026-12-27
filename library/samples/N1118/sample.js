AVSLook.sample("N1118", {
  duration: 6,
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
    return {
      seek: function(t) {
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#101826');
        g.addColorStop(1, '#1a2638');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Rain visual cue + soundwave indicator in upper frame
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.22)';
        ctx.lineWidth = 1.2;
        for (var i = 0; i < 24; i++) {
          var rx = (i * 89) % w;
          var ry = ((i * 53 + t * 240) % (h + 30)) - 15;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 16); ctx.stroke();
        }
        // CC badge top-right
        var fs = tall ? Math.round(w * 0.038) : Math.round(h * 0.042);
        rr(ctx, w - 72, h * 0.06, 48, 26, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CC', w - 48, h * 0.06 + 13);
        // Timed closed-caption entries: SFX -> Offscreen Speaker -> Music cue
        var cue = t < 2.0
          ? { tag: '音效', text: '[室外暴雨敲窗声渐强]', col: '#38bdf8' }
          : (t < 4.2
            ? { tag: '画外人声', text: '（画外音·记者）门禁系统三分钟前已离线。', col: '#f8fafc' }
            : { tag: '配乐情绪', text: '♪ 低沉大提琴弦乐渐入 ♪', col: '#fbbf24' });
        ctx.font = '600 ' + fs + 'px ' + font;
        var tw = Math.min(ctx.measureText(cue.text).width + 40, w * 0.90);
        var bh = Math.round(fs * 2.2);
        var bx = w/2 - tw/2;
        var by = h - bh - h * 0.10;
        // High-contrast opaque-dark caption plate (WCAG accessible)
        rr(ctx, bx, by, tw, bh, 6);
        ctx.fillStyle = 'rgba(5, 7, 11, 0.90)';
        ctx.fill();
        ctx.fillStyle = cue.col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cue.text, w/2, by + bh/2 + 1);
        // Subtle annotation label above box showing cue category
        ctx.fillStyle = 'rgba(203, 213, 225, 0.7)';
        ctx.font = '600 ' + Math.round(fs * 0.66) + 'px ' + font;
        ctx.fillText('当前无障碍标注类型：' + cue.tag, w/2, by - fs * 0.7);
      }
    };
  }
});
