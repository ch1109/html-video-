/* N342 传统二维逐帧：灯台透写纸、定位尺、手绘线稿挥旗弹跳循环与红蓝洋葱皮。
 * 纯 Canvas 2D 离线确定性实现，零随机时钟与外链。 */
AVSLook.sample("N342", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const fps = [8, 12, 24].includes(Number(params?.fps)) ? Number(params.fps) : 12;
    const showOnion = (params?.onion ?? "on") !== "off";
    const boil = Math.max(0, Math.min(3, Number(params?.boil ?? 1.5)));
    const paletteKey = ["lightbox", "blueprint", "ink"].includes(params?.palette) ? params.palette : "lightbox";

    const PALETTES = {
      lightbox: {
        bg: "#f4eedc",
        paperGlow: "#fffaf0",
        peg: "#d8cdb2",
        pegHole: "#8b7f66",
        ink: "#262320",
        flagFill: "#e45d3a",
        prev: "rgba(220, 62, 62, 0.34)",
        next: "rgba(44, 122, 218, 0.32)",
        grid: "rgba(120, 102, 74, 0.08)",
        accent: "#d95b2b",
        hud: "#574c3d",
        stripBg: "#e9e0c8",
      },
      blueprint: {
        bg: "#162d47",
        paperGlow: "#1f3e60",
        peg: "#102238",
        pegHole: "#6da6d8",
        ink: "#eef6ff",
        flagFill: "#f2b84b",
        prev: "rgba(255, 108, 108, 0.36)",
        next: "rgba(104, 214, 255, 0.34)",
        grid: "rgba(155, 206, 255, 0.11)",
        accent: "#ffd166",
        hud: "#cfe5fa",
        stripBg: "#11243a",
      },
      ink: {
        bg: "#f8f8f6",
        paperGlow: "#ffffff",
        peg: "#e3e3de",
        pegHole: "#9a9a94",
        ink: "#1c1f24",
        flagFill: "#3d7a80",
        prev: "rgba(216, 60, 60, 0.30)",
        next: "rgba(38, 108, 208, 0.28)",
        grid: "rgba(40, 46, 54, 0.06)",
        accent: "#2d6a70",
        hud: "#4a515a",
        stripBg: "#ecece8",
      },
    };
    const pal = PALETTES[paletteKey];

    const hash = (n) => {
      let x = (n | 0) * 374761393 + 668265263;
      x = Math.imul(x ^ (x >>> 13), 1274126177);
      return (((x ^ (x >>> 16)) >>> 0) / 4294967296) * 2 - 1;
    };

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.06);
    const stripH = Math.round(minDim * 0.14);
    const pegH = Math.round(minDim * 0.07);
    const stageTop = pad + pegH;
    const stageBottom = h - pad - stripH;
    const stageH = stageBottom - stageTop;
    const stageW = w - pad * 2;
    const cx = w * 0.5;
    const groundY = stageTop + stageH * 0.80;
    const unit = Math.min(stageW * 0.36, stageH * 0.58);
    const totalCycleFrames = 12;

    // 预生成纸面颗粒坐标（固定不变，零抖动闪烁）
    const specks = [];
    for (let i = 0; i < 160; i++) {
      specks.push({
        x: (hash(i * 11 + 3) * 0.5 + 0.5) * w,
        y: (hash(i * 17 + 7) * 0.5 + 0.5) * h,
        r: 0.7 + (hash(i * 23 + 11) * 0.5 + 0.5) * 1.4,
        a: 0.03 + (hash(i * 29 + 13) * 0.5 + 0.5) * 0.06,
      });
    }

    // 抖动折线绘制，模拟手绘铅笔每张重绘时的笔触微偏
    const wobblePt = (x, y, frameSeed, id) => {
      const amp = boil * (minDim / 640) * 1.85;
      return [
        x + hash(frameSeed * 97 + id * 31 + 1) * amp,
        y + hash(frameSeed * 131 + id * 43 + 7) * amp,
      ];
    };

    const sketchLine = (x1, y1, x2, y2, frameSeed, id, width) => {
      const segs = 4;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const [px, py] = wobblePt(x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, frameSeed, id * 10 + i);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineWidth = width;
      ctx.stroke();
    };

    const sketchCircle = (x, y, rx, ry, frameSeed, id, width, fill) => {
      const n = 22;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const [px, py] = wobblePt(x + Math.cos(a) * rx, y + Math.sin(a) * ry, frameSeed, id * 30 + (i % n));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.lineWidth = width;
      ctx.stroke();
    };

    // 绘制单张逐帧姿势（phase in [0,1)）
    const drawPose = (phase, frameSeed, strokeColor, lineScale, isMain) => {
      const ang = phase * Math.PI * 2;
      // 弹跳弧线与挤压拉伸
      const bounce = Math.abs(Math.sin(ang));
      const sqRaw = Math.cos(ang * 2);
      const scaleY = 1 + (bounce < 0.25 ? -0.14 * (1 - bounce / 0.25) : 0.08 * sqRaw);
      const scaleX = 1 / scaleY;
      const travelX = Math.sin(ang) * unit * 0.28;
      const hopY = bounce * unit * 0.34;
      const bodyX = cx + travelX;
      const footBaseY = groundY - hopY;

      const hipY = footBaseY - unit * 0.28 * scaleY;
      const shoulderY = hipY - unit * 0.32 * scaleY;
      const headR = unit * 0.14;
      const headX = bodyX + Math.sin(ang) * unit * 0.03;
      const headY = shoulderY - headR * 1.15;
      const lean = Math.cos(ang) * unit * 0.05;

      const lw = Math.max(2, unit * 0.022) * lineScale;
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // 落地影子
      if (isMain) {
        const shScale = 1 - bounce * 0.42;
        ctx.save();
        ctx.globalAlpha = 0.16 * shScale;
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.ellipse(bodyX, groundY + lw * 0.6, unit * 0.22 * shScale, unit * 0.035 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 后腿与前腿
      const legSpread = Math.sin(ang) * unit * 0.18;
      const legLift = Math.max(0, Math.sin(ang)) * unit * 0.09;
      sketchLine(bodyX - unit * 0.05, hipY, bodyX - unit * 0.09 - legSpread * 0.5, footBaseY - legLift, frameSeed, 1, lw);
      sketchLine(bodyX + unit * 0.05, hipY, bodyX + unit * 0.09 + legSpread * 0.5, footBaseY - (unit * 0.07 - legLift * 0.5), frameSeed, 2, lw);

      // 躯干豆荚体
      sketchCircle(bodyX + lean * 0.4, (hipY + shoulderY) * 0.5, unit * 0.115 * scaleX, unit * 0.18 * scaleY, frameSeed, 3, lw, isMain ? pal.paperGlow : null);

      // 左手摆动
      const lArmX = bodyX - unit * 0.22 - Math.cos(ang) * unit * 0.06;
      const lArmY = shoulderY + unit * 0.12 + Math.sin(ang) * unit * 0.08;
      sketchLine(bodyX - unit * 0.08, shoulderY + unit * 0.04, lArmX, lArmY, frameSeed, 4, lw * 0.9);

      // 右手持旗手臂
      const wave = Math.sin(ang - 0.55);
      const handX = bodyX + unit * 0.22 + wave * unit * 0.07;
      const handY = shoulderY - unit * 0.12 - Math.abs(wave) * unit * 0.06;
      sketchLine(bodyX + unit * 0.08, shoulderY + unit * 0.02, handX, handY, frameSeed, 5, lw * 0.9);

      // 旗杆与挥舞三角旗
      const poleLen = unit * 0.72;
      const poleAng = -Math.PI * 0.36 + wave * 0.32;
      const tipX = handX + Math.cos(poleAng) * poleLen;
      const tipY = handY + Math.sin(poleAng) * poleLen;
      sketchLine(handX, handY, tipX, tipY, frameSeed, 6, lw * 0.85);

      const midX = handX + Math.cos(poleAng) * poleLen * 0.58;
      const midY = handY + Math.sin(poleAng) * poleLen * 0.58;
      const fLen = unit * 0.42;
      const flutter = Math.sin(ang - 1.25) * unit * 0.14;
      const flutter2 = Math.sin(ang - 1.95) * unit * 0.18;
      const tailX = tipX - fLen * 0.98;
      const tailY = (tipY + midY) * 0.5 + flutter2;
      const ctrlX = (tipX + tailX) * 0.5;
      const ctrlY = tipY - unit * 0.04 + flutter;

      ctx.beginPath();
      const [fx0, fy0] = wobblePt(tipX, tipY, frameSeed, 71);
      const [fx1, fy1] = wobblePt(ctrlX, ctrlY, frameSeed, 72);
      const [fx2, fy2] = wobblePt(tailX, tailY, frameSeed, 73);
      const [fx3, fy3] = wobblePt(midX, midY, frameSeed, 74);
      ctx.moveTo(fx0, fy0);
      ctx.quadraticCurveTo(fx1, fy1, fx2, fy2);
      ctx.quadraticCurveTo(ctrlX, midY + flutter * 0.8, fx3, fy3);
      ctx.closePath();
      if (isMain) {
        ctx.fillStyle = pal.flagFill;
        ctx.globalAlpha = 0.88;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = strokeColor;
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = lw * 0.82;
      ctx.stroke();

      // 头部与简单表情
      sketchCircle(headX + lean, headY, headR * scaleX, headR * scaleY, frameSeed, 8, lw, isMain ? pal.paperGlow : null);
      if (isMain) {
        ctx.fillStyle = strokeColor;
        const eyeY = headY - headR * 0.08;
        const eyeShift = Math.sin(ang) * headR * 0.12;
        ctx.beginPath();
        ctx.arc(headX + lean - headR * 0.28 + eyeShift, eyeY, headR * 0.11, 0, Math.PI * 2);
        ctx.arc(headX + lean + headR * 0.28 + eyeShift, eyeY, headR * 0.11, 0, Math.PI * 2);
        ctx.fill();
        // 微笑弧线
        ctx.beginPath();
        ctx.arc(headX + lean + eyeShift * 0.6, headY + headR * 0.16, headR * 0.28, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.lineWidth = lw * 0.65;
        ctx.stroke();
      }

      // 主画帧叠加轻量手绘双线描边，强化纸稿感
      if (isMain && boil > 0.2) {
        ctx.globalAlpha = 0.26;
        sketchCircle(headX + lean, headY, headR * scaleX * 1.01, headR * scaleY * 1.01, frameSeed + 503, 18, lw * 0.5, null);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    };

    const drawPegBar = () => {
      const barW = Math.min(stageW * 0.86, minDim * 0.95);
      const barH = pegH * 0.68;
      const bx = (w - barW) * 0.5;
      const by = pad + (pegH - barH) * 0.5;

      ctx.fillStyle = pal.peg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, barW, barH, barH * 0.28);
      else ctx.rect(bx, by, barW, barH);
      ctx.fill();

      // 中间圆孔与两侧长圆孔（标准动画定位尺）
      ctx.fillStyle = pal.pegHole;
      ctx.beginPath();
      ctx.arc(cx, by + barH * 0.5, barH * 0.22, 0, Math.PI * 2);
      ctx.fill();

      const slotW = barH * 0.72;
      const slotH = barH * 0.34;
      for (const side of [-1, 1]) {
        const sx = cx + side * barW * 0.32 - slotW * 0.5;
        const sy = by + (barH - slotH) * 0.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(sx, sy, slotW, slotH, slotH * 0.5);
        else ctx.rect(sx, sy, slotW, slotH);
        ctx.fill();
      }
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(13, Math.round(minDim * 0.026));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 防浮点跳帧铁律：加 1e-4 容差并钳位 frac
        const pos = t * fps + 1e-4;
        const step = Math.floor(pos);
        const frac = Math.max(0, pos - step);
        const cycleIdx = ((step % totalCycleFrames) + totalCycleFrames) % totalCycleFrames;
        const phaseOf = (idx) => (((idx % totalCycleFrames) + totalCycleFrames) % totalCycleFrames) / totalCycleFrames;

        // 暖色灯台背光渐变
        const grad = ctx.createRadialGradient(cx, stageTop + stageH * 0.45, minDim * 0.05, cx, stageTop + stageH * 0.45, Math.max(w, h) * 0.75);
        grad.addColorStop(0, pal.paperGlow);
        grad.addColorStop(1, pal.bg);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // 纸面细网格
        const gStep = Math.max(24, Math.round(minDim * 0.055));
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = pad; x <= w - pad; x += gStep) {
          ctx.moveTo(x + 0.5, stageTop);
          ctx.lineTo(x + 0.5, stageBottom);
        }
        for (let y = stageTop; y <= stageBottom; y += gStep) {
          ctx.moveTo(pad, y + 0.5);
          ctx.lineTo(w - pad, y + 0.5);
        }
        ctx.stroke();

        // 固定纸纤维微粒
        ctx.fillStyle = pal.ink;
        for (const sp of specks) {
          ctx.globalAlpha = sp.a;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        drawPegBar();

        // 地平参考线
        ctx.strokeStyle = pal.hud;
        ctx.globalAlpha = 0.25;
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pad + stageW * 0.1, groundY);
        ctx.lineTo(w - pad - stageW * 0.1, groundY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // 洋葱皮：前帧红（-2, -1）与后帧蓝（+1, +2）
        if (showOnion) {
          drawPose(phaseOf(step - 2), step - 2, pal.prev.replace("0.34", "0.16").replace("0.36", "0.18").replace("0.30", "0.14"), 0.85, false);
          drawPose(phaseOf(step - 1), step - 1, pal.prev, 0.9, false);
          drawPose(phaseOf(step + 2), step + 2, pal.next.replace("0.32", "0.15").replace("0.34", "0.17").replace("0.28", "0.13"), 0.85, false);
          drawPose(phaseOf(step + 1), step + 1, pal.next, 0.9, false);
        }

        // 当前手绘主帧
        drawPose(phaseOf(step), step, pal.ink, 1.15, true);

        // 顶部状态标注
        ctx.font = `600 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = pal.hud;
        ctx.fillText(`传统二维逐帧 · ${fps} 张/秒`, pad, stageTop + fontMd * 0.9);

        if (showOnion) {
          ctx.textAlign = "right";
          ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
          const ly = stageTop + fontMd * 0.9;
          ctx.fillStyle = pal.prev.replace(/0\.\d+\)$/, "0.95)");
          ctx.fillText("● 前帧(红)", w - pad - fontSm * 6.2, ly);
          ctx.fillStyle = pal.next.replace(/0\.\d+\)$/, "0.95)");
          ctx.fillText("● 后帧(蓝)", w - pad, ly);
        }

        // 底部帧表进度条（12 格循环）
        const barY = stageBottom + stripH * 0.18;
        const barH = stripH * 0.56;
        const gap = Math.max(4, Math.round(stageW * 0.008));
        const cellW = (stageW - gap * (totalCycleFrames - 1)) / totalCycleFrames;
        for (let i = 0; i < totalCycleFrames; i++) {
          const x = pad + i * (cellW + gap);
          const isCur = i === cycleIdx;
          const isPrev = showOnion && (i === (cycleIdx - 1 + totalCycleFrames) % totalCycleFrames || i === (cycleIdx - 2 + totalCycleFrames) % totalCycleFrames);
          const isNext = showOnion && (i === (cycleIdx + 1) % totalCycleFrames || i === (cycleIdx + 2) % totalCycleFrames);

          ctx.fillStyle = isCur ? pal.accent : isPrev ? pal.prev : isNext ? pal.next : pal.stripBg;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, barY, cellW, barH, Math.min(6, barH * 0.16));
          else ctx.rect(x, barY, cellW, barH);
          ctx.fill();

          if (isCur) {
            ctx.fillStyle = pal.paperGlow;
            ctx.fillRect(x, barY + barH - 4, cellW * (1 - Math.min(1, frac)), 4);
          }

          ctx.font = `${isCur ? "700" : "400"} ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = isCur ? "#ffffff" : pal.hud;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1).padStart(2, "0"), x + cellW * 0.5, barY + barH * 0.5);
        }

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.hud;
        ctx.textAlign = "center";
        ctx.fillText(`第 ${String(cycleIdx + 1).padStart(2, "0")} / ${totalCycleFrames} 张原画循环  ·  笔触抖动 ${boil.toFixed(1)}`, cx, h - pad * 0.65);
      },
      facts: () => ({ fps, showOnion, boil, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
