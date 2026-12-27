/* N345 二维骨骼绑定动画：真实 2-bone IK 解析求解 + 父子骨骼菱形链 + 分层剪纸肢体。
 * 纯 Canvas 2D 确定性实现。 */
AVSLook.sample("N345", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const mode = ["reach", "walk", "squat"].includes(params?.mode) ? params.mode : "reach";
    const rigOverlay = ["both", "bones", "cutout"].includes(params?.rigOverlay) ? params.rigOverlay : "both";
    const paletteKey = params?.palette === "paper" ? "paper" : "blueprint";

    const PALETTES = {
      blueprint: {
        bg: "#121b26",
        grid: "rgba(120, 175, 230, 0.08)",
        ground: "rgba(145, 200, 255, 0.28)",
        bodyFront: "#e8a45c",
        bodyBack: "#9b6432",
        torso: "#3d7ea6",
        head: "#f2d0a4",
        bone: "#5ee7ff",
        boneDim: "rgba(94, 231, 255, 0.45)",
        joint: "#ffffff",
        target: "#ff6b6b",
        text: "#e6f1fc",
        muted: "rgba(198, 218, 240, 0.72)",
      },
      paper: {
        bg: "#f2eee6",
        grid: "rgba(40, 52, 64, 0.07)",
        ground: "rgba(40, 52, 64, 0.24)",
        bodyFront: "#d97a45",
        bodyBack: "#a3532a",
        torso: "#2f6b7d",
        head: "#f5cfa0",
        bone: "#1769aa",
        boneDim: "rgba(23, 105, 170, 0.4)",
        joint: "#ffffff",
        target: "#d63b3b",
        text: "#1d2733",
        muted: "rgba(45, 58, 72, 0.72)",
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
    const cx = w * 0.5;
    const groundY = h * 0.79;
    const u = minDim * 0.145;

    // 精确两段式反向动力学解算（2-bone IK）
    const solveIK = (rx, ry, tx, ty, L1, L2, bendDir) => {
      const dx = tx - rx;
      const dy = ty - ry;
      const rawDist = Math.hypot(dx, dy);
      const maxD = L1 + L2 - 0.001;
      const minD = Math.abs(L1 - L2) + 0.001;
      const d = Math.max(minD, Math.min(maxD, rawDist));
      const baseAng = Math.atan2(dy, dx);
      const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
      const angA = Math.acos(Math.max(-1, Math.min(1, cosA)));
      const a1 = baseAng + bendDir * angA;
      const mx = rx + Math.cos(a1) * L1;
      const my = ry + Math.sin(a1) * L1;
      const ex = rx + Math.cos(baseAng) * d;
      const ey = ry + Math.sin(baseAng) * d;
      return { mx, my, ex, ey };
    };

    const drawCutoutLimb = (x1, y1, x2, y2, r1, r2, fill) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(ang);
      ctx.fillStyle = fill;
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = Math.max(1.2, u * 0.015);
      ctx.beginPath();
      ctx.arc(0, 0, r1, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(len, 0, r2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    // 绘制标准绑定软件菱形骨骼
    const drawBone = (x1, y1, x2, y2, color) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 2) return;
      const ang = Math.atan2(dy, dx);
      const wid = Math.min(len * 0.22, u * 0.13);
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.22, -wid);
      ctx.lineTo(len, 0);
      ctx.lineTo(len * 0.22, wid);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.8, u * 0.02);
      ctx.stroke();
      ctx.restore();
    };

    const drawJoint = (x, y, rad, ringColor) => {
      ctx.fillStyle = pal.joint;
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = Math.max(2, u * 0.024);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    const drawTarget = (x, y, label) => {
      const r = u * 0.14;
      ctx.save();
      ctx.strokeStyle = pal.target;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.moveTo(x - r * 1.5, y);
      ctx.lineTo(x + r * 1.5, y);
      ctx.moveTo(x, y - r * 1.5);
      ctx.lineTo(x, y + r * 1.5);
      ctx.stroke();
      ctx.fillStyle = pal.target;
      ctx.font = `600 ${Math.max(11, Math.round(minDim * 0.02))}px "Noto Sans SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + r * 1.7, y);
      ctx.restore();
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.028));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        const pos = t * 24 + 1e-4;
        const frame = Math.floor(pos);
        const frac = Math.max(0, pos - frame);
        const qT = (frame + Math.min(1, frac)) / 24;
        const ph = qT * Math.PI * 2 * 0.72;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 工程网格
        const gs = Math.max(24, Math.round(minDim * 0.05));
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= w; x += gs) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, h);
        }
        for (let y = 0; y <= h; y += gs) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(w, y + 0.5);
        }
        ctx.stroke();

        // 地平线
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, groundY);
        ctx.lineTo(w - pad, groundY);
        ctx.stroke();

        // 角色根骨骼与 IK 目标计算
        const thighL = u * 1.05;
        const calfL = u * 1.05;
        const upperArmL = u * 0.86;
        const foreArmL = u * 0.82;
        const torsoL = u * 1.38;

        let hipX = cx - u * 0.15;
        let hipY = groundY - u * 1.88;
        let torsoAng = -Math.PI * 0.5 + 0.06;
        let footLT = { x: cx - u * 0.45, y: groundY };
        let footRT = { x: cx + u * 0.20, y: groundY };
        let handLT = { x: cx - u * 0.85, y: groundY - u * 2.15 };
        let handRT = { x: cx + u * 1.45, y: groundY - u * 2.75 };

        if (mode === "reach") {
          hipY = groundY - u * 1.85 + Math.sin(ph) * u * 0.10;
          torsoAng = -Math.PI * 0.5 + 0.14 + Math.sin(ph) * 0.10;
          handRT = {
            x: cx + u * 1.15 + Math.cos(ph * 0.85) * u * 0.65,
            y: groundY - u * 2.95 + Math.sin(ph * 1.7) * u * 0.72,
          };
          handLT = {
            x: cx - u * 0.92 - Math.cos(ph * 0.85) * u * 0.18,
            y: groundY - u * 2.25 + Math.sin(ph) * u * 0.22,
          };
        } else if (mode === "walk") {
          const wp = qT * Math.PI * 2 * 0.95;
          hipY = groundY - u * 1.82 + Math.abs(Math.sin(wp)) * u * 0.14;
          torsoAng = -Math.PI * 0.5 + 0.08 + Math.sin(wp * 2) * 0.04;
          footLT = {
            x: cx + Math.sin(wp) * u * 0.78,
            y: groundY - Math.max(0, Math.cos(wp)) * u * 0.36,
          };
          footRT = {
            x: cx + Math.sin(wp + Math.PI) * u * 0.78,
            y: groundY - Math.max(0, Math.cos(wp + Math.PI)) * u * 0.36,
          };
          handRT = {
            x: cx + Math.sin(wp) * u * 0.75 + u * 0.12,
            y: groundY - u * 2.05 - Math.abs(Math.sin(wp)) * u * 0.2,
          };
          handLT = {
            x: cx + Math.sin(wp + Math.PI) * u * 0.75 - u * 0.12,
            y: groundY - u * 2.05 - Math.abs(Math.sin(wp + Math.PI)) * u * 0.2,
          };
        } else {
          // squat 重心下蹲测试，双脚 IK 牢牢钉在地面不打滑
          const sq = 0.5 - 0.5 * Math.cos(ph * 1.25);
          hipY = groundY - u * (1.88 - sq * 0.78);
          hipX = cx - sq * u * 0.28;
          torsoAng = -Math.PI * 0.5 + 0.06 + sq * 0.38;
          handRT = { x: cx + u * (0.65 + sq * 0.85), y: groundY - u * (2.2 + sq * 0.1) };
          handLT = { x: cx + u * (0.35 + sq * 0.75), y: groundY - u * (2.15 + sq * 0.15) };
        }

        const chestX = hipX + Math.cos(torsoAng) * torsoL;
        const chestY = hipY + Math.sin(torsoAng) * torsoL;
        const neckX = chestX + Math.cos(torsoAng - 0.08) * u * 0.28;
        const neckY = chestY + Math.sin(torsoAng - 0.08) * u * 0.28;
        const headX = neckX + Math.cos(torsoAng - 0.06) * u * 0.38;
        const headY = neckY + Math.sin(torsoAng - 0.06) * u * 0.38;

        // 求解四肢 IK（bendDir: -1 向前屈膝/向后屈肘）
        const legL = solveIK(hipX - u * 0.08, hipY, footLT.x, footLT.y, thighL, calfL, -1);
        const legR = solveIK(hipX + u * 0.08, hipY, footRT.x, footRT.y, thighL, calfL, -1);
        const armL = solveIK(chestX - u * 0.06, chestY + u * 0.08, handLT.x, handLT.y, upperArmL, foreArmL, 1);
        const armR = solveIK(chestX + u * 0.06, chestY + u * 0.08, handRT.x, handRT.y, upperArmL, foreArmL, 1);

        // 地面投影影
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.ellipse(hipX, groundY + 4, u * 0.9, u * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();

        const showCutout = rigOverlay !== "bones";
        const showBones = rigOverlay !== "cutout";

        // 剪纸肢体渲染（严格按 Z 轴顺序：后臂 -> 后腿 -> 躯干 -> 头 -> 前腿 -> 前臂）
        if (showCutout) {
          ctx.save();
          if (showBones) ctx.globalAlpha = 0.80;
          drawCutoutLimb(chestX, chestY + u * 0.08, armL.mx, armL.my, u * 0.17, u * 0.14, pal.bodyBack);
          drawCutoutLimb(armL.mx, armL.my, armL.ex, armL.ey, u * 0.13, u * 0.11, pal.bodyBack);
          drawCutoutLimb(hipX, hipY, legL.mx, legL.my, u * 0.22, u * 0.17, pal.bodyBack);
          drawCutoutLimb(legL.mx, legL.my, legL.ex, legL.ey, u * 0.16, u * 0.13, pal.bodyBack);

          // 躯干圆角剪纸片
          drawCutoutLimb(hipX, hipY, chestX, chestY, u * 0.30, u * 0.34, pal.torso);

          // 头部
          ctx.fillStyle = pal.head;
          ctx.strokeStyle = "rgba(0,0,0,0.22)";
          ctx.lineWidth = Math.max(1.2, u * 0.015);
          ctx.beginPath();
          ctx.arc(headX, headY, u * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // 侧面眼神方向
          ctx.fillStyle = "#222";
          ctx.beginPath();
          ctx.arc(headX + u * 0.17, headY - u * 0.03, u * 0.05, 0, Math.PI * 2);
          ctx.fill();

          // 前腿与前臂
          drawCutoutLimb(hipX, hipY, legR.mx, legR.my, u * 0.22, u * 0.17, pal.bodyFront);
          drawCutoutLimb(legR.mx, legR.my, legR.ex, legR.ey, u * 0.16, u * 0.13, pal.bodyFront);
          drawCutoutLimb(chestX, chestY + u * 0.08, armR.mx, armR.my, u * 0.17, u * 0.14, pal.bodyFront);
          drawCutoutLimb(armR.mx, armR.my, armR.ex, armR.ey, u * 0.13, u * 0.11, pal.bodyFront);
          ctx.restore();
        }

        // 顶层父子骨骼链与 IK 靶心
        if (showBones) {
          // 虚线显示 IK 追踪关系
          ctx.save();
          ctx.strokeStyle = pal.target;
          ctx.globalAlpha = 0.55;
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(chestX, chestY + u * 0.08);
          ctx.lineTo(handRT.x, handRT.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          drawBone(hipX, hipY, chestX, chestY, pal.bone);
          drawBone(chestX, chestY, neckX, neckY, pal.bone);
          drawBone(neckX, neckY, headX, headY, pal.bone);

          drawBone(hipX - u * 0.08, hipY, legL.mx, legL.my, pal.boneDim);
          drawBone(legL.mx, legL.my, legL.ex, legL.ey, pal.boneDim);
          drawBone(hipX + u * 0.08, hipY, legR.mx, legR.my, pal.bone);
          drawBone(legR.mx, legR.my, legR.ex, legR.ey, pal.bone);

          drawBone(chestX - u * 0.06, chestY + u * 0.08, armL.mx, armL.my, pal.boneDim);
          drawBone(armL.mx, armL.my, armL.ex, armL.ey, pal.boneDim);
          drawBone(chestX + u * 0.06, chestY + u * 0.08, armR.mx, armR.my, pal.bone);
          drawBone(armR.mx, armR.my, armR.ex, armR.ey, pal.bone);

          const jr = Math.max(4, u * 0.068);
          drawJoint(hipX, hipY, jr * 1.25, pal.bone);
          drawJoint(chestX, chestY, jr * 1.1, pal.bone);
          drawJoint(neckX, neckY, jr * 0.85, pal.bone);
          drawJoint(legL.mx, legL.my, jr * 0.9, pal.boneDim);
          drawJoint(legR.mx, legR.my, jr, pal.bone);
          drawJoint(armL.mx, armL.my, jr * 0.85, pal.boneDim);
          drawJoint(armR.mx, armR.my, jr * 0.95, pal.bone);

          drawTarget(handRT.x, handRT.y, "IK_手腕");
          drawTarget(footLT.x, footLT.y, "IK_左脚");
          drawTarget(footRT.x, footRT.y, "IK_右脚");
        }

        // 左上角标题与层级图例
        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("二维骨骼绑定动画 · 父子链与 IK 逆向解算", pad, pad);

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.fillText("Root(骨盆) → Spine(胸腔) → Neck → Head  |  四肢两段式 IK 锁定末端", pad, pad + fontMd * 1.45);

        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = pal.muted;
        ctx.fillText(`模式：${mode === "reach" ? "IK 伸手追踪" : mode === "walk" ? "步态锁脚" : "下蹲重心测试"}  ·  图层：${rigOverlay}`, pad, h - pad);

        ctx.textAlign = "right";
        ctx.fillText(`24fps · F${String(frame).padStart(3, "0")}`, w - pad, h - pad);
      },
      facts: () => ({ mode, rigOverlay, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
