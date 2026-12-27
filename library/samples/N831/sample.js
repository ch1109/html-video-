/* N831 剪纸定格动画 — 确定性离线 Canvas 2D 样片（支持 16:9 与 9:16） */
AVSLook.sample("N831", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const paletteMap = {
      linen: { bg: "#D7CCBA", weaveA: "rgba(92,72,48,0.06)", weaveB: "rgba(255,250,240,0.09)" },
      kraft: { bg: "#C8AA82", weaveA: "rgba(74,48,24,0.08)", weaveB: "rgba(255,244,224,0.08)" },
      sage: { bg: "#C5CEC0", weaveA: "rgba(52,66,54,0.06)", weaveB: "rgba(248,252,244,0.08)" },
    };
    const pal = paletteMap[p.bgTone] || paletteMap.linen;
    const fps = parseInt(p.fps || "12", 10) || 12;
    const showEdge = (p.paperEdge || "on") === "on";

    function hash(n, salt) {
      const x = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453123;
      return x - Math.floor(x);
    }

    // 预烘焙静态粗织布台面，确保像素确定且渲染高速
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bg = bgCanvas.getContext("2d");
    bg.fillStyle = pal.bg;
    bg.fillRect(0, 0, w, h);
    const step = Math.max(4, Math.round(7 * u));
    for (let y = 0; y < h; y += step) {
      bg.fillStyle = (Math.floor(y / step) % 2 === 0) ? pal.weaveA : pal.weaveB;
      bg.fillRect(0, y, w, Math.max(1, step * 0.42));
    }
    for (let x = 0; x < w; x += step) {
      bg.fillStyle = (Math.floor(x / step) % 2 === 0) ? pal.weaveA : pal.weaveB;
      bg.fillRect(x, 0, Math.max(1, step * 0.42), h);
    }
    // 纸纤维微点
    for (let i = 0; i < 650; i++) {
      const fx = hash(i, 1) * w;
      const fy = hash(i, 2) * h;
      const len = (3 + hash(i, 3) * 8) * u;
      const ang = hash(i, 4) * Math.PI;
      bg.strokeStyle = i % 3 === 0 ? "rgba(255,250,240,0.16)" : "rgba(70,54,36,0.09)";
      bg.lineWidth = Math.max(1, 1.2 * u);
      bg.beginPath();
      bg.moveTo(fx, fy);
      bg.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      bg.stroke();
    }
    // 柔和四周暗角
    const vig = bg.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(255,248,236,0.06)");
    vig.addColorStop(1, "rgba(56,40,24,0.16)");
    bg.fillStyle = vig;
    bg.fillRect(0, 0, w, h);

    // 纸片通用绘制函数：偏移实体薄阴影 + 可选白茬切边
    function drawCutout(drawPath, fill, shadowOffset = 5, edge = showEdge) {
      const off = shadowOffset * u;
      g.save();
      g.translate(off * 0.65, off);
      drawPath();
      g.fillStyle = "rgba(38,26,14,0.22)";
      g.fill();
      g.restore();

      g.save();
      drawPath();
      g.fillStyle = fill;
      g.fill();
      if (edge) {
        g.strokeStyle = "rgba(252,248,240,0.72)";
        g.lineWidth = Math.max(1.2, 2.2 * u);
        g.stroke();
      }
      g.restore();
    }

    function drawPineTree(cx, baseY, sc, tiltDeg) {
      g.save();
      g.translate(cx, baseY);
      g.rotate((tiltDeg * Math.PI) / 180);
      // 树干
      drawCutout(() => {
        g.beginPath();
        g.rect(-14 * sc, -90 * sc, 28 * sc, 92 * sc);
      }, "#734D32", 4);
      // 三层叠压彩卡树冠
      const layers = [
        { y: -62, w: 120, h: 120, col: "#256645" },
        { y: -138, w: 98, h: 112, col: "#2F7D55" },
        { y: -210, w: 72, h: 102, col: "#3F9468" },
      ];
      for (const L of layers) {
        drawCutout(() => {
          g.beginPath();
          g.moveTo(0, (L.y - L.h) * sc);
          g.quadraticCurveTo(L.w * 0.35 * sc, (L.y - L.h * 0.35) * sc, L.w * sc, L.y * sc);
          g.lineTo(L.w * 0.55 * sc, (L.y - 8) * sc);
          g.lineTo(L.w * 0.25 * sc, (L.y + 8) * sc);
          g.lineTo(0, (L.y - 4) * sc);
          g.lineTo(-L.w * 0.25 * sc, (L.y + 8) * sc);
          g.lineTo(-L.w * 0.55 * sc, (L.y - 8) * sc);
          g.lineTo(-L.w * sc, L.y * sc);
          g.quadraticCurveTo(-L.w * 0.35 * sc, (L.y - L.h * 0.35) * sc, 0, (L.y - L.h) * sc);
          g.closePath();
        }, L.col, 5);
      }
      g.restore();
    }

    function drawCloud(cx, cy, sc) {
      g.save();
      g.translate(cx, cy);
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-105 * sc, 18 * sc);
        g.lineTo(105 * sc, 18 * sc);
        g.arc(72 * sc, -4 * sc, Math.max(0, 34 * sc), 0.3, Math.PI * 1.48, true);
        g.arc(14 * sc, -22 * sc, Math.max(0, 46 * sc), 0.15, Math.PI * 1.05, true);
        g.arc(-44 * sc, -10 * sc, Math.max(0, 34 * sc), -0.3, Math.PI * 1.15, true);
        g.arc(-78 * sc, 0, Math.max(0, 24 * sc), -0.5, Math.PI * 0.9, true);
        g.closePath();
      }, "#F5EFE3", 5);
      g.restore();
    }

    function drawTuft(cx, cy, sc) {
      drawCutout(() => {
        g.beginPath();
        g.moveTo(cx - 26 * sc, cy);
        g.lineTo(cx - 34 * sc, cy - 30 * sc);
        g.lineTo(cx - 10 * sc, cy - 10 * sc);
        g.lineTo(cx, cy - 42 * sc);
        g.lineTo(cx + 12 * sc, cy - 10 * sc);
        g.lineTo(cx + 34 * sc, cy - 28 * sc);
        g.lineTo(cx + 24 * sc, cy);
        g.closePath();
      }, "#B8A586", 3);
    }

    function drawBridge(cx, baseY, sc) {
      g.save();
      g.translate(cx, baseY);
      // 河道纸带
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-68 * sc, 210 * sc);
        g.bezierCurveTo(-18 * sc, 110 * sc, 60 * sc, 60 * sc, 125 * sc, -24 * sc);
        g.lineTo(25 * sc, -30 * sc);
        g.bezierCurveTo(-40 * sc, 55 * sc, -120 * sc, 110 * sc, -172 * sc, 210 * sc);
        g.closePath();
      }, "#BEA889", 3);

      // 拱桥栏杆后立柱
      for (const rx of [-115, -60, 0, 60, 115]) {
        const ry = -Math.cos((rx / 145) * 1.15) * 44 * sc;
        drawCutout(() => {
          g.beginPath();
          g.rect((rx - 5) * sc, ry - 48 * sc, 10 * sc, 58 * sc);
        }, "#8D5A3B", 3);
      }
      // 上弧栏杆
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-140 * sc, -18 * sc);
        g.quadraticCurveTo(0, -104 * sc, 140 * sc, -18 * sc);
        g.lineTo(140 * sc, -6 * sc);
        g.quadraticCurveTo(0, -90 * sc, -140 * sc, -6 * sc);
        g.closePath();
      }, "#9E6A49", 3);
      // 拱桥主体
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-148 * sc, 34 * sc);
        g.quadraticCurveTo(0, -64 * sc, 148 * sc, 34 * sc);
        g.lineTo(148 * sc, 58 * sc);
        g.quadraticCurveTo(0, -24 * sc, -148 * sc, 58 * sc);
        g.closePath();
      }, "#B87C56", 5);
      // 木板接缝刻线
      g.strokeStyle = "rgba(68,40,22,0.45)";
      g.lineWidth = Math.max(1, 2 * u);
      for (let i = -5; i <= 5; i++) {
        const t = i / 6;
        const bx = t * 135 * sc;
        const by = -Math.cos(t * 1.3) * 16 * sc;
        g.beginPath();
        g.moveTo(bx, by + 12 * sc);
        g.lineTo(bx + t * 8 * sc, by + 38 * sc);
        g.stroke();
      }
      g.restore();
    }

    // 纸片关节小狐狸（每块肢体独立绘制 + 小黄铜暗扣圆点）
    function drawBrad(x, y, sc) {
      g.beginPath();
      g.arc(x, y, Math.max(0, 3.8 * sc), 0, Math.PI * 2);
      g.fillStyle = "#B88C46";
      g.fill();
      g.strokeStyle = "#5B421B";
      g.lineWidth = Math.max(0.8, 1.2 * sc);
      g.stroke();
    }

    function drawFox(fx, fy, sc, phase, wag, earPerk) {
      g.save();
      g.translate(fx, fy);
      const bob = Math.abs(Math.sin(phase)) * 6 * sc;
      g.translate(0, -bob);

      const swingA = Math.sin(phase) * 0.42;
      const swingB = -swingA;
      const legLen = 84 * sc;

      // 后侧两条腿（颜色略深体现叠压层级）
      function drawLeg(hipX, hipY, ang, col) {
        g.save();
        g.translate(hipX * sc, hipY * sc);
        g.rotate(ang);
        drawCutout(() => {
          g.beginPath();
          g.moveTo(-14 * sc, -8 * sc);
          g.quadraticCurveTo(15 * sc, -4 * sc, 11 * sc, legLen * 0.56);
          g.lineTo(15 * sc, legLen);
          g.lineTo(-4 * sc, legLen);
          g.quadraticCurveTo(-18 * sc, legLen * 0.58, -14 * sc, -8 * sc);
          g.closePath();
        }, col, 4);
        // 深棕小爪袜
        drawCutout(() => {
          g.beginPath();
          g.moveTo(-6 * sc, legLen * 0.72);
          g.lineTo(12 * sc, legLen * 0.72);
          g.lineTo(18 * sc, legLen);
          g.lineTo(-4 * sc, legLen);
          g.closePath();
        }, "#523B2B", 2, false);
        drawBrad(0, 0, sc);
        g.restore();
      }

      drawLeg(-44, 10, swingB * 0.9, "#BF5B2A");
      drawLeg(42, 10, swingA * 0.9, "#BF5B2A");

      // 大尾巴（独立铰链摆动 + 奶油白尾尖）
      g.save();
      g.translate(-68 * sc, -8 * sc);
      g.rotate(-0.22 + wag * 0.3);
      drawCutout(() => {
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(-56 * sc, -44 * sc, -138 * sc, 12 * sc);
        g.quadraticCurveTo(-92 * sc, 46 * sc, -8 * sc, 24 * sc);
        g.closePath();
      }, "#D96A32", 5);
      // 奶油白尾尖
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-88 * sc, -2 * sc);
        g.quadraticCurveTo(-116 * sc, -4 * sc, -138 * sc, 12 * sc);
        g.quadraticCurveTo(-112 * sc, 28 * sc, -78 * sc, 22 * sc);
        g.lineTo(-92 * sc, 10 * sc);
        g.closePath();
      }, "#F5EDE0", 2, false);
      drawBrad(0, 0, sc);
      g.restore();

      // 躯干主体
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-76 * sc, 2 * sc);
        g.quadraticCurveTo(-12 * sc, -48 * sc, 72 * sc, -24 * sc);
        g.quadraticCurveTo(96 * sc, -4 * sc, 78 * sc, 28 * sc);
        g.quadraticCurveTo(6 * sc, 44 * sc, -66 * sc, 24 * sc);
        g.closePath();
      }, "#E6793E", 5);

      // 前侧两条腿
      drawLeg(-36, 16, swingA, "#DC6E35");
      drawLeg(50, 14, swingB, "#DC6E35");

      // 脖颈白绒领片
      drawCutout(() => {
        g.beginPath();
        g.moveTo(46 * sc, -16 * sc);
        g.lineTo(96 * sc, -12 * sc);
        g.lineTo(106 * sc, 22 * sc);
        g.lineTo(76 * sc, 40 * sc);
        g.lineTo(54 * sc, 24 * sc);
        g.closePath();
      }, "#F6EFE4", 4);

      // 狐狸头部（单独绕颈部暗扣俯仰）
      g.save();
      g.translate(76 * sc, -24 * sc);
      g.rotate(Math.sin(phase * 0.5) * 0.08 + earPerk * 0.08);
      // 后耳
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-6 * sc, -24 * sc);
        g.lineTo(-14 * sc, -76 * sc);
        g.lineTo(22 * sc, -38 * sc);
        g.closePath();
      }, "#C85F29", 4);
      // 头部主纸片
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-26 * sc, -18 * sc);
        g.quadraticCurveTo(10 * sc, -52 * sc, 56 * sc, -20 * sc);
        g.lineTo(86 * sc, -2 * sc);
        g.quadraticCurveTo(42 * sc, 24 * sc, -18 * sc, 18 * sc);
        g.closePath();
      }, "#EA7F44", 5);
      // 脸颊白毛
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-6 * sc, 14 * sc);
        g.lineTo(28 * sc, -2 * sc);
        g.lineTo(84 * sc, -2 * sc);
        g.quadraticCurveTo(42 * sc, 24 * sc, -6 * sc, 14 * sc);
        g.closePath();
      }, "#F7F1E7", 2, false);
      // 前耳
      drawCutout(() => {
        g.beginPath();
        g.moveTo(-18 * sc, -22 * sc);
        g.lineTo(-4 * sc, -78 * sc);
        g.lineTo(24 * sc, -32 * sc);
        g.closePath();
      }, "#E5773C", 4);
      // 鼻子与眼睛
      g.beginPath();
      g.arc(84 * sc, -2 * sc, Math.max(0, 6.2 * sc), 0, Math.PI * 2);
      g.fillStyle = "#29211B";
      g.fill();
      g.beginPath();
      g.arc(36 * sc, -12 * sc, Math.max(0, 5.2 * sc), 0, Math.PI * 2);
      g.fillStyle = "#1D1712";
      g.fill();
      g.beginPath();
      g.arc(38 * sc, -14 * sc, Math.max(0, 1.8 * sc), 0, Math.PI * 2);
      g.fillStyle = "#FFFFFF";
      g.fill();
      drawBrad(0, 0, sc);
      g.restore();

      g.restore();
    }

    return {
      facts: () => ({ fps, quantized: true }),
      seek(t) {
        // 阶梯抽帧：把连续时间 t 量化到离散拍号 k（加 1e-6 避免 IEEE-754 浮点边界抖动）
        const k = Math.floor(t * fps + 1e-6);
        const qt = clamp(k / fps, 0, 5.0);
        const jitterX = (hash(k, 11) - 0.5) * 2.2 * u;
        const jitterY = (hash(k, 12) - 0.5) * 1.8 * u;

        g.drawImage(bgCanvas, 0, 0);

        const baseY = tall ? h * 0.64 : h * 0.78;
        const sc = (tall ? 1.15 : 1.0) * u;

        // 纸云按拍分步右移（带轻微手工角度颤动）
        const cloudDrift = (qt / 5.0) * 140 * u;
        drawCloud((tall ? w * 0.30 : w * 0.32) + cloudDrift * 0.85, (tall ? h * 0.28 : h * 0.22) + Math.sin(k * 0.9) * 2 * u, 1.12 * sc);
        drawCloud((tall ? w * 0.74 : w * 0.66) - cloudDrift * 0.55, (tall ? h * 0.36 : h * 0.27) + Math.cos(k * 0.8) * 1.6 * u, 0.96 * sc);

        // 左右多层松树（微幅呼吸倾角）
        drawPineTree(w * (tall ? 0.14 : 0.12), baseY - 20 * u, 1.05 * sc, Math.sin(k * 0.5) * 0.8);
        drawPineTree(w * (tall ? 0.26 : 0.22), baseY - 38 * u, 1.24 * sc, -Math.cos(k * 0.4) * 0.6);
        drawPineTree(w * (tall ? 0.78 : 0.79), baseY - 30 * u, 1.28 * sc, Math.sin(k * 0.45) * 0.7);
        drawPineTree(w * (tall ? 0.90 : 0.90), baseY - 12 * u, 1.02 * sc, -Math.sin(k * 0.6) * 0.8);

        // 拱桥与河道
        drawBridge(w * (tall ? 0.62 : 0.66), baseY - 8 * u, 1.06 * sc);

        // 草丛装饰
        drawTuft(w * (tall ? 0.18 : 0.16), baseY + 60 * u, 1.0 * sc);
        drawTuft(w * (tall ? 0.84 : 0.85), baseY + 46 * u, 0.95 * sc);

        // 小狐狸运动节奏：0-2.6s 迈步向拱桥走近 → 2.6-3.7s 停步抬头翘尾两格微颤 → 3.7-5.0s 继续轻快迈步
        let walkP = 0;
        let phase = 0;
        let wag = 0;
        let earPerk = 0;
        if (qt < 2.6) {
          walkP = qt / 2.6;
          phase = qt * 5.2;
          wag = Math.sin(qt * 4.5) * 0.45;
        } else if (qt < 3.7) {
          walkP = 1.0;
          phase = Math.floor(2.6 * 5.2 / Math.PI) * Math.PI; // 收稳落在双脚着地拍
          wag = Math.sin((qt - 2.6) * 14.0) * 0.75;
          earPerk = Math.sin((qt - 2.6) * 6.0) * 0.6;
        } else {
          const r = (qt - 3.7) / 1.3;
          walkP = 1.0 + r * 0.52;
          phase = (qt - 3.7) * 5.6;
          wag = Math.sin(qt * 5.0) * 0.5;
        }
        const fx = lerp(w * (tall ? 0.18 : 0.24), w * (tall ? 0.50 : 0.52), clamp(walkP, 0, 1.6)) + jitterX;
        const archLift = walkP > 0.78 ? Math.sin(clamp((walkP - 0.78) / 0.82, 0, 1) * Math.PI) * 34 * u : 0;
        const fy = baseY - 62 * sc - archLift + jitterY;
        drawFox(fx, fy, (tall ? 1.08 : 1.08) * sc, phase, wag, earPerk);

        // 左上极简标签（显示当前定格拍数）
        const pad = 42 * u;
        g.fillStyle = "rgba(44,32,20,0.78)";
        g.beginPath();
        g.roundRect(pad, pad, 294 * u, 50 * u, 25 * u);
        g.fill();
        g.fillStyle = "#FAF4E8";
        g.font = `900 ${20 * u}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(`剪纸逐格 · ${fps}fps`, pad + 22 * u, pad + 25 * u);
        g.font = `400 ${18 * u}px "Noto Sans SC"`;
        g.fillStyle = "#F3CE84";
        g.textAlign = "right";
        g.fillText(`#${String(k + 1).padStart(2, "0")}`, pad + 272 * u, pad + 25 * u);
      },
    };
  },
});
