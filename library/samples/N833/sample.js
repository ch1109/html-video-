/* N833 微缩黏土实景搭拍 — 确定性离线 Canvas 2D 样片（支持 16:9 与 9:16） */
AVSLook.sample("N833", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const fps = parseInt(p.fps || "12", 10) || 12;
    const strongTex = (p.texture || "on") === "on";
    const lampMode = p.lampWarmth || "amber";
    const pal = lampMode === "twilight"
      ? { wall: "#B48C56", wallDark: "#6A4E33", sky: "#26324A", lampCore: "#FFF4D2", lampGlow: "rgba(255,180,82,0.42)", step: "#7B6B5F" }
      : lampMode === "cream"
        ? { wall: "#D8BC86", wallDark: "#91744B", sky: "#5B4A3C", lampCore: "#FFFDF2", lampGlow: "rgba(255,232,175,0.40)", step: "#9C8B7B" }
        : { wall: "#CFA55D", wallDark: "#825B34", sky: "#4B3A32", lampCore: "#FFF5CE", lampGlow: "rgba(255,182,78,0.46)", step: "#8E7A68" };

    function hash(n, s) {
      const x = Math.sin(n * 91.3 + s * 47.7) * 43758.5453;
      return x - Math.floor(x);
    }

    // 预渲染浅景深柔焦远巷背景（用多层半透明渐变圆盘模拟微距光学焦外，零动态 blur）
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bg = bgCanvas.getContext("2d");
    bg.fillStyle = pal.sky;
    bg.fillRect(0, 0, w, h);

    // 焦外远巷建筑色块
    const alleyGrad = bg.createLinearGradient(0, 0, w, h);
    alleyGrad.addColorStop(0, pal.wallDark);
    alleyGrad.addColorStop(0.6, lampMode === "twilight" ? "#3A4660" : "#6D5442");
    alleyGrad.addColorStop(1, "#3A2B22");
    bg.fillStyle = alleyGrad;
    bg.fillRect(0, 0, w, h);

    // 柔和焦外灯斑 Bokeh
    for (let i = 0; i < 16; i++) {
      const bx = w * (0.48 + hash(i, 1) * 0.48);
      const by = h * (0.14 + hash(i, 2) * 0.56);
      const br = (36 + hash(i, 3) * 84) * u;
      const gr = bg.createRadialGradient(bx, by, 0, bx, by, Math.max(1, br));
      gr.addColorStop(0, i % 3 === 0 ? "rgba(255,212,128,0.22)" : "rgba(220,164,102,0.12)");
      gr.addColorStop(1, "rgba(255,200,120,0)");
      bg.fillStyle = gr;
      bg.beginPath();
      bg.arc(bx, by, Math.max(0, br), 0, Math.PI * 2);
      bg.fill();
    }

    const wallW = tall ? w * 0.88 : w * 0.62;
    const groundY = tall ? h * 0.72 : h * 0.74;

    // 右侧远景模糊房屋轮廓（消除生硬直线接缝，强化微距巷道纵深）
    bg.fillStyle = lampMode === "twilight" ? "#323D54" : "#5B4435";
    bg.beginPath();
    bg.moveTo(wallW - 18 * u, h * 0.16);
    bg.lineTo(w, h * 0.24);
    bg.lineTo(w, groundY);
    bg.lineTo(wallW - 18 * u, groundY);
    bg.closePath();
    bg.fill();
    bg.fillStyle = lampMode === "twilight" ? "#45393C" : "#7D5B42";
    bg.beginPath();
    bg.moveTo(wallW + 64 * u, h * 0.28);
    bg.lineTo(w, h * 0.20);
    bg.lineTo(w, groundY);
    bg.lineTo(wallW + 64 * u, groundY);
    bg.closePath();
    bg.fill();
    // 远巷模糊暖窗
    for (const [wx, wy, ww, wh] of [[0.72, 0.34, 62, 76], [0.85, 0.30, 56, 70], [0.76, 0.52, 46, 54]]) {
      bg.fillStyle = "rgba(255,204,122,0.18)";
      bg.beginPath();
      bg.roundRect(w * wx, h * wy, ww * u, wh * u, 14 * u);
      bg.fill();
    }

    // 左侧手搓赭黄泥墙主体
    const wallGrad = bg.createLinearGradient(0, 0, wallW, h * 0.9);
    wallGrad.addColorStop(0, pal.wall);
    wallGrad.addColorStop(0.7, pal.wallDark);
    bg.fillStyle = wallGrad;
    bg.beginPath();
    bg.moveTo(0, 0);
    bg.lineTo(wallW, 0);
    bg.quadraticCurveTo(wallW - 14 * u, h * 0.35, wallW + 8 * u, h * 0.78);
    bg.lineTo(0, h * 0.88);
    bg.closePath();
    bg.fill();

    // 凹凸泥墙手捏起伏阴影斑点
    for (let i = 0; i < 180; i++) {
      const x = hash(i, 5) * wallW;
      const y = hash(i, 6) * h * 0.82;
      const rx = (12 + hash(i, 7) * 28) * u;
      const ry = (8 + hash(i, 8) * 18) * u;
      bg.fillStyle = i % 2 === 0 ? "rgba(255,244,210,0.06)" : "rgba(62,38,18,0.08)";
      bg.beginPath();
      bg.ellipse(x, y, rx, ry, hash(i, 9) * Math.PI, 0, Math.PI * 2);
      bg.fill();
    }

    // 手搓砖石巷地面
    bg.fillStyle = "#524136";
    bg.fillRect(0, groundY, w, h - groundY);
    for (let row = 0; row < 5; row++) {
      const ry = groundY + row * 48 * u;
      const brickW = (92 + row * 18) * u;
      for (let col = -1; col < Math.ceil(w / brickW) + 1; col++) {
        const bx = col * brickW + (row % 2) * brickW * 0.45;
        bg.fillStyle = (row + col) % 2 === 0 ? "#857161" : "#766355";
        bg.beginPath();
        bg.roundRect(bx + 4 * u, ry + 4 * u, brickW - 8 * u, 38 * u, 10 * u);
        bg.fill();
        bg.fillStyle = "rgba(255,236,204,0.10)";
        bg.beginPath();
        bg.roundRect(bx + 10 * u, ry + 8 * u, brickW - 22 * u, 10 * u, 5 * u);
        bg.fill();
      }
    }

    // 圆形哑光陶土木门
    const doorX = tall ? w * 0.30 : w * 0.28;
    const doorW = 216 * u;
    const doorH = 380 * u;
    const doorY = groundY - doorH + 10 * u;
    // 门框泥条
    bg.fillStyle = "#62432F";
    bg.beginPath();
    bg.roundRect(doorX - 18 * u, doorY - 18 * u, doorW + 36 * u, doorH + 22 * u, [22 * u, 22 * u, 6 * u, 6 * u]);
    bg.fill();
    // 门板
    bg.fillStyle = "#7D5438";
    bg.beginPath();
    bg.roundRect(doorX, doorY, doorW, doorH, [16 * u, 16 * u, 4 * u, 4 * u]);
    bg.fill();
    bg.strokeStyle = "rgba(42,26,16,0.45)";
    bg.lineWidth = Math.max(1.5, 3 * u);
    for (let i = 1; i < 4; i++) {
      bg.beginPath();
      bg.moveTo(doorX + (doorW * i) / 4, doorY + 12 * u);
      bg.lineTo(doorX + (doorW * i) / 4, doorY + doorH - 6 * u);
      bg.stroke();
    }
    // 门旁空白黏土门牌（无字）
    bg.fillStyle = "#CCB084";
    bg.beginPath();
    bg.roundRect(doorX - 128 * u, doorY + 86 * u, 88 * u, 68 * u, 14 * u);
    bg.fill();
    bg.fillStyle = "rgba(70,46,24,0.28)";
    bg.beginPath(); bg.arc(doorX - 114 * u, doorY + 100 * u, 4 * u, 0, Math.PI * 2); bg.fill();
    bg.beginPath(); bg.arc(doorX - 54 * u, doorY + 100 * u, 4 * u, 0, Math.PI * 2); bg.fill();

    // 台阶（双层圆润手搓黏土块）
    bg.fillStyle = pal.step;
    bg.beginPath();
    bg.roundRect(doorX - 42 * u, groundY - 22 * u, doorW + 84 * u, 44 * u, 14 * u);
    bg.fill();
    bg.fillStyle = "#9D8B7A";
    bg.beginPath();
    bg.roundRect(doorX - 66 * u, groundY + 16 * u, doorW + 132 * u, 42 * u, 14 * u);
    bg.fill();

    // 门口陶土花盆与圆润黏土叶片
    function drawPot(px, py, sc) {
      bg.fillStyle = "#A95B3B";
      bg.beginPath();
      bg.moveTo(px - 28 * sc, py);
      bg.lineTo(px + 28 * sc, py);
      bg.lineTo(px + 21 * sc, py + 48 * sc);
      bg.lineTo(px - 21 * sc, py + 48 * sc);
      bg.closePath();
      bg.fill();
      bg.fillStyle = "#BE6B48";
      bg.beginPath();
      bg.roundRect(px - 33 * sc, py - 10 * sc, 66 * sc, 16 * sc, 8 * sc);
      bg.fill();
      bg.fillStyle = "#4A7846";
      for (const [ox, oy, ang] of [[-16, -24, -0.5], [0, -34, 0], [18, -22, 0.5]]) {
        bg.save();
        bg.translate(px + ox * sc, py + oy * sc);
        bg.rotate(ang);
        bg.beginPath();
        bg.ellipse(0, 0, 12 * sc, 20 * sc, 0, 0, Math.PI * 2);
        bg.fill();
        bg.restore();
      }
    }
    drawPot(doorX - 46 * u, groundY - 38 * u, 0.96 * u);
    drawPot(doorX + doorW + 46 * u, groundY - 26 * u, 0.85 * u);

    // 细微指印曲线辅助绘制
    function drawThumbprint(cx, cy, sc, seed) {
      const alpha = strongTex ? 0.16 : 0.06;
      g.strokeStyle = `rgba(28,20,16,${alpha})`;
      g.lineWidth = Math.max(0.8, 1.3 * u);
      for (let r = 1; r <= 3; r++) {
        g.beginPath();
        g.arc(cx, cy, Math.max(0, r * 6 * sc), seed * 0.7, seed * 0.7 + Math.PI * 1.15);
        g.stroke();
      }
    }

    // 圆润手工彩泥信差人偶
    function drawClayPostman(px, py, sc, k, rock, wave, squish) {
      g.save();
      g.translate(px, py);
      g.scale(1 + squish * 0.035, 1 - squish * 0.035);
      g.rotate(rock * 0.045);

      // 柔和地面软影
      g.fillStyle = "rgba(30,20,14,0.34)";
      g.beginPath();
      g.ellipse(0, 6 * sc, 74 * sc, 16 * sc, 0, 0, Math.PI * 2);
      g.fill();

      // 短圆棕色黏土靴子
      g.fillStyle = "#543B2C";
      g.beginPath(); g.roundRect(-48 * sc, -24 * sc, 42 * sc, 28 * sc, 12 * sc); g.fill();
      g.beginPath(); g.roundRect(6 * sc, -24 * sc, 42 * sc, 28 * sc, 12 * sc); g.fill();

      // 蓝灰色哑光黏土大衣
      const coatGrad = g.createRadialGradient(-24 * sc, -135 * sc, 10 * sc, 0, -90 * sc, 120 * sc);
      coatGrad.addColorStop(0, "#4B6D88");
      coatGrad.addColorStop(1, "#2A4054");
      g.fillStyle = coatGrad;
      g.beginPath();
      g.moveTo(-64 * sc, -18 * sc);
      g.quadraticCurveTo(-78 * sc, -130 * sc, -48 * sc, -172 * sc);
      g.lineTo(48 * sc, -172 * sc);
      g.quadraticCurveTo(78 * sc, -130 * sc, 64 * sc, -18 * sc);
      g.closePath();
      g.fill();

      // 衣服上的微弱指印
      drawThumbprint(-28 * sc, -108 * sc, sc, k * 0.9);
      drawThumbprint(22 * sc, -78 * sc, sc * 0.85, k * 1.1 + 2);

      // 铜纽扣
      g.fillStyle = "#C89B54";
      for (const by of [-126, -92, -58]) {
        g.beginPath(); g.arc(4 * sc, by * sc, Math.max(0, 6.2 * sc), 0, Math.PI * 2); g.fill();
      }

      // 皮质斜挎邮包与露出信封
      g.strokeStyle = "#6F482D";
      g.lineWidth = Math.max(4, 12 * sc);
      g.beginPath();
      g.moveTo(-42 * sc, -162 * sc);
      g.lineTo(38 * sc, -66 * sc);
      g.stroke();
      g.fillStyle = "#8C5835";
      g.beginPath();
      g.roundRect(14 * sc, -84 * sc, 68 * sc, 54 * sc, 12 * sc);
      g.fill();
      // 信封露出角
      g.save();
      g.translate(48 * sc, -84 * sc);
      g.rotate(0.18 + Math.sin(k * 0.6) * 0.04);
      g.fillStyle = "#F5EDE0";
      g.beginPath();
      g.roundRect(-22 * sc, -26 * sc, 44 * sc, 30 * sc, 4 * sc);
      g.fill();
      g.restore();

      // 左侧摆动圆手
      g.save();
      g.translate(-56 * sc, -148 * sc);
      g.rotate(-0.35 + Math.sin(k * 0.4) * 0.08);
      g.fillStyle = "#3E5D77";
      g.beginPath(); g.roundRect(-16 * sc, 0, 32 * sc, 66 * sc, 16 * sc); g.fill();
      g.fillStyle = "#E8BFA2";
      g.beginPath(); g.arc(0, 72 * sc, Math.max(0, 16 * sc), 0, Math.PI * 2); g.fill();
      g.restore();

      // 右侧举起招呼手（随一拍二节奏轻微抬起递信）
      g.save();
      g.translate(54 * sc, -146 * sc);
      g.rotate(-0.35 - wave * 1.15);
      g.fillStyle = "#3B5972";
      g.beginPath(); g.roundRect(-16 * sc, 0, 32 * sc, 68 * sc, 16 * sc); g.fill();
      g.fillStyle = "#ECC3A6";
      g.beginPath(); g.arc(0, 74 * sc, Math.max(0, 16 * sc), 0, Math.PI * 2); g.fill();
      g.restore();

      // 圆润头部（微微歪头）
      g.save();
      g.translate(0, -182 * sc);
      g.rotate(rock * 0.065);
      const headGrad = g.createRadialGradient(-18 * sc, -64 * sc, 10 * sc, 0, -40 * sc, 72 * sc);
      headGrad.addColorStop(0, "#F6D5BC");
      headGrad.addColorStop(1, "#CFA182");
      g.fillStyle = headGrad;
      g.beginPath();
      g.arc(0, -46 * sc, Math.max(0, 56 * sc), 0, Math.PI * 2);
      g.fill();
      drawThumbprint(-26 * sc, -30 * sc, sc * 0.72, k * 0.7 + 1);
      // 暖红腮红
      g.fillStyle = "rgba(218,116,96,0.34)";
      g.beginPath(); g.ellipse(-28 * sc, -34 * sc, 14 * sc, 9 * sc, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(28 * sc, -34 * sc, 14 * sc, 9 * sc, 0, 0, Math.PI * 2); g.fill();
      // 黑豆眼、圆鼻头与浅笑
      g.fillStyle = "#221814";
      g.beginPath(); g.arc(-18 * sc, -50 * sc, Math.max(0, 5.2 * sc), 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(18 * sc, -50 * sc, Math.max(0, 5.2 * sc), 0, Math.PI * 2); g.fill();
      g.fillStyle = "#DDAB8E";
      g.beginPath(); g.arc(0, -40 * sc, Math.max(0, 9 * sc), 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#4A2E22";
      g.lineWidth = Math.max(1.5, 2.8 * sc);
      g.lineCap = "round";
      g.beginPath(); g.arc(0, -34 * sc, Math.max(0, 14 * sc), 0.25, Math.PI - 0.25); g.stroke();

      // 手工红色报童帽（带帽檐微滞后晃动）
      g.save();
      g.translate(0, -76 * sc);
      g.rotate(Math.sin((k - 1) * 0.45) * 0.055);
      const capGrad = g.createRadialGradient(-18 * sc, -24 * sc, 6 * sc, 0, -10 * sc, 72 * sc);
      capGrad.addColorStop(0, "#D95645");
      capGrad.addColorStop(1, "#9B3328");
      g.fillStyle = capGrad;
      g.beginPath();
      g.ellipse(0, -10 * sc, 62 * sc, 34 * sc, -0.06, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#8C2D23";
      g.beginPath();
      g.ellipse(8 * sc, 8 * sc, 58 * sc, 16 * sc, -0.05, 0, Math.PI);
      g.fill();
      drawThumbprint(12 * sc, -22 * sc, sc * 0.78, k * 1.3);
      g.restore();

      g.restore();
      g.restore();
    }

    return {
      facts: () => ({ fps, handmadeTexture: strongTex }),
      seek(t) {
        const k = Math.floor(t * fps + 1e-6);
        const qt = clamp(k / fps, 0, 5.0);
        g.drawImage(bgCanvas, 0, 0);

        // 一拍二呼吸起伏与举手招呼动作
        const rock = Math.sin(qt * Math.PI * 0.8);
        const wave = qt > 1.2 && qt < 3.8 ? Math.sin(((qt - 1.2) / 2.6) * Math.PI) : 0;
        const squish = Math.sin(qt * Math.PI * 1.6);

        const px = doorX + doorW * 0.56 + rock * 8 * u;
        const py = groundY - 12 * u;
        drawClayPostman(px, py, (tall ? 1.12 : 1.06) * u, k, rock, wave, squish);

        // 门口上方微型实体暖光街灯（柔和光晕呼吸）
        const lx = doorX + doorW * 0.58;
        const ly = doorY - 72 * u;
        const pulse = 0.94 + Math.sin(qt * Math.PI * 1.2) * 0.08;
        const gRad = 260 * u * pulse;
        const halo = g.createRadialGradient(lx, ly, 8 * u, lx, ly, Math.max(1, gRad));
        halo.addColorStop(0, pal.lampGlow);
        halo.addColorStop(0.55, pal.lampGlow.replace(/[\d.]+\)$/, "0.14)"));
        halo.addColorStop(1, "rgba(255,182,78,0)");
        g.fillStyle = halo;
        g.beginPath();
        g.arc(lx, ly, Math.max(0, gRad), 0, Math.PI * 2);
        g.fill();

        // 灯臂与圆球灯泡
        g.strokeStyle = "#3E2D24";
        g.lineWidth = Math.max(4, 9 * u);
        g.beginPath();
        g.moveTo(lx - 42 * u, ly - 32 * u);
        g.quadraticCurveTo(lx, ly - 48 * u, lx, ly - 24 * u);
        g.stroke();
        g.fillStyle = pal.lampCore;
        g.beginPath();
        g.arc(lx, ly, Math.max(0, 26 * u), 0, Math.PI * 2);
        g.fill();

        // 柔和微距浅景深暗角
        const vig = g.createRadialGradient(px, py - 120 * u, Math.min(w, h) * 0.24, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        vig.addColorStop(0, "rgba(255,244,210,0)");
        vig.addColorStop(1, "rgba(24,14,10,0.42)");
        g.fillStyle = vig;
        g.fillRect(0, 0, w, h);

        // 左上极简标签
        const pad = 38 * u;
        g.fillStyle = "rgba(38,24,16,0.72)";
        g.beginPath();
        g.roundRect(pad, pad, 272 * u, 48 * u, 24 * u);
        g.fill();
        g.fillStyle = "#FDF4E3";
        g.font = `900 ${20 * u}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(`微缩黏土 · 一拍${fps === 8 ? "三" : "二"}`, pad + 22 * u, pad + 24 * u);
        g.font = `400 ${18 * u}px "Noto Sans SC"`;
        g.fillStyle = "#F4C97A";
        g.textAlign = "right";
        g.fillText(`${fps}fps`, pad + 250 * u, pad + 24 * u);
      },
    };
  },
});
