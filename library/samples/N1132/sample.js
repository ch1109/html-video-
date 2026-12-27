AVSLook.sample("N1132", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function rubberBand(d, c) {
      return (d * c) / (d + c);
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0E1117";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cyc = t % 2.5;
        let pullRaw = 0;
        let status = "边界静止";
        if (cyc < 1.35) {
          const u = ease.sine(cyc / 1.35);
          pullRaw = u * 1.0;
          status = "越界拉扯 · 阻力递增";
        } else if (cyc < 1.60) {
          pullRaw = 1.0;
          status = "最大拉出保持";
        } else if (cyc < 2.05) {
          const u = (cyc - 1.60) / 0.45;
          const damp = Math.exp(-7.5 * u) * Math.cos(u * Math.PI * 1.1);
          pullRaw = Math.max(0, damp);
          status = "松手阻尼回弹";
        } else {
          pullRaw = 0;
          status = "贴边停稳";
        }

        const cCoeff = 0.42;
        const disp = rubberBand(pullRaw, cCoeff); // max ~0.296

        // Phone-like list container
        const boxW = wide ? w * 0.34 : w * 0.78;
        const boxH = wide ? h * 0.74 : h * 0.50;
        const boxX = wide ? w * 0.12 : (w - boxW) * 0.5;
        const boxY = wide ? h * 0.13 : h * 0.11;

        g.save();
        g.beginPath();
        g.roundRect(boxX, boxY, boxW, boxH, 20);
        g.fillStyle = "#1E293B";
        g.fill();
        g.clip();

        // Exposed overscroll cavity
        const maxShift = boxH * 0.24;
        const shiftY = (disp / 0.30) * maxShift;
        if (shiftY > 2) {
          g.fillStyle = "#0F172A";
          g.fillRect(boxX, boxY, boxW, shiftY + 8);
          g.strokeStyle = "rgba(56,189,248,0.45)";
          g.setLineDash([5, 5]);
          g.beginPath();
          g.moveTo(boxX + 16, boxY + shiftY * 0.5);
          g.lineTo(boxX + boxW - 16, boxY + shiftY * 0.5);
          g.stroke();
          g.setLineDash([]);
        }

        // Cards inside list with subtle stretch gap
        const cardPad = 14;
        const cardH = (boxH - cardPad * 5) / 4;
        const extraGap = shiftY * 0.08;
        for (let i = 0; i < 4; i++) {
          const cy = boxY + cardPad + shiftY + i * (cardH + cardPad + extraGap);
          g.fillStyle = i === 0 ? "#38BDF8" : "#334155";
          g.beginPath();
          g.roundRect(boxX + cardPad, cy, boxW - cardPad * 2, cardH, 12);
          g.fill();
          g.fillStyle = i === 0 ? "#0B1120" : "#CBD5E1";
          g.fillRect(boxX + cardPad + 16, cy + cardH * 0.34, (boxW - cardPad * 2) * 0.45, 8);
          g.fillStyle = i === 0 ? "rgba(11,17,32,0.5)" : "rgba(203,213,225,0.45)";
          g.fillRect(boxX + cardPad + 16, cy + cardH * 0.58, (boxW - cardPad * 2) * 0.72, 6);
        }

        // Finger indicator (raw pull vs actual card)
        if (cyc < 1.60) {
          const fy = boxY + 56 + pullRaw * (boxH * 0.42);
          g.fillStyle = "rgba(251,146,60,0.28)";
          g.beginPath(); g.arc(boxX + boxW * 0.5, fy, 20, 0, Math.PI * 2); g.fill();
          g.strokeStyle = "#FB923C";
          g.lineWidth = 2.5;
          g.stroke();
        }
        g.restore();

        // Outer border
        g.strokeStyle = "rgba(148,163,184,0.35)";
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(boxX, boxY, boxW, boxH, 20);
        g.stroke();

        // Mapping curve panel
        const px = wide ? w * 0.54 : w * 0.11;
        const py = wide ? h * 0.18 : h * 0.66;
        const pw = wide ? w * 0.36 : w * 0.78;
        const ph = wide ? h * 0.62 : h * 0.25;

        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.beginPath(); g.roundRect(px, py, pw, ph, 14); g.fill(); g.stroke();

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText(`状态：${status}`, px + 18, py + fs + 14);

        const gx = px + 22, gy = py + fs + 36, gw = pw - 44, gh = ph - fs - 58;
        // 1:1 dashed line
        g.save();
        g.setLineDash([5, 5]);
        g.strokeStyle = "rgba(148,163,184,0.38)";
        g.beginPath(); g.moveTo(gx, gy + gh); g.lineTo(gx + gw, gy); g.stroke();
        g.restore();

        // Rubber-band curve
        g.strokeStyle = "#38BDF8";
        g.lineWidth = 3;
        g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const rv = rubberBand(u, cCoeff);
          const x = gx + u * gw;
          const y = gy + gh - rv * gh;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();

        const dotX = gx + pullRaw * gw;
        const dotY = gy + gh - disp * gh;
        g.fillStyle = "#FB923C";
        g.beginPath(); g.arc(dotX, dotY, 7, 0, Math.PI * 2); g.fill();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", formula: "d*c/(d+c)" };
      }
    };
  }
});
