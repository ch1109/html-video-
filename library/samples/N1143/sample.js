AVSLook.sample("N1143", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-simulate deterministic Gray-Scott snapshots so seek(t) is 100% pure
    const gw = wide ? 112 : 84;
    const gh = wide ? 64 : 112;
    const N = gw * gh;
    let A = new Float32Array(N).fill(1);
    let B = new Float32Array(N).fill(0);
    let A2 = new Float32Array(N);
    let B2 = new Float32Array(N);

    const rand = rng(1378);
    // 5 initial organic seeds
    const seeds = [
      [0.5, 0.5], [0.34, 0.42], [0.66, 0.58], [0.42, 0.64], [0.58, 0.36]
    ];
    for (const [sx, sy] of seeds) {
      const cx = Math.floor(sx * gw), cy = Math.floor(sy * gh);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (dx * dx + dy * dy <= 10) {
            const x = (cx + dx + gw) % gw;
            const y = (cy + dy + gh) % gh;
            B[y * gw + x] = 0.85 + rand() * 0.15;
            A[y * gw + x] = 0.25;
          }
        }
      }
    }

    const dA = 1.0, dB = 0.5, f = 0.037, k = 0.060;
    const snapCount = 30;
    const stepsPerSnap = 45;
    const snaps = [];

    for (let s = 0; s <= snapCount; s++) {
      snaps.push(new Float32Array(B));
      if (s === snapCount) break;
      for (let step = 0; step < stepsPerSnap; step++) {
        for (let y = 0; y < gh; y++) {
          const ym = ((y - 1 + gh) % gh) * gw;
          const y0 = y * gw;
          const yp = ((y + 1) % gh) * gw;
          for (let x = 0; x < gw; x++) {
            const xm = (x - 1 + gw) % gw;
            const xp = (x + 1) % gw;
            const i = y0 + x;
            const a = A[i], b = B[i];
            const lapA = (A[y0 + xm] + A[y0 + xp] + A[ym + x] + A[yp + x]) * 0.2 +
              (A[ym + xm] + A[ym + xp] + A[yp + xm] + A[yp + xp]) * 0.05 - a;
            const lapB = (B[y0 + xm] + B[y0 + xp] + B[ym + x] + B[yp + x]) * 0.2 +
              (B[ym + xm] + B[ym + xp] + B[yp + xm] + B[yp + xp]) * 0.05 - b;
            const abb = a * b * b;
            A2[i] = clamp(a + (dA * lapA - abb + f * (1 - a)), 0, 1);
            B2[i] = clamp(b + (dB * lapB + abb - (k + f) * b), 0, 1);
          }
        }
        [A, A2] = [A2, A];
        [B, B2] = [B2, B];
      }
    }

    const off = document.createElement("canvas");
    off.width = gw;
    off.height = gh;
    const og = off.getContext("2d");
    const img = og.createImageData(gw, gh);

    return {
      duration: 5.0,
      seek(t) {
        const pos = clamp(t / 4.6, 0, 1) * snapCount;
        const i0 = Math.min(snapCount - 1, Math.floor(pos));
        const frac = pos - i0;
        const s0 = snaps[i0], s1 = snaps[i0 + 1];
        const d = img.data;

        for (let i = 0; i < N; i++) {
          const v = s0[i] + (s1[i] - s0[i]) * frac;
          const edge = clamp((v - 0.16) / 0.16, 0, 1);
          const idx = i * 4;
          d[idx] = Math.round(16 + edge * 228);
          d[idx + 1] = Math.round(24 + edge * 196);
          d[idx + 2] = Math.round(38 + edge * 136);
          d[idx + 3] = 255;
        }
        og.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, w, h);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", grid: `${gw}x${gh}`, snapshots: snapCount };
      }
    };
  }
});
