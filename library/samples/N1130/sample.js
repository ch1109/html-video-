AVSLook.sample("N1130", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-integrate 3 spring tracks with mid-flight interruption at t=2.4s
    const tracks = [
      { label: "欠阻尼轻弹 (k=260, c=12)", k: 260, c: 12, color: "#38BDF8" },
      { label: "标准越位停稳 (k=260, c=20)", k: 260, c: 20, color: "#34D399" },
      { label: "临界阻尼零越位 (k=260, c=32)", k: 260, c: 32, color: "#FBBF24" }
    ];
    const fps = 120;
    const steps = 600;
    const dt = 1 / fps;

    const histories = tracks.map((tr) => {
      let x = 0, v = 0;
      const arr = new Float32Array(steps + 1);
      for (let i = 0; i <= steps; i++) {
        const t = i * dt;
        const target = t < 0.3 ? 0 : t < 2.35 ? 1 : 0.18;
        arr[i] = x;
        const a = tr.k * (target - x) - tr.c * v;
        v += a * dt;
        x += v * dt;
      }
      return arr;
    });

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B1120";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const padX = w * 0.08;
        const topY = h * 0.14;
        const trackH = (h * 0.72) / 3;
        const startX = padX + (w - padX * 2) * 0.08;
        const endX = padX + (w - padX * 2) * 0.78;
        const span = endX - startX;
        const idx = clamp(Math.round(t * fps), 0, steps);
        const interrupted = t >= 2.35;

        const fs = Math.round(unit * 0.028);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText(interrupted ? "状态：2.35s 中途打断折返（继承当前速度）" : "状态：向右冲向目标线并弹簧停稳", padX, h * 0.08);

        // Target reference vertical lines
        const curTargetX = startX + (interrupted ? 0.18 : 1.0) * span;
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(248,250,252,0.28)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(curTargetX, topY - 12);
        g.lineTo(curTargetX, topY + trackH * 2.9);
        g.stroke();
        g.restore();

        tracks.forEach((tr, ti) => {
          const yMid = topY + ti * trackH + trackH * 0.48;
          const xVal = histories[ti][idx];
          const px = startX + xVal * span;

          // Rail
          g.strokeStyle = "rgba(148,163,184,0.2)";
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(startX, yMid);
          g.lineTo(endX + span * 0.14, yMid);
          g.stroke();

          // Label
          g.fillStyle = tr.color;
          g.font = `600 ${Math.round(fs * 0.85)}px "Noto Sans SC", sans-serif`;
          g.fillText(tr.label, startX, yMid - trackH * 0.28);

          // Rigid card (zero squash/stretch)
          const cw = unit * 0.10;
          const ch = unit * 0.068;
          g.fillStyle = tr.color;
          g.beginPath();
          g.roundRect(px - cw * 0.5, yMid - ch * 0.5, cw, ch, 10);
          g.fill();

          // Mini response curve on the right
          const cx0 = endX + span * 0.18;
          const cwPlot = w - padX - cx0;
          if (cwPlot > 80) {
            const cy0 = yMid - trackH * 0.24;
            const chPlot = trackH * 0.48;
            g.strokeStyle = "rgba(255,255,255,0.12)";
            g.lineWidth = 1;
            g.strokeRect(cx0, cy0, cwPlot, chPlot);
            g.strokeStyle = tr.color;
            g.lineWidth = 2;
            g.beginPath();
            for (let k = 0; k <= 80; k++) {
              const si = Math.round((k / 80) * steps);
              const vx = cx0 + (k / 80) * cwPlot;
              const vy = cy0 + chPlot - clamp(histories[ti][si], -0.1, 1.35) / 1.45 * chPlot;
              if (k === 0) g.moveTo(vx, vy); else g.lineTo(vx, vy);
            }
            g.stroke();
            const headX = cx0 + (idx / steps) * cwPlot;
            g.strokeStyle = "#FFFFFF";
            g.beginPath(); g.moveTo(headX, cy0); g.lineTo(headX, cy0 + chPlot); g.stroke();
          }
        });
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", tracks: 3 };
      }
    };
  }
});
