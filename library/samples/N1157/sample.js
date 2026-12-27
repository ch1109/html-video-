AVSLook.sample("N1157", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // 2-bone analytical IK solver with pole bend direction (+1 or -1)
    function solveIK(hx, hy, fx, fy, L1, L2, bendDir) {
      const dx = fx - hx, dy = fy - hy;
      const maxD = (L1 + L2) * 0.992;
      const minD = Math.abs(L1 - L2) + 2;
      const d = clamp(Math.hypot(dx, dy), minD, maxD);
      const baseAng = Math.atan2(dy, dx);
      const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
      const angA = Math.acos(cosA);
      const thighAng = baseAng + bendDir * angA;
      const kx = hx + Math.cos(thighAng) * L1;
      const ky = hy + Math.sin(thighAng) * L1;
      return { kx, ky, kneeDeg: Math.round((Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) * 180) / Math.PI) };
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B111E";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const groundY = h * 0.80;
        const cx = w * 0.5;
        const L1 = unit * 0.21;
        const L2 = unit * 0.21;

        // Locked foot anchors (zero foot sliding!)
        const footL = { x: cx - unit * 0.13, y: groundY };
        const footR = { x: cx + unit * 0.13, y: groundY };

        // Pelvis motion: squat + lateral weight shift
        const a = (t / 5.0) * Math.PI * 2;
        const squat = (0.5 - 0.5 * Math.cos(a * 2)) * unit * 0.14;
        const shiftX = Math.sin(a) * unit * 0.095;
        const pelvisX = cx + shiftX;
        const pelvisY = groundY - (L1 + L2) * 0.88 + squat;

        const hipL = { x: pelvisX - unit * 0.06, y: pelvisY };
        const hipR = { x: pelvisX + unit * 0.06, y: pelvisY };
        const ikL = solveIK(hipL.x, hipL.y, footL.x, footL.y, L1, L2, -1);
        const ikR = solveIK(hipR.x, hipR.y, footR.x, footR.y, L1, L2, 1);

        // Ground line
        g.strokeStyle = "rgba(148,163,184,0.35)";
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(w * 0.12, groundY); g.lineTo(w * 0.88, groundY); g.stroke();

        // Draw torso & head above pelvis
        const torsoH = unit * 0.20;
        g.strokeStyle = "#94A3B8";
        g.lineWidth = Math.max(8, unit * 0.018);
        g.lineCap = "round";
        g.beginPath(); g.moveTo(pelvisX, pelvisY); g.lineTo(pelvisX, pelvisY - torsoH); g.stroke();
        g.fillStyle = "#E2E8F0";
        g.beginPath(); g.arc(pelvisX, pelvisY - torsoH - unit * 0.055, unit * 0.045, 0, Math.PI * 2); g.fill();

        // Pelvis bar
        g.strokeStyle = "#FBBF24";
        g.lineWidth = Math.max(8, unit * 0.016);
        g.beginPath(); g.moveTo(hipL.x, hipL.y); g.lineTo(hipR.x, hipR.y); g.stroke();

        // Draw IK legs
        function drawLeg(hip, knee, foot, col) {
          g.strokeStyle = col;
          g.lineWidth = Math.max(9, unit * 0.018);
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(hip.x, hip.y);
          g.lineTo(knee.kx, knee.ky);
          g.lineTo(foot.x, foot.y);
          g.stroke();

          // Knee joint ring
          g.fillStyle = "#0B111E";
          g.strokeStyle = "#F8FAFC";
          g.lineWidth = 3;
          g.beginPath(); g.arc(knee.kx, knee.ky, 8, 0, Math.PI * 2); g.fill(); g.stroke();

          // Foot anchor lock pin
          g.fillStyle = "#10B981";
          g.beginPath(); g.arc(foot.x, foot.y, 10, 0, Math.PI * 2); g.fill();
          g.strokeStyle = "#FFFFFF";
          g.lineWidth = 2;
          g.stroke();
        }

        drawLeg(hipL, ikL, footL, "#38BDF8");
        drawLeg(hipR, ikR, footR, "#818CF8");

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`IK LOCKED · 左膝 ${ikL.kneeDeg}° · 右膝 ${ikR.kneeDeg}° · 脚踝滑移 0.0px`, w * 0.07, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", footSlipPx: 0 };
      }
    };
  }
});
