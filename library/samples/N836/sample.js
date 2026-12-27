/* N836 夸张发力与极值帧 — 确定性离线 Canvas 2D 三拍演示（支持 16:9 与 9:16） */
AVSLook.sample("N836", {
  duration: 4.8,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, clamp, ease, seg } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const ghosts = parseInt(p.ghostCount || "3", 10) || 3;
    const showBeats = (p.showBeats || "on") === "on";
    const slowSmear = p.slowMo === "slow";

    // 绘制背景晴空与球场围网
    function drawCourt() {
      const horizon = tall ? h * 0.62 : h * 0.66;
      const sky = g.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#4B97D2");
      sky.addColorStop(1, "#AED6EE");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizon);

      // 柔和蓬松积云（先构图再单色填充，避免圆盘叠加发亮）
      const cloudClusters = [
        [0.18, 0.24, 1.0],
        [0.78, 0.26, 1.15],
      ];
      g.fillStyle = "#EDF6FC";
      for (const [cx, cy, csc] of cloudClusters) {
        const bx = w * cx;
        const by = h * cy;
        g.beginPath();
        for (const [ox, oy, r] of [[-78, 12, 42], [-28, -14, 58], [32, -8, 52], [82, 16, 36]]) {
          const px = bx + ox * csc * u;
          const py = by + oy * csc * u;
          const pr = Math.max(0, r * csc * u);
          g.moveTo(px + pr, py);
          g.arc(px, py, pr, 0, Math.PI * 2);
        }
        g.rect(bx - 80 * csc * u, by + 6 * csc * u, 162 * csc * u, 42 * csc * u);
        g.fill();
      }

      // 球场地面与白线
      g.fillStyle = "#5F9E78";
      g.fillRect(0, horizon, w, h - horizon);
      g.strokeStyle = "rgba(255,255,255,0.68)";
      g.lineWidth = Math.max(2, 4 * u);
      g.beginPath(); g.moveTo(0, horizon + 12 * u); g.lineTo(w, horizon + 12 * u); g.stroke();
      g.beginPath(); g.moveTo(w * 0.18, horizon + 12 * u); g.lineTo(w * 0.04, h); g.stroke();
      g.beginPath(); g.moveTo(w * 0.82, horizon + 12 * u); g.lineTo(w * 0.96, h); g.stroke();

      // 远处球网轮廓
      const netY = horizon - 46 * u;
      g.strokeStyle = "rgba(42,64,52,0.34)";
      g.lineWidth = Math.max(1.5, 2.2 * u);
      g.beginPath(); g.moveTo(0, netY); g.lineTo(w, netY); g.stroke();
      for (let x = 0; x < w; x += 48 * u) {
        g.beginPath(); g.moveTo(x, netY); g.lineTo(x, horizon); g.stroke();
      }
    }

    // 绘制木质网球拍与前臂（支持传入透明度绘制高速残影）
    function drawRacquetArm(shX, shY, angRad, sc, alpha, stretch = 1.0) {
      g.save();
      g.globalAlpha = alpha;
      g.translate(shX, shY);
      g.rotate(angRad);
      const ink = "#161B22";
      const lw = Math.max(2, 3.6 * sc);

      // 伸展前臂
      const armLen = 175 * sc * stretch;
      g.strokeStyle = ink;
      g.lineWidth = 28 * sc;
      g.lineCap = "round";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-armLen, 0); g.stroke();
      g.strokeStyle = "#F0C39E";
      g.lineWidth = 20 * sc;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-armLen, 0); g.stroke();
      // 白色护腕
      g.fillStyle = "#F4F6F9";
      g.strokeStyle = ink;
      g.lineWidth = lw * 0.85;
      g.beginPath(); g.roundRect(-armLen + 6 * sc, -13 * sc, 26 * sc, 26 * sc, 6 * sc); g.fill(); g.stroke();

      // 网球拍柄与椭圆形拍框
      const handleX = -armLen - 8 * sc;
      const headX = handleX - 188 * sc * (0.9 + 0.1 * stretch);
      g.strokeStyle = ink; g.lineWidth = 18 * sc;
      g.beginPath(); g.moveTo(handleX, 0); g.lineTo(handleX - 78 * sc, 0); g.stroke();
      g.strokeStyle = "#B6824C"; g.lineWidth = 11 * sc;
      g.beginPath(); g.moveTo(handleX, 0); g.lineTo(handleX - 78 * sc, 0); g.stroke();

      // 拍面网线与木框
      g.save();
      g.translate(headX, 0);
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.beginPath(); g.ellipse(0, 0, 88 * sc, 56 * sc, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.68)";
      g.lineWidth = Math.max(1, 1.5 * sc);
      for (let gx = -64; gx <= 64; gx += 18) {
        g.beginPath(); g.moveTo(gx * sc, -48 * sc); g.lineTo(gx * sc, 48 * sc); g.stroke();
      }
      for (let gy = -36; gy <= 36; gy += 18) {
        g.beginPath(); g.moveTo(-78 * sc, gy * sc); g.lineTo(78 * sc, gy * sc); g.stroke();
      }
      g.strokeStyle = ink; g.lineWidth = 17 * sc;
      g.beginPath(); g.ellipse(0, 0, 88 * sc, 56 * sc, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "#C18D52"; g.lineWidth = 10 * sc;
      g.beginPath(); g.ellipse(0, 0, 88 * sc, 56 * sc, 0, 0, Math.PI * 2); g.stroke();
      g.restore();

      g.restore();
    }

    // 主体角色（头与躯干保持锚点清晰，靠四肢压缩与极值挥臂制造爆速反差）
    function drawPlayer(px, py, sc, state) {
      g.save();
      g.translate(px, py);
      g.scale(state.squashX, state.squashY);
      g.rotate(state.lean);
      const ink = "#161B22";
      const lw = Math.max(2, 3.8 * sc);

      // 左后平衡臂
      g.strokeStyle = ink; g.lineWidth = 26 * sc; g.lineCap = "round";
      g.beginPath(); g.moveTo(32 * sc, -138 * sc); g.lineTo(118 * sc, -112 * sc); g.lineTo(156 * sc, -68 * sc); g.stroke();
      g.strokeStyle = "#E4B590"; g.lineWidth = 18 * sc;
      g.beginPath(); g.moveTo(32 * sc, -138 * sc); g.lineTo(118 * sc, -112 * sc); g.lineTo(156 * sc, -68 * sc); g.stroke();

      // 白色网球短裙与双腿
      g.fillStyle = "#F4F7FA"; g.strokeStyle = ink; g.lineWidth = lw;
      g.beginPath();
      g.moveTo(-48 * sc, -26 * sc); g.lineTo(54 * sc, -26 * sc);
      g.lineTo(74 * sc, 48 * sc); g.lineTo(-68 * sc, 48 * sc);
      g.closePath(); g.fill(); g.stroke();

      g.strokeStyle = ink; g.lineWidth = 34 * sc;
      g.beginPath(); g.moveTo(-26 * sc, 48 * sc); g.lineTo(-64 * sc, 168 * sc); g.stroke();
      g.beginPath(); g.moveTo(30 * sc, 48 * sc); g.lineTo(82 * sc, 164 * sc); g.stroke();
      g.strokeStyle = "#F0C39E"; g.lineWidth = 25 * sc;
      g.beginPath(); g.moveTo(-26 * sc, 48 * sc); g.lineTo(-64 * sc, 168 * sc); g.stroke();
      g.beginPath(); g.moveTo(30 * sc, 48 * sc); g.lineTo(82 * sc, 164 * sc); g.stroke();

      // 蓝白运动球衣躯干
      g.fillStyle = "#FFFFFF"; g.strokeStyle = ink; g.lineWidth = lw;
      g.beginPath();
      g.moveTo(-54 * sc, -158 * sc); g.lineTo(50 * sc, -154 * sc);
      g.lineTo(44 * sc, -24 * sc); g.lineTo(-46 * sc, -24 * sc);
      g.closePath(); g.fill(); g.stroke();
      // 蓝色衣领边条
      g.strokeStyle = "#2E6FB8"; g.lineWidth = 10 * sc;
      g.beginPath(); g.moveTo(-26 * sc, -154 * sc); g.lineTo(2 * sc, -128 * sc); g.lineTo(28 * sc, -154 * sc); g.stroke();

      // 头部与发力表情
      const hx = -8 * sc;
      const hy = -214 * sc;
      g.fillStyle = "#F2C6A0"; g.strokeStyle = ink; g.lineWidth = lw;
      g.beginPath(); g.arc(hx, hy, Math.max(0, 44 * sc), 0, Math.PI * 2); g.fill(); g.stroke();
      // 黑色动感短发
      g.fillStyle = "#1E2631";
      g.beginPath();
      g.moveTo(hx - 44 * sc, hy + 8 * sc);
      g.lineTo(hx - 62 * sc, hy - 14 * sc);
      g.lineTo(hx - 42 * sc, hy - 36 * sc);
      g.lineTo(hx - 24 * sc, hy - 58 * sc);
      g.lineTo(hx + 16 * sc, hy - 56 * sc);
      g.lineTo(hx + 48 * sc, hy - 34 * sc);
      g.lineTo(hx + 66 * sc, hy - 12 * sc);
      g.lineTo(hx + 42 * sc, hy - 8 * sc);
      g.lineTo(hx + 24 * sc, hy - 22 * sc);
      g.lineTo(hx - 14 * sc, hy - 18 * sc);
      g.closePath(); g.fill(); g.stroke();
      // 锐利眼神与咬牙嘴
      g.fillStyle = "#11161E";
      g.beginPath(); g.arc(hx - 18 * sc, hy - 4 * sc, Math.max(0, 5.2 * sc), 0, Math.PI * 2); g.fill();
      g.fillStyle = "#FFFFFF"; g.strokeStyle = ink; g.lineWidth = Math.max(1.5, 2.2 * sc);
      g.beginPath(); g.roundRect(hx - 26 * sc, hy + 16 * sc, 26 * sc, 11 * sc, 4 * sc); g.fill(); g.stroke();

      g.restore();
    }

    return {
      facts: () => ({ beats: 3, ghosts }),
      seek(t) {
        drawCourt();

        // 节奏分配：慢放审帧时略微拉长涂抹极值段便于观察
        const b1End = slowSmear ? 1.45 : 1.60;
        const b2End = slowSmear ? 2.85 : 2.25;

        const basePx = w * (tall ? 0.64 : 0.68);
        const basePy = h * (tall ? 0.64 : 0.68);
        const sc = (tall ? 0.90 : 1.02) * u;

        let beatIdx = 0;
        let armAng = 0;
        let squashX = 1;
        let squashY = 1;
        let lean = 0;
        let smear = 0;
        let stretch = 1;
        let ballX = 0;
        let ballY = 0;
        let ballStretch = 1;

        if (t < b1End) {
          // ① 蓄力压缩
          beatIdx = 0;
          const k = seg(t, 0, b1End, ease.io);
          armAng = lerp(0.45, 2.25, k);
          squashX = lerp(1.0, 1.14, k);
          squashY = lerp(1.0, 0.85, k);
          lean = lerp(0, 0.24, k);
          ballX = lerp(w * 0.14, basePx - 360 * sc, k);
          ballY = lerp(basePy - 240 * sc, basePy - 125 * sc, k);
        } else if (t < b2End) {
          // ② 极值拉伸冲刺与高速涂抹帧（Smear Frame）
          beatIdx = 1;
          const k = seg(t, b1End, b2End, ease.out);
          armAng = lerp(2.25, -0.18, k);
          smear = Math.sin(clamp(k, 0, 1) * Math.PI);
          stretch = 1 + smear * 0.28;
          squashX = lerp(1.14, 0.90, k);
          squashY = lerp(0.85, 1.14, k);
          lean = lerp(0.24, -0.16, k);
          ballX = lerp(basePx - 360 * sc, w * 0.08, Math.pow(k, 0.72));
          ballY = lerp(basePy - 125 * sc, basePy - 210 * sc, k);
          ballStretch = 1 + smear * 2.2;
        } else {
          // ③ 回弹缓冲与余波收势
          beatIdx = 2;
          const k = seg(t, b2End, 4.8, ease.out);
          const osc = Math.sin(k * Math.PI * 3.0) * Math.exp(-k * 3.2);
          armAng = -0.18 - osc * 0.28 - k * 0.35;
          squashX = 1 + osc * 0.09;
          squashY = 1 - osc * 0.08;
          lean = -0.16 + k * 0.14 + osc * 0.05;
          ballX = lerp(w * 0.08, -140 * u, k);
          ballY = basePy - 210 * sc - k * 90 * u;
          ballStretch = lerp(1.4, 1.0, clamp(k * 2.5, 0, 1));
        }

        // 白色高速圆弧速度线（仅在爆发涂抹拍出现）
        const shX = basePx - 28 * sc;
        const shY = basePy - 142 * sc;
        if (smear > 0.08) {
          g.save();
          g.globalAlpha = smear * 0.9;
          g.strokeStyle = "#FFFFFF";
          g.lineWidth = Math.max(3, 10 * sc);
          g.lineCap = "round";
          g.beginPath();
          g.arc(shX, shY, Math.max(1, 360 * sc), Math.PI * 0.92, Math.PI * 1.56);
          g.stroke();
          g.lineWidth = Math.max(2, 5 * sc);
          g.beginPath();
          g.arc(shX, shY, Math.max(1, 412 * sc), Math.PI * 0.98, Math.PI * 1.48);
          g.stroke();
          g.restore();
        }

        // 主体绘制
        drawPlayer(basePx, basePy, sc, { squashX, squashY, lean });

        // 多重残影拖影（按圆弧轨迹递减透明度）
        if (smear > 0.06) {
          for (let i = ghosts; i >= 1; i--) {
            const trailAng = armAng + i * (0.28 + smear * 0.12);
            const alpha = (0.48 / (i * 0.85 + 0.3)) * smear;
            drawRacquetArm(shX, shY, trailAng, sc, alpha, 1.0 + i * 0.03);
          }
        }
        // 主挥拍手臂
        drawRacquetArm(shX, shY, armAng, sc, 1.0, stretch);

        // 高速撞击白色星芒（位于击球交汇点）
        if (smear > 0.38) {
          const ix = basePx - 365 * sc;
          const iy = basePy - 142 * sc;
          g.save();
          g.translate(ix, iy);
          g.globalAlpha = (smear - 0.3) * 1.3;
          g.fillStyle = "#FFFFFF";
          g.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i * Math.PI) / 8;
            const r = i % 2 === 0 ? 92 * sc : 26 * sc;
            if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          g.closePath();
          g.fill();
          g.restore();
        }

        // 黄色网球（爆发拍刻意拉长为梭形残影）
        if (ballX > -120 * u) {
          g.save();
          g.translate(ballX, ballY);
          g.rotate(beatIdx === 1 ? -0.18 : 0);
          g.fillStyle = "#E8E246";
          g.strokeStyle = "#1E2620";
          g.lineWidth = Math.max(2, 3 * sc);
          g.beginPath();
          g.ellipse(0, 0, 26 * sc * ballStretch, 26 * sc / Math.sqrt(Math.max(1, ballStretch * 0.72)), 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.restore();
        }

        // 底部三拍进度条（①蓄力压缩 → ②极值涂抹 → ③回弹缓冲）
        if (showBeats) {
          const labels = ["① 蓄力压缩", "② 极值涂抹", "③ 回弹缓冲"];
          const barW = Math.min(w - 84 * u, 680 * u);
          const barX = (w - barW) * 0.5;
          const barY = h - 86 * u;
          const segW = (barW - 24 * u) / 3;
          for (let i = 0; i < 3; i++) {
            const active = i === beatIdx;
            const bx = barX + i * (segW + 12 * u);
            g.fillStyle = active ? (i === 1 ? "#E04A32" : "#1D2835") : "rgba(22,30,38,0.48)";
            g.beginPath();
            g.roundRect(bx, barY, segW, 46 * u, 23 * u);
            g.fill();
            g.fillStyle = active ? "#FFFFFF" : "rgba(255,255,255,0.78)";
            g.font = `${active ? 900 : 400} ${20 * u}px "Noto Sans SC"`;
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText(labels[i], bx + segW * 0.5, barY + 23 * u);
          }
        }
      },
    };
  },
});
