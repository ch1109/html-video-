/* N832 赛璐璐分层动画 — 确定性离线 Canvas 2D 样片（支持 16:9 与 9:16） */
AVSLook.sample("N832", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const speedMul = p.speed === "fast" ? 1.55 : p.speed === "slow" ? 0.65 : 1.0;
    const showHint = (p.layerHint || "on") === "on";
    const dusk = p.timeTone === "dusk";

    const pal = dusk
      ? { skyTop: "#3B6FA0", skyMid: "#8AA9C4", skyBot: "#F0C59B", cloudHi: "#FFF4E3", cloudSh: "#C9B0A4", hillFar: "#58766E", hillMid: "#476953", road: "#8D847B", curb: "#B4A696" }
      : { skyTop: "#2E79B8", skyMid: "#6FAAD6", skyBot: "#C7E2F0", cloudHi: "#FFFFFF", cloudSh: "#A7C1D6", hillFar: "#5F9176", hillMid: "#4D8259", road: "#98968F", curb: "#C6BFB2" };

    // 预渲染细微 35mm 复古胶片颗粒叠层
    function hash(i, s) {
      const x = Math.sin(i * 78.233 + s * 19.19) * 43758.5453;
      return x - Math.floor(x);
    }

    // 绘制无黑框厚润水粉积云（周期平铺无缝循环）
    function drawCloudCluster(cx, cy, sc) {
      const puffs = [
        [-110, 12, 58], [-45, -18, 76], [28, -42, 86],
        [92, -6, 68], [136, 18, 46], [-152, 26, 40],
      ];
      g.fillStyle = pal.cloudSh;
      for (const [ox, oy, r] of puffs) {
        g.beginPath();
        g.arc(cx + ox * sc, cy + (oy + 18) * sc, Math.max(0, r * sc), 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = pal.cloudHi;
      for (const [ox, oy, r] of puffs) {
        g.beginPath();
        g.arc(cx + ox * sc, cy + oy * sc, Math.max(0, r * 0.92 * sc), 0, Math.PI * 2);
        g.fill();
      }
    }

    // 远景水粉坡地与树影（无描边）
    function drawFarHills(scrollX, horizonY) {
      const span = w;
      for (let rep = -1; rep <= 1; rep++) {
        const ox = rep * span - (scrollX % span);
        g.fillStyle = pal.hillFar;
        g.beginPath();
        g.moveTo(ox, horizonY + 80 * u);
        g.quadraticCurveTo(ox + span * 0.22, horizonY - 95 * u, ox + span * 0.48, horizonY - 24 * u);
        g.quadraticCurveTo(ox + span * 0.74, horizonY - 120 * u, ox + span, horizonY - 18 * u);
        g.lineTo(ox + span, horizonY + 120 * u);
        g.lineTo(ox, horizonY + 120 * u);
        g.closePath();
        g.fill();
      }
    }

    // 中景石墙、电线杆与绿篱（无描边柔和哑光水粉）
    function drawMidground(scrollX, roadTopY) {
      const poleSpan = 560 * u;
      const offset = scrollX % poleSpan;

      // 连续绿篱与石墙底带
      g.fillStyle = pal.hillMid;
      g.fillRect(0, roadTopY - 110 * u, w, 120 * u);

      // 石块纹理
      const tileW = 140 * u;
      const stoneOff = scrollX % tileW;
      g.fillStyle = dusk ? "#83786B" : "#9E9B8E";
      g.fillRect(0, roadTopY - 58 * u, w, 58 * u);
      for (let x = -stoneOff - tileW; x < w + tileW; x += tileW) {
        g.fillStyle = dusk ? "#6F6458" : "#868478";
        g.fillRect(x + 6 * u, roadTopY - 50 * u, 58 * u, 22 * u);
        g.fillRect(x + 70 * u, roadTopY - 50 * u, 60 * u, 22 * u);
        g.fillRect(x + 28 * u, roadTopY - 24 * u, 74 * u, 20 * u);
      }

      // 电线杆与下垂电线
      const topLineY = roadTopY - (tall ? 460 : 390) * u;
      g.strokeStyle = dusk ? "rgba(42,36,34,0.52)" : "rgba(38,52,64,0.42)";
      g.lineWidth = Math.max(1.2, 2.2 * u);
      for (let x = -offset - poleSpan; x < w + poleSpan; x += poleSpan) {
        const px = x + 160 * u;
        const nx = px + poleSpan;
        g.beginPath();
        g.moveTo(px, topLineY + 26 * u);
        g.quadraticCurveTo((px + nx) * 0.5, topLineY + 86 * u, nx, topLineY + 26 * u);
        g.stroke();
        g.beginPath();
        g.moveTo(px, topLineY + 56 * u);
        g.quadraticCurveTo((px + nx) * 0.5, topLineY + 112 * u, nx, topLineY + 56 * u);
        g.stroke();

        // 杆身
        g.fillStyle = dusk ? "#6A625B" : "#83827C";
        g.fillRect(px - 8 * u, topLineY, 16 * u, roadTopY - topLineY);
        g.fillRect(px - 52 * u, topLineY + 24 * u, 104 * u, 10 * u);
        g.fillRect(px - 40 * u, topLineY + 54 * u, 80 * u, 8 * u);
      }

      // 柔和树丛（无黑线）
      const bushSpan = 340 * u;
      const bOff = scrollX % bushSpan;
      for (let x = -bOff - bushSpan; x < w + bushSpan; x += bushSpan) {
        g.fillStyle = dusk ? "#3B5946" : "#3E704D";
        g.beginPath();
        g.arc(x + 80 * u, roadTopY - 88 * u, Math.max(0, 56 * u), 0, Math.PI * 2);
        g.arc(x + 132 * u, roadTopY - 76 * u, Math.max(0, 44 * u), 0, Math.PI * 2);
        g.arc(x + 28 * u, roadTopY - 72 * u, Math.max(0, 42 * u), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = dusk ? "#4F7159" : "#569062";
        g.beginPath();
        g.arc(x + 68 * u, roadTopY - 102 * u, Math.max(0, 36 * u), 0, Math.PI * 2);
        g.arc(x + 118 * u, roadTopY - 90 * u, Math.max(0, 28 * u), 0, Math.PI * 2);
        g.fill();
      }
    }

    // 封闭黑墨线 + 两档硬边平涂色块：透明赛璐璐前景骑车少年
    function drawCelCyclist(cx, groundY, sc, pedalPhase, celTick) {
      g.save();
      g.translate(cx, groundY);
      const bob = Math.sin(pedalPhase * 2) * 4 * sc;
      const ink = "#12161E";
      const lw = Math.max(2, 3.8 * sc);
      g.lineJoin = "round";
      g.lineCap = "round";

      // 路面投影（半透明平涂扁椭圆）
      g.fillStyle = "rgba(22,30,36,0.28)";
      g.beginPath();
      g.ellipse(0, 6 * sc, 152 * sc, 16 * sc, 0, 0, Math.PI * 2);
      g.fill();

      function wheel(wx, wy, rad) {
        g.save();
        g.translate(wx, wy);
        // 旋转钢丝辐条
        g.strokeStyle = "#37414C";
        g.lineWidth = Math.max(1.2, 2.2 * sc);
        for (let i = 0; i < 8; i++) {
          const a = pedalPhase * 2.2 + (i * Math.PI) / 4;
          g.beginPath();
          g.moveTo(Math.cos(a) * rad * 0.9, Math.sin(a) * rad * 0.9);
          g.lineTo(-Math.cos(a) * rad * 0.9, -Math.sin(a) * rad * 0.9);
          g.stroke();
        }
        // 外胎黑线
        g.beginPath();
        g.arc(0, 0, Math.max(0, rad), 0, Math.PI * 2);
        g.strokeStyle = ink;
        g.lineWidth = Math.max(3, 12 * sc);
        g.stroke();
        // 内轮圈亮灰
        g.beginPath();
        g.arc(0, 0, Math.max(0, rad * 0.88), 0, Math.PI * 2);
        g.strokeStyle = "#CBD5E0";
        g.lineWidth = Math.max(1.5, 4 * sc);
        g.stroke();
        g.beginPath();
        g.arc(0, 0, Math.max(0, 8 * sc), 0, Math.PI * 2);
        g.fillStyle = "#D4DEE6";
        g.fill();
        g.strokeStyle = ink;
        g.lineWidth = lw * 0.7;
        g.stroke();
        g.restore();
      }

      const wr = 74 * sc;
      const rearX = -102 * sc;
      const frontX = 104 * sc;
      const wheelY = -wr;
      wheel(rearX, wheelY, wr);
      wheel(frontX, wheelY, wr);

      // 红色自行车架（封闭硬边描边）
      const crankX = -10 * sc;
      const crankY = -68 * sc;
      const seatX = -46 * sc;
      const seatY = -168 * sc;
      const stemX = 68 * sc;
      const stemY = -182 * sc;

      function tube(x1, y1, x2, y2, wTube, col) {
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.strokeStyle = ink;
        g.lineWidth = wTube + lw * 1.4;
        g.stroke();
        g.strokeStyle = col;
        g.lineWidth = wTube;
        g.stroke();
      }
      tube(rearX, wheelY, seatX, seatY, 10 * sc, "#D13B32");
      tube(rearX, wheelY, crankX, crankY, 10 * sc, "#A92822");
      tube(crankX, crankY, seatX, seatY, 11 * sc, "#D13B32");
      tube(crankX, crankY, stemX, stemY + 12 * sc, 11 * sc, "#B82E26");
      tube(seatX, seatY + 10 * sc, stemX, stemY + 8 * sc, 10 * sc, "#D13B32");
      tube(frontX, wheelY, stemX, stemY, 11 * sc, "#E0483E");

      // 车把与车篮
      tube(stemX, stemY, stemX + 20 * sc, stemY - 30 * sc, 9 * sc, "#CFD6DD");
      tube(stemX + 20 * sc, stemY - 30 * sc, stemX - 4 * sc, stemY - 34 * sc, 9 * sc, "#2E353D");
      // 车座
      g.fillStyle = "#292E35";
      g.strokeStyle = ink;
      g.lineWidth = lw * 0.85;
      g.beginPath();
      g.roundRect(seatX - 28 * sc, seatY - 12 * sc, 48 * sc, 14 * sc, 7 * sc);
      g.fill();
      g.stroke();

      // 后侧腿（两档硬边阴影色）
      const hipX = seatX - 4 * sc;
      const hipY = seatY - 18 * sc + bob * 0.6;
      const crankR = 26 * sc;
      function drawRiderLeg(phaseOff, skinCol, shortCol, shoeCol) {
        const px = crankX + Math.cos(pedalPhase + phaseOff) * crankR;
        const py = crankY + Math.sin(pedalPhase + phaseOff) * crankR;
        const kneeX = (hipX + px) * 0.5 + 26 * sc;
        const kneeY = (hipY + py) * 0.5 - 24 * sc;
        g.strokeStyle = ink;
        g.lineWidth = 24 * sc;
        g.beginPath(); g.moveTo(kneeX, kneeY); g.lineTo(px, py); g.stroke();
        g.strokeStyle = skinCol;
        g.lineWidth = 17 * sc;
        g.beginPath(); g.moveTo(kneeX, kneeY); g.lineTo(px, py); g.stroke();
        g.strokeStyle = ink;
        g.lineWidth = 30 * sc;
        g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(kneeX, kneeY); g.stroke();
        g.strokeStyle = shortCol;
        g.lineWidth = 22 * sc;
        g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(kneeX, kneeY); g.stroke();
        // 帆布鞋
        g.fillStyle = shoeCol;
        g.strokeStyle = ink;
        g.lineWidth = lw * 0.8;
        g.beginPath();
        g.roundRect(px - 10 * sc, py - 8 * sc, 32 * sc, 15 * sc, 6 * sc);
        g.fill();
        g.stroke();
      }

      drawRiderLeg(Math.PI, "#D7A984", "#1F2A3A", "#364152");

      // 白衬衫躯干（两档硬边阴影 + 迎风翻动衣摆，闭合流畅不穿模）
      const flutter = Math.sin(celTick * 1.45) * 7 * sc;
      const shX = 16 * sc;
      const shY = -278 * sc + bob;
      g.beginPath();
      g.moveTo(hipX - 18 * sc, hipY + 4 * sc);
      g.quadraticCurveTo(hipX - 42 * sc, hipY - 14 * sc + flutter, hipX - 30 * sc, hipY - 40 * sc);
      g.lineTo(shX - 20 * sc, shY - 8 * sc);
      g.lineTo(shX + 24 * sc, shY + 6 * sc);
      g.lineTo(hipX + 26 * sc, hipY - 2 * sc);
      g.closePath();
      g.fillStyle = "#F4F6F9";
      g.fill();
      // 硬边阴影半面（赛璐璐标志性 2-tone cel shade）
      g.save();
      g.clip();
      g.fillStyle = "#BDC9D6";
      g.beginPath();
      g.moveTo(hipX - 60 * sc, hipY - 16 * sc);
      g.lineTo(shX - 4 * sc, shY + 6 * sc);
      g.lineTo(hipX + 4 * sc, hipY + 26 * sc);
      g.lineTo(hipX - 60 * sc, hipY + 26 * sc);
      g.closePath();
      g.fill();
      g.restore();
      g.strokeStyle = ink;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(hipX - 18 * sc, hipY + 4 * sc);
      g.quadraticCurveTo(hipX - 42 * sc, hipY - 14 * sc + flutter, hipX - 30 * sc, hipY - 40 * sc);
      g.lineTo(shX - 20 * sc, shY - 8 * sc);
      g.lineTo(shX + 24 * sc, shY + 6 * sc);
      g.lineTo(hipX + 26 * sc, hipY - 2 * sc);
      g.closePath();
      g.stroke();

      // 前侧腿
      drawRiderLeg(0, "#F0C39E", "#2D3C52", "#475569");

      // 前臂伸向车把
      const elbowX = shX + 36 * sc;
      const elbowY = shY + 46 * sc;
      const handX = stemX + 4 * sc;
      const handY = stemY - 32 * sc;
      g.strokeStyle = ink;
      g.lineWidth = 22 * sc;
      g.beginPath(); g.moveTo(shX + 12 * sc, shY + 8 * sc); g.lineTo(elbowX, elbowY); g.lineTo(handX, handY); g.stroke();
      g.strokeStyle = "#F0C39E";
      g.lineWidth = 15 * sc;
      g.beginPath(); g.moveTo(elbowX, elbowY); g.lineTo(handX, handY); g.stroke();
      g.strokeStyle = "#F4F6F9";
      g.lineWidth = 18 * sc;
      g.beginPath(); g.moveTo(shX + 12 * sc, shY + 8 * sc); g.lineTo(elbowX - 6 * sc, elbowY - 8 * sc); g.stroke();

      // 少年头部与迎风短发（封闭锐利黑线 + 硬边平涂）
      const headX = shX + 26 * sc;
      const headY = shY - 38 * sc + bob * 0.4;
      // 脖颈
      g.fillStyle = "#D7A984";
      g.strokeStyle = ink;
      g.lineWidth = lw * 0.85;
      g.fillRect(shX + 2 * sc, shY - 22 * sc, 20 * sc, 24 * sc);
      g.strokeRect(shX + 2 * sc, shY - 22 * sc, 20 * sc, 24 * sc);
      // 脸部轮廓
      g.beginPath();
      g.arc(headX, headY, Math.max(0, 30 * sc), 0, Math.PI * 2);
      g.fillStyle = "#F2C6A0";
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = lw;
      g.stroke();
      // 黑色短发（迎风尖角微颤）
      const hairWave = Math.sin(celTick * 1.9) * 5 * sc;
      g.beginPath();
      g.moveTo(headX - 30 * sc, headY + 4 * sc);
      g.lineTo(headX - 48 * sc, headY - 8 * sc + hairWave);
      g.lineTo(headX - 36 * sc, headY - 26 * sc + hairWave * 0.5);
      g.lineTo(headX - 18 * sc, headY - 38 * sc);
      g.lineTo(headX + 12 * sc, headY - 36 * sc);
      g.lineTo(headX + 32 * sc, headY - 18 * sc);
      g.lineTo(headX + 16 * sc, headY - 14 * sc);
      g.lineTo(headX + 4 * sc, headY - 6 * sc);
      g.lineTo(headX - 16 * sc, headY - 10 * sc);
      g.closePath();
      g.fillStyle = "#1E2631";
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = lw * 0.9;
      g.stroke();
      // 眼睛
      g.fillStyle = "#11161E";
      g.beginPath();
      g.ellipse(headX + 18 * sc, headY + 2 * sc, 3.2 * sc, 4.8 * sc, 0, 0, Math.PI * 2);
      g.fill();

      g.restore();
    }

    // 前景草叶透明片（高速扫过 bottom edge）
    function drawForegroundGrass(scrollX) {
      const span = 260 * u;
      const off = scrollX % span;
      g.fillStyle = dusk ? "#23302A" : "#244030";
      for (let x = -off - span; x < w + span; x += span) {
        g.beginPath();
        g.moveTo(x + 20 * u, h + 10 * u);
        g.quadraticCurveTo(x + 12 * u, h - 78 * u, x - 24 * u, h - 122 * u);
        g.quadraticCurveTo(x + 30 * u, h - 72 * u, x + 52 * u, h + 10 * u);
        g.closePath();
        g.fill();

        g.beginPath();
        g.moveTo(x + 110 * u, h + 10 * u);
        g.quadraticCurveTo(x + 120 * u, h - 62 * u, x + 150 * u, h - 98 * u);
        g.quadraticCurveTo(x + 132 * u, h - 50 * u, x + 138 * u, h + 10 * u);
        g.closePath();
        g.fill();
      }
    }

    return {
      facts: () => ({ layers: 4, parallax: true }),
      seek(t) {
        const roadTopY = tall ? h * 0.68 : h * 0.68;
        const horizonY = tall ? h * 0.50 : h * 0.54;

        // Layer 0: 天空渐变 + 极慢远云（0.12×）
        const sky = g.createLinearGradient(0, 0, 0, horizonY + 80 * u);
        sky.addColorStop(0, pal.skyTop);
        sky.addColorStop(0.62, pal.skyMid);
        sky.addColorStop(1, pal.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);

        const cloudScroll = t * 28 * speedMul * u;
        const cSpan = w * 1.1;
        for (let i = -1; i <= 1; i++) {
          drawCloudCluster(i * cSpan + w * 0.38 - (cloudScroll % cSpan), (tall ? h * 0.28 : h * 0.30), (tall ? 1.2 : 1.15) * u);
          drawCloudCluster(i * cSpan + w * 0.85 - (cloudScroll * 0.7 % cSpan), (tall ? h * 0.38 : h * 0.38), (tall ? 0.92 : 0.88) * u);
        }

        // Layer 1: 远山与中景石墙电线杆（0.45×）
        drawFarHills(t * 72 * speedMul * u, horizonY);
        drawMidground(t * 175 * speedMul * u, roadTopY);

        // 路面平铺
        g.fillStyle = pal.road;
        g.fillRect(0, roadTopY, w, h - roadTopY);
        g.fillStyle = pal.curb;
        g.fillRect(0, roadTopY, w, 16 * u);
        // 公路白虚线（与中景速度匹配产生前移错觉）
        const dashSpan = 220 * u;
        const dOff = (t * 410 * speedMul * u) % dashSpan;
        g.fillStyle = "rgba(248,246,238,0.82)";
        for (let x = -dOff - dashSpan; x < w + dashSpan; x += dashSpan) {
          g.fillRect(x, roadTopY + (tall ? 132 : 112) * u, 118 * u, 12 * u);
        }

        // Layer 2: 透明赛璐璐动层 — 一拍二（12fps）角色帧动（加 1e-6 避免浮点边界跳变）
        const celTick = Math.floor(t * 12 + 1e-6);
        const qt = celTick / 12;
        const cx = w * (tall ? 0.46 : 0.42);
        const sc = (tall ? 1.18 : 1.08) * u;
        drawCelCyclist(cx, roadTopY + (tall ? 128 : 108) * u, sc, qt * 5.2 * speedMul, celTick);

        // Layer 3: 前景草丛快速擦过（1.8×）
        drawForegroundGrass(t * 680 * speedMul * u);

        // 极轻复古颗粒（固定索引确定性绘制，避免频闪失真）
        g.fillStyle = "rgba(255,250,240,0.06)";
        for (let i = 0; i < 120; i++) {
          const gx = hash(i, 3) * w;
          const gy = hash(i, 4) * h;
          g.fillRect(gx, gy, Math.max(1.5, 2 * u), Math.max(1.5, 2 * u));
        }

        // 精巧分层角标
        if (showHint) {
          const pad = 38 * u;
          const boxW = tall ? 290 * u : 316 * u;
          const boxH = 112 * u;
          g.fillStyle = "rgba(18,24,32,0.72)";
          g.beginPath();
          g.roundRect(pad, pad, boxW, boxH, 14 * u);
          g.fill();
          g.fillStyle = "#F4F7FA";
          g.font = `900 ${20 * u}px "Noto Sans SC"`;
          g.textAlign = "left";
          g.textBaseline = "top";
          g.fillText("赛璐璐四层视差叠拍", pad + 18 * u, pad + 14 * u);
          g.font = `400 ${17 * u}px "Noto Sans SC"`;
          g.fillStyle = "#B8D4EA";
          g.fillText("远云 0.1× · 中景水粉 0.5×", pad + 18 * u, pad + 48 * u);
          g.fillStyle = "#FFD166";
          g.fillText("透明角色 12fps · 前景 1.8×", pad + 18 * u, pad + 76 * u);
        }
      },
    };
  },
});
