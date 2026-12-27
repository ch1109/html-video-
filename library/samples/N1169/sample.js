AVSLook.sample("N1169", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Asymmetric blink pulse: fast close (0.06s), slower open (0.14s)
    function blinkPulse(t, t0, depth = 1.0, hold = 0.02) {
      if (t < t0 || t > t0 + 0.06 + hold + 0.14) return 0;
      if (t < t0 + 0.06) return depth * ease.in((t - t0) / 0.06);
      if (t < t0 + 0.06 + hold) return depth;
      return depth * (1 - ease.out((t - t0 - 0.06 - hold) / 0.14));
    }

    function evalFace(t) {
      // 1) Turn-glance single blink at 0.95s
      // 2) Hesitation double blink at 2.35s & 2.62s
      // 3) Thoughtful half-lid hold at 3.55..4.25s
      const b1 = blinkPulse(t, 0.95, 1.0, 0.02);
      const b2 = Math.max(blinkPulse(t, 2.35, 1.0, 0.02), blinkPulse(t, 2.62, 1.0, 0.02));
      const half = seg(t, 3.50, 3.72, ease.io) * (1 - seg(t, 4.18, 4.45, ease.out)) * 0.56;
      const close = clamp(Math.max(b1, b2, half), 0, 1);

      const lookX = t < 1.0 ? 0 : t < 2.5 ? 1 : t < 3.6 ? -0.8 : 0;
      const browLift = b2 > 0.1 ? -0.35 : half > 0.1 ? -0.45 : 0.1;
      const label = t < 1.5 ? "转视线遮掩单眨（快闭慢开）" : t < 3.1 ? "思索转折 · 犹豫双连眨" : t < 4.5 ? "半垂眼皮 · 思考顿拍" : "回望定神";
      return { close, lookX, browLift, label };
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0F1522";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const st = evalFace(t);
        const cx = w * 0.5;
        const cy = wide ? h * 0.42 : h * 0.38;
        const eyeGap = unit * 0.16;
        const eyeW = unit * 0.105;
        const eyeH = unit * 0.072;

        // Soft face oval
        g.fillStyle = "#1E293B";
        g.beginPath();
        g.ellipse(cx, cy + unit * 0.04, unit * 0.30, unit * 0.28, 0, 0, Math.PI * 2);
        g.fill();

        for (const dir of [-1, 1]) {
          const ex = cx + dir * eyeGap;
          const openH = Math.max(2, eyeH * (1 - st.close));

          // Eyebrow
          g.strokeStyle = "#CBD5E1";
          g.lineWidth = Math.max(5, unit * 0.012);
          g.lineCap = "round";
          const by = cy - eyeH * 1.45 - st.browLift * 14;
          g.beginPath();
          g.moveTo(ex - eyeW * 0.72, by + (dir < 0 ? 4 : -2));
          g.quadraticCurveTo(ex, by - 10, ex + eyeW * 0.72, by + (dir > 0 ? 4 : -2));
          g.stroke();

          // Sclera & iris clipped by eyelid opening
          g.save();
          g.beginPath();
          g.ellipse(ex, cy, eyeW, openH, 0, 0, Math.PI * 2);
          g.fillStyle = "#F8FAFC";
          g.fill();
          g.clip();

          const px = ex + st.lookX * eyeW * 0.32;
          g.fillStyle = "#38BDF8";
          g.beginPath(); g.arc(px, cy, eyeH * 0.62, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#0F172A";
          g.beginPath(); g.arc(px, cy, eyeH * 0.32, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#FFFFFF";
          g.beginPath(); g.arc(px - 6, cy - 6, 4.5, 0, Math.PI * 2); g.fill();
          g.restore();

          // Upper lash line
          g.strokeStyle = "#F8FAFC";
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(ex, cy, eyeW, openH, 0, Math.PI, Math.PI * 2);
          g.stroke();
        }

        // Blink openness curve at bottom
        const gx = w * 0.12, gy = h * 0.74, gw = w * 0.76, gh = h * 0.14;
        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 1.5;
        g.strokeRect(gx, gy, gw, gh);
        g.fillRect(gx, gy, gw, gh);

        g.strokeStyle = "#38BDF8";
        g.lineWidth = 2.5;
        g.beginPath();
        for (let i = 0; i <= 160; i++) {
          const u = i / 160;
          const c = evalFace(u * 5.0).close;
          const x = gx + u * gw;
          const y = gy + 10 + c * (gh - 20);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();

        const hx = gx + (t / 5.0) * gw;
        g.strokeStyle = "#FBBF24";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(hx, gy); g.lineTo(hx, gy + gh); g.stroke();

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        g.fillText(`眨眼情绪顿拍 · ${st.label}`, w * 0.5, h * 0.10);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", blinkEvents: 3 };
      }
    };
  }
});
