AVSLook.sample("N1159", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function buildPose(cx, groundY, scale, legRatio, headScale, t) {
      const a = (t / 5.0) * Math.PI * 2;
      // Subtle human micro-motion + natural conversation gesture
      const breath = Math.sin(t * 2.1) * 0.012;
      const sway = Math.sin(a) * 0.08 + Math.sin(t * 5.7) * 0.008;
      const legL = scale * 0.44 * legRatio;
      const torsoL = scale * 0.34;
      const armL = scale * 0.28;

      const footL = { x: cx - scale * 0.11, y: groundY };
      const footR = { x: cx + scale * 0.11, y: groundY };
      const pelvis = { x: cx + sway * scale, y: groundY - legL * 0.94 };
      const kneeL = { x: (pelvis.x + footL.x) * 0.5 - scale * 0.02, y: (pelvis.y + footL.y) * 0.5 };
      const kneeR = { x: (pelvis.x + footR.x) * 0.5 + scale * 0.02, y: (pelvis.y + footR.y) * 0.5 };

      const chest = { x: pelvis.x + sway * scale * 0.35, y: pelvis.y - torsoL + breath * scale };
      const head = { x: chest.x + Math.sin(a * 2) * scale * 0.03, y: chest.y - scale * 0.13 * headScale };

      const rArmAng = -0.35 + Math.sin(a * 2) * 0.58 + Math.sin(t * 7.3) * 0.04;
      const lArmAng = Math.PI + 0.55 + Math.cos(a) * 0.32;
      const shL = { x: chest.x - scale * 0.12, y: chest.y + scale * 0.04 };
      const shR = { x: chest.x + scale * 0.12, y: chest.y + scale * 0.04 };
      const elL = { x: shL.x + Math.cos(lArmAng) * armL * 0.55, y: shL.y + Math.sin(lArmAng) * armL * 0.55 };
      const haL = { x: elL.x + Math.cos(lArmAng - 0.5) * armL * 0.52, y: elL.y + Math.sin(lArmAng - 0.5) * armL * 0.52 };
      const elR = { x: shR.x + Math.cos(rArmAng) * armL * 0.55, y: shR.y + Math.sin(rArmAng) * armL * 0.55 };
      const haR = { x: elR.x + Math.cos(rArmAng - 0.85) * armL * 0.52, y: elR.y + Math.sin(rArmAng - 0.85) * armL * 0.52 };

      return { footL, footR, kneeL, kneeR, pelvis, chest, head, shL, shR, elL, haL, elR, haR };
    }

    function drawRig(p, col, headR, isCartoon) {
      const segs = [
        [p.footL, p.kneeL], [p.kneeL, p.pelvis],
        [p.footR, p.kneeR], [p.kneeR, p.pelvis],
        [p.pelvis, p.chest], [p.chest, p.head],
        [p.shL, p.shR], [p.shL, p.elL], [p.elL, p.haL],
        [p.shR, p.elR], [p.elR, p.haR]
      ];
      g.strokeStyle = col;
      g.lineWidth = isCartoon ? 11 : 3.5;
      g.lineCap = "round";
      for (const [a, b] of segs) {
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      g.fillStyle = col;
      g.beginPath(); g.arc(p.head.x, p.head.y, headR, 0, Math.PI * 2); g.fill();

      if (!isCartoon) {
        g.fillStyle = "#FDE047";
        for (const pt of Object.values(p)) {
          g.beginPath(); g.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2); g.fill();
        }
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B101A";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const groundY = wide ? h * 0.80 : h * 0.84;
        const scale = unit * (wide ? 0.58 : 0.42);
        const xL = wide ? w * 0.28 : w * 0.27;
        const xR = wide ? w * 0.72 : w * 0.73;

        g.strokeStyle = "rgba(148,163,184,0.30)";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(w * 0.08, groundY); g.lineTo(w * 0.92, groundY); g.stroke();

        const src = buildPose(xL, groundY, scale, 1.0, 1.0, t);
        const dst = buildPose(xR, groundY, scale * 0.92, 0.72, 1.55, t);

        // Retargeting dashed beams
        g.save();
        g.setLineDash([5, 6]);
        g.strokeStyle = "rgba(56,189,248,0.35)";
        g.lineWidth = 1.5;
        for (const k of ["head", "chest", "pelvis", "haR"]) {
          g.beginPath(); g.moveTo(src[k].x, src[k].y); g.lineTo(dst[k].x, dst[k].y); g.stroke();
        }
        g.restore();

        drawRig(src, "#38BDF8", scale * 0.075, false);
        drawRig(dst, "#34D399", scale * 0.12, true);

        const fs = Math.round(unit * 0.025);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        g.fillText("源：光学动捕点云 (1:1)", xL, h * 0.12);
        g.fillText("目标：比例重定向角色 (接地已校准)", xR, h * 0.12);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", joints: 13 };
      }
    };
  }
});
