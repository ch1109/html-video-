AVSLook.sample("N1127", {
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
    var mono = '"SF Mono","Menlo","Consolas",monospace';
    var font = '"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
    return {
      seek: function(t) {
        ctx.fillStyle = '#0e1420';
        ctx.fillRect(0, 0, w, h);
        var padX = w * 0.08;
        var bw = w - padX * 2;
        var bh = tall ? Math.round(h * 0.07) : Math.round(h * 0.12);
        var by = h * 0.50 - bh / 2;
        // Live deterministic ratio shifting smoothly across timeline
        var leftRatio = 0.48 + 0.12 * Math.sin(t * 0.95) + 0.04 * easeInOutCubic(t / 6.0);
        leftRatio = clamp(leftRatio, 0.25, 0.75);
        var rightRatio = 1 - leftRatio;
        var totalVotes = Math.round(1240 + t * 596);
        var fs = tall ? Math.round(w * 0.044) : Math.round(h * 0.046);
        // Header question
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 ' + fs + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('实时观众投票：你更倾向哪种硬件接口生态？', w/2, by - fs * 2.1);
        // Split labels above bar
        ctx.font = '700 ' + Math.round(fs * 0.80) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#60a5fa';
        ctx.fillText('A · 开放通用标准', padX, by - fs * 0.72);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fb7185';
        ctx.fillText('B · 封闭深度优化', padX + bw, by - fs * 0.72);
        // Unified 100% split bar
        var splitX = padX + bw * leftRatio;
        ctx.save();
        rr(ctx, padX, by, bw, bh, bh / 2);
        ctx.clip();
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(padX, by, splitX - padX, bh);
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(splitX, by, padX + bw - splitX, bh);
        // Crisp center seam divider
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(splitX - 2, by, 4, bh);
        ctx.restore();
        // Tabular percentages inside bar
        ctx.font = '800 ' + Math.round(bh * 0.44) + 'px ' + mono;
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText((leftRatio * 100).toFixed(1) + '%', padX + 16, by + bh / 2 + 1);
        ctx.textAlign = 'right';
        ctx.fillText((rightRatio * 100).toFixed(1) + '%', padX + bw - 16, by + bh / 2 + 1);
        // Live total vote count below
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 ' + Math.round(fs * 0.70) + 'px ' + mono;
        ctx.fillText('累计有效投票：' + totalVotes.toLocaleString('en-US') + ' 票（实时刷新）', w/2, by + bh + fs * 1.15);
      }
    };
  }
});
