AVSLook.sample("N1128", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function evalBounce(tau) {
      // Single 2.2s cycle: 0..0.42 drop, 0.42..0.54 squash impact, 0.54..1.05 bounce1, 1.05..1.14 squash2, 1.14..1.52 bounce2, 1.52..2.2 settle
      const t = tau % 2.5;
      let yNorm = 0; // 0 = ground, 1 = top
      let sx = 1, sy = 1;
      let phase = "静止停稳";
      if (t < 0.42) {
        const u = t / 0.42;
        yNorm = 1 - u * u;
        const stretch = 0.16 * u;
        sy = 1 + stretch;
        sx = 1 / sy;
        phase = "高速拉长下落";
      } else if (t < 0.56) {
        const u = (t - 0.42) / 0.14;
        const s = Math.sin(u * Math.PI);
        yNorm = 0;
        sy = 1 - 0.24 * s;
        sx = 1 / sy;
        phase = "触底压扁 · 面积守恒";
      } else if (t < 1.12) {
        const u = (t - 0.56) / 0.56;
        yNorm = 0.46 * 4 * u * (1 - u);
        const v = Math.abs(1 - 2 * u);
        sy = 1 + 0.10 * v;
        sx = 1 / sy;
        phase = "一次越位弹起";
      } else if (t < 1.24) {
        const u = (t - 1.12) / 0.12;
        const s = Math.sin(u * Math.PI);
        yNorm = 0;
        sy = 1 - 0.12 * s;
        sx = 1 / sy;
        phase = "二次轻压";
      } else if (t < 1.62) {
        const u = (t - 1.24) / 0.38;
        yNorm = 0.16 * 4 * u * (1 - u);
        const v = Math.abs(1 - 2 * u);
        sy = 1 + 0.05 * v;
        sx = 1 / sy;
        phase = "二次衰减回弹";
      } else if (t < 1.98) {
        const u = (t - 1.62) / 0.36;
        const osc = Math.exp(-5.5 * u) * Math.sin(u * Math.PI * 2.5);
        yNorm = 0;
        sy = 1 - 0.06 * osc;
        sx = 1 / sy;
        phase = "微振收敛";
      } else {
        yNorm = 0;
        sx = 1;
        sy = 1;
        phase = "静止归圆";
      }
      return { yNorm, sx, sy, phase, t };
    }

    return {
      duration: 5.0,
      seek(t) {
        const unit = Math.min(w, h);
        g.fillStyle = "#0F131A";
        g.fillRect(0, 0, w, h);

        // Subtle grid
        g.strokeStyle = "rgba(255,255,255,0.05)";
        g.lineWidth = 1;
        const step = Math.round(unit * 0.06);
        for (let x = step; x < w; x += step) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        for (let y = step; y < h; y += step) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        }

        const st = evalBounce(t);
        const cx = wide ? w * 0.36 : w * 0.5;
        const groundY = wide ? h * 0.78 : h * 0.56;
        const dropH = wide ? h * 0.48 : h * 0.30;
        const baseR = unit * (wide ? 0.125 : 0.14);

        // Drop guide line
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(148,163,184,0.28)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(cx, groundY - dropH - baseR);
        g.lineTo(cx, groundY);
        g.stroke();
        g.restore();

        // Ground line
        g.strokeStyle = "#38BDF8";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(cx - baseR * 2.2, groundY);
        g.lineTo(cx + baseR * 2.2, groundY);
        g.stroke();

        // Contact shadow
        const shadowScale = clamp(1 - st.yNorm * 0.55, 0.35, 1.18) * st.sx;
        g.fillStyle = "rgba(56,189,248,0.22)";
        g.beginPath();
        g.ellipse(cx, groundY + 4, baseR * 0.92 * shadowScale, Math.max(4, baseR * 0.11 * (1 - st.yNorm * 0.5)), 0, 0, Math.PI * 2);
        g.fill();

        // Ghost reference outline at rest
        g.save();
        g.setLineDash([4, 5]);
        g.strokeStyle = "rgba(255,255,255,0.16)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(cx - baseR, groundY - baseR * 2, baseR * 2, baseR * 2, baseR * 0.36);
        g.stroke();
        g.restore();

        // Main squash-and-stretch body anchored at bottom center
        const bw = baseR * 2 * st.sx;
        const bh = baseR * 2 * st.sy;
        const by = groundY - st.yNorm * dropH;

        const grad = g.createLinearGradient(cx - bw / 2, by - bh, cx + bw / 2, by);
        grad.addColorStop(0, "#F97316");
        grad.addColorStop(1, "#FB7185");
        g.fillStyle = grad;
        g.beginPath();
        g.roundRect(cx - bw / 2, by - bh, bw, bh, Math.min(bw, bh) * 0.28);
        g.fill();

        // Inner highlight & axis cross
        g.strokeStyle = "rgba(255,255,255,0.55)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx - bw * 0.24, by - bh * 0.5);
        g.lineTo(cx + bw * 0.24, by - bh * 0.5);
        g.moveTo(cx, by - bh * 0.74);
        g.lineTo(cx, by - bh * 0.26);
        g.stroke();

        // Telemetry panel (right on wide, bottom on tall)
        const px = wide ? w * 0.60 : w * 0.08;
        const py = wide ? h * 0.18 : h * 0.65;
        const pw = wide ? w * 0.34 : w * 0.84;
        const ph = wide ? h * 0.60 : h * 0.27;

        g.fillStyle = "rgba(255,255,255,0.04)";
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(px, py, pw, ph, 14);
        g.fill();
        g.stroke();

        const fs = Math.round(unit * 0.028);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText(`阶段：${st.phase}`, px + 20, py + fs + 16);

        g.fillStyle = "#94A3B8";
        g.font = `500 ${Math.round(fs * 0.82)}px monospace`;
        g.fillText(`SX ${(st.sx * 100).toFixed(0)}%   SY ${(st.sy * 100).toFixed(0)}%   AREA ${(st.sx * st.sy * 100).toFixed(0)}%`, px + 20, py + fs * 2.25 + 16);

        // Scale curves (SY orange, SX cyan)
        const gx = px + 20, gy = py + fs * 3.1 + 16, gw = pw - 40, gh = ph - (fs * 3.1 + 36);
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(gx, gy + gh * 0.5);
        g.lineTo(gx + gw, gy + gh * 0.5);
        g.stroke();

        const samplesN = 90;
        for (const [key, color] of [["sy", "#FB923C"], ["sx", "#38BDF8"]]) {
          g.strokeStyle = color;
          g.lineWidth = 2.4;
          g.beginPath();
          for (let i = 0; i <= samplesN; i++) {
            const u = i / samplesN;
            const s0 = evalBounce(u * 2.5);
            const x = gx + u * gw;
            const y = gy + gh * 0.5 - (s0[key] - 1) * gh * 1.45;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
        // Playhead
        const curX = gx + (st.t / 2.5) * gw;
        g.strokeStyle = "#FFFFFF";
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(curX, gy);
        g.lineTo(curX, gy + gh);
        g.stroke();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", areaConserved: true };
      }
    };
  }
});
