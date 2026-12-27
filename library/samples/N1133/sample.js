AVSLook.sample("N1133", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Low-res scalar field buffer for fast deterministic crisp metaball rendering
    const scale = 4;
    const fw = Math.max(80, Math.floor(w / scale));
    const fh = Math.max(80, Math.floor(h / scale));
    const off = document.createElement("canvas");
    off.width = fw;
    off.height = fh;
    const og = off.getContext("2d");
    const img = og.createImageData(fw, fh);

    return {
      duration: 5.0,
      seek(t) {
        const a = (t / 5.0) * Math.PI * 2;
        const cx = fw * 0.5, cy = fh * 0.5;
        const minF = Math.min(fw, fh);

        const balls = [
          { x: cx, y: cy, r: minF * 0.165 },
          { x: cx + Math.cos(a) * minF * 0.29, y: cy + Math.sin(a * 2) * minF * 0.11, r: minF * 0.115 },
          { x: cx - Math.cos(a + 0.5) * minF * 0.27, y: cy - Math.sin(a) * minF * 0.17, r: minF * 0.105 },
          { x: cx + Math.sin(a * 1.5) * minF * 0.21, y: cy + Math.cos(a) * minF * 0.24, r: minF * 0.095 },
          { x: cx - Math.sin(a) * minF * 0.19, y: cy + Math.cos(a * 2) * minF * 0.22, r: minF * 0.088 }
        ];

        const d = img.data;
        for (let y = 0; y < fh; y++) {
          for (let x = 0; x < fw; x++) {
            let sum = 0;
            for (let i = 0; i < balls.length; i++) {
              const dx = x - balls[i].x;
              const dy = y - balls[i].y;
              sum += (balls[i].r * balls[i].r) / (dx * dx + dy * dy + 1);
            }
            const idx = (y * fw + x) * 4;
            if (sum >= 1.0) {
              const edge = clamp((sum - 1.0) / 0.45, 0, 1);
              const hi = clamp((sum - 1.55) / 1.2, 0, 1);
              d[idx] = Math.round(32 + edge * 24 + hi * 170);
              d[idx + 1] = Math.round(180 + edge * 55 + hi * 20);
              d[idx + 2] = Math.round(235 + hi * 20);
              d[idx + 3] = 255;
            } else if (sum > 0.86) {
              const aa = (sum - 0.86) / 0.14;
              d[idx] = Math.round(13 + aa * 25);
              d[idx + 1] = Math.round(18 + aa * 162);
              d[idx + 2] = Math.round(28 + aa * 207);
              d[idx + 3] = 255;
            } else {
              d[idx] = 13;
              d[idx + 1] = 18;
              d[idx + 2] = 28;
              d[idx + 3] = 255;
            }
          }
        }
        og.putImageData(img, 0, 0);

        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, w, h);

        // Subtle equipotential center markers
        g.strokeStyle = "rgba(255,255,255,0.22)";
        g.lineWidth = 1.5;
        for (const b of balls) {
          g.beginPath();
          g.arc(b.x * (w / fw), b.y * (h / fh), 4, 0, Math.PI * 2);
          g.stroke();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", balls: 5 };
      }
    };
  }
});
