/* S072 PPT 发布 — 严格离线确定性 Canvas 2D 样片（支持 16:9 与 9:16） */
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

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  AVSLook.sample("S072", { duration: 6, create: function (ctx) {
    var root = ctx.root || ctx.el || ctx.stage || ctx;
    var canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    root.innerHTML = "";
    root.appendChild(canvas);
    var g = canvas.getContext("2d");

    var duration = 6.0;
    var accent = (ctx.params && ctx.params.brandColor) || "#2563eb";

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

    function drawSlideShell(x, y, sw, sh, pageNo, tag) {
      g.save();
      g.shadowColor = "rgba(15, 23, 42, 0.12)";
      g.shadowBlur = 24;
      g.shadowOffsetY = 10;
      g.fillStyle = "#ffffff";
      roundRect(g, x, y, sw, sh, 12);
      g.fill();
      g.restore();

      // Left blue brand spine
      var spineW = Math.max(8, sw * 0.018);
      g.save();
      roundRect(g, x, y, sw, sh, 12);
      g.clip();
      g.fillStyle = accent;
      g.fillRect(x, y, spineW, sh);

      // Header eyebrow & page number
      var padX = spineW + sw * 0.055;
      var padY = sh * 0.11;
      g.fillStyle = "#64748b";
      g.font = "600 " + Math.round(Math.min(sw, sh) * 0.038) + "px sans-serif";
      g.textBaseline = "middle";
      g.fillText(tag, padX, y + padY);

      g.textAlign = "right";
      g.fillText("0" + pageNo + " / 03", x + sw - sw * 0.055, y + padY);
      g.textAlign = "left";
      g.restore();
    }

    function drawSlide1(x, y, sw, sh, localT) {
      drawSlideShell(x, y, sw, sh, 1, "PRODUCT RELEASE · Q4");
      var padX = sw * 0.075;
      var reveal = easeOutCubic(localT / 0.65);

      g.save();
      roundRect(g, x, y, sw, sh, 12);
      g.clip();
      g.globalAlpha = reveal;
      g.fillStyle = "#0f172a";
      g.font = "700 " + Math.round(Math.min(sw, sh) * 0.105) + "px sans-serif";
      g.textBaseline = "middle";
      g.fillText("新一代工作流引擎", x + padX, y + sh * 0.43 + (1 - reveal) * 18);

      g.fillStyle = "#475569";
      g.font = "400 " + Math.round(Math.min(sw, sh) * 0.048) + "px sans-serif";
      g.fillText("更短路径 · 更稳同步 · 单页聚焦一个核心结论", x + padX, y + sh * 0.59 + (1 - reveal) * 14);

      g.fillStyle = accent;
      g.fillRect(x + padX, y + sh * 0.72, sw * 0.18 * reveal, Math.max(4, sh * 0.012));
      g.restore();
    }

    function drawSlide2(x, y, sw, sh, localT) {
      drawSlideShell(x, y, sw, sh, 2, "CORE ARCHITECTURE · 焦点卡片");
      var padX = sw * 0.075;
      var innerW = sw - padX * 1.65;
      var focus = easeOutCubic((localT - 0.35) / 0.7);
      var cardGap = innerW * 0.04;
      var cardW = (innerW - cardGap * 2) / 3;
      var cardH = sh * 0.44;
      var baseY = y + sh * 0.34;
      var titles = ["输入整理", "自动校对", "一键成片"];
      var nums = ["1.2s", "99.4%", "3.0x"];

      g.save();
      roundRect(g, x, y, sw, sh, 12);
      g.clip();
      g.fillStyle = "#0f172a";
      g.font = "700 " + Math.round(Math.min(sw, sh) * 0.062) + "px sans-serif";
      g.fillText("三步完成全流程交付", x + padX, y + sh * 0.23);

      for (var i = 0; i < 3; i++) {
        var isCenter = i === 1;
        var sc = isCenter ? 1 + 0.11 * focus : 1 - 0.03 * focus;
        var cx = x + padX + i * (cardW + cardGap) + cardW * 0.5;
        var cy = baseY + cardH * 0.5;

        g.save();
        g.translate(cx, cy);
        g.scale(sc, sc);
        g.fillStyle = isCenter ? "#eff6ff" : "#f8fafc";
        roundRect(g, -cardW * 0.5, -cardH * 0.5, cardW, cardH, 10);
        g.fill();
        g.strokeStyle = isCenter ? accent : "#e2e8f0";
        g.lineWidth = isCenter ? 2.5 : 1.5;
        g.stroke();

        g.fillStyle = isCenter ? accent : "#64748b";
        g.font = "700 " + Math.round(Math.min(cardW, cardH) * 0.26) + "px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(nums[i], 0, -cardH * 0.1);

        g.fillStyle = "#0f172a";
        g.font = "600 " + Math.round(Math.min(cardW, cardH) * 0.14) + "px sans-serif";
        g.fillText(titles[i], 0, cardH * 0.2);
        g.restore();
      }
      g.restore();
    }

    function drawSlide3(x, y, sw, sh, localT) {
      drawSlideShell(x, y, sw, sh, 3, "BENCHMARK · 实测增长");
      var padX = sw * 0.075;
      var grow = easeOutCubic((localT - 0.25) / 0.95);
      var vals = [0.34, 0.52, 0.68, 0.94];
      var labels = ["Q1", "Q2", "Q3", "Q4"];
      var chartX = x + padX;
      var chartY = y + sh * 0.30;
      var chartW = sw - padX * 1.75;
      var chartH = sh * 0.50;

      g.save();
      roundRect(g, x, y, sw, sh, 12);
      g.clip();
      g.fillStyle = "#0f172a";
      g.font = "700 " + Math.round(Math.min(sw, sh) * 0.062) + "px sans-serif";
      g.fillText("单季交付效率持续抬升", x + padX, y + sh * 0.22);

      // Baseline
      g.strokeStyle = "#cbd5e1";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(chartX, chartY + chartH);
      g.lineTo(chartX + chartW, chartY + chartH);
      g.stroke();

      var barGap = chartW * 0.08;
      var barW = (chartW - barGap * 5) / 4;
      for (var i = 0; i < 4; i++) {
        var bh = chartH * vals[i] * grow;
        var bx = chartX + barGap + i * (barW + barGap);
        var by = chartY + chartH - bh;
        g.fillStyle = i === 3 ? accent : "#94a3b8";
        roundRect(g, bx, by, barW, Math.max(2, bh), 6);
        g.fill();

        g.fillStyle = "#475569";
        g.font = "600 " + Math.round(Math.min(sw, sh) * 0.036) + "px sans-serif";
        g.textAlign = "center";
        g.fillText(labels[i], bx + barW * 0.5, chartY + chartH + sh * 0.055);

        if (grow > 0.55) {
          g.fillStyle = i === 3 ? accent : "#334155";
          g.fillText(Math.round(vals[i] * 100) + "%", bx + barW * 0.5, by - sh * 0.035);
        }
      }
      g.restore();
    }

    function seek(t) {
      var sz = syncSize();
      var w = sz.w;
      var h = sz.h;
      var portrait = h > w;
      var time = ((t % duration) + duration) % duration;

      // Light gray presentation canvas
      g.fillStyle = "#e8edf3";
      g.fillRect(0, 0, w, h);

      var sw = portrait ? w * 0.88 : Math.min(w * 0.82, h * 1.42);
      var sh = portrait ? sw * 0.72 : sw * 0.5625;
      var baseX = (w - sw) * 0.5;
      var baseY = (h - sh) * 0.5;
      var slideStride = sw + w * 0.14;

      // Timeline:
      // 0.0-1.6 Slide 1 -> 1.6-2.2 push to Slide 2 -> 2.2-3.6 hold Slide 2 -> 3.6-4.2 push to Slide 3 -> 4.2-6.0 hold Slide 3
      var trackIndex = 0;
      if (time >= 1.6 && time < 2.2) {
        trackIndex = easeInOutCubic((time - 1.6) / 0.6);
      } else if (time >= 2.2 && time < 3.6) {
        trackIndex = 1;
      } else if (time >= 3.6 && time < 4.2) {
        trackIndex = 1 + easeInOutCubic((time - 3.6) / 0.6);
      } else if (time >= 4.2) {
        trackIndex = 2;
      }

      var offsetX = -trackIndex * slideStride;
      drawSlide1(baseX + offsetX, baseY, sw, sh, time);
      drawSlide2(baseX + offsetX + slideStride, baseY, sw, sh, Math.max(0, time - 1.8));
      drawSlide3(baseX + offsetX + slideStride * 2, baseY, sw, sh, Math.max(0, time - 3.8));

      // Bottom subtle slide indicator dots
      var dotY = baseY + sh + Math.min(28, (h - baseY - sh) * 0.5);
      for (var d = 0; d < 3; d++) {
        var active = Math.abs(trackIndex - d) < 0.5;
        g.fillStyle = active ? accent : "#cbd5e1";
        g.beginPath();
        g.arc(w * 0.5 + (d - 1) * 18, dotY, active ? 4.5 : 3, 0, Math.PI * 2);
        g.fill();
      }
    }

    seek(0);
    return { seek: seek, resize: function () { seek(0); } };
  } });
})();
