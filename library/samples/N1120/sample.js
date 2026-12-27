AVSLook.sample("N1120", {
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
        g.addColorStop(0, '#172233');
        g.addColorStop(1, '#0e1520');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Speaker placed on right/bottom leaving clean negative space
        var sx = tall ? w * 0.5 : w * 0.76;
        var sy = tall ? h * 0.70 : h * 0.56;
        var sr = Math.min(w, h) * 0.13;
        ctx.fillStyle = '#243247';
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(sx, sy + sr * 2.2, sr * 2.0, sr * 1.5, 0, Math.PI, 0); ctx.fill();
        // Pop-in key takeaway banner in negative space
        var p = easeOutCubic((t - 0.7) / 0.45);
        var out = t > 5.2 ? easeInOutCubic((t - 5.2) / 0.5) : 0;
        var vis = p * (1 - out);
        if (vis <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = vis;
        var bw = tall ? w * 0.86 : w * 0.54;
        var bh = tall ? h * 0.25 : h * 0.36;
        var bx = tall ? w * 0.07 : w * 0.06;
        var by = tall ? h * 0.12 : h * 0.30;
        var scale = 0.94 + 0.06 * p;
        ctx.translate(bx + bw/2, by + bh/2);
        ctx.scale(scale, scale);
        ctx.translate(-(bx + bw/2), -(by + bh/2));
        rr(ctx, bx, by, bw, bh, 12);
        ctx.fillStyle = 'rgba(11, 17, 29, 0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Top highlight bar
        rr(ctx, bx, by, bw, 5, 3);
        ctx.fillStyle = '#facc15';
        ctx.fill();
        var fs = tall ? Math.round(w * 0.048) : Math.round(h * 0.052);
        ctx.fillStyle = '#facc15';
        ctx.font = '800 ' + Math.round(fs * 0.56) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('核心结论 · 可截屏留存', bx + 20, by + 18);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 ' + Math.round(fs * 1.28) + 'px ' + font;
        ctx.fillText('满载功耗直降 37%', bx + 20, by + 18 + fs * 0.95);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 ' + Math.round(fs * 0.74) + 'px ' + font;
        ctx.fillText('连续烤机 45 分钟后，液冷闭环温度稳控在 64℃', bx + 20, by + 18 + fs * 2.55);
        ctx.restore();
      }
    };
  }
});
