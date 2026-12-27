/* N352 地点时间条：专业新闻/纪录片左下角地点+实时推进时间码条 + 右上角呼吸红点 LIVE 角标。
 * 支持文本替换、状态角标切换与广播安全区参考框。纯 Canvas 2D 离线确定性实现。 */
AVSLook.sample("N352", {
  duration: 5.0,
  create({ root, w, h, params }) {
    const DURATION = 5.0;
    const FPS = 25;
    const location = String(params?.location ?? "北京 · 国贸三期").slice(0, 28) || "北京 · 国贸三期";
    const subtitle = String(params?.subtitle ?? "现场直击 · 晚高峰交通观察").slice(0, 40);
    const clockStart = String(params?.clockStart ?? "18:30").trim();
    const badge = ["live", "rec", "replay", "off"].includes(params?.badge) ? params.badge : "live";
    const showSafe = params?.safeArea === "on";
    const accent = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(params?.accent ?? "") ? params.accent : "#e63946";

    // 解析起始时钟 HH:MM
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(clockStart);
    const baseHour = m ? Math.min(23, Math.max(0, Number(m[1]))) : 18;
    const baseMin = m ? Math.min(59, Math.max(0, Number(m[2]))) : 30;
    const baseTotalSec = baseHour * 3600 + baseMin * 60;

    const hash = (n) => {
      let x = (n | 0) * 374761393 + 668265263;
      x = Math.imul(x ^ (x >>> 13), 1274126177);
      return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
    };

    // 预生成低饱和纪实城市天际线建筑剪影（确定性，缓慢横移视差模拟实拍外景）
    const buildings = [];
    for (let i = 0; i < 28; i++) {
      buildings.push({
        x: i / 24,
        w: 0.032 + hash(i * 13 + 1) * 0.05,
        h: 0.16 + hash(i * 17 + 3) * 0.34,
        lit: hash(i * 23 + 7) > 0.35,
        seed: i,
      });
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const safeX = Math.round(w * 0.055);
    const safeY = Math.round(h * 0.06);

    const easeOutExpo = (u) => {
      const x = Math.max(0, Math.min(1, u));
      return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
    };
    const easeInCubic = (u) => {
      const x = Math.max(0, Math.min(1, u));
      return x * x * x;
    };

    const drawBackdrop = (t) => {
      // 蓝灰黄昏纪实底片
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0f1926");
      sky.addColorStop(0.55, "#1f3246");
      sky.addColorStop(0.84, "#354454");
      sky.addColorStop(1, "#121820");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 缓慢推镜感地平光晕
      const glowX = w * (0.64 - t * 0.012);
      const glow = ctx.createRadialGradient(glowX, h * 0.66, minDim * 0.02, glowX, h * 0.66, minDim * 0.55);
      glow.addColorStop(0, "rgba(255, 198, 128, 0.22)");
      glow.addColorStop(1, "rgba(255, 198, 128, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // 远景建筑剪影与微弱灯窗
      const drift = t * w * 0.008;
      const horizonY = h * 0.78;
      for (const b of buildings) {
        const bx = ((b.x * w * 1.2 - drift) % (w * 1.2) + w * 1.2) % (w * 1.2) - w * 0.1;
        const bw = b.w * w;
        const bh = b.h * h * 0.78;
        ctx.fillStyle = "#111a24";
        ctx.fillRect(bx, horizonY - bh, bw, bh + h * 0.25);

        if (b.lit) {
          ctx.fillStyle = "rgba(255, 224, 160, 0.24)";
          const cols = Math.max(2, Math.floor(bw / 14));
          const rows = Math.max(3, Math.floor(bh / 18));
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (hash(b.seed * 100 + r * 11 + c * 17) > 0.62) {
                ctx.fillRect(bx + 6 + c * 12, horizonY - bh + 10 + r * 15, 5, 7);
              }
            }
          }
        }
      }

      // 道路微光车流光点（增加纪录片现场动态感）
      const roadY = h * 0.84;
      for (let i = 0; i < 12; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const spd = 0.06 + hash(i * 19 + 5) * 0.05;
        const lx = ((hash(i * 31) + dir * t * spd) % 1 + 1) % 1 * w;
        ctx.fillStyle = dir > 0 ? "rgba(255, 232, 180, 0.48)" : "rgba(255, 92, 92, 0.44)";
        ctx.fillRect(lx, roadY + (i % 3) * 8, 28, 3);
      }

      // 底部轻微压暗遮罩，确保左下角新闻条极高可读性
      const botShade = ctx.createLinearGradient(0, h * 0.55, 0, h);
      botShade.addColorStop(0, "rgba(6, 10, 16, 0)");
      botShade.addColorStop(1, "rgba(6, 10, 16, 0.68)");
      ctx.fillStyle = botShade;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
    };

    const drawSafeArea = () => {
      if (!showSafe) return;
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 1.5;

      // 95% 动作安全区
      ctx.strokeStyle = "rgba(86, 224, 245, 0.55)";
      ctx.strokeRect(w * 0.025, h * 0.025, w * 0.95, h * 0.95);

      // 90% 标题安全区
      ctx.strokeStyle = "rgba(255, 214, 102, 0.68)";
      ctx.strokeRect(w * 0.05, h * 0.05, w * 0.90, h * 0.90);
      ctx.setLineDash([]);

      ctx.font = `600 ${Math.max(10, Math.round(minDim * 0.017))}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = "rgba(255, 214, 102, 0.9)";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("标题安全区 90%", w * 0.05 + 8, h * 0.05 + 6);
      ctx.restore();
    };

    const fontMain = Math.max(18, Math.round(minDim * 0.036));
    const fontSub = Math.max(12, Math.round(minDim * 0.022));
    const fontTc = Math.max(11, Math.round(minDim * 0.020));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 防浮点跳帧铁律：加 1e-4 容差并钳位 frac
        const fPos = t * FPS + 1e-4;
        const totalFrames = Math.floor(fPos);
        const fFrac = Math.max(0, fPos - totalFrames);
        const tcFrame = totalFrames % FPS;
        const elapsedSec = Math.floor(t + 1e-4);
        const curSec = (baseTotalSec + elapsedSec) % 86400;
        const hh = String(Math.floor(curSec / 3600)).padStart(2, "0");
        const mm = String(Math.floor((curSec % 3600) / 60)).padStart(2, "0");
        const ss = String(curSec % 60).padStart(2, "0");
        const clockStr = `${hh}:${mm}:${ss}`;
        const tcStr = `TC 00:00:${String(elapsedSec).padStart(2, "0")}:${String(tcFrame).padStart(2, "0")}`;

        drawBackdrop(t);

        // 入退场包络：0~0.55s 竖线先立起后底条滑出；4.25~4.85s 利落收起
        const barIn = easeOutExpo(t / 0.28);
        const panelIn = easeOutExpo((t - 0.14) / 0.44);
        const textIn = easeOutExpo((t - 0.28) / 0.42);
        const exitU = t > 4.25 ? easeInCubic((t - 4.25) / 0.55) : 0;
        const vis = Math.max(0, 1 - exitU);

        // 左下角新闻/纪录片地点时间条
        const bx = safeX;
        const mainRowH = Math.round(fontMain * 1.48);
        const subRowH = Math.round(fontSub * 1.65);
        const totalH = mainRowH + subRowH;
        const by = h - safeY - totalH;

        ctx.font = `700 ${fontMain}px "Noto Sans SC", sans-serif`;
        const wLoc = ctx.measureText(location).width;
        ctx.font = `400 ${fontSub}px "Noto Sans SC", sans-serif`;
        const wSub = ctx.measureText(subtitle).width;
        ctx.font = `600 ${fontTc}px "Noto Sans SC", monospace, sans-serif`;
        const wClock = ctx.measureText(`${clockStr}  |  ${tcStr}`).width;

        const barW = Math.max(5, Math.round(minDim * 0.008));
        const padX = Math.round(minDim * 0.024);
        const cardW = Math.min(
          w - safeX * 2 - barW,
          Math.max(wLoc + padX * 2.2, wSub + padX * 2.2, wClock + padX * 2.4)
        );
        const drawPanelW = cardW * panelIn * vis;
        const drawBarH = totalH * barIn * vis;

        if (drawBarH > 1) {
          // 左侧竖向主题色锚条（先入场）
          ctx.fillStyle = accent;
          ctx.fillRect(bx, by + (totalH - drawBarH), barW, drawBarH);
        }

        if (drawPanelW > 2) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(bx + barW, by, drawPanelW, totalH);
          ctx.clip();

          // 主行深炭磨砂底板
          ctx.fillStyle = "rgba(12, 18, 26, 0.84)";
          ctx.fillRect(bx + barW, by, cardW, mainRowH);

          // 副行更深底条（承载实时时钟与时间码）
          ctx.fillStyle = "rgba(6, 10, 16, 0.92)";
          ctx.fillRect(bx + barW, by + mainRowH, cardW, subRowH);

          // 细分隔高光线
          ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
          ctx.fillRect(bx + barW, by + mainRowH, cardW, 1);

          // 文字层随 textIn 略微上浮显现
          const tx = bx + barW + padX;
          const tAlpha = Math.min(1, textIn) * vis;
          const yOff = (1 - textIn) * 8;
          ctx.globalAlpha = tAlpha;

          // 定位菱形小标 + 地点主文字
          ctx.fillStyle = accent;
          const pinX = tx + fontMain * 0.22;
          const pinY = by + mainRowH * 0.5 + yOff;
          ctx.beginPath();
          ctx.arc(pinX, pinY, fontMain * 0.16, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = `700 ${fontMain}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(location, tx + fontMain * 0.56, by + mainRowH * 0.5 + yOff);

          // 副行：说明与实时推进时间码
          ctx.font = `600 ${fontTc}px "Noto Sans SC", monospace, sans-serif`;
          ctx.fillStyle = "#ffd166";
          ctx.fillText(clockStr, tx, by + mainRowH + subRowH * 0.5 + yOff * 0.6);

          const clkEnd = tx + ctx.measureText(clockStr).width + 12;
          ctx.fillStyle = "rgba(255,255,255,0.28)";
          ctx.fillRect(clkEnd - 6, by + mainRowH + subRowH * 0.28, 1.5, subRowH * 0.44);

          ctx.font = `400 ${fontSub}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = "rgba(232, 240, 248, 0.88)";
          const subShown = subtitle ? `${subtitle}` : tcStr;
          ctx.fillText(subShown, clkEnd + 2, by + mainRowH + subRowH * 0.5 + yOff * 0.6);

          // 顶部极细时间推进进度线
          ctx.fillStyle = accent;
          ctx.globalAlpha = tAlpha * 0.85;
          ctx.fillRect(bx + barW, by, cardW * (t / DURATION), 2.5);

          ctx.restore();
        }

        // 右下角低调播控时间码（仅辅助校验实时推进）
        ctx.save();
        ctx.font = `400 ${Math.max(10, Math.round(fontTc * 0.88))}px "Noto Sans SC", monospace, sans-serif`;
        ctx.fillStyle = "rgba(220, 232, 245, 0.56)";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(`${tcStr}  ·  ${FPS}fps`, w - safeX, h - safeY * 0.42);
        ctx.restore();

        // 右上角呼吸红点 LIVE / REC / 回放 状态角标
        if (badge !== "off") {
          const bVis = easeOutExpo(t / 0.35) * vis;
          const labelMap = { live: "LIVE", rec: "REC", replay: "REPLAY" };
          const cnMap = { live: "直播中", rec: "录制", replay: "回放" };
          const dotColorMap = { live: accent, rec: "#ff4d4f", replay: "#4da3ff" };

          const bFont = Math.max(12, Math.round(minDim * 0.023));
          const bH = Math.round(bFont * 2.05);
          ctx.font = `700 ${bFont}px "Noto Sans SC", sans-serif`;
          const txtW = ctx.measureText(`${labelMap[badge]}  ${cnMap[badge]}`).width;
          const bW = txtW + bH * 1.15;
          const rx = w - safeX - bW;
          const ry = safeY;

          ctx.save();
          ctx.globalAlpha = bVis;

          // 半透明磨砂暗底胶囊框
          ctx.fillStyle = "rgba(10, 14, 20, 0.78)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(rx, ry, bW, bH, bH * 0.24);
          else ctx.rect(rx, ry, bW, bH);
          ctx.fill();
          ctx.stroke();

          // 呼吸脉动圆点 + 外扩散波环
          const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2.2);
          const dx = rx + bH * 0.52;
          const dy = ry + bH * 0.5;
          const baseR = bFont * 0.32;

          ctx.strokeStyle = dotColorMap[badge];
          ctx.globalAlpha = bVis * (0.65 - pulse * 0.5);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(dx, dy, baseR * (1.2 + pulse * 1.0), 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = bVis * (0.72 + pulse * 0.28);
          ctx.fillStyle = dotColorMap[badge];
          ctx.beginPath();
          ctx.arc(dx, dy, baseR, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = bVis;
          ctx.font = `700 ${bFont}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(labelMap[badge], dx + bFont * 0.62, dy);

          const enEnd = dx + bFont * 0.62 + ctx.measureText(labelMap[badge]).width + 8;
          ctx.font = `400 ${Math.round(bFont * 0.88)}px "Noto Sans SC", sans-serif`;
          ctx.fillStyle = "rgba(235, 242, 250, 0.82)";
          ctx.fillText(cnMap[badge], enEnd, dy);

          ctx.restore();
        }

        // 可选安全区参考框
        drawSafeArea();

        // 记录当前子帧相位供内部核验
        void fFrac;
      },
      facts: () => ({ location, subtitle, clockStart, badge, showSafe, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
