/* N912 抓握交接示例 — 确定性离线 Canvas 2D 四拍交接样片（支持 16:9 与 9:16） */
AVSLook.sample("N912", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, ease, seg } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const showGuide = (p.showGuide || "on") === "on";
    const brass = (p.keyMetal || "brass") !== "steel";
    const slowHold = p.speed === "slow";

    const keyHi = brass ? "#F3D37A" : "#E4ECF4";
    const keyMid = brass ? "#B88B38" : "#9AA7B4";
    const keyDk = brass ? "#6D4F18" : "#515D68";

    // 预渲染虚焦暖木门背景
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bg = bgCanvas.getContext("2d");
    const doorGrad = bg.createLinearGradient(0, 0, w, h);
    doorGrad.addColorStop(0, "#7D5532");
    doorGrad.addColorStop(0.5, "#603F23");
    doorGrad.addColorStop(1, "#3E2816");
    bg.fillStyle = doorGrad;
    bg.fillRect(0, 0, w, h);
    // 柔和木门线框轮廓（低对比不干扰主体双手与钥匙）
    bg.fillStyle = "rgba(38,22,10,0.22)";
    bg.fillRect(w * 0.14, h * 0.10, w * 0.32, h * 0.38);
    bg.fillRect(w * 0.54, h * 0.10, w * 0.32, h * 0.38);
    bg.fillRect(w * 0.14, h * 0.54, w * 0.72, h * 0.36);
    // 左侧柔和墙面暖光带
    const wall = bg.createLinearGradient(0, 0, w * 0.24, 0);
    wall.addColorStop(0, "rgba(232,208,176,0.34)");
    wall.addColorStop(1, "rgba(232,208,176,0)");
    bg.fillStyle = wall;
    bg.fillRect(0, 0, w * 0.24, h);
    const vig = bg.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vig.addColorStop(0, "rgba(255,220,175,0.08)");
    vig.addColorStop(1, "rgba(18,10,6,0.48)");
    bg.fillStyle = vig;
    bg.fillRect(0, 0, w, h);

    // 精致复古钥匙绘制器（原点位于钥匙柄中心）
    function drawKey(kx, ky, rot, sc) {
      g.save();
      g.translate(kx, ky);
      g.rotate(rot);

      // 投影
      g.save();
      g.translate(4 * sc, 10 * sc);
      g.fillStyle = "rgba(18,10,4,0.32)";
      g.beginPath(); g.arc(0, 0, Math.max(0, 38 * sc), 0, Math.PI * 2); g.fill();
      g.fillRect(28 * sc, -10 * sc, 180 * sc, 20 * sc);
      g.restore();

      const grad = g.createLinearGradient(0, -34 * sc, 0, 34 * sc);
      grad.addColorStop(0, keyHi);
      grad.addColorStop(0.5, keyMid);
      grad.addColorStop(1, keyDk);
      g.strokeStyle = keyDk;
      g.lineWidth = Math.max(1.5, 3 * sc);

      // 钥匙杆
      g.fillStyle = grad;
      g.beginPath(); g.roundRect(26 * sc, -10 * sc, 186 * sc, 20 * sc, 8 * sc); g.fill(); g.stroke();
      // 颈部装饰圆环
      g.beginPath(); g.roundRect(42 * sc, -16 * sc, 14 * sc, 32 * sc, 5 * sc); g.fill(); g.stroke();
      // 钥匙齿 Bit
      g.beginPath();
      g.moveTo(162 * sc, 10 * sc);
      g.lineTo(162 * sc, 48 * sc);
      g.lineTo(176 * sc, 48 * sc);
      g.lineTo(176 * sc, 32 * sc);
      g.lineTo(188 * sc, 32 * sc);
      g.lineTo(188 * sc, 48 * sc);
      g.lineTo(202 * sc, 48 * sc);
      g.lineTo(202 * sc, 10 * sc);
      g.closePath();
      g.fill(); g.stroke();

      // 复古三叶花形钥匙圈 Bow
      g.beginPath(); g.arc(0, 0, Math.max(0, 38 * sc), 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = "#5B3B21";
      g.beginPath(); g.arc(-11 * sc, -10 * sc, Math.max(0, 9 * sc), 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(11 * sc, -10 * sc, Math.max(0, 9 * sc), 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(0, 12 * sc, Math.max(0, 10 * sc), 0, Math.PI * 2); g.fill();

      // 高光丝线
      g.strokeStyle = "rgba(255,250,224,0.65)";
      g.lineWidth = Math.max(1.2, 2.5 * sc);
      g.beginPath(); g.moveTo(58 * sc, -4 * sc); g.lineTo(196 * sc, -4 * sc); g.stroke();

      g.restore();
    }

    // 绘制手臂与手掌（side=-1 为左侧递出方，side=1 为右侧接手方；curl 0=张开, 1=稳握）
    function drawHand(wristX, wristY, side, curl, sc, layer = "all") {
      g.save();
      g.translate(wristX, wristY);
      if (side === 1) g.scale(-1, 1);

      const skin = side === -1 ? "#E7BFA0" : "#E0B697";
      const skinDk = side === -1 ? "#C49574" : "#BA8B6B";
      const sleeve = side === -1 ? "#353A42" : "#223044";
      const cuff = side === -1 ? "#4C535E" : "#344760";

      if (layer === "back" || layer === "all") {
        // 袖口与小臂（延伸出画幅外，呈现电影级近景构图）
        g.fillStyle = sleeve;
        g.beginPath(); g.roundRect(-w * 1.1, -66 * sc, w * 1.1 - 70 * sc, 132 * sc, 20 * sc); g.fill();
        g.fillStyle = cuff;
        g.beginPath(); g.roundRect(-92 * sc, -60 * sc, 36 * sc, 120 * sc, 10 * sc); g.fill();

        // 掌心
        const pGrad = g.createLinearGradient(-60 * sc, -54 * sc, 50 * sc, 54 * sc);
        pGrad.addColorStop(0, skin);
        pGrad.addColorStop(1, skinDk);
        g.fillStyle = pGrad;
        g.beginPath();
        g.roundRect(-62 * sc, -46 * sc, 118 * sc, 92 * sc, [24 * sc, 36 * sc, 36 * sc, 24 * sc]);
        g.fill();

        // 伸展/蜷缩四指（后层）
        for (let i = 0; i < 4; i++) {
          const fy = (-30 + i * 20) * sc;
          const reach = lerp(84, 34, curl) * sc;
          const drop = lerp(-12 + i * 6, 16, curl) * sc;
          g.strokeStyle = i === 0 ? skin : skinDk;
          g.lineWidth = 19 * sc;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(42 * sc, fy);
          g.quadraticCurveTo(42 * sc + reach * 0.6, fy + drop * 0.3, 42 * sc + reach, fy + drop);
          g.stroke();
        }
      }

      if (layer === "front" || layer === "all") {
        // 大拇指前扣抓握（放在钥匙上层制造真实“握在手里”的空间穿插！）
        const thumbTipX = lerp(24, 58, curl) * sc;
        const thumbTipY = lerp(-76, -12, curl) * sc;
        g.strokeStyle = skin;
        g.lineWidth = 24 * sc;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(-24 * sc, -36 * sc);
        g.quadraticCurveTo(10 * sc, lerp(-68, -42, curl) * sc, thumbTipX, thumbTipY);
        g.stroke();
        // 指尖微暗边
        g.fillStyle = "rgba(120,76,52,0.22)";
        g.beginPath(); g.arc(thumbTipX, thumbTipY, Math.max(0, 7 * sc), 0, Math.PI * 2); g.fill();
      }

      g.restore();
    }

    return {
      facts: () => ({ phases: 4, simultaneousContact: true }),
      seek(t) {
        g.drawImage(bgCanvas, 0, 0);

        const p1End = slowHold ? 1.2 : 1.35;
        const p2End = slowHold ? 2.85 : 2.35;
        const p3End = slowHold ? 3.8 : 3.35;

        const cy = h * (tall ? 0.48 : 0.50);
        const cx = w * 0.5;
        const sc = (tall ? 0.96 : 1.18) * u;

        let phaseIdx = 0;
        let leftX = cx - 220 * sc;
        let rightX = cx + 290 * sc;
        let leftCurl = 1.0;
        let rightCurl = 0.08;
        let keyX = leftX + 68 * sc;
        let keyY = cy - 4 * sc;
        let keyRot = -0.06;
        let contactGlow = 0;

        if (t < p1End) {
          // ① 靠近递出
          phaseIdx = 0;
          const k = seg(t, 0, p1End, ease.io);
          leftX = lerp(cx - 260 * sc, cx - 122 * sc, k);
          rightX = lerp(cx + 320 * sc, cx + 158 * sc, k);
          leftCurl = 1.0;
          rightCurl = lerp(0.06, 0.22, k);
          keyX = leftX + 62 * sc;
          keyY = cy - 2 * sc;
          keyRot = lerp(-0.12, -0.03, k);
        } else if (t < p2End) {
          // ② 抓握受力（双方同时握稳同一把钥匙！）
          phaseIdx = 1;
          const k = seg(t, p1End, p2End, ease.io);
          leftX = cx - 122 * sc;
          rightX = lerp(cx + 158 * sc, cx + 128 * sc, Math.min(1, k * 2));
          leftCurl = 1.0;
          rightCurl = lerp(0.22, 1.0, Math.min(1, k * 1.8));
          keyX = leftX + 62 * sc;
          keyY = cy - 2 * sc + Math.sin(k * Math.PI) * 3 * sc; // 受力轻微沉手
          keyRot = lerp(-0.03, 0.02, k);
          contactGlow = Math.sin(k * Math.PI);
        } else if (t < p3End) {
          // ③ 交接转移（右手稳固承重，左手拇指逐渐松开）
          phaseIdx = 2;
          const k = seg(t, p2End, p3End, ease.io);
          leftX = lerp(cx - 122 * sc, cx - 148 * sc, k);
          rightX = lerp(cx + 128 * sc, cx + 138 * sc, k);
          leftCurl = lerp(1.0, 0.22, k);
          rightCurl = 1.0;
          keyX = rightX - 188 * sc;
          keyY = cy - 2 * sc;
          keyRot = lerp(0.02, 0.06, k);
          contactGlow = (1 - k) * 0.55;
        } else {
          // ④ 松手撤离
          phaseIdx = 3;
          const k = seg(t, p3End, 5.0, ease.out);
          leftX = lerp(cx - 148 * sc, cx - 320 * sc, k);
          rightX = lerp(cx + 138 * sc, cx + 224 * sc, k);
          leftCurl = lerp(0.22, 0.08, k);
          rightCurl = 1.0;
          keyX = rightX - 188 * sc;
          keyY = cy - 2 * sc - k * 8 * sc;
          keyRot = lerp(0.06, -0.05, k);
        }

        // 先画两手后层（掌心+四指）→ 再画钥匙 → 最后画大拇指前扣层，形成真实抓握穿插关系
        drawHand(leftX, cy, -1, leftCurl, sc, "back");
        drawHand(rightX, cy, 1, rightCurl, sc, "back");
        drawKey(keyX, keyY, keyRot, sc);
        drawHand(leftX, cy, -1, leftCurl, sc, "front");
        drawHand(rightX, cy, 1, rightCurl, sc, "front");

        // 抓握受力确认光环（突出“双手同时接触受力”）
        if (showGuide && contactGlow > 0.05) {
          g.save();
          g.globalAlpha = contactGlow * 0.88;
          g.strokeStyle = "#F5C451";
          g.lineWidth = Math.max(2.5, 4.5 * u);
          g.setLineDash([10 * u, 7 * u]);
          g.beginPath();
          g.ellipse(cx + 14 * sc, cy, 118 * sc, 72 * sc, 0, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = "rgba(32,20,10,0.84)";
          g.beginPath(); g.roundRect(cx - 102 * u, cy - 142 * sc, 204 * u, 40 * u, 20 * u); g.fill();
          g.fillStyle = "#F7D372";
          g.font = `900 ${18 * u}px "Noto Sans SC"`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText("双手同时接触受力", cx, cy - 142 * sc + 20 * u);
          g.restore();
        }

        // 底部四拍阶段条
        if (showGuide) {
          const labels = ["① 靠近递出", "② 抓握受力", "③ 交接转移", "④ 松手撤离"];
          const barW = Math.min(w - 72 * u, 820 * u);
          const barX = (w - barW) * 0.5;
          const barY = h - 86 * u;
          const segW = (barW - 30 * u) / 4;
          for (let i = 0; i < 4; i++) {
            const active = i === phaseIdx;
            const bx = barX + i * (segW + 10 * u);
            g.fillStyle = active ? (i === 1 ? "#C98D2E" : "#1F2937") : "rgba(24,18,12,0.56)";
            g.beginPath(); g.roundRect(bx, barY, segW, 46 * u, 23 * u); g.fill();
            g.fillStyle = active ? "#FFFFFF" : "rgba(255,244,228,0.72)";
            g.font = `${active ? 900 : 400} ${18 * u}px "Noto Sans SC"`;
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText(labels[i], bx + segW * 0.5, barY + 23 * u);
          }
        }
      },
    };
  },
});
