AVSLook.sample("N1152", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function synthEnv(t) {
      // 0..1.5 pure sine, 1.5..3.5 rich harmonics, 3.5..4.15 silence flatline, 4.15..5.0 chord
      if (t >= 3.55 && t <= 4.15) return { env: 0, harm: 0, ratioY: 1, label: "静音段 · 回归中轴" };
      if (t < 1.5) return { env: clamp(t / 0.25, 0, 1) * 0.85, harm: 0.05, ratioY: 2, label: "纯正弦低音 · 平滑波峰" };
      if (t < 3.55) {
        const fadeOut = clamp((3.55 - t) / 0.2, 0, 1);
        return { env: 0.88 * fadeOut, harm: 0.65, ratioY: 3, label: "叠加高次泛音 · 锯齿细节" };
      }
      const fadeIn = clamp((t - 4.15) / 0.2, 0, 1);
      return { env: 0.82 * fadeIn, harm: 0.35, ratioY: 4, label: "双声道和声 · 李萨如锁相" };
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#071014";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const st = synthEnv(t);

        const scopeX = wide ? w * 0.06 : w * 0.08;
        const scopeY = wide ? h * 0.16 : h * 0.12;
        const scopeW = wide ? w * 0.58 : w * 0.84;
        const scopeH = wide ? h * 0.68 : h * 0.42;

        const xyR = wide ? Math.min(w * 0.14, h * 0.30) : Math.min(w * 0.32, h * 0.17);
        const xyCx = wide ? w * 0.80 : w * 0.50;
        const xyCy = wide ? h * 0.50 : h * 0.76;

        // Scope screen box + graticule
        g.fillStyle = "#0A1A1F";
        g.strokeStyle = "rgba(52,211,153,0.32)";
        g.lineWidth = 2;
        g.beginPath(); g.roundRect(scopeX, scopeY, scopeW, scopeH, 14); g.fill(); g.stroke();

        g.strokeStyle = "rgba(52,211,153,0.12)";
        g.lineWidth = 1;
        for (let i = 1; i < 8; i++) {
          const gx = scopeX + (scopeW / 8) * i;
          g.beginPath(); g.moveTo(gx, scopeY); g.lineTo(gx, scopeY + scopeH); g.stroke();
        }
        for (let i = 1; i < 4; i++) {
          const gy = scopeY + (scopeH / 4) * i;
          g.beginPath(); g.moveTo(scopeX, gy); g.lineTo(scopeX + scopeW, gy); g.stroke();
        }

        // Zero-crossing locked time-domain waveform
        const midY = scopeY + scopeH * 0.5;
        const ampMax = scopeH * 0.38;
        const ptsN = 240;
        g.save();
        g.strokeStyle = "#34D399";
        g.lineWidth = 3;
        g.shadowColor = "#10B981";
        g.shadowBlur = 12;
        g.beginPath();
        for (let i = 0; i <= ptsN; i++) {
          const u = i / ptsN;
          const th = u * Math.PI * 6; // locked at zero crossing
          const mod = Math.sin(t * 2.4) * 0.4;
          const v = (
            Math.sin(th) +
            st.harm * 0.42 * Math.sin(th * 3 + t * 4.5) +
            st.harm * 0.22 * Math.sin(th * 5 - t * 6.0) +
            st.harm * 0.10 * Math.sin(th * 9 + mod)
          ) * st.env * 0.68;
          const x = scopeX + u * scopeW;
          const y = midY - clamp(v, -0.95, 0.95) * ampMax;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();

        // X-Y Lissajous scope
        g.fillStyle = "#0A1A1F";
        g.strokeStyle = "rgba(56,189,248,0.35)";
        g.lineWidth = 2;
        g.beginPath(); g.arc(xyCx, xyCy, xyR, 0, Math.PI * 2); g.fill(); g.stroke();

        g.save();
        g.strokeStyle = "#38BDF8";
        g.lineWidth = 2.4;
        g.shadowColor = "#38BDF8";
        g.shadowBlur = 10;
        g.beginPath();
        const lissN = 260;
        for (let i = 0; i <= lissN; i++) {
          const p = (i / lissN) * Math.PI * 2;
          const lx = Math.sin(p * 2 + t * 1.4) * st.env * xyR * 0.76;
          const ly = Math.sin(p * st.ratioY + t * 2.2) * st.env * xyR * 0.76;
          if (i === 0) g.moveTo(xyCx + lx, xyCy + ly);
          else g.lineTo(xyCx + lx, xyCy + ly);
        }
        g.stroke();
        g.restore();

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#A7F3D0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText(`时域示波（过零点锁相）· ${st.label}`, scopeX, scopeY - 14);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", samples: 240 };
      }
    };
  }
});
