/* S169 横版平台跳跃：像素小人向右奔跑，跳过岩浆、锯齿轮和断崖，金币旋转，远山和云以较慢速度移动。 */
AVSLook.sample("S169", {
  duration: 8,
  create({ root, w, h }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S169", parallaxLayers: 3 }),
      seek(t) {
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(0, 0, w, h);

        // 慢速云朵与远山视差
        ctx.fillStyle = "#F8FAFC";
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 360 * u - t * 35 * u) % (w + 260 * u) + (w + 260 * u)) % (w + 260 * u) - 130 * u;
          ctx.fillRect(cx, h * (0.14 + (i % 2) * 0.08), 110 * u, 36 * u);
        }
        ctx.fillStyle = "#60A5FA";
        for (let i = 0; i < 5; i++) {
          const mx = ((i * 340 * u - t * 70 * u) % (w + 340 * u) + (w + 340 * u)) % (w + 340 * u) - 170 * u;
          ctx.beginPath(); ctx.moveTo(mx, h * 0.74); ctx.lineTo(mx + 140 * u, h * 0.44); ctx.lineTo(mx + 280 * u, h * 0.74); ctx.closePath(); ctx.fill();
        }

        // 前景卷轴地面（含岩浆坑、锯齿轮与断崖）
        const scroll = t * 280 * u;
        const gY = h * 0.74;
        const segments = [
          { x: 0, len: 520, type: "ground" },
          { x: 520, len: 220, type: "lava" },
          { x: 740, len: 520, type: "ground" },
          { x: 1260, len: 220, type: "pit" },
          { x: 1480, len: 900, type: "ground" },
        ];
        segments.forEach((s) => {
          const sx = s.x * u - scroll + w * 0.1;
          const sw = s.len * u;
          if (s.type === "ground") {
            ctx.fillStyle = "#16A34A"; ctx.fillRect(sx, gY, sw, 22 * u);
            ctx.fillStyle = "#78350F"; ctx.fillRect(sx, gY + 22 * u, sw, h - gY);
          } else if (s.type === "lava") {
            ctx.fillStyle = "#EF4444"; ctx.fillRect(sx, gY + 34 * u, sw, h - gY);
          }
        });

        // 旋转锯齿轮
        const sawX = 1020 * u - scroll + w * 0.1;
        ctx.save();
        ctx.translate(sawX, gY - 22 * u);
        ctx.rotate(-t * 8);
        ctx.fillStyle = "#94A3B8";
        for (let k = 0; k < 8; k++) {
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-26 * u, -8 * u, 52 * u, 16 * u);
        }
        ctx.restore();

        // 旋转金币
        [630, 1020, 1370].forEach((gx) => {
          const cx = gx * u - scroll + w * 0.1;
          const cw = Math.max(4 * u, Math.abs(Math.cos(t * 6)) * 22 * u);
          ctx.fillStyle = "#FACC15";
          ctx.fillRect(cx - cw * 0.5, gY - 155 * u, cw, 30 * u);
        });

        // 像素小人奔跑与遇障起跳
        const heroWorldX = scroll + w * 0.22;
        let jump = 0;
        [630, 1020, 1370].forEach((ox) => {
          const d = Math.abs(heroWorldX / u - ox);
          if (d < 150) jump = Math.max(jump, Math.cos((d / 150) * Math.PI * 0.5) * 165 * u);
        });
        const hx = w * 0.32, hy = gY - 56 * u - jump;
        ctx.fillStyle = "#EF4444"; ctx.fillRect(hx - 18 * u, hy, 36 * u, 36 * u);
        ctx.fillStyle = "#FDE6C4"; ctx.fillRect(hx - 14 * u, hy - 26 * u, 28 * u, 26 * u);
        ctx.fillStyle = "#1E293B"; ctx.fillRect(hx - 14 * u, hy + 36 * u, 12 * u, 20 * u);
        ctx.fillRect(hx + 4 * u, hy + 36 * u, 12 * u, 20 * u);
      },
    };
  },
});
