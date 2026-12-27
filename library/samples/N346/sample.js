/* N346 转描动画：实拍比例跑步剪影底片 vs 12fps 逐帧微抖手绘描摹（line boil）。
 * 支持幕帘滑动、左右分屏与全叠加三种对照模式。纯 Canvas 2D 确定性实现。 */
AVSLook.sample("N346", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const view = ["wipe", "split", "overlay"].includes(params?.view) ? params.view : "wipe";
    const boil = Math.max(0, Math.min(3, Number(params?.boil ?? 1.8)));
    const style = params?.style === "chalk" ? "chalk" : "ink";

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
    const pad = Math.round(minDim * 0.055);
    const groundY = h * 0.78;
    const u = minDim * 0.14;

    const solveIK = (rx, ry, tx, ty, L1, L2, bendDir) => {
      const dx = tx - rx;
      const dy = ty - ry;
      const d = Math.max(Math.abs(L1 - L2) + 0.01, Math.min(L1 + L2 - 0.01, Math.hypot(dx, dy)));
      const base = Math.atan2(dy, dx);
      const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      const a1 = base + bendDir * a;
      return {
        mx: rx + Math.cos(a1) * L1,
        my: ry + Math.sin(a1) * L1,
        ex: rx + Math.cos(base) * d,
        ey: ry + Math.sin(base) * d,
      };
    };

    // 计算写实比例跑步人体关键点（用于底片剪影与转描线稿严格同源对照）
    const getRunnerPose = (t, cxPos) => {
      const ph = t * Math.PI * 2 * 1.35;
      const bob = Math.abs(Math.sin(ph)) * u * 0.28;
      const hipX = cxPos;
      const hipY = groundY - u * 1.98 - bob;
      const torsoLean = 0.28 + Math.sin(ph * 2) * 0.03;
      const shoulderX = hipX + Math.sin(torsoLean) * u * 1.25;
      const shoulderY = hipY - Math.cos(torsoLean) * u * 1.25;
      const headX = shoulderX + Math.sin(torsoLean + 0.06) * u * 0.56;
      const headY = shoulderY - Math.cos(torsoLean + 0.06) * u * 0.56;

      const stride = u * 1.15;
      const lift = u * 0.62;
      const fL = {
        x: hipX + Math.sin(ph) * stride - u * 0.06,
        y: groundY - Math.max(0, Math.cos(ph)) * lift,
      };
      const fR = {
        x: hipX + Math.sin(ph + Math.PI) * stride - u * 0.06,
        y: groundY - Math.max(0, Math.cos(ph + Math.PI)) * lift,
      };
      const hL = {
        x: shoulderX + Math.sin(ph + Math.PI) * u * 0.92 + u * 0.14,
        y: shoulderY + u * 0.55 - Math.abs(Math.cos(ph + Math.PI)) * u * 0.34,
      };
      const hR = {
        x: shoulderX + Math.sin(ph) * u * 0.92 + u * 0.14,
        y: shoulderY + u * 0.55 - Math.abs(Math.cos(ph)) * u * 0.34,
      };

      const legL = solveIK(hipX, hipY, fL.x, fL.y, u * 1.08, u * 1.05, -1);
      const legR = solveIK(hipX, hipY, fR.x, fR.y, u * 1.08, u * 1.05, -1);
      const armL = solveIK(shoulderX, shoulderY, hL.x, hL.y, u * 0.78, u * 0.72, 1);
      const armR = solveIK(shoulderX, shoulderY, hR.x, hR.y, u * 0.78, u * 0.72, 1);

      return { hipX, hipY, shoulderX, shoulderY, headX, headY, legL, legR, armL, armR, ph };
    };

    const drawCapsule = (x1, y1, x2, y2, r1, r2) => {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.arc(0, 0, r1, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(len, 0, r2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // 绘制底层“实拍感暗青胶片剪影底片”
    const drawFootageLayer = (pose, t) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1c2a30");
      g.addColorStop(0.72, "#2a3e45");
      g.addColorStop(1, "#121a1e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 缓慢后移的背景视差柱与道路透视线（强化实拍感）
      const scroll = (t * 220) % 240;
      ctx.fillStyle = "rgba(180, 220, 228, 0.06)";
      for (let x = -240; x < w + 240; x += 240) {
        ctx.fillRect(x - scroll, h * 0.14, 38, groundY - h * 0.14);
      }

      // 地面反光条带
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(0, groundY, w, 3);
      for (let x = -120; x < w + 120; x += 120) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
        ctx.fillRect(x - (t * 320) % 120, groundY + 18, 48, 4);
      }

      // 胶片边孔装饰
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(0, 0, w, pad * 0.55);
      ctx.fillRect(0, h - pad * 0.55, w, pad * 0.55);

      // 柔和实拍剪影影子
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(pose.hipX, groundY + 5, u * 0.95, u * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // 写实剪影主体（暗影 + 柔冷边缘光）
      ctx.fillStyle = "#0e1519";
      drawCapsule(pose.shoulderX, pose.shoulderY, pose.armL.mx, pose.armL.my, u * 0.15, u * 0.12);
      drawCapsule(pose.armL.mx, pose.armL.my, pose.armL.ex, pose.armL.ey, u * 0.12, u * 0.09);
      drawCapsule(pose.hipX, pose.hipY, pose.legL.mx, pose.legL.my, u * 0.21, u * 0.16);
      drawCapsule(pose.legL.mx, pose.legL.my, pose.legL.ex, pose.legL.ey, u * 0.15, u * 0.11);

      drawCapsule(pose.hipX, pose.hipY, pose.shoulderX, pose.shoulderY, u * 0.26, u * 0.31);
      ctx.beginPath();
      ctx.arc(pose.headX, pose.headY, u * 0.27, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#142026";
      drawCapsule(pose.hipX, pose.hipY, pose.legR.mx, pose.legR.my, u * 0.22, u * 0.16);
      drawCapsule(pose.legR.mx, pose.legR.my, pose.legR.ex, pose.legR.ey, u * 0.15, u * 0.11);
      drawCapsule(pose.shoulderX, pose.shoulderY, pose.armR.mx, pose.armR.my, u * 0.15, u * 0.12);
      drawCapsule(pose.armR.mx, pose.armR.my, pose.armR.ex, pose.armR.ey, u * 0.12, u * 0.09);

      // 边缘逆光高光弧
      ctx.strokeStyle = "rgba(155, 224, 232, 0.42)";
      ctx.lineWidth = Math.max(2, u * 0.03);
      ctx.beginPath();
      ctx.arc(pose.headX, pose.headY, u * 0.27, -Math.PI * 0.85, -Math.PI * 0.1);
      ctx.stroke();

      // 底片胶片时间戳（先算总帧数再取余，避免整数秒边界输出 00:24）
      const totalF = Math.floor(t * 24 + 1e-4);
      const sec = Math.floor(totalF / 24);
      const frm = totalF % 24;
      ctx.font = `400 ${Math.max(11, Math.round(minDim * 0.02))}px "Noto Sans SC", monospace, sans-serif`;
      ctx.fillStyle = "rgba(210, 238, 240, 0.72)";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`REF_PLATE  00:00:0${sec}:${String(frm).padStart(2, "0")}`, pad, pad * 0.9);
    };

    const wob = (x, y, fSeed, id) => {
      const amp = boil * (minDim / 640) * 2.2;
      return [
        x + hash(fSeed * 101 + id * 37 + 3) * amp,
        y + hash(fSeed * 149 + id * 53 + 9) * amp,
      ];
    };

    const drawInkLimb = (x1, y1, x2, y2, r, fSeed, id, color, lw) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * r;
      const ny = (dx / len) * r;
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // 两侧略带抖动的轮廓描边（转描最具辨识度的手工轮廓线）
      for (const s of [-1, 1]) {
        ctx.beginPath();
        const segs = 4;
        for (let i = 0; i <= segs; i++) {
          const u0 = i / segs;
          const taper = 1 - u0 * 0.24;
          const [px, py] = wob(x1 + dx * u0 + nx * s * taper, y1 + dy * u0 + ny * s * taper, fSeed, id * 20 + s * 5 + i);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // 中间轻量速写排线
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      const [mx0, my0] = wob(x1 + dx * 0.2, y1 + dy * 0.2, fSeed, id * 41);
      const [mx1, my1] = wob(x1 + dx * 0.8, y1 + dy * 0.8, fSeed, id * 42);
      ctx.moveTo(mx0, my0);
      ctx.lineTo(mx1, my1);
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
      ctx.restore();
    };

    // 绘制顶层手绘转描层（12fps 离散重绘 + line boil）
    const drawRotoscopeLayer = (pose, fSeed, transparentBg) => {
      const isInk = style === "ink";
      const bgCol = isInk ? "#f6f2e8" : "#18201d";
      const lineCol = isInk ? "#1f1d1b" : "#f5f4ee";
      const accentCol = isInk ? "#d84a32" : "#ffcb5c";

      if (!transparentBg) {
        ctx.fillStyle = bgCol;
        ctx.fillRect(0, 0, w, h);

        // 纸面/黑板轻微参考网格
        ctx.strokeStyle = isInk ? "rgba(60, 48, 36, 0.06)" : "rgba(255, 255, 255, 0.05)";
        ctx.lineWidth = 1;
        const gs = Math.max(26, Math.round(minDim * 0.055));
        ctx.beginPath();
        for (let y = 0; y < h; y += gs) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(w, y + 0.5);
        }
        ctx.stroke();

        // 手绘地平线
        ctx.strokeStyle = lineCol;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const [gx0, gy0] = wob(pad, groundY, fSeed, 90);
        const [gx1, gy1] = wob(w * 0.5, groundY, fSeed, 91);
        const [gx2, gy2] = wob(w - pad, groundY, fSeed, 92);
        ctx.moveTo(gx0, gy0);
        ctx.lineTo(gx1, gy1);
        ctx.lineTo(gx2, gy2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const lw = Math.max(2.2, u * 0.036);
      const drawColor = transparentBg ? accentCol : lineCol;

      // 动态速度弧线
      ctx.save();
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = lw * 0.72;
      ctx.globalAlpha = 0.68;
      for (let i = 0; i < 3; i++) {
        const ly = pose.shoulderY + i * u * 0.65;
        const lx = pose.hipX - u * 1.15 - i * u * 0.25;
        const [ax, ay] = wob(lx, ly, fSeed, 120 + i);
        const [bx, by] = wob(lx - u * 0.72, ly + u * 0.04, fSeed, 130 + i);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      ctx.restore();

      // 手绘描摹人物各段轮廓
      drawInkLimb(pose.hipX, pose.hipY, pose.legL.mx, pose.legL.my, u * 0.19, fSeed, 1, drawColor, lw * 0.85);
      drawInkLimb(pose.legL.mx, pose.legL.my, pose.legL.ex, pose.legL.ey, u * 0.13, fSeed, 2, drawColor, lw * 0.85);
      drawInkLimb(pose.hipX, pose.hipY, pose.shoulderX, pose.shoulderY, u * 0.27, fSeed, 3, drawColor, lw);
      drawInkLimb(pose.hipX, pose.hipY, pose.legR.mx, pose.legR.my, u * 0.20, fSeed, 4, drawColor, lw);
      drawInkLimb(pose.legR.mx, pose.legR.my, pose.legR.ex, pose.legR.ey, u * 0.14, fSeed, 5, drawColor, lw);
      drawInkLimb(pose.shoulderX, pose.shoulderY, pose.armL.mx, pose.armL.my, u * 0.13, fSeed, 6, drawColor, lw * 0.85);
      drawInkLimb(pose.armL.mx, pose.armL.my, pose.armL.ex, pose.armL.ey, u * 0.10, fSeed, 7, drawColor, lw * 0.85);
      drawInkLimb(pose.shoulderX, pose.shoulderY, pose.armR.mx, pose.armR.my, u * 0.14, fSeed, 8, drawColor, lw);
      drawInkLimb(pose.armR.mx, pose.armR.my, pose.armR.ex, pose.armR.ey, u * 0.11, fSeed, 9, drawColor, lw);

      // 头部手绘双圈线
      ctx.strokeStyle = drawColor;
      ctx.lineWidth = lw;
      const drawHeadLoop = (seedOff, alpha) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let i = 0; i <= 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const [px, py] = wob(pose.headX + Math.cos(a) * u * 0.27, pose.headY + Math.sin(a) * u * 0.27, fSeed + seedOff, 200 + (i % 18));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      };
      drawHeadLoop(0, 1);
      drawHeadLoop(71, 0.36);

      // 彩色强调高光笔触（仅在独立纸面层突出转描美学）
      if (!transparentBg) {
        ctx.save();
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = lw * 1.1;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        const [sx0, sy0] = wob(pose.shoulderX - u * 0.08, pose.shoulderY - u * 0.1, fSeed, 301);
        const [sx1, sy1] = wob(pose.hipX - u * 0.04, pose.hipY + u * 0.05, fSeed, 302);
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.stroke();
        ctx.restore();
      }
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 描摹线以 12fps 离散刷新，保证经典 line boil 节奏
        const pos = t * 12 + 1e-4;
        const step = Math.floor(pos);
        const frac = Math.max(0, pos - step);
        const rotoT = step / 12;

        if (view === "split") {
          const splitX = w * 0.5;
          const poseLeft = getRunnerPose(t, w * 0.25);
          const poseRight = getRunnerPose(rotoT, w * 0.75);

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, splitX, h);
          ctx.clip();
          drawFootageLayer(poseLeft, t);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.rect(splitX, 0, w - splitX, h);
          ctx.clip();
          drawRotoscopeLayer(poseRight, step, false);
          ctx.restore();

          ctx.fillStyle = "#ffcb5c";
          ctx.fillRect(splitX - 1.5, 0, 3, h);
        } else if (view === "overlay") {
          const poseBase = getRunnerPose(t, w * 0.5);
          const poseRoto = getRunnerPose(rotoT, w * 0.5);
          drawFootageLayer(poseBase, t);
          drawRotoscopeLayer(poseRoto, step, true);
        } else {
          // 动态幕帘扫过对照
          const splitRatio = 0.5 + 0.34 * Math.sin(t * Math.PI * 2 / DURATION - Math.PI * 0.5);
          const splitX = w * splitRatio;
          const poseBase = getRunnerPose(t, w * 0.5);
          const poseRoto = getRunnerPose(rotoT, w * 0.5);

          // 底层实拍剪影
          drawFootageLayer(poseBase, t);

          // 右侧裁切为手绘转描成品
          ctx.save();
          ctx.beginPath();
          ctx.rect(splitX, 0, w - splitX, h);
          ctx.clip();
          drawRotoscopeLayer(poseRoto, step, false);
          ctx.restore();

          // 滑动分界线与手柄圆标
          ctx.fillStyle = "#ffcb5c";
          ctx.fillRect(splitX - 1.5, 0, 3, h);
          ctx.beginPath();
          ctx.arc(splitX, h * 0.5, Math.max(12, minDim * 0.022), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1d1d1b";
          ctx.font = `700 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("⇄", splitX, h * 0.5);
        }

        // 顶部与底部双侧说明徽章
        ctx.font = `600 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.textBaseline = "bottom";
        ctx.textAlign = "left";
        ctx.fillStyle = "#d9f0f2";
        ctx.fillText("左：实拍剪影底片 (24fps)", pad, h - pad * 0.9);

        ctx.textAlign = "right";
        ctx.fillStyle = style === "ink" && view !== "overlay" ? "#1f1d1b" : "#ffcb5c";
        ctx.fillText("右：手绘转描线条 (12fps 微抖)", w - pad, h - pad * 0.9);

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillStyle = style === "ink" && view !== "overlay" ? "#5a5248" : "rgba(255,255,255,0.75)";
        ctx.fillText(`描摹帧 #${String(step).padStart(2, "0")} · 相位 ${(frac * 100).toFixed(0)}%`, w - pad, pad * 0.9);
      },
      facts: () => ({ view, boil, style, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
