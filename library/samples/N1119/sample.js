AVSLook.sample("N1119", {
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
        g.addColorStop(0, '#131b29');
        g.addColorStop(1, '#1d2433');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Two speaker avatars in upper half
        var r = Math.min(w, h) * 0.085;
        var spA = { x: w * 0.28, y: h * 0.34, col: '#38bdf8', name: '发言人 A' };
        var spB = { x: w * 0.72, y: h * 0.34, col: '#fbbf24', name: '发言人 B' };
        [spA, spB].forEach(function(sp, idx) {
          var active = (idx === 0 && (t < 2.8 || t >= 4.2)) || (idx === 1 && t >= 2.2);
          ctx.fillStyle = '#253145';
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = active ? sp.col : 'rgba(255,255,255,0.16)';
          ctx.lineWidth = active ? 3 : 1.5;
          ctx.stroke();
          ctx.fillStyle = sp.col;
          ctx.font = '700 ' + Math.round(r * 0.45) + 'px ' + font;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sp.name, sp.x, sp.y + r + 18);
        });
        var fs = tall ? Math.round(w * 0.036) : Math.round(h * 0.04);
        var lineH = Math.round(fs * 2.05);
        function drawSub(text, col, alignLeft, yPos, alpha) {
          if (alpha <= 0.02) return;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = '700 ' + fs + 'px ' + font;
          var tw = Math.min(ctx.measureText(text).width + 32, w * 0.84);
          var x = alignLeft ? w * 0.07 : w - w * 0.07 - tw;
          rr(ctx, x, yPos, tw, lineH, 7);
          ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
          ctx.fill();
          ctx.fillStyle = col;
          ctx.fillRect(alignLeft ? x : x + tw - 4, yPos + 5, 4, lineH - 10);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, x + 14, yPos + lineH / 2 + 1);
          ctx.restore();
        }
        // Rapid alternating + brief overlap
        var a1 = clamp(t / 0.25, 0, 1) * (t < 3.4 ? 1 : clamp((3.7 - t) / 0.3, 0, 1));
        var b1 = clamp((t - 2.2) / 0.25, 0, 1) * (t < 5.6 ? 1 : clamp((6.0 - t) / 0.3, 0, 1));
        var a2 = clamp((t - 4.2) / 0.25, 0, 1);
        drawSub('— 开源方案能更快暴露安全漏洞。', '#38bdf8', true, h * 0.68, a1);
        drawSub('— 但闭源托管更能统一推送热补丁。', '#fbbf24', false, h * 0.78, b1);
        if (a2 > 0.01) drawSub('— 所以关键在补丁验证周期。', '#38bdf8', true, h * 0.68, a2);
      }
    };
  }
});
