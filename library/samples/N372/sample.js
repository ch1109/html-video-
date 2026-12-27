/* C06-01 双人正反打过肩调度与 180° 轴线机位图：
 * 俯视调度平面图（甲/乙、180° 轴线、安全半圆、M/A/B 视锥）联动同步三机位构图演绎。
 * 严格遵循向量叉积不越轴：M（甲左看右 / 乙右看左）→ A（乙肩画右前景，甲左看右）→ B（甲肩画左前景，乙右看左）→ M。
 * 画面仅保留简洁图形标记（M/A/B/180°），零词条名与大段文字；纯 Canvas 2D 离线确定性实现。 */
AVSLook.sample("N372", {
  duration: 8.0,
  create({ root, w, h, params }) {
    const DURATION = 8.0;
    const showEyeline = (params?.eyeline ?? "on") !== "off";
    const paletteKey = params?.palette === "paper" ? "paper" : "blueprint";

    const PALETTES = {
      blueprint: {
        bg: "#0e1520",
        panel: "#141e2c",
        panelBorder: "rgba(155, 195, 238, 0.16)",
        grid: "rgba(130, 178, 226, 0.08)",
        axis: "#ff5c6c",
        safeFill: "rgba(62, 198, 170, 0.09)",
        safeStroke: "rgba(62, 198, 170, 0.42)",
        dangerFill: "rgba(255, 92, 108, 0.07)",
        table: "#223042",
        tableStroke: "rgba(185, 214, 245, 0.28)",
        charA: "#ef8354",
        charADark: "#a64c28",
        charB: "#4cb5d4",
        charBDark: "#266e85",
        camActive: "#ffd166",
        camIdle: "rgba(175, 200, 228, 0.42)",
        coneActive: "rgba(255, 209, 102, 0.20)",
        coneIdle: "rgba(150, 180, 215, 0.05)",
        text: "#edf4ff",
        muted: "rgba(190, 210, 236, 0.62)",
        monitorBgTop: "#1a2638",
        monitorBgBot: "#0d131d",
        wallLine: "rgba(160, 195, 235, 0.12)",
      },
      paper: {
        bg: "#efeae0",
        panel: "#faf7f2",
        panelBorder: "rgba(42, 52, 66, 0.16)",
        grid: "rgba(42, 52, 66, 0.07)",
        axis: "#d63b47",
        safeFill: "rgba(28, 150, 128, 0.09)",
        safeStroke: "rgba(28, 150, 128, 0.45)",
        dangerFill: "rgba(214, 59, 71, 0.07)",
        table: "#d9d0c1",
        tableStroke: "rgba(56, 48, 38, 0.28)",
        charA: "#d96432",
        charADark: "#943d18",
        charB: "#2585a3",
        charBDark: "#145368",
        camActive: "#d98216",
        camIdle: "rgba(55, 68, 84, 0.38)",
        coneActive: "rgba(217, 130, 22, 0.18)",
        coneIdle: "rgba(55, 68, 84, 0.05)",
        text: "#1d2530",
        muted: "rgba(45, 58, 72, 0.62)",
        monitorBgTop: "#202b3a",
        monitorBgBot: "#111822",
        wallLine: "rgba(180, 210, 240, 0.14)",
      },
    };
    const pal = PALETTES[paletteKey];

    // 严格时间分段表（总长 8.0s）
    const SHOTS = [
      { id: "M", start: 0.0, end: 2.4, cam: "M" },
      { id: "A", start: 2.4, end: 5.0, cam: "A" },
      { id: "B", start: 5.0, end: 7.6, cam: "B" },
      { id: "M2", start: 7.6, end: 8.0, cam: "M" },
    ];

    const getShot = (t) => {
      const epsT = Math.min(DURATION - 1e-5, Math.max(0, t)) + 1e-4;
      for (let i = 0; i < SHOTS.length; i++) {
        const s = SHOTS[i];
        if (epsT >= s.start && epsT < s.end) {
          const frac = Math.max(0, Math.min(1, (epsT - s.start) / (s.end - s.start)));
          return { shot: s, idx: i, frac };
        }
      }
      return { shot: SHOTS[SHOTS.length - 1], idx: SHOTS.length - 1, frac: 1 };
    };

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const isPortrait = h > w * 1.05;
    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.042);
    const barH = Math.max(30, Math.round(minDim * 0.056));
    const gap = Math.round(minDim * 0.032);

    // 计算双栏布局区域（16:9 左右分栏，9:16 上下分栏）
    let mapRect, monRect;
    if (!isPortrait) {
      const availH = h - pad * 2 - barH - gap;
      const leftW = Math.round((w - pad * 2 - gap) * 0.44);
      const rightW = w - pad * 2 - gap - leftW;
      mapRect = { x: pad, y: pad, w: leftW, h: availH };
      monRect = { x: pad + leftW + gap, y: pad, w: rightW, h: availH };
    } else {
      const availH = h - pad * 2 - barH - gap * 2;
      const topH = Math.round(availH * 0.50);
      const botH = availH - topH;
      mapRect = { x: pad, y: pad, w: w - pad * 2, h: topH };
      monRect = { x: pad, y: pad + topH + gap, w: w - pad * 2, h: botH };
    }

    const drawRoundRect = (x, y, rw, rh, r) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, rw, rh, r);
      else ctx.rect(x, y, rw, rh);
    };

    // 绘制极简相机图标（俯视图）
    const drawCamIcon = (x, y, ang, label, active) => {
      const s = Math.max(10, Math.min(mapRect.w, mapRect.h) * 0.038);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      ctx.fillStyle = active ? pal.camActive : pal.panel;
      ctx.strokeStyle = active ? pal.camActive : pal.camIdle;
      ctx.lineWidth = active ? 2.4 : 1.6;
      drawRoundRect(-s * 0.85, -s * 0.52, s * 1.4, s * 1.04, s * 0.18);
      ctx.fill();
      ctx.stroke();

      // 镜头梯形
      ctx.beginPath();
      ctx.moveTo(s * 0.55, -s * 0.28);
      ctx.lineTo(s * 1.05, -s * 0.48);
      ctx.lineTo(s * 1.05, s * 0.48);
      ctx.lineTo(s * 0.55, s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 字母角标（保持水平直立易读，加圆角深底避免压虚线）
      const fontSz = Math.max(13, Math.round(s * 1.08));
      const lx = x;
      const ly = y + (label === "M" ? s * 1.38 : s * 1.35);
      const chipR = fontSz * 0.72;
      ctx.fillStyle = pal.panel;
      ctx.beginPath();
      ctx.arc(lx, ly, chipR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = active ? pal.camActive : pal.muted;
      ctx.font = `700 ${fontSz}px "Noto Sans SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, lx, ly + 0.5);
    };

    // 绘制俯视角色肩颈圆标（朝向由 ang 决定）
    const drawTopActor = (x, y, ang, r, color, dark, tag) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      // 肩膀椭圆
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(-r * 0.14, 0, r * 0.62, r * 1.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // 鼻子/朝向小三角尖标
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(r * 1.02, 0);
      ctx.lineTo(r * 0.52, -r * 0.34);
      ctx.lineTo(r * 0.52, r * 0.34);
      ctx.closePath();
      ctx.fill();

      // 头部主圆
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 极简字母标记
      ctx.font = `700 ${Math.max(12, Math.round(r * 0.85))}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, x, y + 0.5);
    };

    // 左侧/上方：俯视 180° 轴线调度平面图
    const drawOverheadMap = (activeCam, pulse, t) => {
      const { x, y, w: rw, h: rh } = mapRect;
      ctx.save();
      drawRoundRect(x, y, rw, rh, 14);
      ctx.fillStyle = pal.panel;
      ctx.fill();
      ctx.clip();

      // 细网格
      const gs = Math.max(24, Math.round(Math.min(rw, rh) * 0.09));
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = x; gx <= x + rw; gx += gs) {
        ctx.moveTo(gx + 0.5, y);
        ctx.lineTo(gx + 0.5, y + rh);
      }
      for (let gy = y; gy <= y + rh; gy += gs) {
        ctx.moveTo(x, gy + 0.5);
        ctx.lineTo(x + rw, gy + 0.5);
      }
      ctx.stroke();

      const cx = x + rw * 0.5;
      const cy = y + rh * 0.36;
      const unit = Math.min(rw * 0.24, rh * 0.33);
      const actorR = Math.max(14, unit * 0.19);
      const posA = { x: cx - unit * 1.02, y: cy };
      const posB = { x: cx + unit * 1.02, y: cy };
      const safeR = unit * 1.88;

      // 下半工作侧 180° 安全半圆
      ctx.fillStyle = pal.safeFill;
      ctx.beginPath();
      ctx.arc(cx, cy, safeR, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = pal.safeStroke;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, safeR, 0, Math.PI, false);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 上半禁用越轴阴影微提示（淡淡一层红）
      ctx.fillStyle = pal.dangerFill;
      ctx.beginPath();
      ctx.arc(cx, cy, safeR * 0.58, Math.PI, Math.PI * 2, false);
      ctx.closePath();
      ctx.fill();

      // 禁止越轴叉号小标（居中轴线上方）
      const noX = cx, noY = cy - safeR * 0.36;
      ctx.strokeStyle = pal.axis;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(noX, noY, 9, 0, Math.PI * 2);
      ctx.moveTo(noX - 6, noY - 6);
      ctx.lineTo(noX + 6, noY + 6);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 桌子矩形（居中甲乙之间）
      const tblW = unit * 1.08;
      const tblH = unit * 0.62;
      drawRoundRect(cx - tblW * 0.5, cy - tblH * 0.5, tblW, tblH, 8);
      ctx.fillStyle = pal.table;
      ctx.fill();
      ctx.strokeStyle = pal.tableStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 桌上两只咖啡杯（呼应正反打构图道具连续性）
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath();
      ctx.arc(cx - tblW * 0.24, cy + tblH * 0.08, Math.max(4, actorR * 0.24), 0, Math.PI * 2);
      ctx.arc(cx + tblW * 0.24, cy - tblH * 0.08, Math.max(4, actorR * 0.24), 0, Math.PI * 2);
      ctx.fill();

      // 180° 轴线（水平虚线贯穿甲乙）
      ctx.save();
      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(x + rw * 0.07, cy);
      ctx.lineTo(x + rw * 0.93, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 轴线两端简洁 180° 标记
      const fAxis = Math.max(12, Math.round(minDim * 0.021));
      ctx.font = `700 ${fAxis}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = pal.axis;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("180°", x + rw * 0.07, cy - 6);
      ctx.textAlign = "right";
      ctx.fillText("180°", x + rw * 0.93, cy - 6);

      // 三台机位精确坐标（全部严格位于 y > cy 工作半圆内！）
      const cams = [
        {
          key: "M",
          x: cx,
          y: cy + unit * 1.44,
          target: { x: cx, y: cy },
          fov: 0.42,
          dist: unit * 1.98,
        },
        {
          key: "A",
          x: posB.x + unit * 0.42,
          y: cy + unit * 0.68,
          target: { x: posA.x + unit * 0.08, y: posA.y },
          fov: 0.25,
          dist: unit * 2.15,
        },
        {
          key: "B",
          x: posA.x - unit * 0.42,
          y: cy + unit * 0.68,
          target: { x: posB.x - unit * 0.08, y: posB.y },
          fov: 0.25,
          dist: unit * 2.15,
        },
      ];

      // 先画非激活视锥，再画激活视锥
      const drawCone = (c, isActive) => {
        const ang = Math.atan2(c.target.y - c.y, c.target.x - c.x);
        const a1 = ang - c.fov;
        const a2 = ang + c.fov;
        const x1 = c.x + Math.cos(a1) * c.dist;
        const y1 = c.y + Math.sin(a1) * c.dist;
        const x2 = c.x + Math.cos(a2) * c.dist;
        const y2 = c.y + Math.sin(a2) * c.dist;

        ctx.save();
        const grad = ctx.createRadialGradient(c.x, c.y, 6, c.x, c.y, c.dist);
        if (isActive) {
          const al = 0.24 + pulse * 0.14;
          grad.addColorStop(0, `rgba(255, 209, 102, ${al})`);
          grad.addColorStop(1, "rgba(255, 209, 102, 0.0)");
        } else {
          grad.addColorStop(0, pal.coneIdle);
          grad.addColorStop(1, "rgba(0,0,0,0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(x1, y1);
        ctx.arc(c.x, c.y, c.dist, a1, a2);
        ctx.closePath();
        ctx.fill();

        if (isActive) {
          ctx.strokeStyle = pal.camActive;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(x1, y1);
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.restore();
      };

      cams.filter((c) => c.key !== activeCam).forEach((c) => drawCone(c, false));
      cams.filter((c) => c.key === activeCam).forEach((c) => drawCone(c, true));

      // 视线匹配微呼吸指示线（甲→乙）
      if (showEyeline) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(posA.x + actorR * 1.1, posA.y);
        ctx.lineTo(posB.x - actorR * 1.1, posB.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 角色甲（画左，面朝右 0 rad）与角色乙（画右，面朝左 PI rad）
      const breath = Math.sin(t * 2.2) * 0.04;
      drawTopActor(posA.x, posA.y, 0 + breath, actorR, pal.charA, pal.charADark, "甲");
      drawTopActor(posB.x, posB.y, Math.PI - breath, actorR, pal.charB, pal.charBDark, "乙");

      // 相机图标
      for (const c of cams) {
        const ang = Math.atan2(c.target.y - c.y, c.target.x - c.x);
        drawCamIcon(c.x, c.y, ang, c.key, c.key === activeCam);
      }

      // 底部极简机位激活圆点标记
      const angleDeg = activeCam === "M" ? "0°" : activeCam === "A" ? "+32°" : "-32°";
      ctx.font = `600 ${Math.max(12, Math.round(minDim * 0.021))}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = pal.camActive;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(`CAM ${activeCam}  ·  ${angleDeg}`, x + 16, y + rh - 12);

      ctx.restore();

      // 面板外边框
      drawRoundRect(x, y, rw, rh, 14);
      ctx.strokeStyle = pal.panelBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };

    // 绘制监视器内的精致人物侧肩胸像（facing: 1 向右看 / -1 向左看）
    const drawSideBust = (bx, by, scale, facing, color, dark, isForeground, tag) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(facing * scale, scale);

      if (isForeground) {
        // 前景过肩虚暗剪影（仅背侧肩颈轮廓，压低对比度突出主体）
        ctx.fillStyle = "#090d14";
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 2.5;
        // 肩背大轮廓
        ctx.beginPath();
        ctx.moveTo(-125, 220);
        ctx.quadraticCurveTo(-115, 68, -42, 46);
        ctx.lineTo(42, 46);
        ctx.quadraticCurveTo(96, 62, 108, 220);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.35;
        ctx.stroke();

        // 后脑轮廓
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#0b1018";
        ctx.beginPath();
        ctx.ellipse(-6, -42, 56, 66, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(-6, -42, 56, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // 清晰主体人物（肩胸 + 脖子 + 侧面轮廓头 + 眼睛 + 视线方向）
      // 身体
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(-78, 200);
      ctx.quadraticCurveTo(-72, 66, -24, 52);
      ctx.lineTo(26, 52);
      ctx.quadraticCurveTo(68, 66, 72, 200);
      ctx.closePath();
      ctx.fill();

      // 领口高光
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.32;
      ctx.beginPath();
      ctx.moveTo(-22, 52);
      ctx.lineTo(18, 52);
      ctx.lineTo(0, 88);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // 颈部
      ctx.fillStyle = dark;
      ctx.fillRect(-14, 18, 28, 38);

      // 头部侧脸（柔和现代插画人物侧面轮廓，朝 +x）
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, -34, 41, 0, Math.PI * 2);
      ctx.fill();

      // 柔和鼻梁与圆润小鼻尖
      ctx.beginPath();
      ctx.moveTo(35, -42);
      ctx.quadraticCurveTo(49, -30, 46, -24);
      ctx.quadraticCurveTo(42, -19, 34, -18);
      ctx.closePath();
      ctx.fill();

      // 简洁后耳小圆弧
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(-8, -28, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(-7, -28, 6.2, 0, Math.PI * 2);
      ctx.fill();

      // 柔和顶光弧
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -34, 41, -Math.PI * 0.72, -Math.PI * 0.14);
      ctx.stroke();

      // 眼神与高光点（朝前注视）
      ctx.fillStyle = "#161b24";
      ctx.beginPath();
      ctx.arc(24, -36, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(25.5, -37.5, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // 极简胸标字母（上移至胸口居中，确保近景不被底边裁切）
      if (tag) {
        ctx.save();
        ctx.scale(facing, 1); // 保证字母永远正向不镜像！
        ctx.font = `700 22px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tag, 0, 88);
        ctx.restore();
      }

      ctx.restore();
    };

    // 绘制监视器背景室内环境（随 M / A / B 切换产生真实机位透视感）
    const drawRoomBg = (vx, vy, vw, vh, activeCam) => {
      const sky = ctx.createLinearGradient(0, vy, 0, vy + vh);
      sky.addColorStop(0, pal.monitorBgTop);
      sky.addColorStop(1, pal.monitorBgBot);
      ctx.fillStyle = sky;
      ctx.fillRect(vx, vy, vw, vh);

      // 暖冷空间光斑呼应两角色方向
      if (activeCam === "M") {
        const gL = ctx.createRadialGradient(vx + vw * 0.28, vy + vh * 0.45, 10, vx + vw * 0.28, vy + vh * 0.45, vw * 0.35);
        gL.addColorStop(0, "rgba(239, 131, 84, 0.20)");
        gL.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gL;
        ctx.fillRect(vx, vy, vw, vh);
        const gR = ctx.createRadialGradient(vx + vw * 0.72, vy + vh * 0.45, 10, vx + vw * 0.72, vy + vh * 0.45, vw * 0.35);
        gR.addColorStop(0, "rgba(76, 181, 212, 0.20)");
        gR.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gR;
        ctx.fillRect(vx, vy, vw, vh);
      } else if (activeCam === "A") {
        const g = ctx.createRadialGradient(vx + vw * 0.34, vy + vh * 0.42, 10, vx + vw * 0.34, vy + vh * 0.42, vw * 0.48);
        g.addColorStop(0, "rgba(239, 131, 84, 0.24)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(vx, vy, vw, vh);
      } else {
        const g = ctx.createRadialGradient(vx + vw * 0.66, vy + vh * 0.42, 10, vx + vw * 0.66, vy + vh * 0.42, vw * 0.48);
        g.addColorStop(0, "rgba(76, 181, 212, 0.24)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(vx, vy, vw, vh);
      }

      // 背景简约墙面垂直线（M 居中，A/B 随视角偏移增强反打透视真实感）
      ctx.strokeStyle = pal.wallLine;
      ctx.lineWidth = 1.5;
      const offset = activeCam === "M" ? 0 : activeCam === "A" ? 0.08 : -0.08;
      for (let i = 1; i < 4; i++) {
        const lx = vx + vw * (i / 4 + offset);
        ctx.beginPath();
        ctx.moveTo(lx, vy);
        ctx.lineTo(lx, vy + vh * 0.78);
        ctx.stroke();
      }
      // 背景窗框轮廓
      const winW = vw * 0.28;
      const winH = vh * 0.42;
      const winX = vx + vw * (0.36 + offset * 1.6);
      const winY = vy + vh * 0.14;
      ctx.fillStyle = "rgba(180, 215, 250, 0.06)";
      ctx.fillRect(winX, winY, winW, winH);
      ctx.strokeStyle = "rgba(180, 215, 250, 0.14)";
      ctx.strokeRect(winX, winY, winW, winH);
    };

    // 绘制极简视线虚线箭头（直观验证 A 镜向右、B 镜向左！）
    const drawEyelineArrow = (x1, y1, x2, y2, color) => {
      if (!showEyeline) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = 10;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(ang - 0.5) * head, y2 - Math.sin(ang - 0.5) * head);
      ctx.lineTo(x2 - Math.cos(ang + 0.5) * head, y2 - Math.sin(ang + 0.5) * head);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // 右侧/下方：同步取景监视器画框
    const drawMonitor = (activeCam, pulse, t) => {
      const { x, y, w: rw, h: rh } = monRect;
      ctx.save();
      drawRoundRect(x, y, rw, rh, 14);
      ctx.fillStyle = "#0a0e15";
      ctx.fill();

      // 内部 16:9 电影取景框居中等比缩放
      const innerPad = Math.round(Math.min(rw, rh) * 0.06);
      const maxVw = rw - innerPad * 2;
      const maxVh = rh - innerPad * 2;
      let vw = maxVw;
      let vh = vw * (9 / 16);
      if (vh > maxVh) {
        vh = maxVh;
        vw = vh * (16 / 9);
      }
      const vx = x + (rw - vw) * 0.5;
      const vy = y + (rh - vh) * 0.5;

      ctx.save();
      drawRoundRect(vx, vy, vw, vh, 6);
      ctx.clip();

      drawRoomBg(vx, vy, vw, vh, activeCam);

      const eyeBob = Math.sin(t * 2.2) * vh * 0.008;
      const scM = (vh / 360) * 0.88;
      const scOTS = (vh / 360) * 1.48;
      const scFG = (vh / 360) * 1.72;

      if (activeCam === "M") {
        // 主镜 M：双人关系全景，甲左看右，乙右看左
        const tableTop = vy + vh * 0.72;
        ctx.fillStyle = "#212d3d";
        ctx.fillRect(vx + vw * 0.14, tableTop, vw * 0.72, vh * 0.30);
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(vx + vw * 0.14, tableTop, vw * 0.72, 2);

        // 两杯饮品
        ctx.fillStyle = "#dbe4ee";
        ctx.fillRect(vx + vw * 0.37, tableTop - vh * 0.06, vw * 0.025, vh * 0.06);
        ctx.fillRect(vx + vw * 0.605, tableTop - vh * 0.06, vw * 0.025, vh * 0.06);

        drawSideBust(vx + vw * 0.27, vy + vh * 0.52 + eyeBob, scM, 1, pal.charA, pal.charADark, false, "甲");
        drawSideBust(vx + vw * 0.73, vy + vh * 0.52 - eyeBob * 0.7, scM, -1, pal.charB, pal.charBDark, false, "乙");

        const ey = vy + vh * 0.44;
        drawEyelineArrow(vx + vw * 0.35, ey - 5, vx + vw * 0.65, ey - 5, pal.charA);
        drawEyelineArrow(vx + vw * 0.65, ey + 7, vx + vw * 0.35, ey + 7, pal.charB);
      } else if (activeCam === "A") {
        // 机位 A（过肩正拍甲）：甲在左三分线朝右看乙，乙肩虚暗压画右前景
        drawSideBust(vx + vw * 0.34, vy + vh * 0.49 + eyeBob, scOTS, 1, pal.charA, pal.charADark, false, "甲");
        drawEyelineArrow(vx + vw * 0.47, vy + vh * 0.34, vx + vw * 0.80, vy + vh * 0.34, pal.charA);
        drawSideBust(vx + vw * 0.87, vy + vh * 0.72, scFG, -1, pal.charB, pal.charBDark, true, "");
      } else {
        // 机位 B（过肩反打乙）：乙在右三分线朝左看甲，甲肩虚暗压画左前景
        drawSideBust(vx + vw * 0.66, vy + vh * 0.49 - eyeBob, scOTS, -1, pal.charB, pal.charBDark, false, "乙");
        drawEyelineArrow(vx + vw * 0.53, vy + vh * 0.34, vx + vw * 0.20, vy + vh * 0.34, pal.charB);
        drawSideBust(vx + vw * 0.13, vy + vh * 0.72, scFG, 1, pal.charA, pal.charADark, true, "");
      }

      // 电影取景框四角 L 标
      const mk = Math.max(12, vw * 0.032);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(vx + 10, vy + 10 + mk); ctx.lineTo(vx + 10, vy + 10); ctx.lineTo(vx + 10 + mk, vy + 10);
      ctx.moveTo(vx + vw - 10 - mk, vy + 10); ctx.lineTo(vx + vw - 10, vy + 10); ctx.lineTo(vx + vw - 10, vy + 10 + mk);
      ctx.moveTo(vx + 10, vy + vh - 10 - mk); ctx.lineTo(vx + 10, vy + vh - 10); ctx.lineTo(vx + 10 + mk, vy + vh - 10);
      ctx.moveTo(vx + vw - 10 - mk, vy + vh - 10); ctx.lineTo(vx + vw - 10, vy + vh - 10); ctx.lineTo(vx + vw - 10, vy + vh - 10 - mk);
      ctx.stroke();

      // 左上角极简机位徽章（切镜瞬间微微发光）
      const bH = Math.max(26, vh * 0.10);
      const bW = Math.max(54, vw * 0.12);
      drawRoundRect(vx + 16, vy + 16, bW, bH, 6);
      ctx.fillStyle = pal.camActive;
      ctx.globalAlpha = 0.88 + pulse * 0.12;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = `700 ${Math.round(bH * 0.56)}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = "#16191f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(activeCam, vx + 16 + bW * 0.5, vy + 16 + bH * 0.5);

      ctx.restore();

      // 取景框外沿微亮线
      drawRoundRect(vx, vy, vw, vh, 6);
      ctx.strokeStyle = pulse > 0.2 ? pal.camActive : "rgba(255,255,255,0.22)";
      ctx.lineWidth = pulse > 0.2 ? 2.4 : 1.2;
      ctx.stroke();

      ctx.restore();

      // 监视器面板外边框
      drawRoundRect(x, y, rw, rh, 14);
      ctx.strokeStyle = pal.panelBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };

    // 底部 4 段极简时间码机位切换条（0.0–2.4 M / 2.4–5.0 A / 5.0–7.6 B / 7.6–8.0 M）
    const drawTimeline = (t, activeIdx) => {
      const bx = pad;
      const by = h - pad - barH;
      const bw = w - pad * 2;
      const segGap = 6;
      const usableW = bw - segGap * (SHOTS.length - 1);

      let cursorX = bx;
      SHOTS.forEach((s, i) => {
        const sw = ((s.end - s.start) / DURATION) * usableW;
        const isAct = i === activeIdx;

        drawRoundRect(cursorX, by, sw, barH, 6);
        ctx.fillStyle = pal.panel;
        ctx.fill();
        ctx.strokeStyle = isAct ? pal.camActive : pal.panelBorder;
        ctx.lineWidth = isAct ? 2 : 1;
        ctx.stroke();

        // 已播进度填充
        const localP = Math.max(0, Math.min(1, (t - s.start) / (s.end - s.start)));
        if (localP > 0) {
          ctx.save();
          drawRoundRect(cursorX, by, sw, barH, 6);
          ctx.clip();
          ctx.fillStyle = isAct ? pal.camActive : pal.safeStroke;
          ctx.globalAlpha = isAct ? 0.30 : 0.16;
          ctx.fillRect(cursorX, by, sw * localP, barH);
          ctx.restore();
        }

        // 仅标极简字母与紧凑时间（绝不印大段文字）
        const fSz = Math.max(11, Math.round(barH * 0.44));
        ctx.font = `700 ${fSz}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = isAct ? pal.camActive : pal.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const label = sw > 96 ? `${s.cam}  ${s.start.toFixed(1)}–${s.end.toFixed(1)}s` : s.cam;
        ctx.fillText(label, cursorX + sw * 0.5, by + barH * 0.5);

        cursorX += sw + segGap;
      });
    };

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 防浮点跳帧铁律：内部使用 +1e-4 容差与 frac 钳位
        const fPos = t * 24 + 1e-4;
        const step = Math.floor(fPos);
        const frac = Math.max(0, fPos - step);
        const qT = (step + Math.min(1, frac)) / 24;

        const { shot, idx } = getShot(qT);
        // 切镜瞬间 0.22s 的轻量高亮脉冲
        const sinceCut = Math.max(0, qT - shot.start);
        const pulse = sinceCut < 0.22 ? 1 - sinceCut / 0.22 : 0;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        drawOverheadMap(shot.cam, pulse, qT);
        drawMonitor(shot.cam, pulse, qT);
        drawTimeline(qT, idx);
      },
      facts: () => ({
        eyeline: showEyeline,
        palette: paletteKey,
        axisSafe: true,
        deterministic: true,
      }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
