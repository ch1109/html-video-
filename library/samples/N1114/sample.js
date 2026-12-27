AVSLook.sample("N1114", {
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
        // Unified outer matte frame
        ctx.fillStyle = '#0c121c';
        ctx.fillRect(0, 0, w, h);
        var pad = Math.min(w, h) * 0.045;
        var gap = pad * 0.7;
        var sp, dm;
        if (!tall) {
          var sw = (w - pad * 2 - gap) * 0.30;
          var dw = (w - pad * 2 - gap) * 0.70;
          sp = { x: pad, y: pad, w: sw, h: h - pad * 2 };
          dm = { x: pad + sw + gap, y: pad, w: dw, h: h - pad * 2 };
        } else {
          var sh = (h - pad * 2 - gap) * 0.28;
          var dh = (h - pad * 2 - gap) * 0.72;
          sp = { x: pad, y: pad, w: w - pad * 2, h: sh };
          dm = { x: pad, y: pad + sh + gap, w: w - pad * 2, h: dh };
        }
        // Presenter column
        rr(ctx, sp.x, sp.y, sp.w, sp.h, 12);
        ctx.fillStyle = '#182234';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        var pr = Math.min(sp.w, sp.h) * 0.22;
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(sp.x + sp.w/2, sp.y + sp.h * 0.40, pr, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(sp.x + sp.w/2, sp.y + sp.h * 0.90, pr * 1.9, pr * 1.3, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 12px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('讲者独立栏（零遮挡）', sp.x + sp.w/2, sp.y + sp.h - 10);
        // Document / Slide main window
        rr(ctx, dm.x, dm.y, dm.w, dm.h, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.stroke();
        // Header inside doc
        var dfs = Math.round(Math.min(dm.w, dm.h) * 0.065);
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 ' + dfs + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('Q3 能耗实测对比表', dm.x + 20, dm.y + 18);
        // Animated highlight band stepping across 3 rows
        var activeRow = Math.floor((t / 2.0) % 3);
        var rowY0 = dm.y + 18 + dfs * 1.8;
        var rowH = (dm.h - dfs * 2.8 - 36) / 3;
        var rows = [
          ['方案 A · 传统风冷', '42.6 W', 0.82],
          ['方案 B · 均热板', '31.4 W', 0.60],
          ['方案 C · 液冷闭环', '22.8 W', 0.44]
        ];
        rows.forEach(function(r, i) {
          var ry = rowY0 + i * rowH;
          if (i === activeRow) {
            rr(ctx, dm.x + 12, ry, dm.w - 24, rowH - 8, 8);
            ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
            ctx.fill();
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.fillStyle = '#1e293b';
          ctx.font = '600 ' + Math.round(dfs * 0.72) + 'px ' + font;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(r[0], dm.x + 24, ry + rowH * 0.34);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#2563eb';
          ctx.fillText(r[1], dm.x + dm.w - 24, ry + rowH * 0.34);
          // Bar
          var bw = dm.w - 48;
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(dm.x + 24, ry + rowH * 0.62, bw, 7);
          ctx.fillStyle = i === activeRow ? '#2563eb' : '#64748b';
          ctx.fillRect(dm.x + 24, ry + rowH * 0.62, bw * r[2], 7);
        });
      }
    };
  }
});
