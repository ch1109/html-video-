AVSLook.sample("N1058", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const reveal = AVSLook.ease.out(AVSLook.seg(p, 0, 0.3));
      const stampDrop = AVSLook.ease.back(AVSLook.seg(p, 0.42, 0.68));

      ctx.fillStyle = "#2A2520";
      ctx.fillRect(0, 0, w, h);

      // Ticket dimensions
      const tw = Math.round(w * (wide ? 0.84 : 0.90));
      const th = Math.round(h * (wide ? 0.74 : 0.66));
      const tx = Math.round((w - tw) / 2);
      const ty = Math.round((h - th) / 2);

      // Paper stock
      ctx.fillStyle = "#F4ECD8";
      ctx.fillRect(tx, ty, tw, th);

      // Outer double hairline border
      ctx.strokeStyle = "#231F1A";
      ctx.lineWidth = 2;
      ctx.strokeRect(tx + 10, ty + 10, tw - 20, th - 20);
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 15, ty + 15, tw - 30, th - 30);

      // Perforation tear line separating main voucher & stub
      const stubX = tx + Math.round(tw * 0.72);
      ctx.save();
      ctx.strokeStyle = "#5C5346";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(stubX, ty + 10);
      ctx.lineTo(stubX, ty + th - 10);
      ctx.stroke();
      ctx.restore();

      // Semicircle punch cutouts on perforation
      ctx.fillStyle = "#2A2520";
      [ty, ty + th].forEach((cy) => {
        ctx.beginPath();
        ctx.arc(stubX, cy, 10, 0, Math.PI * 2);
        ctx.fill();
      });

      const innerX = tx + 26;
      const mainW = stubX - innerX - 16;
      const fs = Math.max(11, Math.round(Math.min(tw, th) * 0.04));

      // Header band
      ctx.fillStyle = "#231F1A";
      ctx.font = `800 ${Math.round(fs * 1.45)}px Georgia, serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("CENTRAL RAILWAY EXPRESS", innerX, ty + 26);

      ctx.font = `700 ${Math.round(fs * 0.85)}px "SF Mono", Menlo, monospace`;
      ctx.fillStyle = "#5C5346";
      ctx.fillText("FIRST CLASS PASSENGER VOUCHER · 复古车票凭证", innerX, ty + 26 + fs * 1.7);

      // Horizontal table rules
      const r1 = ty + Math.round(th * 0.28);
      const r2 = ty + Math.round(th * 0.54);
      const r3 = ty + Math.round(th * 0.78);
      ctx.strokeStyle = "#231F1A";
      ctx.lineWidth = 1;
      [r1, r2, r3].forEach((ry) => {
        ctx.beginPath();
        ctx.moveTo(innerX, ry);
        ctx.lineTo(innerX + mainW, ry);
        ctx.stroke();
      });

      // Vertical dividers in ledger
      const c1 = innerX + Math.round(mainW * 0.48);
      ctx.beginPath();
      ctx.moveTo(c1, r1);
      ctx.lineTo(c1, r3);
      ctx.stroke();

      // Structured cells
      ctx.save();
      ctx.globalAlpha = reveal;
      const cells = [
        [innerX + 8, r1 + 8, "DEPARTURE / 出发", "SHANGHAI NORTH"],
        [c1 + 8, r1 + 8, "DESTINATION / 抵达", "HANGZHOU WEST"],
        [innerX + 8, r2 + 8, "DATE & CAR / 日期车厢", "1968.10.24 · CAR 04"],
        [c1 + 8, r2 + 8, "FARE / 票价", "¥ 12.80 PAID"]
      ];
      cells.forEach(([cx, cy, k, v]) => {
        ctx.fillStyle = "#6B6052";
        ctx.font = `700 ${Math.max(9, Math.round(fs * 0.68))}px monospace`;
        ctx.fillText(k, cx, cy);
        ctx.fillStyle = "#1C1915";
        ctx.font = `800 ${Math.round(fs * 1.05)}px "SF Mono", Menlo, monospace`;
        ctx.fillText(v, cx, cy + Math.round(fs * 1.1));
      });

      // Serial number row
      ctx.fillStyle = "#B91C1C";
      ctx.font = `800 ${Math.round(fs * 1.25)}px "SF Mono", Menlo, monospace`;
      ctx.fillText("NO. 048291-A", innerX + 8, r3 + 12);
      ctx.restore();

      // Stub section on right
      const sx = stubX + 16;
      ctx.fillStyle = "#231F1A";
      ctx.font = `800 ${Math.round(fs * 0.9)}px monospace`;
      ctx.fillText("STUB / 副券", sx, ty + 28);
      ctx.fillStyle = "#B91C1C";
      ctx.font = `800 ${Math.round(fs * 1.05)}px monospace`;
      ctx.fillText("048291", sx, ty + 54);
      ctx.fillStyle = "#4A4238";
      ctx.font = `600 ${Math.max(9, Math.round(fs * 0.72))}px monospace`;
      ctx.fillText("SEAT: 14B", sx, r1 + 14);
      ctx.fillText("GATE: 03", sx, r1 + 36);
      ctx.fillText("KEEP FOR", sx, r2 + 14);
      ctx.fillText("INSPECTION", sx, r2 + 34);

      // Animated red ink stamp impression
      if (stampDrop > 0.01) {
        ctx.save();
        const stX = c1 + Math.round(mainW * 0.28);
        const stY = r3 - Math.round((r3 - r2) * 0.2);
        const sc = 1.6 - 0.6 * stampDrop;
        ctx.translate(stX, stY);
        ctx.rotate(-0.18);
        ctx.scale(sc, sc);
        ctx.globalAlpha = Math.min(0.88, stampDrop);
        ctx.strokeStyle = "#B91C1C";
        ctx.lineWidth = 3;
        ctx.strokeRect(-56, -22, 112, 44);
        ctx.lineWidth = 1;
        ctx.strokeRect(-51, -17, 102, 34);
        ctx.fillStyle = "#B91C1C";
        ctx.font = `900 ${Math.round(fs * 1.0)}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("VALIDATED", 0, 0);
        ctx.restore();
      }
    }

    draw(0);
    return { seek: draw };
  }
});
