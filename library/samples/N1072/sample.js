AVSLook.sample("N1072", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const brushProg = AVSLook.ease.out(AVSLook.seg(p, 0.05, 0.58));
      const subProg = AVSLook.ease.out(AVSLook.seg(p, 0.58, 0.85));

      // Ink-dark cinema backdrop
      ctx.fillStyle = "#101114";
      ctx.fillRect(0, 0, w, h);

      // Dry-brush flying white (feibai) speed sweep behind title
      ctx.save();
      ctx.globalAlpha = 0.22 * brushProg;
      const sweepW = w * 0.72 * brushProg;
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#E5E0D5" : "#8C857B";
        const bh = 2 + (i % 3) * 2.5;
        const by = h * 0.44 - 24 + i * 7;
        ctx.fillRect(w * 0.14 + i * 8, by, Math.max(0, sweepW - i * 24), bh);
      }
      ctx.restore();

      // Dynamic varied-scale expressive title glyphs (big-small rhythm)
      const calliFont = '"Xingkai SC", "STXingkai", "Kaiti SC", "STKaiti", serif';
      const baseSize = Math.round(Math.min(w, h) * (wide ? 0.23 : 0.19));
      const glyphs = [
        { ch: "山", sc: 1.18, dx: -1.55, dy: -0.06 },
        { ch: "海", sc: 0.86, dx: -0.45, dy: 0.10 },
        { ch: "行", sc: 1.06, dx: 0.52, dy: -0.04 },
        { ch: "记", sc: 0.92, dx: 1.52, dy: 0.08 }
      ];

      ctx.save();
      ctx.fillStyle = "#F4EFE6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      glyphs.forEach((g, idx) => {
        const gp = AVSLook.ease.out(AVSLook.seg(brushProg, idx * 0.18, idx * 0.18 + 0.45));
        if (gp <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = gp;
        const gx = w / 2 + g.dx * baseSize * 0.92;
        const gy = h * 0.45 + g.dy * baseSize;
        ctx.translate(gx, gy);
        ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.04);
        ctx.scale(0.88 + 0.12 * gp, 0.88 + 0.12 * gp);
        ctx.font = `700 ${Math.round(baseSize * g.sc)}px ${calliFont}`;
        ctx.fillText(g.ch, 0, 0);
        ctx.restore();
      });

      // Connecting brush hairline ligature (qiansi)
      if (brushProg > 0.45) {
        ctx.strokeStyle = "rgba(244,239,230,0.42)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w / 2 - baseSize * 1.1, h * 0.48);
        ctx.quadraticCurveTo(w / 2 - baseSize * 0.6, h * 0.55, w / 2 - baseSize * 0.2, h * 0.46);
        ctx.stroke();
      }
      ctx.restore();

      // Calm tracked sans-serif English subtitle contrast
      if (subProg > 0.01) {
        ctx.save();
        ctx.globalAlpha = subProg;
        const sfs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
        ctx.fillStyle = "#94A3B8";
        ctx.font = `600 ${sfs}px "Helvetica Neue", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText("C H R O N I C L E S   O F   M O U N T A I N S   &   S E A S", w / 2, h * 0.69);

        // Vermilion seal
        ctx.fillStyle = "#C82829";
        ctx.fillRect(w / 2 - 14, h * 0.78, 28, 28);
        ctx.fillStyle = "#F4EFE6";
        ctx.font = `700 13px ${calliFont}`;
        ctx.textBaseline = "middle";
        ctx.fillText("题", w / 2, h * 0.78 + 14);
        ctx.restore();
      }
    }

    draw(0);
    return { seek: draw };
  }
});
