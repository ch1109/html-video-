/* N350 延迟跟随与重叠：初始化预计算固定 dt 弹簧阻尼多节围巾链条动力学，
 * 任意 seek(t) 直接查表插值，零随机、绝对确定性、完美展示急停甩尾衰减。 */
AVSLook.sample("N350", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const stiffnessKey = ["soft", "medium", "crisp"].includes(params?.stiffness) ? params.stiffness : "medium";
    const showGuides = (params?.guides ?? "on") !== "off";
    const paletteKey = params?.palette === "paper" ? "paper" : "studio";

    const PALETTES = {
      studio: {
        bg: "#111926",
        grid: "rgba(155, 195, 240, 0.08)",
        text: "#edf4ff",
        muted: "rgba(195, 214, 240, 0.68)",
        body: "#47b5ff",
        scarfA: "#ff6b6b",
        scarfB: "#ffd166",
        node: "#ffffff",
        trail: "rgba(255, 209, 102, 0.55)",
        ground: "rgba(180, 210, 240, 0.28)",
      },
      paper: {
        bg: "#f5f0e6",
        grid: "rgba(42, 52, 66, 0.07)",
        text: "#1d2530",
        muted: "rgba(48, 60, 74, 0.65)",
        body: "#236f99",
        scarfA: "#d94f3d",
        scarfB: "#f2a641",
        node: "#1d2530",
        trail: "rgba(217, 79, 61, 0.45)",
        ground: "rgba(42, 52, 66, 0.26)",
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
    const groundY = h * 0.72;
    const headR = Math.max(22, minDim * 0.072);
    const xLeft = pad + headR * 2.2;
    const xRight = w - pad - headR * 2.6;

    const easeInOut = (u) => {
      const x = Math.max(0, Math.min(1, u));
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    };

    // 主体位移函数：蓄力后撤 -> 快速冲刺 -> 急刹猛停 -> 回程小滑停
    const evalHead = (t) => {
      let x = xLeft;
      let lean = 0;
      let label = "静止待发";
      if (t < 0.45) {
        const u = easeInOut(t / 0.45);
        x = xLeft - u * headR * 0.45;
        lean = -u * 0.14;
        label = "① 反向预备启动";
      } else if (t < 1.35) {
        const u = easeInOut((t - 0.45) / 0.90);
        x = xLeft - headR * 0.45 + u * (xRight - xLeft + headR * 0.45);
        lean = 0.26 * Math.sin(u * Math.PI);
        label = "② 主体加速冲刺（飘带滞后拖尾）";
      } else if (t < 2.85) {
        // 急刹猛停！躯干微前倾过冲后回正
        const u = t - 1.35;
        x = xRight;
        lean = Math.exp(-u * 6.5) * Math.sin(u * 14) * 0.22;
        label = "③ 急刹停住（各节围巾错拍甩尾衰减）";
      } else if (t < 3.65) {
        const u = easeInOut((t - 2.85) / 0.80);
        x = xRight - u * (xRight - xLeft) * 0.55;
        lean = -0.22 * Math.sin(u * Math.PI);
        label = "④ 反向回撤（链条再次重叠折叠）";
      } else {
        const u = t - 3.65;
        x = xRight - (xRight - xLeft) * 0.55;
        lean = -Math.exp(-u * 6.0) * Math.sin(u * 13) * 0.16;
        label = "⑤ 依次落稳收势";
      }
      const bob = Math.sin(t * 9) * (t > 0.45 && t < 1.35 ? headR * 0.08 : 0);
      return { x, y: groundY - headR * 1.1 + bob, lean, label };
    };

    // 预计算确定性多节链条（Verlet 约束 + 重力 + 阻尼，120Hz 固定步长预烘焙）
    const SIM_HZ = 120;
    const TOTAL_STEPS = Math.ceil(DURATION * SIM_HZ) + 2;
    const JOINTS = 10;
    const segLen = Math.max(14, minDim * 0.044);
    const SIM_CFG = {
      soft: { damp: 0.968, grav: 0.36, drag: 0.992 },
      medium: { damp: 0.946, grav: 0.26, drag: 0.986 },
      crisp: { damp: 0.915, grav: 0.15, drag: 0.978 },
    }[stiffnessKey];

    const frames = [];
    const px = new Float64Array(JOINTS);
    const py = new Float64Array(JOINTS);
    const ox = new Float64Array(JOINTS);
    const oy = new Float64Array(JOINTS);

    // 初始静止下垂展开
    const h0 = evalHead(0);
    const anchorX0 = h0.x - headR * 0.2;
    const anchorY0 = h0.y - headR * 0.15;
    for (let i = 0; i < JOINTS; i++) {
      px[i] = ox[i] = anchorX0 - i * segLen * 0.72;
      py[i] = oy[i] = anchorY0 + i * segLen * 0.65;
    }

    const dt = 1 / SIM_HZ;
    for (let s = 0; s <= TOTAL_STEPS; s++) {
      const t = s * dt;
      const head = evalHead(Math.min(DURATION, t));
      const ax = head.x + Math.sin(head.lean) * headR * 0.15 - headR * 0.18;
      const ay = head.y + headR * 0.18;

      px[0] = ax;
      py[0] = ay;
      ox[0] = ax;
      oy[0] = ay;

      // Verlet 积分
      for (let i = 1; i < JOINTS; i++) {
        const vx = (px[i] - ox[i]) * SIM_CFG.damp;
        const vy = (py[i] - oy[i]) * SIM_CFG.damp;
        ox[i] = px[i];
        oy[i] = py[i];
        px[i] += vx * SIM_CFG.drag;
        py[i] += vy * SIM_CFG.drag + SIM_CFG.grav * (minDim / 640);
      }

      // 多次距离约束松弛，保持飘带每节长度恒定
      for (let iter = 0; iter < 6; iter++) {
        px[0] = ax;
        py[0] = ay;
        for (let i = 1; i < JOINTS; i++) {
          const dx = px[i] - px[i - 1];
          const dy = py[i] - py[i - 1];
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = (d - segLen) / d;
          if (i === 1) {
            px[i] -= dx * diff;
            py[i] -= dy * diff;
          } else {
            px[i - 1] += dx * diff * 0.25;
            py[i - 1] += dy * diff * 0.25;
            px[i] -= dx * diff * 0.75;
            py[i] -= dy * diff * 0.75;
          }
          // 地面防穿透
          if (py[i] > groundY - 6) py[i] = groundY - 6;
        }
      }

      frames.push({
        x: Float32Array.from(px),
        y: Float32Array.from(py),
        headX: head.x,
        headY: head.y,
        lean: head.lean,
        label: head.label,
      });
    }

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 防浮点跳帧铁律：加 1e-4 容差并钳位 frac
        const simPos = t * SIM_HZ + 1e-4;
        const idx = Math.min(TOTAL_STEPS - 1, Math.floor(simPos));
        const frac = Math.max(0, Math.min(1, simPos - idx));
        const fA = frames[idx];
        const fB = frames[idx + 1];

        const jx = (i) => fA.x[i] + (fB.x[i] - fA.x[i]) * frac;
        const jy = (i) => fA.y[i] + (fB.y[i] - fA.y[i]) * frac;
        const hx = fA.headX + (fB.headX - fA.headX) * frac;
        const hy = fA.headY + (fB.headY - fA.headY) * frac;
        const lean = fA.lean + (fB.lean - fA.lean) * frac;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 背景细网格
        const gs = Math.max(26, Math.round(minDim * 0.055));
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = pad; x <= w - pad; x += gs) {
          ctx.moveTo(x + 0.5, pad);
          ctx.lineTo(x + 0.5, groundY);
        }
        ctx.stroke();

        // 地面线
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pad, groundY);
        ctx.lineTo(w - pad, groundY);
        ctx.stroke();

        // 末节飘带轨迹残影（直观体现延迟与过冲）
        if (showGuides) {
          ctx.save();
          ctx.strokeStyle = pal.trail;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          const tailStart = Math.max(0, idx - 90);
          for (let s = tailStart; s <= idx; s += 2) {
            const tx = frames[s].x[JOINTS - 1];
            const ty = frames[s].y[JOINTS - 1];
            if (s === tailStart) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // 急停位置竖向参考标线
          ctx.save();
          ctx.strokeStyle = "rgba(255, 107, 107, 0.35)";
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(xRight, pad + minDim * 0.14);
          ctx.lineTo(xRight, groundY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(255, 107, 107, 0.78)";
          ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText("急刹停点", xRight, pad + minDim * 0.13);
          ctx.restore();
        }

        // 投影
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.ellipse(hx, groundY + 4, headR * 0.95, headR * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // 绘制多节交替着色围巾飘带（由根到尾逐渐收窄）
        for (let i = 0; i < JOINTS - 1; i++) {
          const x1 = jx(i), y1 = jy(i);
          const x2 = jx(i + 1), y2 = jy(i + 1);
          const wid = Math.max(6, headR * (0.40 - i * 0.025));
          ctx.strokeStyle = i % 2 === 0 ? pal.scarfA : pal.scarfB;
          ctx.lineWidth = wid;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        // 主体滑块角色（带倾角与表情）
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(lean);
        ctx.fillStyle = pal.body;
        ctx.beginPath();
        ctx.arc(0, 0, headR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.26)";
        ctx.beginPath();
        ctx.ellipse(-headR * 0.3, -headR * 0.34, headR * 0.25, headR * 0.14, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#18202b";
        ctx.beginPath();
        ctx.arc(headR * 0.34, -headR * 0.14, headR * 0.11, 0, Math.PI * 2);
        ctx.fill();
        // 领结环
        ctx.fillStyle = pal.scarfA;
        ctx.beginPath();
        ctx.ellipse(0, headR * 0.32, headR * 0.85, headR * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 节拍关节圆点标注（辅助看清各节错拍）
        if (showGuides) {
          for (let i = 0; i < JOINTS; i++) {
            ctx.fillStyle = i === 0 ? "#ffffff" : pal.scarfB;
            ctx.beginPath();
            ctx.arc(jx(i), jy(i), i === 0 ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 底部相位条：展示每节相对根部的水平速度延迟差（直观条形图）
        const meterTop = groundY + (h - groundY) * 0.26;
        const meterW = Math.min(w - pad * 2, 520);
        const mx0 = (w - meterW) * 0.5;
        const cellW = meterW / JOINTS;
        for (let i = 0; i < JOINTS; i++) {
          const prevS = Math.max(0, idx - 3);
          const vel = (frames[idx].x[i] - frames[prevS].x[i]) / Math.max(1, idx - prevS);
          const barH = Math.max(-26, Math.min(26, vel * 5.2));
          ctx.fillStyle = i % 2 === 0 ? pal.scarfA : pal.scarfB;
          const bx = mx0 + i * cellW + 4;
          ctx.fillRect(bx, meterTop + 26 - Math.max(0, barH), cellW - 8, Math.abs(barH) + 3);
        }
        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText("第 1 节（领口）→ 第 10 节（末梢）实时速度错拍柱状图", w * 0.5, meterTop + 56);

        // 顶部标题与状态
        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("延迟跟随与重叠 · 急停甩尾链条衰减", pad, pad);

        ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.scarfB;
        ctx.textAlign = "right";
        ctx.fillText(fA.label, w - pad, pad + 3);
      },
      facts: () => ({ stiffness: stiffnessKey, showGuides, joints: JOINTS, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
