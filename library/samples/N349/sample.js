/* N349 挤压拉伸与落地缓冲：严格面积/体积守恒（scaleX * scaleY === 1）弹跳弧线演示。
 * 含下落拉伸、触地瞬间扁平压宽、反弹拉伸、顶点正圆与刚性球对比。 */
AVSLook.sample("N349", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const squashAmt = Math.max(1, Math.min(3, Number(params?.squash ?? 2)));
    const showCompare = (params?.compare ?? "on") !== "off";
    const showArcs = (params?.arcs ?? "on") !== "off";

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.06);
    const groundY = h * 0.77;
    const ballR = Math.max(20, Math.min(minDim * 0.072, w * 0.055));
    const startX = pad + ballR * 1.6;
    const endX = w - pad - ballR * 1.6;
    const maxH = groundY - pad - minDim * 0.16;

    // 预定义 3 次衰减弹跳区间（含极短触地挤压停留窗口，保证视觉缓冲感）
    const BOUNCES = [
      { t0: 0.20, t1: 1.50, peak: 1.00, hitDur: 0.14 },
      { t0: 1.64, t1: 2.74, peak: 0.62, hitDur: 0.12 },
      { t0: 2.86, t1: 3.74, peak: 0.34, hitDur: 0.10 },
      { t0: 3.84, t1: 4.44, peak: 0.14, hitDur: 0.08 },
    ];

    const evalBall = (t) => {
      const k = 0.22 + (squashAmt - 1) * 0.11;
      const tNorm = Math.max(0, Math.min(1, (t - 0.20) / (4.52 - 0.20)));
      const x = startX + (endX - startX) * tNorm;

      // 开始前轻持高点
      if (t < BOUNCES[0].t0) {
        return { x: startX, yNorm: 1.0, sx: 1, sy: 1, rot: 0, phase: "高点预备", hitting: false, vx: 0, vy: 0 };
      }

      // 第一段自由下落
      if (t < 0.85) {
        const u = (t - BOUNCES[0].t0) / (0.85 - BOUNCES[0].t0);
        const yNorm = 1 - u * u;
        const speed = u * 1.4;
        const sy = 1 + speed * k;
        const sx = 1 / sy; // 严格面积守恒 sx * sy = 1
        const vx = (endX - startX) / 4.32;
        const vy = u * maxH * 2.2;
        const rot = Math.atan2(vy, vx) - Math.PI * 0.5;
        return { x, yNorm, sx, sy, rot: rot * 0.45, phase: "下落加速拉伸", hitting: false, vx, vy };
      }

      // 首次落地挤压
      if (t < 0.99) {
        const u = (t - 0.85) / 0.14;
        const sq = Math.sin(u * Math.PI);
        const sx = 1 + sq * (k * 1.95);
        const sy = 1 / sx; // 严格体积守恒
        return { x, yNorm: 0, sx, sy, rot: 0, phase: "触地扁平挤压", hitting: true, hitU: u, vx: 0, vy: 0 };
      }

      // 后续弹跳弧线
      const arcs = [
        { s: 0.99, e: 2.15, hit: 0.12, peak: 0.68 },
        { s: 2.27, e: 3.19, hit: 0.10, peak: 0.38 },
        { s: 3.29, e: 3.97, hit: 0.08, peak: 0.18 },
        { s: 4.05, e: 4.49, hit: 0.06, peak: 0.07 },
      ];
      for (const a of arcs) {
        if (t < a.e) {
          const u = (t - a.s) / (a.e - a.s);
          const yNorm = 4 * u * (1 - u) * a.peak;
          const vel = (1 - 2 * u) * Math.sqrt(a.peak);
          const stretch = Math.abs(vel) * k * 1.15;
          const sy = 1 + stretch;
          const sx = 1 / sy;
          const rot = Math.atan2(-vel * maxH * 1.9, (endX - startX) / 4.32) - Math.PI * 0.5;
          return {
            x, yNorm, sx, sy,
            rot: rot * 0.38,
            phase: Math.abs(u - 0.5) < 0.16 ? "顶点复原正圆" : u < 0.5 ? "起跳拉伸上升" : "加速下落拉伸",
            hitting: false,
            vx: 1, vy: -vel,
          };
        }
        if (t < a.e + a.hit) {
          const u = (t - a.e) / a.hit;
          const sq = Math.sin(u * Math.PI) * Math.sqrt(a.peak);
          const sx = 1 + sq * (k * 1.95);
          const sy = 1 / sx;
          return { x, yNorm: 0, sx, sy, rot: 0, phase: "触地扁平挤压", hitting: true, hitU: u, vx: 0, vy: 0 };
        }
      }
      return { x: endX, yNorm: 0, sx: 1, sy: 1, rot: 0, phase: "回弹收势静止", hitting: false, vx: 0, vy: 0 };
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        const pos = t * 24 + 1e-4;
        const step = Math.floor(pos);
        const frac = Math.max(0, pos - step);
        const st = evalBall(t);

        // 背景渐变
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#101824");
        bg.addColorStop(1, "#182334");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 地面线与斜纹填充
        ctx.fillStyle = "rgba(180, 210, 240, 0.06)";
        ctx.fillRect(0, groundY, w, h - groundY);
        ctx.strokeStyle = "rgba(180, 215, 250, 0.36)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pad, groundY);
        ctx.lineTo(w - pad, groundY);
        ctx.stroke();

        // 弧线轨迹与等时间间隔点阵（Timing Dots：顶部密、下落疏）
        if (showArcs) {
          ctx.save();
          ctx.strokeStyle = "rgba(92, 214, 242, 0.34)";
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i <= 140; i++) {
            const tt = 0.20 + (i / 140) * 4.35;
            const s = evalBall(tt);
            const py = groundY - ballR * s.sy - s.yNorm * maxH;
            if (i === 0) ctx.moveTo(s.x, py);
            else ctx.lineTo(s.x, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          for (let i = 0; i <= 36; i++) {
            const tt = 0.20 + i * 0.12;
            const s = evalBall(tt);
            const py = groundY - ballR * s.sy - s.yNorm * maxH;
            ctx.fillStyle = tt <= t ? "rgba(92, 214, 242, 0.85)" : "rgba(180, 210, 240, 0.22)";
            ctx.beginPath();
            ctx.arc(s.x, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 触地冲击涟漪尘环
        if (st.hitting) {
          const rRing = ballR * (1.2 + st.hitU * 1.45);
          ctx.save();
          ctx.strokeStyle = "rgba(255, 198, 92, 0.72)";
          ctx.globalAlpha = 1 - st.hitU;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(st.x, groundY, rRing, ballR * 0.22, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 投影
        const shScale = Math.max(0.32, 1 - st.yNorm * 0.58);
        ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
        ctx.beginPath();
        ctx.ellipse(st.x, groundY + 3, ballR * st.sx * shScale * 1.05, ballR * 0.16 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();

        const ballBottomY = groundY - st.yNorm * maxH;
        const centerY = ballBottomY - ballR * st.sy;

        // 刚性无变形对比球虚影
        if (showCompare) {
          ctx.save();
          ctx.strokeStyle = "rgba(200, 220, 245, 0.45)";
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(st.x, groundY - ballR - st.yNorm * maxH, ballR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 挤压拉伸弹跳球主体（严格 sx * sy === 1）
        ctx.save();
        ctx.translate(st.x, centerY);
        ctx.rotate(st.hitting ? 0 : st.rot);
        ctx.scale(st.sx, st.sy);

        const g = ctx.createRadialGradient(-ballR * 0.32, -ballR * 0.34, ballR * 0.12, 0, 0, ballR * 1.15);
        g.addColorStop(0, "#ffe08a");
        g.addColorStop(0.5, "#ff7b3b");
        g.addColorStop(1, "#c43825");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, ballR, 0, Math.PI * 2);
        ctx.fill();

        // 球面经纬高光带，帮助看清拉伸压缩与倾角
        ctx.strokeStyle = "rgba(255,255,255,0.34)";
        ctx.lineWidth = Math.max(2, ballR * 0.08);
        ctx.beginPath();
        ctx.arc(0, 0, ballR * 0.64, -Math.PI * 0.8, Math.PI * 0.15);
        ctx.stroke();
        ctx.restore();

        // 底部体积守恒实时读数仪表板
        const meterY = groundY + (h - groundY) * 0.50;
        const barW = Math.min(w * 0.44, 340);
        const areaRatio = st.sx * st.sy;

        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = "#eef5ff";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("挤压拉伸与落地缓冲 · 体积守恒演示", pad, pad);

        ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = st.hitting ? "#ffd166" : "#5cd6f2";
        ctx.textAlign = "right";
        ctx.fillText(`${st.phase}  ·  F${String(step).padStart(3, "0")} (${(frac * 100).toFixed(0)}%)`, w - pad, pad + 3);

        // 底部数值条
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = "rgba(220, 236, 255, 0.88)";
        ctx.fillText(`宽度 W = ${(st.sx * 100).toFixed(0)}%   高度 H = ${(st.sy * 100).toFixed(0)}%   面积 W×H = ${(areaRatio * 100).toFixed(0)}%（守恒）`, pad, meterY - fontSm * 0.85);

        // 双色对比尺
        const halfW = barW * 0.46;
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(pad, meterY + 4, halfW, 8);
        ctx.fillStyle = "#ff8c42";
        ctx.fillRect(pad, meterY + 4, Math.min(halfW, halfW * (st.sx / 1.8)), 8);

        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(pad + halfW + 16, meterY + 4, halfW, 8);
        ctx.fillStyle = "#5cd6f2";
        ctx.fillRect(pad + halfW + 16, meterY + 4, Math.min(halfW, halfW * (st.sy / 1.8)), 8);

        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(195, 214, 240, 0.68)";
        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillText("虚线圆 = 无形变刚性球对比", w - pad, meterY);
      },
      facts: () => ({ squashAmt, showCompare, showArcs, volumeConserved: true, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
