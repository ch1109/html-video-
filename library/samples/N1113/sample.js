AVSLook.sample("N1113", {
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
        g.addColorStop(0, '#182433');
        g.addColorStop(1, '#0f1722');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.font = '600 ' + Math.round(Math.min(w,h)*0.045) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('价值干货交付完成 · 弹出关注提示', w/2, h * 0.42);
        var inP = easeOutCubic((t - 0.7) / 0.5);
        var outP = t > 4.9 ? easeInOutCubic((t - 4.9) / 0.55) : 0;
        var vis = inP * (1 - outP);
        if (vis <= 0.01) return;
        var fs = tall ? Math.round(w * 0.036) : Math.round(h * 0.038);
        var bw = tall ? w * 0.84 : Math.min(w * 0.56, 440);
        var bh = Math.round(fs * 2.9);
        var bx = w * 0.06 - (1 - vis) * 40;
        var by = h - bh - h * 0.08;
        ctx.save();
        ctx.globalAlpha = vis;
        rr(ctx, bx, by, bw, bh, bh / 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Platform play badge
        var r = bh * 0.34;
        var ix = bx + bh * 0.5, iy = by + bh * 0.5;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ix - r*0.28, iy - r*0.36);
        ctx.lineTo(ix + r*0.42, iy);
        ctx.lineTo(ix - r*0.28, iy + r*0.36);
        ctx.closePath();
        ctx.fill();
        // Account handle
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 ' + fs + 'px ' + font;
        ctx.fillText('@拾光制片厂', bx + bh + 2, by + bh * 0.38);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 ' + Math.round(fs * 0.72) + 'px ' + font;
        ctx.fillText('每周拆解一条硬核剪辑流程', bx + bh + 2, by + bh * 0.70);
        // Single CTA button with click transition at t=3.1s
        var clicked = t >= 3.1;
        var btnScale = (t >= 3.0 && t < 3.25) ? (1 - 0.08 * Math.sin((t - 3.0) / 0.25 * Math.PI)) : 1;
        var btnW = Math.round(fs * 4.4), btnH = Math.round(bh * 0.62);
        var btnX = bx + bw - btnW - 12, btnY = by + (bh - btnH) / 2;
        ctx.save();
        ctx.translate(btnX + btnW/2, btnY + btnH/2);
        ctx.scale(btnScale, btnScale);
        rr(ctx, -btnW/2, -btnH/2, btnW, btnH, btnH/2);
        ctx.fillStyle = clicked ? '#334155' : '#ef4444';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 ' + Math.round(fs * 0.82) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(clicked ? '已关注 ✓' : '+ 关注', 0, 1);
        ctx.restore();
        ctx.restore();
      }
    };
  }
});
