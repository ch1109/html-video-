AVSLook.sample("N1124", {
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
        ctx.fillStyle = '#11161f';
        ctx.fillRect(0, 0, w, h);
        // Studio product chassis silhouette
        var pw = tall ? w * 0.56 : w * 0.42;
        var ph = pw * 0.58;
        var px = w/2 - pw/2, py = h/2 - ph/2 + 8;
        rr(ctx, px, py, pw, ph, 14);
        var pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
        pg.addColorStop(0, '#334155');
        pg.addColorStop(1, '#1e293b');
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Lens circle detail
        ctx.beginPath(); ctx.arc(px + pw * 0.56, py + ph * 0.52, ph * 0.30, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a'; ctx.fill();
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.stroke();
        // Top horizontal dimension bracket (extends outward from center)
        var p1 = easeOutCubic((t - 0.4) / 0.7);
        var p2 = easeOutCubic((t - 1.1) / 0.7);
        var gap = 24;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        if (p1 > 0.01) {
          var halfW = (pw / 2) * p1;
          var ly = py - gap;
          // End witness ticks
          ctx.beginPath();
          ctx.moveTo(w/2 - halfW, ly - 8); ctx.lineTo(w/2 - halfW, py - 4);
          ctx.moveTo(w/2 + halfW, ly - 8); ctx.lineTo(w/2 + halfW, py - 4);
          ctx.moveTo(w/2 - halfW, ly); ctx.lineTo(w/2 + halfW, ly);
          ctx.stroke();
          // Measurement label pill
          var fs = Math.round(Math.min(w, h) * 0.036);
          ctx.font = '700 ' + fs + 'px ' + mono;
          var txt = '128.4 mm';
          var tw = ctx.measureText(txt).width + 18;
          rr(ctx, w/2 - tw/2, ly - fs * 0.8, tw, fs * 1.6, 5);
          ctx.fillStyle = '#0b1320';
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, w/2, ly + 1);
        }
        // Right vertical dimension bracket
        if (p2 > 0.01) {
          var halfH = (ph / 2) * p2;
          var lx = px + pw + gap;
          var cy = py + ph / 2;
          ctx.beginPath();
          ctx.moveTo(px + pw + 4, cy - halfH); ctx.lineTo(lx + 8, cy - halfH);
          ctx.moveTo(px + pw + 4, cy + halfH); ctx.lineTo(lx + 8, cy + halfH);
          ctx.moveTo(lx, cy - halfH); ctx.lineTo(lx, cy + halfH);
          ctx.stroke();
          var fs2 = Math.round(Math.min(w, h) * 0.034);
          ctx.font = '700 ' + fs2 + 'px ' + mono;
          var txt2 = '74.6 mm';
          var tw2 = ctx.measureText(txt2).width + 16;
          rr(ctx, lx - tw2/2 + 26, cy - fs2 * 0.8, tw2, fs2 * 1.6, 5);
          ctx.fillStyle = '#0b1320';
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt2, lx + 26, cy + 1);
        }
        // Bottom caption
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 ' + Math.round(Math.min(w,h)*0.032) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.fillText('机身净尺寸实测（误差 ±0.1 mm）', w/2, py + ph + 34);
      }
    };
  }
});
