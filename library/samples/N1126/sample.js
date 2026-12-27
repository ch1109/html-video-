AVSLook.sample("N1126", {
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
        // Simulated aerial city push-in backdrop
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0c1624');
        g.addColorStop(1, '#18293d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        var zoom = 1 + t * 0.045;
        ctx.save();
        ctx.translate(w/2, h * 0.56);
        ctx.scale(zoom, zoom);
        ctx.translate(-w/2, -h * 0.56);
        // Perspective street grid
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.lineWidth = 1;
        for (var i = -4; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(w/2 + i * 28, h * 0.25);
          ctx.lineTo(w/2 + i * 140, h * 0.98);
          ctx.stroke();
        }
        // Stylized building footprints
        var b1 = { x: w * 0.32, y: h * 0.62, bw: 56, bh: 44, title: '旧船厂遗址', sub: '1958 工业地标', col: '#f59e0b' };
        var b2 = { x: w * 0.66, y: h * 0.52, bw: 62, bh: 54, title: '滨江数据中心', sub: '距江岸 320m', col: '#38bdf8' };
        [b1, b2].forEach(function(b, idx) {
          ctx.fillStyle = '#23344a';
          ctx.fillRect(b.x - b.bw/2, b.y - b.bh/2, b.bw, b.bh);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.strokeRect(b.x - b.bw/2, b.y - b.bh/2, b.bw, b.bh);
          // Rising vertical pin stalk
          var rise = easeOutCubic((t - 0.3 - idx * 0.35) / 0.65);
          if (rise <= 0.01) return;
          var stalkH = (tall ? 78 : 88) * rise;
          // Ground anchor pulse ring
          var pr = 5 + ((t * 1.2 + idx * 0.5) % 1) * 14;
          ctx.strokeStyle = b.col;
          ctx.globalAlpha = 1 - ((t * 1.2 + idx * 0.5) % 1);
          ctx.beginPath(); ctx.arc(b.x, b.y, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = b.col;
          ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
          // Vertical stem
          ctx.strokeStyle = b.col;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y - stalkH); ctx.stroke();
          // Top info plate
          var fs = Math.round(Math.min(w, h) * 0.032);
          ctx.font = '700 ' + fs + 'px ' + font;
          var tw = Math.max(ctx.measureText(b.title).width, ctx.measureText(b.sub).width) + 22;
          var th = fs * 2.9;
          var px = b.x - tw/2, py = b.y - stalkH - th;
          rr(ctx, px, py, tw, th, 7);
          ctx.fillStyle = 'rgba(9, 14, 24, 0.92)';
          ctx.fill();
          ctx.strokeStyle = b.col;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.title, b.x, py + th * 0.36);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 ' + Math.round(fs * 0.76) + 'px ' + font;
          ctx.fillText(b.sub, b.x, py + th * 0.72);
        });
        ctx.restore();
      }
    };
  }
});
