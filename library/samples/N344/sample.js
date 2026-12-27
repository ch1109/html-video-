/* N344 沙画透光推演：暖金背光玻璃沙盘上的确定性细沙聚散蜕变。
 * 形态演进：远山弯月 → 扫抹化波湖面 → 浪峰聚鸟掠月。零非确定性随机与系统时钟。 */
AVSLook.sample("N344", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const tone = ["warm", "amber", "cool"].includes(params?.tone) ? params.tone : "warm";
    const grain = Math.max(1, Math.min(3, Number(params?.grain ?? 2)));
    const showSweep = (params?.sweep ?? "on") !== "off";

    const TONES = {
      warm: {
        frame: "#2a1e14",
        lightCenter: "#fff6d8",
        lightMid: "#f0c878",
        lightEdge: "#9d6a2e",
        sandDark: "#24160b",
        sandMid: "#4d2f17",
        sandThin: "#9c6b36",
        sweepTint: "rgba(255, 246, 214, 0.28)",
        hud: "rgba(255, 242, 212, 0.85)",
      },
      amber: {
        frame: "#1d120b",
        lightCenter: "#ffe6a8",
        lightMid: "#d97a29",
        lightEdge: "#6e2e11",
        sandDark: "#1a0c05",
        sandMid: "#3d1e0c",
        sandThin: "#85451b",
        sweepTint: "rgba(255, 224, 158, 0.26)",
        hud: "rgba(255, 228, 178, 0.85)",
      },
      cool: {
        frame: "#181d24",
        lightCenter: "#f4f8ff",
        lightMid: "#bfd4ec",
        lightEdge: "#566f8d",
        sandDark: "#12171e",
        sandMid: "#2b3746",
        sandThin: "#5f758e",
        sweepTint: "rgba(240, 248, 255, 0.28)",
        hud: "rgba(232, 242, 255, 0.85)",
      },
    };
    const pal = TONES[tone];

    const makeRng = (seed) => {
      let s = (seed * 0x9e3779b9) >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const border = Math.max(18, Math.round(minDim * 0.045));
    const sx = border;
    const sy = border;
    const sw = w - border * 2;
    const sh = h - border * 2;
    const cx = sx + sw * 0.5;
    const cy = sy + sh * 0.5;

    const easeInOut = (u) => {
      const x = Math.max(0, Math.min(1, u));
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    };

    // 预生成固定沙粒分布（三种形态共用一套沙粒索引，实现“同一盘沙被重新推抹”）
    const rng = makeRng(20261227);
    const N = 1600;
    const particles = [];

    const moonX = sx + sw * 0.68;
    const moonY = sy + sh * 0.28;
    const moonR = minDim * 0.115;

    for (let i = 0; i < N; i++) {
      const r1 = rng();
      const r2 = rng();
      const r3 = rng();

      // 形态 1：远山层叠 + 弯月四周厚沙框
      let p1x, p1y, p1w = 1;
      if (i < N * 0.58) {
        p1x = sx + r1 * sw;
        const nx = (p1x - sx) / sw;
        const ridge1 = 0.64 - 0.22 * Math.exp(-Math.pow((nx - 0.28) / 0.22, 2)) - 0.16 * Math.exp(-Math.pow((nx - 0.72) / 0.26, 2)) - 0.05 * Math.sin(nx * 14);
        const ridge2 = 0.77 - 0.12 * Math.exp(-Math.pow((nx - 0.52) / 0.30, 2)) - 0.03 * Math.cos(nx * 20);
        const base = i % 3 === 0 ? ridge2 : ridge1;
        p1y = sy + (base + Math.pow(r2, 1.35) * (1 - base)) * sh;
        p1w = i % 3 === 0 ? 1.25 : 0.95;
      } else if (i < N * 0.80) {
        // 环绕弯月的暗沙夜空晕边
        const ang = r1 * Math.PI * 2;
        const rad = moonR * (1.12 + r2 * 1.9);
        p1x = moonX + Math.cos(ang) * rad;
        p1y = moonY + Math.sin(ang) * rad;
        p1w = 0.65;
      } else {
        // 四角暗沙堆边
        const corner = i % 4;
        const cxC = corner % 2 === 0 ? sx : sx + sw;
        const cyC = corner < 2 ? sy : sy + sh;
        p1x = cxC + (corner % 2 === 0 ? 1 : -1) * Math.pow(r1, 1.6) * sw * 0.42;
        p1y = cyC + (corner < 2 ? 1 : -1) * Math.pow(r2, 1.6) * sh * 0.36;
        p1w = 1.1;
      }

      // 形态 2：湖面涟漪波纹 + 月影倒映
      let p2x, p2y, p2w = 1;
      if (i < N * 0.72) {
        const band = i % 7;
        p2x = sx + r1 * sw;
        const nx = (p2x - sx) / sw;
        const baseLine = 0.54 + band * 0.068;
        const wave = Math.sin(nx * 10 + band * 1.1) * 0.024 + Math.cos(nx * 19 - band) * 0.008;
        p2y = sy + (baseLine + wave + (r2 - 0.5) * 0.026) * sh;
        p2w = 0.85 + band * 0.06;
      } else {
        // 柔和云带沙痕
        const band = i % 3;
        p2x = sx + (0.08 + r1 * 0.84) * sw;
        const nx = (p2x - sx) / sw;
        p2y = sy + (0.18 + band * 0.11 + Math.sin(nx * 7 + band * 2) * 0.03 + (r2 - 0.5) * 0.025) * sh;
        p2w = 0.55;
      }

      // 形态 3：展翅飞鸟群掠过满月（5 只清晰沙影剪影鸟）
      const birds = [
        { x: 0.42, y: 0.37, s: 0.115, flap: 0.25 },
        { x: 0.56, y: 0.27, s: 0.095, flap: -0.15 },
        { x: 0.31, y: 0.46, s: 0.080, flap: 0.42 },
        { x: 0.67, y: 0.41, s: 0.072, flap: 0.10 },
        { x: 0.49, y: 0.50, s: 0.065, flap: -0.28 },
      ];
      let p3x, p3y, p3w = 1;
      if (i < N * 0.62) {
        const b = birds[i % birds.length];
        const side = i % 2 === 0 ? -1 : 1;
        const u = Math.pow(r1, 0.85);
        const wingLen = b.s * minDim * 1.15;
        const wx = side * u * wingLen;
        const arch = Math.sin(u * Math.PI) * wingLen * (0.38 + b.flap * 0.32) - u * u * wingLen * (0.18 - b.flap * 0.28);
        const spread = (1 - u * 0.65) * wingLen * 0.16 * (r2 - 0.5);
        p3x = sx + b.x * sw + wx;
        p3y = sy + b.y * sh - arch + spread;
        p3w = 1.15;
      } else {
        // 底部轻扫留下的余波山脊
        p3x = sx + r1 * sw;
        const nx = (p3x - sx) / sw;
        const dune = 0.84 - 0.07 * Math.sin(nx * Math.PI * 1.8) - 0.025 * Math.cos(nx * 11);
        p3y = sy + (dune + Math.pow(r2, 1.3) * (1 - dune)) * sh;
        p3w = 0.9;
      }

      particles.push({
        p1x, p1y, p1w,
        p2x, p2y, p2w,
        p3x, p3y, p3w,
        sz: (0.9 + r3 * 1.8) * (minDim / 680) * (0.7 + grain * 0.32),
        seed: r3,
        delay: r1 * 0.26,
      });
    }

    // 预生成沙面底纹（固定噪点细颗粒）
    const baseGrains = [];
    for (let i = 0; i < 420; i++) {
      baseGrains.push({
        x: sx + rng() * sw,
        y: sy + rng() * sh,
        r: (0.6 + rng() * 1.2) * (minDim / 720) * (0.8 + grain * 0.2),
        a: 0.04 + rng() * 0.09,
      });
    }

    const drawMoonCutout = (strength, cxM, cyM, rM, crescent) => {
      if (strength <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = strength;
      const g = ctx.createRadialGradient(cxM, cyM, rM * 0.1, cxM, cyM, rM * 1.65);
      g.addColorStop(0, "rgba(255, 252, 232, 0.96)");
      g.addColorStop(0.55, "rgba(255, 240, 194, 0.45)");
      g.addColorStop(1, "rgba(255, 230, 165, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cxM, cyM, rM * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.lightCenter;
      ctx.beginPath();
      ctx.arc(cxM, cyM, rM, 0, Math.PI * 2);
      ctx.fill();

      if (crescent > 0.02) {
        ctx.globalAlpha = strength * crescent * 0.78;
        ctx.fillStyle = pal.sandMid;
        ctx.beginPath();
        ctx.arc(cxM + rM * 0.42, cyM - rM * 0.18, rM * 0.86, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawSandRidges = (m1, m2, m3) => {
      // 山峰连续堆积底影（增强厚黑沙影与透白高光对比）
      if (m1 > 0.01) {
        ctx.save();
        ctx.globalAlpha = m1 * 0.78;
        const g1 = ctx.createLinearGradient(0, sy + sh * 0.38, 0, sy + sh);
        g1.addColorStop(0, pal.sandMid);
        g1.addColorStop(1, pal.sandDark);
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.moveTo(sx, sy + sh);
        for (let k = 0; k <= 40; k++) {
          const nx = k / 40;
          const ry = 0.64 - 0.22 * Math.exp(-Math.pow((nx - 0.28) / 0.22, 2)) - 0.16 * Math.exp(-Math.pow((nx - 0.72) / 0.26, 2)) - 0.05 * Math.sin(nx * 14);
          ctx.lineTo(sx + nx * sw, sy + ry * sh);
        }
        ctx.lineTo(sx + sw, sy + sh);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // 湖面柔波底影
      if (m2 > 0.01) {
        ctx.save();
        ctx.globalAlpha = m2 * 0.42;
        ctx.strokeStyle = pal.sandMid;
        ctx.lineWidth = Math.max(2, minDim * 0.008);
        for (let b = 0; b < 7; b++) {
          ctx.beginPath();
          for (let k = 0; k <= 36; k++) {
            const nx = k / 36;
            const y = sy + (0.54 + b * 0.068 + Math.sin(nx * 10 + b * 1.1) * 0.024) * sh;
            if (k === 0) ctx.moveTo(sx + nx * sw, y);
            else ctx.lineTo(sx + nx * sw, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      // 底部沙丘余痕
      if (m3 > 0.01) {
        ctx.save();
        ctx.globalAlpha = m3 * 0.72;
        ctx.fillStyle = pal.sandDark;
        ctx.beginPath();
        ctx.moveTo(sx, sy + sh);
        for (let k = 0; k <= 36; k++) {
          const nx = k / 36;
          const y = sy + (0.84 - 0.07 * Math.sin(nx * Math.PI * 1.8) - 0.025 * Math.cos(nx * 11)) * sh;
          ctx.lineTo(sx + nx * sw, y);
        }
        ctx.lineTo(sx + sw, sy + sh);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(13, Math.round(minDim * 0.026));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 阶段插值（保持确定性分段防跳帧）
        const phasePos = (t / 1.6) + 1e-4;
        const phaseIdx = Math.min(2, Math.floor(phasePos));
        const pFrac = Math.max(0, phasePos - phaseIdx);

        // 形态过渡权重：0~1.35s 远山弯月，1.35~2.25s 过渡到湖面，2.95~3.85s 过渡到群鸟
        const u12 = easeInOut((t - 1.30) / 0.95);
        const u23 = easeInOut((t - 2.95) / 0.95);

        const m1 = 1 - u12;
        const m2 = u12 * (1 - u23);
        const m3 = u23;

        // 胡桃木灯箱外框
        ctx.fillStyle = pal.frame;
        ctx.fillRect(0, 0, w, h);

        // 磨砂玻璃透光底面
        ctx.save();
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(sx, sy, sw, sh, Math.min(12, minDim * 0.02));
        else ctx.rect(sx, sy, sw, sh);
        ctx.clip();

        const bgGrad = ctx.createRadialGradient(cx, cy * 0.88, minDim * 0.06, cx, cy, Math.max(sw, sh) * 0.72);
        bgGrad.addColorStop(0, pal.lightCenter);
        bgGrad.addColorStop(0.56, pal.lightMid);
        bgGrad.addColorStop(1, pal.lightEdge);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(sx, sy, sw, sh);

        // 月光透亮区域随形态缓缓变化
        const moonShiftY = moonY + u12 * sh * 0.02 - u23 * sh * 0.02;
        drawMoonCutout(m1, moonX, moonY, moonR, 0.95);
        drawMoonCutout(m2, moonX - sw * 0.06, moonShiftY + sh * 0.02, moonR * 1.05, 0.35);
        drawMoonCutout(m3, sx + sw * 0.50, sy + sh * 0.38, moonR * 1.38, 0);

        // 底层连续堆积沙影
        drawSandRidges(m1, m2, m3);

        // 沙盘静止微粒底纹
        ctx.fillStyle = pal.sandMid;
        for (const g of baseGrains) {
          ctx.globalAlpha = g.a;
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 动态沙粒演进（同一盘沙按各自延时弧线推抹重排）
        const wingBeat = Math.sin(t * 7.2) * minDim * 0.014;
        for (let i = 0; i < N; i++) {
          const pt = particles[i];
          const k12 = easeInOut((t - 1.25 - pt.delay * 0.8) / 0.82);
          const k23 = easeInOut((t - 2.90 - pt.delay * 0.8) / 0.82);

          // 第一段：山月 -> 湖波
          const x12 = pt.p1x + (pt.p2x - pt.p1x) * k12;
          const y12 = pt.p1y + (pt.p2y - pt.p1y) * k12 - Math.sin(k12 * Math.PI) * (minDim * 0.06 * (pt.seed - 0.35));

          // 第二段：湖波 -> 飞鸟
          const birdLift = (i < N * 0.62) ? ((i % 2 === 0 ? -1 : 1) * 0 + Math.abs(Math.sin(pt.seed * 6)) * wingBeat * k23) : 0;
          const x = x12 + (pt.p3x - x12) * k23;
          const y = y12 + (pt.p3y - y12) * k23 - Math.sin(k23 * Math.PI) * (minDim * 0.085) + birdLift;

          const wt = pt.p1w * (1 - k12) + (pt.p2w * (1 - k23) + pt.p3w * k23) * k12;
          const isDark = pt.seed > 0.42;
          ctx.fillStyle = isDark ? pal.sandDark : pt.seed > 0.18 ? pal.sandMid : pal.sandThin;
          ctx.globalAlpha = Math.min(0.95, 0.56 + wt * 0.28);
          ctx.beginPath();
          ctx.arc(x, y, pt.sz * (0.85 + wt * 0.25), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 模拟手掌/指尖弧形推抹高亮带
        if (showSweep) {
          const drawSweep = (u) => {
            if (u <= 0.02 || u >= 0.98) return;
            const swX = sx + sw * (u * 1.16 - 0.08);
            const bandW = sw * 0.16;
            const g = ctx.createLinearGradient(swX - bandW, 0, swX + bandW * 0.5, 0);
            g.addColorStop(0, "rgba(255,255,255,0)");
            g.addColorStop(0.5, pal.sweepTint);
            g.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(swX - bandW * 0.5, sy);
            ctx.quadraticCurveTo(swX + bandW * 0.45, cy, swX - bandW * 0.2, sy + sh);
            ctx.lineTo(swX - bandW, sy + sh);
            ctx.quadraticCurveTo(swX - bandW * 0.35, cy, swX - bandW * 1.2, sy);
            ctx.closePath();
            ctx.fill();
          };
          drawSweep((t - 1.22) / 0.98);
          drawSweep((t - 2.86) / 0.98);
        }

        // 四周内沿暗角压边，模拟灯箱沙槽厚堆积
        const vig = ctx.createRadialGradient(cx, cy, minDim * 0.26, cx, cy, Math.max(sw, sh) * 0.68);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(20, 12, 6, 0.48)");
        ctx.fillStyle = vig;
        ctx.fillRect(sx, sy, sw, sh);

        // 阶段文字浮标
        const labels = ["阶段一 · 远山弯月", "阶段二 · 扫抹化湖", "阶段三 · 聚鸟掠月"];
        const stageText = t < 1.35 ? labels[0] : t < 3.0 ? labels[1] : labels[2];
        ctx.font = `600 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.hud;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`沙画透光推演  ·  ${stageText}`, sx + fontMd * 1.1, sy + fontMd * 0.9);

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(`形态 ${phaseIdx + 1}/3 · ${(pFrac * 100).toFixed(0)}%`, sx + sw - fontMd * 1.1, sy + sh - fontMd * 0.8);

        ctx.restore();

        // 灯箱木框高光内线
        ctx.strokeStyle = "rgba(255, 224, 170, 0.22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(sx, sy, sw, sh, Math.min(12, minDim * 0.02));
        else ctx.rect(sx, sy, sw, sh);
        ctx.stroke();
      },
      facts: () => ({ tone, grain, showSweep, particles: N, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
