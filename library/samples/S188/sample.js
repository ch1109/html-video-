/* S188 长镜批注：人物走过一排旧店铺，细线注释钉在路灯和盆栽上，柱子挡住时文字收起，过后又展开。 */
AVSLook.sample("S188", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { clamp } = AVSLook;
    const headline = String(params.headline ?? "长镜批注").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawBadge = (text) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      const minFs = Math.max(12, Math.round(16 * u));
      let fs = Math.max(18, Math.round(30 * u));
      ctx.save();
      ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(minFs, Math.floor((fs * maxTextW) / tw));
        ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
        tw = Math.min(maxTextW, ctx.measureText(text).width);
      }
      const barW = Math.max(3, Math.round(4 * u));
      const gap = Math.round(fs * 0.42);
      const px = Math.round(fs * 0.56);
      const py = Math.round(fs * 0.32);
      const boxW = Math.ceil(px + barW + gap + tw + px);
      const boxH = Math.ceil(fs + py * 2);
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(245,239,228,0.82)";
      ctx.strokeStyle = "rgba(42,36,32,0.18)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#2A2420";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#1F1A17";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S188", pins: 2 }),
      seek(t) {
        ctx.fillStyle = "#E6DDD0";
        ctx.fillRect(0, 0, w, h);

        const pan = (t / 8) * w * 0.42;
        const groundY = h * 0.76;

        // 旧店铺立面
        for (let i = 0; i < 4; i++) {
          const sx = w * 0.06 + i * 360 * u - pan;
          ctx.fillStyle = i % 2 === 0 ? "#C9B79C" : "#BFA88B";
          ctx.fillRect(sx, h * 0.24, 320 * u, groundY - h * 0.24);
          ctx.fillStyle = "#6B4E3D";
          ctx.fillRect(sx + 24 * u, h * 0.34, 272 * u, 42 * u);
          ctx.fillStyle = "#3E2F26";
          ctx.fillRect(sx + 42 * u, h * 0.46, 110 * u, groundY - h * 0.46);
        }
        ctx.fillStyle = "#8C7D6B";
        ctx.fillRect(0, groundY, w, h - groundY);

        // 路灯与盆栽锚点
        const lampX = w * 0.46 - pan, lampY = h * 0.38;
        ctx.strokeStyle = "#2E2A27"; ctx.lineWidth = 8 * u;
        ctx.beginPath(); ctx.moveTo(lampX, groundY); ctx.lineTo(lampX, lampY); ctx.stroke();
        ctx.fillStyle = "#FDE047";
        ctx.beginPath(); ctx.arc(lampX, lampY, 16 * u, 0, Math.PI * 2); ctx.fill();

        const potX = w * 0.78 - pan, potY = groundY - 40 * u;
        ctx.fillStyle = "#B45309";
        ctx.fillRect(potX - 24 * u, potY, 48 * u, 40 * u);
        ctx.fillStyle = "#2F855A";
        ctx.beginPath(); ctx.arc(potX, potY - 18 * u, 30 * u, 0, Math.PI * 2); ctx.fill();

        // 行走人物
        const walkX = w * 0.22 + (t / 8) * w * 0.56;
        ctx.fillStyle = "#1E293B";
        ctx.beginPath(); ctx.arc(walkX, groundY - 122 * u, 20 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(walkX - 20 * u, groundY - 98 * u, 40 * u, 74 * u, 10 * u); ctx.fill();

        // 前景遮挡柱（横移速度更快形成视差）
        const pillarX = w * 1.05 - (t / 8) * w * 1.18;
        const pillarW = 92 * u;

        // 细线批注（柱子挡住时收起，过后展开）
        const drawPin = (ax, ay, label) => {
          const dist = Math.abs(ax - (pillarX + pillarW * 0.5));
          const open = clamp((dist - pillarW * 0.75) / (68 * u));
          if (open <= 0.02) return;
          ctx.save();
          ctx.strokeStyle = "#111827";
          ctx.lineWidth = 2.5 * u;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax + 44 * u * open, ay - 62 * u * open);
          ctx.lineTo(ax + 190 * u * open, ay - 62 * u * open);
          ctx.stroke();
          ctx.globalAlpha = open;
          ctx.fillStyle = "#111827";
          ctx.font = `700 ${Math.round(24 * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "left"; ctx.textBaseline = "bottom";
          ctx.fillText(label, ax + 50 * u, ay - 68 * u);
          ctx.restore();
        };
        drawPin(lampX, lampY, "铸铁老路灯 · 1984");
        drawPin(potX, potY - 24 * u, "门前四季盆栽");

        // 前景大柱
        ctx.fillStyle = "#2A2420";
        ctx.fillRect(pillarX, 0, pillarW, h);
        drawBadge(headline);
      },
    };
  },
});
