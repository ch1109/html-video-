/* N343 一拍二与一拍三节拍：24fps 同屏三轨并行对比 1s(24fps) / 2s(12fps) / 3s(8fps)。
 * 严格遵循离散帧防跳帧容差 +1e-4 与钳位，纯 Canvas 2D 确定性渲染。 */
AVSLook.sample("N343", {
  duration: 5.0,
  create({ root, w, h, params }) {
    const DURATION = 5.0;
    const BASE_FPS = 24;
    const motion = ["bounce", "slide", "pendulum"].includes(params?.motion) ? params.motion : "bounce";
    const showTrail = (params?.trail ?? "on") !== "off";
    const paletteKey = params?.palette === "paper" ? "paper" : "studio";

    const PALETTES = {
      studio: {
        bg: "#101620",
        card: "#17202e",
        border: "rgba(160, 195, 235, 0.14)",
        text: "#edf4ff",
        muted: "rgba(195, 214, 238, 0.68)",
        rail: "rgba(180, 205, 235, 0.18)",
        t1: "#38d9f5",
        t2: "#f7b538",
        t3: "#f0655d",
      },
      paper: {
        bg: "#f4f1ea",
        card: "#ffffff",
        border: "rgba(40, 48, 58, 0.12)",
        text: "#1d242d",
        muted: "rgba(45, 56, 70, 0.66)",
        rail: "rgba(45, 56, 70, 0.16)",
        t1: "#0c8ea8",
        t2: "#d68216",
        t3: "#d14942",
      },
    };
    const pal = PALETTES[paletteKey];

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const tracks = [
      { hold: 1, fps: 24, name: "一拍一", sub: "24 张/秒 · 丝滑连贯", color: pal.t1 },
      { hold: 2, fps: 12, name: "一拍二", sub: "12 张/秒 · 经典手绘", color: pal.t2 },
      { hold: 3, fps: 8, name: "一拍三", sub: "8 张/秒 · 脆爽顿挫", color: pal.t3 },
    ];

    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.055);
    const headerH = Math.round(minDim * 0.095);
    const footerH = Math.round(minDim * 0.12);
    const gap = Math.round(minDim * 0.028);
    const areaH = h - pad * 2 - headerH - footerH;
    const laneH = (areaH - gap * 2) / 3;
    const laneW = w - pad * 2;
    const labelW = Math.min(laneW * 0.28, Math.max(135, minDim * 0.26));
    const railX1 = pad + labelW + minDim * 0.03;
    const railX2 = w - pad - minDim * 0.04;
    const railW = Math.max(120, railX2 - railX1);
    const ballR = Math.max(12, Math.min(laneH * 0.24, railW * 0.055));

    const fontTitle = Math.max(16, Math.round(minDim * 0.032));
    const fontName = Math.max(14, Math.round(minDim * 0.028));
    const fontSm = Math.max(11, Math.round(minDim * 0.020));

    // 计算运动位置（输入连续时间 t ∈ [0, DURATION]）
    const samplePos = (t, cy, ampY) => {
      const cycle = 2.0; // 每 2 秒一个完整往返
      const u = ((t / cycle) % 1 + 1) % 1;
      const tri = u < 0.5 ? u * 2 : (1 - u) * 2;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * tri);
      const x = railX1 + ballR + (railW - ballR * 2) * eased;
      if (motion === "slide") {
        return { x, y: cy, ang: 0 };
      }
      if (motion === "pendulum") {
        const theta = Math.cos(Math.PI * tri) * 0.65;
        return { x, y: cy + (1 - Math.cos(theta)) * ampY * 0.72 - ampY * 0.1, ang: theta };
      }
      // bounce：每往返 2 次弹跳，抛物线清晰展现快慢
      const bounceU = (tri * 2) % 1;
      const bY = 4 * bounceU * (1 - bounceU);
      return { x, y: cy + ampY * 0.58 - bY * ampY * 1.18, ang: (eased - 0.5) * 0.35 };
    };

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        const basePos = t * BASE_FPS + 1e-4;
        const baseFrame = Math.min(DURATION * BASE_FPS, Math.floor(basePos));
        const baseFrac = Math.max(0, basePos - baseFrame);
        const frameInSec = baseFrame % BASE_FPS;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 顶部标题栏
        ctx.font = `700 ${fontTitle}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("一拍一 · 一拍二 · 一拍三  同屏节拍对照", pad, pad + headerH * 0.42);

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "right";
        ctx.fillText(`基准播放 24 fps  ·  当前帧 ${String(baseFrame).padStart(3, "0")}`, w - pad, pad + headerH * 0.42);

        // 三条并行轨道
        tracks.forEach((tr, i) => {
          const ly = pad + headerH + i * (laneH + gap);
          const cy = ly + laneH * 0.52;
          const ampY = laneH * 0.38;

          // 量化到当前轨道的保持帧
          const holdPos = t * tr.fps + 1e-4;
          const drawStep = Math.floor(holdPos);
          const drawFrac = Math.max(0, holdPos - drawStep);
          const qT = drawStep / tr.fps;
          const holdIdx = (baseFrame % tr.hold) + 1;
          const justRefreshed = holdIdx === 1 && drawFrac < 0.35;

          // 卡片背景
          ctx.fillStyle = pal.card;
          ctx.strokeStyle = justRefreshed ? tr.color : pal.border;
          ctx.lineWidth = justRefreshed ? 2 : 1;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(pad, ly, laneW, laneH, Math.min(14, laneH * 0.14));
          else ctx.rect(pad, ly, laneW, laneH);
          ctx.fill();
          ctx.stroke();

          // 左侧色条与文字标签
          ctx.fillStyle = tr.color;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(pad + 12, ly + 14, 5, laneH - 28, 3);
          else ctx.rect(pad + 12, ly + 14, 5, laneH - 28);
          ctx.fill();

          const tx = pad + 28;
          ctx.textAlign = "left";
          ctx.font = `700 ${fontName}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = pal.text;
          ctx.fillText(tr.name, tx, ly + laneH * 0.32);

          ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = pal.muted;
          ctx.fillText(tr.sub, tx, ly + laneH * 0.56);

          // 保持状态小徽章
          const badgeTxt = `已绘 ${String(drawStep + 1).padStart(2, "0")} 张 · Hold ${holdIdx}/${tr.hold}`;
          ctx.fillStyle = tr.color;
          ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
          ctx.fillText(badgeTxt, tx, ly + laneH * 0.78);

          // 轨道基准线
          ctx.strokeStyle = pal.rail;
          ctx.lineWidth = 2;
          const baseLineY = motion === "bounce" ? cy + ampY * 0.58 + ballR : cy;
          ctx.beginPath();
          ctx.moveTo(railX1, baseLineY);
          ctx.lineTo(railX2, baseLineY);
          ctx.stroke();

          // 连续幽灵轨迹（用于对照“理想连续位置”）
          const ghost = samplePos(t, cy, ampY);
          ctx.save();
          ctx.strokeStyle = pal.muted;
          ctx.globalAlpha = 0.25;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(ghost.x, ghost.y, ballR * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // 离散采样残影点
          if (showTrail) {
            const count = Math.min(8, drawStep);
            for (let k = count; k >= 1; k--) {
              const pPrev = samplePos((drawStep - k) / tr.fps, cy, ampY);
              ctx.save();
              ctx.fillStyle = tr.color;
              ctx.globalAlpha = Math.max(0.06, 0.34 - k * 0.036);
              ctx.beginPath();
              ctx.arc(pPrev.x, pPrev.y, ballR * (0.48 - k * 0.03), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // 当前量化球体
          const cur = samplePos(qT, cy, ampY);
          ctx.save();
          ctx.translate(cur.x, cur.y);
          ctx.rotate(cur.ang);
          const pop = justRefreshed ? 1 + (1 - Math.min(1, drawFrac / 0.35)) * 0.08 : 1;
          ctx.fillStyle = tr.color;
          ctx.beginPath();
          ctx.arc(0, 0, ballR * pop, 0, Math.PI * 2);
          ctx.fill();

          // 球面高光点
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          ctx.beginPath();
          ctx.arc(-ballR * 0.32, -ballR * 0.32, ballR * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 右上角微刷新指示灯
          const dotX = w - pad - 18;
          const dotY = ly + 18;
          ctx.fillStyle = justRefreshed ? tr.color : pal.rail;
          ctx.beginPath();
          ctx.arc(dotX, dotY, justRefreshed ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
        });

        // 底部 24 格每秒曝光表（Exposure Sheet）对比
        const footTop = h - pad - footerH + footerH * 0.16;
        const cellGap = Math.max(2, Math.round(railW * 0.004));
        const cellW = (laneW - cellGap * 23) / 24;
        const rowH = Math.max(6, Math.round(footerH * 0.18));
        tracks.forEach((tr, r) => {
          const ry = footTop + r * (rowH + 5);
          for (let f = 0; f < 24; f++) {
            const x = pad + f * (cellW + cellGap);
            const isStart = f % tr.hold === 0;
            const isNow = f === frameInSec;
            ctx.fillStyle = isNow ? "#ffffff" : isStart ? tr.color : pal.card;
            ctx.globalAlpha = isNow ? 0.95 : isStart ? 0.85 : 0.7;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x, ry, cellW, rowH, 2);
            else ctx.rect(x, ry, cellW, rowH);
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;

        ctx.font = `400 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "left";
        ctx.fillText("每秒 24 格曝光表（亮块 = 重画新帧，暗格 = 保持上一张）", pad, h - pad * 0.52);
        ctx.textAlign = "right";
        ctx.fillText(`t = ${t.toFixed(2)}s  ·  子帧 ${(baseFrac * 100).toFixed(0)}%`, w - pad, h - pad * 0.52);
      },
      facts: () => ({ motion, showTrail, baseFps: BASE_FPS, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
