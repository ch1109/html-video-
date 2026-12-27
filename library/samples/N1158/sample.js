AVSLook.sample("N1158", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const segs = 18;

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0E1320";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const a = (t / 5.0) * Math.PI * 2;
        const baseX = w * 0.5;
        const baseY = h * 0.82;
        const totalL = unit * (wide ? 0.62 : 0.52);
        const halfW = unit * 0.085;

        // 3 hierarchical bone angles forming C/S curves
        const ang0 = -Math.PI / 2 + Math.sin(a) * 0.36;
        const ang1 = ang0 + Math.sin(a - 0.9) * 0.55;
        const ang2 = ang1 + Math.sin(a - 1.8) * 0.62;
        const bLen = totalL / 3;

        const j0 = { x: baseX, y: baseY };
        const j1 = { x: j0.x + Math.cos(ang0) * bLen, y: j0.y + Math.sin(ang0) * bLen };
        const j2 = { x: j1.x + Math.cos(ang1) * bLen, y: j1.y + Math.sin(ang1) * bLen };
        const j3 = { x: j2.x + Math.cos(ang2) * bLen, y: j2.y + Math.sin(ang2) * bLen };

        // Smooth spline spine derived from weighted bone transforms
        const spine = [];
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          // Cubic Bezier through bone joints for smooth weighted skinning
          const om = 1 - u;
          const x = om * om * om * j0.x + 3 * om * om * u * j1.x + 3 * om * u * u * j2.x + u * u * u * j3.x;
          const y = om * om * om * j0.y + 3 * om * om * u * j1.y + 3 * om * u * u * j2.y + u * u * u * j3.y;
          spine.push({ x, y, u });
        }

        const leftPts = [], rightPts = [];
        for (let i = 0; i <= segs; i++) {
          const prev = spine[Math.max(0, i - 1)];
          const next = spine[Math.min(segs, i + 1)];
          const dx = next.x - prev.x, dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const taper = 1 - 0.28 * spine[i].u;
          leftPts.push({ x: spine[i].x + nx * halfW * taper, y: spine[i].y + ny * halfW * taper });
          rightPts.push({ x: spine[i].x - nx * halfW * taper, y: spine[i].y - ny * halfW * taper });
        }

        // Draw shaded striped deformable mesh quads + diagonal triangulation
        for (let i = 0; i < segs; i++) {
          const l0 = leftPts[i], r0 = rightPts[i], l1 = leftPts[i + 1], r1 = rightPts[i + 1];
          g.fillStyle = i % 2 === 0 ? "#2563EB" : "#38BDF8";
          g.beginPath();
          g.moveTo(l0.x, l0.y); g.lineTo(r0.x, r0.y); g.lineTo(r1.x, r1.y); g.lineTo(l1.x, l1.y);
          g.closePath();
          g.fill();

          // Triangulated wireframe overlay
          g.strokeStyle = "rgba(255,255,255,0.42)";
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(l0.x, l0.y); g.lineTo(r0.x, r0.y); g.lineTo(r1.x, r1.y); g.lineTo(l1.x, l1.y); g.closePath();
          g.moveTo(l0.x, l0.y); g.lineTo(r1.x, r1.y);
          g.stroke();
        }

        // Draw underlying 3-bone rig overlay
        g.strokeStyle = "#FBBF24";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(j0.x, j0.y); g.lineTo(j1.x, j1.y); g.lineTo(j2.x, j2.y); g.lineTo(j3.x, j3.y);
        g.stroke();
        for (const j of [j0, j1, j2, j3]) {
          g.fillStyle = "#0E1320";
          g.strokeStyle = "#FBBF24";
          g.lineWidth = 3;
          g.beginPath(); g.arc(j.x, j.y, 7, 0, Math.PI * 2); g.fill(); g.stroke();
        }

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("三角蒙皮网格 · 3 骨骼渐变权重 · 弯曲无硬缝", w * 0.07, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", triangles: segs * 2 };
      }
    };
  }
});
