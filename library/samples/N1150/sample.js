AVSLook.sample("N1150", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const scale = 5;
    const fw = Math.max(96, Math.floor(w / scale));
    const fh = Math.max(96, Math.floor(h / scale));
    const off = document.createElement("canvas");
    off.width = fw;
    off.height = fh;
    const og = off.getContext("2d");
    const img = og.createImageData(fw, fh);

    function smin(a, b, k) {
      const h0 = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
      return b * (1 - h0) + a * h0 - k * h0 * (1 - h0);
    }

    function sdTorus(px, py, pz, r1, r2) {
      const qx = Math.hypot(px, pz) - r1;
      return Math.hypot(qx, py) - r2;
    }

    return {
      duration: 5.0,
      seek(t) {
        const a = (t / 5.0) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const b1x = Math.cos(a) * 0.92, b1y = Math.sin(a * 2) * 0.36, b1z = Math.sin(a) * 0.45;
        const b2x = -Math.cos(a * 1.0) * 0.85, b2y = -Math.sin(a) * 0.48, b2z = Math.cos(a) * 0.42;

        function map(px, py, pz) {
          // Rotate torus slightly
          const rx = px * ca - py * sa;
          const ry = px * sa + py * ca;
          const dT = sdTorus(rx, pz, ry, 0.78, 0.24);
          const d1 = Math.hypot(px - b1x, py - b1y, pz - b1z) - 0.44;
          const d2 = Math.hypot(px - b2x, py - b2y, pz - b2z) - 0.36;
          return smin(smin(dT, d1, 0.36), d2, 0.36);
        }

        const asp = fw / fh;
        const d = img.data;
        const lx = 0.55, ly = 0.70, lz = -0.45;
        const lLen = Math.hypot(lx, ly, lz);
        const Lx = lx / lLen, Ly = ly / lLen, Lz = lz / lLen;

        for (let y = 0; y < fh; y++) {
          const ny = 1 - (y / fh) * 2;
          for (let x = 0; x < fw; x++) {
            const nx = ((x / fw) * 2 - 1) * asp;
            const rLen = Math.hypot(nx, ny, 1.85);
            const rdx = nx / rLen, rdy = ny / rLen, rdz = 1.85 / rLen;

            let dist = 0, hit = false;
            for (let s = 0; s < 38; s++) {
              const px = rdx * dist, py = rdy * dist, pz = -3.1 + rdz * dist;
              const dd = map(px, py, pz);
              if (dd < 0.008) { hit = true; break; }
              dist += dd;
              if (dist > 6.5) break;
            }

            const idx = (y * fw + x) * 4;
            if (hit) {
              const px = rdx * dist, py = rdy * dist, pz = -3.1 + rdz * dist;
              const e = 0.006;
              const gx = map(px + e, py, pz) - map(px - e, py, pz);
              const gy = map(px, py + e, pz) - map(px, py - e, pz);
              const gz = map(px, py, pz + e) - map(px, py, pz - e);
              const gn = Math.hypot(gx, gy, gz) || 1;
              const nx0 = gx / gn, ny0 = gy / gn, nz0 = gz / gn;

              const diff = clamp(nx0 * Lx + ny0 * Ly + nz0 * Lz, 0, 1);
              const rim = Math.pow(clamp(1 + (nx0 * rdx + ny0 * rdy + nz0 * rdz), 0, 1), 2.6);
              // Specular half-vector
              const hx = Lx - rdx, hy = Ly - rdy, hz = Lz - rdz;
              const hn = Math.hypot(hx, hy, hz) || 1;
              const spec = Math.pow(clamp((nx0 * hx + ny0 * hy + nz0 * hz) / hn, 0, 1), 24);

              d[idx] = Math.round(clamp(28 + diff * 135 + rim * 70 + spec * 190, 0, 255));
              d[idx + 1] = Math.round(clamp(44 + diff * 165 + rim * 125 + spec * 205, 0, 255));
              d[idx + 2] = Math.round(clamp(68 + diff * 185 + rim * 160 + spec * 215, 0, 255));
            } else {
              const bg = clamp(1 - Math.hypot(nx * 0.45, ny * 0.45), 0, 1);
              d[idx] = Math.round(9 + bg * 12);
              d[idx + 1] = Math.round(13 + bg * 18);
              d[idx + 2] = Math.round(22 + bg * 26);
            }
            d[idx + 3] = 255;
          }
        }
        og.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, w, h);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", maxSteps: 38 };
      }
    };
  }
});
