AVSLook.sample("N1115", {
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
        // Continuous moving footage backdrop (never interrupted)
        var g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#14202b');
        g.addColorStop(1, '#1d2d3a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.5;
        var pan = (t * 40) % 60;
        for (var x = -60; x < w + 60; x += 60) {
          ctx.beginPath(); ctx.moveTo(x - pan, 0); ctx.lineTo(x - pan + 40, h); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.font = '600 ' + Math.round(Math.min(w,h)*0.042) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('正片连续播放中（无黑屏打断）', w/2, h * 0.56);
        // In-frame chapter ribbon sliding in 0.6s -> holding -> sliding out 4.6s
        var inP = easeOutCubic((t - 0.6) / 0.55);
        var outP = t > 4.6 ? easeInOutCubic((t - 4.6) / 0.55) : 0;
        var vis = inP * (1 - outP);
        if (vis <= 0.01) return;
        var fs = tall ? Math.round(w * 0.042) : Math.round(h * 0.044);
        var label = '声学降噪实测';
        ctx.font = '700 ' + fs + 'px ' + font;
        var lw = ctx.measureText(label).width;
        var numW = Math.round(fs * 2.1);
        var rw = numW + lw + 36;
        var rh = Math.round(fs * 2.1);
        var rx = w * 0.055 - (1 - vis) * (rw + 30);
        var ry = h * 0.12;
        ctx.save();
        ctx.globalAlpha = vis;
        rr(ctx, rx, ry, rw, rh, 8);
        ctx.fillStyle = 'rgba(11, 17, 28, 0.90)';
        ctx.fill();
        // Number block
        rr(ctx, rx, ry, numW, rh, 8);
        ctx.fillStyle = '#0ea5e9';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 ' + Math.round(fs * 0.95) + 'px "SF Mono","Menlo",monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('02', rx + numW / 2, ry + rh / 2 + 1);
        // Chapter title
        ctx.textAlign = 'left';
        ctx.font = '700 ' + fs + 'px ' + font;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(label, rx + numW + 16, ry + rh / 2 + 1);
        ctx.restore();
      }
    };
  }
});
