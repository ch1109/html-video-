AVSLook.sample("N1135", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const cols = 3, rows = 3, total = 9;
    const palette = ["#38BDF8", "#60A5FA", "#818CF8", "#34D399", "#2DD4BF", "#A78BFA", "#FBBF24", "#FB923C", "#F472B6"];

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0F1420";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const gridW = wide ? w * 0.50 : w * 0.82;
        const gridH = wide ? h * 0.68 : h * 0.48;
        const gx0 = wide ? w * 0.08 : (w - gridW) * 0.5;
        const gy0 = wide ? h * 0.16 : h * 0.12;
        const gap = Math.round(unit * 0.022);
        const cw = (gridW - gap * (cols - 1)) / cols;
        const ch = (gridH - gap * (rows - 1)) / rows;

        const stepDelay = 0.075;
        const itemDur = 0.48;

        for (let i = 0; i < total; i++) {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const dIn = 0.25 + (r + c * 0.85) * stepDelay;
          const dOut = 3.55 + (4 - (r + c)) * 0.06;
          const pIn = seg(t, dIn, dIn + itemDur, ease.out);
          const pOut = seg(t, dOut, dOut + 0.42, ease.in);
          const p = pIn * (1 - pOut);

          const x = gx0 + c * (cw + gap);
          const y = gy0 + r * (ch + gap) + (1 - p) * 34;
          const sc = 0.88 + 0.12 * p;

          g.save();
          g.globalAlpha = p;
          g.translate(x + cw * 0.5, y + ch * 0.5);
          g.scale(sc, sc);
          g.fillStyle = "#1E293B";
          g.strokeStyle = palette[i];
          g.lineWidth = 2.5;
          g.beginPath();
          g.roundRect(-cw * 0.5, -ch * 0.5, cw, ch, 12);
          g.fill();
          g.stroke();

          g.fillStyle = palette[i];
          g.font = `700 ${Math.round(unit * 0.032)}px monospace`;
          g.textAlign = "left";
          g.textBaseline = "top";
          g.fillText(`0${i + 1}`, -cw * 0.5 + 14, -ch * 0.5 + 12);

          g.fillStyle = "rgba(226,232,240,0.28)";
          g.fillRect(-cw * 0.5 + 14, ch * 0.12, cw * 0.62, 6);
          g.restore();
        }

        // Timeline stagger bars panel
        const tx = wide ? w * 0.64 : w * 0.09;
        const ty = wide ? h * 0.16 : h * 0.66;
        const tw = wide ? w * 0.28 : w * 0.82;
        const th = wide ? h * 0.68 : h * 0.25;

        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(tx, ty, tw, th, 14); g.fill(); g.stroke();

        const fs = Math.round(unit * 0.025);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText("错峰时序重叠（间隔 75ms）", tx + 16, ty + fs + 12);

        const barTop = ty + fs + 30;
        const barAreaH = th - fs - 46;
        const rowH = barAreaH / total;
        const winDur = 1.8;

        for (let i = 0; i < total; i++) {
          const r = Math.floor(i / cols), c = i % cols;
          const dIn = 0.25 + (r + c * 0.85) * stepDelay;
          const bx = tx + 16 + (dIn / winDur) * (tw - 32);
          const bw = (itemDur / winDur) * (tw - 32);
          const by = barTop + i * rowH + rowH * 0.22;
          g.fillStyle = palette[i];
          g.globalAlpha = t >= dIn && t <= dIn + itemDur ? 1 : 0.42;
          g.beginPath(); g.roundRect(bx, by, bw, Math.max(4, rowH * 0.56), 4); g.fill();
        }
        g.globalAlpha = 1;
        const playX = tx + 16 + Math.min(1, t / winDur) * (tw - 32);
        g.strokeStyle = "#FFFFFF";
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(playX, barTop); g.lineTo(playX, barTop + barAreaH); g.stroke();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", cards: total };
      }
    };
  }
});
