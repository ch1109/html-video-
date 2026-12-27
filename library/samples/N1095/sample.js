AVSLook.sample("N1095", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const fixAmt = AVSLook.ease.io(AVSLook.seg(p, 0.20, 0.56));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.07);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#475569";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("FRACTIONS & SUP/SUBSCRIPT · 精准缩比不撑裂行距", padX, Math.round(h * 0.065));

      // Three crisp specimens: Exponent (m²), Chemical (H₂O), Diagonal Fraction (¾)
      const cardY = Math.round(h * 0.19);
      const cardH = Math.round(h * 0.34);
      const gap = Math.round(w * 0.025);
      const cw = Math.round((w - padX * 2 - gap * 2) / 3);
      const bigFs = Math.round(Math.min(cw * 0.28, cardH * 0.42));
      const subFs = Math.round(bigFs * 0.58);

      const specs = [
        { label: "SUPERSCRIPT 上标", drawFn: (cx, cy) => {
          ctx.fillStyle = "#0F172A";
          ctx.font = `700 ${bigFs}px "Helvetica Neue", sans-serif`;
          ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
          ctx.fillText("128 m", cx + bigFs * 0.55, cy);
          ctx.fillStyle = "#2563EB";
          ctx.font = `700 ${subFs}px "Helvetica Neue", sans-serif`;
          ctx.textAlign = "left";
          ctx.fillText("2", cx + bigFs * 0.58, cy - bigFs * 0.36);
        }},
        { label: "SUBSCRIPT 下标", drawFn: (cx, cy) => {
          ctx.fillStyle = "#0F172A";
          ctx.font = `700 ${bigFs}px "Helvetica Neue", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
          ctx.fillText("H", cx - bigFs * 0.48, cy);
          ctx.fillText("O", cx + bigFs * 0.42, cy);
          ctx.fillStyle = "#0D9488";
          ctx.font = `700 ${subFs}px "Helvetica Neue", sans-serif`;
          ctx.fillText("2", cx - bigFs * 0.06, cy + bigFs * 0.16);
        }},
        { label: "DIAGONAL FRACTION", drawFn: (cx, cy) => {
          ctx.fillStyle = "#D97706";
          ctx.font = `800 ${subFs}px "Helvetica Neue", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
          ctx.fillText("3", cx - bigFs * 0.32, cy - bigFs * 0.28);
          ctx.fillText("4", cx + bigFs * 0.32, cy + bigFs * 0.04);
          ctx.strokeStyle = "#0F172A";
          ctx.lineWidth = Math.max(2.5, bigFs * 0.06);
          ctx.beginPath();
          ctx.moveTo(cx + bigFs * 0.16, cy - bigFs * 0.66);
          ctx.lineTo(cx - bigFs * 0.16, cy + bigFs * 0.06);
          ctx.stroke();
        }}
      ];

      specs.forEach((sp, i) => {
        const x = padX + i * (cw + gap);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(x, cardY, cw, cardH);
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, cardY, cw, cardH);
        ctx.fillStyle = "#64748B";
        ctx.font = `700 ${Math.max(9, Math.round(fs * 0.68))}px monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(sp.label, x + 12, cardY + 12);

        const baseY = cardY + cardH * 0.68;
        ctx.strokeStyle = "rgba(37,99,235,0.22)";
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x + 12, baseY); ctx.lineTo(x + cw - 12, baseY); ctx.stroke();
        ctx.setLineDash([]);
        sp.drawFn(x + cw / 2, baseY);
      });

      // Bottom paragraph demonstrating UNIFORM vs BROKEN line spacing
      const pY = Math.round(h * 0.60);
      const pH = Math.round(h * 0.28);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, pY, w - padX * 2, pH);
      ctx.strokeStyle = fixAmt > 0.5 ? "#15803D" : "#DC2626";
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, pY, w - padX * 2, pH);

      const pFs = Math.max(13, Math.round(Math.min(w, h) * 0.028));
      const baseGap = Math.round(pFs * 1.75);
      const brokenExtra = Math.round(pFs * 0.72 * (1 - fixAmt));
      const l1 = pY + Math.round(pH * 0.24);
      const l2 = l1 + baseGap + brokenExtra;
      const l3 = l2 + baseGap;

      ctx.fillStyle = "#1E293B";
      ctx.font = `500 ${pFs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("第一行常规正文排布基线稳定，上下行距保持严格等距。", padX + 18, l1);
      ctx.fillText("第二行内含上标 m² 与化学式 CO₂，设 line-height: 0 防撑裂。", padX + 18, l2);
      ctx.fillText("第三行紧接下方，全段行距绝不出现突兀白带。", padX + 18, l3);

      ctx.fillStyle = fixAmt > 0.5 ? "#15803D" : "#DC2626";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.textAlign = "right";
      ctx.fillText(fixAmt > 0.5 ? "LINE-HEIGHT LOCKED (EVEN)" : "UNCONTROLLED SUP GAP!", w - padX - 16, pY + pH - 14);
    }

    draw(0);
    return { seek: draw };
  }
});
