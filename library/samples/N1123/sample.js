AVSLook.sample("N1123", {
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
        // Simulated EV / drone test road backdrop
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0f1826');
        g.addColorStop(0.55, '#192638');
        g.addColorStop(1, '#11161f');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Moving perspective road lines
        ctx.strokeStyle = 'rgba(56,189,248,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(w*0.5, h*0.42); ctx.lineTo(w*0.12, h);
        ctx.moveTo(w*0.5, h*0.42); ctx.lineTo(w*0.88, h);
        ctx.stroke();
        // Anchored live numeric data HUD card
        var cw = tall ? w * 0.86 : w * 0.40;
        var ch = tall ? h * 0.24 : h * 0.38;
        var cx = w * 0.06, cy = h * 0.08;
        rr(ctx, cx, cy, cw, ch, 12);
        ctx.fillStyle = 'rgba(9, 14, 24, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        var spd = 76.4 + Math.sin(t * 0.9) * 9.8 + t * 1.1;
        var pwr = 14.2 + Math.sin(t * 1.2) * 4.6;
        var diff = ((spd - 80) / 80) * 100;
        var fs = tall ? Math.round(w * 0.085) : Math.round(h * 0.095);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 ' + Math.round(fs * 0.28) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('实时车速 · 固定位宽读数', cx + 18, cy + 14);
        // Tabular fixed-width numeric readout
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 ' + fs + 'px ' + mono;
        ctx.fillText(spd.toFixed(1).padStart(5, ' '), cx + 18, cy + 16 + fs * 0.36);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 ' + Math.round(fs * 0.36) + 'px ' + mono;
        ctx.fillText('km/h', cx + 18 + fs * 3.15, cy + 16 + fs * 0.86);
        // Reference baseline comparison pill
        var refY = cy + ch - fs * 0.72;
        ctx.fillStyle = diff >= 0 ? '#f59e0b' : '#22c55e';
        ctx.font = '600 ' + Math.round(fs * 0.30) + 'px ' + mono;
        ctx.fillText('基准 80.0 km/h (' + (diff >= 0 ? '+' : '') + diff.toFixed(1) + '%)  |  瞬时功率 ' + pwr.toFixed(1) + ' kW', cx + 18, refY);
      }
    };
  }
});
