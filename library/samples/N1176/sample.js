AVSLook.sample("N1176", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B0F17";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        // Subject walks from dark hallway into bright window zone (0.6..3.8s)
        const walk = seg(t, 0.5, 4.2, ease.sine);
        const envLight = 0.25 + 0.75 * seg(t, 1.0, 3.4, ease.io);

        // Uncorrected subject luma clips to 1.0; matched exposure compensates smoothly
        const rawLuma = clamp(0.45 + envLight * 0.72, 0, 1);
        const compGain = 1 - 0.44 * seg(t, 0.9, 3.5, ease.io);
        const fixedLuma = clamp(rawLuma * compGain, 0.46, 0.64);

        const panels = wide
          ? [
              { x: w * 0.05, y: h * 0.12, w: w * 0.43, h: h * 0.58, luma: rawLuma, title: "未调曝光：步入亮窗瞬间过曝死白", col: "#F43F5E" },
              { x: w * 0.52, y: h * 0.12, w: w * 0.43, h: h * 0.58, luma: fixedLuma, title: "镜内曝光过渡：2.4s 平滑补偿稳住肤色", col: "#34D399" }
            ]
          : [
              { x: w * 0.08, y: h * 0.08, w: w * 0.84, h: h * 0.30, luma: rawLuma, title: "未调曝光：步入亮窗瞬间过曝死白", col: "#F43F5E" },
              { x: w * 0.08, y: h * 0.42, w: w * 0.84, h: h * 0.30, luma: fixedLuma, title: "镜内曝光过渡：2.4s 平滑补偿稳住肤色", col: "#34D399" }
            ];

        const fs = Math.round(unit * 0.023);
        for (const p of panels) {
          g.save();
          g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, 12); g.clip();

          // Dark hallway left -> bright window right
          const bg = g.createLinearGradient(p.x, 0, p.x + p.w, 0);
          bg.addColorStop(0, "#1E293B");
          bg.addColorStop(0.55, "#475569");
          bg.addColorStop(1, "#FEF9C3");
          g.fillStyle = bg;
          g.fillRect(p.x, p.y, p.w, p.h);

          // Walking subject
          const sx = p.x + p.w * (0.18 + walk * 0.64);
          const sy = p.y + p.h * 0.66;
          const v = Math.round(p.luma * 255);
          g.fillStyle = `rgb(${v},${Math.round(v * 0.92)},${Math.round(v * 0.86)})`;
          g.beginPath(); g.arc(sx, sy - 42, 22, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.roundRect(sx - 24, sy - 16, 48, 66, 12); g.fill();

          // Global exposure wash if raw clips
          if (p.luma > 0.85) {
            g.fillStyle = `rgba(255,255,255,${(p.luma - 0.85) * 3.8})`;
            g.fillRect(p.x, p.y, p.w, p.h);
          }
          g.restore();

          g.strokeStyle = p.col;
          g.lineWidth = 2;
          g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, 12); g.stroke();

          g.fillStyle = p.col;
          g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
          g.fillText(`${p.title} (${Math.round(p.luma * 100)}%)`, p.x + 12, p.y + fs + 8);
        }

        // Luma scope graph at bottom
        const gx = w * 0.08, gy = h * 0.77, gw = w * 0.84, gh = h * 0.16;
        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.strokeRect(gx, gy, gw, gh);
        g.fillRect(gx, gy, gw, gh);

        for (const [isFixed, col] of [[false, "#F43F5E"], [true, "#34D399"]]) {
          g.strokeStyle = col;
          g.lineWidth = 2.5;
          g.beginPath();
          for (let i = 0; i <= 100; i++) {
            const tt = (i / 100) * 5.0;
            const el0 = 0.25 + 0.75 * seg(tt, 1.0, 3.4, ease.io);
            const r0 = clamp(0.45 + el0 * 0.72, 0, 1);
            const g0 = 1 - 0.44 * seg(tt, 0.9, 3.5, ease.io);
            const val = isFixed ? clamp(r0 * g0, 0.46, 0.64) : r0;
            const x = gx + (i / 100) * gw;
            const y = gy + gh - val * (gh - 12) - 6;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
        const curX = gx + (t / 5.0) * gw;
        g.strokeStyle = "#FFFFFF";
        g.beginPath(); g.moveTo(curX, gy); g.lineTo(curX, gy + gh); g.stroke();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", transitionSec: 2.4 };
      }
    };
  }
});
