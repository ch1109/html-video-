AVSLook.sample("N1099", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      // Lower-third chart/nameplate enters during 0.25..0.72 -> subtitle relocates cleanly to top safe zone
      const l3In = AVSLook.ease.out(AVSLook.seg(p, 0.22, 0.36)) * (1 - AVSLook.ease.in(AVSLook.seg(p, 0.74, 0.86)));
      const topMode = l3In > 0.25;

      ctx.fillStyle = "#141A26";
      ctx.fillRect(0, 0, w, h);

      // Simulated studio backdrop
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.strokeRect(w * 0.08, h * 0.08, w * 0.84, h * 0.84);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      // Lower-third guest graphic / chart occupying bottom area
      if (l3In > 0.01) {
        const l3H = Math.round(h * 0.16);
        const l3W = Math.round(w * (wide ? 0.56 : 0.82));
        const l3X = Math.round(w * 0.08) - (1 - l3In) * 60;
        const l3Y = Math.round(h * 0.74);
        ctx.save();
        ctx.globalAlpha = l3In;
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(l3X, l3Y, l3W, l3H);
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(l3X, l3Y, 6, l3H);
        ctx.fillStyle = "#F8FAFC";
        ctx.font = `800 ${Math.round(fs * 1.15)}px "PingFang SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("林致远 · 音频工程总监（固有底部人名条）", l3X + 20, l3Y + l3H * 0.38);
        ctx.fillStyle = "#94A3B8";
        ctx.font = `600 ${Math.round(fs * 0.82)}px monospace`;
        ctx.fillText("BOTTOM OCCUPIED -> SUBTITLE RELOCATED TO TOP SAFE ZONE", l3X + 20, l3Y + l3H * 0.72);
        ctx.restore();
      }

      // Speaker-tagged dual-line dialogue subtitle
      const subFs = Math.max(14, Math.round(Math.min(w, h) * (wide ? 0.036 : 0.028)));
      const subY = topMode ? Math.round(h * 0.14) : Math.round(h * 0.76);
      const boxW = Math.round(w * (wide ? 0.66 : 0.84));
      const boxH = Math.round(subFs * 3.1);
      const bx = (w - boxW) / 2;

      ctx.fillStyle = "rgba(10,14,22,0.82)";
      ctx.beginPath();
      ctx.roundRect(bx, subY, boxW, boxH, 8);
      ctx.fill();
      ctx.strokeStyle = topMode ? "#22C55E" : "#38BDF8";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${subFs}px "PingFang SC", sans-serif`;
      // Speaker A
      ctx.fillStyle = "#38BDF8";
      ctx.fillText("- [主持]", bx + 18, subY + boxH * 0.32);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("底部人名条出现时字幕怎么防叠字？", bx + 18 + Math.round(subFs * 4.2), subY + boxH * 0.32);

      // Speaker B
      ctx.fillStyle = "#FACC15";
      ctx.fillText("- [嘉宾]", bx + 18, subY + boxH * 0.70);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText("自动换位至安全顶区，前缀清晰分人。", bx + 18 + Math.round(subFs * 4.2), subY + boxH * 0.70);
    }

    draw(0);
    return { seek: draw };
  }
});
