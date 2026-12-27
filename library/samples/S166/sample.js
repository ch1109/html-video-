/* S166 花园种植：四粒种子落进土里，蓝水壶从左浇到右，绿茎跟着钻出来，依次开出红黄紫粉四朵花。 */
AVSLook.sample("S166", {
  duration: 8,
  create({ root, w, h }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const flowers = [
      { nx: 0.22, col: "#EF4444" },
      { nx: 0.41, col: "#FACC15" },
      { nx: 0.60, col: "#A855F7" },
      { nx: 0.79, col: "#F472B6" },
    ];

    return {
      facts: () => ({ id: "S166", flowers: 4 }),
      seek(t) {
        ctx.fillStyle = "#E0F2FE";
        ctx.fillRect(0, 0, w, h);

        const soilY = h * 0.72;
        ctx.fillStyle = "#784C2C";
        ctx.fillRect(0, soilY, w, h - soilY);

        // 0.2..1.5 四粒种子落进土里
        flowers.forEach((f, i) => {
          const sx = w * f.nx;
          const dropK = seg(t, 0.2 + i * 0.2, 0.85 + i * 0.2, ease.in);
          if (dropK > 0 && dropK < 0.99) {
            ctx.fillStyle = "#451A03";
            ctx.beginPath(); ctx.ellipse(sx, lerp(h * 0.28, soilY + 12 * u, dropK), 8 * u, 12 * u, 0, 0, Math.PI * 2); ctx.fill();
          }

          // 绿茎钻出与四色花朵依次绽放
          const stemK = seg(t, 2.2 + i * 0.65, 3.3 + i * 0.65, ease.out);
          const bloomK = seg(t, 3.6 + i * 0.65, 4.5 + i * 0.65, ease.back);
          if (stemK > 0.01) {
            const topY = soilY - 190 * u * stemK;
            ctx.strokeStyle = "#16A34A"; ctx.lineWidth = 10 * u; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(sx, soilY); ctx.lineTo(sx, topY); ctx.stroke();
            if (bloomK > 0.01) {
              ctx.fillStyle = f.col;
              for (let p = 0; p < 5; p++) {
                const a = (p / 5) * Math.PI * 2;
                ctx.beginPath();
                ctx.arc(sx + Math.cos(a) * 26 * u * bloomK, topY + Math.sin(a) * 26 * u * bloomK, 22 * u * bloomK, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = "#FEF9C3";
              ctx.beginPath(); ctx.arc(sx, topY, 16 * u * bloomK, 0, Math.PI * 2); ctx.fill();
            }
          }
        });

        // 1.6..4.4 蓝水壶从左浇到右
        const canK = seg(t, 1.6, 4.4, ease.lin);
        if (canK > 0.01 && canK < 0.99) {
          const cx = lerp(w * 0.14, w * 0.86, canK);
          const cy = h * 0.34;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(0.32);
          ctx.fillStyle = "#2563EB";
          ctx.beginPath(); ctx.roundRect(-48 * u, -32 * u, 96 * u, 64 * u, 14 * u); ctx.fill();
          ctx.strokeStyle = "#2563EB"; ctx.lineWidth = 12 * u;
          ctx.beginPath(); ctx.moveTo(42 * u, 4 * u); ctx.lineTo(86 * u, -24 * u); ctx.stroke();
          ctx.restore();
          // 水滴
          ctx.fillStyle = "#38BDF8";
          for (let d = 0; d < 6; d++) {
            const dy = ((t * 360 + d * 45) % 240) * u;
            ctx.beginPath(); ctx.arc(cx + 82 * u + d * 6 * u, cy + 14 * u + dy, 4.5 * u, 0, Math.PI * 2); ctx.fill();
          }
        }
      },
    };
  },
});
