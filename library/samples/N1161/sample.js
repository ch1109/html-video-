AVSLook.sample("N1161", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function limb(hx, hy, l1, l2, a1, a2, col, lw) {
      const kx = hx + Math.cos(a1) * l1;
      const ky = hy + Math.sin(a1) * l1;
      const fx = kx + Math.cos(a1 + a2) * l2;
      const fy = ky + Math.sin(a1 + a2) * l2;
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
      return { fx, fy };
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B111C";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const period = 0.625; // 8 full strides in 5.0s
        const ph = (t / period) * Math.PI * 2;
        const cx = w * 0.5;
        const groundY = h * 0.80;
        const sc = unit * (wide ? 0.20 : 0.18);

        // Moving ground track markers
        g.strokeStyle = "rgba(148,163,184,0.35)";
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(w * 0.08, groundY); g.lineTo(w * 0.92, groundY); g.stroke();
        const scroll = (t * unit * 0.68) % 64;
        g.strokeStyle = "rgba(56,189,248,0.45)";
        g.lineWidth = 2;
        for (let x = w * 0.08 - scroll; x < w * 0.92; x += 64) {
          if (x < w * 0.08) continue;
          g.beginPath(); g.moveTo(x, groundY); g.lineTo(x - 14, groundY + 14); g.stroke();
        }

        // Pelvis vertical bounce (2 peaks per full stride = airborne phases)
        const lift = (0.5 - 0.5 * Math.cos(ph * 2)) * sc * 0.34;
        const isAirborne = lift > sc * 0.19;
        const pelX = cx;
        const pelY = groundY - sc * 1.44 - lift;

        // Forward torso lean ~24 deg
        const lean = 0.42;
        const shX = pelX + Math.sin(lean) * sc * 0.92;
        const shY = pelY - Math.cos(lean) * sc * 0.92;
        const hdX = shX + Math.sin(lean * 0.8) * sc * 0.32;
        const hdY = shY - Math.cos(lean * 0.8) * sc * 0.32;

        // Ground shadow
        g.fillStyle = "rgba(0,0,0,0.45)";
        g.beginPath();
        g.ellipse(cx, groundY + 4, sc * (0.48 - lift / (sc * 2.2)), 6, 0, 0, Math.PI * 2);
        g.fill();

        const lw = Math.max(8, sc * 0.11);
        // Back arm & back leg (darker)
        const legBackA = Math.PI / 2 + Math.sin(ph + Math.PI) * 0.85;
        const kneeBack = 0.25 + (0.5 + 0.5 * Math.cos(ph + Math.PI - 0.4)) * 1.15;
        const armBackA = Math.PI / 2 + Math.sin(ph) * 0.92;
        limb(pelX, pelY, sc * 0.78, sc * 0.72, legBackA, kneeBack, "#475569", lw);
        limb(shX, shY, sc * 0.55, sc * 0.48, armBackA, -1.15, "#64748B", lw * 0.82);

        // Torso & Head
        g.strokeStyle = "#E2E8F0";
        g.lineWidth = lw * 1.25;
        g.beginPath(); g.moveTo(pelX, pelY); g.lineTo(shX, shY); g.stroke();
        g.fillStyle = "#F8FAFC";
        g.beginPath(); g.arc(hdX, hdY, sc * 0.22, 0, Math.PI * 2); g.fill();

        // Front leg & front arm (bright)
        const legFrontA = Math.PI / 2 + Math.sin(ph) * 0.85;
        const kneeFront = 0.25 + (0.5 + 0.5 * Math.cos(ph - 0.4)) * 1.15;
        const armFrontA = Math.PI / 2 + Math.sin(ph + Math.PI) * 0.92;
        limb(pelX, pelY, sc * 0.78, sc * 0.72, legFrontA, kneeFront, "#38BDF8", lw);
        limb(shX, shY, sc * 0.55, sc * 0.48, armFrontA, -1.15, "#FB923C", lw * 0.82);

        // Airborne status badge (pinned safely above head with dark pill)
        const fs = Math.max(14, Math.round(unit * 0.026));
        const label = isAirborne ? "▲ 双脚全离地腾空相（AIRBORNE）" : "● 单脚支撑缓冲与蹬离";
        g.font = `700 ${fs}px "Noto Sans SC", sans-serif`;
        const tw = g.measureText(label).width;
        const bx = w * 0.5 - tw * 0.5 - 18;
        const by = Math.max(18, Math.min(h * 0.045, hdY - sc * 0.42 - fs - 22));
        g.fillStyle = isAirborne ? "rgba(251,191,36,0.16)" : "rgba(15,23,42,0.72)";
        g.strokeStyle = isAirborne ? "rgba(251,191,36,0.75)" : "rgba(148,163,184,0.45)";
        g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(bx, by, tw + 36, fs + 16, (fs + 16) * 0.5); g.fill(); g.stroke();
        g.fillStyle = isAirborne ? "#FCD34D" : "#CBD5E1";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(label, w * 0.5, by + (fs + 16) * 0.5);
        g.textBaseline = "alphabetic";
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", forwardLeanDeg: 24 };
      }
    };
  }
});
