AVSLook.sample("N1209", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    return {
      seek(t) {
        const pad = Math.max(28, w * 0.06);
        const tw = w - pad * 2;
        const midX = pad + tw * 0.5;
        g.fillStyle = "#0b111c"; g.fillRect(0, 0, w, h);

        const topY = h * 0.28, botY = h * 0.72, ampH = h * 0.14;
        // Section dividers & titles
        g.fillStyle = "#f43f5e"; g.font = "bold 14px monospace";
        g.fillText("RAW HARD CUT (NO FADE) -> PHASE CLICK SPIKE AT 2.50s", pad, topY - ampH - 16);
        g.fillStyle = "#34d399";
        g.fillText("30ms MICRO-CROSSFADE -> SMOOTH ZERO-CLICK SPLICE", pad, botY - ampH - 16);

        // Top: Raw hard cut with abrupt vertical phase discontinuity at center!
        g.strokeStyle = "#f43f5e"; g.lineWidth = 2.5;
        g.beginPath();
        for (let i = 0; i <= 240; i++) {
          const u = i / 240;
          const x = pad + u * tw;
          const y = u < 0.5
            ? topY + Math.sin(u * 42) * ampH * 0.72
            : topY - Math.cos((u - 0.5) * 58) * ampH * 0.85;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
        // Click spike marker when playhead crosses 2.5s
        if (Math.abs(t - 2.5) < 0.25) {
          g.fillStyle = "rgba(244,63,94,0.35)";
          g.beginPath(); g.arc(midX, topY, 26, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#fda4af"; g.font = "bold 12px monospace";
          g.fillText("CLICK!", midX + 12, topY - 18);
        }

        // Bottom: 30ms Equal-Power Micro-Crossfade zone shaded around midX
        const fadeW = tw * 0.09;
        g.fillStyle = "rgba(52,211,153,0.16)";
        g.fillRect(midX - fadeW * 0.5, botY - ampH, fadeW, ampH * 2);
        // X-fade envelope lines
        g.strokeStyle = "rgba(52,211,153,0.5)"; g.lineWidth = 1.5; g.setLineDash([4, 4]);
        g.beginPath();
        g.moveTo(midX - fadeW * 0.5, botY - ampH); g.lineTo(midX + fadeW * 0.5, botY);
        g.moveTo(midX - fadeW * 0.5, botY); g.lineTo(midX + fadeW * 0.5, botY - ampH);
        g.stroke(); g.setLineDash([]);

        g.strokeStyle = "#34d399"; g.lineWidth = 2.5;
        g.beginPath();
        for (let i = 0; i <= 240; i++) {
          const u = i / 240;
          const x = pad + u * tw;
          const yA = Math.sin(u * 42) * ampH * 0.72;
          const yB = -Math.cos((u - 0.5) * 58) * ampH * 0.85;
          const blend = AVSLook.seg(u, 0.455, 0.545, AVSLook.ease.io);
          const y = botY + AVSLook.lerp(yA, yB, blend);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();

        // Center cut line & moving playhead
        g.strokeStyle = "rgba(248,250,252,0.28)"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(midX, 30); g.lineTo(midX, h - 30); g.stroke();
        const px = pad + (t / 5.0) * tw;
        g.strokeStyle = "#facc15"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(px, 24); g.lineTo(px, h - 24); g.stroke();
      }
    };
  }
});
