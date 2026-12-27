AVSLook.sample("N1105", {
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
        // Studio talk-show backdrop
        var g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#182230');
        g.addColorStop(1, '#0f1620');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Subtle presenter silhouette in center-bottom
        ctx.fillStyle = '#233144';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.56, Math.min(w, h) * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.88, Math.min(w, h) * 0.28, Math.min(w, h) * 0.22, 0, Math.PI, 0);
        ctx.fill();
        // Safe-zone guide (subtle)
        var sx = w * 0.055, sy = h * 0.065;
        var enter = easeOutCubic((t - 0.3) / 0.5);
        ctx.save();
        ctx.globalAlpha = enter;
        var fs = tall ? Math.round(w * 0.034) : Math.round(h * 0.036);
        var topic = t < 3.2 ? '芯片制程为什么卡在 2nm' : 'EUV 光刻机的良率瓶颈';
        var tag = t < 3.2 ? 'EP.08 · 第 2 节' : 'EP.08 · 第 3 节';
        ctx.font = '700 ' + Math.round(fs * 0.82) + 'px ' + font;
        var tagW = ctx.measureText(tag).width + 22;
        ctx.font = '600 ' + fs + 'px ' + font;
        var txtW = ctx.measureText(topic).width + 28;
        var barH = Math.round(fs * 2.05);
        var barW = Math.min(tagW + txtW, w * 0.88);
        var ox = sx - (1 - enter) * 24;
        // Main capsule
        rr(ctx, ox, sy, barW, barH, 8);
        ctx.fillStyle = 'rgba(10, 15, 24, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Left pill
        rr(ctx, ox + 4, sy + 4, tagW - 4, barH - 8, 5);
        ctx.fillStyle = t < 3.2 ? '#2563eb' : '#0ea5a0';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 ' + Math.round(fs * 0.82) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, ox + 2 + tagW / 2, sy + barH / 2);
        // Topic text
        ctx.textAlign = 'left';
        ctx.font = '600 ' + fs + 'px ' + font;
        ctx.fillStyle = '#f1f5f9';
        ctx.fillText(topic, ox + tagW + 12, sy + barH / 2);
        // Micro progress underline
        var prog = clamp((t < 3.2 ? t / 3.2 : (t - 3.2) / 2.8), 0, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(ox + 8, sy + barH - 3, barW - 16, 2.5);
        ctx.fillStyle = t < 3.2 ? '#60a5fa' : '#2dd4bf';
        ctx.fillRect(ox + 8, sy + barH - 3, (barW - 16) * prog, 2.5);
        ctx.restore();
      }
    };
  }
});
