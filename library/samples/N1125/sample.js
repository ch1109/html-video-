AVSLook.sample("N1125", {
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
    var people = [
      { name: '陈总监', col: '#38bdf8', x0: 0.20, amp: 0.08, freq: 0.7, y: 0.56 },
      { name: '林工', col: '#34d399', x0: 0.50, amp: 0.07, freq: 0.9, y: 0.52 },
      { name: '周顾问', col: '#fbbf24', x0: 0.78, amp: 0.06, freq: 0.6, y: 0.58 }
    ];
    return {
      seek: function(t) {
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#141c28');
        g.addColorStop(1, '#1d2736');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        var r = Math.min(w, h) * (tall ? 0.068 : 0.065);
        var fs = Math.round(Math.min(w, h) * 0.034);
        people.forEach(function(p, idx) {
          var px = w * (p.x0 + Math.sin(t * p.freq + idx * 1.6) * p.amp);
          var py = h * p.y + Math.sin(t * 2.2 + idx) * 4;
          // Person silhouette
          ctx.fillStyle = '#2d3b50';
          ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px, py + r * 2.1, r * 1.5, r * 1.2, 0, Math.PI, 0); ctx.fill();
          // Overhead tracked tag strictly above head (never covering face)
          ctx.font = '700 ' + fs + 'px ' + font;
          var tw = ctx.measureText(p.name).width + 22;
          var th = Math.round(fs * 1.75);
          var tx = clamp(px - tw/2, 8, w - tw - 8);
          var ty = py - r - th - 16;
          rr(ctx, tx, ty, tw, th, 6);
          ctx.fillStyle = 'rgba(10, 15, 24, 0.90)';
          ctx.fill();
          ctx.strokeStyle = p.col;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Downward pointer caret
          ctx.fillStyle = p.col;
          ctx.beginPath();
          ctx.moveTo(px - 5, ty + th);
          ctx.lineTo(px + 5, ty + th);
          ctx.lineTo(px, ty + th + 7);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.name, tx + tw/2, ty + th/2 + 1);
        });
      }
    };
  }
});
