AVSLook.sample("N1112", {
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
        var g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#161b26');
        g.addColorStop(1, '#0e121b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        var p = easeOutCubic((t - 0.3) / 0.6);
        var out = t > 5.2 ? easeInOutCubic((t - 5.2) / 0.6) : 0;
        var a = p * (1 - out);
        ctx.save();
        ctx.globalAlpha = a;
        var cw = tall ? w * 0.86 : w * 0.68;
        var ch = tall ? h * 0.32 : h * 0.44;
        var cx = w/2 - cw/2;
        var cy = h/2 - ch/2 + (1 - p) * 20;
        rr(ctx, cx, cy, cw, ch, 14);
        ctx.fillStyle = 'rgba(22, 29, 43, 0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Left accent bar
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx, cy + 18, 5, ch - 36);
        // Quote mark
        var fs = tall ? Math.round(w * 0.044) : Math.round(h * 0.048);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.font = '800 ' + Math.round(fs * 2.2) + 'px Georgia,serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('“', cx + 22, cy + 10);
        // Quote body
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 ' + fs + 'px ' + font;
        ctx.fillText('真正拖慢交付的，往往不是代码量，', cx + 28, cy + ch * 0.24);
        ctx.fillText('而是需求边界在联调期反复漂移。', cx + 28, cy + ch * 0.24 + fs * 1.48);
        // Divider
        var dy = cy + ch * 0.68;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(cx + 28, dy, cw - 56, 1);
        // Bound attribution strap: avatar + name + source
        var avR = Math.round(fs * 0.72);
        var avX = cx + 28 + avR, avY = dy + (ch * 0.32) / 2;
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(avX, avY, avR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.font = '700 ' + Math.round(fs * 0.75) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('林', avX, avY + 1);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 ' + Math.round(fs * 0.78) + 'px ' + font;
        ctx.fillText('林致远 · 系统架构师', avX + avR + 12, avY - fs * 0.35);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 ' + Math.round(fs * 0.66) + 'px ' + font;
        ctx.fillText('出处：《2026 工程交付年报》第 42 页', avX + avR + 12, avY + fs * 0.42);
        ctx.restore();
      }
    };
  }
});
