AVSLook.sample("N1116", {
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
    var chaps = [
      { num: '01', title: '机身开箱与接口布局', st: 'done' },
      { num: '02', title: '传感器动态范围实测', st: 'done' },
      { num: '03', title: '光学模组拆解与散热', st: 'now' },
      { num: '04', title: '暗光对焦与防抖对比', st: 'next' },
      { num: '05', title: '选购建议与适用人群', st: 'next' }
    ];
    return {
      seek: function(t) {
        ctx.fillStyle = '#0c111b';
        ctx.fillRect(0, 0, w, h);
        var padX = tall ? w * 0.08 : w * 0.14;
        var padY = h * 0.10;
        var cw = w - padX * 2;
        var titleFs = tall ? Math.round(w * 0.052) : Math.round(h * 0.052);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 ' + Math.round(titleFs * 0.52) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('本期章节总览 · AGENDA', padX, padY);
        var listY = padY + titleFs * 1.1;
        var rowH = (h - listY - padY) / chaps.length;
        var hiP = easeOutCubic((t - 0.9) / 0.6);
        chaps.forEach(function(c, i) {
          var itemP = easeOutCubic((t - i * 0.12) / 0.45);
          var y = listY + i * rowH + (1 - itemP) * 10;
          var isNow = c.st === 'now';
          var isDone = c.st === 'done';
          ctx.save();
          ctx.globalAlpha = itemP * (isNow ? 1 : (isDone ? 0.48 : 0.68));
          if (isNow) {
            rr(ctx, padX - 8, y + 2, cw + 16, rowH - 8, 10);
            ctx.fillStyle = 'rgba(37, 99, 235, ' + (0.24 * hiP) + ')';
            ctx.fill();
            ctx.fillStyle = '#3b82f6';
            ctx.fillRect(padX - 8, y + 6, 4, (rowH - 16) * hiP);
          }
          var fs = tall ? Math.round(w * 0.04) : Math.round(h * 0.042);
          ctx.font = '800 ' + fs + 'px "SF Mono","Menlo",monospace';
          ctx.fillStyle = isNow ? '#60a5fa' : '#64748b';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(c.num, padX + 8, y + rowH * 0.48);
          ctx.font = (isNow ? '700 ' : '500 ') + fs + 'px ' + font;
          ctx.fillStyle = isNow ? '#ffffff' : '#cbd5e1';
          ctx.fillText(c.title, padX + fs * 2.2, y + rowH * 0.48);
          // Status tag on right
          ctx.textAlign = 'right';
          ctx.font = '600 ' + Math.round(fs * 0.68) + 'px ' + font;
          if (isDone) {
            ctx.fillStyle = '#22c55e';
            ctx.fillText('已完成 ✓', padX + cw - 8, y + rowH * 0.48);
          } else if (isNow) {
            ctx.fillStyle = '#93c5fd';
            ctx.fillText('当前章节 ◀', padX + cw - 8, y + rowH * 0.48);
          } else {
            ctx.fillStyle = '#64748b';
            ctx.fillText('稍后', padX + cw - 8, y + rowH * 0.48);
          }
          ctx.restore();
        });
      }
    };
  }
});
