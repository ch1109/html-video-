/* N347 预备蓄力动作：反向压低蓄力 → 停顿定格 → 爆发极值帧弹射 → 抛物线回落缓冲。
 * 含右侧无蓄力对比虚影与底部动态高度曲线标尺。纯 Canvas 2D 确定性实现。 */
AVSLook.sample("N347", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const power = Math.max(1, Math.min(3, Number(params?.power ?? 2)));
    const showCompare = (params?.compare ?? "on") !== "off";
    const paletteKey = params?.palette === "paper" ? "paper" : "studio";

    const PALETTES = {
      studio: {
        bg: "#121722",
        panel: "#192130",
        grid: "rgba(160, 195, 240, 0.08)",
        text: "#eef4ff",
        muted: "rgba(195, 212, 238, 0.68)",
        body: "#ff9b42",
        ear: "#ffd166",
        ghost: "rgba(140, 175, 220, 0.42)",
        charge: "#ff5a5f",
        burst: "#45e3c6",
        ground: "rgba(190, 212, 240, 0.30)",
      },
      paper: {
        bg: "#f5f1e8",
        panel: "#ffffff",
        grid: "rgba(38, 48, 60, 0.07)",
        text: "#1d242e",
        muted: "rgba(44, 54, 68, 0.65)",
        body: "#e06d2b",
        ear: "#f2a649",
        ghost: "rgba(86, 106, 128, 0.38)",
        charge: "#d63b47",
        burst: "#138f7c",
        ground: "rgba(40, 50, 62, 0.28)",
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
    const pad = Math.round(minDim * 0.06);
    const chartH = Math.round(minDim * 0.16);
    const groundY = h - pad - chartH - minDim * 0.055;
    const maxJumpH = Math.max(120, groundY - pad - minDim * 0.18);
    const bodyR = Math.max(24, Math.min(minDim * 0.088, maxJumpH * 0.26));

    const easeOut = (u) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
    const easeInOut = (u) => {
      const x = Math.max(0, Math.min(1, u));
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    };

    // 状态函数：返回 { yNorm, sx, sy, phase, label, charge }
    const evalHero = (t) => {
      const cAmt = 0.22 + (power - 1) * 0.095;
      const jumpGain = 0.78 + (power - 1) * 0.11;
      if (t < 0.55) {
        const b = Math.sin(t * 5) * 0.02;
        return { yNorm: 0, sx: 1 + b, sy: 1 - b, phase: "idle", label: "① 预备站稳", charge: 0 };
      }
      if (t < 1.45) {
        // 明显反向压低蓄力
        const u = easeInOut((t - 0.55) / 0.90);
        const sy = 1 - u * cAmt * 1.45;
        return { yNorm: -u * 0.08 * power, sx: 1 / Math.sqrt(sy), sy, phase: "charge", label: "② 反向蓄力压低", charge: u };
      }
      if (t < 1.72) {
        // 极短蓄力停顿（Anticipation Hold）
        const vib = Math.sin((t - 1.45) * 90) * 0.014;
        const sy = 1 - cAmt * 1.45 + vib;
        return { yNorm: -0.08 * power, sx: 1 / Math.sqrt(sy), sy, phase: "hold", label: "③ 蓄力停顿定格", charge: 1 };
      }
      if (t < 2.25) {
        // 爆发弹射极值帧拉伸
        const u = (t - 1.72) / 0.53;
        const e = easeOut(u);
        const stretch = 1 + (1 - u) * (0.36 + power * 0.07);
        return { yNorm: e * jumpGain, sx: 1 / Math.sqrt(stretch), sy: stretch, phase: "burst", label: "④ 极值帧爆发弹射", charge: 0 };
      }
      if (t < 3.45) {
        // 高空抛物线顶点滞空与下落
        const u = (t - 2.25) / 1.20;
        const apex = 1 - Math.pow(u * 2 - 1, 2);
        const yNorm = jumpGain * (u < 0.5 ? 1 - (0.5 - u) * 0.12 : 1 - Math.pow((u - 0.5) * 2, 2));
        const sy = u > 0.65 ? 1 + (u - 0.65) * 0.72 : 0.94 + apex * 0.08;
        return { yNorm: Math.max(0, yNorm), sx: 1 / Math.sqrt(sy), sy, phase: "air", label: "⑤ 腾空滞空与加速下落", charge: 0 };
      }
      if (t < 4.15) {
        // 落地挤压缓冲与阻尼回弹
        const u = (t - 3.45) / 0.70;
        const damp = Math.exp(-u * 5.2) * Math.cos(u * Math.PI * 3.2);
        const sy = Math.max(0.66, 1 - damp * 0.34);
        return { yNorm: 0, sx: 1 / Math.sqrt(sy), sy, phase: "settle", label: "⑥ 落地缓冲收势", charge: 0 };
      }
      return { yNorm: 0, sx: 1, sy: 1, phase: "idle", label: "① 回到预备姿态", charge: 0 };
    };

    // 无蓄力刚性对比体（直接原地起跳，力感平淡）
    const evalFlat = (t) => {
      if (t < 1.72 || t > 3.45) return { yNorm: 0 };
      const u = (t - 1.72) / (3.45 - 1.72);
      return { yNorm: 4 * u * (1 - u) * 0.58 };
    };

    const drawMascot = (cx, yBase, sx, sy, color, isGhost, charge) => {
      ctx.save();
      ctx.translate(cx, yBase);
      ctx.scale(sx, sy);

      const hR = bodyR;
      if (isGhost) {
        ctx.strokeStyle = color;
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -hR, hR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }

      // 两只竖耳朵（随蓄力往后压低，强化情绪）
      const earDroop = charge * 0.45;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * hR * 0.46, -hR * 1.72);
        ctx.rotate(side * (0.24 + earDroop));
        ctx.fillStyle = pal.ear;
        ctx.beginPath();
        ctx.ellipse(0, -hR * 0.36, hR * 0.22, hR * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 圆润弹性身体
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, -hR, hR, 0, Math.PI * 2);
      ctx.fill();

      // 高光
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.ellipse(-hR * 0.32, -hR * 1.38, hR * 0.28, hR * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // 眼睛与嘴（蓄力时眯眼专注，爆发时瞪眼兴奋）
      ctx.fillStyle = "#1c1f24";
      ctx.strokeStyle = "#1c1f24";
      ctx.lineWidth = Math.max(2, hR * 0.08);
      ctx.lineCap = "round";
      if (charge > 0.3) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * hR * 0.40, -hR * 1.05);
          ctx.lineTo(side * hR * 0.16, -hR * 0.96);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(-hR * 0.28, -hR * 1.06, hR * 0.11, 0, Math.PI * 2);
        ctx.arc(hR * 0.28, -hR * 1.06, hR * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, -hR * 0.78, hR * (0.14 + charge * 0.04), 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      ctx.restore();
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        const pos = t * 24 + 1e-4;
        const step = Math.floor(pos);
        const frac = Math.max(0, pos - step);
        const st = evalHero(t);
        const fl = evalFlat(t);

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 背景网格
        const gs = Math.max(26, Math.round(minDim * 0.055));
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let y = pad; y <= groundY; y += gs) {
          ctx.moveTo(pad, y + 0.5);
          ctx.lineTo(w - pad, y + 0.5);
        }
        ctx.stroke();

        // 地面线
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pad, groundY);
        ctx.lineTo(w - pad, groundY);
        ctx.stroke();

        const heroX = showCompare ? w * 0.36 : w * 0.5;
        const ghostX = w * 0.68;

        // 高度参照线（虚线标出最大起跳峰）
        const peakY = groundY - maxJumpH;
        ctx.save();
        ctx.strokeStyle = pal.burst;
        ctx.globalAlpha = 0.25;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(pad, peakY);
        ctx.lineTo(w - pad, peakY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.burst;
        ctx.globalAlpha = 0.75;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText("蓄力爆发峰值高度", w - pad, peakY - 4);
        ctx.restore();

        // 爆发极值帧残影与速度线
        if (st.phase === "burst") {
          for (let k = 1; k <= 3; k++) {
            const pPrev = evalHero(Math.max(1.72, t - k * 0.05));
            ctx.save();
            ctx.globalAlpha = 0.26 - k * 0.06;
            drawMascot(heroX, groundY - pPrev.yNorm * maxJumpH, pPrev.sx, pPrev.sy, pal.burst, false, 0);
            ctx.restore();
          }
          ctx.save();
          ctx.strokeStyle = pal.burst;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2.5;
          for (const dx of [-bodyR * 1.15, -bodyR * 0.7, bodyR * 0.7, bodyR * 1.15]) {
            const yy = groundY - st.yNorm * maxJumpH;
            ctx.beginPath();
            ctx.moveTo(heroX + dx, yy + bodyR * 0.3);
            ctx.lineTo(heroX + dx, yy + bodyR * 1.9);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 蓄力向下箭头与蓄力环
        if (st.charge > 0.05) {
          ctx.save();
          ctx.strokeStyle = pal.charge;
          ctx.fillStyle = pal.charge;
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.35 + st.charge * 0.55;
          const rRing = bodyR * (1.55 - st.charge * 0.25);
          ctx.beginPath();
          ctx.arc(heroX, groundY - bodyR * 0.65, rRing, -Math.PI * 0.5, -Math.PI * 0.5 + st.charge * Math.PI * 2);
          ctx.stroke();

          // 向下箭头提示反向位移
          const ay = groundY - bodyR * 2.1 - (1 - st.charge) * 20;
          ctx.beginPath();
          ctx.moveTo(heroX, ay - 26);
          ctx.lineTo(heroX, ay + 6);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(heroX - 9, ay - 4);
          ctx.lineTo(heroX + 9, ay - 4);
          ctx.lineTo(heroX, ay + 12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 投影
        const shScale = Math.max(0.35, 1 - st.yNorm * 0.55);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.ellipse(heroX, groundY + 3, bodyR * 0.95 * st.sx * shScale, bodyR * 0.14 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // 主角
        drawMascot(heroX, groundY - Math.max(0, st.yNorm * maxJumpH), st.sx, st.sy, pal.body, false, st.charge);

        // 右侧对比虚影
        if (showCompare) {
          drawMascot(ghostX, groundY - fl.yNorm * maxJumpH, 1, 1, pal.ghost, true, 0);
          ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = pal.muted;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText("有预备蓄力（爆发力强）", heroX, groundY + 10);
          ctx.fillText("无蓄力直接起跳（对比）", ghostX, groundY + 10);
        }

        // 底部高度/时间曲线图
        const cx0 = pad;
        const cy0 = h - pad - chartH;
        const cw = w - pad * 2;
        ctx.fillStyle = pal.panel;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(cx0, cy0, cw, chartH, 10);
        else ctx.rect(cx0, cy0, cw, chartH);
        ctx.fill();

        const mapY = (yn) => cy0 + chartH * 0.72 - yn * chartH * 0.56;
        // 零线
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx0 + 12, mapY(0));
        ctx.lineTo(cx0 + cw - 12, mapY(0));
        ctx.stroke();

        // 曲线绘制
        ctx.strokeStyle = pal.body;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) {
          const tt = (i / 96) * DURATION;
          const x = cx0 + 12 + (i / 96) * (cw - 24);
          const y = mapY(evalHero(tt).yNorm);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        if (showCompare) {
          ctx.save();
          ctx.strokeStyle = pal.ghost;
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i <= 64; i++) {
            const tt = (i / 64) * DURATION;
            const x = cx0 + 12 + (i / 64) * (cw - 24);
            const y = mapY(evalFlat(tt).yNorm);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 当前时间扫描点
        const curX = cx0 + 12 + (t / DURATION) * (cw - 24);
        const curY = mapY(st.yNorm);
        ctx.strokeStyle = st.phase === "charge" || st.phase === "hold" ? pal.charge : pal.burst;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(curX, cy0 + 8);
        ctx.lineTo(curX, cy0 + chartH - 8);
        ctx.stroke();
        ctx.fillStyle = st.phase === "charge" || st.phase === "hold" ? pal.charge : pal.burst;
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // 顶部标题与当前阶段徽章
        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("预备蓄力动作 · 反向压缩与爆发对比", pad, pad);

        ctx.font = `700 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = st.phase === "charge" || st.phase === "hold" ? pal.charge : pal.burst;
        ctx.textAlign = "right";
        ctx.fillText(`${st.label}  ·  F${String(step).padStart(3, "0")} (${(frac * 100).toFixed(0)}%)`, w - pad, pad + 2);
      },
      facts: () => ({ power, showCompare, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
