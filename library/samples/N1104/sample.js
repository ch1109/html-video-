AVSLook.sample("N1104", {
  duration: 4,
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
    function drawBgScene(hue, label) {
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, hue === 1 ? '#1e2c3a' : '#262336');
      g.addColorStop(1, hue === 1 ? '#101822' : '#141320');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (var i = 1; i < 6; i++) {
        ctx.beginPath(); ctx.moveTo(w*i/6, 0); ctx.lineTo(w*i/6, h); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '600 ' + Math.round(Math.min(w,h)*0.045) + 'px ' + font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w/2, h/2);
    }
    return {
      seek: function(t) {
        var inP = easeInOutCubic(t / 0.65);
        var outP = t > 3.1 ? easeInOutCubic((t - 3.1) / 0.7) : 0;
        if (t < 2.0) drawBgScene(1, '正片段落 A · 访谈现场');
        else drawBgScene(2, '正片段落 B · 数据核查');
        // Bumper wipe container
        var clipX = outP * w;
        var clipW = inP * w - clipX;
        if (clipW <= 1) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, 0, clipW, h);
        ctx.clip();
        // Bumper base
        ctx.fillStyle = '#0d1524';
        ctx.fillRect(0, 0, w, h);
        // Kinetic diagonal bands
        var shift = (t - 0.65) * 45;
        ctx.fillStyle = '#1b5cff';
        ctx.beginPath();
        ctx.moveTo(w * 0.65 - shift * 0.3, 0);
        ctx.lineTo(w * 0.88 - shift * 0.3, 0);
        ctx.lineTo(w * 0.58 - shift * 0.3, h);
        ctx.lineTo(w * 0.35 - shift * 0.3, h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#00c2a8';
        ctx.beginPath();
        ctx.moveTo(w * 0.88 - shift * 0.3, 0);
        ctx.lineTo(w * 0.94 - shift * 0.3, 0);
        ctx.lineTo(w * 0.64 - shift * 0.3, h);
        ctx.lineTo(w * 0.58 - shift * 0.3, h);
        ctx.closePath();
        ctx.fill();
        // Center brand plate
        var reveal = easeOutCubic((t - 0.45) / 0.45);
        var pw = tall ? w * 0.78 : w * 0.52;
        var ph = tall ? h * 0.22 : h * 0.34;
        var px = w/2 - pw/2, py = h/2 - ph/2;
        rr(ctx, px, py, pw, ph, 14);
        ctx.fillStyle = 'rgba(9, 14, 24, 0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Badge + Title
        var base = Math.min(pw, ph);
        ctx.globalAlpha = reveal;
        rr(ctx, px + 22, py + 20, Math.round(base * 0.48), Math.round(base * 0.16), 4);
        ctx.fillStyle = '#1b5cff';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 ' + Math.round(base * 0.095) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CH·07 栏目', px + 22 + Math.round(base * 0.24), py + 20 + Math.round(base * 0.08));
        ctx.textAlign = 'left';
        ctx.font = '800 ' + Math.round(base * 0.24) + 'px ' + font;
        ctx.fillStyle = '#ffffff';
        ctx.fillText('深度观察', px + 22, py + ph * 0.58 + (1 - reveal) * 12);
        ctx.font = '500 ' + Math.round(base * 0.105) + 'px ' + font;
        ctx.fillStyle = '#9bb0cc';
        ctx.fillText('每周五 20:00 · 事实与结构拆解', px + 22, py + ph * 0.82);
        ctx.restore();
      }
    };
  }
});
