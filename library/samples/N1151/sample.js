AVSLook.sample("N1151", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const scale = 4;
    const fw = Math.max(96, Math.floor(w / scale));
    const fh = Math.max(96, Math.floor(h / scale));
    const off = document.createElement("canvas");
    off.width = fw;
    off.height = fh;
    const og = off.getContext("2d");
    const img = og.createImageData(fw, fh);

    function fbm(x, y) {
      let v = 0, a = 0.5;
      for (let i = 0; i < 3; i++) {
        v += a * (Math.sin(x) * Math.cos(y) + Math.sin(x * 0.7 - y * 1.1) * 0.5);
        const nx = x * 1.85 - y * 0.85 + 1.7;
        const ny = x * 0.85 + y * 1.85 + 3.1;
        x = nx; y = ny;
        a *= 0.5;
      }
      return v;
    }

    return {
      duration: 5.0,
      seek(t) {
        const ph = (t / 5.0) * Math.PI * 2;
        const cs = Math.cos(ph) * 0.7, sn = Math.sin(ph) * 0.7;
        const d = img.data;

        for (let y = 0; y < fh; y++) {
          const ny = (y / fh) * 3.2;
          for (let x = 0; x < fw; x++) {
            const nx = (x / fw) * 3.2 * (fw / fh);
            const qx = fbm(nx + cs, ny + sn);
            const qy = fbm(nx + 4.2 - sn, ny + 1.9 + cs);
            const rx = fbm(nx + 1.6 * qx + 2.3, ny + 1.6 * qy + 0.8);
            const ry = fbm(nx + 1.6 * qx - 1.4, ny + 1.6 * qy + 3.6);
            const f = fbm(nx + 1.45 * rx, ny + 1.45 * ry);

            const k = clamp(f * 0.5 + 0.5, 0, 1);
            const qm = clamp(Math.hypot(qx, qy) * 0.55, 0, 1);
            const rm = clamp(Math.hypot(rx, ry) * 0.52, 0, 1);

            const idx = (y * fw + x) * 4;
            d[idx] = Math.round(clamp(16 + k * 42 + rm * 155, 0, 255));
            d[idx + 1] = Math.round(clamp(28 + k * 125 + qm * 72, 0, 255));
            d[idx + 2] = Math.round(clamp(54 + k * 145 + (1 - rm) * 58, 0, 255));
            d[idx + 3] = 255;
          }
        }
        og.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, w, h);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", warpLevels: 2 };
      }
    };
  }
});
