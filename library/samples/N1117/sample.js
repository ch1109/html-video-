AVSLook.sample("N1117", {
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
        ctx.fillStyle = '#0f141d';
        ctx.fillRect(0, 0, w, h);
        var docW = tall ? w * 0.88 : w * 0.62;
        var docH = tall ? h * 0.50 : h * 0.72;
        var dx = tall ? w * 0.06 : w * 0.06;
        var dy = tall ? h * 0.08 : h * 0.14;
        // Document sheet
        rr(ctx, dx, dy, docW, docH, 10);
        ctx.fillStyle = '#f8f6f0';
        ctx.fill();
        var fs = tall ? Math.round(w * 0.036) : Math.round(h * 0.036);
        ctx.fillStyle = '#64748b';
        ctx.font = '700 ' + Math.round(fs * 0.72) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('第三章 · 审计与日志留存规范', dx + 22, dy + 18);
        // Context muted lines
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(dx + 22, dy + 18 + fs * 1.4, docW * 0.76, 8);
        ctx.fillRect(dx + 22, dy + 18 + fs * 2.1, docW * 0.64, 8);
        // Target sentence with animated highlighter sweep
        var hiY = dy + 18 + fs * 3.1;
        var hiP = easeOutCubic((t - 0.5) / 0.9);
        var l1 = '第 14 条：核心算法决策日志须至少留存';
        var l2 = '180 天，并向第三方核查机构开放只读接口。';
        ctx.font = '700 ' + fs + 'px ' + font;
        var w1 = Math.min(ctx.measureText(l1).width + 12, docW - 44);
        var w2 = Math.min(ctx.measureText(l2).width + 12, docW - 44);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.fillRect(dx + 18, hiY - 3, w1 * clamp(hiP * 1.4, 0, 1), fs * 1.32);
        ctx.fillRect(dx + 18, hiY + fs * 1.5 - 3, w2 * clamp((hiP - 0.35) * 1.54, 0, 1), fs * 1.32);
        ctx.fillStyle = '#0f172a';
        ctx.fillText(l1, dx + 22, hiY);
        ctx.fillText(l2, dx + 22, hiY + fs * 1.5);
        // More muted lines below
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(dx + 22, hiY + fs * 3.4, docW * 0.80, 8);
        ctx.fillRect(dx + 22, hiY + fs * 4.1, docW * 0.52, 8);
        // Fixed source stamp inside bottom of sheet
        ctx.fillStyle = '#475569';
        ctx.font = '600 ' + Math.round(fs * 0.68) + 'px ' + font;
        ctx.fillText('出处：《数据合规操作指引（2026版）》P.19', dx + 22, dy + docH - fs * 1.45);
        // Pull-out explanation callout card
        var noteP = easeOutCubic((t - 1.3) / 0.6);
        if (noteP > 0.01) {
          ctx.save();
          ctx.globalAlpha = noteP;
          var nx = tall ? w * 0.08 : dx + docW + w * 0.04;
          var ny = tall ? dy + docH + h * 0.06 : hiY - 12;
          var nw = tall ? w * 0.84 : w - nx - w * 0.05;
          var nh = tall ? h * 0.22 : h * 0.34;
          // Leader line
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (!tall) {
            ctx.moveTo(dx + docW - 10, hiY + fs * 0.8);
            ctx.lineTo(nx, ny + 26);
          } else {
            ctx.moveTo(w * 0.5, hiY + fs * 2.8);
            ctx.lineTo(w * 0.5, ny);
          }
          ctx.stroke();
          rr(ctx, nx, ny + (1 - noteP) * 12, nw, nh, 10);
          ctx.fillStyle = '#1e293b';
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.font = '700 ' + Math.round(fs * 0.78) + 'px ' + font;
          ctx.fillText('批注要点', nx + 16, ny + 14 + (1 - noteP) * 12);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 ' + Math.round(fs * 0.86) + 'px ' + font;
          ctx.fillText('留存底线：不少于半年', nx + 16, ny + 14 + fs * 1.3 + (1 - noteP) * 12);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 ' + Math.round(fs * 0.74) + 'px ' + font;
          ctx.fillText('且必须支持外部只读抽检', nx + 16, ny + 14 + fs * 2.55 + (1 - noteP) * 12);
          ctx.restore();
        }
      }
    };
  }
});
