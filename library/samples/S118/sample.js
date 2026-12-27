/* S118 呼吸圆环：同心圆在四秒里由冷蓝小圆胀成橙色大圆，再缩回，中心提示从“吸气”变成“呼气”。 */
AVSLook.sample("S118", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { lerp, ease } = AVSLook;
    const headline = String(params.headline ?? "呼吸圆环").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawBadge = (text, accent) => {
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
      ctx.fillStyle = "rgba(11,16,29,0.52)";
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const mixColor = (a, b, k) => {
      const r = Math.round(lerp(a[0], b[0], k));
      const g = Math.round(lerp(a[1], b[1], k));
      const bl = Math.round(lerp(a[2], b[2], k));
      return `rgb(${r},${g},${bl})`;
    };

    return {
      facts: () => ({ id: "S118", cycleSec: 4 }),
      seek(t) {
        const phase = (t % 4) / 4; // 0..0.5 吸气胀大, 0.5..1 呼气缩回
        const inhaling = phase < 0.5;
        const k = inhaling ? ease.sine(phase * 2) : ease.sine((1 - phase) * 2);

        const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        bg.addColorStop(0, mixColor([18, 34, 58], [52, 28, 18], k));
        bg.addColorStop(1, "#0B101D");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5;
        const cy = h * 0.5;
        const maxR = Math.min(w, h) * 0.36;
        const baseR = lerp(maxR * 0.42, maxR, k);

        // 五层同心呼吸圆环
        const cold = [68, 168, 255];
        const warm = [255, 138, 66];
        for (let i = 4; i >= 0; i--) {
          const ringK = Math.max(0, Math.min(1, k - i * 0.05));
          const r = baseR * (1 + i * 0.16);
          ctx.save();
          ctx.fillStyle = mixColor(cold, warm, ringK);
          ctx.globalAlpha = 0.12 + (4 - i) * 0.14;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 外圈细刻度环
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 2.5 * u;
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * 1.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = mixColor(cold, warm, k);
        ctx.lineWidth = 5 * u;
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * 1.15, -Math.PI / 2, -Math.PI / 2 + phase * Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 中心提示文字
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 ${Math.round(58 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(inhaling ? "吸气" : "呼气", cx, cy - 8 * u);
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = `500 ${Math.round(24 * u)}px ui-monospace, monospace`;
        const sec = inhaling ? (phase * 4).toFixed(1) : ((1 - phase) * 4).toFixed(1);
        ctx.fillText(`${sec}s / 2.0s`, cx, cy + 44 * u);
        drawBadge(headline, mixColor(cold, warm, k));
      },
    };
  },
});
