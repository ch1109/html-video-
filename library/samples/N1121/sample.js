AVSLook.sample("N1121", {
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
        g.addColorStop(0, '#19212e');
        g.addColorStop(1, '#111722');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Presenter silhouette center-left
        var sx = w * 0.42, sy = h * 0.52;
        var sr = Math.min(w, h) * 0.13;
        ctx.fillStyle = '#293548';
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(sx, sy + sr * 2.2, sr * 2.0, sr * 1.5, 0, Math.PI, 0); ctx.fill();
        // Formal main subtitle at bottom
        var fs = tall ? Math.round(w * 0.04) : Math.round(h * 0.044);
        ctx.font = '600 ' + fs + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var mainTxt = '“这套流程我们只花了一下午就顺利跑通了。”';
        var mw = Math.min(ctx.measureText(mainTxt).width + 36, w * 0.90);
        rr(ctx, w/2 - mw/2, h * 0.82 - fs, mw, fs * 2, 7);
        ctx.fillStyle = 'rgba(9, 13, 21, 0.86)';
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(mainTxt, w/2, h * 0.82);
        // Contrasting editorial aside caption in top-right whitespace
        var p = easeOutCubic((t - 1.3) / 0.4);
        var out = t > 5.0 ? easeInOutCubic((t - 5.0) / 0.45) : 0;
        var vis = p * (1 - out);
        if (vis <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = vis;
        var afs = Math.round(fs * 0.74);
        var ax = tall ? w * 0.52 : w * 0.68;
        var ay = tall ? h * 0.18 : h * 0.24;
        ctx.translate(ax, ay + (1 - p) * 10);
        ctx.rotate(-0.04);
        ctx.font = '600 ' + afs + 'px ' + font;
        var l1 = '（剪辑师注：实际通宵返工 3 版）';
        var l2 = '（现场空咖啡杯 × 4）';
        var aw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 26;
        var ah = afs * 3.4;
        rr(ctx, -aw/2, -ah/2, aw, ah, 8);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(l1, 0, -afs * 0.65);
        ctx.fillText(l2, 0, afs * 0.72);
        ctx.restore();
      }
    };
  }
});
