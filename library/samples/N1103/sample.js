AVSLook.sample("N1103", {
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
    function drawScene(t) {
      var driftX = Math.sin(t * 2.1) * 6;
      var driftY = Math.cos(t * 1.7) * 4;
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1320');
      g.addColorStop(1, '#1a2433');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // City rain & window silhouettes
      ctx.save();
      ctx.translate(driftX, driftY);
      for (var i = 0; i < 9; i++) {
        var bx = (i / 9) * (w + 60) - 30;
        var bw = w * 0.08 + (i % 3) * 18;
        var bh = h * (0.32 + (i % 4) * 0.11);
        ctx.fillStyle = i % 2 === 0 ? '#111b2a' : '#152236';
        ctx.fillRect(bx, h - bh, bw, bh + 20);
        for (var r = 0; r < 5; r++) {
          if ((i + r) % 2 === 0) {
            ctx.fillStyle = 'rgba(245, 198, 108, 0.28)';
            ctx.fillRect(bx + 10, h - bh + 18 + r * 24, bw - 20, 8);
          }
        }
      }
      // Rain streaks
      ctx.strokeStyle = 'rgba(180, 210, 240, 0.18)';
      ctx.lineWidth = 1;
      for (var k = 0; k < 28; k++) {
        var rx = ((k * 73) % w);
        var ry = ((k * 97 + t * 280) % (h + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 18);
        ctx.stroke();
      }
      ctx.restore();
      // Hook dialogue subtitle
      var subAlpha = clamp(t / 0.4, 0, 1) * (t < 2.25 ? 1 : clamp((2.4 - t) / 0.15, 0, 1));
      ctx.save();
      ctx.globalAlpha = subAlpha;
      var fs = tall ? Math.round(w * 0.042) : Math.round(h * 0.042);
      ctx.font = '600 ' + fs + 'px ' + font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var line = '“等等，刚才那段录音里还有第三个人。”';
      var tw = ctx.measureText(line).width + 36;
      rr(ctx, w/2 - tw/2, h * 0.78 - fs, tw, fs * 2, 8);
      ctx.fillStyle = 'rgba(8, 12, 20, 0.78)';
      ctx.fill();
      ctx.fillStyle = '#f3f6fa';
      ctx.fillText(line, w/2, h * 0.78);
      // Top-left hook tag
      ctx.font = '500 ' + Math.round(fs * 0.68) + 'px ' + font;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText('COLD OPEN · 00:0' + Math.floor(t) + ':' + ('0' + Math.floor((t%1)*24)).slice(-2), w * 0.06, h * 0.09);
      ctx.restore();
    }
    function drawTitleDrop(localT) {
      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, 0, w, h);
      var p = easeOutCubic(localT / 0.45);
      var out = localT > 2.0 ? easeInOutCubic((localT - 2.0) / 0.45) : 0;
      var alpha = clamp(p, 0, 1) * (1 - out);
      ctx.save();
      ctx.globalAlpha = alpha;
      // Red/amber accent rule
      var ruleW = (tall ? w * 0.56 : w * 0.34) * easeOutCubic(localT / 0.55);
      ctx.fillStyle = '#e04f3e';
      ctx.fillRect(w/2 - ruleW/2, h * 0.41, ruleW, 3);
      // Main title
      var mainFs = tall ? Math.round(w * 0.12) : Math.round(h * 0.13);
      ctx.font = '800 ' + mainFs + 'px ' + font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      var yOff = (1 - p) * 18;
      ctx.fillText('夜 行 档 案', w/2, h * 0.51 + yOff);
      // Episode sub-bar
      var subP = easeOutCubic((localT - 0.22) / 0.45);
      ctx.globalAlpha = alpha * subP;
      var subFs = Math.round(mainFs * 0.28);
      ctx.font = '500 ' + subFs + 'px ' + font;
      ctx.fillStyle = '#9aa8bc';
      ctx.fillText('EP.14  ·  失 踪 的 第 七 轨', w/2, h * 0.63 + (1 - subP) * 10);
      // Subtle sweep highlight
      var sweepX = -w * 0.2 + clamp(localT / 1.4, 0, 1) * (w * 1.4);
      var sg = ctx.createLinearGradient(sweepX - 80, 0, sweepX + 80, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.09)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, h * 0.42, w, h * 0.18);
      ctx.restore();
    }
    return {
      seek: function(t) {
        if (t < 2.4) {
          drawScene(t);
        } else if (t < 4.9) {
          drawTitleDrop(t - 2.4);
        } else {
          drawScene(t);
          var fade = 1 - clamp((t - 4.9) / 0.5, 0, 1);
          if (fade > 0) {
            ctx.fillStyle = 'rgba(9,11,16,' + fade + ')';
            ctx.fillRect(0, 0, w, h);
          }
        }
      }
    };
  }
});
