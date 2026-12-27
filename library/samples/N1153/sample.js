AVSLook.sample("N1153", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const sw = 180, sh = 96;
    const off = document.createElement("canvas");
    off.width = sw;
    off.height = sh;
    const og = off.getContext("2d");
    const img = og.createImageData(sw, sh);

    // Inferno-like monotonic perceptual colormap
    function inferno(v) {
      const k = clamp(v, 0, 1);
      if (k < 0.25) {
        const u = k / 0.25;
        return [Math.round(8 + u * 64), Math.round(6 + u * 10), Math.round(24 + u * 86)];
      } else if (k < 0.55) {
        const u = (k - 0.25) / 0.30;
        return [Math.round(72 + u * 124), Math.round(16 + u * 42), Math.round(110 - u * 24)];
      } else if (k < 0.82) {
        const u = (k - 0.55) / 0.27;
        return [Math.round(196 + u * 54), Math.round(58 + u * 118), Math.round(86 - u * 54)];
      } else {
        const u = (k - 0.82) / 0.18;
        return [255, Math.round(176 + u * 75), Math.round(32 + u * 170)];
      }
    }

    function specEnergy(tau, logF) {
      // Fundamental glissando melody in log-frequency [0..1]
      const f0 = 0.24 + 0.14 * Math.sin(tau * 1.45) + 0.06 * Math.cos(tau * 2.9);
      let e = 0.04;
      // Fundamental + 3 parallel harmonics in log space (+log2(2), +log2(3), +log2(4) scaled)
      const offsets = [0, 0.18, 0.29, 0.37];
      const amps = [0.92, 0.62, 0.42, 0.26];
      for (let i = 0; i < offsets.length; i++) {
        const df = logF - (f0 + offsets[i]);
        e += amps[i] * Math.exp(-(df * df) / 0.00075);
      }
      // Percussive transient vertical broadband strikes every 0.8s
      const beat = (tau % 0.8) / 0.8;
      if (beat < 0.06) {
        const tr = (1 - beat / 0.06) * 0.52 * (1 - logF * 0.35);
        e += tr;
      }
      return clamp(e, 0, 1);
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#090812";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const padL = wide ? w * 0.10 : w * 0.14;
        const padR = w * 0.07;
        const padT = h * 0.14;
        const padB = h * 0.14;
        const pw = w - padL - padR;
        const ph = h - padT - padB;

        const d = img.data;
        const windowSec = 4.2;
        for (let x = 0; x < sw; x++) {
          const tau = t - (1 - x / (sw - 1)) * windowSec;
          for (let y = 0; y < sh; y++) {
            const logF = 1 - y / (sh - 1);
            const e = specEnergy(tau + 10, logF);
            const [r, gg, b] = inferno(e);
            const idx = (y * sw + x) * 4;
            d[idx] = r; d[idx + 1] = gg; d[idx + 2] = b; d[idx + 3] = 255;
          }
        }
        og.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, padL, padT, pw, ph);

        g.strokeStyle = "rgba(255,255,255,0.22)";
        g.lineWidth = 1.5;
        g.strokeRect(padL, padT, pw, ph);

        // Log frequency labels
        const fs = Math.round(unit * 0.022);
        g.fillStyle = "#CBD5E1";
        g.font = `500 ${fs}px monospace`;
        g.textAlign = "right";
        g.textBaseline = "middle";
        const ticks = [["8 kHz", 0.08], ["2 kHz", 0.34], ["500 Hz", 0.62], ["120 Hz", 0.88]];
        for (const [lb, yk] of ticks) {
          const yy = padT + yk * ph;
          g.fillText(lb, padL - 10, yy);
          g.strokeStyle = "rgba(255,255,255,0.12)";
          g.beginPath(); g.moveTo(padL, yy); g.lineTo(padL + pw, yy); g.stroke();
        }

        // Right-edge live playhead glow
        g.strokeStyle = "#FDE047";
        g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(padL + pw, padT); g.lineTo(padL + pw, padT + ph); g.stroke();

        g.textAlign = "left";
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${Math.round(unit * 0.026)}px "Noto Sans SC", sans-serif`;
        g.fillText("瀑布流滚动声谱图 · 对数频标 + 单调感知色阶", padL, padT - 22);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", scale: "logarithmic" };
      }
    };
  }
});
