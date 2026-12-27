AVSLook.sample("N1107", {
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
        ctx.fillStyle = '#0e131d';
        ctx.fillRect(0, 0, w, h);
        var shrink = easeInOutCubic((t - 0.5) / 0.8);
        // Outgoing main video shrinking into corner PiP
        var pipW = tall ? w * 0.36 : w * 0.30;
        var pipH = pipW * (9 / 16);
        var vx = (w * 0.06) * shrink;
        var vy = (h * 0.08) * shrink;
        var vw = w + (pipW - w) * shrink;
        var vh = h + (pipH - h) * shrink;
        ctx.save();
        rr(ctx, vx, vy, vw, vh, 10 * shrink);
        ctx.clip();
        var vg = ctx.createLinearGradient(vx, vy, vx + vw, vy + vh);
        vg.addColorStop(0, '#243447');
        vg.addColorStop(1, '#15202b');
        ctx.fillStyle = vg;
        ctx.fillRect(vx, vy, vw, vh);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '600 ' + Math.round(Math.max(11, vw * 0.055)) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('本期正片尾声', vx + vw/2, vy + vh/2);
        ctx.restore();
        if (shrink > 0.05) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.5;
          rr(ctx, vx, vy, vw, vh, 10 * shrink);
          ctx.stroke();
        }
        // Next-episode teaser card
        var cardP = easeOutCubic((t - 0.9) / 0.65);
        if (cardP <= 0) return;
        ctx.save();
        ctx.globalAlpha = cardP;
        var cw = tall ? w * 0.88 : w * 0.54;
        var ch = tall ? h * 0.52 : h * 0.72;
        var cx = tall ? w * 0.06 : w * 0.40;
        var cy = tall ? h * 0.34 : h * 0.14;
        rr(ctx, cx, cy + (1 - cardP) * 18, cw, ch, 14);
        ctx.fillStyle = '#161f2e';
        ctx.fill();
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.38)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Preview animated window inside card
        var pw = cw - 32, ph = ch * 0.50;
        var px = cx + 16, py = cy + 16 + (1 - cardP) * 18;
        ctx.save();
        rr(ctx, px, py, pw, ph, 10);
        ctx.clip();
        ctx.fillStyle = '#0b1829';
        ctx.fillRect(px, py, pw, ph);
        // Animated ocean cable sonar pulse
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 1.2;
        for (var g = 1; g < 6; g++) {
          ctx.beginPath(); ctx.moveTo(px + pw*g/6, py); ctx.lineTo(px + pw*g/6, py + ph); ctx.stroke();
        }
        var pulse = (t * 0.7) % 1;
        ctx.strokeStyle = 'rgba(248, 113, 113, ' + (1 - pulse) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px + pw * 0.62, py + ph * 0.52, 10 + pulse * 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(px + pw * 0.62, py + ph * 0.52, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // Badge inside preview
        rr(ctx, px + 10, py + 10, 74, 24, 5);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 12px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('下集预告', px + 47, py + 22);
        ctx.restore();
        // Suspense hook text + countdown ring
        var fs = tall ? Math.round(w * 0.044) : Math.round(h * 0.044);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 ' + fs + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('为什么海底光缆总在', px, py + ph + 16);
        ctx.fillText('同一经度反复断裂？', px, py + ph + 16 + fs * 1.35);
        // Countdown ring
        var rem = Math.max(0, Math.ceil(5 - Math.max(0, t - 1.0)));
        var prog = clamp((t - 1.0) / 5.0, 0, 1);
        var rx = cx + cw - 34, ry = cy + ch - 30 + (1 - cardP) * 18;
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(rx, ry, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(rx, ry, 15, -Math.PI/2, -Math.PI/2 + Math.PI * 2 * prog); ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 12px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(rem), rx, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 12px ' + font;
        ctx.fillText('秒后切入下一期', rx - 24, ry);
        ctx.restore();
      }
    };
  }
});
