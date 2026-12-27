/* S070 新闻播报包装 — 严格离线确定性 Canvas 2D 样片（支持 16:9 与 9:16） */
(function () {
  "use strict";

  function easeOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
  }

  function easeInOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function drawStudioFrame(g, x, y, w, h, label, isField, t) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();

    var grad = g.createLinearGradient(x, y, x + w, y + h);
    if (!isField) {
      grad.addColorStop(0, "#10284c");
      grad.addColorStop(1, "#081429");
    } else {
      grad.addColorStop(0, "#1a3954");
      grad.addColorStop(1, "#0e2236");
    }
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);

    // Subtle geometric studio silhouette (anchor or field reporter)
    var cx = x + w * 0.5;
    var cy = y + h * 0.56;
    var r = Math.min(w, h) * 0.14;

    // Background accent grid inside window
    g.strokeStyle = "rgba(120, 185, 255, 0.12)";
    g.lineWidth = 1;
    for (var gx = x; gx < x + w; gx += Math.max(24, w * 0.12)) {
      g.beginPath();
      g.moveTo(gx, y);
      g.lineTo(gx, y + h);
      g.stroke();
    }

    // Shoulders
    g.fillStyle = isField ? "#2a4d6e" : "#1f3a60";
    g.beginPath();
    g.ellipse(cx, cy + r * 2.15, r * 1.9, r * 1.35, 0, Math.PI, Math.PI * 2);
    g.fill();

    // Head silhouette
    g.fillStyle = isField ? "#4f7ba1" : "#3a6294";
    g.beginPath();
    g.arc(cx, cy + Math.sin(t * 2.2) * 1.5, r * 0.85, 0, Math.PI * 2);
    g.fill();

    // Top-left window tag
    var pad = Math.max(8, Math.min(w, h) * 0.04);
    var tagH = Math.max(20, Math.min(w, h) * 0.085);
    g.fillStyle = isField ? "#c81e2b" : "rgba(10, 26, 54, 0.85)";
    g.fillRect(x + pad, y + pad, tagH * 3.4, tagH);
    g.fillStyle = "#ffffff";
    g.font = "600 " + Math.round(tagH * 0.54) + "px sans-serif";
    g.textBaseline = "middle";
    g.fillText(label, x + pad + tagH * 0.45, y + pad + tagH * 0.52);

    g.restore();

    // Crisp broadcast frame border
    g.strokeStyle = "rgba(255, 255, 255, 0.32)";
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
  }

  AVSLook.sample("S070", { duration: 6, create: function (ctx) {
    var root = ctx.root || ctx.el || ctx.stage || ctx;
    var canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    root.innerHTML = "";
    root.appendChild(canvas);
    var g = canvas.getContext("2d");

    var duration = 6.0;
    var headline = (ctx.params && ctx.params.headline) || "城市轨道新线今日全线贯通试运行";

    function syncSize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(320, ctx.w || root.clientWidth || ctx.width || 1280);
      var h = Math.max(320, ctx.h || root.clientHeight || ctx.height || 720);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }

    function seek(t) {
      var sz = syncSize();
      var w = sz.w;
      var h = sz.h;
      var portrait = h > w;
      var time = ((t % duration) + duration) % duration;

      // 1. Deep blue diagonal studio background
      var bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#0b1e3d");
      bg.addColorStop(0.55, "#07142b");
      bg.addColorStop(1, "#040b18");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Diagonal broadcast stripes
      g.save();
      g.strokeStyle = "rgba(64, 145, 245, 0.08)";
      g.lineWidth = Math.max(14, Math.min(w, h) * 0.04);
      var step = g.lineWidth * 2.6;
      var shift = (time * 18) % step;
      for (var d = -h; d < w + h; d += step) {
        g.beginPath();
        g.moveTo(d + shift, 0);
        g.lineTo(d - h * 0.45 + shift, h);
        g.stroke();
      }
      g.restore();

      // Layout metrics
      var marginX = w * 0.05;
      var topPad = h * (portrait ? 0.07 : 0.08);
      var tickerH = Math.max(26, h * 0.052);
      var lowerH = Math.max(54, h * (portrait ? 0.105 : 0.125));
      var stageBottom = h - tickerH - lowerH - h * 0.035;
      var stageH = stageBottom - topPad;
      var stageW = w - marginX * 2;

      // Split-screen transition: 0.0-1.4 single anchor -> 1.4-2.4 split in -> 2.4-5.0 dual live -> 5.0-5.7 restore
      var split = 0;
      if (time >= 1.4 && time < 2.4) {
        split = easeInOutCubic((time - 1.4) / 1.0);
      } else if (time >= 2.4 && time < 5.0) {
        split = 1;
      } else if (time >= 5.0 && time < 5.7) {
        split = 1 - easeInOutCubic((time - 5.0) / 0.7);
      }

      if (!portrait) {
        var gap = stageW * 0.025 * split;
        var mainW = stageW * (1 - 0.48 * split);
        var fieldW = stageW * 0.455;
        drawStudioFrame(g, marginX, topPad, mainW, stageH, "演播室 · 主画面", false, time);
        if (split > 0.01) {
          var fieldX = w + 20 - (w + 20 - (marginX + mainW + gap)) * split;
          drawStudioFrame(g, fieldX, topPad, fieldW, stageH, "现场连线 · 东站", true, time);
        }
      } else {
        var vGap = stageH * 0.03 * split;
        var mainH = stageH * (1 - 0.49 * split);
        var fieldH = stageH * 0.46;
        drawStudioFrame(g, marginX, topPad, stageW, mainH, "演播室 · 主画面", false, time);
        if (split > 0.01) {
          var fieldY = stageBottom + 40 - (stageBottom + 40 - (topPad + mainH + vGap)) * split;
          drawStudioFrame(g, marginX, fieldY, stageW, fieldH, "现场连线 · 东站", true, time);
        }
      }

      // Top-right LIVE red badge
      var liveW = Math.max(76, w * (portrait ? 0.2 : 0.1));
      var liveH = Math.max(24, h * 0.042);
      var liveX = w - marginX - liveW;
      var liveY = topPad * 0.35;
      g.fillStyle = "#d91e2a";
      g.fillRect(liveX, liveY, liveW, liveH);
      g.fillStyle = "#ffffff";
      g.font = "700 " + Math.round(liveH * 0.55) + "px sans-serif";
      g.textBaseline = "middle";
      g.fillText("LIVE 08:30", liveX + liveH * 0.42, liveY + liveH * 0.52);

      // 2. Bottom full-width white lower-third bar + red slanted corner badge
      var barIn = easeOutCubic(time / 0.55);
      var barY = h - tickerH - lowerH + (1 - barIn) * lowerH;
      var badgeW = Math.max(92, w * (portrait ? 0.24 : 0.145));

      // White full-width bar
      g.fillStyle = "#f5f7fb";
      g.fillRect(0, barY, w, lowerH);

      // Thin blue top accent rule
      g.fillStyle = "#1d63dc";
      g.fillRect(0, barY, w, Math.max(3, lowerH * 0.06));

      // Red slanted tag on left
      g.fillStyle = "#d91e2a";
      g.beginPath();
      g.moveTo(0, barY);
      g.lineTo(badgeW + lowerH * 0.28, barY);
      g.lineTo(badgeW, barY + lowerH);
      g.lineTo(0, barY + lowerH);
      g.closePath();
      g.fill();

      g.fillStyle = "#ffffff";
      g.font = "700 " + Math.round(lowerH * 0.34) + "px sans-serif";
      g.textBaseline = "middle";
      g.fillText("即时连线", badgeW * 0.16, barY + lowerH * 0.52);

      // Headline & subline on white lower-third
      var textX = badgeW + lowerH * 0.46;
      var maxTextW = w - textX - marginX * 0.6;
      g.fillStyle = "#0d1b33";
      g.font = "700 " + Math.round(lowerH * (portrait ? 0.31 : 0.38)) + "px sans-serif";
      g.fillText(headline, textX, barY + lowerH * 0.38, maxTextW);

      g.fillStyle = "#4b5f7a";
      g.font = "500 " + Math.round(lowerH * (portrait ? 0.21 : 0.24)) + "px sans-serif";
      g.fillText("主窗左缩与现场连线同步播报 · 全程平稳运行", textX, barY + lowerH * 0.75, maxTextW);

      // 3. Bottom news ticker
      var tickerY = h - tickerH;
      g.fillStyle = "#081429";
      g.fillRect(0, tickerY, w, tickerH);
      g.fillStyle = "#d91e2a";
      g.fillRect(0, tickerY, Math.max(70, w * (portrait ? 0.19 : 0.095)), tickerH);

      g.fillStyle = "#ffffff";
      g.font = "700 " + Math.round(tickerH * 0.52) + "px sans-serif";
      g.fillText("快讯", Math.max(16, w * 0.025), tickerY + tickerH * 0.53);

      var tickerLeft = Math.max(78, w * (portrait ? 0.21 : 0.105));
      g.save();
      g.beginPath();
      g.rect(tickerLeft, tickerY, w - tickerLeft, tickerH);
      g.clip();
      var tickerStr = "早高峰行车间隔压缩至 3 分 30 秒   ·   全线 14 座换乘站启用无感检票   ·   市民可通过站台大屏查看实时车厢拥挤度   ·   ";
      g.font = "500 " + Math.round(tickerH * 0.5) + "px sans-serif";
      var tw = g.measureText(tickerStr).width;
      var offset = (time * 95) % tw;
      g.fillStyle = "#dbe7f8";
      g.fillText(tickerStr, tickerLeft - offset, tickerY + tickerH * 0.53);
      g.fillText(tickerStr, tickerLeft - offset + tw, tickerY + tickerH * 0.53);
      g.restore();
    }

    seek(0);
    return { seek: seek, resize: function () { seek(0); } };
  } });
})();
