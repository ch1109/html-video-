AVSLook.sample("N1122", {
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
        // Simulated NLE timeline software screen
        ctx.fillStyle = '#14171f';
        ctx.fillRect(0, 0, w, h);
        // Timeline tracks
        var ty = h * 0.26;
        for (var i = 0; i < 3; i++) {
          ctx.fillStyle = '#1e2430';
          ctx.fillRect(w * 0.06, ty + i * 36, w * 0.88, 26);
          ctx.fillStyle = i === 0 ? '#2563eb' : (i === 1 ? '#0f766e' : '#475569');
          ctx.fillRect(w * 0.12, ty + i * 36 + 3, w * 0.54, 20);
        }
        // Playhead
        var px = w * 0.36;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px, ty - 14); ctx.lineTo(px, ty + 114); ctx.stroke();
        // Split gap appears after t=1.2s
        if (t >= 1.2) {
          ctx.fillStyle = '#14171f';
          ctx.fillRect(px - 2, ty, 4, 108);
        }
        // Keycap overlay (2 combos: 0.7-3.0s and 3.3-5.6s)
        var combo = t < 3.1
          ? { keys: ['⌘', '⇧', 'K'], desc: '切断全部轨道', start: 0.7, end: 2.9 }
          : { keys: ['⌥', 'S'], desc: '独奏当前音轨', start: 3.3, end: 5.6 };
        var inP = easeOutCubic((t - combo.start) / 0.32);
        var outP = t > combo.end - 0.35 ? easeInOutCubic((t - (combo.end - 0.35)) / 0.35) : 0;
        var vis = inP * (1 - outP);
        if (vis <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = vis;
        var press = (t > combo.start + 0.35 && t < combo.start + 0.65) ? 3 : 0;
        var ks = tall ? Math.round(w * 0.095) : Math.round(h * 0.10);
        var bx = w * 0.06, by = h - ks * 1.95;
        var pad = 12;
        var totalKW = combo.keys.length * ks + (combo.keys.length - 1) * 18;
        ctx.font = '600 ' + Math.round(ks * 0.42) + 'px ' + font;
        var dw = ctx.measureText(combo.desc).width;
        var boxW = totalKW + dw + 46;
        var boxH = ks + 24;
        rr(ctx, bx, by + (1 - inP) * 14, boxW, boxH, 12);
        ctx.fillStyle = 'rgba(10, 13, 20, 0.90)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        combo.keys.forEach(function(k, idx) {
          var kx = bx + pad + idx * (ks + 18);
          var ky = by + 12 + (1 - inP) * 14;
          // Keycap bottom bevel
          rr(ctx, kx, ky + 4, ks, ks, 8);
          ctx.fillStyle = '#334155';
          ctx.fill();
          // Keycap top face
          rr(ctx, kx, ky + press, ks, ks - 3, 8);
          ctx.fillStyle = press ? '#38bdf8' : '#f1f5f9';
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = '800 ' + Math.round(ks * 0.50) + 'px "SF Mono","Menlo",sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(k, kx + ks/2, ky + press + (ks - 3)/2 + 1);
          if (idx < combo.keys.length - 1) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '700 ' + Math.round(ks * 0.36) + 'px ' + font;
            ctx.fillText('+', kx + ks + 9, ky + ks/2);
          }
        });
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 ' + Math.round(ks * 0.42) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(combo.desc, bx + pad + totalKW + 16, by + boxH/2 + (1 - inP) * 14);
        ctx.restore();
      }
    };
  }
});
