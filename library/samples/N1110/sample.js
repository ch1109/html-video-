AVSLook.sample("N1110", {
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
        // Subtle documentary lab backdrop
        var g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#131920');
        g.addColorStop(1, '#1d2732');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Viewfinder corner brackets
        var pad = Math.min(w, h) * 0.06;
        var br = 18;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        [[pad,pad,1,1],[w-pad,pad,-1,1],[pad,h-pad,1,-1],[w-pad,h-pad,-1,-1]].forEach(function(p) {
          ctx.beginPath();
          ctx.moveTo(p[0], p[1] + p[3]*br);
          ctx.lineTo(p[0], p[1]);
          ctx.lineTo(p[0] + p[2]*br, p[1]);
          ctx.stroke();
        });
        // Moving optical target to prove continuity
        var cx = w * 0.25 + (t / 6) * (w * 0.5);
        ctx.strokeStyle = 'rgba(56,189,248,0.5)';
        ctx.beginPath();
        ctx.arc(cx, h * 0.48, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 32, h * 0.48); ctx.lineTo(cx + 32, h * 0.48);
        ctx.moveTo(cx, h * 0.48 - 32); ctx.lineTo(cx, h * 0.48 + 32);
        ctx.stroke();
        // Deterministic 24fps timecode
        var totalFrames = Math.floor((1 * 3600 + 14 * 60 + 28) * 24 + t * 24);
        var ff = totalFrames % 24;
        var ss = Math.floor(totalFrames / 24) % 60;
        var mm = Math.floor(totalFrames / (24 * 60)) % 60;
        var hh = Math.floor(totalFrames / (24 * 3600));
        var pad2 = function(n) { return (n < 10 ? '0' : '') + n; };
        var tc = pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss) + ':' + pad2(ff);
        var fs = tall ? Math.round(w * 0.046) : Math.round(h * 0.048);
        ctx.font = '700 ' + fs + 'px ' + mono;
        var tw = ctx.measureText(tc).width + 32;
        var bh = Math.round(fs * 1.85);
        var bx = w - pad - tw, by = h - pad - bh;
        rr(ctx, bx, by, tw, bh, 6);
        ctx.fillStyle = 'rgba(8, 11, 16, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tc, bx + tw / 2, by + bh / 2 + 1);
        // Top-left REC + camera metadata
        ctx.fillStyle = (Math.floor(t * 2) % 2 === 0) ? '#ef4444' : 'rgba(239,68,68,0.28)';
        ctx.beginPath();
        ctx.arc(pad + 14, pad + 14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 ' + Math.round(fs * 0.56) + 'px ' + mono;
        ctx.textAlign = 'left';
        ctx.fillText('REC · CAM A · 24FPS · 无剪辑实测', pad + 26, pad + 15);
      }
    };
  }
});
