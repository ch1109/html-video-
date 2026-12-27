AVSLook.sample("N1111", {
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
        // Unified broadcast slate backdrop
        var g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#0c182c');
        g.addColorStop(1, '#132744');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        var active = t < 3.0 ? 0 : 1;
        var pad = Math.min(w, h) * 0.05;
        var strapH = tall ? h * 0.095 : h * 0.13;
        var boxes = [];
        if (!tall) {
          var bw = (w - pad * 3) / 2;
          var bh = h - pad * 2.6 - strapH;
          boxes = [
            { x: pad, y: pad * 1.1, w: bw, h: bh, loc: '北京演播室', role: '主持人 · 陆明', bg: '#1b2b44' },
            { x: pad * 2 + bw, y: pad * 1.1, w: bw, h: bh, loc: '伦敦连线', role: '研究员 · 程远', bg: '#20313d' }
          ];
        } else {
          var bw2 = w - pad * 2;
          var bh2 = (h - pad * 3.2 - strapH) / 2;
          boxes = [
            { x: pad, y: pad, w: bw2, h: bh2, loc: '北京演播室', role: '主持人 · 陆明', bg: '#1b2b44' },
            { x: pad, y: pad * 1.8 + bh2, w: bw2, h: bh2, loc: '伦敦连线', role: '研究员 · 程远', bg: '#20313d' }
          ];
        }
        boxes.forEach(function(b, idx) {
          var isAct = idx === active;
          rr(ctx, b.x, b.y, b.w, b.h, 8);
          ctx.fillStyle = b.bg;
          ctx.fill();
          // Speaker silhouette
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          var r = Math.min(b.w, b.h) * 0.17;
          ctx.beginPath(); ctx.arc(b.x + b.w/2, b.y + b.h * 0.42, r, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(b.x + b.w/2, b.y + b.h * 0.88, r * 2.1, r * 1.5, 0, Math.PI, 0); ctx.fill();
          // Border highlight on active speaker
          ctx.lineWidth = isAct ? 3 : 1.2;
          ctx.strokeStyle = isAct ? '#38bdf8' : 'rgba(255,255,255,0.22)';
          rr(ctx, b.x, b.y, b.w, b.h, 8);
          ctx.stroke();
          // Location tag top-left
          var fs = Math.round(Math.min(w, h) * 0.032);
          ctx.font = '700 ' + fs + 'px ' + font;
          var lw = ctx.measureText(b.loc).width + 20;
          rr(ctx, b.x + 10, b.y + 10, lw, fs * 1.8, 4);
          ctx.fillStyle = idx === 0 ? '#1d4ed8' : '#0f766e';
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.loc, b.x + 10 + lw/2, b.y + 10 + fs * 0.9);
          // Bottom role & audio bars
          ctx.fillStyle = 'rgba(8, 12, 20, 0.78)';
          ctx.fillRect(b.x, b.y + b.h - fs * 2.0, b.w, fs * 2.0);
          ctx.fillStyle = '#f1f5f9';
          ctx.textAlign = 'left';
          ctx.font = '600 ' + fs + 'px ' + font;
          ctx.fillText(b.role, b.x + 12, b.y + b.h - fs);
          for (var k = 0; k < 4; k++) {
            var amp = isAct ? (0.35 + 0.65 * Math.abs(Math.sin(t * 9 + k * 1.4))) : 0.15;
            var ah = fs * 1.1 * amp;
            ctx.fillStyle = isAct ? '#38bdf8' : '#64748b';
            ctx.fillRect(b.x + b.w - 14 - k * 6, b.y + b.h - fs * 0.45 - ah, 3.5, ah);
          }
        });
        // Shared bottom topic strap
        var sy = h - pad * 0.8 - strapH;
        rr(ctx, pad, sy, w - pad * 2, strapH, 6);
        ctx.fillStyle = '#09111f';
        ctx.fill();
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(pad, sy, 6, strapH);
        var sfs = Math.round(strapH * 0.36);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 ' + sfs + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('全球港口运力实测：红海航线改道后的交付周期变化', pad + 18, sy + strapH * 0.5);
      }
    };
  }
});
