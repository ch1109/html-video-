AVSLook.sample("N1085", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const protect = AVSLook.ease.io(AVSLook.seg(p, 0.25, 0.60));

      // Split harsh light-to-dark backdrop simulating bright sky & dark foreground
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#0F172A");
      grad.addColorStop(0.45, "#94A3B8");
      grad.addColorStop(0.55, "#FFFFFF");
      grad.addColorStop(1, "#F1F5F9");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const fs = Math.max(20, Math.round(Math.min(w, h) * (wide ? 0.072 : 0.056)));
      const text = "白字跨越亮暗交界依然清晰";

      // Top row: unprotected white text disappearing into white half
      const y1 = Math.round(h * 0.34);
      ctx.font = `800 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(text, w / 2, y1);

      ctx.fillStyle = "#DC2626";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.34))}px monospace`;
      ctx.fillText("UNPROTECTED · 右半侧融进亮底消失", w / 2, y1 - Math.round(fs * 0.92));

      // Bottom row: outer-stroke (drawn BEFORE fill) + tight soft drop shadow
      const y2 = Math.round(h * 0.66);
      ctx.save();
      ctx.font = `800 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (protect > 0.02) {
        ctx.shadowColor = `rgba(15,23,42,${0.65 * protect})`;
        ctx.shadowBlur = Math.round(8 * protect);
        ctx.shadowOffsetY = Math.round(2 * protect);
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, Math.round(fs * 0.11 * protect));
        ctx.strokeStyle = `rgba(15,23,42,${0.92 * protect})`;
        ctx.strokeText(text, w / 2, y2);
      }
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(text, w / 2, y2);
      ctx.restore();

      ctx.fillStyle = "#15803D";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.34))}px monospace`;
      ctx.fillText(`OUTER STROKE + TIGHT SHADOW · ${Math.round(protect * 100)}%`, w / 2, y2 + Math.round(fs * 0.92));
    }

    draw(0);
    return { seek: draw };
  }
});
