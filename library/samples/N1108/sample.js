AVSLook.sample("N1108", {
  duration: 8,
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
    var items = [
      '央行今日开展 1800 亿元 7 天期逆回购操作，中标利率维持 1.50%',
      '长三角跨省高铁货运专列正式开通，日均运力提升 28%',
      '国家天文台公布新一代太阳望远镜首批高分辨磁图数据',
      '新能源汽车充电桩覆盖率突破 94% 高速公路服务区'
    ];
    return {
      seek: function(t) {
        // Broadcast studio backdrop
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#162336');
        g.addColorStop(1, '#0d1522');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.font = '700 ' + Math.round(Math.min(w,h)*0.07) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('新闻直播间主画面', w/2, h * 0.44);
        // Bottom ticker bar
        var barH = tall ? Math.round(h * 0.062) : Math.round(h * 0.095);
        var marginB = tall ? h * 0.06 : h * 0.05;
        var by = h - barH - marginB;
        var fs = Math.round(barH * 0.44);
        var badgeW = Math.round(fs * 3.8);
        var clockW = Math.round(fs * 4.2);
        // Base band
        ctx.fillStyle = '#0b1019';
        ctx.fillRect(0, by, w, barH);
        ctx.fillStyle = '#d93829';
        ctx.fillRect(0, by, w, 2.5);
        // Scrolling track clip
        ctx.save();
        ctx.beginPath();
        ctx.rect(badgeW, by, w - badgeW - clockW, barH);
        ctx.clip();
        ctx.font = '500 ' + fs + 'px ' + font;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        var fullStr = items.join('   ◆   ') + '   ◆   ';
        var tw = ctx.measureText(fullStr).width;
        var speed = 110;
        var offset = (t * speed) % tw;
        ctx.fillStyle = '#f1f5f9';
        ctx.fillText(fullStr, badgeW - offset, by + barH / 2 + 1);
        ctx.fillText(fullStr, badgeW - offset + tw, by + barH / 2 + 1);
        ctx.restore();
        // Left category badge
        var isFin = t >= 4.0;
        ctx.fillStyle = isFin ? '#1d4ed8' : '#d93829';
        ctx.fillRect(0, by, badgeW, barH);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 ' + Math.round(fs * 0.92) + 'px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isFin ? '财经' : '快讯', badgeW / 2, by + barH / 2 + 1);
        // Right tabular clock
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(w - clockW, by, clockW, barH);
        var sec = Math.floor(t);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 ' + Math.round(fs * 0.88) + 'px "SF Mono","Menlo",monospace';
        ctx.fillText('19:30:' + ('0' + sec).slice(-2), w - clockW / 2, by + barH / 2 + 1);
      }
    };
  }
});
