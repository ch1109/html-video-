AVSLook.sample("N1109", {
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
        g.addColorStop(0, '#17202d');
        g.addColorStop(1, '#0c1118');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Safe-zone corner badge
        var state = t < 2.2 ? 0 : (t < 4.2 ? 1 : 2);
        var sx = w * 0.06, sy = h * 0.07;
        var fs = tall ? Math.round(w * 0.036) : Math.round(h * 0.038);
        var bh = Math.round(fs * 2.0);
        var cfg = [
          { bg: '#dc2626', label: 'LIVE 直播', sub: '1.8万 在线', dot: true },
          { bg: '#d97706', label: 'PREMIERE 首播', sub: '20:00 同步', dot: false },
          { bg: '#475569', label: 'REPLAY 回放', sub: '录播 · 14:20', dot: false }
        ][state];
        ctx.font = '800 ' + fs + 'px ' + font;
        var lw = ctx.measureText(cfg.label).width + (cfg.dot ? 34 : 22);
        ctx.font = '600 ' + Math.round(fs * 0.84) + 'px ' + font;
        var sw = ctx.measureText(cfg.sub).width + 22;
        // Left status plate
        rr(ctx, sx, sy, lw + sw, bh, 6);
        ctx.fillStyle = 'rgba(10, 14, 22, 0.85)';
        ctx.fill();
        rr(ctx, sx, sy, lw, bh, 6);
        ctx.fillStyle = cfg.bg;
        ctx.fill();
        if (cfg.dot) {
          var pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 4.5));
          ctx.fillStyle = 'rgba(255,255,255,' + pulse + ')';
          ctx.beginPath();
          ctx.arc(sx + 15, sy + bh/2, Math.max(4, fs * 0.24), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 ' + fs + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(cfg.label, sx + (cfg.dot ? 26 : 11), sy + bh/2 + 1);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 ' + Math.round(fs * 0.84) + 'px ' + font;
        ctx.fillText(cfg.sub, sx + lw + 10, sy + bh/2 + 1);
        // Center state indicator legend
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '500 ' + Math.round(fs * 0.9) + 'px ' + font;
        var desc = ['红底呼吸点：正在实时直播', '琥珀底标：定时首播同步中', '中性灰底标：历史录播回放'][state];
        ctx.fillText(desc, w/2, h * 0.54);
      }
    };
  }
});
