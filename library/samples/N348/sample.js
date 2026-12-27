/* N348 步行循环：标准 8 帧「接触→下压→经过→高点」闭合步态 + 地面匀速刻度防打滑验证。
 * 采用 2-bone IK 精确解算脚底贴地轨迹。纯 Canvas 2D 确定性实现。 */
AVSLook.sample("N348", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const style = ["walk", "march", "sneak"].includes(params?.style) ? params.style : "walk";
    const showGuides = (params?.guides ?? "on") !== "off";
    const paletteKey = params?.palette === "dark" ? "dark" : "paper";

    const PALETTES = {
      paper: {
        bg: "#f4efe4",
        panel: "#e9e1cf",
        text: "#1f252e",
        muted: "rgba(38, 48, 60, 0.65)",
        frontLeg: "#2d6a70",
        backLeg: "#76989b",
        torso: "#e26a40",
        head: "#f2cb9f",
        accent: "#d9502e",
        ground: "#4f463a",
        tick: "rgba(79, 70, 58, 0.35)",
        wave: "#2d6a70",
      },
      dark: {
        bg: "#121922",
        panel: "#1b2431",
        text: "#eef3fa",
        muted: "rgba(195, 212, 234, 0.68)",
        frontLeg: "#44d2e0",
        backLeg: "#276b7c",
        torso: "#f29446",
        head: "#f5d4ad",
        accent: "#ffcf56",
        ground: "#9bb3ce",
        tick: "rgba(155, 179, 206, 0.28)",
        wave: "#44d2e0",
      },
    };
    const pal = PALETTES[paletteKey];

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.055);
    const stripH = Math.round(minDim * 0.16);
    const groundY = h - pad - stripH - minDim * 0.06;
    const cx = w * 0.5;
    const u = minDim * 0.125;

    const STAGE_NAMES = ["接触", "下压", "经过", "高点", "接触", "下压", "经过", "高点"];
    const STAGE_SUB = ["左脚前伸", "缓冲承重", "右脚交错", "蹬地最高", "右脚前伸", "缓冲承重", "左脚交错", "蹬地最高"];

    // 不同步态参数
    const CFG = {
      walk: { stride: 1.05, bob: 0.16, lift: 0.42, lean: 0.12, crouch: 0.0 },
      march: { stride: 1.25, bob: 0.22, lift: 0.78, lean: 0.04, crouch: -0.04 },
      sneak: { stride: 0.88, bob: 0.12, lift: 0.52, lean: 0.42, crouch: 0.42 },
    }[style];

    const solveIK = (rx, ry, tx, ty, L1, L2) => {
      const dx = tx - rx;
      const dy = ty - ry;
      const d = Math.max(Math.abs(L1 - L2) + 0.01, Math.min(L1 + L2 - 0.01, Math.hypot(dx, dy)));
      const base = Math.atan2(dy, dx);
      const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      const a1 = base - a; // 侧面朝右时膝盖向前弯曲
      return {
        mx: rx + Math.cos(a1) * L1,
        my: ry + Math.sin(a1) * L1,
        ex: rx + Math.cos(base) * d,
        ey: ry + Math.sin(base) * d,
      };
    };

    // 单只脚在循环相位 p ∈ [0, 1) 下的位置：前半周期贴地匀速后移（防打滑！），后半周期抬脚前跨
    const evalFoot = (p, stridePx, liftPx) => {
      const u0 = ((p % 1) + 1) % 1;
      if (u0 < 0.5) {
        // 支撑期：严格线性从 +stride/2 滑向 -stride/2，y = groundY 零滑动
        const s = u0 / 0.5;
        return { x: stridePx * (0.5 - s), y: 0, onGround: true };
      }
      // 摆动期：平滑前摆并抬脚画弧
      const s = (u0 - 0.5) / 0.5;
      const e = 0.5 - 0.5 * Math.cos(Math.PI * s);
      const lift = Math.sin(Math.PI * s) * liftPx;
      return { x: stridePx * (-0.5 + e), y: -lift, onGround: false };
    };

    // 骨盆垂直高度：接触略低、下压最低、经过回升、高点最高（一周期 2 个完整起伏）
    const evalHipY = (u0) => {
      const phase2 = ((u0 * 2) % 1 + 1) % 1; // 0=Contact, 0.25=Down, 0.5=Passing, 0.75=High
      const wave = -Math.sin(phase2 * Math.PI * 2); // 0->0, 0.25->-1(Down), 0.5->0, 0.75->+1(High)
      return groundY - u * (2.06 - CFG.crouch) - wave * u * CFG.bob;
    };

    const drawLimb = (x1, y1, x2, y2, r1, r2, color) => {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r1, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(len, 0, r2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawShoe = (fx, fy, color, flat) => {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(flat ? 0 : 0.16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(u * 0.16, -u * 0.05, u * 0.24, u * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.021));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    const stridePx = u * CFG.stride * 1.65;
    const liftPx = u * CFG.lift;
    const cycleSec = 1.2; // 4.8s 正好完成 4 个完整循环

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 8 格关键姿循环索引（严格加 1e-4 防浮点跳帧）
        const stepRate = 8 / cycleSec;
        const pos = t * stepRate + 1e-4;
        const stepIdx = Math.floor(pos);
        const frac = Math.max(0, pos - stepIdx);
        const kIdx = ((stepIdx % 8) + 8) % 8;
        const u0 = ((t / cycleSec) % 1 + 1) % 1;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 顶部标题（窄屏/竖屏自动换行避免与右侧状态字重叠）
        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("经典 8 帧步行循环 · 接触 / 下压 / 经过 / 高点", pad, pad);

        ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.accent;
        if (w < h * 1.15) {
          ctx.textAlign = "left";
          ctx.fillText(`当前关键姿：第 ${kIdx + 1} 拍 · ${STAGE_NAMES[kIdx]}（${STAGE_SUB[kIdx]}）`, pad, pad + fontMd * 1.48);
        } else {
          ctx.textAlign = "right";
          ctx.fillText(`当前关键姿：第 ${kIdx + 1} 拍 · ${STAGE_NAMES[kIdx]}（${STAGE_SUB[kIdx]}）`, w - pad, pad + 3);
        }

        // 地面滚动刻度（速度严格等于 stridePx / (cycleSec * 0.5)，与支撑脚完全同步零打滑！）
        const groundSpeed = stridePx / (cycleSec * 0.5);
        const scroll = (t * groundSpeed) % (stridePx * 0.5);
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pad, groundY);
        ctx.lineTo(w - pad, groundY);
        ctx.stroke();

        ctx.strokeStyle = pal.tick;
        ctx.lineWidth = 2;
        const tickGap = stridePx * 0.5;
        for (let x = w - pad + tickGap; x >= pad - tickGap; x -= tickGap) {
          const tx = x - scroll;
          if (tx >= pad && tx <= w - pad) {
            ctx.beginPath();
            ctx.moveTo(tx, groundY);
            ctx.lineTo(tx - 10, groundY + 14);
            ctx.stroke();
          }
        }

        // 骨盆与头部高度波浪参考线
        if (showGuides) {
          ctx.save();
          ctx.strokeStyle = pal.wave;
          ctx.globalAlpha = 0.36;
          ctx.setLineDash([6, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          const span = Math.min(w - pad * 2, u * 7.5);
          for (let i = 0; i <= 60; i++) {
            const k = i / 60;
            const px = cx - span * 0.5 + k * span;
            const py = evalHipY(u0 - (k - 0.5) * 1.2);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 计算角色各部位坐标
        const hipX = cx;
        const hipY = evalHipY(u0);
        const lean = CFG.lean + Math.sin(u0 * Math.PI * 4) * 0.04;
        const shoulderX = hipX + Math.sin(lean) * u * 1.32;
        const shoulderY = hipY - Math.cos(lean) * u * 1.32;
        const headX = shoulderX + Math.sin(lean) * u * 0.56;
        const headY = shoulderY - Math.cos(lean) * u * 0.56;

        const footL = evalFoot(u0, stridePx, liftPx);
        const footR = evalFoot(u0 + 0.5, stridePx, liftPx);
        const legL = solveIK(hipX, hipY, cx + footL.x, groundY + footL.y - u * 0.08, u * 1.12, u * 1.08);
        const legR = solveIK(hipX, hipY, cx + footR.x, groundY + footR.y - u * 0.08, u * 1.12, u * 1.08);

        // 双臂反向摆动
        const armSwing = u * (style === "march" ? 0.92 : 0.65);
        const handLX = shoulderX + Math.sin((u0 + 0.5) * Math.PI * 2) * armSwing;
        const handLY = shoulderY + u * 1.08 - Math.abs(Math.sin((u0 + 0.5) * Math.PI * 2)) * u * 0.16;
        const handRX = shoulderX + Math.sin(u0 * Math.PI * 2) * armSwing;
        const handRY = shoulderY + u * 1.08 - Math.abs(Math.sin(u0 * Math.PI * 2)) * u * 0.16;

        // 落地投影
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.beginPath();
        ctx.ellipse(hipX, groundY + 4, u * 0.85, u * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();

        // 后侧手臂与后腿（右腿）
        drawLimb(shoulderX, shoulderY, handRX, handRY, u * 0.14, u * 0.11, pal.backLeg);
        drawLimb(hipX, hipY, legR.mx, legR.my, u * 0.21, u * 0.16, pal.backLeg);
        drawLimb(legR.mx, legR.my, legR.ex, legR.ey, u * 0.15, u * 0.12, pal.backLeg);
        drawShoe(legR.ex, legR.ey + u * 0.08, pal.backLeg, footR.onGround);

        // 躯干
        drawLimb(hipX, hipY, shoulderX, shoulderY, u * 0.27, u * 0.31, pal.torso);

        // 头部与眼神
        ctx.fillStyle = pal.head;
        ctx.beginPath();
        ctx.arc(headX, headY, u * 0.33, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1c1f24";
        ctx.beginPath();
        ctx.arc(headX + u * 0.16, headY - u * 0.03, u * 0.048, 0, Math.PI * 2);
        ctx.fill();

        // 前腿（左腿）与前臂
        drawLimb(hipX, hipY, legL.mx, legL.my, u * 0.22, u * 0.17, pal.frontLeg);
        drawLimb(legL.mx, legL.my, legL.ex, legL.ey, u * 0.16, u * 0.12, pal.frontLeg);
        drawShoe(legL.ex, legL.ey + u * 0.08, pal.frontLeg, footL.onGround);
        drawLimb(shoulderX, shoulderY, handLX, handLY, u * 0.15, u * 0.11, pal.frontLeg);

        // 骨盆重心圆点标记
        if (showGuides) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(hipX, hipY, u * 0.09, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();

          // 支撑脚接地绿点/高亮点
          if (footL.onGround) {
            ctx.fillStyle = pal.accent;
            ctx.beginPath();
            ctx.arc(legL.ex, groundY, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          if (footR.onGround) {
            ctx.fillStyle = pal.accent;
            ctx.beginPath();
            ctx.arc(legR.ex, groundY, 6, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 底部 8 格经典步行节拍进度尺
        const barY = h - pad - stripH;
        const barW = w - pad * 2;
        const gap = Math.max(5, Math.round(barW * 0.01));
        const cellW = (barW - gap * 7) / 8;

        for (let i = 0; i < 8; i++) {
          const x = pad + i * (cellW + gap);
          const isCur = i === kIdx;
          ctx.fillStyle = isCur ? pal.accent : pal.panel;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, barY, cellW, stripH * 0.72, 8);
          else ctx.rect(x, barY, cellW, stripH * 0.72);
          ctx.fill();

          if (isCur) {
            ctx.fillStyle = "rgba(255,255,255,0.4)";
            ctx.fillRect(x, barY + stripH * 0.72 - 5, cellW * Math.min(1, frac), 5);
          }

          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = isCur ? "#ffffff" : pal.text;
          ctx.font = `700 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.fillText(STAGE_NAMES[i], x + cellW * 0.5, barY + stripH * 0.28);

          ctx.fillStyle = isCur ? "rgba(255,255,255,0.9)" : pal.muted;
          ctx.font = `400 ${Math.max(10, Math.round(fontSm * 0.85))}px "Noto Sans SC", sans-serif`;
          ctx.fillText(`0${i + 1}`, x + cellW * 0.5, barY + stripH * 0.54);
        }

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText("地面刻度与支撑脚同速后移，验证脚底贴地不打滑", cx, h - pad * 0.2);
      },
      facts: () => ({ style, showGuides, cycleSec, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
